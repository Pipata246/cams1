require('dotenv').config();
const TelegramBot = require('node-telegram-bot-api');
const logger = require('./utils/logger');
const sessionManager = require('./utils/sessionManager');
const { saveUser, getUserStats } = require('./services/database');
const seleniumDriver = require('./services/seleniumDriver');
const mashagptAI = require('./services/mashagptAI');
const { getMainMenu, getDateMenu } = require('./keyboards');
const { handleStart, handleCameraSelection, handleDateSelection, handleCount, handleSyncCameras } = require('./handlers');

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

// Проверка подключений
(async () => {
    try {
        logger.info('🔄 Проверка подключений...');
        
        // Проверяем TAPO Selenium
        const tapoAvailable = await seleniumDriver.checkConnection();
        if (tapoAvailable) {
            logger.success('✅ TAPO Cloud доступен');
        } else {
            logger.warn('⚠️ TAPO Cloud недоступен, будет использоваться DEMO режим');
        }
        
        // Проверяем MashaGPT AI
        const aiAvailable = await mashagptAI.testConnection();
        if (aiAvailable) {
            logger.success('✅ MashaGPT AI подключен');
        } else {
            logger.warn('⚠️ MashaGPT AI недоступен, AI проверка будет отключена');
        }
        
        logger.info('⏳ Бот готов к работе, ожидание сообщений...');
        logger.separator();
    } catch (error) {
        logger.warn('⚠️ Ошибка при проверке подключений, бот работает в ограниченном режиме', error);
        logger.separator();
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
            
        } else if (data === 'sync_cameras') {
            // Синхронизация камер с TAPO Cloud
            await handleSyncCameras(bot, chatId);
            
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
            
        } else if (data === 'help') {
            const helpText = `📖 *Помощь*\n\n` +
                `Этот бот помогает подсчитывать уникальных посетителей по данным с камер TAPO.\n\n` +
                `*Как использовать:*\n` +
                `1️⃣ Нажмите "🔄 Обновить камеры" для синхронизации с TAPO Cloud\n` +
                `2️⃣ Выберите камеру из списка\n` +
                `3️⃣ Выберите дату для анализа\n` +
                `4️⃣ Получите результаты с AI проверкой\n\n` +
                `*Возможности:*\n` +
                `• 📹 Автоматическая загрузка видео с TAPO Cloud\n` +
                `• 🤖 Подсчет посетителей с OpenCV\n` +
                `• 🧠 AI проверка результатов (MashaGPT)\n` +
                `• 📊 Детальные отчеты и статистика\n\n` +
                `💡 *Важно:* Камеры хранятся в базе данных. Обновляйте список при добавлении новых камер.`;
            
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
