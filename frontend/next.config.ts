import type { NextConfig } from "next";

const isDev = process.env.NODE_ENV === "development";

// Ce que les pages ont le droit de charger. Les scripts en ligne
// restent permis : Next.js en a besoin sur les pages statiques.
const contentSecurityPolicy = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "media-src 'self'",
  "font-src 'self' data:",
  `connect-src 'self'${isDev ? " ws:" : ""}`,
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: contentSecurityPolicy },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=()",
  },
  // Ignoré par les navigateurs tant que le site n'est pas en HTTPS.
  ...(isDev
    ? []
    : [{ key: "Strict-Transport-Security", value: "max-age=31536000" }]),
];

const nextConfig: NextConfig = {
  // Serveur autonome pour l'image Docker uniquement (voir Dockerfile).
  output: process.env.NEXT_OUTPUT === "standalone" ? "standalone" : undefined,

  // ==========================================================
  // RACINE DU WORKSPACE
  // ==========================================================
  //
  // Fixer explicitement la racine sur ce dossier "frontend"
  // évite tout avertissement "multiple lockfiles" émis par
  // Next si un lockfile apparaît dans un dossier parent.
  // ==========================================================

  turbopack: {
    root: __dirname,
  },

  // ==========================================================
  // EN-TÊTES ET SÉCURITÉ
  // ==========================================================
  //
  // Ne pas exposer le framework utilisé ("X-Powered-By").
  // ==========================================================

  poweredByHeader: false,

  // ==========================================================
  // PERFORMANCE
  // ==========================================================
  //
  // Compresser les réponses (gzip/brotli).
  // Vérifier les effets de bord React en développement.
  // Supprimer les console.* du bundle de production
  // (les erreurs sont conservées).
  // ==========================================================

  compress: true,

  reactStrictMode: true,

  compiler: {
    removeConsole: {
      exclude: ["error"],
    },
  },

  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      // Un logo SVG ouvert directement ne peut exécuter aucun script.
      {
        source: "/brands/:path*",
        headers: [
          {
            key: "Content-Security-Policy",
            value: "default-src 'none'; style-src 'unsafe-inline'; sandbox",
          },
        ],
      },
    ];
  },

  // Photos et logos absents de "public" au démarrage (ajoutés par l'admin).
  async rewrites() {
    return {
      beforeFiles: [],
      afterFiles: [
        {
          source: "/:kind(vehicles|brands)/:file([^/]+\\.(?:png|jpg|jpeg|webp|svg))",
          destination: "/api/media/:kind/:file",
        },
      ],
      fallback: [],
    };
  },

  async redirects() {
    return [
      {
        source: "/admin/analytics",
        destination: "/admin/pricing#insights",
        permanent: false,
      },
      {
        source: "/admin/settings/security",
        destination: "/admin/security",
        permanent: false,
      },
    ];
  },
};

export default nextConfig;
