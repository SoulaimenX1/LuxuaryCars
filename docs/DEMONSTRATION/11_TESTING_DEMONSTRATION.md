# 11 — Infrastructure de Tests, Qualité Logicielle & Preuves Vérifiées

Ce document présente l'infrastructure de test complète de **LUXUAR**, les **commandes exactes** pour exécuter chaque catégorie devant le professeur, les **résultats réels obtenus lors de notre exécution le jour de l'audit**, et un **bilan honnête des tests manquants ou incomplets**.

---

## 1. Tableau récapitulatif des vérifications exécutées (État réel vérifié)

Toutes les vérifications ci-dessous ont été exécutées sur le code actuel sans aucune modification des sources applicatives :

| Catégorie | Commande exacte | Périmètre couvert | Résultat réel observé |
| :--- | :--- | :--- | :--- |
| **Tests Unitaires Backend** | `cd backend; npm run test` | `44` fichiers `.spec.ts` (Auth, MFA, Passkeys, RateLimit, Pricing, Prédictif, Dispo, Réservations, NoShow, Locations, Retours, Finance, PDF, Outbox, Inbox, Zones) | ✅ **44 / 44 fichiers passés · 458 / 458 tests passés** (`0` échec, `0` ignoré) en `20.92s` |
| **Couverture de Code Backend** | `cd backend; npm run test:cov` | Couverture V8 sur tous les fichiers sources unitaires (`src/`) | ⚠️ Baseline historique avant déplacement `auto-archive` (`65.84%` Statements · `54.72%` Branch · `56.85%` Functions · `66.90%` Lines) |
| **Tests E2E / Intégration PostgreSQL réel** | `cd backend; npm run test:e2e` | `12` suites `.e2e-spec.ts` contre **bases PostgreSQL 15 jetables réelles** (`schema.sql` + `25` patches) + vrai serveur HTTP NestJS Supertest | ✅ **12 / 12 fichiers passés · 117 / 117 tests passés** (`0` échec, `0` ignoré) en `46.04s` |
| **Linter Backend (`oxlint`)** | `cd backend; npm run lint` | `268` fichiers (`src/` + `test/`), `111` règles type-aware | ✅ **`0` warning, `0` error** (`7.3s`) |
| **Compilateur TypeScript Backend** | `cd backend; npx tsc --noEmit` | Vérification stricte de typage TypeScript 6 backend | ✅ **Exit 0** (`0` erreur) |
| **Build de Production Backend** | `cd backend; npm run build` | Compilation NestJS + SWC | ✅ **`210` fichiers compilés** en `791.22ms` (`Exit 0`) |
| **Linter Frontend (`ESLint`)** | `cd frontend; npx eslint . --max-warnings=0` | Règles `eslint-config-next/core-web-vitals` + `typescript` | ✅ **Exit 0** (`0` warning, `0` error) |
| **Compilateur TypeScript Frontend** | `cd frontend; npx tsc --noEmit` | Typage strict Next.js 16 + React 19 | ✅ **Exit 0** (`0` erreur) |
| **Build de Production Frontend** | `cd frontend; npm run build` | `Next.js 16.3.8 (Turbopack)` — optimisation de toutes les routes UI & BFF | ✅ **Compilation réussie · `100/100` pages/routes compilées** (`5.7s` + `9.2s` TS) |
| **Scripts Playwright E2E Navigateur & UI** | `node scripts/smoke-site.mjs`, `verify-real-browser-interactions.mjs`, `css-layout-audit.mjs` | Smoke HTTP lecture seule, interactions Chrome réelles, audit CSS 10 résolutions + 2 thèmes | ⚠️ **Non exécutés en session** (exigent que `frontend:3000` et `backend:3001` tournent en parallèle) |

> [!NOTE]
> Les tests E2E backend (`npm run test:e2e`) utilisent `backend/test/support/itest-database.ts` : ils créent automatiquement des bases PostgreSQL temporaires distinctes (ex. `luxury_car_rental_security_itest`, `luxury_car_rental_availability_itest_<pid>`), y appliquent `schema.sql` + `patches/`, exécutent les tests, et ne touchent **jamais** votre base de travail `luxury_car_rental`.

---

## 2. Détail des catégories de tests à montrer au professeur

### 2.1 Tests Unitaires (`backend/src/**/*.spec.ts` — 44 fichiers, 458 tests)
- **Commande globale :**
  ```powershell
  cd "C:\Users\soulaimen pc\Downloads\LuxuaryCars-main\LuxuaryCars-main\backend"
  npm run test
  ```
- **Démos ciblées rapides (< 3 secondes devant le jury) :**
  - *Tarification dynamique & Élasticité :*
    `npx vitest run src/pricing/dynamic-pricing.service.spec.ts src/pricing/admin-pricing.spec.ts src/dashboard/pricing-demand-intelligence.spec.ts` (`20 + 16 + 9 = 45 tests`)
  - *Sécurité Auth / MFA / Passkeys :*
    `npx vitest run src/auth/auth.service.spec.ts src/auth/mfa/mfa-e2e-readiness.spec.ts src/auth/passkeys/passkeys.service.spec.ts` (`13 + 7 + 9 = 29 tests`)
  - *No-Show unitaires & Archivage conditionnel E2E (18 bloqueurs) :*
    `npx vitest run src/reservations/no-show.service.spec.ts` (`5 tests`) · `npx vitest run --config ./vitest.config.e2e.ts test/auto-archive.e2e-spec.ts` (`11 tests`, PostgreSQL requis)
  - *Outbox SMTP chiffré AES-256-GCM & PDFKit :*
    `npx vitest run src/notifications/email-outbox.service.spec.ts src/finance/luxury-pdf.spec.ts` (`11 + 12 = 23 tests`)
- **Ce que cela prouve :** Exactitude isolée de toutes les formules de calcul, règles de seuils, masquage de secrets, génération binaire `%PDF-` et tolérance aux pannes (avec repositories/dépendances simulés via mocks Vitest).

### 2.2 Tests d'Intégration, Sécurité, Finance & Concurrence E2E (`backend/test/*.e2e-spec.ts` — 12 fichiers, 117 tests)
- **Commande complète :**
  ```powershell
  cd "C:\Users\soulaimen pc\Downloads\LuxuaryCars-main\LuxuaryCars-main\backend"
  npm run test:e2e
  ```
- **Détail des 12 suites et ce que chacune prouve sur un vrai PostgreSQL :**
  1. `test/app.e2e-spec.ts` (`1` test) : Démarrage complet de `AppModule` NestJS + route `/`.
  2. `test/availability.e2e-spec.ts` (`34` tests) : **Test de concurrence & disponibilité temps réel** — prouve plusieurs véhicules physiques du même modèle, fenêtres horaires par agence, blocages maintenance, expiration `no_show` dans le fuseau local, insertion concurrente parallèle bloquée par la contrainte GiST `EXCLUDE USING gist`, et envoi SMTP outbox réel via serveur SMTP éphémère en mémoire.
  3. `test/security.e2e-spec.ts` (`15` tests) : Inscription/connexion HTTP réelles, rotation de Refresh Tokens, **détection de réutilisation de jeton révoquant tout le compte**, blocage `403` d'un client vers `/admin/*`, isolement `404` anti-IDOR sur réservations/notifications d'un autre client, rédaction outbox après livraison SMTP.
  4. `test/admin-zero-trust-mfa.e2e-spec.ts` (`6` tests couvrant scénarios 1–18) : Preuve de bout en bout du modèle Zero-Trust (Skip MFA -> `ADMIN_READ_ONLY` bloquant toute mutation `403`, signature Passkey virtuelle FIDO2 ECDSA, protection contre attaque cross-account Passkey, rédemption atomique concurrente de code de récupération, expiration 30 min non prolongée par Refresh, exigence Passkey fraîche `<= 120s` pour régénération des codes).
  5. `test/rate-limit.e2e-spec.ts` (`5` tests) : Preuve `429 Too Many Requests` + `Retry-After` sur `/auth/register`, `/login`, `/verify-email/request`, `/password-reset/request` avec résistance au spoofing `X-Forwarded-For`, variation de casse e-mail et anti-fuite `409`.
  6. `test/audit-security.e2e-spec.ts` (`7` tests) : Audit sécurité multi-agences (Staff A vs Staff B), limitation de débit et intégrité des logs d'audit.
  7. `test/stripe-booking-lifecycle.e2e-spec.ts` (`13` tests) : Parcours complet Stripe HTTP (`pending` -> `awaiting_payment` -> webhook/paiement -> `confirmed` -> `active_rental` -> `completed`), rejeu idempotent webhook, non-interférence rejet paiement agence vs paiement Stripe validé.
  8. `test/f18-finance.e2e-spec.ts` (`14` tests) : Comptabilité double flux, séquestre caution, règlements manuels vs Stripe, retours physiques.
  9. `test/finance.e2e-spec.ts` (`3` tests) : Conflits financiers et cohérence transactionnelle `FinanceService`.
  10. `test/returns.e2e-spec.ts` (`2` tests) : Règles Path A `ReturnsService` (calcul retour, interdiction de clôturer si facture ou caution non soldée).
  11. `test/maintenance-audit.e2e-spec.ts` (`6` tests) : Reproductibilité des migrations SQL (`018`), non-destruction des blocs maintenance dans `vehicle_unavailability_audit` et unicité anti-doublon.
  12. `test/auto-archive.e2e-spec.ts` (`11` tests) : Archivage automatique conditionnel (18 codes bloqueurs métier), idempotence concurrente et respect du flag `manual_unarchive`.

### 2.3 Couverture de code (`npm run test:cov`)
- **Commande :** `cd backend; npm run test:cov`
- **Chiffres mesurés sur la suite unitaire :** `65.84%` Statements · `54.72%` Branches · `56.85%` Functions · `66.90%` Lines.
- **Note méthodologique importante à expliquer au jury :** Plusieurs contrôleurs HTTP fins (ex. `auth.controller.ts` `13.63%`, `mfa.controller.ts` `8.62%`) et requêtes SQL directes (`returns.service.ts` `37.63%`) affichent une couverture plus faible dans `npm run test:cov` parce qu'ils sont testés **via Supertest sur vrai PostgreSQL dans `npm run test:e2e`** (lancé séparément sans instrumentation V8 cumulée), plutôt que par des mocks unitaires artificiels.

### 2.4 Scripts de vérification Navigateur Live (`scripts/*.mjs`)
*(Exécuter uniquement lorsque Backend `:3001` et Frontend `:3000` tournent)* :
1. **Smoke HTTP lecture seule :** `node scripts/smoke-site.mjs` (teste `/health`, `/`, `/api/vehicles/catalog`, photos sur disque et `/api/vehicles/available`).
2. **Interactions réelles Playwright (Chrome headless) :** `node scripts/verify-real-browser-interactions.mjs` (catalogue, fiche véhicule, login client et portail). *(Note : ce script contient un exemple d'identifiant dans sa source ; vérifiez qu'il correspond à votre compte de test local avant de le lancer).*
3. **Audit Layout CSS & Responsive (`10` résolutions + Mode Clair/Sombre) :** `node scripts/css-layout-audit.mjs --phase=final --quick` (lecture seule, vérifie débordements horizontaux sur `320px` à `1920px`).

### 2.5 Validation CI/CD GitHub Actions (`.github/workflows/`)
- **`ci.yml` :** Sur chaque `push` ou `pull_request` vers `main`/`master` avec Node 24 :
  - Job `backend` : `npm ci` -> `npm run lint` -> `npx tsc --noEmit` -> `node --check database-audit.mjs && node --check scripts/backup-db.mjs` -> `npm run test` -> `npm run build`. *(Note : `test:e2e` n'est pas dans `ci.yml` car le runner GitHub n'a pas de conteneur PostgreSQL 15 déclaré dans ce workflow).*
  - Job `frontend` : `npm ci` -> `npx eslint . --max-warnings=0` -> `npx tsc --noEmit` -> `npm run build`.
- **`nightly-db-backup.yml` :** Sauvegarde quotidienne PostgreSQL à `02h30 UTC` (`npm run db:backup` -> `pg_dump -Fc` + `.sha256` + `npm run db:backup:verify`), activable par variable `ENABLE_SCHEDULED_DB_BACKUP == 'true'`.

---

## 3. Bilan honnête des tests manquants, partiels ou non exécutés

Pour une transparence académique irréprochable devant le professeur :

1. **Aucun test de charge / stress HTTP dédié (type `k6`, `Artillery`, `Autocannon`) :** La concurrence d'accès critique (double réservation simultanée et rédemption atomique concurrente de codes MFA) est prouvée au niveau base/HTTP pour 2 requêtes simultanées dans `availability.e2e-spec.ts` et `admin-zero-trust-mfa.e2e-spec.ts`, mais le projet ne contient pas de suite de benchmark de montée en charge à 100+ utilisateurs virtuels/seconde.
2. **Aucun test unitaire ou composant Frontend (`Jest` / `Vitest` / `React Testing Library` dans `frontend/`) :** `frontend/package.json` ne comporte pas de script `test`. La qualité frontend repose sur `ESLint` (`--max-warnings=0`), `tsc --noEmit`, `next build` (vérifiés avec 0 erreur), ainsi que les 3 scripts Node/Playwright manuels dans `scripts/`.
3. **Couverture E2E exclue du pipeline GitHub CI (`ci.yml`) :** Bien que les 12 suites E2E (117 tests) passent localement contre PostgreSQL 15, seul `npm run test` (unitaires) est lancé automatiquement sur GitHub Actions.
4. **Tests Navigateur Live (`scripts/*.mjs`) non exécutés durant cet audit :** Parce que notre mandat interdisait toute modification d'état et que les serveurs `3000`/`3001` étaient arrêtés par défaut lors de l'audit, ces 3 scripts sont documentés par lecture directe de leur code source plutôt que par exécution live.
5. **Collections Postman fournies (`backend/test/postman-*.postman_collection.json`) :** `postman-auth-security`, `postman-availability`, `postman-copy5-rentals` sont présentes comme artefacts de test API manuels ; la couverture HTTP automatisée est aujourd'hui assurée par les 12 suites Vitest E2E.
