require('dotenv').config();
const logger = require('../utils/logger');

/**
 * Сервис подсчета людей на видео (DEMO версия без OpenCV)
 * TODO: Добавить реальный OpenCV после установки Visual Studio
 */
class PeopleCounter {
    constructor() {
        this.enabled = false; // OpenCV не установлен
        logger.warn('⚠️ PeopleCounter работает в DEMO режиме (OpenCV не установлен)');
    }

    /**
     * Обработка видео (DEMO версия)
     */
    async processVideo(videoPath) {
        logger.info('🎭 DEMO: Обработка видео (генерация тестовых данных)');
        
        // Имитация обработки
        await this.sleep(2000);
        
        // Генерируем случайные данные для теста
        const uniqueVisitors = Math.floor(Math.random() * 50) + 10; // 10-60 человек
        const totalPasses = uniqueVisitors + Math.floor(Math.random() * 20); // +0-20 проходов
        const maxPeople = Math.floor(uniqueVisitors * 0.3); // 30% одновременно
        
        const result = {
            uniqueVisitors: uniqueVisitors,
            totalPasses: totalPasses,
            maxPeople: maxPeople,
            avgPeople: (maxPeople * 0.6).toFixed(1),
            peakTime: this.getRandomTime(),
            confidence: 0.65, // Низкая уверенность для DEMO
            processedFrames: 150,
            keyFrames: this.generateDemoKeyFrames(3)
        };

        logger.success(`✅ DEMO: Обработка завершена. Найдено ${uniqueVisitors} посетителей`);
        logger.warn('⚠️ Это тестовые данные! Установи OpenCV для реальной обработки.');
        
        return result;
    }

    /**
     * Генерация случайного времени пика
     */
    getRandomTime() {
        const hours = [10, 11, 12, 13, 14, 15, 16, 17, 18];
        const hour = hours[Math.floor(Math.random() * hours.length)];
        const minute = Math.floor(Math.random() * 60);
        return `${hour.toString().padStart(2, '0')}:${minute.toString().padStart(2, '0')}`;
    }

    /**
     * Генерация DEMO ключевых кадров
     */
    generateDemoKeyFrames(count) {
        const frames = [];
        for (let i = 0; i < count; i++) {
            frames.push({
                frame: i * 50,
                time: i * 10,
                count: Math.floor(Math.random() * 10) + 1,
                image: null // Нет реального изображения
            });
        }
        return frames;
    }

    /**
     * Утилита: задержка
     */
    sleep(ms) {
        return new Promise(resolve => setTimeout(resolve, ms));
    }
}

module.exports = new PeopleCounter();
