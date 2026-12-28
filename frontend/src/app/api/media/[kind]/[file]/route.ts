import { readFile } from 'node:fs/promises';

// ==========================================================
// PHOTOS AJOUTÉES APRÈS LE DÉMARRAGE
// ==========================================================
//
// En production, Next ne sert que les fichiers de "public" présents
// au démarrage. Les photos et logos envoyés ensuite par l'admin
// arrivent ici, via la réécriture de next.config.ts.
// MEDIA_ROOT est défini par Docker ; sans lui, la route répond 404.
// ==========================================================

const TYPES: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
  svg: 'image/svg+xml',
};

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ kind: string; file: string }> },
) {
  const { kind, file } = await params;
  const root = process.env.MEDIA_ROOT;
  const type = TYPES[file.split('.').pop()?.toLowerCase() ?? ''];

  if (
    !root ||
    !type ||
    (kind !== 'vehicles' && kind !== 'brands') ||
    !/^[a-z0-9][a-z0-9._-]*$/i.test(file)
  ) {
    return new Response(null, { status: 404 });
  }

  try {
    const data = await readFile(/* turbopackIgnore: true */ `${root}/${kind}/${file}`);
    return new Response(new Uint8Array(data), {
      headers: {
        'Content-Type': type,
        'Cache-Control': 'public, max-age=3600',
        'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; sandbox",
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch {
    return new Response(null, { status: 404 });
  }
}
