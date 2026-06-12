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

// ============================================
// МЕТОДЫ ДЛЯ РАБОТЫ С КАМЕРАМИ
// ============================================

/**
 * Синхронизация камер из TAPO Cloud в БД
 * @param {Array} camerasFromTapo - Массив камер из TAPO Cloud
 * @returns {Promise<Object>} Результат синхронизации
 */
async function syncCameras(camerasFromTapo) {
    try {
        console.log(`🔄 Синхронизация ${camerasFromTapo.length} камер с БД...`);
        console.log('📋 Камеры из TAPO:', camerasFromTapo.map(c => `${c.id}: ${c.name}`).join(', '));
        
        const results = {
            added: 0,
            updated: 0,
            deleted: 0,
            errors: []
        };

        // Получаем текущие камеры из БД
        console.log('📡 Получение текущих камер из БД...');
        const { data: dbCameras, error: selectError } = await supabaseAdmin
            .from('cameras')
            .select('id');

        if (selectError) {
            console.error('❌ Ошибка получения камер из БД:', selectError);
            throw selectError;
        }

        console.log(`💾 Камер в БД: ${dbCameras.length}`);

        const dbCameraIds = new Set(dbCameras.map(c => c.id));
        const tapoCameraIds = new Set(camerasFromTapo.map(c => c.id));

        // Обрабатываем каждую камеру из TAPO
        for (const camera of camerasFromTapo) {
            try {
                const cameraData = {
                    id: camera.id,
                    name: camera.name,
                    is_online: camera.is_online !== false,
                    has_archive: camera.has_archive !== false,
                    last_sync_at: new Date().toISOString()
                };

                if (dbCameraIds.has(camera.id)) {
                    // Обновляем существующую камеру
                    console.log(`🔄 Обновление камеры: ${camera.id} (${camera.name})`);
                    const { error } = await supabaseAdmin
                        .from('cameras')
                        .update(cameraData)
                        .eq('id', camera.id);

                    if (error) throw error;
                    results.updated++;
                } else {
                    // Добавляем новую камеру
                    console.log(`➕ Добавление новой камеры: ${camera.id} (${camera.name})`);
                    const { error } = await supabaseAdmin
                        .from('cameras')
                        .insert([cameraData]);

                    if (error) throw error;
                    results.added++;
                }
            } catch (error) {
                console.error(`❌ Ошибка для камеры ${camera.id}:`, error.message);
                results.errors.push(`Ошибка для камеры ${camera.id}: ${error.message}`);
            }
        }

        // Удаляем камеры, которых больше нет в TAPO
        for (const dbCameraId of dbCameraIds) {
            if (!tapoCameraIds.has(dbCameraId)) {
                try {
                    console.log(`➖ Удаление камеры из БД: ${dbCameraId}`);
                    const { error } = await supabaseAdmin
                        .from('cameras')
                        .delete()
                        .eq('id', dbCameraId);

                    if (error) throw error;
                    results.deleted++;
                } catch (error) {
                    console.error(`❌ Ошибка при удалении камеры ${dbCameraId}:`, error.message);
                    results.errors.push(`Ошибка при удалении камеры ${dbCameraId}: ${error.message}`);
                }
            }
        }

        console.log(`✅ Синхронизация завершена: +${results.added}, ~${results.updated}, -${results.deleted}`);
        
        if (results.errors.length > 0) {
            console.warn('⚠️ Ошибки при синхронизации:', results.errors);
        }
        
        return {
            success: true,
            results
        };

    } catch (error) {
        console.error('❌ Критическая ошибка при синхронизации камер:', error.message);
        return {
            success: false,
            error: error.message
        };
    }
}

/**
 * Получение списка камер из БД
 * @param {boolean} onlineOnly - Только онлайн камеры
 * @returns {Promise<Array>} Массив камер
 */
async function getCameras(onlineOnly = false) {
    try {
        console.log(`📡 Запрос камер из БД (onlineOnly: ${onlineOnly})...`);
        
        let query = supabase
            .from('cameras')
            .select('*')
            .order('name', { ascending: true });

        if (onlineOnly) {
            query = query.eq('is_online', true);
        }

        const { data, error } = await query;

        if (error) {
            console.error('❌ Ошибка получения камер:', error);
            throw error;
        }

        console.log(`✅ Получено камер: ${data?.length || 0}`);
        if (data && data.length > 0) {
            console.log('📋 Список камер:', data.map(c => `${c.id}: ${c.name} (${c.is_online ? 'online' : 'offline'})`).join(', '));
        }

        return data || [];
    } catch (error) {
        console.error('❌ Ошибка при получении камер из БД:', error.message);
        return [];
    }
}

/**
 * Получение информации о камере по ID
 * @param {string} cameraId - ID камеры
 * @returns {Promise<Object|null>} Данные камеры
 */
async function getCamera(cameraId) {
    try {
        const { data, error } = await supabase
            .from('cameras')
            .select('*')
            .eq('id', cameraId)
            .single();

        if (error) throw error;

        return data;
    } catch (error) {
        console.error(`❌ Ошибка при получении камеры ${cameraId}:`, error.message);
        return null;
    }
}

/**
 * Проверка существования камеры
 * @param {string} cameraId - ID камеры
 * @returns {Promise<boolean>} Существует ли камера
 */
async function cameraExists(cameraId) {
    try {
        console.log(`🔍 Проверка существования камеры: ${cameraId}`);
        
        const { data, error } = await supabase
            .from('cameras')
            .select('id')
            .eq('id', cameraId)
            .single();

        if (error && error.code !== 'PGRST116') {
            console.error(`❌ Ошибка проверки камеры ${cameraId}:`, error);
            throw error;
        }

        const exists = !!data;
        console.log(`${exists ? '✅' : '❌'} Камера ${cameraId} ${exists ? 'найдена' : 'НЕ найдена'} в БД`);
        
        return exists;
    } catch (error) {
        console.error(`❌ Ошибка при проверке камеры ${cameraId}:`, error.message);
        return false;
    }
}

/**
 * Получение времени последней синхронизации
 * @returns {Promise<Date|null>} Время последней синхронизации
 */
async function getLastSyncTime() {
    try {
        const { data, error } = await supabase
            .from('cameras')
            .select('last_sync_at')
            .order('last_sync_at', { ascending: false })
            .limit(1)
            .single();

        if (error && error.code !== 'PGRST116') {
            throw error;
        }

        return data ? new Date(data.last_sync_at) : null;
    } catch (error) {
        console.error('❌ Ошибка при получении времени синхронизации:', error.message);
        return null;
    }
}

module.exports = {
    supabase,
    supabaseAdmin,
    saveUser,
    getUser,
    getUserStats,
    // Методы для камер
    syncCameras,
    getCameras,
    getCamera,
    cameraExists,
    getLastSyncTime
};
