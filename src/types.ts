export type Platform = 'ios' | 'android' | 'windows' | 'macos' | 'linux';

export interface AppPermission {
  type: string;
  usageDescription: string;
}

export interface IosAppConfig {
  enabled: boolean;
  bundleIdentifier: string;
  permissions?: AppPermission[];
}

export interface AndroidAppConfig {
  enabled: boolean;
  packageName: string;
  categories?: string[];
  license?: string;
  sourceCodeUrl?: string;
}

export interface WindowsAppConfig {
  enabled: boolean;
  bin?: string;
}

export interface MacosAppConfig {
  enabled: boolean;
  caskToken?: string;
  appName?: string;
}

export interface LinuxAppConfig {
  enabled: boolean;
  packageName?: string;
  arch?: string;
  flatpakId?: string;
  executable?: string;
  summary?: string;
  debDepends?: string;
  categories?: string[];
  finishArgs?: string[];
  flatpakRuntime?: string;
  flatpakRuntimeVersion?: string;
  flatpakSdk?: string;
  flatpakBranch?: string;
}

/** The on-disk formats Storefront understands for Linux payloads. */
export type LinuxFormat = 'zip' | 'deb' | 'appimage' | 'flatpak';
export type LinuxSourceFormat = LinuxFormat | 'tar' | 'unknown';

export interface LinuxBuildRecord {
  id: number;
  release_id: number;
  app_slug: string;
  version: string;
  format: LinuxFormat;
  file_name: string;
  file_size: string;
  sha256: string;
  storage_path: string | null;
  external_url: string | null;
  is_primary: boolean;
  status: 'pending' | 'ready' | 'failed';
  error: string | null;
  arch: string | null;
  created_at: Date;
  updated_at: Date;
  supported_providers: string[];
  provider_selection: 'auto' | 'scoop' | 'altstore' | 'fdroid';
}

export interface LinuxPayloadRecord {
  release_id: number;
  source_format: LinuxSourceFormat;
  payload_path: string;
  source_path: string | null;
  executable: string | null;
  icon_path: string | null;
  desktop_path: string | null;
  arch: string;
  metadata: Record<string, unknown>;
  error: string | null;
  created_at: Date;
  updated_at: Date;
}

export interface AppDefinition {
  slug: string;
  name: string;
  developerName: string;
  subtitle: string;
  description: string;
  iconUrl: string;
  tintColor?: string;
  screenshotUrls?: string[];
  youtubeTrailers?: string[];
  ios?: IosAppConfig;
  android?: AndroidAppConfig;
  windows?: WindowsAppConfig;
  macos?: MacosAppConfig;
  linux?: LinuxAppConfig;
}

export interface SocialLink {
  label: string;
  url: string;
  icon?: 'github' | 'twitter' | 'discord' | 'telegram' | 'web';
}

export interface StoreConfig {
  baseUrl: string;
  storeName: string;
  storeSubtitle: string;
  storeDescription: string;
  storeIconUrl: string;
  storeHeaderUrl?: string;
  tintColor?: string;
  altstoreIdentifier: string;
  socials?: SocialLink[];
  apps: AppDefinition[];
}

export interface EnvConfig {
  nodeEnv: string;
  port: number;
  host: string;
  publicBaseUrl: string;
  databaseUrl: string;
  adminUsername: string;
  adminPassword: string;
  cookieSecret: string;
  cookieSecure: boolean;
  dataDir: string;
  configPath: string;
  altstoreDir: string;
  fdroidDir: string;
  linuxDir: string;
  flatpakDir: string;
}

export interface ReleaseRecord {
  id: number;
  app_slug: string;
  platform: Platform;
  version: string;
  version_code: number | null;
  title: string;
  description: string;
  min_os_version: string | null;
  file_name: string;
  file_size: string; // pg returns BIGINT as string
  sha256: string;
  external_url: string | null;
  source_format?: LinuxSourceFormat | null;
  converted_at?: Date | null;
  created_at: Date;
}

export interface ApiKeyRecord {
  id: number;
  name: string;
  key_prefix: string;
  key_hash: string;
  allowed_app_slugs: string[];
  allowed_platforms: Platform[];
  last_used_at: Date | null;
  revoked_at: Date | null;
  created_at: Date;
}

export interface AdminUserRecord {
  id: number;
  username: string;
  password_hash: string;
  created_at: Date;
}
