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
    tapo: {
        webLogin: process.env.TAPO_WEB_LOGIN,
        webPassword: process.env.TAPO_WEB_PASSWORD,
        cloudUrl: process.env.TAPO_CLOUD_URL || 'https://www.tapo.com'
    },
    mashagpt: {
        apiKey: process.env.MASHAGPT_API_KEY,
        endpoint: process.env.MASHAGPT_ENDPOINT,
        model: process.env.MASHAGPT_MODEL || 'gemini-1.5-flash'
    },
    video: {
        tempDir: process.env.VIDEO_TEMP_DIR || './temp/videos',
        maxDurationHours: parseInt(process.env.MAX_VIDEO_DURATION_HOURS) || 3,
        frameSkip: parseInt(process.env.FRAME_SKIP) || 5,
        confidenceThreshold: parseFloat(process.env.CONFIDENCE_THRESHOLD) || 0.5,
        aiVerificationEnabled: process.env.AI_VERIFICATION_ENABLED === 'true'
    },
    selenium: {
        headless: process.env.HEADLESS_MODE === 'true',
        timeout: parseInt(process.env.SELENIUM_TIMEOUT) || 30000
    }
};
