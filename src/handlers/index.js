const logger = require('../utils/logger');
const { saveUser } = require('../services/database');
const { getCameras, getCameraInfo, getCameraEvents } = require('../services/ivideon');
const { getMainMenu, getCameraMenu, getDateMenu, getConfirmMenu } = require('../keyboards');
const videoProcessor = require('../services/videoProcessor');

/**
 * Обработчик команды /start
 */
async function handleStart(bot, msg) {
    const chatId = msg.chat.id;
    const user = msg.from;
    const username = user.first_name || 'друг';
    
    try {
        // Сохраняем пользователя в базу данных
        const result = await saveUser(user);
        
        let message = `👋 Привет, ${username}!\n\n`;
        
        if (result.success) {
            if (result.isNew) {
                message += '🎉 Добро пожаловать! Вы успешно зарегистрированы.\n\n';
            } else {
                message += '✅ Рад видеть вас снова!\n\n';
            }
        }
        
        message += '📹 Этот бот поможет вам подсчитать количество уникальных посетителей по данным с камер Ivideon.\n\n';
        message += 'Выберите действие:';
        
        await bot.sendMessage(chatId, message, getMainMenu());
        console.log(`✅ Пользователь обработан: ${username} (ID: ${chatId})`);
    } catch (error) {
        console.error('❌ Ошибка при обработке /start:', error.message);
        await bot.sendMessage(chatId, `Привет, ${username}! 👋\n\nВыберите действие:`, getMainMenu());
    }
}

/**
 * Обработчик выбора камеры
 */
async function handleCameraSelection(bot, chatId) {
    try {
        logger.info(`👤 Пользователь ${chatId} запросил список камер`);
        
        // Получаем реальные камеры из Ivideon (или demo данные)
        const cameras = await getCameras();
        
        const keyboard = getCameraMenu(cameras);
        await bot.sendMessage(
            chatId,
            '📹 Выберите камеру для подсчета посетителей:',
            keyboard
        );
        
        logger.success(`✅ Отправлен список из ${cameras.length} камер`);
    } catch (error) {
        logger.error('❌ Ошибка при получении списка камер', error);
        await bot.sendMessage(
            chatId,
            '❌ Произошла ошибка при загрузке списка камер. Попробуйте позже.',
            getMainMenu()
        );
    }
}

/**
 * Обработчик выбора даты
 */
async function handleDateSelection(bot, chatId, date) {
    try {
        // Валидация даты
        const dateRegex = /^(\d{2})\.(\d{2})\.(\d{4})$/;
        const match = date.match(dateRegex);
        
        if (!match) {
            logger.warn(`❌ Неверный формат даты от пользователя ${chatId}: ${date}`);
            await bot.sendMessage(
                chatId,
                '❌ Неверный формат даты. Используйте формат: ДД.ММ.ГГГГ\nНапример: 12.06.2026'
            );
            return;
        }
        
        const [_, day, month, year] = match;
        const dateObj = new Date(year, month - 1, day);
        
        if (dateObj.getDate() != day || dateObj.getMonth() + 1 != month || dateObj.getFullYear() != year) {
            logger.warn(`❌ Несуществующая дата от пользователя ${chatId}: ${date}`);
            await bot.sendMessage(chatId, '❌ Указана несуществующая дата. Попробуйте еще раз.');
            return;
        }
        
        // Проверяем что дата не в будущем
        const today = new Date();
        today.setHours(23, 59, 59, 999);
        if (dateObj > today) {
            logger.warn(`❌ Дата в будущем от пользователя ${chatId}: ${date}`);
            await bot.sendMessage(chatId, '❌ Нельзя выбрать дату в будущем.');
            return;
        }
        
        const sessionManager = require('../utils/sessionManager');
        const session = sessionManager.getData(chatId);
        
        logger.success(`✅ Дата валидна: ${date}`);
        
        await bot.sendMessage(
            chatId,
            `✅ *Параметры подсчета:*\n\n` +
            `📹 *Камера:* ${session.cameraName}\n` +
            `📅 *Дата:* ${date}\n\n` +
            `Все готово для подсчета!`,
            {
                parse_mode: 'Markdown',
                ...getConfirmMenu()
            }
        );
    } catch (error) {
        logger.error('❌ Ошибка при обработке даты', error);
        await bot.sendMessage(chatId, '❌ Произошла ошибка. Попробуйте еще раз.');
    }
}

/**
 * Обработчик запуска подсчета
 */
async function handleCount(bot, chatId, cameraId, cameraName, date) {
    try {
        logger.info(`🔄 Запуск подсчета: камера=${cameraId}, дата=${date}`);
        
        // Отправляем начальное сообщение
        const progressMsg = await bot.sendMessage(
            chatId, 
            '⏳ *Начинаю обработку видео...*\n\n' +
            '🌐 Инициализация системы... (0%)',
            { parse_mode: 'Markdown' }
        );

        // Получаем временной интервал из сессии (по умолчанию весь день)
        const sessionManager = require('../utils/sessionManager');
        const session = sessionManager.getData(chatId);
        const startTime = session.startTime || '00:00';
        const endTime = session.endTime || '23:59';

        // Callback для обновления прогресса
        const progressCallback = async (percent, message) => {
            try {
                await bot.editMessageText(
                    `⏳ *Обработка видео...*\n\n📊 ${message} (${percent}%)`,
                    {
                        chat_id: chatId,
                        message_id: progressMsg.message_id,
                        parse_mode: 'Markdown'
                    }
                );
            } catch (editError) {
                // Игнорируем ошибки редактирования (например, если сообщение не изменилось)
            }
        };

        // Запускаем обработку
        const result = await videoProcessor.processCamera(
            cameraId,
            cameraName,
            date,
            startTime,
            endTime,
            progressCallback
        );

        // Удаляем прогресс-сообщение
        await bot.deleteMessage(chatId, progressMsg.message_id);

        // Формируем детальный отчет
        const resultMessage = 
            `📊 *РЕЗУЛЬТАТЫ ПОДСЧЕТА*\n\n` +
            `📹 *Камера:* ${result.camera.name}\n` +
            `📅 *Дата:* ${result.date}\n` +
            `⏰ *Время:* ${result.timeRange}\n\n` +
            `━━━━━━━━━━━━━━━━━━━━━\n\n` +
            `👥 *Уникальных посетителей:* ${result.results.uniqueVisitors}\n` +
            `🚶 *Всего проходов:* ${result.results.totalPasses}\n` +
            `📈 *Максимум одновременно:* ${result.results.maxPeople} чел.\n` +
            `⏱ *Среднее количество:* ${result.results.avgPeople.toFixed(1)} чел.\n` +
            `🕐 *Пиковое время:* ${result.results.peakTime}\n\n` +
            `━━━━━━━━━━━━━━━━━━━━━\n\n` +
            `🤖 *AI ПРОВЕРКА*\n` +
            `✓ Статус: ${result.ai.verified ? 'Проверено' : 'Не проверено'}\n` +
            `✓ Уверенность: ${result.ai.confidence}%\n` +
            `✓ Коррекция: x${result.ai.correctionFactor}\n` +
            `💡 ${result.ai.notes}\n\n` +
            `━━━━━━━━━━━━━━━━━━━━━\n\n` +
            `📝 *ОТЧЕТ AI:*\n${result.report}\n\n` +
            `✅ *Обработка завершена!*`;
        
        await bot.sendMessage(chatId, resultMessage, {
            parse_mode: 'Markdown',
            ...getMainMenu()
        });
        
        logger.success(`✅ Результат отправлен пользователю ${chatId}`);

    } catch (error) {
        logger.error('❌ Ошибка при подсчете посетителей', error);
        
        await bot.sendMessage(
            chatId,
            `❌ *Ошибка при обработке видео*\n\n` +
            `Причина: ${error.message}\n\n` +
            `Попробуйте еще раз или выберите другую камеру/дату.`,
            {
                parse_mode: 'Markdown',
                ...getMainMenu()
            }
        );
    }
}

module.exports = {
    handleStart,
    handleCameraSelection,
    handleDateSelection,
    handleCount
};
