# 00 — Index Maître de la Démonstration LUXUAR (Master Index)

Ce dossier (`docs/DEMONSTRATION/`) contient le guide complet, exhaustif et vérifié directement dans le code source pour présenter la plateforme **LUXUAR** (location automobile de luxe) devant un professeur ou un jury universitaire.

> [!IMPORTANT]
> **Règle d'intégrité appliquée :** Aucun fichier applicatif, schéma PostgreSQL ou donnée en base n'a été modifié durant cette analyse. Toutes les instructions ci-dessous correspondent exactement aux routes, libellés de boutons, contrôleurs NestJS, services, algorithmes, tables PostgreSQL et suites de tests réellement présents dans le dépôt.

---

## 1. Convention bilingue & Structure des scénarios

- **Instructions techniques, parcours UI/API/SQL et vérifications :** rédigés en **français** pour votre préparation et votre lecture rapide pendant la présentation.
- **Explications orales pour le professeur (`**Professor explanation:**` et fichier `12_PROFESSOR_ENGLISH_SCRIPT.md`) :** rédigées en **anglais simple, fluide et naturel** (2 à 3 phrases courtes par fonctionnalité, faciles à mémoriser).
- **Format standardisé à 13 rubriques obligatoires + statut de vérification :** chaque scénario (`DEMO-001` à `DEMO-102`) suit exactement la structure :
  - `Scenario ID` / `Functionality` / `Objective` / `Prerequisites` / `Interface`
  - `Step-by-step actions` / `Expected result` / `Professor explanation` (en anglais)
  - `Technical explanation` / `Verification` / `Alternative scenario` / `Estimated duration` / `Recovery procedure`
  - `Statut de vérification` :
    - **[TESTÉ — AUTOMATISÉ]** : comportement directement prouvé lors de notre exécution des tests unitaires Vitest (`45` fichiers / `469` tests), E2E Vitest/Supertest sur PostgreSQL jetable (`11` suites / `106` tests), linters (`oxlint`, `eslint`) et builds de production (`nest build`, `next build`).
    - **[VÉRIFIÉ — CODE & BASE LIVE]** : flux UI/API vérifié dans les fichiers `.tsx`/`.ts` et corroboré par inspection SQL en lecture seule de la base `luxury_car_rental` (`92` tables, `59` véhicules, `10` agences, `4` options, `2` promotions, `25` migrations).
    - **[ANALYSÉ — MANUEL / UI NAVIGATEUR]** : scénario navigateur interactif prêt à exécuter en direct une fois `frontend` (`:3000`), `backend` (`:3001`) et `Mailpit` (`:1025` / `:8025`) démarrés (aucune session navigateur interactive live n'a été lancée pendant la phase purement documentaire).

---

## 2. Sommaire des 16 livrables

| N° | Fichier | Contenu principal | Scénarios couverts |
| :---: | :--- | :--- | :--- |
| **00** | [00_DEMONSTRATION_INDEX.md](00_DEMONSTRATION_INDEX.md) | Index maître, carte d'architecture, légende et parcours recommandés | Vue globale |
| **01** | [01_ENVIRONMENT_PREPARATION.md](01_ENVIRONMENT_PREPARATION.md) | Prérequis, services (PostgreSQL, Mailpit, Stripe Test), commandes de démarrage, comptes fictifs & état DB | Setup |
| **02** | [02_COMPLETE_FUNCTIONALITY_INVENTORY.md](02_COMPLETE_FUNCTIONALITY_INVENTORY.md) | Inventaire exhaustif Frontend (`36` pages, `94` routes BFF) & Backend (`17` modules domaine, endpoints, tâches CRON) | Cartographie complète |
| **03** | [03_CUSTOMER_DEMONSTRATION.md](03_CUSTOMER_DEMONSTRATION.md) | Site public, mode sombre/clair, multi-devises, inscription/login/email/reset/Passkeys, profil, fidélité & avis | `DEMO-001` → `DEMO-021` |
| **04** | [04_ADMIN_DEMONSTRATION.md](04_ADMIN_DEMONSTRATION.md) | Tour exhaustif des **14 modules** de la console `/admin/*` (Dashboard, Flotte 4 onglets, Dispo, Maintenance, Clients, Réservations, Finance, Locations, Retours, Historique/Audit, Pricing/IA, Notifications, Sécurité/MFA, Paramètres) | `DEMO-022` → `DEMO-046` |
| **05** | [05_RESERVATION_LIFECYCLE.md](05_RESERVATION_LIFECYCLE.md) | Cycle complet des `11` statuts, double circuit de remise (`Path A` Agence PIN vs `Path B` Express Stripe), disponibilité temps réel 2 onglets & tous les cas d'erreur/échec | `DEMO-047` → `DEMO-062` |
| **06** | [06_PRICING_AND_ALGORITHMS.md](06_PRICING_AND_ALGORITHMS.md) | Formules mathématiques exactes du moteur dynamique, prévision EWMA/OLS, maintenance prédictive par seuils, score bayésien à 6 signaux, élasticité, géolocalisation/zones & moniteur de risque | `DEMO-063` → `DEMO-073` |
| **07** | [07_SECURITY_DEMONSTRATION.md](07_SECURITY_DEMONSTRATION.md) | Zero-Trust MFA 3 états, Passkeys FIDO2 + seuil 120s, codes d'urgence, rotation Refresh + détection réutilisation, Argon2id, Rate Limiting, AES-256-GCM outbox, audit immuable | `DEMO-074` → `DEMO-085` |
| **08** | [08_PAYMENTS_AND_FINANCE.md](08_PAYMENTS_AND_FINANCE.md) | Paiement carte intégré, Stripe Checkout, webhook idempotent (`stripe_processed_events`), paiement en agence, caution & rétention/remboursement, factures & contrats PDFKit | `DEMO-086` → `DEMO-092` |
| **09** | [09_AUTOMATION_AND_NOTIFICATIONS.md](09_AUTOMATION_AND_NOTIFICATIONS.md) | 5 planificateurs automatiques (`30s` / `60s` / `15m`), Outbox SMTP chiffré avec rédaction post-envoi, Mailpit en direct, notifications temps réel SSE (`/notifications/inbox/stream`) | `DEMO-093` → `DEMO-098` |
| **10** | [10_DATABASE_DEMONSTRATION.md](10_DATABASE_DEMONSTRATION.md) | Architecture des `92` tables, contrainte GiST `EXCLUDE` anti-chevauchement, triggers d'immuabilité & script SQL lecture seule synchronisé avec la démo | `DEMO-099` → `DEMO-102` + SQL Live |
| **11** | [11_TESTING_DEMONSTRATION.md](11_TESTING_DEMONSTRATION.md) | Commandes et résultats vérifiés (469 tests unitaires, 65.84% Stmts coverage, 106 E2E PostgreSQL, ESLint/Oxlint, Builds), scripts Playwright et lacunes de couverture honnêtes | QA & Tests |
| **12** | [12_PROFESSOR_ENGLISH_SCRIPT.md](12_PROFESSOR_ENGLISH_SCRIPT.md) | Discours oral complet en anglais simple structuré étape par étape + réponses aux questions difficiles du jury | Discours Oral |
| **13** | [13_DEMONSTRATION_TIMELINE.md](13_DEMONSTRATION_TIMELINE.md) | 3 conducteurs minutés : **Express (20 min)**, **Standard (45 min)** et **Exhaustif (sans limite)** avec points de bascule | Minutage |
| **14** | [14_FUNCTIONALITY_COVERAGE_MATRIX.md](14_FUNCTIONALITY_COVERAGE_MATRIX.md) | Matrice de traçabilité complète : module/endpoint/page ↔ `DEMO-XXX` ↔ statut de test ↔ écarts ou limites connus | Couverture |
| **15** | [15_FINAL_CHECKLIST.md](15_FINAL_CHECKLIST.md) | Checklist T-30min / T-5min / T-0, onglets à ouvrir, plan B si réseau/Mailpit/MFA bloqué et remise à zéro après démo | Jour J |

---

## 3. Architecture technique en un coup d'œil

```
┌──────────────────────────────────────────────────────────────────────────┐
│  NAVIGATEUR CLIENT / ADMIN (Next.js 16.3.8 App Router + React 19.2.8)    │
│  • 36 pages (Public, /vehicles/[id]/reserve, /account/*, /admin/*)       │
│  • Middleware / Edge Proxy (frontend/src/proxy.ts) : protection routes   │
│  • Thème Clair/Sombre, Devises (EUR/USD/GBP/CHF), SSE NotificationBell   │
│  • AdminStepUpProvider : interception globale HTTP 403 MFA + rejeu       │
└───────────────────────────────┬──────────────────────────────────────────┘
                                │ Cookies HttpOnly (BFF Same-Origin)
┌───────────────────────────────▼──────────────────────────────────────────┐
│  BFF NEXT.JS SERVER ROUTES (/api/** — 94 route handlers)                 │
│  • Dépose / lit luxuar_access_token & luxuar_refresh_token en HttpOnly   │
│  • Injecte Bearer JWT & valide Origine / Sec-Fetch-Site sur mutations    │
└───────────────────────────────┬──────────────────────────────────────────┘
                                │ HTTP JSON + SSE + PDF + Stripe Webhook
┌───────────────────────────────▼──────────────────────────────────────────┐
│  BACKEND NESTJS 12 (http://localhost:3001 — 17 modules domaine)          │
│  • ValidationPipe strict (whitelist + forbidNonWhitelisted)              │
│  • Guards : JwtAuthGuard, RolesGuard, MfaGuard, AuthRateLimitGuard       │
│  • Schedulers : NoShow(60s), AutoArchive(30s), Outbox(30s),              │
│                 StripeAutoActivate/Expire(30s), Reminders(15m)           │
│  • Stripe Test SDK (v23) · SimpleWebAuthn (v13) · Argon2id · Mailpit SMTP│
└───────────────────────────────┬──────────────────────────────────────────┘
                                │ TypeORM + pg Pool
┌───────────────────────────────▼──────────────────────────────────────────┐
│  POSTGRESQL 15+ (luxury_car_rental — 92 tables, 21 enums)                │
│  • Contrainte GiST EXCLUDE (no_overlapping_active_reservations)          │
│  • Triggers immuabilité : trg_payments_append_only, audit log immuable   │
└──────────────────────────────────────────────────────────────────────────┘
```

---

## 4. Points d'attention architecturaux importants à connaître avant le jury

Avant de lancer la présentation, gardez à l'esprit ces **5 nuances vérifiées dans le code** afin de ne jamais être pris au dépourvu :

1. **Aucune IA / Machine Learning entraînée :** Les modules nommés « Predictive Analytics » ou « Smart Pricing » reposent exclusivement sur des **règles déterministes à seuils** (maintenance `10 000 km`, `1 500 km`, `14 jours`) et des **statistiques classiques** (lissage exponentiel EWMA $\alpha=0{,}22$, régression linéaire OLS, rétrécissement bayésien empirique $k=3$, Z-score pair et élasticité-prix constante).
2. **Double workflow de remise et retour (`Path A` vs `Path B`) :** Le backend implémente un parcours complet d'agence avec code PIN 8 chiffres à usage unique (`POST /rentals/admin/start` → `converted`) et inspection de retour (`POST /returns/admin/:rentalId/return` → `returned` + mise en maintenance automatique + `close`). L'interface `/admin/returns` et l'auto-activation utilisent principalement le parcours **Path B Express Stripe/Comptoir** (`active_rental` → `PATCH /api/admin/reservations` `action: 'return_refund'` → `completed`). Les deux mécanismes sont documentés dans [05_RESERVATION_LIFECYCLE.md](05_RESERVATION_LIFECYCLE.md).
3. **Livraison « Door-to-Door » désactivée volontairement à la réservation :** Le module `zones` / `delivery` (`service_zones`, `delivery_pricing_rules`, `POST /booking/quotes`) calcule et persiste des devis, mais la vérification finale (`AvailabilityService.check`, `PremiumService.quote`, `ReservationsService.createReservation`) impose actuellement la **prise en charge et la restitution exclusivement en agence unique attribuée au véhicule**.
4. **Disponibilité « temps réel » sans WebSocket :** Les notifications utilisent un flux **Server-Sent Events (`EventSource` sur `/notifications/inbox/stream`)**, tandis que la disponibilité véhicule utilise des requêtes API directes non mises en cache (`cache: 'no-store'`) couplées au verrouillage atomique PostgreSQL (`FOR UPDATE OF v SKIP LOCKED` + contrainte GiST `EXCLUDE` erreur `23P01`). En démonstration à 2 onglets, un rechargement ou resélection de créneau / clic de confirmation révèle immédiatement le conflit.
5. **Quirk sur la préférence e-mail dans la boîte de réception :** L'envoi d'e-mails transactionnels via `EmailOutboxService` + Mailpit fonctionne intégralement, mais l'endpoint utilisateur `PATCH /notifications/inbox/preferences` rejette explicitement `emailEnabled: true` par conception (`Email delivery is not configured` — les alertes critiques restent toujours obligatoires par e-mail indépendamment du toggle).
