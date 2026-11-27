# 03 — Scénarios de Démonstration : Site Public & Parcours Client

Ce fichier couvre les **Parties 1 et 2** (Site public, Catalogue, Recherche, Authentification complète, Passkeys, Profil client, Fidélité, Avis et Notifications) : scénarios **`DEMO-001` à `DEMO-021`**.

---

## Partie 1 — Site Public (`DEMO-001` à `DEMO-008`)

### DEMO-001
**Scenario ID:** DEMO-001
**Functionality:** Page d'accueil éditoriale et recherche rapide par dates
**Objective:** Prouver que le visiteur peut explorer la vitrine de luxe, consulter les marques de la flotte et lancer une recherche de disponibilité datée dès l'accueil.
**Prerequisites:** Serveurs `frontend` (`:3000`) et `backend` (`:3001`) démarrés ; base peuplée (`59` véhicules actifs, `14` marques).
**Interface:** Navigateur web sur `http://localhost:3000` (non connecté).
**Step-by-step actions:**
1. Ouvrir `http://localhost:3000`.
2. Faire défiler la page pour montrer le Hero éditorial, la barre des marques de la flotte (`FleetBrandsStrip`), les véhicules mis en avant (`Highlights`) et le pied de page.
3. Dans la barre de recherche par dates de l'accueil, sélectionner une date de début (`J+7`) et une date de fin (`J+10`), puis cliquer sur le bouton de recherche / `Explore fleet`.
4. Observer la redirection vers `/vehicles?from=...&to=...`.
5. Vérifier que le navigateur n'affiche que les véhicules réellement disponibles sur l'intervalle demandé.
**Expected result:** Redirection vers `/vehicles` avec les paramètres `from` et `to` appliqués, affichant le décompte réel des véhicules libres renvoyés par PostgreSQL.
**Professor explanation:** "This is the public storefront of LUXUAR, built with Next.js 16. From the home page, a visitor can search for real-time vehicle availability across our 59-car luxury fleet by choosing pickup and return dates."
**Technical explanation:** `frontend/src/app/page.tsx` charge le catalogue et les marques via `/api/vehicles/catalog` et `/api/vehicles/brands?inFleet=true` (proxy vers `GET /vehicles/public`, `GET /vehicles/brands`). La recherche redirige vers `/vehicles`, qui interroge `GET /vehicles/public/available?from=...&to=...`.
**Verification:** Vérifier dans l'onglet Réseau DevTools (F12) l'appel `GET /api/vehicles/available?from=...&to=...` avec statut `200 OK`.
**Alternative scenario:** Choisir une date de retour antérieure à la date de départ ; le système empêche ou signale une plage invalide.
**Estimated duration:** 1 min 30
**Recovery procedure:** Cliquer sur le logo **LUXURY CARS** en haut à gauche pour revenir à `/`.
**Statut de vérification:** `[ANALYSÉ — MANUEL / UI NAVIGATEUR]` + `[VÉRIFIÉ — CODE & BASE LIVE]`

---

### DEMO-002
**Scenario ID:** DEMO-002
**Functionality:** Navigation principale et page Contact Concierge
**Objective:** Montrer la cohérence de la navigation publique (`SiteHeader`, `SiteFooter`) et la récupération dynamique des coordonnées de la plateforme.
**Prerequisites:** Serveurs démarrés ; table `platform_settings` configurée en base.
**Interface:** Navigateur web (`http://localhost:3000`).
**Step-by-step actions:**
1. Inspecter la barre supérieure : liens `Collection` (`/vehicles`), `Concierge` (`/contact`), sélecteur de devise, toggle thème, `Sign in` / `Register`.
2. Cliquer sur `Concierge` (ou `/contact`) dans le menu ou le pied de page.
3. Lire les horaires d'ouverture showroom, l'e-mail support et le téléphone affichés sur la page.
4. Cliquer sur les liens du pied de page pour vérifier l'absence de lien mort.
**Expected result:** La page `/contact` affiche les coordonnées exactes issues de la configuration serveur (`platform_settings`).
**Professor explanation:** "Every public navigation element is consistent across the platform, and our concierge contact details are dynamically loaded from the backend platform settings rather than being hardcoded."
**Technical explanation:** `frontend/src/components/site-header.tsx`, `site-footer.tsx` et `frontend/src/app/contact/page.tsx` consomment les réglages publics via `SettingsService` (`platform_settings`).
**Verification:** Vérifier que les horaires affichés sur `/contact` correspondent à `showroom_opens_at` / `showroom_closes_at` en base (`09:00–18:00` ou valeur configurée dans `/admin/settings`).
**Alternative scenario:** Si un administrateur modifie le téléphone dans `/admin/settings` (`DEMO-045`), rafraîchir `/contact` montre immédiatement le nouveau numéro.
**Estimated duration:** 1 min
**Recovery procedure:** Aucune modification effectuée.
**Statut de vérification:** `[ANALYSÉ — MANUEL / UI NAVIGATEUR]`

---

### DEMO-003
**Scenario ID:** DEMO-003
**Functionality:** Catalogue véhicules — Recherche, filtres combinés et tri
**Objective:** Démontrer le filtrage multi-critères (dates, catégorie, marque, recherche textuelle, tri) et le bouton de réinitialisation sur les `59` véhicules réels.
**Prerequisites:** Base peuplée (`14` marques, `8` catégories, `59` véhicules).
**Interface:** Navigateur web sur `http://localhost:3000/vehicles`.
**Step-by-step actions:**
1. Ouvrir `http://localhost:3000/vehicles`.
2. Dans la barre de filtres, cliquer sur une pilule de catégorie (ex. `Hypercar` ou `Supercar`) puis choisir une marque (ex. `Aston Martin` ou `Ferrari`).
3. Saisir un mot-clé dans la zone de recherche (ex. `DB12`).
4. Changer l'ordre de tri dans le menu déroulant (ex. prix décroissant / croissant).
5. Cliquer sur `Reset filters` pour restaurer toute la collection.
**Expected result:** Le nombre de cartes affichées se met à jour instantanément à chaque filtre combiné, et `Reset filters` rétablit l'ensemble de la flotte active.
**Professor explanation:** "In the public catalog, customers can filter our active fleet by rental dates, vehicle category, brand, text search, and price sorting, with instant feedback."
**Technical explanation:** `frontend/src/app/vehicles/page.tsx` charge le catalogue complet (`GET /api/vehicles/catalog` -> `VehiclesController`) ainsi que la disponibilité datée (`GET /api/vehicles/available`), avec filtrage côté client réactif sur les attributs enrichis (`brandName`, `categoryName`, `dailyPrice`, `manufactureYear`).
**Verification:** Vérifier que deux exemplaires physiques du même modèle (ex. `LC-0026` et un autre exemplaire) ont chacun leur propre identité (`vehicleId` distinct).
**Alternative scenario:** Combiner des filtres sans correspondance (ex. marque `Rolls-Royce` + recherche `Huracan`) : un état vide clair propose un bouton de réinitialisation.
**Estimated duration:** 2 min
**Recovery procedure:** Cliquer sur `Reset filters`.
**Statut de vérification:** `[VÉRIFIÉ — CODE & BASE LIVE]`

---

### DEMO-004
**Scenario ID:** DEMO-004
**Functionality:** Aperçu rapide (`VehicleQuickViewModal`) depuis le catalogue
**Objective:** Montrer la modale d'aperçu rapide sans quitter la page `/vehicles`.
**Prerequisites:** Page `/vehicles` chargée.
**Interface:** Navigateur web sur `/vehicles`.
**Step-by-step actions:**
1. Sur une carte véhicule du catalogue, cliquer sur le bouton d'aperçu rapide (`Quick view`).
2. Inspecter la photo, le logo de marque, le tarif journalier, le dépôt de garantie et les caractéristiques clés dans la modale.
3. Fermer avec la touche `Échap` ou le bouton de fermeture (`X`), puis cliquer sur la carte pour ouvrir la page complète.
**Expected result:** Ouverture fluide de `VehicleQuickViewModal` avec bouton d'accès vers la fiche détaillée ou la réservation.
**Professor explanation:** "Before leaving the catalog page, users can trigger a quick-view modal to inspect key pricing, deposit, and technical specifications."
**Technical explanation:** Géré par `frontend/src/app/vehicles/VehicleQuickViewModal.tsx` à partir de l'objet `VehicleItem` chargé depuis `/api/vehicles/catalog`.
**Verification:** La caution (`securityDeposit`) et le prix journalier s'affichent séparément.
**Alternative scenario:** Appuyer sur `Escape` ou cliquer hors de la modale ferme proprement l'overlay sans recharger la page.
**Estimated duration:** 45 s
**Recovery procedure:** Fermer la modale.
**Statut de vérification:** `[ANALYSÉ — MANUEL / UI NAVIGATEUR]`

---

### DEMO-005
**Scenario ID:** DEMO-005
**Functionality:** Page détail d'un véhicule, galerie médias, agence attribuée & avis clients
**Objective:** Prouver que chaque véhicule physique expose sa galerie photo, son agence unique de prise en charge/retour, son tarif de base et les avis vérifiés.
**Prerequisites:** Un véhicule actif avec galerie photos (ex. Aston Martin DB12 sur `/vehicles`).
**Interface:** Navigateur web sur `/vehicles/[id]`.
**Step-by-step actions:**
1. Depuis `/vehicles`, cliquer sur une carte véhicule (ou sur `View details`).
2. Parcourir les vignettes de la galerie photo pour changer l'image principale.
3. Montrer la section **Agency & Handover Hours** (ex. *Budapest Flagship Showroom*, `09:00 – 18:00`, fuseau `Europe/Budapest`) expliquant le retrait et le retour mono-agence.
4. Faire défiler vers les caractéristiques moteur/transmission/puissance et la section des **avis clients vérifiés** + note éditoriale éventuelle.
5. Cliquer sur `Reserve this vehicle` pour basculer vers `/vehicles/[id]/reserve`.
**Expected result:** Fiche complète présentant la photo HD, la marque/logo, les tarifs (`dailyPrice` + `securityDeposit`), l'agence fixe et le bouton de réservation.
**Professor explanation:** "Each physical vehicle has a dedicated detail page displaying its photo gallery, technical specifications, assigned flagship agency hours, verified customer reviews, and direct booking entry."
**Technical explanation:** `frontend/src/app/vehicles/[id]/page.tsx` interroge `/api/vehicles/catalog`, `/api/vehicles/media/[vehicleId]`, `/api/vehicles/[vehicleId]/agency` (`LocationsService.getAssignedAgency`) et `/api/premium/reviews` (`PremiumService.getVehicleReviews` / `editorialReviews`).
**Verification:** Contrôler dans DevTools que l'agence retournée correspond à `vehicles.location_id` en PostgreSQL.
**Alternative scenario:** Accéder à `/vehicles/00000000-0000-0000-0000-000000000000` (UUID inexistant) : affiche un état d'erreur / véhicule introuvable propre avec lien de retour vers `/vehicles`.
**Estimated duration:** 1 min 30
**Recovery procedure:** Revenir sur `/vehicles`.
**Statut de vérification:** `[VÉRIFIÉ — CODE & BASE LIVE]`

---

### DEMO-006
**Scenario ID:** DEMO-006
**Functionality:** Aperçu de disponibilité & tarification avant réservation
**Objective:** Montrer la transparence tarifaire (prix journalier hors promo, caution séparée, estimation de durée) et le calendrier mensuel de disponibilité.
**Prerequisites:** Être sur `/vehicles/[id]` ou `/vehicles/[id]/reserve` (sans même être connecté).
**Interface:** Navigateur web sur `/vehicles/[id]/reserve`.
**Step-by-step actions:**
1. Cliquer sur `Reserve this vehicle` sur `/vehicles/[id]` même en étant déconnecté.
2. Observer le calendrier mensuel couleur (`Available` en vert, `Partial` en ambre, `Unavailable` en rouge, `Past` en gris).
3. Cliquer sur une date verte de départ puis sur une date de retour.
4. Choisir un créneau horaire de 30 minutes dans la grille de départ et de retour.
5. Observer dans la colonne de droite (**7. Your price**) le calcul en direct côté serveur du tarif de base, des ajustements dynamiques éventuels et du dépôt de garantie séparé.
**Expected result:** Même sans connexion, le client voit la disponibilité réelle issue de PostgreSQL et le devis officiel chiffré en direct par le backend.
**Professor explanation:** "Even before signing in, visitors can inspect our color-coded monthly calendar, pick 30-minute handover slots, and see an authoritative live price calculation coming directly from the backend."
**Technical explanation:** `frontend/src/app/vehicles/[id]/reserve/page.tsx` appelle `GET /api/vehicles/[vehicleId]/availability-calendar?month=YYYY-MM`, `POST /api/availability/check`, `POST /api/booking/quotes` (`DeliveryController.createQuote`), et `POST /api/premium/quote` (`DynamicPricingService.calculate`).
**Verification:** Inspecter la réponse JSON de `/api/premium/quote` dans DevTools : elle contient `dailyPrice`, `baseAmount`, `depositAmount`, `totalAmount` et le détail `dynamicPricing`.
**Alternative scenario:** Sélectionner un véhicule ou une période déjà réservée : la section `UnavailableAlternatives` s'affiche automatiquement avec le bouton `Use these dates` (prochain créneau libre scanné sur 90 jours) et jusqu'à 6 véhicules similaires.
**Estimated duration:** 2 min
**Recovery procedure:** Cliquer sur le bouton de réinitialisation des dates ou vider le brouillon `sessionStorage`.
**Statut de vérification:** `[VÉRIFIÉ — CODE & BASE LIVE]`

---

### DEMO-007
**Scenario ID:** DEMO-007
**Functionality:** Bascule Mode Clair / Mode Sombre (`ThemeToggle`)
**Objective:** Démontrer l'adaptation complète de l'interface (variables CSS `--white`, `--gold-text`, contrastes éditoriaux) entre thème clair et thème sombre.
**Prerequisites:** Frontend démarré sur `http://localhost:3000`.
**Interface:** Navigateur web (pages publiques, client et admin).
**Step-by-step actions:**
1. En haut à droite dans `SiteHeader`, repérer le bouton `ThemeToggle` (icône Soleil / Lune).
2. Cliquer dessus pour basculer du thème Clair au thème Sombre (ou inversement).
3. Recharger la page (`F5`) pour prouver la persistance du thème choisi.
4. Ouvrir ensuite `/admin` ou `/vehicles` pour montrer que toute l'application hérite du thème.
**Expected result:** Changement visuel instantané de toute la palette sans rechargement, conservé après actualisation via `localStorage`.
**Professor explanation:** "LUXUAR supports seamless light and dark themes across both the public luxury storefront and the administration console, persisted in the browser."
**Technical explanation:** `frontend/src/components/theme-toggle.tsx` et `frontend/src/app/layout.tsx` basculent l'attribut/classe de thème racine et lisent la préférence sauvegardée sans erreur d'hydratation React (`suppressHydrationWarning`).
**Verification:** Vérifier la clé de thème dans DevTools -> `Application` -> `Local Storage` et l'absence d'erreur console lors du basculement.
**Alternative scenario:** Ouvrir l'outil `Verify Layout / Contrast` (`scripts/css-layout-audit.mjs --quick`) qui vérifie automatiquement les deux thèmes et l'absence de débordement CSS.
**Estimated duration:** 45 s
**Recovery procedure:** Re-cliquer sur `ThemeToggle` pour revenir au thème initial.
**Statut de vérification:** `[ANALYSÉ — MANUEL / UI NAVIGATEUR]`

---

### DEMO-008
**Scenario ID:** DEMO-008
**Functionality:** Design Responsive & Convertisseur Multi-Devises (`EUR / USD / GBP / CHF`)
**Objective:** Prouver l'adaptabilité mobile/tablette/desktop et l'affichage multi-devises transparent (avec règlement autoritaire en EUR).
**Prerequisites:** Frontend démarré sur `http://localhost:3000/vehicles`.
**Interface:** Navigateur web + Chrome DevTools Device Toolbar (`F12` -> `Ctrl+Shift+M`).
**Step-by-step actions:**
1. Sur `/vehicles`, utiliser le sélecteur de devise dans l'en-tête pour passer de `EUR (€)` à `USD ($)`, `GBP (£)` ou `CHF`.
2. Observer la conversion immédiate de tous les prix affichés sur les cartes (`<Price value={...} />`).
3. Ouvrir DevTools (`F12`), activer le mode mobile (`Ctrl+Shift+M`) et tester les largeurs `390×844` (iPhone), `768×1024` (iPad) et `1440×900` (Desktop).
4. Vérifier le menu hamburger mobile dans `SiteHeader` et l'empilement propre des grilles sans scroll horizontal.
**Expected result:** Conversion des montants instantanée via `/api/currency-rates` et mise en page fluide sans débordement horizontal sur `390px` comme sur `1440px`.
**Professor explanation:** "The UI adapts responsively from 320px mobile viewports up to widescreen desktops, and includes a multi-currency display switcher while keeping all authoritative accounting and Stripe settlements in EUR."
**Technical explanation:** `frontend/src/components/currency-provider.tsx` interroge `GET /api/currency-rates` et formate via `<Price />`. La mise en page responsive est gérée par CSS Modules (`.module.css`) et auditée par `scripts/css-layout-audit.mjs` sur 10 résolutions.
**Verification:** Taper dans la console DevTools `document.documentElement.scrollWidth <= window.innerWidth` : doit renvoyer `true` sur mobile `390px`.
**Alternative scenario:** Si `/api/currency-rates` est indisponible, `CurrencyProvider` retombe proprement sur l'EUR sans faire planter l'affichage des prix.
**Estimated duration:** 1 min 30
**Recovery procedure:** Quitter le mode appareil dans DevTools (`Ctrl+Shift+M`) et remettre la devise sur `EUR (€)`.
**Statut de vérification:** `[ANALYSÉ — MANUEL / UI NAVIGATEUR]`

---

## Partie 2 — Authentification Client, Sécurité Compte & Fidélité (`DEMO-009` à `DEMO-021`)

### DEMO-009
**Scenario ID:** DEMO-009
**Functionality:** Inscription client et validation stricte des champs (`DTO + Argon2id`)
**Objective:** Démontrer l'inscription d'un nouveau client, la validation côté client/serveur (mot de passe $\ge 12$ caractères, champs requis) et l'envoi automatique de l'e-mail de vérification.
**Prerequisites:** Backend, Frontend et Mailpit (`:8025`) actifs. Compte fictif `demo.alice@luxuar.local` non encore enregistré.
**Interface:** Navigateur web sur `http://localhost:3000/register` + Mailpit `http://localhost:8025`.
**Step-by-step actions:**
1. Ouvrir `http://localhost:3000/register`.
2. Remplir `First name`: `Alice`, `Last name`: `Demo`, `Email`: `demo.alice@luxuar.local`, `Phone`: `+36301112233`.
3. Saisir `Password`: `LuxuarClient!2026` (17 caractères) et `Confirm password`: `LuxuarClient!2026`.
4. Cliquer sur le bouton de soumission (`Create account`).
5. Observer le toast vert `Account created successfully. Redirecting to sign in...` puis basculer sur Mailpit (`http://localhost:8025`) pour constater l'arrivée de l'e-mail de vérification.
**Expected result:** Compte créé avec statut `active` et `email_verified_at = NULL`, mot de passe haché en Argon2id, jeton de vérification expirant sous 300s (5 minutes) envoyé dans Mailpit.
**Professor explanation:** "New customers register using strict DTO validation requiring at least 12-character passwords hashed with Argon2id. Registration immediately enqueues a time-limited verification email valid for 5 minutes."
**Technical explanation:** `/api/auth/register` transfère vers `POST /auth/register` (`AuthController` -> `AuthService.register`), validé par `RegisterDto` + `ValidationPipe({ whitelist: true, forbidNonWhitelisted: true })`. L'outbox AES-256-GCM délivre via SMTP à Mailpit.
**Verification:** Dans Mailpit (`:8025`), ouvrir l'e-mail reçu par `demo.alice@luxuar.local` et observer le bouton `VERIFY MY EMAIL` pointant vers `/verify-email?token=...`.
**Alternative scenario:** Tester d'abord un mot de passe de `8` caractères (`Test1234`) ou deux mots de passe différents : l'inscription échoue avec un message de validation explicite (`password` min 12 car. / correspondance). Tester ensuite une deuxième inscription avec le même e-mail `demo.alice@luxuar.local` : le backend renvoie une réponse indistinguable (anti-énumération, sans révéler `409 Conflict` dans la réponse publique — vérifié dans `auth.service.spec.ts` et `rate-limit.e2e-spec.ts`).
**Estimated duration:** 2 min 30
**Recovery procedure:** Si besoin de recommencer avec le même e-mail, utiliser un alias `demo.alice+2@luxuar.local`.
**Statut de vérification:** `[TESTÉ — AUTOMATISÉ]` (`auth.service.spec.ts` + `security.e2e-spec.ts`)

---

### DEMO-010
**Scenario ID:** DEMO-010
**Functionality:** Vérification d'adresse e-mail & gestion d'expiration (`<= 300s`)
**Objective:** Prouver la validation du jeton à usage unique par requête `POST` (résistant aux scanners de liens) et la possibilité de renvoi limité par débit.
**Prerequisites:** E-mail reçu dans Mailpit pour `demo.alice@luxuar.local` à l'issue de `DEMO-009`.
**Interface:** Mailpit (`http://localhost:8025`) + Navigateur (`/verify-email`).
**Step-by-step actions:**
1. Dans Mailpit (`http://localhost:8025`), cliquer sur `VERIFY MY EMAIL` dans l'e-mail reçu par `demo.alice@luxuar.local`.
2. Observer l'arrivée sur `/verify-email?token=...&email=...` : la page envoie automatiquement une requête `POST /api/auth/verify-email/confirm`.
3. Constater le passage à l'état `Email Verified` et le compte à rebours automatique de `4` secondes vers `/login?email=...&verified=1`.
4. (Optionnel) Ouvrir une seconde fois le même lien depuis Mailpit : le système affiche proprement `Account Verified` (`alreadyVerified: true`) ou jeton consommé.
**Expected result:** `users.email_verified_at` passe d'une valeur `NULL` à l'horodatage courant en PostgreSQL, débloquant le droit de réserver.
**Professor explanation:** "Verification links point to a confirmation page that submits a secure POST request rather than verifying on GET, preventing email security scanners from accidentally consuming the token."
**Technical explanation:** `frontend/src/app/verify-email/page.tsx` exécute `confirmToken` via `POST /api/auth/verify-email/confirm` -> `POST /auth/verify-email/confirm` (`AuthService` + `auth-verification.queries.ts`). Le jeton est haché en base (`SHA-256`) et à usage unique, avec une durée maximale de `300s` imposée dans `env.schema.ts`.
**Verification:** En SQL lecture seule (`DEMO-103`) ou sur `/login`, `demo.alice@luxuar.local` peut désormais réserver sans erreur `EMAIL_VERIFICATION_REQUIRED`.
**Alternative scenario:** Soumettre `/verify-email` sans token ou avec un token invalide (`token=fauxtoken`) : état `expired` / message d'erreur et affichage du formulaire `Resend verification email`. En cliquant trop vite plusieurs fois sur renvoi, la limite `429 Too Many Requests` s'affiche avec un décompte `Retry-After`.
**Estimated duration:** 1 min 30
**Recovery procedure:** Cliquer sur `Resend verification email` depuis `/verify-email` pour recevoir un nouveau jeton valide 300s.
**Statut de vérification:** `[TESTÉ — AUTOMATISÉ]` (`auth.service.spec.ts` + `rate-limit.e2e-spec.ts`)

---

### DEMO-011
**Scenario ID:** DEMO-011
**Functionality:** Connexion, session JWT en cookies HttpOnly et déconnexion sécurisée
**Objective:** Démontrer l'authentification par cookies HttpOnly BFF (jamais de JWT accessible en `localStorage`) et l'invalidation de session à la déconnexion.
**Prerequisites:** Compte vérifié `demo.alice@luxuar.local` / `LuxuarClient!2026`.
**Interface:** Navigateur (`/login`, `/account`, Chrome DevTools).
**Step-by-step actions:**
1. Aller sur `http://localhost:3000/login`.
2. Saisir `demo.alice@luxuar.local` et `LuxuarClient!2026`, puis cliquer sur `Sign in`.
3. Constater la redirection automatique vers `/account`.
4. Ouvrir DevTools (`F12`) -> `Application` -> `Cookies` (montrer la présence des cookies `HttpOnly`) et `Local Storage` (montrer l'absence de token JWT brut).
5. Cliquer sur le bouton `Sign out` dans `SiteHeader` : constater le retour à l'état invité et l'impossibilité d'accéder à `/account` sans reconnexion.
**Expected result:** Access token (`15m`) et Refresh token (`7j`) stockés uniquement côté BFF/cookies HttpOnly, session enregistrée dans PostgreSQL (`auth_sessions` / `refresh_tokens`), puis révoquée au logout.
**Professor explanation:** "Authentication uses short-lived JWT access tokens and refresh tokens managed by our Next.js Backend-for-Frontend inside HttpOnly cookies, so JavaScript in the browser can never steal the tokens via XSS."
**Technical explanation:** `POST /api/auth/login` appelle `POST /auth/login` (`AuthService.login`), dépose les cookies HttpOnly via `server-auth.ts` et enregistre le refresh token haché. `POST /api/auth/logout` révoque la session (`auth_sessions`) et efface les cookies.
**Verification:** Après `Sign out`, rafraîchir `/account` : `frontend/src/proxy.ts` redirige immédiatement vers `/login?redirect=%2Faccount`.
**Alternative scenario:** Saisir un mauvais mot de passe sur `/login` : rejet `401 Unauthorized` après égalisation temporelle (~45 ms + jitter empêchant l'énumération temporelle). Après trop d'échecs, blocage `429`.
**Estimated duration:** 2 min
**Recovery procedure:** Se reconnecter avec `demo.alice@luxuar.local`.
**Statut de vérification:** `[TESTÉ — AUTOMATISÉ]` (`auth.service.spec.ts`, `security.e2e-spec.ts`)

---

### DEMO-012
**Scenario ID:** DEMO-012
**Functionality:** Réinitialisation complète du mot de passe (`Forgot / Reset Password`)
**Objective:** Prouver la récupération de mot de passe via lien e-mail sécurisé et la révocation des anciennes sessions après changement.
**Prerequisites:** Mailpit actif ; compte `demo.alice@luxuar.local`.
**Interface:** Navigateur (`/forgot-password`, `/reset-password`, Mailpit `:8025`).
**Step-by-step actions:**
1. Sur `/login`, cliquer sur le lien `Forgot password?` -> redirection vers `/forgot-password`.
2. Saisir `demo.alice@luxuar.local` et cliquer sur le bouton d'envoi (`Send reset link`).
3. Observer le message neutre anti-énumération (`If an account matches this email, password reset instructions have been sent.`) et le passage automatique du formulaire en mode confirmation.
4. Ouvrir Mailpit (`:8025`), copier le jeton ou cliquer sur le lien dans l'e-mail reçu (valable 1 heure = `3600s`).
5. Saisir un nouveau mot de passe temporaire (ex. `LuxuarClientNew!26`), confirmer, soumettre, puis vérifier la connexion avec ce nouveau mot de passe (et l'échec avec l'ancien).
**Expected result:** Mot de passe mis à jour en Argon2id, jeton de reset invalidé immédiatement après usage.
**Professor explanation:** "Our password reset flow avoids revealing whether an email exists in the database and delivers a single-use cryptographic token via Mailpit."
**Technical explanation:** `frontend/src/app/forgot-password/page.tsx` (`/reset-password` réexporte la même page) appelle `POST /api/auth/password-reset/request` et `POST /api/auth/password-reset/confirm` -> `AuthService.requestPasswordReset` / `confirmPasswordReset`.
**Verification:** L'ancien mot de passe `LuxuarClient!2026` est refusé (`401`) tandis que `LuxuarClientNew!26` connecte l'utilisateur.
**Alternative scenario:** Soumettre une demande pour `inconnu.total@exemple.test` : le message de succès et le temps de réponse restent identiques (anti-énumération).
**Estimated duration:** 2 min 30
**Recovery procedure:** Refaire la manipulation ou remettre `LuxuarClient!2026` immédiatement pour la suite de la démo.
**Statut de vérification:** `[TESTÉ — AUTOMATISÉ]` (`auth.service.spec.ts`)

---

### DEMO-013
**Scenario ID:** DEMO-013
**Functionality:** Enrôlement et connexion sans mot de passe par Passkey (WebAuthn / Windows Hello)
**Objective:** Démontrer la sécurité biométrique FIDO2 côté client (enregistrement sur le profil + authentification directe sur `/login`).
**Prerequisites:** Client connecté (`demo.alice@luxuar.local`) sur `http://localhost:3000` (contexte sécurisé `localhost`), Windows Hello activé sur le PC.
**Interface:** Navigateur (`/account/profile` -> `PasskeyManager`, puis `/login`).
**Step-by-step actions:**
1. Se connecter en tant que `demo.alice@luxuar.local` et ouvrir `http://localhost:3000/account/profile`.
2. Descendre jusqu'à la section **Biometric Security (`PasskeyManager`)**, laisser ou modifier le nom d'appareil (ex. `Laptop Windows Hello`), puis cliquer sur le bouton d'ajout (`Register Passkey`).
3. Valider la fenêtre système Windows Hello (PIN / Empreinte / Visage).
4. Vérifier que la Passkey apparaît dans la liste avec son `credentialId`, type d'appareil et date de création.
5. Se déconnecter, retourner sur `/login`, puis cliquer sur `Sign in with Passkey` : valider Windows Hello sans saisir ni e-mail ni mot de passe.
**Expected result:** Enrôlement FIDO2 vérifié par `@simplewebauthn/server` en base (`passkey_credentials`), puis connexion directe vers `/account`.
**Professor explanation:** "Customers can enroll FIDO2 Passkeys using Windows Hello directly in their profile, allowing truly passwordless cryptographic authentication on future visits."
**Technical explanation:** `PasskeyManager.tsx` utilise `@simplewebauthn/browser` (`startRegistration`) avec `POST /api/auth/passkeys/register/options` et `/verify`. La connexion utilise `startAuthentication` via `POST /api/auth/passkeys/authenticate/options` et `/verify` (`PasskeysController` + `PasskeysService`).
**Verification:** Dans `/account/profile`, la colonne `Last used` de la Passkey se met à jour après reconnexion.
**Alternative scenario:** Annuler volontairement la fenêtre Windows Hello (`NotAllowedError`) : un message propre `Passkey creation was cancelled or timed out.` / `Biometric authentication was cancelled.` s'affiche sans bloquer le formulaire classique.
**Estimated duration:** 2 min 30
**Recovery procedure:** Cliquer sur `Remove` en face de la Passkey dans `/account/profile` si vous voulez nettoyer l'appareil de démo.
**Statut de vérification:** `[TESTÉ — AUTOMATISÉ]` (`passkeys.service.spec.ts`) + `[ANALYSÉ — MANUEL / UI NAVIGATEUR]` (interaction matérielle Windows Hello)

---

### DEMO-014
**Scenario ID:** DEMO-014
**Functionality:** Tableau de bord client (`/account`) & gestion des sessions
**Objective:** Montrer le portail personnel du client (statut de profil, compteurs en direct, carte location active / prochaine réservation) et le mécanisme automatique de rafraîchissement de session.
**Prerequisites:** Client `demo.alice@luxuar.local` connecté.
**Interface:** Navigateur (`http://localhost:3000/account`).
**Step-by-step actions:**
1. Ouvrir `http://localhost:3000/account`.
2. Montrer les blocs d'accès rapide : `My Profile & Licence`, `My Reservations`, `My Rentals`, `Payments & Escrow`, `Private Collection`, `Notifications`.
3. Montrer la bannière d'alerte si le permis n'est pas encore renseigné (`Driving licence required`) et le nombre réel de réservations / locations en cours.
4. Montrer dans DevTools l'appel à `/api/auth/me` et `/api/customer-profile` (et expliquer la route `POST /api/auth/refresh` appelée automatiquement à l'expiration de l'access token 15m).
**Expected result:** Affichage consolidé des compteurs client réels depuis PostgreSQL.
**Professor explanation:** "Once logged in, customers land on their personal portal showing live counts of reservations, active rentals, licence compliance warnings, and direct shortcuts to payments or notifications."
**Technical explanation:** `frontend/src/app/account/page.tsx` agrège `/api/auth/me`, `/api/customer-profile`, `/api/reservations` et `/api/rentals/me`. `frontend/src/lib/server-auth.ts` gère la rotation transparente du Refresh Token si l'Access Token arrive à expiration.
**Verification:** Un client sans ligne dans `customer_profiles` voit immédiatement l'avertissement de permis manquant.
**Alternative scenario:** Un utilisateur `admin` qui visite `/account` ou un client qui tente `/admin` est redirigé/bloqué selon les règles de rôle dans `frontend/src/proxy.ts` et `RolesGuard`.
**Estimated duration:** 1 min
**Recovery procedure:** Aucune modification.
**Statut de vérification:** `[VÉRIFIÉ — CODE & BASE LIVE]`

---

### DEMO-015
**Scenario ID:** DEMO-015
**Functionality:** Gestion du profil client et validation métier du permis de conduire
**Objective:** Démontrer la création/modification du dossier conducteur (`customer_profiles`) avec validation de l'âge minimum, du code pays ISO-2 et des dates de validité du permis.
**Prerequisites:** Client `demo.alice@luxuar.local` connecté.
**Interface:** Navigateur sur `http://localhost:3000/account/profile`.
**Step-by-step actions:**
1. Ouvrir `/account/profile`.
2. Cliquer sur `Complete profile` ou `Edit profile`.
3. Saisir : `Date of birth`: `1992-05-15`, `Address`: `12 Andrassy ut`, `City`: `Budapest`, `Postal code`: `1061`, `Country code`: `HU`.
4. Dans la section `DRIVING LICENCE`, saisir `Licence number`: `HU-DEMO-9988`, `Licence country`: `HU`, `Issued on`: `2016-06-01`, `Expires on`: `2032-06-01`.
5. Cliquer sur `Save profile` et observer le passage en mode consultation + suppression de l'alerte permis sur `/account`.
**Expected result:** Enregistrement validé en table `customer_profiles`, indispensable pour débloquer la confirmation sur `/vehicles/[id]/reserve`.
**Professor explanation:** "Before booking any supercar or hypercar, customers must register a valid driving licence and address in their profile. The backend validates age rules, two-letter country codes, and licence expiration dates."
**Technical explanation:** `PUT /api/customer-profile` (proxy vers `PUT /customer-profile/me` dans `CustomerProfilesController`) valide le DTO (`minLicenceYears`, `supercarMinAge`, `hypercarMinAge` selon `SettingsService`).
**Verification:** Revenir sur `/vehicles/[id]/reserve` : l'étape 6 (`Driver information`) affiche désormais le badge vert `Licence verified on file`.
**Alternative scenario:** Saisir une date d'expiration déjà passée (`2020-01-01`) ou antérieure à la date de retour du véhicule : la réservation signale `Licence expires before the return date` et bloque la confirmation.
**Estimated duration:** 2 min
**Recovery procedure:** Remettre des dates de permis valides jusqu'en `2032`.
**Statut de vérification:** `[VÉRIFIÉ — CODE & BASE LIVE]` + `[TESTÉ — AUTOMATISÉ]` (`users.profile.spec.ts`)

---

### DEMO-016
**Scenario ID:** DEMO-016
**Functionality:** Liste client des réservations, filtrage 6 catégories et Pass Check-In
**Objective:** Montrer comment le client suit ses réservations (stepper 5 étapes, filtrage, recherche, annulation, contrat et génération du code PIN 8 chiffres).
**Prerequisites:** Client connecté possédant des réservations (idéalement `R1`..`R4` ou celle créée en Partie 3).
**Interface:** Navigateur sur `http://localhost:3000/account/reservations`.
**Step-by-step actions:**
1. Ouvrir `http://localhost:3000/account/reservations`.
2. Montrer les 6 onglets de catégories strictes (`Pending Approval`, `Awaiting Payment`, `Confirmed`, `Active Rental`, `Completed`, `Rejected` qui regroupe refus, expirées, annulées et no-show).
3. Taper un numéro de référence (ex. `RES-2026-`) dans la barre de recherche ou changer le tri (`pickup_nearest`, `amount_highest`).
4. Sur une réservation au statut `confirmed`, cliquer sur **`Showroom Check-In Pass`** pour afficher la modale `CheckInCodeModal` contenant le code PIN à usage unique (8 chiffres) et l'agence de retrait.
5. Sur une réservation `confirmed`, `active_rental` ou `completed`, cliquer sur **`Rental Agreement`** pour prévisualiser la modale contrat.
**Expected result:** Génération d'un pass de check-in haché en base (`reservation_checkin_credentials`) et affichage clair du stepper d'avancement sur chaque carte.
**Professor explanation:** "From the reservations hub, customers track their bookings across six clean lifecycle categories, open digital rental agreements, and generate a one-time 8-digit PIN pass when arriving at the showroom."
**Technical explanation:** `frontend/src/app/account/reservations/page.tsx` utilise `lib/reservation-status.ts` et appelle `POST /api/reservations/by-number/:num/check-in-code` -> `POST /reservations/me/:num/check-in-code` (`ReservationsService.generateCheckInCode`).
**Verification:** Le code PIN affiché comporte 8 chiffres et expire après la fenêtre configurée (contrôlé en E2E par `availability.e2e-spec.ts`).
**Alternative scenario:** Essayer de cliquer sur `Cancel Reservation` alors que l'heure de retrait est passée : le bouton d'annulation disparaît (`Date.parse(pickupAt) > currentTime`).
**Estimated duration:** 2 min
**Recovery procedure:** Fermer la modale `CheckInCodeModal`.
**Statut de vérification:** `[VÉRIFIÉ — CODE & BASE LIVE]`

---

### DEMO-017
**Scenario ID:** DEMO-017
**Functionality:** Suivi des locations actives et historique de garde client (`/account/rentals`)
**Objective:** Montrer la vue dédiée aux locations actives/clôturées avec télémétrie d'inspection de remise (`mileageKm`, `fuelLevelPct`, état, extensions).
**Prerequisites:** Client possédant au moins une location active ou clôturée (`rentals`).
**Interface:** Navigateur sur `http://localhost:3000/account/rentals`.
**Step-by-step actions:**
1. Ouvrir `http://localhost:3000/account/rentals`.
2. Filtrer entre `All`, `Active`, `Overdue` et `History`.
3. Cliquer sur `Handover Inspection` sur une carte de location pour déployer le tiroir de télémétrie (kilométrage départ, carburant %, état général, extensions éventuelles).
4. Cliquer sur le bouton du contrat pour consulter ou télécharger le document PDF officiel.
**Expected result:** Affichage de la télémétrie exacte issue de `rentals` + `inspections` et badge `Overdue Return` si l'échéance est dépassée.
**Professor explanation:** "Once handover completes, the vehicle moves to Active Rentals where the customer can inspect recorded handover telemetry such as mileage and fuel percentage, along with official PDF contracts."
**Technical explanation:** `frontend/src/app/account/rentals/page.tsx` consomme `GET /api/rentals/me` -> `GET /rentals/me` (`RentalsCustomerController` -> `RentalsService.findCustomerRentals`).
**Verification:** Les valeurs affichées correspondent exactement aux colonnes `pickup_mileage_km` et `pickup_fuel_level_pct` en base.
**Alternative scenario:** Client sans aucune location passée : l'état vide explique le fonctionnement du passage en agence avec lien vers `/account/reservations`.
**Estimated duration:** 1 min
**Recovery procedure:** Replier le panneau `Hide Telemetry`.
**Statut de vérification:** `[VÉRIFIÉ — CODE & BASE LIVE]`

---

### DEMO-018
**Scenario ID:** DEMO-018
**Functionality:** Collection Privée, Favoris et Niveaux de Fidélité (`/account/premium`)
**Objective:** Démontrer la liste de souhaits (`vehicle_favorites`), le calcul de niveau de fidélité et expliquer honnêtement sa portée métier.
**Prerequisites:** Client connecté ; ajout possible d'un favori depuis `/vehicles`.
**Interface:** Navigateur (`/vehicles` puis `/account/premium`).
**Step-by-step actions:**
1. Sur `/vehicles`, cliquer sur l'icône cœur/favori d'un véhicule pour l'enregistrer (`POST /api/premium/me/favorites/:id`).
2. Ouvrir `http://localhost:3000/account/premium`.
3. Montrer la carte **MEMBERSHIP** affichant le palier (`MEMBER`, `SILVER`, `GOLD` ou `PLATINUM`), le nombre de locations terminées et le montant total dépensé (`spentEur`).
4. Montrer la grille `Saved vehicles` et retirer un favori pour prouver la bascule instantanée.
**Expected result:** Sauvegarde persistante en table `favorite_vehicles`, recalcul dynamique du palier fidélité selon les locations terminées.
**Professor explanation:** "Customers have a private wishlist and a loyalty tier computed from completed rentals and total spend. Important detail: by design, our loyalty tier is strictly informational for concierge recognition and does not secretly alter regulated prices."
**Technical explanation:** `PremiumService` (`GET /premium/me/loyalty`, `POST /premium/me/favorites/:vehicleId`) calcule le palier côté serveur. Comme documenté dans le code (`tier` note), aucun rabais automatique caché n'est injecté hors codes promo / règles de durée explicites.
**Verification:** Décocher un favori sur `/account/premium` et rafraîchir `/vehicles` : le cœur redevient inactif.
**Alternative scenario:** Tenter d'accéder à `/account/premium` sans être connecté : `AppErrorState` ou redirection authentification.
**Estimated duration:** 1 min 30
**Recovery procedure:** Aucune.
**Statut de vérification:** `[VÉRIFIÉ — CODE & BASE LIVE]` + `[TESTÉ — AUTOMATISÉ]` (`premium.service.spec.ts`)

---

### DEMO-019
**Scenario ID:** DEMO-019
**Functionality:** Soumission d'avis vérifiés post-location (Véhicule & Service)
**Objective:** Prouver que seuls les clients ayant réellement **clôturé** une location peuvent laisser un avis public (zéro faux avis anonyme).
**Prerequisites:** Client possédant au moins une location au statut `completed` ou `converted/closed` (ex. `RES-2026-000004` via le script de seed) non encore notée.
**Interface:** Navigateur sur `http://localhost:3000/account/premium` (et popup `review-popup.tsx`).
**Step-by-step actions:**
1. Sur `/account/premium`, descendre jusqu'au formulaire d'avis (`eligible` issu de `/api/premium/me/reviewable`).
2. Sélectionner la réservation éligible, choisir la note véhicule (`5 ★ — Extraordinary`), saisir un titre et un commentaire, ainsi que la note de service.
3. Soumettre l'avis (`POST /api/premium/me/reviews`).
4. Retourner ensuite sur la fiche publique `/vehicles/[id]` du véhicule noté et constater l'apparition de l'avis vérifié.
**Expected result:** Avis créé en table `vehicle_reviews` (et/ou `service_reviews`), réservation immédiatement retirée de la liste `reviewable` (unicité par réservation).
**Professor explanation:** "To eliminate fake reviews, our backend restricts review submission strictly to customers who have completed a real rental, verified directly through our `/reviewable` eligibility endpoint."
**Technical explanation:** `PremiumService.getReviewableReservations` et `submitReview` vérifient que la réservation appartient au client, est terminée, et n'a pas encore reçu d'avis.
**Verification:** Un second essai de notation sur la même réservation est rejeté par le backend et disparaît du sélecteur.
**Alternative scenario:** Si un client n'a aucune location terminée, la liste `reviewable` est vide : aucune faille ne permet de noter un véhicule non loué via l'API (`POST /premium/me/reviews` renvoie `400`/`403`).
**Estimated duration:** 1 min 30
**Recovery procedure:** Pas de suppression UI de l'avis ; utiliser un compte dédié si vous voulez re-tester le popup `review-popup`.
**Statut de vérification:** `[TESTÉ — AUTOMATISÉ]` (`premium.service.spec.ts`) + `[VÉRIFIÉ — CODE & BASE LIVE]`

---

### DEMO-020
**Scenario ID:** DEMO-020
**Functionality:** Centre de notifications client en temps réel (SSE) et préférences
**Objective:** Démontrer la réception instantanée sans rechargement (Server-Sent Events) via la cloche d'en-tête (`NotificationBell`) et la page `/notifications`.
**Prerequisites:** Client connecté dans l'Onglet 1, Admin prêt dans l'Onglet 2 (pour approuver une réservation ou déclencher une notification).
**Interface:** Navigateur (`NotificationBell` dans l'en-tête + `/notifications`).
**Step-by-step actions:**
1. Montrer l'icône cloche en haut à droite avec le compteur de non-lus (`unread-count`).
2. Ouvrir DevTools -> `Network` -> filtrer `EventSource` / `stream` : montrer la connexion persistante ouverte vers `/api/notifications/inbox/stream` (battement toutes les 25s).
3. Déclencher une action côté Admin (ex. approuver la réservation du client) : observer l'incrémentation instantanée du badge sur la cloche sans F5 !
4. Ouvrir `/notifications`, tester les onglets (`Unread`, `Bookings`, `Payments`, `Fleet news archive`), cliquer sur `Mark all as read`, `Archive read`, et `Export CSV`.
5. Ouvrir le panneau **Preferences** et montrer les 3 interrupteurs in-app (`bookingUpdates`, `rentalReminders`, `fleetNews`).
**Expected result:** Notification poussée en temps réel via `EventSource` dès le commit backend en base (`user_notifications`), export CSV propre et marquage lu persistant.
**Professor explanation:** "Notifications are delivered in real time over Server-Sent Events (SSE) as soon as the backend commits a booking, payment, or security change, backed by a 60-second polling fallback."
**Technical explanation:** `InboxService.getStream` maintient un flux RxJS `Observable` par `userId` avec heartbeat 25s. `notification-bell.tsx` et `notification-center.tsx` s'y abonnent via `new EventSource('/api/notifications/inbox/stream')`.
**Verification:** Recharger `/notifications` : les éléments marqués lus ou archivés conservent leur état PostgreSQL (zéro stockage factice en `localStorage`).
**Alternative scenario:** Point technique connu vérifié dans `inbox.controller.ts` ligne 71 : si un appel API envoie `{ emailEnabled: true }` sur `PATCH /notifications/inbox/preferences`, le backend renvoie volontairement `400 Email delivery is not configured` (l'UI force `emailEnabled: false`), car les e-mails transactionnels critiques sont toujours gérés de manière obligatoire par `EmailOutboxService`.
**Estimated duration:** 2 min
**Recovery procedure:** Aucune.
**Statut de vérification:** `[TESTÉ — AUTOMATISÉ]` (`inbox.service.spec.ts`) + `[VÉRIFIÉ — CODE & BASE LIVE]`

---

### DEMO-021
**Scenario ID:** DEMO-021
**Functionality:** Contrôle de sécurité client — Changement de route & protection IDOR sur les dossiers
**Objective:** Prouver côté client qu'un utilisateur connecté ne peut consulter ni modifier les réservations, paiements ou notifications d'un autre client.
**Prerequisites:** Client A (`demo.alice@luxuar.local`) connecté dans le navigateur ; existence d'une réservation appartenant à un autre client (ex. Client B ou `RES-2026-000001`).
**Interface:** Navigateur (`/reservations/[numero-client-B]`, `/admin`) et/ou console DevTools.
**Step-by-step actions:**
1. En étant connecté comme Client A, tenter d'ouvrir directement `http://localhost:3000/admin` : constater le blocage/redirection vers `/account`.
2. Tenter d'ouvrir `/reservations/RES-2026-999999` ou le numéro de réservation appartenant au Client B : constater le refus `AppErrorState` (`Reservation not found or access denied`).
3. Via la console DevTools (`fetch('/api/reservations/by-number/RES-AUTRE-CLIENT')`), montrer le code HTTP `403` / `404` renvoyé par le backend sans fuite d'information.
**Expected result:** Cloisonnement strict par `userId` dans toutes les requêtes TypeORM/SQL et rejet `RolesGuard` sur tout préfixe `/admin`.
**Professor explanation:** "Every customer resource—reservations, payments, contracts, and notifications—is strictly scoped to the authenticated user's ID on the backend, blocking cross-customer IDOR access and admin route escalation."
**Technical explanation:** Vérifié dans `security.e2e-spec.ts` (tests HTTP : client accédant à une route admin -> `403` ; client accédant à la réservation ou notification d'un autre client -> `404` sans fuite d'existence).
**Verification:** Consulter le statut HTTP `403`/`404` dans l'onglet Réseau DevTools.
**Alternative scenario:** Essayer d'accéder à `/account/reservations` en navigation privée (non connecté) : `frontend/src/proxy.ts` redirige immédiatement vers `/login?redirect=%2Faccount%2Freservations`.
**Estimated duration:** 1 min 30
**Recovery procedure:** Revenir sur `/account`.
**Statut de vérification:** `[TESTÉ — AUTOMATISÉ]` (`security.e2e-spec.ts`, `roles.guard.spec.ts`)
