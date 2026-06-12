/**
 * Главное меню бота
 */
function getMainMenu() {
    return {
        reply_markup: {
            inline_keyboard: [
                [{ text: '📹 Выбрать камеру', callback_data: 'select_camera' }],
                [{ text: '🔄 Обновить камеры', callback_data: 'sync_cameras' }],
                [{ text: 'ℹ️ Помощь', callback_data: 'help' }]
            ]
        }
    };
}

/**
 * Меню выбора камеры (динамическое из реальных данных)
 */
function getCameraMenu(cameras = []) {
    const keyboard = cameras.map(camera => {
        const status = camera.is_online ? '🟢' : '🔴';
        return [{
            text: `${status} ${camera.name}`,
            callback_data: `camera_${camera.id}_${encodeURIComponent(camera.name)}`
        }];
    });
    
    keyboard.push([{ text: '🔙 Назад', callback_data: 'back_to_menu' }]);
    
    return {
        reply_markup: {
            inline_keyboard: keyboard
        }
    };
}

/**
 * Меню выбора даты (быстрый выбор)
 */
function getDateMenu() {
    const today = new Date();
    const yesterday = new Date(today);
    yesterday.setDate(yesterday.getDate() - 1);
    
    const formatDate = (date) => {
        const day = String(date.getDate()).padStart(2, '0');
        const month = String(date.getMonth() + 1).padStart(2, '0');
        const year = date.getFullYear();
        return `${day}.${month}.${year}`;
    };

    return {
        reply_markup: {
            inline_keyboard: [
                [{ text: `📅 Сегодня (${formatDate(today)})`, callback_data: `date_${formatDate(today)}` }],
                [{ text: `📅 Вчера (${formatDate(yesterday)})`, callback_data: `date_${formatDate(yesterday)}` }],
                [{ text: '✍️ Ввести дату вручную', callback_data: 'select_date' }],
                [{ text: '🔙 Назад', callback_data: 'select_camera' }]
            ]
        }
    };
}

/**
 * Меню подтверждения подсчета
 */
function getConfirmMenu() {
    return {
        reply_markup: {
            inline_keyboard: [
                [{ text: '✅ Начать подсчет', callback_data: 'start_count' }],
                [{ text: '🔙 Назад к выбору даты', callback_data: 'select_camera' }],
                [{ text: '🏠 Главное меню', callback_data: 'back_to_menu' }]
            ]
        }
    };
}

module.exports = {
    getMainMenu,
    getCameraMenu,
    getDateMenu,
    getConfirmMenu
};
