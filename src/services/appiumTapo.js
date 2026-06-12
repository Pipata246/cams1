require('dotenv').config();
const { remote } = require('webdriverio');
const logger = require('../utils/logger');
const { exec } = require('child_process');
const { promisify } = require('util');

const execPromise = promisify(exec);

/**
 * Appium driver для TAPO через Docker Android Emulator (для VPS)
 * Работает полностью в консольном режиме без GUI
 */
class AppiumTapoDriver {
    constructor() {
        this.driver = null;
        this.isLoggedIn = false;
        this.useDocker = process.env.USE_DOCKER_EMULATOR === 'true';
    }

    /**
     * Проверка и установка TAPO App через ADB
     */
    async installTapoApp() {
        try {
            logger.info('📦 Проверка установки TAPO App...');
            
            // Проверяем установлен ли TAPO
            const { stdout } = await execPromise('adb shell pm list packages | grep com.tplink.iot');
            
            if (stdout.includes('com.tplink.iot')) {
                logger.success('✅ TAPO App уже установлен');
                return true;
            }

            logger.warn('⚠️ TAPO App не установлен');
            logger.info('💡 Скачиваем APK с APKPure...');

            // TODO: Автоматическое скачивание и установка APK
            // wget https://d.apkpure.com/b/APK/com.tplink.iot -O tapo.apk
            // adb install tapo.apk

            return false;

        } catch (error) {
            logger.error('❌ Ошибка проверки TAPO App', error);
            return false;
        }
    }

    /**
     * Инициализация Appium драйвера для Docker эмулятора
     */
    async initialize() {
        try {
            logger.info('📱 Инициализация Appium для Docker Android...');
            
            const capabilities = {
                platformName: 'Android',
                'appium:deviceName': 'emulator-5554',
                'appium:automationName': 'UiAutomator2',
                'appium:udid': 'emulator-5554',
                
                // TAPO App
                'appium:appPackage': 'com.tplink.iot',
                'appium:appActivity': 'com.tplink.iot.view.login.SplashActivity',
                
                // Настройки для headless режима
                'appium:noReset': true,
                'appium:autoGrantPermissions': true,
                'appium:newCommandTimeout': 300,
                'appium:adbExecTimeout': 60000,
                
                // Отключаем анимации для скорости
                'appium:settings[disableWindowAnimation]': true
            };

            const host = this.useDocker ? 
                (process.env.DOCKER_HOST || 'localhost') : 
                (process.env.APPIUM_HOST || 'localhost');
            
            const port = parseInt(process.env.APPIUM_PORT) || 4723;

            logger.info(`🔌 Подключение к Appium: ${host}:${port}`);

            this.driver = await remote({
                protocol: 'http',
                hostname: host,
                port: port,
                path: '/wd/hub',
                capabilities,
                logLevel: 'error'
            });

            logger.success('✅ Appium драйвер подключен!');
            return true;
            
        } catch (error) {
            logger.error('❌ Ошибка подключения к Appium', error);
            throw error;
        }
    }

    /**
     * Вход в TAPO через ADB input (быстрее чем UI автоматизация)
     */
    async loginViaADB() {
        try {
            logger.info('🔐 Авторизация через ADB input...');
            
            const username = process.env.TAPO_WEB_LOGIN;
            const password = process.env.TAPO_WEB_PASSWORD;

            // Запускаем TAPO App
            await execPromise('adb shell am start -n com.tplink.iot/.view.login.SplashActivity');
            await this.sleep(5000);

            // Вводим email через ADB input
            await execPromise(`adb shell input text "${username.replace('@', '\\@')}"`);
            await this.sleep(500);
            
            // Tab для перехода к полю пароля
            await execPromise('adb shell input keyevent 61'); // KEYCODE_TAB
            await this.sleep(500);
            
            // Вводим пароль
            await execPromise(`adb shell input text "${password}"`);
            await this.sleep(500);
            
            // Enter для входа
            await execPromise('adb shell input keyevent 66'); // KEYCODE_ENTER
            await this.sleep(5000);

            this.isLoggedIn = true;
            logger.success('✅ Авторизация выполнена через ADB');
            return true;

        } catch (error) {
            logger.error('❌ Ошибка авторизации через ADB', error);
            throw error;
        }
    }

    /**
     * Вход в TAPO (UI автоматизация)
     */
    async login() {
        try {
            if (this.isLoggedIn) {
                logger.info('✅ Уже авторизован');
                return true;
            }

            // Пробуем быстрый вход через ADB
            try {
                return await this.loginViaADB();
            } catch (e) {
                logger.warn('⚠️ ADB вход не сработал, используем UI автоматизацию');
            }

            logger.info('🔐 Авторизация через UI...');
            
            const username = process.env.TAPO_WEB_LOGIN;
            const password = process.env.TAPO_WEB_PASSWORD;

            await this.driver.pause(3000);

            // Проверяем авторизованы ли уже
            const isLoggedIn = await this.checkIfLoggedIn();
            if (isLoggedIn) {
                this.isLoggedIn = true;
                return true;
            }

            // Ищем и заполняем поля
            try {
                const emailField = await this.driver.$('android=new UiSelector().className("android.widget.EditText").instance(0)');
                await emailField.setValue(username);

                const passwordField = await this.driver.$('android=new UiSelector().className("android.widget.EditText").instance(1)');
                await passwordField.setValue(password);

                const loginButton = await this.driver.$('android=new UiSelector().className("android.widget.Button").textContains("Log")');
                await loginButton.click();

                await this.driver.pause(5000);

                this.isLoggedIn = true;
                logger.success('✅ Авторизация выполнена!');
                return true;

            } catch (error) {
                logger.error('❌ Ошибка UI авторизации', error);
                throw new Error('Войдите в TAPO App вручную ОДИН РАЗ через noVNC (порт 6080)');
            }

        } catch (error) {
            logger.error('❌ Ошибка авторизации', error);
            throw error;
        }
    }

    /**
     * Проверка авторизации
     */
    async checkIfLoggedIn() {
        try {
            const homeElement = await this.driver.$('android=new UiSelector().textContains("Home")');
            return await homeElement.isDisplayed();
        } catch (e) {
            return false;
        }
    }

    /**
     * Получение списка камер через UI Dump (быстрее чем поэлементно)
     */
    async getCameraList() {
        try {
            logger.info('📹 Получение списка камер...');

            if (!this.driver) {
                await this.initialize();
            }
            
            if (!this.isLoggedIn) {
                await this.login();
            }

            await this.driver.pause(3000);

            // Получаем XML дамп UI для парсинга
            const pageSource = await this.driver.getPageSource();
            
            // Парсим камеры из XML
            const cameras = this.parseCamerasFromXML(pageSource);

            if (cameras.length === 0) {
                throw new Error('Не найдены камеры в UI');
            }

            logger.success(`✅ Получено камер: ${cameras.length}`);
            
            await this.close();
            
            return cameras;

        } catch (error) {
            logger.error('❌ Ошибка получения камер', error);
            await this.close();
            throw error;
        }
    }

    /**
     * Парсинг камер из XML UI
     */
    parseCamerasFromXML(xml) {
        const cameras = [];
        
        try {
            // Ищем элементы с названиями камер
            const deviceNameRegex = /resource-id="com\.tplink\.iot:id\/tv_device_name"[^>]*>([^<]+)</g;
            const statusRegex = /resource-id="com\.tplink\.iot:id\/tv_device_status"[^>]*>(Online|Offline)/gi;
            
            let match;
            let index = 0;
            
            while ((match = deviceNameRegex.exec(xml)) !== null) {
                const name = match[1].trim();
                
                // Ищем статус для этой камеры
                let is_online = true;
                const statusMatch = statusRegex.exec(xml);
                if (statusMatch) {
                    is_online = statusMatch[1].toLowerCase() === 'online';
                }
                
                const id = `camera_${name.replace(/[^a-zA-Z0-9]/g, '_').toLowerCase()}`;
                
                cameras.push({
                    id,
                    name,
                    is_online,
                    has_archive: true
                });
                
                index++;
            }
            
            logger.info(`📋 Распарсено камер из XML: ${cameras.length}`);
            
        } catch (error) {
            logger.warn('⚠️ Ошибка парсинга XML', error);
        }
        
        return cameras;
    }

    /**
     * Открыть камеру
     */
    async openCamera(cameraName) {
        try {
            logger.info(`📹 Открытие камеры: ${cameraName}`);

            const cameraElement = await this.driver.$(`android=new UiSelector().textContains("${cameraName}")`);
            await cameraElement.click();
            await this.driver.pause(3000);

            logger.success(`✅ Камера открыта`);
            return true;

        } catch (error) {
            logger.error('❌ Ошибка открытия камеры', error);
            throw error;
        }
    }

    /**
     * Открыть архив (Playback)
     */
    async openPlayback(date) {
        try {
            logger.info(`📼 Открытие архива за ${date}`);

            const playbackButton = await this.driver.$('android=new UiSelector().textContains("Playback")');
            await playbackButton.click();
            await this.driver.pause(2000);

            // TODO: Выбор даты через календарь

            logger.success('✅ Архив открыт');
            return true;

        } catch (error) {
            logger.error('❌ Ошибка открытия архива', error);
            throw error;
        }
    }

    /**
     * DEMO данные
     */
    getDemoCameras() {
        logger.info('🎭 DEMO камеры (Appium не подключен)');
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
     * Утилита: задержка
     */
    sleep(ms) {
        return new Promise(resolve => setTimeout(resolve, ms));
    }

    /**
     * Закрытие
     */
    async close() {
        try {
            if (this.driver) {
                await this.driver.deleteSession();
                this.driver = null;
                this.isLoggedIn = false;
                logger.info('🔒 Appium сессия закрыта');
            }
        } catch (error) {
            logger.error('❌ Ошибка закрытия', error);
        }
    }
}

const appiumTapoDriver = new AppiumTapoDriver();

module.exports = appiumTapoDriver;
