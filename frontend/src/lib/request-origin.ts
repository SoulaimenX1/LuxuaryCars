// ==========================================================
// ORIGINE VUE PAR LE NAVIGATEUR
// ==========================================================
//
// Dans un conteneur ou derrière un proxy, request.url porte
// l'adresse d'écoute interne (http://0.0.0.0:3000). Les contrôles
// anti-CSRF doivent comparer l'en-tête Origin à l'hôte demandé par
// le navigateur : une page tierce ne peut pas falsifier Host ni
// X-Forwarded-*.
// ==========================================================

export function requestOrigin(request: Request): string {
  const url = new URL(request.url);
  const first = (name: string) =>
    request.headers.get(name)?.split(',')[0].trim() || undefined;

  const host = first('x-forwarded-host') ?? first('host') ?? url.host;
  const protocol = first('x-forwarded-proto') ?? url.protocol.replace(':', '');

  return new URL(`${protocol}://${host}`).origin;
}
