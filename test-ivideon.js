require('dotenv').config();
const axios = require('axios');

const token = process.env.IVIDEON_API_TOKEN;

console.log('🧪 Тестирование Ivideon API...');
console.log('Token:', token ? token.substring(0, 20) + '...' : 'НЕ НАЙДЕН');
console.log('');

// Тест 1: JSON-RPC API
async function testJsonRpc() {
    console.log('📡 Тест 1: JSON-RPC API (api.ivideon.com)');
    try {
        const response = await axios.post('https://api.ivideon.com/json-rpc/', {
            jsonrpc: '2.0',
            id: 1,
            method: 'camera.get_list',
            params: {
                token: token
            }
        }, {
            headers: { 'Content-Type': 'application/json' },
            timeout: 10000
        });
        
        console.log('✅ Успех!');
        console.log('Response:', JSON.stringify(response.data, null, 2));
        return true;
    } catch (error) {
        console.log('❌ Ошибка:', error.message);
        if (error.response) {
            console.log('Status:', error.response.status);
            console.log('Data:', JSON.stringify(error.response.data, null, 2));
        }
        return false;
    }
}

// Тест 2: REST API v1
async function testRestV1() {
    console.log('\n📡 Тест 2: REST API v1 (api.ivideon.com/v1)');
    try {
        const response = await axios.get('https://api.ivideon.com/v1/cameras', {
            headers: {
                'Authorization': `Bearer ${token}`
            },
            timeout: 10000
        });
        
        console.log('✅ Успех!');
        console.log('Response:', JSON.stringify(response.data, null, 2));
        return true;
    } catch (error) {
        console.log('❌ Ошибка:', error.message);
        if (error.response) {
            console.log('Status:', error.response.status);
        }
        return false;
    }
}

// Тест 3: REST API v3
async function testRestV3() {
    console.log('\n📡 Тест 3: REST API v3 (api.ivideon.com/v3)');
    try {
        const response = await axios.get('https://api.ivideon.com/v3/cameras', {
            headers: {
                'Authorization': `Bearer ${token}`
            },
            timeout: 10000
        });
        
        console.log('✅ Успех!');
        console.log('Response:', JSON.stringify(response.data, null, 2));
        return true;
    } catch (error) {
        console.log('❌ Ошибка:', error.message);
        if (error.response) {
            console.log('Status:', error.response.status);
        }
        return false;
    }
}

// Тест 4: Query параметры
async function testQueryParams() {
    console.log('\n📡 Тест 4: Query параметры (api.ivideon.com/cameras)');
    try {
        const response = await axios.get('https://api.ivideon.com/cameras', {
            params: {
                token: token
            },
            timeout: 10000
        });
        
        console.log('✅ Успех!');
        console.log('Response:', JSON.stringify(response.data, null, 2));
        return true;
    } catch (error) {
        console.log('❌ Ошибка:', error.message);
        if (error.response) {
            console.log('Status:', error.response.status);
        }
        return false;
    }
}

// Запуск всех тестов
(async () => {
    if (!token) {
        console.log('❌ IVIDEON_API_TOKEN не найден в .env файле!');
        process.exit(1);
    }
    
    console.log('═'.repeat(80));
    await testJsonRpc();
    console.log('═'.repeat(80));
    await testRestV1();
    console.log('═'.repeat(80));
    await testRestV3();
    console.log('═'.repeat(80));
    await testQueryParams();
    console.log('═'.repeat(80));
    
    console.log('\n✅ Тестирование завершено!');
    console.log('\n💡 Если все тесты провалились, напишите в поддержку Ivideon:');
    console.log('   Email: support@ivideon.com');
    console.log('   Вопрос: "Какой URL использовать для API токена?"');
})();
