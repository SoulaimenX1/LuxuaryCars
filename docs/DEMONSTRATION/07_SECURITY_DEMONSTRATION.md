# 07 — Scénarios de Démonstration : Sécurité & Zero-Trust MFA

Ce guide couvre la **Partie 10** de manière rigoureuse et sûre en environnement local. **Pour chaque mécanisme**, un test **légitime (accepté)** et un test **rejeté (bloqué par le système)** sont documentés, en utilisant uniquement des comptes fictifs et en combinant actions directes + preuves par nos suites E2E automatisées vérifiées.

> [!CAUTION]
> **Sécurité présentation :** N'affichez **jamais** de vrais mots de passe personnels, clés `.env`, jetons JWT complets ou liste de codes de récupération utilisables à l'écran devant la salle si vous gardez cette instance active ensuite. Masquez vos terminaux `.env` et utilisez uniquement des exemples fictifs.

---

### DEMO-074
**Scenario ID:** DEMO-074
**Functionality:** Application stricte de la vérification d'e-mail avant réservation
**Objective:** Prouver qu'un client authentifié sans e-mail vérifié peut se connecter à `/account` mais ne peut pas bloquer de véhicule.
**Prerequisites:** Client vérifié (`demo.alice@luxuar.local`) vs Client non vérifié (`demo.unverified@luxuar.local`).
**Interface:** Navigateur (`/vehicles/[id]/reserve`).
**Step-by-step actions:**
1. **Opération légitime :** Connecté en `demo.alice@luxuar.local` (`email_verified_at IS NOT NULL`), créer une réservation ou afficher `Availability confirmed`.
2. **Opération rejetée :** Connecté en `demo.unverified@luxuar.local` (`email_verified_at IS NULL`), tenter de soumettre `/vehicles/[id]/reserve` : rejet HTTP `403 EMAIL_VERIFICATION_REQUIRED` + ouverture de la modale de vérification.
**Expected result:** Succès pour Alice (`201`), rejet `403` avec code structuré pour le compte non vérifié.
**Professor explanation:** "Authenticated customers without a verified email address cannot lock fleet inventory; the backend blocks booking creation with a 403 `EMAIL_VERIFICATION_REQUIRED` error."
**Technical explanation:** `ReservationsService` vérifie `user.emailVerifiedAt !== null` avant transaction de réservation (`DEMO-055`).
**Verification:** Statut `403` visible dans DevTools Network.
**Alternative scenario:** Cliquer sur le bouton `Resend verification email` dans la modale débloque le parcours dès que le lien Mailpit (valable 300s max) est confirmé.
**Estimated duration:** 1 min 30
**Recovery procedure:** Revenir sur la session d'Alice.
**Statut de vérification:** `[TESTÉ — AUTOMATISÉ]` (`auth.service.spec.ts`)

---

### DEMO-075
**Scenario ID:** DEMO-075
**Functionality:** Politique mots de passe forts (min 12 car.), hachage Argon2id & égalisation temporelle
**Objective:** Prouver la robustesse des mots de passe stockés et la résistance aux attaques temporelles (*timing attacks*).
**Prerequisites:** Page `/register` & `/login`, plus table `users` consultable en lecture seule (préfixe uniquement, jamais de fuite sensible).
**Interface:** Navigateur (`/register`, `/login`) + Terminal SQL lecture seule.
**Step-by-step actions:**
1. **Opération légitime :** Créer un compte avec `LuxuarTestPass!26` ($\ge 12$ car.) et montrer en SQL (`SELECT substring(password_hash, 1, 20) FROM users LIMIT 3;`) le préfixe **`$argon2id$v=19$m=65...`** (jamais de clair, jamais de MD5/SHA1/bcrypt faible).
2. **Opération rejetée :** Tenter sur `/register` un mot de passe de 8 caractères (`Test1234`) : rejet `400 Bad Request`. Tenter sur `/login` un mauvais mot de passe ou un e-mail inconnu : rejet `401 Unauthorized` après égalisation de durée (`~45ms + jitter` dans `AuthService` empêchant de deviner si l'e-mail existe au chrono).
**Expected result:** Rejet immédiat des mots de passe faibles et temps de réponse uniformisé en `401`.
**Professor explanation:** "Passwords must be at least 12 characters long and are hashed using Argon2id. On login failures, our service equalizes execution timing around 45 milliseconds plus jitter so attackers cannot enumerate existing accounts by measuring response time."
**Technical explanation:** `RegisterDto` (`MinLength(12)`), `argon2` (`v0.45.1`), et fonction d'égalisation temporelle dans `backend/src/auth/auth.service.ts`.
**Verification:** Lancer `cd backend; npx vitest run src/auth/auth.service.spec.ts` (`13 tests passed`).
**Alternative scenario:** Tenter d'enregistrer un e-mail déjà existant : réponse indiscernable (`anti-enumeration`) prouvée par le test `should return an indistinguishable registration payload on duplicate email`.
**Estimated duration:** 1 min 30
**Recovery procedure:** Aucune.
**Statut de vérification:** `[TESTÉ — AUTOMATISÉ]` (`auth.service.spec.ts`, `security.e2e-spec.ts`)

---

### DEMO-076
**Scenario ID:** DEMO-076
**Functionality:** Authentification JWT + Cookies HttpOnly BFF + Expiration courte (`15m`)
**Objective:** Prouver que toute route privée exige un JWT valide et que les tokens restent invisibles au JavaScript du navigateur.
**Prerequisites:** Backend et Frontend actifs.
**Interface:** Terminal PowerShell + Chrome DevTools (`Application` -> `Cookies` / `Local Storage`).
**Step-by-step actions:**
1. **Opération légitime :** Connecté côté client, montrer dans DevTools -> `Network` que `/api/reservations` passe par le serveur Next.js qui lit le cookie `HttpOnly` et injecte l'en-tête `Authorization: Bearer ...` vers NestJS `3001` (`200 OK`).
2. **Opération rejetée :** En PowerShell, appeler directement `Invoke-RestMethod http://localhost:3001/reservations/me` **sans** en-tête `Authorization`, ou avec un token forgé (`Bearer fake.jwt.token`) : rejet immédiat HTTP **`401 Unauthorized`** par `JwtAuthGuard`.
**Expected result:** Impossibilité totale d'accéder aux endpoints protégés sans JWT signé valide ET session active en base (`isSessionActive`).
**Professor explanation:** "Every private API endpoint enforces our `JwtAuthGuard`, verifying both cryptographic signature and active database session status, while the Next.js BFF keeps all tokens inside HttpOnly cookies invisible to browser scripts."
**Technical explanation:** `backend/src/auth/guards/jwt-auth.guard.ts` vérifie la signature JWT, rejette les `preAuthToken` sur routes normales et vérifie `isSessionActive`.
**Verification:** Confirmation `401 Unauthorized` en PowerShell.
**Alternative scenario:** Soumettre un `preAuthToken` (obtenu avant validation MFA Admin) à un endpoint protégé normal -> rejet `401`/`403` (prouvé dans `jwt-auth.guard.spec.ts` et `mfa-e2e-readiness.spec.ts`).
**Estimated duration:** 1 min 30
**Recovery procedure:** Aucune.
**Statut de vérification:** `[TESTÉ — AUTOMATISÉ]` (`jwt-auth.guard.spec.ts`, `security.e2e-spec.ts`)

---

### DEMO-077
**Scenario ID:** DEMO-077
**Functionality:** Gestion & Rotation des Refresh Tokens + Détection de réutilisation (Token Reuse Detection)
**Objective:** Démontrer que chaque rafraîchissement invalide le jeton précédent et que le vol/rejeu d'un ancien Refresh Token déclenche la révocation de **toutes** les sessions de l'utilisateur.
**Prerequisites:** Terminal PowerShell (`vitest`).
**Interface:** Terminal (`backend/test/security.e2e-spec.ts` + `auth.service.ts`).
**Step-by-step actions:**
1. Expliquer la mécanique au professeur : Access Token = `15 min`, Refresh Token = `7 jours` (stocké haché en base). À chaque `POST /auth/refresh`, un nouveau couple Access/Refresh est généré et l'ancien hash est invalidé.
2. **Preuve automatisée en direct (Légitime + Rejet + Révocation globale) :** Exécuter :
   `cd backend; npx vitest run --config ./vitest.config.e2e.ts test/security.e2e-spec.ts`
3. Montrer le cas réussi dans la sortie : **`✓ issues short-lived JWTs, rotates refresh tokens, detects token reuse, and revokes on logout`**.
4. Expliquer que si un attaquant rejoue l'ancien Refresh Token déjà tourné, `AuthService` détecte la compromission et révoque **toutes** les sessions actives et élévations MFA de ce compte en base !
**Expected result:** Rotation stricte 1-usage + révocation en cascade lors de toute réutilisation suspecte (`401`).
**Professor explanation:** "Our refresh tokens rotate on every single use. If a previously rotated refresh token is ever replayed—indicating possible token theft—the backend immediately revokes every active session and admin elevation for that user."
**Technical explanation:** `AuthService.refresh()` dans `backend/src/auth/auth.service.ts` + preuve HTTP complète sur PostgreSQL dans `security.e2e-spec.ts`.
**Verification:** Sortie verte des `15 tests` de `security.e2e-spec.ts`.
**Alternative scenario:** `POST /auth/refresh` sur un compte Admin **n'étend pas** sa fenêtre d'élévation MFA de 30 minutes (`Refresh Does Not Extend Elevation` dans `admin-zero-trust-mfa.e2e-spec.ts`).
**Estimated duration:** 2 min
**Recovery procedure:** Aucune (base E2E jetable isolée).
**Statut de vérification:** `[TESTÉ — AUTOMATISÉ]` (`security.e2e-spec.ts`, `admin-zero-trust-mfa.e2e-spec.ts`)

---

### DEMO-078
**Scenario ID:** DEMO-078
**Functionality:** Architecture Zero-Trust Admin MFA — Mode Lecture Seule, Élévation 30 min, Verrouillage & Expiration
**Objective:** Démontrer en direct dans l'interface Admin que mot de passe seul = lecture seule (`403 ADMIN_MFA_STEP_UP_REQUIRED`), puis déverrouillage transparent par `AdminStepUpProvider`.
**Prerequisites:** Compte Admin (`demo.admin@luxuar.local`) avec Passkey ou code de récupération prêt.
**Interface:** Navigateur (`/login` -> `/mfa/verify` -> `/admin` -> `/admin/security`).
**Step-by-step actions:**
1. Se connecter avec e-mail + mot de passe Admin sur `/login` : observer la redirection obligatoire vers **`/mfa/verify`** (`preAuthToken` stocké en `sessionStorage`, aucune écriture possible).
2. **Cas Rejeté (`ADMIN_READ_ONLY`) :** Cliquer sur **`Skip for now — View dashboard only`** (`POST /api/auth/mfa/skip`). Naviguer dans `/admin`, `/admin/vehicles`, `/admin/settings` : **toutes les lectures (`GET`) fonctionnent** (statut `Read-only` orange dans l'en-tête).
3. Tenter maintenant une mutation (ex. modifier un paramètre dans `/admin/settings` -> `Save changes`, ou approuver une réservation) : montrer en réseau que le backend répond **`403 Forbidden (code: ADMIN_MFA_STEP_UP_REQUIRED)`** par `MfaGuard` + `AdminZeroTrustInterceptor` !
4. **Cas Légitime (`ADMIN_VERIFIED`) :** Dans la modale interceptée automatiquement par `AdminStepUpProvider`, valider avec **Passkey (Windows Hello)** ou un **Code de récupération** : la session passe à **`Verified · 30:00`**, et la mutation initialement bloquée est **rejouée automatiquement** et réussit !
5. Montrer dans `/admin/security` le bouton **`Lock`** (`DELETE /api/auth/mfa/step-up`) permettant de verrouiller manuellement avant même l'expiration hard/idle de `1800s` (30 min).
**Expected result:** Séparation stricte entre authentification de consultation et autorisation cryptographique d'écriture, validée côté serveur à chaque requête.
**Professor explanation:** "Admin login follows a Zero-Trust model. Password authentication only issues a pre-auth token; skipping MFA limits the admin to Read-Only mode where any mutation returns 403 `ADMIN_MFA_STEP_UP_REQUIRED`. Verifying via Passkey or recovery code grants a 30-minute idle and hard-capped elevation, and our React interceptor transparently replays the blocked request."
**Technical explanation:** `MfaController`, `MfaGuard`, `AdminZeroTrustInterceptor`, `AdminStepUpService` (`TTL = 1800s`), `AdminStepUpProvider.tsx`. Preuve E2E dans `admin-zero-trust-mfa.e2e-spec.ts`.
**Verification:** Badge vert `Verified · MM:SS` dans la barre latérale admin et logs `ELEVATION_GRANTED` / `ADMIN_MUTATION_DENIED` dans `/admin/security`.
**Alternative scenario:** Tenter de faire une mutation sans vérifier dans la modale (fermer la modale Step-Up) : la requête reste bloquée en `403`.
**Estimated duration:** 3 min 30
**Recovery procedure:** Cliquer sur `Lock` dans `/admin/security` à la fin si vous voulez montrer la redescende en lecture seule.
**Statut de vérification:** `[TESTÉ — AUTOMATISÉ]` (`admin-zero-trust-mfa.e2e-spec.ts`, `admin-step-up.service.spec.ts`)

---

### DEMO-079
**Scenario ID:** DEMO-079
**Functionality:** Passkey FIDO2 Admin & Seuil d'action critique à `120 secondes` (`FRESH_PASSKEY_REQUIRED`)
**Objective:** Prouver que même un Admin déjà élevé par code de récupération ou depuis plus de 2 minutes ne peut pas supprimer de Passkey ni régénérer les codes d'urgence sans Passkey fraîche (`<= 120s`).
**Prerequisites:** Admin connecté sur `/admin/security` (idéalement élevé via code de récupération ou depuis > 2 min).
**Interface:** Navigateur (`/admin/security`) + E2E `admin-zero-trust-mfa.e2e-spec.ts`.
**Step-by-step actions:**
1. Dans `/admin/security`, montrer que la gestion critique (suppression d'une Passkey `DELETE /api/auth/passkeys?id=...`, régénération des 10 codes `POST /api/auth/mfa/recovery-codes`) porte le décorateur `@RequireFreshStepUp({ maxAgeSeconds: 120 })` côté NestJS.
2. **Opération rejetée :** Si la session n'a pas eu de Passkey dans les dernières 120 secondes (ou utilise un code de secours), cliquer sur `Regenerate` -> le backend renvoie `403 FRESH_PASSKEY_REQUIRED` et `AdminStepUpProvider` affiche une modale **`passkeyOnly: true`** (bouton code d'urgence désactivé !).
3. **Opération légitime :** Valider la fenêtre biométrique Windows Hello -> l'action s'exécute et affiche une seule fois les 10 codes `XXXX-XXXX-XXXX-XXXX` (ou en mode démo sans écraser vos codes : annuler juste avant ou copier les nouveaux).
**Expected result:** Impossible pour quelqu'un ayant trouvé un code de récupération papier de verrouiller l'admin hors de son propre compte en supprimant sa Passkey.
**Professor explanation:** "High-impact security actions—deleting a Passkey or regenerating emergency recovery codes—require a fresh biometric Passkey verification within the last 120 seconds (`FRESH_PASSKEY_REQUIRED`), preventing someone with a single stolen recovery code from locking out the true owner."
**Technical explanation:** `PasskeysController.removePasskey` et `MfaController.regenerateRecoveryCodes` utilisent `@RequireFreshStepUp({ maxAgeSeconds: 120 })` (`FRESH_PASSKEY_MAX_AGE_SECONDS = 120`).
**Verification:** Résultat E2E `Fresh Passkey Required for Code Regeneration` dans `admin-zero-trust-mfa.e2e-spec.ts`.
**Alternative scenario:** Un code de récupération ne satisfait jamais `passkeyOnly: true`.
**Estimated duration:** 2 min
**Recovery procedure:** Annuler le prompt Windows Hello si vous ne souhaitez pas remplacer vos codes actuels pendant la démonstration.
**Statut de vérification:** `[TESTÉ — AUTOMATISÉ]` (`admin-zero-trust-mfa.e2e-spec.ts`)

---

### DEMO-080
**Scenario ID:** DEMO-080
**Functionality:** Codes de récupération d'urgence (`10` codes usage unique, verrouillage 3/5m & 15/15m, anti-rejeu atomique)
**Objective:** Montrer la vérification break-glass, l'usage unique atomique et la protection anti-brute-force sur les codes.
**Prerequisites:** Écran `/mfa/verify` ou modale Step-Up Admin, plus test automatisé `mfa-e2e-readiness.spec.ts`.
**Interface:** Navigateur (`/mfa/verify` ou modale Step-Up) + Terminal Vitest.
**Step-by-step actions:**
1. **Opération légitime :** Montrer la saisie d'un code fictif `XXXX-XXXX-XXXX-XXXX` (si vous en utilisez un réel sur poste local, le compteur `unusedRecoveryCodesCount` baisse de `10` à `9` et ce même code est brûlé pour toujours).
2. **Opération rejetée (Brute-force / Rejeu) :** Exécuter en terminal `cd backend; npx vitest run src/auth/mfa/mfa-e2e-readiness.spec.ts` (`7 tests passed`) ou saisir 3 faux codes `AAAA-BBBB-CCCC-DDDD` : après **3 échecs** en 5 minutes (ou **15 en 15 min**), le backend verrouille les tentatives MFA et journalise `RECOVERY_CODE_FAILED`.
**Expected result:** Usage strictement unique (même lors d'appels concurrents simultanés) et verrouillage progressif contre le devinage.
**Professor explanation:** "Emergency recovery codes are formatted in 16-character groups, stored hashed, consumed atomically in PostgreSQL so even parallel replay attacks fail, and locked out after three invalid attempts within five minutes."
**Technical explanation:** `MfaService` (`XXXX-XXXX-XXXX-XXXX`, rate limit `3/5m` & `15/15m`, `UPDATE ... WHERE used_at IS NULL RETURNING`) testé dans `mfa.service.spec.ts`, `mfa-e2e-readiness.spec.ts` et `admin-zero-trust-mfa.e2e-spec.ts`.
**Verification:** Compteur d'essais restants décrémenté de 1 en 1 et rejet du même code s'il est rejoué.
**Alternative scenario:** Essayer un code appartenant à un autre admin : refusé et incrémente le compteur d'alerte sécurité.
**Estimated duration:** 2 min
**Recovery procedure:** Si un test manuel grille le dernier code local avant la fin de l'exposé, générer un nouveau jeu via `node scripts/recover-admin-mfa.mjs` ou `PasskeyManager`.
**Statut de vérification:** `[TESTÉ — AUTOMATISÉ]` (`mfa.service.spec.ts`, `mfa-e2e-readiness.spec.ts`, `admin-zero-trust-mfa.e2e-spec.ts`)

---

### DEMO-081
**Scenario ID:** DEMO-081
**Functionality:** RBAC strict (`Admin` vs `Staff` vs `Customer`) & Cloisonnement d'agence (`Staff Agency Isolation`)
**Objective:** Prouver que les rôles sont appliqués à chaque route (et pas seulement cachés dans l'interface) et qu'un agent `staff` est limité à son agence.
**Prerequisites:** Terminal PowerShell + cookies/token d'un compte client (`demo.alice@luxuar.local`), ou suite E2E `security.e2e-spec.ts` & `audit-security.e2e-spec.ts`.
**Interface:** Navigateur / PowerShell + Vitest E2E.
**Step-by-step actions:**
1. **Opération légitime :** L'admin (`role='admin'`) accède à `/admin/settings` et `/admin/pricing/status` (`200 OK`).
2. **Opération rejetée (Client -> Admin) :** Un client connecté tente d'appeler `/api/admin/customers` ou `/api/admin/pricing/toggle` : rejet HTTP **`403 Forbidden`** par `RolesGuard` (et redirection `/account` dans `frontend/src/proxy.ts`).
3. **Preuve Staff vs Admin & Agence :** Expliquer et prouver par `npx vitest run src/pricing/pricing-access-security.spec.ts` (`27 tests passed`) et `npx vitest run --config ./vitest.config.e2e.ts test/audit-security.e2e-spec.ts` (`7 tests passed`) qu'un `staff` n'a pas accès à la gouvernance tarification ni aux locations d'une autre agence (`RentalsService`).
**Expected result:** Zéro escalade horizontale (agence A vs agence B) ni verticale (customer -> staff -> admin).
**Professor explanation:** "Authorization relies on backend `RolesGuard` checks plus agency isolation: customers receive 403 on administrative APIs, staff members are scoped strictly to their assigned showroom, and sensitive pricing governance is restricted to admins."
**Technical explanation:** `RolesGuard`, `@Roles(Role.ADMIN)` (`admin-pricing.controller.ts`, `settings.controller.ts`), contrôle `assignedAgencyId` dans `rentals.service.ts` et `returns.service.ts`.
**Verification:** Résultats verts `pricing-access-security.spec.ts` (27 tests) et `audit-security.e2e-spec.ts` (7 tests).
**Alternative scenario:** N/A.
**Estimated duration:** 2 min
**Recovery procedure:** Aucune.
**Statut de vérification:** `[TESTÉ — AUTOMATISÉ]` (`roles.guard.spec.ts`, `pricing-access-security.spec.ts`, `audit-security.e2e-spec.ts`)

---

### DEMO-082
**Scenario ID:** DEMO-082
**Functionality:** Limitation de débit authentification (`Rate Limiting` IP + Compte + Anti-spoofing XFF)
**Objective:** Montrer la protection HTTP `429 Too Many Requests` avec en-tête `Retry-After` résistant à la falsification d'adresse IP (`X-Forwarded-For`) et de casse d'e-mail.
**Prerequisites:** Page `/login` ou `/verify-email`, + test E2E dédié `rate-limit.e2e-spec.ts`.
**Interface:** Navigateur (`/verify-email`) + Terminal (`vitest`).
**Step-by-step actions:**
1. **Opération légitime :** Envoyer une demande normale de renvoi d'e-mail de vérification (`200 OK`).
2. **Opération rejetée :** Envoyer rapidement plusieurs demandes consécutives sur `/verify-email` (`Resend`) ou lancer le test E2E HTTP réel :
   `cd backend; npx vitest run --config ./vitest.config.e2e.ts test/rate-limit.e2e-spec.ts` (`5 tests passed`).
3. Montrer sur l'UI l'alerte de cooldown automatique lue depuis `Retry-After`, et montrer dans le test E2E que varier la casse (`Admin@` vs `admin@`) ou falsifier `X-Forwarded-For` ne permet **pas** de contourner le rate limiter.
**Expected result:** Blocage `429` avec `Retry-After`, sans jamais verrouiller les comptes tiers ni révéler l'existence des comptes.
**Professor explanation:** "Authentication endpoints are protected by multi-axis rate limiting across IP and normalized email keys. Spoofing `X-Forwarded-For` headers or varying email capitalization cannot bypass the 429 block and `Retry-After` cooldown."
**Technical explanation:** `AuthRateLimitGuard`, `auth-rate-limit.options.ts`, `AuthRateLimiter`. Testé sur vrai serveur NestJS dans `rate-limit.e2e-spec.ts`.
**Verification:** En-tête HTTP `Retry-After` présent sur la réponse `429`.
**Alternative scenario:** Un utilisateur légitime bloqué par erreur retrouve l'accès dès l'écoulement du délai `Retry-After`.
**Estimated duration:** 2 min
**Recovery procedure:** Attendre quelques secondes après le test sur `/verify-email`.
**Statut de vérification:** `[TESTÉ — AUTOMATISÉ]` (`rate-limit.e2e-spec.ts`, `auth-rate-limit.guard.spec.ts`)

---

### DEMO-083
**Scenario ID:** DEMO-083
**Functionality:** Validation stricte des entrées DTO (`ValidationPipe`) & Rejet des propriétés non autorisées
**Objective:** Prouver que le serveur rejette toute donnée mal typée ou injection de champ caché (`mass assignment`).
**Prerequisites:** Backend démarré ou console DevTools/PowerShell.
**Interface:** Terminal PowerShell.
**Step-by-step actions:**
1. **Opération légitime :** Envoyer un DTO conforme sur `POST /auth/login` ou `/availability/check`.
2. **Opération rejetée (Mass Assignment / Champ interdit) :** En PowerShell, tenter de s'inscrire en injectant `"role": "admin"` ou `"status": "active"` dans le JSON envoyé à `POST /api/auth/register` :
   ```powershell
   Invoke-WebRequest -Uri "http://localhost:3001/auth/register" -Method POST -ContentType "application/json" -Body '{"email":"hacker@test.local","password":"ValidPassword123!","firstName":"H","lastName":"T","role":"admin"}'
   ```
3. Observer le rejet immédiat **`400 Bad Request`** : `property role should not exist` !
**Expected result:** Impossible d'élever ses privilèges ou forger des montants via champs JSON supplémentaires grâce à `forbidNonWhitelisted: true`.
**Professor explanation:** "Global `ValidationPipe` runs with both `whitelist` and `forbidNonWhitelisted` enabled. Attempting mass-assignment like injecting `"role": "admin"` into registration fails immediately with 400 Bad Request."
**Technical explanation:** Configuré globalement dans `backend/src/main.ts` (`new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true })`).
**Verification:** Lecture exacte du message `property role should not exist`.
**Alternative scenario:** Envoyer un UUID mal formé sur `/vehicles/not-a-uuid/agency` -> rejet `400 Validation failed (uuid is expected)`.
**Estimated duration:** 1 min 30
**Recovery procedure:** Aucune.
**Statut de vérification:** `[VÉRIFIÉ — CODE & BASE LIVE]`

---

### DEMO-084
**Scenario ID:** DEMO-084
**Functionality:** Chiffrement AES-256-GCM des e-mails en attente & rédaction post-livraison
**Objective:** Prouver qu'aucun jeton sensible d'e-mail (vérification / reset) n'est lisible en clair dans la table `customer_email_outbox`, même en cas de dump SQL.
**Prerequisites:** Mailpit actif + test `email-outbox.service.spec.ts` / `security.e2e-spec.ts` + requête SQL lecture seule.
**Interface:** Terminal (SQL lecture seule + Vitest).
**Step-by-step actions:**
1. Expliquer le cycle de protection des secrets e-mail : avant mise en file dans `customer_email_outbox`, les champs `message` et `html_message` contenant des jetons sont **chiffrés en AES-256-GCM** (`enc:v1:...`), et dès que l'envoi SMTP réussit, le contenu sensible en base est **effacé / remplacé par `[REDACTED AFTER DELIVERY]`**. De même, les logs d'erreur SMTP masquent `token=[REDACTED] key=[REDACTED]`.
2. **Preuve SQL lecture seule :** Exécuter `SELECT template_type, status, left(message, 45) AS message_preview, sent_at FROM customer_email_outbox ORDER BY created_at DESC LIMIT 5;` pour montrer qu'aucun token clair n'existe en base !
3. **Preuve automatisée :** Lancer `cd backend; npx vitest run src/notifications/email-outbox.service.spec.ts` (`11 tests passed`) montrant le masquage même en cas de panne SMTP (`421 SMTP down while sending token=[REDACTED] key=[REDACTED]`).
**Expected result:** Zero token en clair au repos dans PostgreSQL ni dans les journaux console NestJS.
**Professor explanation:** "To ensure sensitive verification and password-reset tokens can never leak from database backups or logs, our email outbox encrypts payloads with AES-256-GCM while queued and permanently overwrites them with a redacted marker immediately after SMTP delivery."
**Technical explanation:** `backend/src/notifications/email-outbox.security.ts` & `email-outbox.service.ts` + tests dans `email-outbox.service.spec.ts` et `security.e2e-spec.ts`.
**Verification:** Aucun jeton `token=` en clair dans `customer_email_outbox` ni dans les logs terminal.
**Alternative scenario:** Si SMTP est down (`421`), la ligne reste chiffrée `enc:v1:...` pendant les 3 tentatives, jamais déchiffrée en log.
**Estimated duration:** 2 min
**Recovery procedure:** Aucune.
**Statut de vérification:** `[TESTÉ — AUTOMATISÉ]` (`email-outbox.service.spec.ts`, `security.e2e-spec.ts`)

---

### DEMO-085
**Scenario ID:** DEMO-085
**Functionality:** Immuabilité & Rédaction des Journaux d'Audit + Protection CSRF / En-têtes HTTP + Statut TLS DB
**Objective:** Regrouper la démonstration des dernières défenses périmétriques : headers HTTP sécurisés, origine CSRF, déclencheurs PostgreSQL anti-effacement et redaction audit.
**Prerequisites:** Backend démarré + `/admin/history` ou `/admin/security` + Terminal.
**Interface:** Navigateur (`/admin/history`, DevTools Network Headers) + Terminal SQL / Vitest.
**Step-by-step actions:**
1. **En-têtes de sécurité HTTP (`useSecurityHeaders`) :** Dans DevTools -> `Network`, cliquer sur une requête vers `3001` ou `3000` et montrer les en-têtes de sécurité (`X-Content-Type-Options: nosniff`, `X-Frame-Options`, etc.).
2. **Protection CSRF / Origin BFF :** Expliquer que `main.ts` active `enableCsrfProtection()` et que chaque route `/api/*` Next.js vérifie `sec-fetch-site !== 'cross-site'` et `Origin`. Montrer en PowerShell qu'une requête forgée avec `-Headers @{"sec-fetch-site"="cross-site"}` sur `/api/admin/rentals` est bloquée en **`403 Invalid request origin`**.
3. **Immuabilité PostgreSQL & Rédaction Audit (`AdminSecurityService`) :** Montrer dans `/admin/history` -> `System Audit Logs` qu'aucun bouton de suppression n'existe, que `AdminSecurityService` expurge automatiquement tout secret (`[REDACTED_CONFIDENTIAL]`), et que PostgreSQL possède le trigger `trg_financial_audit_immutable` (tout `UPDATE`/`DELETE` SQL échoue !). Mentionner enfin le suivi `pg_stat_ssl` dans `GET /admin/security/overview`.
**Expected result:** Rejet `403` sur origine cross-site, blocage PostgreSQL contre l'altération d'audit, masquage systématique des champs confidentiels.
**Professor explanation:** "Our defense-in-depth ends at the database and HTTP perimeter: security headers and strict Origin/Sec-Fetch-Site checks block cross-site requests, confidential fields are scrubbed with `[REDACTED_CONFIDENTIAL]` before serving audit logs, and PostgreSQL triggers prevent even database admins from deleting or altering financial ledger and audit history."
**Technical explanation:** `backend/src/main.ts` (`useSecurityHeaders`, `enableCsrfProtection`), `backend/src/admin-security/admin-security.service.ts`, `audit-security.e2e-spec.ts` (`7 tests passed`) et `admin-security.service.spec.ts` (`5 tests passed`).
**Verification:** Exécuter `cd backend; npx vitest run src/admin-security/admin-security.service.spec.ts`.
**Alternative scenario:** Tenter en SQL (lecture/démo théorique — NE PAS modifier les triggers en prod !) d'expliquer pourquoi le script de seed officiel doit explicitement faire `DISABLE TRIGGER` en maintenance contrôlée et pourquoi un attaquant applicatif ne le peut pas.
**Estimated duration:** 2 min 30
**Recovery procedure:** Aucune.
**Statut de vérification:** `[TESTÉ — AUTOMATISÉ]` (`audit-security.e2e-spec.ts`, `admin-security.service.spec.ts`)
