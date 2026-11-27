# 09 — Scénarios de Démonstration : E-mails, Notifications Temps Réel & Automatisations

Ce guide couvre la **Partie 9** : catalogue exhaustif de tous les processus automatiques en arrière-plan, file d'envoi SMTP chiffrée (`EmailOutboxService`), réception dans **Mailpit (`http://localhost:8025`)** et notifications temps réel **Server-Sent Events (`SSE`)** : scénarios **`DEMO-093` à `DEMO-098`**.

---

## 1. Inventaire des 5 tâches planifiées automatiques (Backend Schedulers)

| Service / Fichier source | Cadence / Déclencheur | Action backend exacte | Effet visible Client / Admin |
| :--- | :--- | :--- | :--- |
| **`EmailOutboxService`** (`notifications/email-outbox.service.ts`) | Toutes les **30 secondes** (+ flush immédiat sur événement) | Déchiffre temporairement (`AES-256-GCM`) les e-mails `pending`/`retrying`, envoie via SMTP vers **Mailpit (`127.0.0.1:1025`)**, puis efface les secrets (`[REDACTED AFTER DELIVERY]`) ; retry exponentiel jusqu'à `max_attempts` sinon `failed` | Livraison e-mail visible en direct dans **Mailpit (`http://localhost:8025`)** |
| **`ReservationAutoArchiveService`** (`reservations/reservation-auto-archive.service.ts`) | Toutes les **30 secondes** (et après transition terminale) | Évalue les réservations terminales face aux **18 codes bloqueurs** (`ArchiveBlockerCode`) ; pose `archived_at` si aucun blocage financier/opérationnel ; respecte `manual_unarchive` | Nettoyage automatique de l'onglet `Current` vers `Archived` dans `/admin/reservations` |
| **`StripePaymentService`** (`finance/stripe-payment.service.ts`) | Toutes les **30 secondes** | (1) **`autoActivateConfirmedRentals`** : passe `confirmed -> active_rental` dès `pickup_at <= now()` si paiement + caution validés ; (2) **`expireOverdueAwaitingPayments`** : passe `awaiting_payment -> cancelled_unpaid` dès `payment_deadline_at < now()` | Démarrage auto des locations & libération automatique des voitures non payées sous 24h |
| **`NoShowService`** (`reservations/no-show.service.ts`) | Toutes les **60 secondes** | Détecte les réservations `confirmed` non retirées **120 min** après `pickup_at` (dans le fuseau horaire exact de l'agence) $\rightarrow$ `no_show` + libération créneaux | Alerte Admin, e-mail client No-Show, véhicule libéré sur `/vehicles/[id]/reserve` |
| **`NotificationsService`** (`notifications/notifications.service.ts`) | Toutes les **15 minutes** | Scanne les permis expirant sous **30 jours** et les retraits/retours imminents (**48h**, **24h**, **2h**) pour émettre des rappels in-app / outbox | Rappels automatiques dans la cloche SSE et Mailpit |

---

### DEMO-093
**Scenario ID:** DEMO-093
**Functionality:** Cycle complet des e-mails transactionnels dans Mailpit (Inscription, Vérification, Reset, Approbation, Paiement, Retour)
**Objective:** Montrer en direct dans Mailpit (`http://localhost:8025`) le rendu luxe HTML, l'expédition quasi instantanée et la diversité des déclencheurs automatiques.
**Prerequisites:** Mailpit démarré (`127.0.0.1:1025` / Web `:8025`), actions réalisées pendant la démonstration (`DEMO-009`, `DEMO-012`, `DEMO-047`, `DEMO-048`, `DEMO-049`, `DEMO-052`).
**Interface:** Mailpit Web UI (`http://localhost:8025`).
**Step-by-step actions:**
1. Ouvrir `http://localhost:8025` dans un onglet navigateur dédié.
2. Filtrer par adresse destinataire (`demo.alice@luxuar.local`) pour montrer la chronologie complète reçue au cours de l'exposé :
   - E-mail 1 : **Verify Your Email** (bouton `VERIFY MY EMAIL`, valable 300s) — déclenché par `POST /auth/register`.
   - E-mail 2 : **Password Reset** (si `DEMO-012` exécuté, valable 3600s) — déclenché par `POST /auth/password-reset/request`.
   - E-mail 3 : **Reservation Request Received** — déclenché à la création `pending`.
   - E-mail 4 : **Reservation Approved · Payment Required (24h)** — déclenché par Admin `Approve`.
   - E-mail 5 : **Booking Confirmed & Payment Receipt** — déclenché par paiement Stripe/Agence.
   - E-mail 6 : **Return Confirmed & Deposit Settlement** — déclenché à la clôture `/admin/returns`.
3. Ouvrir un des messages et basculer sur l'onglet **HTML** puis **Source / Headers** pour montrer les en-têtes SMTP propres et le gabarit HTML (`luxuar-email-template.ts`).
**Expected result:** Zéro e-mail manquant, rendu HTML responsive soigné, liens dynamiques pointant sur `http://localhost:3000`.
**Professor explanation:** "Every lifecycle milestone—account registration, email verification, password reset, booking approval, Stripe receipt, check-in, and deposit settlement—is rendered via a unified HTML email template and queued through our transactional outbox into Mailpit."
**Technical explanation:** `backend/src/notifications/email-outbox.events.ts` & `luxuar-email-template.ts` (vérifié par `luxuar-email-template.spec.ts`, `5 tests passed`).
**Verification:** Cliquer sur un e-mail de confirmation et vérifier que le numéro `RES-2026-...` et le montant en EUR correspondent à PostgreSQL.
**Alternative scenario:** Si Mailpit était momentanément arrêté pendant la création d'une réservation, redémarrer Mailpit : dans les 30 secondes (ou via `/api/admin/communications/outbox/process`), `EmailOutboxService` délivre automatiquement les messages en file d'attente !
**Estimated duration:** 2 min
**Recovery procedure:** Aucune.
**Statut de vérification:** `[TESTÉ — AUTOMATISÉ]` (`luxuar-email-template.spec.ts`, `availability.e2e-spec.ts`)

---

### DEMO-094
**Scenario ID:** DEMO-094
**Functionality:** Boîte d'envoi chiffrée (`Email Outbox`), Déduplication, Retry & API d'administration
**Objective:** Prouver la fiabilité de l'envoi asynchrone (`At-least-once` dédupliqué), la résilience aux pannes SMTP et la supervision admin `/admin/communications`.
**Prerequisites:** Backend actif + PowerShell (avec token Admin vérifié) + Terminal Vitest.
**Interface:** Terminal (SQL lecture seule / Vitest / API `/api/admin/communications/overview`).
**Step-by-step actions:**
1. Expliquer pourquoi l'application utilise une table **`customer_email_outbox`** au lieu d'envoyer le SMTP directement dans le contrôleur HTTP : si le serveur SMTP est lent ou temporairement en panne, la réservation/paiement réussit quand même en base et l'outbox réessaie en tâche de fond (sans bloquer l'utilisateur ni perdre l'e-mail).
2. Montrer les colonnes clés en SQL lecture seule (`DEMO-100`) : `template_type`, `event_key`, `status` (`pending` / `sent` / `retrying` / `failed`), `attempt_count`, `next_attempt_at`, et `sent_at` (contenu rédigé `[REDACTED AFTER DELIVERY]` dans `message`/`html_message`).
3. Exécuter en terminal `cd backend; npx vitest run src/notifications/email-outbox.service.spec.ts` (`11 tests passed`) montrant les réessais après erreur `421 Temporary SMTP outage` et le masquage des secrets.
4. Préciser l'état UI honnête : la route BFF `/api/admin/communications/overview`, `/outbox`, `/outbox/process` et `/outbox/:id/retry` sont implémentées côté serveur et proxy BFF, mais sans onglet UI dédié dans `/admin/notifications`.
**Expected result:** Déduplication par `dedupe_key` (empêchant d'envoyer 2 e-mails identiques sur un double clic ou retry), retry automatique toutes les 30s, rédaction post-envoi.
**Professor explanation:** "Our transactional outbox decouples database commits from SMTP latency: emails are deduplicated by unique event keys, encrypted at rest, retried automatically on transient SMTP failures, and scrubbed after delivery."
**Technical explanation:** `EmailOutboxService` + `AdminCommunicationsController` (`GET /admin/communications/overview`, `GET /outbox`, `POST /outbox/process`, `POST /outbox/:id/retry`).
**Verification:** Résultat `11 passed` de `email-outbox.service.spec.ts`.
**Alternative scenario:** Simuler une coupure Mailpit (fermer Mailpit, créer une réservation, observer `status = 'retrying'` en SQL puis relancer Mailpit -> passage automatique à `sent`).
**Estimated duration:** 2 min
**Recovery procedure:** S'assurer que Mailpit est bien relancé s'il a été coupé pour tester.
**Statut de vérification:** `[TESTÉ — AUTOMATISÉ]` (`email-outbox.service.spec.ts`)

---

### DEMO-095
**Scenario ID:** DEMO-095
**Functionality:** Notifications temps réel in-app via Server-Sent Events (`EventSource` + battement `25s`)
**Objective:** Démontrer le push instantané côté Client ET Admin sans polling agressif ni rechargement de page.
**Prerequisites:** Client connecté sur `/account` (Onglet 1) et Admin connecté sur `/admin/reservations` (Onglet 2).
**Interface:** 2 fenêtres côte à côte + Chrome DevTools (`Network` -> filtre `stream`).
**Step-by-step actions:**
1. Dans l'Onglet 1 (Client), ouvrir DevTools -> `Network`, recharger `/account` et cliquer sur la requête **`stream`** (`/api/notifications/inbox/stream`, type `eventsource`, état `200 pending`).
2. Montrer l'en-tête `Content-Type: text/event-stream` et le heartbeat serveur envoyé toutes les `25` secondes pour maintenir la connexion ouverte.
3. Dans l'Onglet 2 (Admin), approuver ou rejeter une réservation de ce client.
4. Sans toucher à l'Onglet 1, montrer que la requête SSE reçoit instantanément l'événement, déclenche `load()` dans `NotificationBell`, et fait monter la pastille rouge de la cloche de `0` à `1` en moins d'une seconde !
5. Ouvrir la cloche et cliquer sur `Mark all as read` (ou sur une notice pour marquer lu et naviguer).
**Expected result:** Latence sub-seconde de notification croisée Admin <-> Client grâce au stream RxJS `InboxService.getStream(userId)`.
**Professor explanation:** "In-app notifications stream over Server-Sent Events (`EventSource`) on `/api/notifications/inbox/stream` with a 25-second heartbeat. As soon as an admin approves a booking, the customer's bell badge updates in real time without a page refresh."
**Technical explanation:** `InboxController.stream`, `InboxService.getStream`, `notification-bell.tsx` (avec filet de sécurité polling `60 000 ms` si un proxy coupait SSE).
**Verification:** Onglet `EventStream` dans DevTools affiche les événements poussés en direct.
**Alternative scenario:** Si `EventSource` est interrompu, la cloche retombe sur son intervalle de secours `60s` sans erreur utilisateur.
**Estimated duration:** 2 min
**Recovery procedure:** Fermer DevTools.
**Statut de vérification:** `[TESTÉ — AUTOMATISÉ]` (`inbox.service.spec.ts`) + `[VÉRIFIÉ — CODE & BASE LIVE]`

---

### DEMO-096
**Scenario ID:** DEMO-096
**Functionality:** Rappels automatiques planifiés (Permis < 30j & Échéances Retrait/Retour 48h/24h/2h)
**Objective:** Montrer le scanner proactif `NotificationsService` qui anticipe les problèmes de conformité et d'horaire.
**Prerequisites:** Code source `backend/src/notifications/notifications.service.ts` + Mailpit / `/notifications`.
**Interface:** Navigateur (`/notifications`, `/admin/notifications`) + Code/Logs backend.
**Step-by-step actions:**
1. Expliquer la logique du scanner exécuté automatiquement toutes les **15 minutes** (et vérifié au login client pour le permis) :
   - **Rappel Permis de conduire :** détecte tout client dont le permis expire dans les **30 prochains jours** (`license_expires_on`) ou manque lors du login (`should request a licence reminder when a customer logs in`, prouvé par `auth.service.spec.ts`).
   - **Rappels logistiques (48h / 24h / 2h) :** envoie des rappels ciblés avant la prise en charge (`confirmed`) et avant l'échéance de retour (`active_rental`/`converted`), sans doublon grâce aux clés de déduplication.
2. Montrer dans `/notifications` la présence des onglets **`Bookings`**, **`Rentals`**, **`Payments`**, **`Security`** et **`Fleet`** classant ces alertes automatiquement.
**Expected result:** Prévention proactive des oublis de permis expirés et des retards de restitution.
**Professor explanation:** "Every 15 minutes, a scheduled notification scanner checks for driving licences expiring within 30 days and upcoming pickup or return deadlines at 48-hour, 24-hour, and 2-hour milestones."
**Technical explanation:** `NotificationsService` (`backend/src/notifications/notifications.service.ts`) + `AuthService.login` (testé dans `auth.service.spec.ts`).
**Verification:** Lancer `cd backend; npx vitest run src/auth/auth.service.spec.ts -t "licence reminder"`.
**Alternative scenario:** Un administrateur qui se connecte ne reçoit jamais de rappel de permis conducteur (`should not request a licence reminder for an administrator`).
**Estimated duration:** 1 min 30
**Recovery procedure:** Aucune.
**Statut de vérification:** `[TESTÉ — AUTOMATISÉ]` (`auth.service.spec.ts`) + `[VÉRIFIÉ — CODE & BASE LIVE]`

---

### DEMO-097
**Scenario ID:** DEMO-097
**Functionality:** Auto-Activation des locations (`30s`) & Expiration automatique des paiements (`30s`)
**Objective:** Démontrer les deux automatisations financières critiques qui évitent les oublis humains d'ouverture de location et libèrent les voitures non payées.
**Prerequisites:** Terminal Vitest (`stripe-auto-activate.spec.ts`) + UI `/admin/rentals`.
**Interface:** Navigateur (`/admin/rentals`) + Terminal (`vitest`).
**Step-by-step actions:**
1. Expliquer les deux boucles de `30` secondes dans `StripePaymentService` (`OnModuleInit` / interval) :
   - **`autoActivateConfirmedRentals()` :** recherche les réservations `confirmed` dont `pickup_at <= now()` et dont paiement + caution sont validés -> crée `rentals` (`active`), passe la réservation à `active_rental` et envoie e-mail/SSE. Déclenchable aussi manuellement via **`Auto-Sync Active Rentals`** dans `/admin/rentals`.
   - **`expireOverdueAwaitingPayments()` :** recherche les réservations `awaiting_payment` dont `payment_deadline_at < now()` -> passe en `cancelled_unpaid`, libère la disponibilité et prévient le client.
2. Lancer en terminal : `cd backend; npx vitest run src/finance/stripe-auto-activate.spec.ts` (`3 tests passed`).
**Expected result:** Transitions temporelles exactes sans besoin d'intervention humaine permanente sur le tableau d'administration.
**Professor explanation:** "Two 30-second background workers keep operations synchronized: confirmed bookings automatically activate once their pickup time is reached, while unpaid approvals automatically expire after 24 hours so vehicles aren't locked indefinitely."
**Technical explanation:** `backend/src/finance/stripe-payment.service.ts` + `src/finance/stripe-auto-activate.spec.ts`.
**Verification:** Sortie `3 passed` de `stripe-auto-activate.spec.ts` et retour `activatedCount` visible sur le bouton de `/admin/rentals`.
**Alternative scenario:** Une réservation `confirmed` avec paiement incomplet reste bloquée par les gardes de sécurité de `autoActivateConfirmedRentals`.
**Estimated duration:** 1 min 30
**Recovery procedure:** Aucune.
**Statut de vérification:** `[TESTÉ — AUTOMATISÉ]` (`stripe-auto-activate.spec.ts`)

---

### DEMO-098
**Scenario ID:** DEMO-098
**Functionality:** Préférences de notification & Transparence sur le toggle e-mail
**Objective:** Montrer la gestion fine des préférences de notification in-app tout en expliquant le garde-fou backend sur `emailEnabled`.
**Prerequisites:** Client ou Admin connecté sur `/notifications` (ou `/admin/notifications`).
**Interface:** Navigateur (`/notifications`) + Console DevTools.
**Step-by-step actions:**
1. Ouvrir `/notifications` et cliquer sur le bouton **`Preferences`**.
2. Décocher ou cocher `Fleet news` / `Rental reminders` (`bookingUpdates`, `rentalReminders`, `fleetNews`) puis sauvegarder (`PATCH /api/notifications/inbox/preferences`).
3. Expliquer au professeur ce qui se passe au niveau backend (`inbox.controller.ts` ligne 71) : le frontend envoie toujours `emailEnabled: false`, car si un client API forçait `emailEnabled: true` sur cet endpoint de préférences, le backend lève volontairement `400 Email delivery is not configured` — les e-mails transactionnels critiques (vérification, factures, décisions) ne peuvent pas être coupés via les préférences in-app.
**Expected result:** Sauvegarde persistante dans `notification_preferences` pour les canaux in-app.
**Professor explanation:** "Users can customize which in-app notification categories appear in their inbox—bookings, rental reminders, or fleet announcements—while mandatory transactional emails remain enforced independently through our SMTP outbox."
**Technical explanation:** `InboxController.updatePreferences` (`backend/src/notifications/inbox.controller.ts`) + `notification-center.tsx`.
**Verification:** Recharger `/notifications` et rouvrir `Preferences` : les cases cochées/décochées sont persistées en base.
**Alternative scenario:** Réactiver toutes les cases avant de quitter pour retrouver toutes les notifications.
**Estimated duration:** 1 min
**Recovery procedure:** Remettre les 3 cases cochées et sauvegarder.
**Statut de vérification:** `[VÉRIFIÉ — CODE & BASE LIVE]`
