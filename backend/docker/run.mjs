// Run a maintenance script inside the container with the stack's secrets:
//   docker compose exec backend node docker/run.mjs scripts/<name>.mjs [args]
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

import { loadSecrets } from './secrets.mjs';

const [node, , script, ...args] = process.argv;
if (!script) {
  console.error('Usage: node docker/run.mjs scripts/<name>.mjs [arguments]');
  process.exit(1);
}

loadSecrets();
process.argv = [node, resolve(script), ...args];
await import(pathToFileURL(resolve(script)).href);
