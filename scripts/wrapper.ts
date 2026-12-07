import * as fs from 'fs';
import * as path from 'path';
import * as crypto from 'crypto';
import { execSync } from 'child_process';

const ROOT_DIR = process.cwd();
const ENV_PATH = path.join(ROOT_DIR, '.env');
const CREDENTIALS_PATH = path.join(ROOT_DIR, 'storefront-credentials.txt');
const CONFIG_EXAMPLE_PATH = path.join(ROOT_DIR, 'config', 'apps.config.example.yaml');
const CONFIG_PATH = path.join(ROOT_DIR, 'data', 'config', 'apps.config.yaml');

function log(msg: string) {
  console.log(`[Storefront Wrapper] ${msg}`);
}

function generateHex(bytes: number): string {
  return crypto.randomBytes(bytes).toString('hex');
}

function checkDocker(): boolean {
  try {
    execSync('docker info', { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}

function ensureDirectories() {
  const dirs = [
    'data/config',
    'data/fdroid/repo',
    'data/fdroid/metadata',
    'data/public/altstore',
    'data/public/uploads',
    'data/linux',
    'data/packages',
    'data/releases'
  ];
  for (const d of dirs) {
    const fullPath = path.join(ROOT_DIR, d);
    if (!fs.existsSync(fullPath)) {
      fs.mkdirSync(fullPath, { recursive: true });
    }
  }
}

async function main() {
  log('Starting Storefront all-in-one runner...');

  if (!checkDocker()) {
    console.error('\n[Error] Docker daemon is not running or not installed.');
    console.error('Please install Docker Desktop or ensure Docker is running, then try again.\n');
    process.exit(1);
  }

  const isFirstLaunch = !fs.existsSync(ENV_PATH) || !fs.existsSync(CREDENTIALS_PATH);

  const publicBaseUrl = 'http://localhost:3000';
  const adminUsername = 'admin';
  const cookieSecure = 'false';

  let postgresPassword: string;
  let adminPassword: string;
  let cookieSecret: string;

  if (isFirstLaunch) {
    log('First launch detected. Initializing configuration and secure credentials...');
    ensureDirectories();

    postgresPassword = generateHex(20);
    adminPassword = generateHex(16);
    cookieSecret = generateHex(32);

    const envContent = `PUBLIC_BASE_URL=${publicBaseUrl}
PORT=3000
HOST=127.0.0.1

DATABASE_URL=postgres://storefront:${postgresPassword}@localhost:5432/storefront
POSTGRES_USER=storefront
POSTGRES_PASSWORD=${postgresPassword}
POSTGRES_DB=storefront

ADMIN_USERNAME=${adminUsername}
ADMIN_PASSWORD=${adminPassword}

COOKIE_SECRET=${cookieSecret}
COOKIE_SECURE=${cookieSecure}

DATA_DIR=/data
CONFIG_PATH=/data/config/apps.config.yaml
ALTSTORE_DIR=/data/public/altstore
FDROID_DIR=/data/fdroid
LINUX_DIR=/data/linux
`;

    fs.writeFileSync(ENV_PATH, envContent, 'utf-8');

    if (!fs.existsSync(CONFIG_PATH) && fs.existsSync(CONFIG_EXAMPLE_PATH)) {
      let exampleCfg = fs.readFileSync(CONFIG_EXAMPLE_PATH, 'utf-8');
      exampleCfg = exampleCfg.replace(/https:\/\/apps\.omgrod\.me/g, publicBaseUrl);
      fs.writeFileSync(CONFIG_PATH, exampleCfg, 'utf-8');
    }

    const timestamp = new Date().toISOString();
    const credentialsContent = `============================================================
Storefront Setup Credentials (KEEP THIS FILE PRIVATE)
Generated: ${timestamp}
============================================================

Public URL:       ${publicBaseUrl}
Admin Dashboard:  ${publicBaseUrl}/admin
AltStore Source:  ${publicBaseUrl}/altstore/index.json
F-Droid Repo:     ${publicBaseUrl}/fdroid/repo

Admin Username:   ${adminUsername}
Admin Password:   ${adminPassword}

Postgres User:    storefront
Postgres Pass:    ${postgresPassword}
Cookie Secret:    ${cookieSecret}

You can run this executable anytime to start Storefront.
`;

    fs.writeFileSync(CREDENTIALS_PATH, credentialsContent, 'utf-8');

    log('Setup completed successfully!');
    console.log('\n============================================================');
    console.log('STOREFRONT INITIAL CREDENTIALS (saved to storefront-credentials.txt)');
    console.log('============================================================');
    console.log(`Public URL:       ${publicBaseUrl}`);
    console.log(`Admin Dashboard:  ${publicBaseUrl}/admin`);
    console.log(`Admin Username:   ${adminUsername}`);
    console.log(`Admin Password:   ${adminPassword}`);
    console.log('============================================================\n');
  } else {
    log('Existing configuration found. Ensuring data directories are present...');
    ensureDirectories();
  }

  log('Building all-in-one Docker image (storefront-all-in-one)...');
  try {
    execSync('docker build -t storefront-all-in-one .', { stdio: 'inherit', cwd: ROOT_DIR });
  } catch (err) {
    console.error('[Error] Failed to build Docker image:', err);
    process.exit(1);
  }

  log('Stopping any existing Storefront container...');
  try {
    execSync('docker rm -f storefront', { stdio: 'ignore' });
  } catch {
    // Ignore if not running
  }

  log('Starting Storefront container...');
  try {
    const dataDir = path.join(ROOT_DIR, 'data');
    const runCmd = `docker run -d --name storefront -p 3000:80 -v "${dataDir}:/data" --env-file "${ENV_PATH}" storefront-all-in-one`;
    execSync(runCmd, { stdio: 'inherit', cwd: ROOT_DIR });

    log('Storefront is up and running!');
    console.log(`\nAccess Storefront at: ${publicBaseUrl}`);
    console.log(`Access Admin Dashboard at: ${publicBaseUrl}/admin\n`);
  } catch (err) {
    console.error('[Error] Failed to start Docker container:', err);
    process.exit(1);
  }
}

main().catch((err) => {
  console.error('[Error] Unhandled error in wrapper:', err);
  process.exit(1);
});
