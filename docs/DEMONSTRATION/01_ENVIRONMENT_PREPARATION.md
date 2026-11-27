# 01 — Préparation de l'Environnement de Démonstration

Ce document recense l'état réel de la machine, les services requis, les commandes exactes de démarrage, les données déjà présentes dans PostgreSQL et les procédures propres (sans exposer de secrets réels) pour préparer des comptes de test avant votre passage.

---

## 1. État réel observé sur le poste de travail

| Composant / Outil | État lors de l'audit | Port / Emplacement | Remarque importante |
| :--- | :--- | :--- | :--- |
| **PostgreSQL 15+** (`psql`, `pg_dump`) | ✅ **Démarré et actif** | `127.0.0.1:5432` (`luxury_car_rental`) | `92` tables, `59` véhicules, `10` agences, `25` migrations appliquées |
| **Node.js / npm** | ✅ **Installé** | `C:\Program Files\nodejs\node.exe` | Backend NestJS 12 + Frontend Next.js 16.3.8 |
| **Backend NestJS** (`backend/`) | ⏸️ Arrêté par défaut | `http://localhost:3001` | Fichier `backend/.env` déjà présent (`MAILPIT_ENABLED=true`, `STRIPE_TEST_MODE=true`) |
| **Frontend Next.js** (`frontend/`) | ⏸️ Arrêté par défaut | `http://localhost:3000` | `frontend/.env.local` absent → utilise le défaut `http://localhost:3001` (cf. `frontend/src/lib/api.ts`) |
| **Mailpit (SMTP local)** | ⚠️ **Binaire non trouvé sur PATH** | SMTP `127.0.0.1:1025` / Web UI `:8025` | Fichiers temporaires `mailpit-*.db` vus dans `%LOCALAPPDATA%\Temp` → à installer ou lancer depuis son dossier réel ou Docker |
| **Stripe CLI** | ⚠️ Non installé sur PATH | Mode Test local actif sans CLI | Le backend fonctionne en mode test Stripe (`STRIPE_TEST_MODE=true`) sans exiger le CLI Stripe pour le formulaire carte ou Checkout |
| **Google Chrome / Edge** | ✅ Présent | `C:\Program Files\Google\Chrome\Application\chrome.exe` | Compatible Passkeys / Windows Hello sur `localhost` |

> [!WARNING]
> **Hygiène des secrets :** Ce guide n'affiche **jamais** les valeurs de `.env` (`JWT_SECRET`, `DB_PASSWORD`, `STRIPE_SECRET_KEY`, `OUTBOX_ENCRYPTION_KEY`) ni les hachages ou e-mails privés réels extraits de la base. Utilisez uniquement vos propres identifiants locaux configurés avant la séance.

---

## 2. Prérequis et variables d'environnement

### 2.1 Vérification de `backend/.env` (sans modifier le dépôt)
D'après `backend/.env.example` et `backend/src/config/env.schema.ts`, vérifiez que votre `backend/.env` contient bien :

```env
NODE_ENV=development
PORT=3001
FRONTEND_URL=http://localhost:3000
BACKEND_PUBLIC_URL=http://localhost:3001

# Base PostgreSQL locale
DB_HOST=127.0.0.1
DB_PORT=5432
DB_DATABASE=luxury_car_rental

# JWT & WebAuthn Passkeys
JWT_ACCESS_EXPIRES_IN=15m
JWT_REFRESH_EXPIRES_IN=7d
WEBAUTHN_RP_NAME=Luxury Cars
WEBAUTHN_RP_ID=localhost
WEBAUTHN_ORIGIN=http://localhost:3000

# Sécurité MFA & Expiration
EMAIL_VERIFICATION_EXPIRES_IN_SECONDS=300
PASSWORD_RESET_EXPIRES_IN_SECONDS=3600
ENABLE_MANDATORY_ADMIN_MFA=true

# Mailpit local (doit pointer vers 127.0.0.1 / localhost)
MAILPIT_ENABLED=true
MAILPIT_SMTP_HOST=127.0.0.1
MAILPIT_SMTP_PORT=1025
MAILPIT_URL=http://localhost:8025

# Paiement Stripe en mode Test
STRIPE_TEST_MODE=true
STRIPE_CURRENCY=eur
# STRIPE_SECRET_KEY=sk_test_... (optionnel si simulation carte intégrée, requis pour vraie session Stripe Checkout)
```

> [!NOTE]
> Dans `backend/src/config/env.schema.ts`, `EMAIL_VERIFICATION_EXPIRES_IN_SECONDS` est plafonné à **300 secondes (5 minutes)** maximum, et `MAILPIT_SMTP_HOST` n'est autorisé que sur `localhost` ou `127.0.0.1`.

### 2.2 Configuration optionnelle Frontend (`frontend/.env.local`)
Si vous souhaitez expliciter les URLs côté Next.js (sinon `http://localhost:3001` est pris par défaut), créez un fichier local non suivi par Git `frontend/.env.local` basé sur `frontend/.env.example` :

```env
NEXT_PUBLIC_API_URL=http://localhost:3001
API_BASE_URL=http://localhost:3001
BACKEND_API_URL=http://localhost:3001
```

---

## 3. Commandes exactes de démarrage (dans l'ordre)

Ouvrez **4 terminaux PowerShell** (ou Windows Terminal en 4 onglets) :

### Terminal 1 — Vérifier PostgreSQL et lancer Mailpit

```powershell
# 1. Vérifier que PostgreSQL 15 écoute bien sur le port 5432
Test-NetConnection -ComputerName 127.0.0.1 -Port 5432

# 2. Lancer Mailpit (SMTP :1025 + Interface Web :8025)
# Option A : Si mailpit.exe est téléchargé localement (ex: C:\tools\mailpit\mailpit.exe)
# Téléchargement officiel Windows amd64 : https://github.com/axllent/mailpit/releases
mailpit.exe --smtp 127.0.0.1:1025 --listen 127.0.0.1:8025

# Option B : Via Docker Desktop si installé
# docker run -d --name luxuar-mailpit -p 1025:1025 -p 8025:8025 axllent/mailpit
```

> [!TIP]
> Si aucun serveur SMTP n'écoute sur `127.0.0.1:1025`, `EmailOutboxService` passe les e-mails en statut `retrying` puis `failed` après `max_attempts`, tout en conservant le contenu chiffré AES-256-GCM en base. **Avoir Mailpit lancé avant la démo est indispensable pour montrer la réception des e-mails.**

### Terminal 2 — Démarrer le Backend NestJS (`http://localhost:3001`)

```powershell
cd "C:\Users\soulaimen pc\Downloads\LuxuaryCars-main\LuxuaryCars-main\backend"
npm run start:dev
```

Attendre le message dans les logs :
- `Application listening on port 3001` (ou absence d'erreur de connexion PostgreSQL / schéma TypeORM).
- Vérification rapide : `Invoke-RestMethod http://localhost:3001/health` doit retourner `{ status: "ok", database: "up", ... }`.

### Terminal 3 — Démarrer le Frontend Next.js (`http://localhost:3000`)

```powershell
cd "C:\Users\soulaimen pc\Downloads\LuxuaryCars-main\LuxuaryCars-main\frontend"
npm run dev
```

Attendre `Ready in ...` puis vérifier l'ouverture de `http://localhost:3000`.

### Terminal 4 — Terminal libre pour commandes SQL / CLI / Tests / Diagnostic

```powershell
cd "C:\Users\soulaimen pc\Downloads\LuxuaryCars-main\LuxuaryCars-main"
# Test de santé lecture seule des serveurs et du catalogue :
node scripts/smoke-site.mjs
```

---

## 4. Inventaire des données déjà présentes en base (`luxury_car_rental`)

Notre inspection en lecture seule de `luxury_car_rental` (effectuée le jour de l'analyse) a confirmé la présence des données suivantes :

- **Flotte & Catalogue :** `59` véhicules répartis sur `14` marques (`brands`), `8` catégories (`categories`) et `60` modèles (`vehicle_models`). Exemple vérifié : *Aston Martin DB12*, *DBS Superleggera*, *DBX707* (plaque `LC-0026`, `LC-0049`, `LC-0051` avec règles tarifaires actives).
- **Agences (`rental_locations`, `10` lignes) :** Inclut notamment `BUD-SHOWROOM` (*Budapest Flagship Showroom*, `09:00–18:00`, `Europe/Budapest`) ainsi que des agences de test `DEMO-*` ouvertes `00:00–23:59`.
- **Options Premium (`premium_extras`, `4` lignes actives) :**
  - `CHILD_SEAT` : Bespoke Carbon Child Seat (`45 €` / location)
  - `EXTRA_DRIVER` : Additional Approved Driver (`15 €` / jour)
  - `GPS` : Track Telemetry & Navigation Suite (`15 €` / location)
  - `PROTECTION_PLUS` : Concierge Zero-Excess Coverage (`30 €` / jour)
- **Codes Promo (`premium_promotions`, `2` lignes) :**
  - `SUMMER15` : `15 %` de réduction (valide jusqu'au `2026-12-12` — **⚠️ actif lors d'une démo avant le 12/12/2026, attention si la date système dépasse 2026-12-12 !**)
  - `WELCOME10` : `10 %` de réduction (valide jusqu'au `2027-01-11`)
- **Politique de frais de retour (`rental_fee_policy`) :** `mileage_allowance_per_day = 200 km`, `late_fee_per_day = 0.00 €`, `fuel_fee_per_percent = 0.00 €`, `excess_mileage_fee = 0.00 €` (donc par défaut aucune pénalité automatique n'est facturée sauf si configurée à des valeurs > 0 via `PUT /returns/admin/policy`).
- **Zones de service (`service_zones`) :** `HU-ALL` présente en base (usage catalogue/devis uniquement).
- **Paramètres plateforme (`platform_settings`) :** `dynamic_pricing_enabled = 'true'`, `predictive_analytics_enabled = 'true'`, `approved_pricing_rules` actif pour `LC-0026`, `LC-0049`, `LC-0051`.

---

## 5. Comptes de test fictifs et procédure de préparation isolée

> [!CAUTION]
> **Rappel :** N'exécutez les commandes de création ci-dessous **que si** vos comptes de démonstration ne sont pas encore créés ou si vous souhaitez un jeu de données neuf juste avant l'exposé. Ne modifiez pas la base pendant le simple travail de préparation documentaire.

### 5.1 Comptes recommandés (données 100 % fictives pour la démo)

| Rôle | E-mail fictif conseillé | Mot de passe fictif (≥ 12 car.) | Méthode de création | Utilité dans la démo |
| :--- | :--- | :--- | :--- | :--- |
| **Admin Principal** | `demo.admin@luxuar.local` | `LuxuarAdmin!2026` | Script CLI `create-admin.mjs` | Toutes les démos Admin (`DEMO-022`..`DEMO-046`), MFA Passkey/Recovery |
| **Client Vérifié A** | `demo.alice@luxuar.local` | `LuxuarClient!2026` | Formulaire `/register` + validation Mailpit | Parcours complet client, profil permis valide, paiement Stripe, fidélité |
| **Client B (Conflit / IDOR)** | `demo.bob@luxuar.local` | `LuxuarClientB!2026` | Formulaire `/register` + validation Mailpit | Conflit temps réel à 2 onglets (`DEMO-058`) et preuve anti-IDOR |
| **Client Non Vérifié C** | `demo.unverified@luxuar.local` | `LuxuarUnverified!26` | Formulaire `/register` **sans cliquer le lien** | Preuve blocage réservation `EMAIL_VERIFICATION_REQUIRED` |

### 5.2 Commandes CLI de création / récupération Admin (prêtes à l'emploi)

Le dépôt fournit 3 scripts dédiés dans `backend/scripts/` :

```powershell
cd "C:\Users\soulaimen pc\Downloads\LuxuaryCars-main\LuxuaryCars-main\backend"

# 1. Créer un administrateur de démo (génère aussi des codes de récupération ou un lien d'enrôlement)
node scripts/create-admin.mjs --email demo.admin@luxuar.local --first Demo --last Admin

# 2. En cas de perte de Passkey / codes avant l'exposé : générer un token d'enrôlement MFA
node scripts/issue-admin-enrollment.mjs

# 3. Ou générer de nouveaux codes de récupération d'urgence en CLI
node scripts/recover-admin-mfa.mjs
```

### 5.3 Jeux de données de démonstration manquants ou optionnels

Certaines démonstrations avancées (en particulier les sections **Analytics**, **Paiements** et **Cycles complets**) gagnent en impact visuel avec les 4 réservations canoniques (`R1` à `R4`) déjà prévues par le projet :

- **Ce que fournit déjà le script `backend/scripts/seed-four-demo-reservations.mjs` :**
  - `RES-2026-000001` (`pending`) — À approuver en direct par l'Admin.
  - `RES-2026-000002` (`awaiting_payment`) — Prête pour paiement carte / Stripe Checkout en direct.
  - `RES-2026-000003` (`active_rental`) — Location en cours pour démonstration du retour & caution.
  - `RES-2026-000004` (`completed`) — Dossier clôturé permettant d'ouvrir immédiatement le modal Contrat & Facture PDF et de soumettre un avis client vérifié.

> [!WARNING]
> Le script `seed-four-demo-reservations.mjs` **supprime** (`DELETE FROM ...`) toutes les réservations, paiements et locations existants avant d'insérer `RES-2026-000001` à `000004`. **Sauvegardez d'abord** votre base avec `npm run db:backup` avant de l'exécuter !

- **Données supplémentaires recommandées pour la démo d'algorithmes (Partie 7) :**
  1. **Maintenance prédictive (`DEMO-070`) :** Avoir au moins un véhicule proche du seuil kilométrique (`mileage_km % 10000 >= 8500`, soit à moins de `1 500 km` de la tranche de `10 000 km`, ou > `10 000 km` depuis sa dernière maintenance) pour voir apparaître une alerte `DUE SOON` ou `OVERDUE` dans `/admin/maintenance`.
  2. **Demande dynamique (`DEMO-066`) :** Pour déclencher le facteur `Demand Pressure` dans `DynamicPricingService`, une catégorie doit posséder au moins **2 véhicules actifs** et au moins **3 réservations sur 90 jours** avec un taux d'utilisation $\ge 75\%$.
  3. **Passkey Windows Hello (`DEMO-013`, `DEMO-078`) :** Vérifiez que le verrouillage Windows Hello (PIN / Biométrie) est configuré sous Windows 10/11 et que vous accédez au site via `http://localhost:3000` (WebAuthn exige un contexte sécurisé `localhost` ou HTTPS). En secours, gardez toujours un code de récupération `XXXX-XXXX-XXXX-XXXX` imprimé ou noté hors écran partagé !
  4. **Politique de frais de retour (`DEMO-041` / `returns/admin/policy`) :** Par défaut `late_fee_per_day`, `fuel_fee_per_percent` et `excess_mileage_fee` valent `0.00 €` en base. Si vous voulez démontrer des frais automatiques via l'API `/returns`, ajustez-les à des valeurs positives ; sinon dans `/admin/returns`, vous pouvez saisir manuellement un montant retenu + `excessDamageAmount` lors du règlement de caution.

---

## 6. Vérification rapide avant de commencer la démo

```powershell
# Vérifier l'intégrité du schéma et les comptages DB en lecture seule
cd "C:\Users\soulaimen pc\Downloads\LuxuaryCars-main\LuxuaryCars-main\backend"
npm run db:audit

# Sauvegarder l'état sain avant présentation (stocké dans backend/backups/, ignoré par Git)
npm run db:backup
npm run db:backup:verify
```
