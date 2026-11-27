# 13 — Conducteurs & Minutages de Démonstration (20 min / 45 min / Exhaustif)

Choisissez votre format selon le temps accordé par votre professeur le jour de l'examen. Chaque jalon renvoie aux identifiants exacts `DEMO-XXX` documentés dans les fichiers précédents.

---

## Format 1 — Démonstration Express (20 minutes chrono)

*Objectif : prouver en 20 minutes que l'ensemble du système (Frontend, Backend, Concurrence PostgreSQL, Zero-Trust MFA, Paiements/PDF, Algorithmes & Tests) fonctionne réellement de bout en bout.*

| Temps | Phase | Scénarios clés (`DEMO-XXX`) | Actions rapides & Preuves incontournables |
| :---: | :--- | :--- | :--- |
| `00:00 – 01:00` | Intro & Architecture | `00_DEMONSTRATION_INDEX` | Présenter la stack (Next.js 16 + NestJS 12 + PostgreSQL 92 tables) et les 4 fenêtres ouvertes |
| `01:00 – 03:30` | Site Public & Catalogue | `DEMO-001`, `003`, `005`, `007`, `008` | Accueil -> `/vehicles` (filtres + multi-devise + dark mode) -> fiche véhicule (agence + avis) |
| `03:30 – 05:30` | Auth Client & Profil | `DEMO-009`..`011`, `015` | Connexion rapide client vérifié (`demo.alice@luxuar.local`) -> montrer cookies `HttpOnly` DevTools -> montrer Mailpit (`:8025`) & `/account/profile` (permis) |
| `05:30 – 09:00` | Réservation + Dynamic Pricing + Temps Réel | `DEMO-047`, `054`, `064` | `/vehicles/[id]/reserve` (montrer calcul dynamique `+15%` été / `-5%` durée 3j + promo `WELCOME10`) -> **test 2 onglets côte à côte** : Session A confirme, Session B prend `409 Conflict` + `UnavailableAlternatives` |
| `09:00 – 12:30` | Sécurité Zero-Trust MFA & Approbation | `DEMO-078`, `048` | Login Admin -> `Skip` vers mode **Read-Only** -> tentative Approbation bloquée `403 ADMIN_MFA_STEP_UP_REQUIRED` -> déblocage modale Passkey/Code -> rejeu automatique -> Réservation passe `awaiting_payment` + cloche SSE client clignote |
| `12:30 – 15:00` | Paiement Stripe Test, PDF & Retour Caution | `DEMO-049`, `052`, `090`, `092` | Client paie carte test (`Quick Fill 4242...`) -> `confirmed` + PIN 8 chiffres -> Admin `/admin/returns` rembourse caution (Partiel/Complet) -> télécharger **Facture/Contrat PDFKit** |
| `15:00 – 17:30` | Algorithmes & Honnêteté scientifique | `DEMO-067`..`070` | `/admin/pricing` (Forecast EWMA/OLS + Simulateur élasticité + garde-fou 50%) + `/admin/maintenance` (`10 000 km` seuils) — rappeler : stats/règles, pas de ML boîte noire |
| `17:30 – 20:00` | Base de Données & Suite de Tests | `DEMO-099`, `101`, `11_TESTING` | Lancer 2 requêtes `psql` (`reservations` + `pg_constraint` GiST `EXCLUDE`) + `npm run test` (`469/469`) ou `npm run db:audit` (`unindexed_fks: 0`) |

---

## Format 2 — Démonstration Standard Détaillée (45 minutes — Recommandé pour Soutenance)

*Objectif : couvrir toutes les exigences principales du sujet avec démonstration approfondie des cas d'erreur, de la sécurité, de la comptabilité et des 14 modules Admin.*

| Créneau | Thème | Scénarios inclus | Points forts à insister |
| :---: | :--- | :--- | :--- |
| `00:00 – 05:00` | **1. Vitrine publique complète** | `DEMO-001` → `DEMO-008` | Recherche accueil, `/vehicles` filtres+tri+QuickView, fiche `/vehicles/[id]` galerie+agence+avis, `/contact` settings-driven, ThemeToggle, Devises, Mobile `390px` |
| `05:00 – 11:00` | **2. Auth, Vérif E-mail, Passkey & Sécurité Client** | `DEMO-009` → `DEMO-016`, `020` | Inscription en direct + validation <12 car., Mailpit lien `POST /verify-email`, Login Passkey Windows Hello, Profil permis, Préférences & Cloche SSE live, protection IDOR |
| `11:00 – 19:00` | **3. Cycle Réservation + Cas d'échecs + Concurrence 2 onglets** | `DEMO-047` → `DEMO-062` | Parcours nominal complet 8 étapes -> Approve -> Paiement Stripe -> PIN Check-In -> Auto-Activate -> Retour & Caution -> **PLUS** Compte non vérifié (`DEMO-055`), Rejet motivé (`DEMO-058`), Carte refusée (`DEMO-060`), Double session `409 Conflict` (`DEMO-054`) |
| `19:00 – 27:00` | **4. Tour des 14 Modules Admin** | `DEMO-022` → `DEMO-046` | Dashboard `7D/30D/90D`, Fleet 4 onglets (Media Studio, Atelier Forms, Catalogue drawer), Availability Block+Release audit, Maintenance double confirmation, CRM Clients, Réservations Edit Preview+Apply, Finance Agence+Ledger, Rentals, Returns, History & AuditLogs, Settings 13 paramètres |
| `27:00 – 33:00` | **5. Tarification Dynamique & Algorithmes** | `DEMO-063` → `DEMO-073` | Toggle ON/OFF, calcul semaine basse saison vs week-end été + clamping `[0.75, 1.45]`, remise durée + promo, EWMA `α=0.22`/OLS, Bayésien `k=3`, Simulateur élasticité +50% blocage + Rollback, Maintenance `10 000 km`, Zones (`HU-ALL` vs rejet `DOOR_TO_DOOR`) |
| `33:00 – 38:00` | **6. Sécurité Zero-Trust & Automatisation** | `DEMO-074` → `DEMO-085`, `093` → `098` | Pre-auth, Read-only `403` + replay auto, seuil 120s Passkey, codes urgence 3/5m lockout, `rate-limit.e2e-spec.ts` / `security.e2e-spec.ts` (Rotation + Reuse Detection), `customer_email_outbox` `[REDACTED AFTER DELIVERY]` dans Mailpit & SQL |
| `38:00 – 45:00` | **7. PostgreSQL & Tests + Questions Jury** | `DEMO-099` → `DEMO-102` + Tests | `psql` live (`reservations`, `payments`, `security_deposits`, `pg_constraint` GiST, `pg_trigger`), `npm run db:audit`, `npm run test` (`469` tests) + `test:cov` (`65.84%`) + `test:e2e` (`106` tests) + bilan honnête des manques |

---

## Format 3 — Démonstration Exhaustive (Sans limite de temps — Audit Complet 100%)

Suivez simplement les documents dans l'ordre séquentiel de **`DEMO-001` à `DEMO-102`**, avec un point d'arrêt propre entre chaque partie :

1. **Bloc A (`~15 min`) :** [01_ENVIRONMENT_PREPARATION.md](01_ENVIRONMENT_PREPARATION.md) + [03_CUSTOMER_DEMONSTRATION.md](03_CUSTOMER_DEMONSTRATION.md) (`DEMO-001` → `DEMO-021`).
2. **Bloc B (`~20 min`) :** [05_RESERVATION_LIFECYCLE.md](05_RESERVATION_LIFECYCLE.md) (`DEMO-047` → `DEMO-062`) — incluant le test 2 onglets temps réel, l'ensemble des 11 statuts, Path A (`check-in-code` + `/returns` API) et Path B (`/admin/returns` UI), plus tous les cas d'erreur et les specs `no-show` + `auto-archive`.
3. **Bloc C (`~25 min`) :** [04_ADMIN_DEMONSTRATION.md](04_ADMIN_DEMONSTRATION.md) (`DEMO-022` → `DEMO-046`) — passage exhaustif sur chacun des 14 liens du menu latéral Admin et tous les sous-onglets.
4. **Bloc D (`~15 min`) :** [06_PRICING_AND_ALGORITHMS.md](06_PRICING_AND_ALGORITHMS.md) (`DEMO-063` → `DEMO-073`) — démonstration mathématique complète + 8 sections par algorithme.
5. **Bloc E (`~15 min`) :** [08_PAYMENTS_AND_FINANCE.md](08_PAYMENTS_AND_FINANCE.md) (`DEMO-086` → `DEMO-092`) + [09_AUTOMATION_AND_NOTIFICATIONS.md](09_AUTOMATION_AND_NOTIFICATIONS.md) (`DEMO-093` → `DEMO-098`).
6. **Bloc F (`~20 min`) :** [07_SECURITY_DEMONSTRATION.md](07_SECURITY_DEMONSTRATION.md) (`DEMO-074` → `DEMO-085`) — cas légitime + rejet systématique + exécution `security.e2e-spec.ts`, `admin-zero-trust-mfa.e2e-spec.ts`, `rate-limit.e2e-spec.ts`.
7. **Bloc G (`~15 min`) :** [10_DATABASE_DEMONSTRATION.md](10_DATABASE_DEMONSTRATION.md) (`DEMO-099` → `DEMO-102`) + [11_TESTING_DEMONSTRATION.md](11_TESTING_DEMONSTRATION.md) (Unitaires + Couverture V8 + 11 suites E2E + Builds + Q&A final).

---

## Règle de pilotage en cas de retard pendant la soutenance

- **Si vous manquez de temps après la minute 12 en format 20m ou minute 30 en format 45m :**
  - Remplacez le tour complet des formulaires `Atelier Forms` (`DEMO-024`, `025`) par une vue rapide des onglets dans `/admin/vehicles`.
  - Remplacez l'exécution de toute la suite E2E (75 secondes) par une seule suite E2E ciblée ultra-parlante (`npx vitest run --config ./vitest.config.e2e.ts test/availability.e2e-spec.ts` ou `test/admin-zero-trust-mfa.e2e-spec.ts`) ou montrez la table de résultats complète vérifiée dans [11_TESTING_DEMONSTRATION.md](11_TESTING_DEMONSTRATION.md).
  - Ne sautez **jamais** les 3 moments « signature » du projet :
    1. **Double onglet temps réel `409` (`DEMO-054`)**,
    2. **Mode Read-Only `403` -> Passkey Replay (`DEMO-078`)**,
    3. **Explication claire Statistiques/Règles vs ML + PDF/Mailpit (`DEMO-067`..`070`, `DEMO-092`)**.
