-- Создание таблицы users для хранения пользователей Telegram бота
-- Дата создания: 2026-06-12

CREATE TABLE IF NOT EXISTS users (
    id BIGSERIAL PRIMARY KEY,
    telegram_id BIGINT UNIQUE NOT NULL,
    username VARCHAR(255),
    first_name VARCHAR(255),
    last_name VARCHAR(255),
    language_code VARCHAR(10),
    is_bot BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    last_interaction TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Создание индекса для быстрого поиска по telegram_id
CREATE INDEX IF NOT EXISTS idx_users_telegram_id ON users(telegram_id);

-- Создание индекса для сортировки по дате последнего взаимодействия
CREATE INDEX IF NOT EXISTS idx_users_last_interaction ON users(last_interaction DESC);

-- Комментарии к таблице и колонкам
COMMENT ON TABLE users IS 'Таблица для хранения пользователей Telegram бота';
COMMENT ON COLUMN users.telegram_id IS 'Уникальный ID пользователя в Telegram';
COMMENT ON COLUMN users.username IS 'Username пользователя в Telegram (без @)';
COMMENT ON COLUMN users.first_name IS 'Имя пользователя';
COMMENT ON COLUMN users.last_name IS 'Фамилия пользователя';
COMMENT ON COLUMN users.language_code IS 'Код языка пользователя (ru, en и т.д.)';
COMMENT ON COLUMN users.is_bot IS 'Является ли пользователь ботом';
COMMENT ON COLUMN users.created_at IS 'Дата первой регистрации пользователя';
COMMENT ON COLUMN users.updated_at IS 'Дата последнего обновления данных';
COMMENT ON COLUMN users.last_interaction IS 'Дата последнего взаимодействия с ботом';
