const logger = require('./logger');

/**
 * Менеджер сессий пользователей
 * Хранит временные данные о выборе камеры и даты
 */
class SessionManager {
    constructor() {
        this.sessions = new Map();
        logger.info('🗄️  SessionManager инициализирован');
    }

    /**
     * Получить сессию пользователя
     */
    getSession(chatId) {
        if (!this.sessions.has(chatId)) {
            this.sessions.set(chatId, {
                cameraId: null,
                cameraName: null,
                date: null,
                createdAt: Date.now()
            });
            logger.debug(`📝 Создана новая сессия для пользователя ${chatId}`);
        }
        return this.sessions.get(chatId);
    }

    /**
     * Установить камеру в сессии
     */
    setCamera(chatId, cameraId, cameraName) {
        const session = this.getSession(chatId);
        session.cameraId = cameraId;
        session.cameraName = cameraName;
        logger.debug(`📹 Пользователь ${chatId} выбрал камеру: ${cameraName} (ID: ${cameraId})`);
    }

    /**
     * Установить дату в сессии
     */
    setDate(chatId, date) {
        const session = this.getSession(chatId);
        session.date = date;
        logger.debug(`📅 Пользователь ${chatId} выбрал дату: ${date}`);
    }

    /**
     * Получить данные сессии
     */
    getData(chatId) {
        return this.getSession(chatId);
    }

    /**
     * Очистить сессию пользователя
     */
    clearSession(chatId) {
        this.sessions.delete(chatId);
        logger.debug(`🗑️  Сессия пользователя ${chatId} очищена`);
    }

    /**
     * Очистка старых сессий (старше 1 часа)
     */
    cleanupOldSessions() {
        const oneHourAgo = Date.now() - (60 * 60 * 1000);
        let cleaned = 0;
        
        for (const [chatId, session] of this.sessions.entries()) {
            if (session.createdAt < oneHourAgo) {
                this.sessions.delete(chatId);
                cleaned++;
            }
        }
        
        if (cleaned > 0) {
            logger.info(`🧹 Очищено старых сессий: ${cleaned}`);
        }
    }
}

// Singleton экземпляр
const sessionManager = new SessionManager();

// Автоматическая очистка каждый час
setInterval(() => {
    sessionManager.cleanupOldSessions();
}, 60 * 60 * 1000);

module.exports = sessionManager;
