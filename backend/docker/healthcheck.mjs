const url = `http://127.0.0.1:${process.env.PORT ?? 3001}/health`;
const response = await fetch(url, { signal: AbortSignal.timeout(4000) }).catch(() => null);
process.exit(response?.ok ? 0 : 1);
