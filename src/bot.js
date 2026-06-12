require('dotenv').config();
const TelegramBot = require('node-telegram-bot-api');
const logger = require('./utils/logger');
const sessionManager = require('./utils/sessionManager');
const { saveUser, getUserStats } = require('./services/database');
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

// Мгновенный старт без проверок
logger.success('✅ Бот готов к работе!');
logger.info('⏳ Ожидание сообщений...');
logger.info('💡 Appium подключится автоматически при синхронизации камер');
logger.separator();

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

        if (data === 'sync_cameras') {
            // Синхронизация камер с TAPO Cloud
            await handleSyncCameras(bot, chatId);
            
        } else if (data === 'show_cameras') {
            // Показать камеры из БД
            const { getCameras } = require('./services/database');
            const cameras = await getCameras();
            
            if (cameras.length === 0) {
                await bot.sendMessage(
                    chatId,
                    '❌ В базе данных нет камер.\n\n' +
                    '💡 Нажми "🔄 Обновить камеры из TAPO" для синхронизации.',
                    getMainMenu()
                );
            } else {
                let message = '📹 *Камеры в базе данных:*\n\n';
                cameras.forEach((cam, idx) => {
                    const status = cam.is_online ? '🟢' : '🔴';
                    message += `${idx + 1}. ${status} *${cam.name}*\n`;
                    message += `   ID: \`${cam.id}\`\n`;
                    message += `   Обновлено: ${new Date(cam.last_sync_at).toLocaleString('ru-RU')}\n\n`;
                });
                
                await bot.sendMessage(chatId, message, {
                    parse_mode: 'Markdown',
                    ...getMainMenu()
                });
            }
            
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
