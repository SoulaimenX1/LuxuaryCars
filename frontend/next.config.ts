import type { NextConfig } from "next";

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
