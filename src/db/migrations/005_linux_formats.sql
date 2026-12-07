-- Metadata used by the Linux format converters. All values are optional: the
-- converters fall back to information already stored in apps/releases and to
-- data discovered inside the uploaded payload.
ALTER TABLE apps ADD COLUMN IF NOT EXISTS linux_flatpak_id TEXT;
ALTER TABLE apps ADD COLUMN IF NOT EXISTS linux_flatpak_runtime TEXT NOT NULL DEFAULT 'org.freedesktop.Platform';
ALTER TABLE apps ADD COLUMN IF NOT EXISTS linux_flatpak_runtime_version TEXT NOT NULL DEFAULT '24.08';
ALTER TABLE apps ADD COLUMN IF NOT EXISTS linux_flatpak_sdk TEXT NOT NULL DEFAULT 'org.freedesktop.Sdk';
ALTER TABLE apps ADD COLUMN IF NOT EXISTS linux_flatpak_branch TEXT NOT NULL DEFAULT 'stable';
ALTER TABLE apps ADD COLUMN IF NOT EXISTS linux_executable TEXT;
ALTER TABLE apps ADD COLUMN IF NOT EXISTS linux_summary TEXT;
ALTER TABLE apps ADD COLUMN IF NOT EXISTS linux_deb_depends TEXT;
ALTER TABLE apps ADD COLUMN IF NOT EXISTS linux_categories TEXT[] NOT NULL DEFAULT ARRAY['Utility']::TEXT[];
ALTER TABLE apps ADD COLUMN IF NOT EXISTS linux_finish_args TEXT[] NOT NULL DEFAULT ARRAY['--share=network', '--socket=x11', '--socket=wayland', '--filesystem=home']::TEXT[];

-- Provenance for the artifact that was originally uploaded.
ALTER TABLE releases ADD COLUMN IF NOT EXISTS source_format TEXT;
ALTER TABLE releases ADD COLUMN IF NOT EXISTS converted_at TIMESTAMPTZ;

-- A normalized, tool-independent directory tree (executable + libs/assets).
CREATE TABLE IF NOT EXISTS linux_payloads (
  release_id INTEGER PRIMARY KEY REFERENCES releases(id) ON DELETE CASCADE,
  source_format TEXT NOT NULL,
  payload_path TEXT NOT NULL,
  source_path TEXT,
  executable TEXT,
  icon_path TEXT,
  desktop_path TEXT,
  arch TEXT NOT NULL DEFAULT 'amd64',
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  error TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- One row per generated output format (zip, deb, appimage, flatpak). The row
-- matching the uploaded format points at the original artifact, so older
-- releases keep working and every release exposes the same format matrix.
CREATE TABLE IF NOT EXISTS linux_builds (
  id SERIAL PRIMARY KEY,
  release_id INTEGER NOT NULL REFERENCES releases(id) ON DELETE CASCADE,
  app_slug TEXT NOT NULL,
  version TEXT NOT NULL,
  format TEXT NOT NULL CHECK (format IN ('zip', 'deb', 'appimage', 'flatpak')),
  file_name TEXT NOT NULL,
  file_size BIGINT NOT NULL DEFAULT 0,
  sha256 TEXT NOT NULL DEFAULT '',
  storage_path TEXT,
  external_url TEXT,
  is_primary BOOLEAN NOT NULL DEFAULT FALSE,
  status TEXT NOT NULL DEFAULT 'ready' CHECK (status IN ('pending', 'ready', 'failed')),
  error TEXT,
  arch TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (release_id, format)
);

CREATE INDEX IF NOT EXISTS idx_linux_builds_release ON linux_builds(release_id);
CREATE INDEX IF NOT EXISTS idx_linux_builds_app_version ON linux_builds(app_slug, version);
