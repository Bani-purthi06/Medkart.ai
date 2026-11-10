import { existsSync } from 'node:fs';
import path from 'node:path';

// Reads <repo root>/.env before any other module looks at process.env. Values already set in the shell win.
const envFile = path.resolve(__dirname, '../../../.env');
if (existsSync(envFile)) process.loadEnvFile(envFile);
