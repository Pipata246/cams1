-- Создание таблицы для хранения результатов обработки видео
-- Дата создания: 2026-06-12

CREATE TABLE IF NOT EXISTS video_processing_results (
    id BIGSERIAL PRIMARY KEY,
    user_id BIGINT REFERENCES users(id) ON DELETE CASCADE,
    camera_id VARCHAR(255) NOT NULL,
    camera_name VARCHAR(255) NOT NULL,
    date DATE NOT NULL,
    start_time TIME NOT NULL,
    end_time TIME NOT NULL,
    
    -- Результаты подсчета
    unique_visitors INTEGER NOT NULL,
    total_passes INTEGER NOT NULL,
    max_people INTEGER NOT NULL,
    avg_people DECIMAL(5,2),
    peak_time VARCHAR(50),
    
    -- CV данные
    cv_detected_visitors INTEGER,
    cv_processed_frames INTEGER,
    
    -- AI данные
    ai_verified BOOLEAN DEFAULT FALSE,
    ai_confidence DECIMAL(5,2),
    ai_correction_factor DECIMAL(5,2),
    ai_notes TEXT,
    
    -- Отчет
    report TEXT,
    
    -- Метаданные
    processing_duration_seconds INTEGER,
    video_size_mb DECIMAL(10,2),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Индексы для быстрого поиска
CREATE INDEX IF NOT EXISTS idx_processing_user_id ON video_processing_results(user_id);
CREATE INDEX IF NOT EXISTS idx_processing_camera_id ON video_processing_results(camera_id);
CREATE INDEX IF NOT EXISTS idx_processing_date ON video_processing_results(date DESC);
CREATE INDEX IF NOT EXISTS idx_processing_created_at ON video_processing_results(created_at DESC);

-- Комментарии
COMMENT ON TABLE video_processing_results IS 'Результаты обработки видео с камер';
COMMENT ON COLUMN video_processing_results.unique_visitors IS 'Количество уникальных посетителей';
COMMENT ON COLUMN video_processing_results.ai_confidence IS 'Уверенность AI в процентах (0-100)';
COMMENT ON COLUMN video_processing_results.ai_correction_factor IS 'Коэффициент коррекции AI';
