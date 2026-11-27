# 15 — Checklist Finale du Jour J & Procédures d'Urgence

Utilisez cette liste de contrôle opérationnelle juste avant d'entrer devant votre professeur afin d'éliminer toute panne technique ou fausse manipulation en direct.

---

## 1. Pré-vol `T - 30 minutes` (Avant d'arriver en salle)

- [ ] **PostgreSQL 15 actif :** `Test-NetConnection -ComputerName 127.0.0.1 -Port 5432` retourne `TcpTestSucceeded : True`.
- [ ] **Sauvegarde pré-démo effectuée :**
  ```powershell
  cd "C:\Users\soulaimen pc\Downloads\LuxuaryCars-main\LuxuaryCars-main\backend"
  npm run db:backup
  npm run db:backup:verify
  ```
- [ ] **Mailpit démarré et joignable :** SMTP `127.0.0.1:1025` + UI `http://localhost:8025` ouverte (vider l'ancienne boîte Mailpit via le bouton poubelle dans `:8025` pour n'avoir que les e-mails frais de la démo !).
- [ ] **Backend NestJS démarré (`:3001`) :** `cd backend; npm run start:dev` -> `http://localhost:3001/health` répond `200 OK`.
- [ ] **Frontend Next.js démarré (`:3000`) :** `cd frontend; npm run dev` -> `http://localhost:3000` répond `200 OK`.
- [ ] **Vérification automatique rapide :** `node scripts/smoke-site.mjs` affiche `OK` sur toutes les lignes.
- [ ] **Jeu de données vérifié :**
  - Comptes de test prêts (`demo.admin@luxuar.local`, `demo.alice@luxuar.local`, `demo.bob@luxuar.local`, `demo.unverified@luxuar.local`).
  - Au moins **1 Passkey Windows Hello** ou **codes de récupération imprimés hors écran partagé** pour l'Admin (testé au moins une fois sur `/login` -> `/mfa/verify` avant la séance !).
  - Si vous voulez les 4 réservations de démonstration canoniques `R1..R4`, vérifiez si vous avez exécuté `node scripts/seed-four-demo-reservations.mjs` *(attention : efface d'abord les anciennes réservations !)* et vérifiez `RES-2026-000001` à `000004` sur `/admin/reservations`.
- [ ] **Promo active vérifiée :** `WELCOME10` (valable jusqu'au `2027-01-11`) prête à saisir dans l'étape 5 de `/vehicles/[id]/reserve` (`SUMMER15` expire le `2026-12-12`).

---

## 2. Préparation Écran & Onglets `T - 5 minutes`

Ouvrez **deux fenêtres navigateur distinctes** (pour ne pas mélanger les cookies `HttpOnly` Admin/Client ni pour le test de concurrence) et **un terminal PowerShell** :

### Fenêtre 1 — Chrome Principal (Client A `demo.alice@luxuar.local` + Vitrine + Mailpit)
- **Onglet 1 :** `http://localhost:3000` (Vitrine publique pour commencer l'exposé)
- **Onglet 2 :** `http://localhost:8025` (**Mailpit** — vide au départ)
- **Onglet 3 :** `http://localhost:3000/vehicles/[ID_DB12]/reserve` (prêt pour le test de concurrence)

### Fenêtre 2 — Navigation Privée Chrome ou Microsoft Edge (Client B `demo.bob@luxuar.local` OU Session Admin)
- *Conseil pratique :* Gardez **Edge** pour l'**Admin** (`http://localhost:3000/admin`) et utilisez une **Fenêtre Privée Chrome** uniquement le temps du test de concurrence à 2 sessions (`DEMO-054`) avec `demo.bob@luxuar.local` ! Ainsi les cookies `HttpOnly` ne s'écrasent jamais entre eux.

### Terminal PowerShell prêt (`T - 2 minutes`)
- **Onglet Terminal A (`psql` prêt) :** connecté à `luxury_car_rental` (requêtes SQL préparées dans [10_DATABASE_DEMONSTRATION.md](10_DATABASE_DEMONSTRATION.md)).
- **Onglet Terminal B (`backend/` prêt) :** prêt à lancer `npm run test` (`469` tests) ou `npx vitest run --config ./vitest.config.e2e.ts test/availability.e2e-spec.ts` si le professeur demande une exécution live.

---

## 3. Plan B — Que faire en cas d'imprévu pendant la soutenance ?

| Incident possible | Solution immédiate (< 30 secondes) |
| :--- | :--- |
| **Mailpit non disponible / port `1025` fermé** | Les réservations et l'inscription réussissent quand même (`customer_email_outbox` passe en `retrying`). Montrer la table `customer_email_outbox` en SQL + les tests `email-outbox.service.spec.ts` (`11/11`) et `availability.e2e-spec.ts` prouvant l'envoi SMTP complet. |
| **Windows Hello refuse la Passkey (ex. changement de port ou profil navigateur privé)** | Cliquer immédiatement sur **`Use Emergency Recovery Code`** dans `/mfa/verify` ou dans la modale Step-Up Admin, saisir un des 10 codes `XXXX-XXXX-XXXX-XXXX` préparés (jamais montré en clair à l'écran si enregistré). En ultime secours CLI hors caméra : `node backend/scripts/recover-admin-mfa.mjs`. |
| **Date système du PC > `2026-12-12` et `SUMMER15` échoue** | Utiliser **`WELCOME10`** (valable jusqu'au `2027-01-11`). |
| **Conflit involontaire laissé sur un véhicule choisi** | Aller dans `/admin/reservations` et cliquer sur `Cancel` / choisir un des `59` autres véhicules actifs sur `/vehicles`. |
| **Manque de temps pendant le direct E2E (`74s` complet)** | Au lieu de tout `npm run test:e2e`, lancer une seule suite rapide : `npx vitest run --config ./vitest.config.e2e.ts test/app.e2e-spec.ts test/rate-limit.e2e-spec.ts` ou montrer nos logs vérifiés dans [11_TESTING_DEMONSTRATION.md](11_TESTING_DEMONSTRATION.md). |
| **Besoin d'annuler rapidement toute écriture faite pendant un essai** | Restaurer le dump `.pgdump` pris à `T - 30 min` avec `pg_restore --clean --if-exists -h 127.0.0.1 -p 5432 -U postgres -d luxury_car_rental <fichier.pgdump>`. |

---

## 4. Nettoyage optionnel après la soutenance

1. Supprimer les réservations de test créées manuellement si vous voulez retrouver un état vierge ou ré-exécuter `seed-four-demo-reservations.mjs`.
2. *(Information technique)* : si vous lancez souvent `npm run test:e2e`, `backend/test/support/itest-database.ts` crée des bases jetables `luxury_car_rental_*_itest*` dans PostgreSQL sans les supprimer automatiquement à la fermeture ; vous pouvez nettoyer ces anciennes bases de test ultérieurement depuis `postgres` si vous souhaitez libérer de l'espace disque, sans jamais toucher à la base principale **`luxury_car_rental`**.
3. Fermer proprement les serveurs (`Ctrl+C` dans les terminaux NestJS, Next.js et Mailpit).
