/** Réglages publics de la connexion Google, donnés par le backend. */
export type GoogleSettings =
    | { enabled: false }
    | { enabled: true; clientId: string; redirectUri: string };

/** Garde les valeurs secrètes de la demande pendant le passage chez Google. */
export const GOOGLE_COOKIE = 'google_sign_in';

export const googleCookieOptions = (maxAge: number) => ({
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    // « lax » : le cookie doit revenir avec la redirection de Google.
    sameSite: 'lax' as const,
    path: '/api/auth/google',
    maxAge,
});
