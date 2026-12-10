-- YouTube trailer links per app (rendered as embeds on the web store).
ALTER TABLE apps ADD COLUMN IF NOT EXISTS youtube_trailers TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];