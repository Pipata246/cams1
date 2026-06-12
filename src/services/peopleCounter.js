require('dotenv').config();
const cv = require('opencv4nodejs');
const logger = require('../utils/logger');

/**
 * Сервис подсчета людей с использованием OpenCV
 */
class PeopleCounter {
    constructor() {
        this.confidenceThreshold = parseFloat(process.env.CONFIDENCE_THRESHOLD) || 0.5;
        this.frameSkip = parseInt(process.env.FRAME_SKIP) || 5;
        this.detectedPeople = [];
        this.entryCount = 0;
        this.exitCount = 0;
    }

    /**
     * Обработка видео и подсчет людей
     */
    async processVideo(videoPath) {
        try {
            logger.info(`🎬 Начало обработки видео: ${videoPath}`);
            
            const cap = new cv.VideoCapture(videoPath);
            const fps = cap.get(cv.CAP_PROP_FPS);
            const totalFrames = cap.get(cv.CAP_PROP_FRAME_COUNT);
            const duration = totalFrames / fps;
            
            logger.info(`📊 Параметры видео: ${totalFrames} кадров, ${fps.toFixed(2)} FPS, ${(duration / 60).toFixed(2)} минут`);

            let frameIndex = 0;
            let processedFrames = 0;
            const keyFrames = [];
            const peopleCountHistory = [];

            // Инициализация HOG детектора людей
            const hogDescriptor = new cv.HOGDescriptor();
            hogDescriptor.setSVMDetector(cv.HOGDescriptor.getDefaultPeopleDetector());

            while (true) {
                const frame = cap.read();
                
                if (frame.empty) {
                    break; // Конец видео
                }

                frameIndex++;

                // Обрабатываем только каждый N-й кадр
                if (frameIndex % this.frameSkip !== 0) {
                    continue;
                }

                processedFrames++;

                try {
                    // Детектирование людей на кадре
                    const people = await this.detectPeople(frame, hogDescriptor);
                    
                    if (people.length > 0) {
                        peopleCountHistory.push({
                            frame: frameIndex,
                            time: (frameIndex / fps).toFixed(2),
                            count: people.length,
                            boxes: people
                        });

                        // Сохраняем ключевые кадры с людьми
                        if (keyFrames.length < 10) { // Максимум 10 ключевых кадров
                            keyFrames.push({
                                frame: frameIndex,
                                time: (frameIndex / fps).toFixed(2),
                                count: people.length,
                                image: frame.copy()
                            });
                        }
                    }

                    // Логируем прогресс каждые 10%
                    const progress = (frameIndex / totalFrames * 100).toFixed(0);
                    if (frameIndex % Math.floor(totalFrames / 10) === 0) {
                        logger.info(`⏳ Обработано: ${progress}% (кадр ${frameIndex}/${totalFrames})`);
                    }

                } catch (detectionError) {
                    logger.warn(`⚠️ Ошибка детектирования на кадре ${frameIndex}`);
                }
            }

            cap.release();

            // Анализ результатов
            const results = this.analyzeResults(peopleCountHistory, fps);
            results.keyFrames = keyFrames;

            logger.success(`✅ Обработка завершена. Обработано кадров: ${processedFrames}`);
            logger.info(`📊 Обнаружено людей: макс ${results.maxPeople}, средн ${results.avgPeople.toFixed(1)}`);

            return results;

        } catch (error) {
            logger.error('❌ Ошибка при обработке видео', error);
            throw error;
        }
    }

    /**
     * Детектирование людей на кадре с помощью HOG
     */
    async detectPeople(frame, hogDescriptor) {
        try {
            // Уменьшаем размер кадра для ускорения
            const scaleFactor = 0.5;
            const resizedFrame = frame.resize(
                Math.floor(frame.cols * scaleFactor),
                Math.floor(frame.rows * scaleFactor)
            );

            // Детектирование
            const detections = hogDescriptor.detectMultiScale(resizedFrame, {
                hitThreshold: 0,
                winStride: new cv.Size(8, 8),
                padding: new cv.Size(0, 0),
                scale: 1.05
            });

            // Масштабирование координат обратно
            const people = detections.map(detection => ({
                x: Math.floor(detection.x / scaleFactor),
                y: Math.floor(detection.y / scaleFactor),
                width: Math.floor(detection.width / scaleFactor),
                height: Math.floor(detection.height / scaleFactor),
                confidence: detection.confidence || 1.0
            }));

            // Фильтрация по confidence
            return people.filter(p => p.confidence >= this.confidenceThreshold);

        } catch (error) {
            logger.warn('⚠️ Ошибка детектирования людей на кадре');
            return [];
        }
    }

    /**
     * Анализ результатов обработки
     */
    analyzeResults(peopleCountHistory, fps) {
        if (peopleCountHistory.length === 0) {
            return {
                uniqueVisitors: 0,
                totalPasses: 0,
                maxPeople: 0,
                avgPeople: 0,
                peakTime: 'N/A',
                timeline: []
            };
        }

        // Подсчет статистики
        const counts = peopleCountHistory.map(h => h.count);
        const maxPeople = Math.max(...counts);
        const avgPeople = counts.reduce((a, b) => a + b, 0) / counts.length;
        const totalPasses = counts.reduce((a, b) => a + b, 0);

        // Оценка уникальных посетителей (упрощенный алгоритм)
        const uniqueVisitors = Math.ceil(maxPeople * 1.5);

        // Поиск пикового времени
        const maxEntry = peopleCountHistory.reduce((prev, current) => 
            (prev.count > current.count) ? prev : current
        );
        const peakTime = this.formatTime(parseFloat(maxEntry.time));

        // Группировка по временным интервалам (каждые 5 минут)
        const timeline = this.groupByTimeInterval(peopleCountHistory, 300); // 5 минут = 300 секунд

        return {
            uniqueVisitors,
            totalPasses,
            maxPeople,
            avgPeople,
            peakTime,
            timeline,
            confidence: 0.75 // Базовая уверенность CV (будет скорректирована AI)
        };
    }

    /**
     * Группировка данных по временным интервалам
     */
    groupByTimeInterval(history, intervalSeconds) {
        const intervals = {};
        
        history.forEach(entry => {
            const timeSeconds = parseFloat(entry.time);
            const intervalKey = Math.floor(timeSeconds / intervalSeconds) * intervalSeconds;
            
            if (!intervals[intervalKey]) {
                intervals[intervalKey] = {
                    time: this.formatTime(intervalKey),
                    count: 0,
                    frames: 0
                };
            }
            
            intervals[intervalKey].count += entry.count;
            intervals[intervalKey].frames++;
        });

        // Вычисляем среднее для каждого интервала
        return Object.values(intervals).map(interval => ({
            time: interval.time,
            avgCount: (interval.count / interval.frames).toFixed(1)
        }));
    }

    /**
     * Форматирование времени из секунд в ЧЧ:ММ:СС
     */
    formatTime(seconds) {
        const hours = Math.floor(seconds / 3600);
        const minutes = Math.floor((seconds % 3600) / 60);
        const secs = Math.floor(seconds % 60);
        
        return `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
    }

    /**
     * Сохранение ключевого кадра с аннотациями
     */
    async saveKeyFrame(frame, people, outputPath) {
        try {
            // Рисуем прямоугольники вокруг людей
            people.forEach(person => {
                frame.drawRectangle(
                    new cv.Rect(person.x, person.y, person.width, person.height),
                    new cv.Vec(0, 255, 0), // Зеленый цвет
                    2
                );
            });

            // Добавляем текст с количеством
            frame.putText(
                `People: ${people.length}`,
                new cv.Point(10, 30),
                cv.FONT_HERSHEY_SIMPLEX,
                1,
                new cv.Vec(0, 255, 0),
                2
            );

            // Сохраняем кадр
            cv.imwrite(outputPath, frame);
            logger.info(`📸 Ключевой кадр сохранен: ${outputPath}`);

        } catch (error) {
            logger.error('❌ Ошибка при сохранении кадра', error);
        }
    }
}

module.exports = new PeopleCounter();
