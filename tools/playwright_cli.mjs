import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';

// Playwright 1.48's experimental ESM loader stalls during config loading here.
// The config and tests are native .mjs, so use Node's built-in ESM loader.
process.env.PW_DISABLE_TS_ESM ||= '1';
const require = createRequire(import.meta.url);
require(join(dirname(require.resolve('@playwright/test')), 'cli.js'));
