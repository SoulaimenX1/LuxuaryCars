// ==========================================================
// VISUELS CINÉMATIQUES PARTAGÉS
// ==========================================================
//
// Série « studio » : les voitures de la flotte photographiées
// en deux versions — fond clair (« -light ») et fond sombre —,
// servies LOCALEMENT depuis /public/media.
// Pour revenir à une vidéo, ajouter un `src` MP4 : l'image
// sert alors de poster.
// ==========================================================

export interface LuxeVideo {
  /** MP4 facultatif : sans lui, seule l'image est affichée. */
  src?: string;
  poster: string;
  /** Cadrage vertical pour mobile. */
  posterMobile?: string;
}

// Poster local : toujours disponible, servi par Next.js.
const local = (file: string): string => `/media/${file}`;

// ==========================================================
// VIDÉOS DE L'ACCUEIL
// ==========================================================

// Héro — Aston Martin DB12.
export const HERO_VIDEO: LuxeVideo = {
  poster: local('studio-hero.jpg'),
  posterMobile: local('studio-hero-mobile.jpg'),
};

// Section expérience — Rolls-Royce Phantom.
export const EXPERIENCE_VIDEO: LuxeVideo = {
  poster: local('studio-experience.jpg'),
};

// Bandeau éditorial — Rolls-Royce Dawn.
export const EDITORIAL_VIDEO: LuxeVideo = {
  poster: local('studio-editorial.jpg'),
  posterMobile: local('studio-editorial-mobile.jpg'),
};
