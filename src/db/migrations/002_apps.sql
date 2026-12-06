CREATE TABLE IF NOT EXISTS apps (
  slug TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  developer_name TEXT NOT NULL,
  subtitle TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  icon_url TEXT NOT NULL DEFAULT '',
  tint_color TEXT,
  screenshot_urls TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  ios_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  ios_bundle_id TEXT,
  android_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  android_package_name TEXT,
  android_categories TEXT[] NOT NULL DEFAULT ARRAY['System']::TEXT[],
  android_license TEXT,
  android_source_code_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
