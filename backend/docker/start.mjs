// Container entry point: load the secrets, then start the API in this process
// so that it receives SIGTERM and closes its connections cleanly.
import { loadSecrets } from './secrets.mjs';

loadSecrets();
// The API never uses the owner account of the Docker database (see setup.mjs).
if (process.env.DB_HOST === 'db') {
  process.env.DB_USERNAME = 'luxury_app';
  process.env.DB_PASSWORD = process.env.DB_APP_PASSWORD;
}
delete process.env.DB_APP_PASSWORD;
await import('../dist/main.js');
