-- Таблица для хранения камер из TAPO Cloud
CREATE TABLE IF NOT EXISTS cameras (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    is_online BOOLEAN DEFAULT true,
    has_archive BOOLEAN DEFAULT true,
    last_sync_at TIMESTAMPTZ DEFAULT NOW(),
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Индексы для оптимизации
CREATE INDEX IF NOT EXISTS idx_cameras_last_sync ON cameras(last_sync_at);
CREATE INDEX IF NOT EXISTS idx_cameras_is_online ON cameras(is_online);

-- Триггер для обновления updated_at
CREATE OR REPLACE FUNCTION update_cameras_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER cameras_updated_at_trigger
    BEFORE UPDATE ON cameras
    FOR EACH ROW
    EXECUTE FUNCTION update_cameras_updated_at();

-- Комментарии
COMMENT ON TABLE cameras IS 'Камеры из TAPO Cloud с актуальным статусом';
COMMENT ON COLUMN cameras.id IS 'Уникальный ID камеры из TAPO Cloud';
COMMENT ON COLUMN cameras.name IS 'Название камеры';
COMMENT ON COLUMN cameras.is_online IS 'Статус камеры (онлайн/оффлайн)';
COMMENT ON COLUMN cameras.has_archive IS 'Доступен ли архив записей';
COMMENT ON COLUMN cameras.last_sync_at IS 'Время последней синхронизации с TAPO Cloud';
