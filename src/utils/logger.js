/**
 * Утилита для логирования с цветами и временными метками
 */

const colors = {
    reset: '\x1b[0m',
    bright: '\x1b[1m',
    dim: '\x1b[2m',
    
    // Цвета текста
    red: '\x1b[31m',
    green: '\x1b[32m',
    yellow: '\x1b[33m',
    blue: '\x1b[34m',
    magenta: '\x1b[35m',
    cyan: '\x1b[36m',
    white: '\x1b[37m',
    
    // Фоны
    bgRed: '\x1b[41m',
    bgGreen: '\x1b[42m',
    bgYellow: '\x1b[43m',
};

function getTimestamp() {
    const now = new Date();
    return now.toLocaleString('ru-RU', {
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit'
    });
}

const logger = {
    /**
     * Информационное сообщение
     */
    info(message, ...args) {
        console.log(
            `${colors.dim}[${getTimestamp()}]${colors.reset} ${colors.blue}ℹ️  INFO:${colors.reset}`,
            message,
            ...args
        );
    },

    /**
     * Успешное выполнение
     */
    success(message, ...args) {
        console.log(
            `${colors.dim}[${getTimestamp()}]${colors.reset} ${colors.green}✅ SUCCESS:${colors.reset}`,
            message,
            ...args
        );
    },

    /**
     * Предупреждение
     */
    warn(message, ...args) {
        console.warn(
            `${colors.dim}[${getTimestamp()}]${colors.reset} ${colors.yellow}⚠️  WARNING:${colors.reset}`,
            message,
            ...args
        );
    },

    /**
     * Ошибка
     */
    error(message, error, ...args) {
        console.error(
            `${colors.dim}[${getTimestamp()}]${colors.reset} ${colors.red}❌ ERROR:${colors.reset}`,
            message,
            ...args
        );
        
        if (error) {
            if (error.response) {
                // HTTP ошибка от axios
                console.error(`${colors.red}HTTP Status:${colors.reset}`, error.response.status);
                console.error(`${colors.red}Response Data:${colors.reset}`, JSON.stringify(error.response.data, null, 2));
                console.error(`${colors.red}Request URL:${colors.reset}`, error.config?.url);
            } else if (error.request) {
                // Запрос был отправлен, но ответа не получено
                console.error(`${colors.red}No Response Received${colors.reset}`);
                console.error(`${colors.red}Request:${colors.reset}`, error.request);
            } else {
                // Ошибка при настройке запроса
                console.error(`${colors.red}Error Message:${colors.reset}`, error.message);
            }
            
            if (error.stack) {
                console.error(`${colors.dim}Stack Trace:${colors.reset}\n`, error.stack);
            }
        }
    },

    /**
     * Отладочная информация
     */
    debug(message, data) {
        console.log(
            `${colors.dim}[${getTimestamp()}]${colors.reset} ${colors.cyan}🔍 DEBUG:${colors.reset}`,
            message
        );
        if (data !== undefined) {
            console.log(colors.cyan, JSON.stringify(data, null, 2), colors.reset);
        }
    },

    /**
     * API запрос
     */
    apiRequest(method, url, params) {
        console.log(
            `${colors.dim}[${getTimestamp()}]${colors.reset} ${colors.magenta}🌐 API REQUEST:${colors.reset}`,
            `${colors.bright}${method}${colors.reset}`,
            url
        );
        if (params) {
            console.log(`${colors.magenta}Params:${colors.reset}`, params);
        }
    },

    /**
     * API ответ
     */
    apiResponse(url, status, data) {
        const statusColor = status >= 200 && status < 300 ? colors.green : colors.red;
        console.log(
            `${colors.dim}[${getTimestamp()}]${colors.reset} ${colors.magenta}📥 API RESPONSE:${colors.reset}`,
            url,
            `${statusColor}[${status}]${colors.reset}`
        );
        if (data) {
            console.log(`${colors.dim}Response:${colors.reset}`, JSON.stringify(data, null, 2));
        }
    },

    /**
     * Разделитель для визуального отделения блоков
     */
    separator() {
        console.log(colors.dim + '═'.repeat(80) + colors.reset);
    }
};

module.exports = logger;
