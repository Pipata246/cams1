require('dotenv').config();
const logger = require('../utils/logger');
const seleniumDriver = require('./seleniumDriver');

// Режим работы: DEMO или REAL (через Selenium)
const DEMO_MODE = !process.env.TAPO_WEB_LOGIN || !process.env.TAPO_WEB_PASSWORD;

if (DEMO_MODE) {
    logger.warn('⚠️  TAPO_WEB_LOGIN или TAPO_WEB_PASSWORD не настроены');
    logger.info('📋 Бот работает в DEMO режиме с тестовыми данными');
} else {
    logger.info('📋 Бот работает в REAL режиме через TAPO Cloud + Selenium');
}

/**
 * Генерация тестовых камер для demo режима
 */
function generateDemoCameras() {
    return [
        {
            id: 1,
            name: 'Камера 1 - Главный вход',
            description: 'Центральный вход в здание',
            is_online: true,
            location: 'Вход',
            has_archive: true
        },
        {
            id: 2,
            name: 'Камера 2 - Торговый зал',
            description: 'Основной торговый зал',
            is_online: true,
            location: 'Зал',
            has_archive: true
        },
        {
            id: 3,
            name: 'Камера 3 - Касса',
            description: 'Зона кассового обслуживания',
            is_online: true,
            location: 'Касса',
            has_archive: true
        },
        {
            id: 4,
            name: 'Камера 4 - Запасной выход',
            description: 'Выход в задней части здания',
            is_online: false,
            location: 'Выход',
            has_archive: true
        },
        {
            id: 5,
            name: 'Камера 5 - Парковка',
            description: 'Парковка у входа',
            is_online: true,
            location: 'Парковка',
            has_archive: true
        }
    ];
}

/**
 * Генерация случайного количества посетителей
 */
function generateVisitorCount(cameraId, date) {
    // Используем камеру и дату как seed для консистентных результатов
    const seed = cameraId * 1000 + new Date(date).getDate();
    const random = Math.sin(seed) * 10000;
    const baseCount = Math.floor(Math.abs(random) % 500) + 50;
    
    return {
        uniqueVisitors: baseCount,
        totalPasses: Math.floor(baseCount * (1.5 + Math.random() * 0.5)),
        avgDuration: Math.floor(Math.random() * 45) + 15, // 15-60 минут
        peakHour: `${Math.floor(Math.random() * 6) + 10}:00-${Math.floor(Math.random() * 6) + 11}:00`
    };
}

/**
 * Получение списка всех камер
 * @returns {Promise<Array>} Список камер
 */
async function getCameras() {
    logger.info('📹 Запрос списка камер...');
    
    if (DEMO_MODE) {
        // Имитация задержки API
        await new Promise(resolve => setTimeout(resolve, 500));
        
        const cameras = generateDemoCameras();
        logger.success(`✅ Получено камер (DEMO): ${cameras.length}`);
        logger.debug('Камеры:', cameras.map(c => `${c.id}: ${c.name}`).join(', '));
        
        return cameras;
    }
    
    // Реальный режим через Selenium
    try {
        await seleniumDriver.initialize();
        const cameras = await seleniumDriver.getCameras();
        logger.success(`✅ Получено камер из TAPO: ${cameras.length}`);
        return cameras;
    } catch (error) {
        logger.error('❌ Ошибка получения камер из TAPO', error);
        logger.warn('⚠️  Переключаюсь на DEMO режим');
        return generateDemoCameras();
    }
}

/**
 * Получение информации о конкретной камере
 * @param {number} cameraId - ID камеры
 * @returns {Promise<Object>} Информация о камере
 */
async function getCameraInfo(cameraId) {
    logger.info(`📹 Запрос информации о камере ID: ${cameraId}`);
    
    if (DEMO_MODE) {
        await new Promise(resolve => setTimeout(resolve, 300));
        
        const cameras = generateDemoCameras();
        const camera = cameras.find(c => c.id === parseInt(cameraId));
        
        if (camera) {
            logger.success(`✅ Получена информация о камере ${cameraId}`);
            return camera;
        } else {
            logger.error(`❌ Камера ${cameraId} не найдена`);
            throw new Error(`Camera ${cameraId} not found`);
        }
    }
    
    logger.error('❌ Реальный API Ivideon недоступен');
    throw new Error('Ivideon API is not available');
}

/**
 * Получение событий с камеры
 * @param {number} cameraId - ID камеры
 * @param {string} date - Дата в формате YYYY-MM-DD
 * @returns {Promise<Array>} Список событий
 */
async function getCameraEvents(cameraId, date) {
    logger.info(`📊 Запрос событий камеры ${cameraId} за ${date}`);
    
    if (DEMO_MODE) {
        await new Promise(resolve => setTimeout(resolve, 800));
        
        const count = generateVisitorCount(cameraId, date);
        logger.success(`✅ Сгенерированы события (DEMO): ${count.totalPasses} проходов`);
        
        return count;
    }
    
    logger.error('❌ Реальный API Ivideon недоступен');
    throw new Error('Ivideon API is not available');
}

/**
 * Получение архива с камеры за определенный период
 * @param {number} cameraId - ID камеры
 * @param {string} startDate - Дата начала (ISO 8601)
 * @param {string} endDate - Дата окончания (ISO 8601)
 * @returns {Promise<Object>} Данные архива
 */
async function getCameraArchive(cameraId, startDate, endDate) {
    logger.info(`📼 Запрос архива камеры ${cameraId} с ${startDate} по ${endDate}`);
    
    if (DEMO_MODE) {
        await new Promise(resolve => setTimeout(resolve, 1000));
        
        logger.success(`✅ Архив доступен (DEMO)`);
        return {
            camera_id: cameraId,
            has_records: true,
            start: startDate,
            end: endDate
        };
    }
    
    logger.error('❌ Реальный API Ivideon недоступен');
    throw new Error('Ivideon API is not available');
}

/**
 * Проверка доступности системы
 * @returns {Promise<boolean>} Доступность
 */
async function checkApiConnection() {
    logger.separator();
    logger.info('🔌 Проверка подключения к системе камер...');
    
    if (DEMO_MODE) {
        await new Promise(resolve => setTimeout(resolve, 500));
        logger.success('✅ DEMO режим активирован');
        logger.info('💡 Используются тестовые данные');
        logger.warn('⚠️  Настройте TAPO_WEB_LOGIN и TAPO_WEB_PASSWORD для реальной работы');
        logger.separator();
        return true;
    }
    
    // Проверка подключения к TAPO через Selenium
    try {
        await seleniumDriver.initialize();
        await seleniumDriver.login();
        logger.success('✅ Подключение к TAPO Cloud установлено');
        logger.info('🚀 Готов к обработке видео');
        logger.separator();
        return true;
    } catch (error) {
        logger.error('❌ Не удалось подключиться к TAPO', error);
        logger.warn('⚠️  Работаю в DEMO режиме');
        logger.separator();
        return false;
    }
}

module.exports = {
    getCameras,
    getCameraInfo,
    getCameraArchive,
    getCameraEvents,
    checkApiConnection
};
