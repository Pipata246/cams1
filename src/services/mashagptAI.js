require('dotenv').config();
const axios = require('axios');
const logger = require('../utils/logger');

/**
 * Сервис для работы с MashaGPT AI (Gemini)
 */
class MashaGPTService {
    constructor() {
        this.apiKey = process.env.MASHAGPT_API_KEY;
        this.endpoint = process.env.MASHAGPT_ENDPOINT;
        this.model = process.env.MASHAGPT_MODEL || 'gemini-3-flash';
        this.enabled = process.env.AI_VERIFICATION_ENABLED === 'true';

        if (!this.apiKey || !this.endpoint) {
            logger.warn('⚠️ MashaGPT не настроен. Добавьте MASHAGPT_API_KEY и MASHAGPT_ENDPOINT в .env');
        }
    }

    /**
     * Проверка работоспособности API
     */
    async testConnection() {
        try {
            logger.info('🤖 Проверка подключения к MashaGPT...');
            
            const response = await axios.post(
                `${this.endpoint}/chat/completions`,
                {
                    model: this.model,
                    messages: [
                        {
                            role: 'user',
                            content: 'Привет! Это тест подключения.'
                        }
                    ],
                    max_tokens: 50
                },
                {
                    headers: {
                        'Authorization': `Bearer ${this.apiKey}`,
                        'Content-Type': 'application/json'
                    },
                    timeout: 10000
                }
            );

            logger.success('✅ MashaGPT подключен успешно');
            return true;

        } catch (error) {
            logger.error('❌ Ошибка подключения к MashaGPT', error);
            return false;
        }
    }

    /**
     * Проверка результатов подсчета CV с помощью AI
     */
    async verifyPeopleCount(cvResults, keyFrames) {
        try {
            if (!this.enabled) {
                logger.info('ℹ️ AI проверка отключена');
                return {
                    verified: false,
                    originalCount: cvResults.uniqueVisitors,
                    correctedCount: cvResults.uniqueVisitors,
                    confidence: cvResults.confidence || 0.75,
                    notes: 'AI проверка не выполнялась'
                };
            }

            logger.info('🤖 Запуск AI проверки результатов...');

            // Выбираем лучшие кадры для анализа
            const framesToAnalyze = this.selectBestFrames(keyFrames, 3);
            
            const aiResults = [];
            for (const frame of framesToAnalyze) {
                const result = await this.analyzeFrame(frame, cvResults);
                if (result) {
                    aiResults.push(result);
                }
            }

            // Агрегируем результаты
            const verification = this.aggregateResults(cvResults, aiResults);
            
            logger.success(`✅ AI проверка завершена. Уверенность: ${(verification.confidence * 100).toFixed(1)}%`);
            
            return verification;

        } catch (error) {
            logger.error('❌ Ошибка при AI проверке', error);
            
            // Возвращаем исходные результаты при ошибке
            return {
                verified: false,
                originalCount: cvResults.uniqueVisitors,
                correctedCount: cvResults.uniqueVisitors,
                confidence: cvResults.confidence || 0.75,
                notes: 'AI проверка не удалась, используются результаты CV',
                error: error.message
            };
        }
    }

    /**
     * Анализ одного кадра с помощью AI
     */
    async analyzeFrame(frameData, cvResults) {
        try {
            // Конвертируем OpenCV кадр в base64
            const base64Image = await this.frameToBase64(frameData.image);

            const prompt = `Проанализируй это изображение и подсчитай количество людей.

Контекст:
- OpenCV детектировал ${frameData.count} человек(а)
- Время в видео: ${frameData.time} секунд
- Это кадр из камеры видеонаблюдения

Твоя задача:
1. Подсчитай реальное количество людей на изображении
2. Сравни с результатом OpenCV
3. Укажи возможные ошибки детектирования (ложные срабатывания, пропущенные люди)

Ответь в формате JSON:
{
  "peopleCount": число,
  "confidence": число от 0 до 1,
  "notes": "краткие замечания",
  "errors": ["список ошибок если есть"]
}`;

            const response = await axios.post(
                `${this.endpoint}/chat/completions`,
                {
                    model: this.model,
                    messages: [
                        {
                            role: 'user',
                            content: [
                                {
                                    type: 'text',
                                    text: prompt
                                },
                                {
                                    type: 'image_url',
                                    image_url: {
                                        url: `data:image/jpeg;base64,${base64Image}`
                                    }
                                }
                            ]
                        }
                    ],
                    max_tokens: 500,
                    temperature: 0.3
                },
                {
                    headers: {
                        'Authorization': `Bearer ${this.apiKey}`,
                        'Content-Type': 'application/json'
                    },
                    timeout: 30000
                }
            );

            // Парсим ответ AI
            const aiResponse = response.data.choices[0].message.content;
            const result = this.parseAIResponse(aiResponse);
            
            logger.info(`🤖 AI анализ кадра: ${result.peopleCount} людей (уверенность: ${(result.confidence * 100).toFixed(0)}%)`);
            
            return {
                ...result,
                frameIndex: frameData.frame,
                cvCount: frameData.count
            };

        } catch (error) {
            logger.error('❌ Ошибка при анализе кадра AI', error);
            return null;
        }
    }

    /**
     * Парсинг ответа AI
     */
    parseAIResponse(response) {
        try {
            // Пытаемся извлечь JSON из ответа
            const jsonMatch = response.match(/\{[\s\S]*\}/);
            if (jsonMatch) {
                return JSON.parse(jsonMatch[0]);
            }
            
            // Если JSON не найден, парсим текст
            const countMatch = response.match(/(\d+)\s*(человек|людей|people)/i);
            const peopleCount = countMatch ? parseInt(countMatch[1]) : 0;
            
            return {
                peopleCount,
                confidence: 0.6,
                notes: 'Автоматический парсинг текстового ответа',
                errors: []
            };

        } catch (error) {
            logger.warn('⚠️ Не удалось распарсить ответ AI');
            return {
                peopleCount: 0,
                confidence: 0,
                notes: 'Ошибка парсинга',
                errors: ['Parse error']
            };
        }
    }

    /**
     * Агрегирование результатов от AI
     */
    aggregateResults(cvResults, aiResults) {
        if (aiResults.length === 0) {
            return {
                verified: false,
                originalCount: cvResults.uniqueVisitors,
                correctedCount: cvResults.uniqueVisitors,
                confidence: cvResults.confidence || 0.75,
                notes: 'AI не смог проанализировать кадры'
            };
        }

        // Средние значения от AI
        const avgAICount = aiResults.reduce((sum, r) => sum + r.peopleCount, 0) / aiResults.length;
        const avgConfidence = aiResults.reduce((sum, r) => sum + r.confidence, 0) / aiResults.length;

        // Корректируем общее количество на основе AI
        const correctionFactor = avgAICount / (cvResults.maxPeople || 1);
        const correctedCount = Math.round(cvResults.uniqueVisitors * correctionFactor);

        // Собираем заметки от AI
        const notes = aiResults
            .filter(r => r.notes)
            .map(r => r.notes)
            .join('; ');

        return {
            verified: true,
            originalCount: cvResults.uniqueVisitors,
            correctedCount: correctedCount,
            confidence: avgConfidence,
            cvMaxPeople: cvResults.maxPeople,
            aiAvgPeople: Math.round(avgAICount),
            correctionFactor: correctionFactor.toFixed(2),
            notes: notes || 'AI подтвердил результаты CV',
            aiAnalyzedFrames: aiResults.length
        };
    }

    /**
     * Выбор лучших кадров для анализа
     */
    selectBestFrames(keyFrames, maxFrames = 3) {
        if (!keyFrames || keyFrames.length === 0) {
            return [];
        }

        // Сортируем по количеству людей (берем кадры с наибольшей активностью)
        const sorted = [...keyFrames].sort((a, b) => b.count - a.count);
        
        // Берем первые N кадров
        return sorted.slice(0, Math.min(maxFrames, sorted.length));
    }

    /**
     * Конвертация OpenCV кадра в base64
     */
    async frameToBase64(cvFrame) {
        try {
            const cv = require('@u4/opencv4nodejs');
            // Кодируем в JPEG
            const buffer = cv.imencode('.jpg', cvFrame, [cv.IMWRITE_JPEG_QUALITY, 85]);
            return buffer.toString('base64');
        } catch (error) {
            logger.error('❌ Ошибка конвертации кадра в base64', error);
            throw error;
        }
    }

    /**
     * Генерация финального отчета с помощью AI
     */
    async generateReport(cvResults, verificationResults) {
        try {
            if (!this.enabled) {
                return this.generateSimpleReport(cvResults, verificationResults);
            }

            logger.info('📝 Генерация отчета с помощью AI...');

            const prompt = `Создай краткий отчет о подсчете посетителей на основе следующих данных:

OpenCV результаты:
- Уникальных посетителей: ${cvResults.uniqueVisitors}
- Всего проходов: ${cvResults.totalPasses}
- Максимум людей одновременно: ${cvResults.maxPeople}
- Пиковое время: ${cvResults.peakTime}

AI проверка:
- Скорректированное количество: ${verificationResults.correctedCount}
- Уверенность: ${(verificationResults.confidence * 100).toFixed(0)}%
- Замечания: ${verificationResults.notes}

Создай краткий отчет (2-3 предложения) с основными выводами и рекомендациями.`;

            const response = await axios.post(
                `${this.endpoint}/chat/completions`,
                {
                    model: this.model,
                    messages: [
                        {
                            role: 'user',
                            content: prompt
                        }
                    ],
                    max_tokens: 300,
                    temperature: 0.7
                },
                {
                    headers: {
                        'Authorization': `Bearer ${this.apiKey}`,
                        'Content-Type': 'application/json'
                    },
                    timeout: 15000
                }
            );

            const report = response.data.choices[0].message.content.trim();
            logger.success('✅ Отчет сгенерирован');
            
            return report;

        } catch (error) {
            logger.error('❌ Ошибка при генерации отчета', error);
            return this.generateSimpleReport(cvResults, verificationResults);
        }
    }

    /**
     * Простой отчет без AI
     */
    generateSimpleReport(cvResults, verificationResults) {
        return `Анализ показал ${verificationResults.correctedCount} уникальных посетителей. ` +
               `Пиковая активность зафиксирована в ${cvResults.peakTime}. ` +
               `Уверенность системы: ${(verificationResults.confidence * 100).toFixed(0)}%.`;
    }
}

module.exports = new MashaGPTService();
