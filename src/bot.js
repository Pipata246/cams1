require('dotenv').config();
const TelegramBot = require('node-telegram-bot-api');
const logger = require('./utils/logger');
const sessionManager = require('./utils/sessionManager');
const { saveUser, getUserStats } = require('./services/database');
const { checkApiConnection } = require('./services/ivideon');
const { getMainMenu, getDateMenu } = require('./keyboards');
const { handleStart, handleCameraSelection, handleDateSelection, handleCount } = require('./handlers');

logger.separator();
logger.info('🚀 Запуск Telegram бота...');

// Проверка наличия токена
if (!process.env.TELEGRAM_BOT_TOKEN) {
    logger.error('TELEGRAM_BOT_TOKEN не найден в .env файле');
    process.exit(1);
}

// Создание бота
const bot = new TelegramBot(process.env.TELEGRAM_BOT_TOKEN, { polling: true });

logger.success('🤖 Telegram бот успешно создан');

// Проверка подключения к Ivideon API
(async () => {
    try {
        await checkApiConnection();
        logger.info('⏳ Бот готов к работе, ожидание сообщений...');
        logger.separator();
    } catch (error) {
        logger.error('Критическая ошибка при инициализации', error);
        process.exit(1);
    }
})();

// Обработка команды /start
bot.onText(/\/start/, async (msg) => {
    try {
        await handleStart(bot, msg);
    } catch (error) {
        logger.error('Ошибка в обработчике /start', error);
    }
});

// Обработка callback запросов (нажатия на кнопки)
bot.on('callback_query', async (query) => {
    const chatId = query.message.chat.id;
    const data = query.data;

    try {
        // Отвечаем на callback чтобы убрать "часики" загрузки
        await bot.answerCallbackQuery(query.id);
        
        logger.info(`👆 Callback от пользователя ${chatId}: ${data}`);

        if (data === 'select_camera') {
            await handleCameraSelection(bot, chatId);
            
        } else if (data.startsWith('camera_')) {
            // Формат: camera_ID_NAME
            const parts = data.split('_');
            const cameraId = parts[1];
            const cameraName = decodeURIComponent(parts.slice(2).join('_'));
            
            // Сохраняем выбор в сессию
            sessionManager.setCamera(chatId, cameraId, cameraName);
            
            logger.info(`📹 Выбрана камера: ${cameraName} (ID: ${cameraId})`);
            await bot.sendMessage(
                chatId,
                `✅ Вы выбрали: *${cameraName}*\n\nТеперь выберите или введите дату:`,
                { parse_mode: 'Markdown', ...getDateMenu() }
            );
            
        } else if (data === 'select_date') {
            await bot.sendMessage(
                chatId,
                '📅 *Введите дату в формате ДД.ММ.ГГГГ*\n\nНапример: `12.06.2026`',
                { parse_mode: 'Markdown' }
            );
            
        } else if (data.startsWith('date_')) {
            const date = data.replace('date_', '');
            sessionManager.setDate(chatId, date);
            
            const session = sessionManager.getData(chatId);
            await handleDateSelection(bot, chatId, date);
            
        } else if (data === 'start_count') {
            const session = sessionManager.getData(chatId);
            
            if (!session.cameraId || !session.date) {
                logger.warn(`⚠️  Неполная сессия для пользователя ${chatId}`);
                await bot.sendMessage(
                    chatId,
                    '❌ Ошибка: не выбрана камера или дата. Начните сначала.',
                    getMainMenu()
                );
                return;
            }
            
            await handleCount(bot, chatId, session.cameraId, session.cameraName, session.date);
            sessionManager.clearSession(chatId);
            
        } else if (data === 'stats') {
            const stats = await getUserStats();
            await bot.sendMessage(
                chatId,
                `📊 *Статистика бота*\n\n👥 Всего пользователей: ${stats.totalUsers}`,
                { parse_mode: 'Markdown', ...getMainMenu() }
            );
            
        } else if (data === 'help') {
            const helpText = `📖 *Помощь*\n\n` +
                `Этот бот помогает подсчитывать уникальных посетителей по данным с камер.\n\n` +
                `*Как использовать:*\n` +
                `1️⃣ Выберите камеру\n` +
                `2️⃣ Выберите дату\n` +
                `3️⃣ Получите результаты\n\n` +
                `💡 *Режим работы:* DEMO\n` +
                `Используются тестовые данные для демонстрации функционала.`;
            
            await bot.sendMessage(chatId, helpText, {
                parse_mode: 'Markdown',
                ...getMainMenu()
            });
            
        } else if (data === 'back_to_menu') {
            sessionManager.clearSession(chatId);
            await bot.sendMessage(chatId, '🏠 Главное меню:', getMainMenu());
        }
    } catch (error) {
        logger.error(`Ошибка при обработке callback ${data}`, error);
        await bot.sendMessage(chatId, '❌ Произошла ошибка. Попробуйте еще раз.', getMainMenu());
    }
});

// Обработка текстовых сообщений (для ввода даты)
bot.on('message', async (msg) => {
    // Пропускаем команды и callback
    if (msg.text && (msg.text.startsWith('/') || !msg.text)) return;
    
    const chatId = msg.chat.id;
    const text = msg.text;

    try {
        // Проверка на формат даты ДД.ММ.ГГГГ
        const dateRegex = /^(\d{2})\.(\d{2})\.(\d{4})$/;
        if (text && dateRegex.test(text)) {
            logger.info(`📅 Пользователь ${chatId} ввел дату: ${text}`);
            
            sessionManager.setDate(chatId, text);
            await handleDateSelection(bot, chatId, text);
        }
    } catch (error) {
        logger.error('Ошибка при обработке текстового сообщения', error);
    }
});

// Обработка ошибок
bot.on('polling_error', (error) => {
    logger.error('❌ Ошибка polling', error);
});

bot.on('error', (error) => {
    logger.error('❌ Ошибка бота', error);
});

module.exports = bot;

// Обработка команды /start
bot.onText(/\/start/, async (msg) => {
    await handleStart(bot, msg);
});

// Обработка callback запросов (нажатия на кнопки)
bot.on('callback_query', async (query) => {
    const chatId = query.message.chat.id;
    const data = query.data;

    try {
        // Отвечаем на callback чтобы убрать "часики" загрузки
        await bot.answerCallbackQuery(query.id);

        if (data === 'select_camera') {
            await handleCameraSelection(bot, chatId);
        } else if (data.startsWith('camera_')) {
            const cameraId = data.replace('camera_', '');
            await bot.sendMessage(chatId, `📹 Вы выбрали камеру: ${cameraId}\n\nТеперь выберите или введите дату:`, getDateMenu());
        } else if (data === 'select_date') {
            await bot.sendMessage(chatId, '📅 Введите дату в формате ДД.ММ.ГГГГ\nНапример: 12.06.2026');
        } else if (data.startsWith('date_')) {
            const date = data.replace('date_', '');
            await handleDateSelection(bot, chatId, date);
        } else if (data === 'start_count') {
            await handleCount(bot, chatId);
        } else if (data === 'back_to_menu') {
            await bot.sendMessage(chatId, '🏠 Главное меню:', getMainMenu());
        }
    } catch (error) {
        console.error('❌ Ошибка при обработке callback:', error.message);
        await bot.sendMessage(chatId, '❌ Произошла ошибка. Попробуйте еще раз.');
    }
});

// Обработка текстовых сообщений (для ввода даты)
bot.on('message', async (msg) => {
    // Пропускаем команды
    if (msg.text && msg.text.startsWith('/')) return;
    
    const chatId = msg.chat.id;
    const text = msg.text;

    // Проверка на формат даты ДД.ММ.ГГГГ
    const dateRegex = /^(\d{2})\.(\d{2})\.(\d{4})$/;
    if (text && dateRegex.test(text)) {
        await handleDateSelection(bot, chatId, text);
    }
});

// Обработка ошибок
bot.on('polling_error', (error) => {
    console.error('❌ Ошибка polling:', error.message);
});

bot.on('error', (error) => {
    console.error('❌ Ошибка бота:', error.message);
});

module.exports = bot;
