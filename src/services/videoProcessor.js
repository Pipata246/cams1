require('dotenv').config();
const fs = require('fs-extra');
const path = require('path');
const logger = require('../utils/logger');
const { cameraExists } = require('./database');
const appiumTapo = require('./appiumTapo');
const peopleCounter = require('./peopleCounter');
const mashagptAI = require('./mashagptAI');

/**
 * Главный оркестратор обработки видео
 */
class VideoProcessor {
    constructor() {
        this.tempDir = process.env.VIDEO_TEMP_DIR || './temp/videos';
        this.isProcessing = false;
        this.currentProgress = 0;
    }

    /**
     * Инициализация (создание папок)
     */
    async initialize() {
        try {
            await fs.ensureDir(this.tempDir);
            await fs.ensureDir('./temp/frames');
            logger.success('✅ Директории инициализированы');
        } catch (error) {
            logger.error('❌ Ошибка инициализации директорий', error);
        }
    }

    /**
     * Полный цикл обработки: скачивание → CV → AI → результат
     */
    async processCamera(cameraId, cameraName, date, startTime, endTime, progressCallback) {
        try {
            if (this.isProcessing) {
                throw new Error('Уже выполняется обработка видео');
            }

            this.isProcessing = true;
            this.currentProgress = 0;
            
            logger.separator();
            logger.info('🚀 НАЧАЛО ОБРАБОТКИ ВИДЕО');
            logger.info(`📹 Камера: ${cameraName} (ID: ${cameraId})`);
            logger.info(`📅 Дата: ${date}`);
            logger.info(`⏰ Время: ${startTime} - ${endTime}`);
            logger.separator();

            // ============ БЕЗОПАСНОСТЬ: Проверка камеры в БД ============
            this.updateProgress(progressCallback, 2, '🔒 Проверка доступа к камере...');
            const exists = await cameraExists(cameraId);
            
            if (!exists) {
                throw new Error('Камера не найдена в базе данных. Обновите список камер.');
            }

            logger.success(`✅ Камера ${cameraId} найдена в БД`);

            // ============ ЭТАП 1: Инициализация Appium ============
            this.updateProgress(progressCallback, 5, '📱 Подключение к TAPO App...');
            await appiumTapo.initialize();

            // ============ ЭТАП 2: Вход в TAPO ============
            this.updateProgress(progressCallback, 10, '🔐 Авторизация в TAPO App...');
            await appiumTapo.login();

            // ============ ЭТАП 3: Открытие камеры ============
            this.updateProgress(progressCallback, 15, '📹 Открытие камеры...');
            await appiumTapo.openCamera(cameraName);

            // ============ ЭТАП 4: Открытие архива и скачивание видео ============
            this.updateProgress(progressCallback, 20, '📼 Открытие архива...');
            const videoPath = await this.downloadVideo(cameraId, cameraName, date, startTime, endTime);
            
            if (!videoPath || !await fs.pathExists(videoPath)) {
                throw new Error('Не удалось скачать видео');
            }

            // ============ ЭТАП 4: Обработка с OpenCV ============
            this.updateProgress(progressCallback, 40, '👁️ Обработка видео с OpenCV...');
            const cvResults = await peopleCounter.processVideo(videoPath);

            // ============ ЭТАП 5: Проверка AI ============
            this.updateProgress(progressCallback, 70, '🤖 Проверка результатов с помощью AI...');
            const aiVerification = await mashagptAI.verifyPeopleCount(cvResults, cvResults.keyFrames);

            // ============ ЭТАП 6: Генерация отчета ============
            this.updateProgress(progressCallback, 85, '📝 Генерация отчета...');
            const report = await mashagptAI.generateReport(cvResults, aiVerification);

            // ============ ЭТАП 7: Очистка ============
            this.updateProgress(progressCallback, 95, '🧹 Очистка временных файлов...');
            await this.cleanup(videoPath);

            this.updateProgress(progressCallback, 100, '✅ Обработка завершена!');

            // Финальный результат
            const finalResult = {
                camera: {
                    id: cameraId,
                    name: cameraName
                },
                date: date,
                timeRange: `${startTime} - ${endTime}`,
                results: {
                    uniqueVisitors: aiVerification.correctedCount,
                    totalPasses: cvResults.totalPasses,
                    maxPeople: cvResults.maxPeople,
                    avgPeople: cvResults.avgPeople,
                    peakTime: cvResults.peakTime
                },
                cv: {
                    detectedVisitors: cvResults.uniqueVisitors,
                    processedFrames: cvResults.timeline?.length || 0
                },
                ai: {
                    verified: aiVerification.verified,
                    confidence: (aiVerification.confidence * 100).toFixed(1),
                    correctionFactor: aiVerification.correctionFactor,
                    notes: aiVerification.notes
                },
                report: report,
                timestamp: new Date().toISOString()
            };

            logger.separator();
            logger.success('🎉 ОБРАБОТКА ЗАВЕРШЕНА УСПЕШНО!');
            logger.info(`👥 Результат: ${finalResult.results.uniqueVisitors} посетителей`);
            logger.info(`🤖 Уверенность AI: ${finalResult.ai.confidence}%`);
            logger.separator();

            this.isProcessing = false;
            return finalResult;

        } catch (error) {
            logger.error('❌ КРИТИЧЕСКАЯ ОШИБКА ПРИ ОБРАБОТКЕ', error);
            this.isProcessing = false;
            
            // Закрываем Appium при ошибке
            await appiumTapo.close();
            
            throw error;
        }
    }

    /**
     * Скачивание видео через Appium из TAPO App
     */
    async downloadVideo(cameraId, cameraName, date, startTime, endTime) {
        try {
            logger.info('⬇️ Начало загрузки видео через Appium...');

            // Открываем архив за нужную дату
            await appiumTapo.openPlayback(date);

            // TODO: Выбор временного диапазона startTime-endTime
            // TODO: Нажатие кнопки скачивания/экспорта

            // Формируем имя файла
            const filename = `video_${cameraId}_${date}_${startTime.replace(':', '')}-${endTime.replace(':', '')}.mp4`;
            const videoPath = path.join(this.tempDir, filename);

            // ВРЕМЕННО: DEMO режим пока не реализовано скачивание
            logger.warn('🎭 DEMO режим: Имитация загрузки видео');
            await new Promise(resolve => setTimeout(resolve, 3000));
            
            await fs.ensureDir(this.tempDir);
            await fs.writeFile(videoPath, 'DEMO VIDEO FILE FROM APPIUM');

            logger.success(`✅ Видео "загружено": ${videoPath}`);
            logger.warn('⚠️ Это тестовый файл! Скачивание через Appium будет реализовано после настройки селекторов.');
            
            return videoPath;

        } catch (error) {
            logger.error('❌ Ошибка при скачивании видео через Appium', error);
            throw error;
        }
    }

    /**
     * Обновление прогресса
     */
    updateProgress(callback, percent, message) {
        this.currentProgress = percent;
        logger.info(`📊 Прогресс: ${percent}% - ${message}`);
        
        if (callback && typeof callback === 'function') {
            callback(percent, message);
        }
    }

    /**
     * Очистка временных файлов
     */
    async cleanup(videoPath) {
        try {
            // Удаляем видео файл
            if (await fs.pathExists(videoPath)) {
                await fs.remove(videoPath);
                logger.info('🗑️ Видео файл удален');
            }

            // Очистка старых файлов (старше 1 часа)
            const files = await fs.readdir(this.tempDir);
            const now = Date.now();
            
            for (const file of files) {
                const filePath = path.join(this.tempDir, file);
                const stats = await fs.stat(filePath);
                const age = now - stats.mtimeMs;
                
                if (age > 3600000) { // 1 час
                    await fs.remove(filePath);
                    logger.info(`🗑️ Удален старый файл: ${file}`);
                }
            }

        } catch (error) {
            logger.warn('⚠️ Ошибка при очистке файлов', error);
        }
    }

    /**
     * Получить текущий прогресс
     */
    getProgress() {
        return {
            isProcessing: this.isProcessing,
            progress: this.currentProgress
        };
    }

    /**
     * Закрытие всех ресурсов
     */
    async shutdown() {
        try {
            logger.info('🔒 Завершение работы VideoProcessor...');
            await appiumTapo.close();
            logger.success('✅ VideoProcessor завершен');
        } catch (error) {
            logger.error('❌ Ошибка при завершении', error);
        }
    }
}

// Singleton экземпляр
const videoProcessor = new VideoProcessor();

// Инициализация при загрузке модуля
videoProcessor.initialize();

module.exports = videoProcessor;
