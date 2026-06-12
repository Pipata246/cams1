require('dotenv').config();
const { createClient } = require('@supabase/supabase-js');

// Проверка наличия конфигурации Supabase
if (!process.env.SUPABASE_URL || !process.env.SUPABASE_ANON_KEY || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
    console.error('❌ Ошибка: Не все ключи Supabase найдены в .env файле');
    console.log('📝 Добавьте в .env:');
    console.log('   SUPABASE_URL=your_supabase_url');
    console.log('   SUPABASE_ANON_KEY=your_supabase_anon_key');
    console.log('   SUPABASE_SERVICE_ROLE_KEY=your_supabase_service_role_key');
    process.exit(1);
}

// Создание клиента Supabase с анонимным ключом (для чтения)
const supabase = createClient(
    process.env.SUPABASE_URL,
    process.env.SUPABASE_ANON_KEY
);

// Создание клиента Supabase с service_role ключом (для операций с полными правами)
const supabaseAdmin = createClient(
    process.env.SUPABASE_URL,
    process.env.SUPABASE_SERVICE_ROLE_KEY,
    {
        auth: {
            autoRefreshToken: false,
            persistSession: false
        }
    }
);

/**
 * Сохранение или обновление пользователя в базе данных
 * @param {Object} user - Объект пользователя из Telegram
 * @returns {Promise<Object>} Результат операции
 */
async function saveUser(user) {
    try {
        const userData = {
            telegram_id: user.id,
            username: user.username || null,
            first_name: user.first_name || null,
            last_name: user.last_name || null,
            language_code: user.language_code || null,
            is_bot: user.is_bot || false,
            last_interaction: new Date().toISOString(),
            updated_at: new Date().toISOString()
        };

        // Используем supabaseAdmin для операций записи (service_role key)
        // Проверяем существует ли пользователь
        const { data: existingUser, error: selectError } = await supabaseAdmin
            .from('users')
            .select('id, telegram_id')
            .eq('telegram_id', user.id)
            .single();

        if (selectError && selectError.code !== 'PGRST116') {
            // PGRST116 = запись не найдена (это нормально)
            throw selectError;
        }

        if (existingUser) {
            // Обновляем существующего пользователя
            const { data, error } = await supabaseAdmin
                .from('users')
                .update(userData)
                .eq('telegram_id', user.id)
                .select()
                .single();

            if (error) throw error;

            console.log(`✅ Пользователь обновлен: ${user.first_name} (ID: ${user.id})`);
            return { success: true, data, isNew: false };
        } else {
            // Создаем нового пользователя
            const { data, error } = await supabaseAdmin
                .from('users')
                .insert([userData])
                .select()
                .single();

            if (error) throw error;

            console.log(`🆕 Новый пользователь сохранен: ${user.first_name} (ID: ${user.id})`);
            return { success: true, data, isNew: true };
        }
    } catch (error) {
        console.error('❌ Ошибка при сохранении пользователя:', error.message);
        return { success: false, error: error.message };
    }
}

/**
 * Получение пользователя по telegram_id
 * @param {number} telegramId - ID пользователя в Telegram
 * @returns {Promise<Object|null>} Данные пользователя или null
 */
async function getUser(telegramId) {
    try {
        const { data, error } = await supabase
            .from('users')
            .select('*')
            .eq('telegram_id', telegramId)
            .single();

        if (error) throw error;

        return data;
    } catch (error) {
        console.error('❌ Ошибка при получении пользователя:', error.message);
        return null;
    }
}

/**
 * Получение статистики по пользователям
 * @returns {Promise<Object>} Статистика
 */
async function getUserStats() {
    try {
        const { count, error } = await supabase
            .from('users')
            .select('*', { count: 'exact', head: true });

        if (error) throw error;

        return { totalUsers: count };
    } catch (error) {
        console.error('❌ Ошибка при получении статистики:', error.message);
        return { totalUsers: 0 };
    }
}

module.exports = {
    supabase,
    supabaseAdmin,
    saveUser,
    getUser,
    getUserStats
};
