// Container entry point: load the secrets, then start the API in this process
// so that it receives SIGTERM and closes its connections cleanly.
import { loadSecrets } from './secrets.mjs';

loadSecrets();
await import('../dist/main.js');
