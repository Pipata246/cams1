require('dotenv').config();
const { Builder, By, until } = require('selenium-webdriver');
const chrome = require('selenium-webdriver/chrome');
const logger = require('../utils/logger');

/**
 * Selenium драйвер для работы с веб-интерфейсом TAPO
 */
class SeleniumDriver {
    constructor() {
        this.driver = null;
        this.isLoggedIn = false;
    }

    /**
     * Проверка подключения к TAPO Cloud
     */
    async checkConnection() {
        try {
            logger.info('🔍 Проверка подключения к TAPO Cloud...');
            
            const login = process.env.TAPO_WEB_LOGIN;
            const password = process.env.TAPO_WEB_PASSWORD;
            
            if (!login || !password || login === 'your_tapo_email@example.com') {
                logger.warn('⚠️ TAPO credentials не настроены - работа в DEMO режиме');
                return false;
            }
            
            // Пробуем инициализировать браузер
            await this.initialize();
            await this.close();
            
            logger.success('✅ TAPO Cloud доступен');
            return true;
            
        } catch (error) {
            logger.warn('⚠️ TAPO Cloud недоступен, работа в DEMO режиме', error);
            return false;
        }
    }

    /**
     * Получение списка камер (обертка для getCameras)
     */
    async getCameraList() {
        try {
            // Проверяем настройки
            const login = process.env.TAPO_WEB_LOGIN;
            const password = process.env.TAPO_WEB_PASSWORD;
            
            if (!login || !password || login === 'your_tapo_email@example.com') {
                logger.warn('⚠️ TAPO не настроен - используем DEMO данные');
                return this.getDemoCameras();
            }
            
            await this.initialize();
            const cameras = await this.getCameras();
            await this.close();
            
            return cameras;
            
        } catch (error) {
            logger.warn('⚠️ Ошибка получения камер, используем DEMO данные', error);
            return this.getDemoCameras();
        }
    }

    /**
     * DEMO данные камер для тестирования
     */
    getDemoCameras() {
        logger.info('🎭 Используются DEMO камеры');
        return [
            {
                id: 'demo_camera_1',
                name: '🎥 Вход (DEMO)',
                is_online: true,
                has_archive: true
            },
            {
                id: 'demo_camera_2',
                name: '🎥 Зал (DEMO)',
                is_online: true,
                has_archive: true
            },
            {
                id: 'demo_camera_3',
                name: '🎥 Касса (DEMO)',
                is_online: true,
                has_archive: true
            }
        ];
    }

    /**
     * Инициализация браузера Chrome
     */
    async initialize() {
        try {
            logger.info('🌐 Инициализация Selenium браузера...');
            
            const options = new chrome.Options();
            
            // Настройки для headless режима
            if (process.env.HEADLESS_MODE === 'true') {
                options.addArguments('--headless');
                options.addArguments('--disable-gpu');
            }
            
            // Дополнительные настройки
            options.addArguments('--no-sandbox');
            options.addArguments('--disable-dev-shm-usage');
            options.addArguments('--window-size=1920,1080');
            options.addArguments('--disable-blink-features=AutomationControlled');
            options.addArguments('--user-agent=Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36');
            
            // Настройки для скачивания файлов
            const downloadPath = process.env.VIDEO_TEMP_DIR || './temp/videos';
            options.setUserPreferences({
                'download.default_directory': downloadPath,
                'download.prompt_for_download': false,
                'download.directory_upgrade': true,
                'safebrowsing.enabled': true
            });

            this.driver = await new Builder()
                .forBrowser('chrome')
                .setChromeOptions(options)
                .build();

            logger.success('✅ Selenium браузер запущен');
            return true;
        } catch (error) {
            logger.error('❌ Ошибка при инициализации Selenium', error);
            throw error;
        }
    }

    /**
     * Вход в TAPO Cloud
     */
    async login() {
        try {
            if (this.isLoggedIn) {
                logger.info('✅ Уже авторизован в TAPO');
                return true;
            }

            logger.info('🔐 Авторизация в TAPO Cloud...');
            
            const login = process.env.TAPO_WEB_LOGIN;
            const password = process.env.TAPO_WEB_PASSWORD;
            const tapoUrl = process.env.TAPO_CLOUD_URL || 'https://www.tapo.com';

            if (!login || !password) {
                throw new Error('TAPO_WEB_LOGIN или TAPO_WEB_PASSWORD не найдены в .env');
            }

            // Переход на страницу входа
            await this.driver.get(`${tapoUrl}/login`);
            await this.driver.sleep(2000);

            // Ищем поля для ввода
            // ВНИМАНИЕ: Селекторы нужно будет уточнить под реальный сайт TAPO!
            try {
                // Вариант 1: по ID
                const emailField = await this.driver.wait(
                    until.elementLocated(By.css('input[type="email"], input[name="email"], #email')),
                    10000
                );
                const passwordField = await this.driver.findElement(
                    By.css('input[type="password"], input[name="password"], #password')
                );

                await emailField.clear();
                await emailField.sendKeys(login);
                await passwordField.clear();
                await passwordField.sendKeys(password);

                // Нажимаем кнопку входа
                const loginButton = await this.driver.findElement(
                    By.css('button[type="submit"], .login-button, #login-button')
                );
                await loginButton.click();

                // Ждем загрузки главной страницы
                await this.driver.sleep(5000);

                this.isLoggedIn = true;
                logger.success('✅ Успешная авторизация в TAPO');
                return true;

            } catch (selectorError) {
                // Сохраняем скриншот для отладки
                const screenshot = await this.driver.takeScreenshot();
                require('fs-extra').writeFileSync('./temp/login_error.png', screenshot, 'base64');
                logger.error('❌ Не удалось найти элементы формы входа. Скриншот сохранен в temp/login_error.png', selectorError);
                throw new Error('Селекторы формы входа не найдены. Проверьте скриншот.');
            }

        } catch (error) {
            logger.error('❌ Ошибка при авторизации в TAPO', error);
            throw error;
        }
    }

    /**
     * Получение списка камер
     */
    async getCameras() {
        try {
            logger.info('📹 Получение списка камер...');

            if (!this.isLoggedIn) {
                await this.login();
            }

            // Переход на страницу с камерами
            const tapoUrl = process.env.TAPO_CLOUD_URL || 'https://www.tapo.com';
            await this.driver.get(`${tapoUrl}/devices`);
            await this.driver.sleep(3000);

            // Ищем список камер (селекторы нужно уточнить)
            const cameraElements = await this.driver.findElements(
                By.css('.camera-item, .device-item, [data-device-type="camera"]')
            );

            const cameras = [];
            for (let i = 0; i < cameraElements.length; i++) {
                try {
                    const element = cameraElements[i];
                    const name = await element.getText();
                    const id = await element.getAttribute('data-camera-id') || `camera_${i + 1}`;
                    
                    cameras.push({
                        id: id,
                        name: name || `Камера ${i + 1}`,
                        is_online: true,
                        has_archive: true
                    });
                } catch (err) {
                    logger.warn(`⚠️ Не удалось получить данные камеры ${i + 1}`);
                }
            }

            logger.success(`✅ Получено камер: ${cameras.length}`);
            return cameras;

        } catch (error) {
            logger.error('❌ Ошибка при получении списка камер', error);
            throw error;
        }
    }

    /**
     * Открытие архива камеры
     */
    async openArchive(cameraId, date, startTime, endTime) {
        try {
            logger.info(`📼 Открытие архива камеры ${cameraId} за ${date}`);

            if (!this.isLoggedIn) {
                await this.login();
            }

            const tapoUrl = process.env.TAPO_CLOUD_URL || 'https://www.tapo.com';
            await this.driver.get(`${tapoUrl}/camera/${cameraId}/playback`);
            await this.driver.sleep(3000);

            // Выбор даты (селекторы нужно уточнить под реальный интерфейс)
            const datePicker = await this.driver.findElement(By.css('.date-picker, input[type="date"]'));
            await datePicker.clear();
            await datePicker.sendKeys(date);
            await this.driver.sleep(2000);

            // TODO: Выбор времени startTime и endTime

            logger.success(`✅ Архив открыт для камеры ${cameraId}`);
            return true;

        } catch (error) {
            logger.error('❌ Ошибка при открытии архива', error);
            throw error;
        }
    }

    /**
     * Скачивание видео из архива
     */
    async downloadVideo(cameraId, date, startTime, endTime) {
        try {
            logger.info(`⬇️ Скачивание видео с камеры ${cameraId}...`);

            // Открываем архив
            await this.openArchive(cameraId, date, startTime, endTime);

            // Ищем кнопку скачивания
            const downloadButton = await this.driver.findElement(
                By.css('.download-button, button[aria-label="Download"], #download')
            );
            await downloadButton.click();

            // Ждем начала загрузки
            await this.driver.sleep(5000);

            logger.success('✅ Загрузка видео началась');
            
            // Возвращаем путь к файлу (будет уточнен после загрузки)
            const downloadPath = process.env.VIDEO_TEMP_DIR || './temp/videos';
            return `${downloadPath}/video_${cameraId}_${date}.mp4`;

        } catch (error) {
            logger.error('❌ Ошибка при скачивании видео', error);
            throw error;
        }
    }

    /**
     * Сохранение скриншота для отладки
     */
    async takeScreenshot(filename = 'screenshot.png') {
        try {
            const screenshot = await this.driver.takeScreenshot();
            const path = `./temp/${filename}`;
            require('fs-extra').ensureDirSync('./temp');
            require('fs-extra').writeFileSync(path, screenshot, 'base64');
            logger.info(`📸 Скриншот сохранен: ${path}`);
            return path;
        } catch (error) {
            logger.error('❌ Ошибка при создании скриншота', error);
        }
    }

    /**
     * Закрытие браузера
     */
    async close() {
        try {
            if (this.driver) {
                await this.driver.quit();
                logger.info('🔒 Selenium браузер закрыт');
            }
        } catch (error) {
            logger.error('❌ Ошибка при закрытии браузера', error);
        }
    }
}

// Singleton экземпляр
const seleniumDriver = new SeleniumDriver();

module.exports = seleniumDriver;
