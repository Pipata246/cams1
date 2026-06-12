require('dotenv').config();

module.exports = {
    telegram: {
        token: process.env.TELEGRAM_BOT_TOKEN
    },
    supabase: {
        url: process.env.SUPABASE_URL,
        anonKey: process.env.SUPABASE_ANON_KEY,
        serviceRoleKey: process.env.SUPABASE_SERVICE_ROLE_KEY
    },
    ivideon: {
        apiToken: process.env.IVIDEON_API_TOKEN,
        apiUrl: process.env.IVIDEON_API_URL || 'https://openapi.ivideon.com/v2'
    }
};
