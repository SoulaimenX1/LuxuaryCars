# 05 — Scénarios de Démonstration : Cycle de Vie Complet d'une Réservation & Disponibilité Temps Réel

Ce guide réunit la **Partie 3** (parcours nominal complet de bout en bout + cas alternatifs/échecs) et la **Partie 6** (disponibilité temps réel en deux sessions navigateur + concurrence PostgreSQL) : scénarios **`DEMO-047` à `DEMO-062`**.

---

## 1. Carte exacte du cycle de vie (`ReservationStatus` — 11 statuts vérifiés)

Le code source (`backend/src/reservations/entities/reservation.entity.ts` et l'enum PostgreSQL `reservation_status`) définit exactement **11 statuts** et **2 chemins d'exécution** de la remise jusqu'à la clôture :

```
                         ┌───────────────┐
                         │    pending    │ (Créée par client /vehicles/[id]/reserve)
                         └───────┬───────┘
             ┌───────────────────┼───────────────────┐
             ▼ (Admin Reject)    ▼ (Client Cancel)   ▼ (Admin Approve)
      ┌──────────┐        ┌───────────┐       ┌──────────────────┐
      │ rejected │        │ cancelled │       │ awaiting_payment │ (Fenêtre 24h)
      └──────────┘        └───────────┘       └────────┬─────────┘
                                                       │
            ┌──────────────────────────────────────────┼────────────────────┐
            ▼ (Client Cancel)        ▼ (24h expirées / Admin Cancel)        ▼ (Paiement Stripe/Agence)
     ┌───────────┐          ┌──────────────────┐                     ┌───────────┐
     │ cancelled │          │ cancelled_unpaid │ (ou expired cron)   │ confirmed │
     └───────────┘          └──────────────────┘                     └─────┬─────┘
                                                                           │
         ┌─────────────────────────────┬───────────────────────────────────┤
         ▼ (120m retard après pickup)  ▼ Path B (UI Express / Auto-Sync)   ▼ Path A (Agence PIN)
   ┌─────────┐                ┌───────────────┐                     ┌───────────┐
   │ no_show │                │ active_rental │                     │ converted │ (rentals: active)
   └─────────┘                └───────┬───────┘                     └─────┬─────┘
                                      │                                   │ (POST /returns/:id/return
                                      ▼ (/admin/returns return_refund)    │  -> returned + release + close)
                               ┌───────────┐                              ▼
                               │ completed │ ◄────────────────────────────┘ (rentals: closed)
                               └───────────┘
```

> [!NOTE]
> **Double circuit vérifié dans le code :**
> - **Path B (Circuit Express UI — utilisé par défaut dans `/admin/rentals` et `/admin/returns`) :** `confirmed` $\rightarrow$ `autoActivateConfirmedRentals()` (CRON 30s ou bouton *Auto-Sync Active Rentals* ou endpoint `/handover`) $\rightarrow$ `active_rental` $\rightarrow$ `/admin/returns` (`action: 'return_refund'`) $\rightarrow$ `completed`.
> - **Path A (Circuit Agence PIN & Inspection technique — endpoints backend complets) :** client génère son PIN 8 chiffres (`POST /reservations/me/:num/check-in-code`) $\rightarrow$ agent démarre via `POST /rentals/admin/start` (inspection départ + 5 photos max) $\rightarrow$ `reservations.status = 'converted'` et `rentals.status = 'active'` $\rightarrow$ `POST /returns/admin/:rentalId/return` (véhicule passe en `maintenance`, calcul pénalités) $\rightarrow$ `releaseVehicle` $\rightarrow$ `deposit/settle` + `invoice` $\rightarrow$ `close`.

---

## 2. Scénario nominal complet de bout en bout (`DEMO-047` à `DEMO-053`)

### DEMO-047
**Scenario ID:** DEMO-047
**Functionality:** Étape 1/7 — Sélection véhicule, dates, créneaux, extras, promo & calcul prix serveur (`/vehicles/[id]/reserve`)
**Objective:** Construire en direct la réservation complète d'un client vérifié (`demo.alice@luxuar.local`) en montrant l'ensemble des 8 étapes de `/vehicles/[id]/reserve`.
**Prerequisites:** Client `demo.alice@luxuar.local` connecté avec e-mail vérifié + permis valide jusqu'en 2032 (`DEMO-015`). Véhicule actif choisi (ex. *Aston Martin DB12*).
**Interface:** Navigateur Client (`http://localhost:3000/vehicles/[id]/reserve`).
**Step-by-step actions:**
1. Depuis `/vehicles/[id]`, cliquer sur **`Reserve this vehicle`**.
2. Vérifier l'étape 1 (*Your vehicle*) et l'agence attribuée (`Budapest Flagship Showroom`).
3. À l'étape 2 (*Choose your dates*), sélectionner une date de départ future verte (`J+5`, ex. vendredi prochain) et une date de retour (`J+8`, soit 3 jours incluant le week-end).
4. À l'étape 3 (*Rental start & end times*), sélectionner `10:00` en départ et `10:00` en retour (créneaux 30 min validés par les horaires d'ouverture de l'agence).
5. À l'étape 4 (*Optional services*), cocher **`Additional Approved Driver (+15 €/day)`** et **`Track Telemetry & Navigation Suite (+15 € once)`**.
6. À l'étape 5 (*Promotion code*), saisir **`WELCOME10`** (remise 10%, valide jusqu'au `2027-01-11`).
7. Vérifier à l'étape 6 (*Driver information*) le badge vert `Licence verified on file`, et observer à l'étape 7 (*Your price*) le devis dynamique recalculé en direct (base + facteurs dynamiques + extras - remise 3j -5% / promo + dépôt séparé).
8. À l'étape 8 (*Review & confirm*), cliquer sur le bouton de confirmation finale (`Confirm reservation`).
**Expected result:** Création en base d'une réservation `RES-2026-XXXXXX` au statut `pending`, devis figé (`delivery_quotes`), redirection vers `/reservations/RES-2026-XXXXXX/confirmation`, réception immédiate d'un e-mail dans Mailpit et notification SSE Admin.
**Professor explanation:** "Our unified eight-step booking workflow handles date validation against agency hours, dynamic pricing, optional extras, promo codes, driving licence verification, and persists an authoritative server-side reservation in PostgreSQL."
**Technical explanation:** `ReservationsService.createReservation` s'exécute dans une transaction PostgreSQL verrouillant la ligne véhicule (`FOR UPDATE OF v SKIP LOCKED`), re-calcule le tarif via `DynamicPricingService`, enregistre dans `reservations` + `reservation_extras`, et émet l'événement outbox + SSE Admin.
**Verification:** Noter le numéro `RES-2026-XXXXXX` affiché sur `/confirmation` pour les scénarios suivants `DEMO-048` à `DEMO-053`.
**Alternative scenario:** Cocher puis décocher un extra ou changer `WELCOME10` en `CODEINVALIDE` : le devis se met à jour ou signale l'invalidité du code promo en temps réel.
**Estimated duration:** 3 min
**Recovery procedure:** Si besoin d'annuler ce test avant validation admin, utiliser `Cancel Reservation Request` sur `/reservations/RES-2026-XXXXXX`.
**Statut de vérification:** `[TESTÉ — AUTOMATISÉ]` (`reservations.service.spec.ts`, `availability.e2e-spec.ts`)

---

### DEMO-048
**Scenario ID:** DEMO-048
**Functionality:** Étape 2/7 — Approbation administrative et ouverture de la fenêtre de paiement 24h
**Objective:** Faire passer la réservation créée (`DEMO-047`) de `pending` à `awaiting_payment`.
**Prerequisites:** Réservation `RES-2026-XXXXXX` en `pending` ; session Admin active avec élévation MFA (`ADMIN_VERIFIED`).
**Interface:** Navigateur Admin (`/admin/reservations`), Mailpit (`:8025`), Cloche SSE Client.
**Step-by-step actions:**
1. Dans l'onglet Admin, ouvrir `http://localhost:3000/admin/reservations`.
2. Observer le compteur **`Pending`** clignoter / augmenter (ou cliquer sur `Refresh`), ouvrir la réservation `RES-2026-XXXXXX`.
3. Cliquer sur **`Approve & Request Payment`**, puis confirmer dans la modale.
4. Basculer brièvement sur l'onglet Client : montrer le compteur live de la cloche de notification SSE et le passage au statut **`Payment Required`** avec compte à rebours `24h Payment Window` (`hh:mm:ss`) sur `/reservations/RES-2026-XXXXXX`.
5. Montrer dans Mailpit (`:8025`) l'e-mail d'invitation au paiement reçu par Alice.
**Expected result:** Statut passé à `awaiting_payment`, `payment_deadline_at = now() + 24h`, notification SSE instantanée et e-mail délivré.
**Professor explanation:** "Once the administrator approves the pending booking, PostgreSQL transitions the status to awaiting payment, sets a strict 24-hour payment deadline, and pushes a live SSE alert and email invitation to the customer."
**Technical explanation:** `ReservationsAdminService.approveReservation` met à jour `status = 'awaiting_payment'`, calcule `payment_deadline_at` selon `platform_settings.payment_hold_window_hours` (`24h`), écrit `audit_logs`, envoie une notice SSE et place l'e-mail en outbox.
**Verification:** Sur `/reservations/RES-2026-XXXXXX`, le bouton `Proceed to Secure Payment Portal (Stripe) →` devient actif.
**Alternative scenario:** Si `strictLicenceVerification` est activé et que le permis du client est manquant/expiré, l'approbation échoue côté serveur.
**Estimated duration:** 2 min
**Recovery procedure:** Pas de retour arrière vers `pending` ; au besoin utiliser `Cancel Unpaid`.
**Statut de vérification:** `[TESTÉ — AUTOMATISÉ]` (`stripe-booking-lifecycle.e2e-spec.ts`)

---

### DEMO-049
**Scenario ID:** DEMO-049
**Functionality:** Étape 3/7 — Paiement client Stripe Test Mode & Confirmation garantie
**Objective:** Régler la location et la caution via le portail de paiement (`/account/payments/[reservationNumber]`) et obtenir le statut `confirmed`.
**Prerequisites:** Réservation `RES-2026-XXXXXX` en `awaiting_payment`.
**Interface:** Navigateur Client (`/account/payments/RES-2026-XXXXXX`).
**Step-by-step actions:**
1. Depuis le dossier `/reservations/RES-2026-XXXXXX`, cliquer sur **`Proceed to Secure Payment Portal (Stripe) →`**.
2. Observer les deux options : **Option A — Pay Online by Card** (formulaire carte intégré + lien alternatif Stripe Hosted Checkout) et **Option B — Pay at Agency**.
3. Dans l'Option A, cliquer sur le bouton **`Quick Fill Test Card`** (remplit `4242 4242 4242 4242`, `12/28`, `888`, `FR`, `75008`).
4. Cliquer sur le bouton de soumission du paiement.
5. Constater la confirmation immédiate (`Confirmed & Paid`), l'affichage de l'identifiant Stripe `stripePaymentIntentId`, l'arrivée du reçu dans Mailpit, et l'apparition du bouton **`Showroom Check-In Pass`** dans `/account/reservations`.
**Expected result:** Enregistrement de deux paiements séparés (`rental_payment` + `deposit_payment`) dans `payments`, création du dépôt séquestre (`security_deposits.status = 'held'`), génération de facture dans `invoices`, statut `confirmed`.
**Professor explanation:** "In the payment portal, customers pay both the rental fee and the refundable security deposit using Stripe Test Mode. Immediately upon settlement, the database confirms the booking, records immutable ledger entries, and unlocks the showroom check-in pass."
**Technical explanation:** `POST /api/finance/confirm-card-payment/[num]` -> `StripeController.confirmEmbeddedCardPayment` -> `StripePaymentService` valide la carte de test / PaymentIntent, insère en transaction `payments` + `security_deposits` (`held`) + `invoices` et émet l'e-mail de confirmation.
**Verification:** Dans `/account/reservations`, la réservation figure désormais dans l'onglet **`Confirmed`**.
**Alternative scenario:** Tester l'Option B (*Pay at Agency*) puis l'approuver dans `/admin/finance` (`DEMO-036`), ou tester une carte refusée (`DEMO-060`).
**Estimated duration:** 2 min 30
**Recovery procedure:** Aucune annulation sans remboursement ; pour réinitialiser complètement après présentation, restaurer le backup.
**Statut de vérification:** `[TESTÉ — AUTOMATISÉ]` (`stripe-booking-lifecycle.e2e-spec.ts`, `f18-finance.e2e-spec.ts`)

---

### DEMO-050
**Scenario ID:** DEMO-050
**Functionality:** Étape 4/7 — Génération du Contrat PDF & Pass Check-In 8 chiffres (Client)
**Objective:** Montrer la préparation au retrait en agence côté client : aperçu/téléchargement du contrat et délivrance du PIN de remise à usage unique.
**Prerequisites:** Réservation `confirmed`.
**Interface:** Navigateur Client (`/account/reservations`).
**Step-by-step actions:**
1. Ouvrir `http://localhost:3000/account/reservations`.
2. Repérer la carte `RES-2026-XXXXXX` (*Confirmed · Ready for Handover*).
3. Cliquer sur **`Rental Agreement`** pour ouvrir `RentalContractModal` (aperçu complet des clauses, dates, agence, tarifs, caution, signatures).
4. Cliquer sur **`Showroom Check-In Pass`** : observer le code PIN à 8 chiffres affiché dans `CheckInCodeModal` ainsi que l'agence et l'échéance.
5. Expliquer comment ce code est haché côté serveur (`reservation_checkin_credentials`) avec verrouillage après `5` échecs et délai de régénération de `60s`.
**Expected result:** Délivrance d'un PIN 8 chiffres unique affichable au guichet + accès au contrat digital.
**Professor explanation:** "Once confirmed, the customer can review the rental agreement and request a one-time 8-digit showroom check-in PIN. The backend stores only a cryptographic hash of this PIN and locks verification after five failed attempts."
**Technical explanation:** `POST /api/reservations/by-number/:num/check-in-code` appelle `ReservationsService.generateCheckInCode`. Le hash HMAC/SHA est stocké dans `reservation_checkin_credentials` (`max 5 attempts`, cooldown `60s`).
**Verification:** Cliquer une deuxième fois immédiatement sur `Showroom Check-In Pass` : le cooldown `60s` empêche le spam ou réutilise le pass selon l'état (vérifié dans `reservations.service.spec.ts` / `availability.e2e-spec.ts`).
**Alternative scenario:** Essayer de générer un PIN sur une réservation `pending` ou `awaiting_payment` : rejet `400`/`409`.
**Estimated duration:** 1 min 30
**Recovery procedure:** Fermer la modale `CheckInCodeModal`.
**Statut de vérification:** `[TESTÉ — AUTOMATISÉ]` (`availability.e2e-spec.ts`, `rentals.service.spec.ts`)

---

### DEMO-051
**Scenario ID:** DEMO-051
**Functionality:** Étape 5/7 — Activation de la location (Remise / Location Active)
**Objective:** Expliquer et démontrer le passage de `confirmed` à `active_rental` (ou `converted` via check-in PIN API).
**Prerequisites:** Réservation `confirmed` (si sa date `pickupAt` est dans le futur `J+5`, montrer comment fonctionne l'auto-activation sur une date échue OU montrer `RES-2026-000003` déjà active OU exécuter Path A / Path B).
**Interface:** Navigateur Admin (`/admin/rentals`) + Terminal PowerShell (optionnel pour démontrer Path A `/rentals/admin/start`).
**Step-by-step actions:**
1. Ouvrir `http://localhost:3000/admin/rentals`.
2. Expliquer qu'à l'heure exacte de prise en charge (`pickup_at <= now()`), le timer automatique **30 secondes** (`autoActivateConfirmedRentals`) ou le bouton **`Auto-Sync Active Rentals`** bascule automatiquement la réservation `confirmed` vers **`active_rental`** (Path B).
3. *(Démonstration bonus Path A Agence)* : expliquer ou lancer un appel authentifié `POST /api/admin/rentals` (ou montrer le test `availability.e2e-spec.ts` / `rentals.service.spec.ts`) avec `{ reservationNumber, code: '<8-digits>', identityVerified: true, mileageKm: 12450, fuelLevelPct: 100, overallCondition: 'excellent' }`, ce qui enregistre l'inspection départ (`inspections`), crée `rentals` (`status: 'active'`) et passe `reservations.status` à `'converted'`.
4. Dans `/admin/rentals`, afficher la carte de location active (`Active Rental`), télécharger le **Contrat PDF** (`GET .../documents/contract`) et vérifier côté client `/account/rentals` l'apparition de la location dans l'onglet **`Active`**.
**Expected result:** Création de la ligne dans `rentals`, passage du statut à `active_rental` (ou `converted`), télémétrie visible côté client et admin, contrat PDF officiel disponible.
**Professor explanation:** "Our platform supports both automated scheduled handover activation when pickup time arrives and agency-counter PIN verification with odometer and fuel inspection, generating the official countersigned PDF contract."
**Technical explanation:** Path B dans `StripePaymentService.autoActivateConfirmedRentals` (30s) / `performHandover` ; Path A dans `RentalsService.startRental` (`POST /rentals/admin/start`). Le contrat PDF est produit par `finance-documents.ts`.
**Verification:** Sur `/account/rentals`, le client voit la carte `Active In Custody` avec le numéro de contrat `CTR-...`.
**Alternative scenario:** En Path A (`RentalsService.startRental`), soumettre un mauvais PIN 5 fois verrouille le code pour prévenir toute attaque par force brute (`availability.e2e-spec.ts`).
**Estimated duration:** 2 min 30
**Recovery procedure:** Laisser la location active pour `DEMO-052`.
**Statut de vérification:** `[TESTÉ — AUTOMATISÉ]` (`stripe-auto-activate.spec.ts`, `rentals.service.spec.ts`, `availability.e2e-spec.ts`)

---

### DEMO-052
**Scenario ID:** DEMO-052
**Functionality:** Étape 6/7 — Check-Out, Retour véhicule & Clôture / Règlement de caution
**Objective:** Conclure la location active (`RES-2026-000003` ou location active en base) en restituant le véhicule et en arbitrant la caution.
**Prerequisites:** Une location `active_rental` ou `converted` visible dans `/admin/returns` (ex. `RES-2026-000003` si vous utilisez le jeu de seed canonique).
**Interface:** Navigateur Admin (`/admin/returns`) + Mailpit (`:8025`).
**Step-by-step actions:**
1. Ouvrir `http://localhost:3000/admin/returns`.
2. Cliquer sur **`Confirm Return & Settle Deposit`** sur la location active choisie.
3. Montrer le montant de caution séquestré (ex. `depositAmount`), sélectionner **`Full Refund`** (ou **`Partial Refund`** pour démontrer une retenue justifiée).
4. Saisir une note d'inspection dans `Evidence Notes` (ex. `Vehicle returned spotless, zero scratches, full tank`).
5. Cliquer sur **`Confirm Return & Settle Deposit`**, valider le prompt MFA s'il apparaît.
6. Expliquer en parallèle le circuit Path A backend (`POST /returns/admin/:rentalId/return` -> calcul auto frais retard/carburant/kilométrage excédentaire -> `vehicle_preparations` + statut véhicule `maintenance` temporaire -> `release` -> `close`).
**Expected result:** Statut réservation passe à **`completed`**, location passe à **`closed`**, véhicule redevenu disponible pour futures réservations, remboursement enregistré dans `payments` (`refund`), notification SSE et e-mail envoyés.
**Professor explanation:** "At check-out, staff record the return condition and settle the escrow deposit with full, partial, or zero refund, triggering automatic Stripe refund records, releasing the vehicle, and sending the final settlement email."
**Technical explanation:** `/admin/returns` appelle `StripeController.returnAndRefund` -> `StripePaymentService.processReturnAndDepositSettlement`. Le circuit alternatif d'inspection granulaire est dans `ReturnsController` / `ReturnsService` (prouvé par `returns.e2e-spec.ts`).
**Verification:** Ouvrir `/admin/history` -> section `Reservations` -> la réservation clôturée apparaît avec le badge `Completed`.
**Alternative scenario:** Si une location dépasse sa date prévue avant retour, `/admin/returns` et `/admin/rentals` la mettent en évidence via le filtre **`Overdue`**.
**Estimated duration:** 2 min 30
**Recovery procedure:** Clôture finale ; restaurer le backup DB post-démo si besoin de rejouer sur la même donnée.
**Statut de vérification:** `[TESTÉ — AUTOMATISÉ]` (`stripe-booking-lifecycle.e2e-spec.ts`, `returns.e2e-spec.ts`)

---

### DEMO-053
**Scenario ID:** DEMO-053
**Functionality:** Étape 7/7 — Historique client complet, Facture PDF & Éligibilité Avis vérifié
**Objective:** Fermer la boucle du parcours client après restitution : consultation de l'historique, facture finale et dépôt d'un avis vérifié.
**Prerequisites:** La réservation vient de passer au statut `completed`.
**Interface:** Navigateur Client (`/account/reservations`, `/reservations/[num]`, `/account/payments`, `/account/premium`).
**Step-by-step actions:**
1. Revenir dans la session Client sur `/account/reservations` et cliquer sur le filtre **`Completed`**.
2. Cliquer sur **`View Booking Dossier →`** pour montrer le stepper à **5/5** (`Return & Refund ✓`) et le tableau `Deposit Settlement` (`Deposit Refunded` vs `Retained`).
3. Ouvrir `/account/payments` : télécharger le **Reçu de paiement** et la **Facture PDF** (`/api/finance/me/.../documents/invoice`).
4. Ouvrir `/account/premium` : constater que la réservation est maintenant sélectionnable pour publier un avis véhicule et service (`DEMO-019`) et que le compteur `completedRentals` a augmenté de `+1`.
**Expected result:** Cohérence parfaite sur 100% des écrans client : réservations, locations, paiements, fidélité et avis.
**Professor explanation:** "Closing the customer journey, the client sees step 5 completed, reviews the exact deposit refund breakdown, downloads their official PDF invoice and receipt, and becomes eligible to leave a verified review."
**Technical explanation:** Synchronisation directe entre `reservations`, `rentals`, `security_deposits`, `invoices` et `PremiumService` sans cache obsolète (`cache: 'no-store'`).
**Verification:** Comparer le numéro de facture `INV-...` sur le PDF client avec celui affiché dans `/admin/finance`.
**Alternative scenario:** N/A (bouclage complet du scénario nominal).
**Estimated duration:** 1 min 30
**Recovery procedure:** Aucune.
**Statut de vérification:** `[TESTÉ — AUTOMATISÉ]` (`luxury-pdf.spec.ts`, `f18-finance.e2e-spec.ts`) + `[VÉRIFIÉ — CODE & BASE LIVE]`

---

## 3. Temps Réel & Concurrence — Double Session Navigateur (`DEMO-054`)

### DEMO-054
**Scenario ID:** DEMO-054
**Functionality:** Disponibilité temps réel sur 2 sessions distinctes & blocage atomique anti-double réservation
**Objective:** Prouver en direct avec deux navigateurs/sessions que dès qu'un client réserve un créneau sur un véhicule physique, le second client ne peut plus le prendre et reçoit des alternatives réelles.
**Prerequisites:** Deux sessions clients authentifiées sur deux navigateurs distincts (ex. Chrome normal = Alice `demo.alice@luxuar.local`, Fenêtre Privée / Edge = Bob `demo.bob@luxuar.local`). Choisir le **même véhicule physique** (`vehicleId`) et exactement les **mêmes dates libres** (ex. `J+15` à `J+17`, `10:00 -> 10:00`).
**Interface:** 2 fenêtres navigateur côte à côte sur `http://localhost:3000/vehicles/[id]/reserve`.
**Step-by-step actions:**
1. Dans les deux fenêtres (Session A à gauche, Session B à droite), ouvrir la même URL `/vehicles/[id]/reserve` et sélectionner exactement les mêmes dates `J+15` → `J+17` et horaires `10:00` → `10:00`. Montrer au professeur que les deux affichent le message vert **`Availability confirmed for the selected interval.`**.
2. Expliquer d'abord le mécanisme réel : ce formulaire n'utilise pas de WebSocket ; chaque sélection déclenche une interrogation HTTP `no-store` (`POST /api/availability/check`), et le bouton de confirmation finale exécute une transaction PostgreSQL verrouillante + contrainte GiST `EXCLUDE`.
3. Dans la **Session A (Alice)**, cliquer sur **`Confirm reservation`**. Alice est redirigée vers `/confirmation` avec `RES-2026-...`.
4. Dans la **Session B (Bob)** — **sans rafraîchir la page** — cliquer maintenant sur **`Confirm reservation`** pour prouver la protection backend contre la condition de course (TOCTOU) !
5. Montrer ensuite dans la Session B qu'en changeant un créneau ou en rechargeant le calendrier (`F5`), les jours `J+15`..`J+17` apparaissent désormais en rouge/partiel et la boîte **`UnavailableAlternatives`** propose automatiquement la prochaine plage libre (scan sur 90 jours) et jusqu'à `6` véhicules similaires libres.
6. *(Restauration de disponibilité)* : Dans la Session A (Alice), annuler sa réservation (`PATCH .../cancel`), puis dans la Session B recharger ou re-cliquer sur `J+15` → `J+17` : le créneau redevient vert et réservable !
**Expected result:** Session A réussit (`201 Created`). Session B obtient un refus net HTTP `409 Conflict` lors de la soumission (zéro double réservation possible), puis après actualisation voit le blocage et les alternatives, puis la restauration immédiate après annulation.
**Professor explanation:** "Let's test real concurrency with two browser sessions booking the exact same physical car at the exact same dates. Once Session A confirms, Session B's stale button click is blocked server-side with a 409 Conflict thanks to PostgreSQL row-level locking (`FOR UPDATE SKIP LOCKED`) and a database GiST exclusion constraint—even without relying on WebSockets. And when Session A cancels, availability is restored immediately."
**Technical explanation:** `ReservationsService.createReservation` verrouille le véhicule (`FOR UPDATE OF v SKIP LOCKED`) puis insère dans `reservations`, protégée au niveau moteur PostgreSQL par `EXCLUDE USING gist (vehicle_id WITH =, tstzrange(pickup_at, return_at, '[)') WITH &&) WHERE (status IN ('pending','awaiting_payment','confirmed','converted','active_rental'))` (`23P01` traduit en `ConflictException`). Les alternatives proviennent de `AvailabilityService.getAlternatives` (`90` jours, `6` véhicules).
**Verification:** Rejouer `npx vitest run --config ./vitest.config.e2e.ts test/availability.e2e-spec.ts` si le professeur veut voir deux requêtes lancées en parallèle à la milliseconde près (`garantit au niveau base deux insertions concurrentes`).
**Alternative scenario:** Simuler le maintien pendant un bloc technique Admin (`DEMO-028`) à la place de la Session A : Session B est également bloquée car `vehicle_unavailability` participe au même calcul de disponibilité.
**Estimated duration:** 3 min 30
**Recovery procedure:** S'assurer que la réservation de test A a bien été annulée à l'étape 6 (et sinon l'annuler dans `/admin/reservations`).
**Statut de vérification:** `[TESTÉ — AUTOMATISÉ]` (`availability.e2e-spec.ts`, `realtime-availability.spec.ts`)

---

## 4. Scénarios alternatifs, validations et cas d'erreur (`DEMO-055` à `DEMO-062`)

### DEMO-055
**Scenario ID:** DEMO-055
**Functionality:** Blocage d'un client dont l'e-mail n'est pas vérifié (`EMAIL_VERIFICATION_REQUIRED`)
**Objective:** Prouver que la vérification e-mail est appliquée côté serveur et accompagnée d'une modale de déblocage sans perte des dates saisies.
**Prerequisites:** Client C fictif (`demo.unverified@luxuar.local`) créé sur `/register` avec profil/permis éventuel mais **sans avoir cliqué sur le lien Mailpit**.
**Interface:** Navigateur (`/vehicles/[id]/reserve`) + Mailpit (`:8025`).
**Step-by-step actions:**
1. Connecter `demo.unverified@luxuar.local` sur `/login`.
2. Aller sur `/vehicles/[id]/reserve`, sélectionner des dates disponibles et remplir ou vérifier le profil.
3. Tenter de confirmer la réservation (`Confirm reservation`).
4. Observer l'ouverture automatique de la modale **`Verify your email address`** (déclenchée par HTTP `403 code: 'EMAIL_VERIFICATION_REQUIRED'`) et le bouton **`Resend verification email`** qui conserve les dates en `sessionStorage` (`booking-draft:${vehicleId}`).
**Expected result:** Refus HTTP `403` du backend (`ReservationsService`), ouverture de la modale UI avec possibilité de renvoi direct.
**Professor explanation:** "Unverified email accounts are strictly rejected by the backend with a 403 `EMAIL_VERIFICATION_REQUIRED` error. Our UI catches this cleanly, keeps the customer's selected dates saved in sessionStorage, and lets them resend a verification link in one click."
**Technical explanation:** `EmailVerifiedGuard` / contrôle dans `ReservationsService` + interception dans `vehicles/[id]/reserve/page.tsx` lignes 726–737 ouvrant `showEmailVerificationModal`.
**Verification:** Inspecter la réponse HTTP `403` dans l'onglet Réseau DevTools contenant `"code": "EMAIL_VERIFICATION_REQUIRED"`.
**Alternative scenario:** Client sans permis renseigné (`DEMO-056`) -> modale `Register your driving licence`.
**Estimated duration:** 1 min 30
**Recovery procedure:** Se déconnecter du compte non vérifié et revenir sur `demo.alice@luxuar.local`.
**Statut de vérification:** `[TESTÉ — AUTOMATISÉ]` (`auth.service.spec.ts`, `reservations.service.spec.ts`)

---

### DEMO-056
**Scenario ID:** DEMO-056
**Functionality:** Blocage d'un véhicule indisponible, en maintenance ou inactif
**Objective:** Démontrer qu'on ne peut pas réserver un véhicule hors service (`maintenance`/`inactive`) ni sur des créneaux déjà pris.
**Prerequisites:** Mettre temporairement un véhicule en `inactive` (`DEMO-023`) ou `maintenance` (`DEMO-029`), OU noter l'UUID d'un véhicule en maintenance.
**Interface:** Navigateur (`/vehicles/[id]/reserve`).
**Step-by-step actions:**
1. Passer un véhicule en `inactive` ou `maintenance` dans `/admin/vehicles` / `/admin/maintenance`.
2. Naviguer directement vers `/vehicles/<uuid-du-vehicule>/reserve` en copiant l'URL directe (contournement manuel du catalogue).
3. Observer que la page refuse la réservation (`Vehicle unavailable` / `This vehicle is not available in the collection`) ou que toutes les dates apparaissent indisponibles.
4. Tester aussi sur un véhicule actif dont un intervalle est bloqué : `AvailabilityCalendar` grise/rougit les jours et `UnavailableAlternatives` propose d'autres dates/véhicules.
**Expected result:** Impossibilité totale de soumettre une réservation sur un véhicule non actif ou en maintenance.
**Professor explanation:** "Even if a user bypasses the catalog and navigates directly to the booking URL of a vehicle in maintenance or inactive status, both the calendar and reservation endpoint enforce the block and suggest valid alternatives."
**Technical explanation:** `AvailabilityService` filtre `v.status = 'active'` et vérifie `vehicle_unavailability`. Testé dans `availability.e2e-spec.ts` (*refuse un véhicule inactif*, *bloque pendant une immobilisation technique*).
**Verification:** Remettre le véhicule en `active` à la fin du test : le calendrier redevient immédiatement vert.
**Alternative scenario:** N/A.
**Estimated duration:** 1 min 30
**Recovery procedure:** Repasser le véhicule testé en `active` dans `/admin/vehicles` ou clôturer sa maintenance.
**Statut de vérification:** `[TESTÉ — AUTOMATISÉ]` (`availability.e2e-spec.ts`)

---

### DEMO-057
**Scenario ID:** DEMO-057
**Functionality:** Validation de dates invalides, hors horaires agence, durée < 1j / > 365j ou permis expiré
**Objective:** Démontrer la rigueur des validations d'entrée côté API (`DTO` & règles métier) face aux cas invalides.
**Prerequisites:** Client connecté sur `/vehicles/[id]/reserve` (et optionnellement console DevTools pour test API direct).
**Interface:** Navigateur + Console DevTools (ou PowerShell `Invoke-RestMethod`).
**Step-by-step actions:**
1. Sur `/account/profile`, expliquer/montrer ce qui se passe si `licenseExpiresOn` est antérieure à la date de retour : l'étape 6 affiche `Licence expires before the return date` et désactive le bouton `Confirm`.
2. En PowerShell (ou DevTools `fetch`), envoyer un appel `POST /api/availability/check` avec des valeurs invalides :
   - `pickupAt` > `returnAt` (retour avant départ)
   - durée > 365 jours (`MAX_RENTAL_DAYS = 365`) ou < 24h (`MIN_RENTAL_DAYS = 1`)
   - heure en dehors des horaires de l'agence (ex. `03:00` du matin alors que `BUD-SHOWROOM` ouvre `09:00–18:00`)
   - lieu différent ou `deliveryMethod: 'DOOR_TO_DOOR'`.
3. Observer les codes HTTP `400 Bad Request` détaillés retournés par NestJS.
**Expected result:** Rejet systématique côté serveur avec messages explicites sans aucune corruption en base.
**Professor explanation:** "All booking constraints—chronological dates, 1 to 365 day duration bounds, agency opening hours, single-agency assignment, and driving licence validity through the return date—are strictly re-validated server-side."
**Technical explanation:** `AvailabilityService` (`SLOT_MINUTES=30`, `MIN_RENTAL_DAYS=1`, `MAX_RENTAL_DAYS=365`, vérification fuseau/horaires agence, rejet `DOOR_TO_DOOR`) + `ValidationPipe` global.
**Verification:** Aucun enregistrement créé en `delivery_quotes` ni `reservations`.
**Alternative scenario:** Envoyer un champ inconnu (`hackedPrice: 1`) dans le JSON vers `/api/reservations` : `forbidNonWhitelisted: true` rejette immédiatement en `400 property hackedPrice should not exist`.
**Estimated duration:** 2 min
**Recovery procedure:** Aucune.
**Statut de vérification:** `[TESTÉ — AUTOMATISÉ]` (`availability.e2e-spec.ts`, `reservations.service.spec.ts`)

---

### DEMO-058
**Scenario ID:** DEMO-058
**Functionality:** Rejet administratif d'une demande de réservation (`pending -> rejected`)
**Objective:** Montrer le parcours complet d'un refus par le concierge avec motif obligatoire et notification client.
**Prerequisites:** Une réservation `pending` dédiée au test de rejet.
**Interface:** Navigateur Admin (`/admin/reservations`) + Client (`/account/reservations`) + Mailpit (`:8025`).
**Step-by-step actions:**
1. Dans `/admin/reservations`, ouvrir le dossier d'une réservation `pending`.
2. Cliquer sur **`Reject`**, saisir la raison : `Driving licence verification requires manual renewal before high-power track model.` et cliquer sur `Confirm Rejection`.
3. Vérifier dans l'onglet Client `/account/reservations` que la réservation apparaît dans l'onglet **`Rejected`**, avec le badge `Declined`, le motif affiché sur `/reservations/[num]`, et le véhicule immédiatement libéré pour d'autres clients.
4. Montrer l'e-mail de refus reçu dans Mailpit.
**Expected result:** Transition `pending -> rejected`, véhicule débloqué instantanément (le statut `rejected` est exclu de l'index GiST des réservations actives), archivage auto si sans bloqueur.
**Professor explanation:** "When the concierge rejects a pending request, they must provide a clear reason, which is emailed to the customer and displayed on their dossier, while immediately releasing the vehicle's calendar dates."
**Technical explanation:** `ReservationsAdminService.rejectReservation` + contrainte GiST `WHERE status IN ('pending','awaiting_payment','confirmed','converted','active_rental')`.
**Verification:** Re-sélectionner les mêmes dates sur `/vehicles/[id]/reserve` : elles sont redevenues vertes (`available`).
**Alternative scenario:** Essayer de rejeter une réservation déjà `confirmed` : refus métier du backend (il faut passer par annulation/remboursement).
**Estimated duration:** 1 min 30
**Recovery procedure:** Aucune.
**Statut de vérification:** `[TESTÉ — AUTOMATISÉ]` (`reservations-admin.service.spec.ts`, `availability.e2e-spec.ts`)

---

### DEMO-059
**Scenario ID:** DEMO-059
**Functionality:** Annulation volontaire par le client (`pending / awaiting_payment / confirmed -> cancelled`)
**Objective:** Démontrer l'annulation côté client avant la date de retrait et la libération immédiate de la disponibilité.
**Prerequisites:** Une réservation active (`pending`, `awaiting_payment` ou `confirmed`) dont `pickupAt > now`.
**Interface:** Navigateur Client (`/account/reservations` ou `/reservations/[num]`).
**Step-by-step actions:**
1. Ouvrir `/account/reservations` sur une réservation annulable.
2. Cliquer sur **`Cancel Reservation`** et confirmer la modale danger `Yes, Cancel Reservation`.
3. Observer le passage dans la catégorie UI **`Rejected`** (label `Cancelled`), la libération des dates dans `/vehicles/[id]/reserve` et l'e-mail de confirmation d'annulation dans Mailpit.
**Expected result:** Statut `cancelled` en PostgreSQL, véhicule immédiatement réservable à nouveau, notification e-mail envoyée.
**Professor explanation:** "Customers can cancel eligible upcoming bookings prior to pickup. Note that in our customer portal UI, cancelled bookings are grouped cleanly under the Rejected & Inactive filter tab, while releasing the vehicle immediately."
**Technical explanation:** `PATCH /api/reservations/by-number/[num]/cancel` -> `ReservationsService.cancelReservation`. Le regroupement UI est documenté dans `frontend/src/lib/reservation-status.ts`.
**Verification:** Vérifier que les dates annulées repassent en vert sur le calendrier du véhicule.
**Alternative scenario:** Essayer d'annuler après l'heure de retrait (`pickupAt <= now`) : le bouton disparaît de l'UI et le backend rejette l'appel.
**Estimated duration:** 1 min 30
**Recovery procedure:** Recréer si nécessaire une réservation de test.
**Statut de vérification:** `[TESTÉ — AUTOMATISÉ]` (`reservations.service.spec.ts`, `availability.e2e-spec.ts`)

---

### DEMO-060
**Scenario ID:** DEMO-060
**Functionality:** Échec de paiement carte (carte refusée / validation format / expiration fenêtre 24h)
**Objective:** Démontrer la gestion sûre d'un paiement échoué sans confirmer indûment la réservation ni corrompre le grand livre.
**Prerequisites:** Réservation au statut `awaiting_payment`.
**Interface:** Navigateur Client (`/account/payments/[reservationNumber]`).
**Step-by-step actions:**
1. Sur `/account/payments/[num]`, tester d'abord une validation de format invalide (ex. numéro < 16 chiffres ou CVC < 3 chiffres) : message d'erreur immédiat côté client avant envoi.
2. Saisir ensuite une carte refusée / incorrecte (ex. `4000 0000 0000 0002` ou date expirée `01/20`) et soumettre.
3. Observer la bannière d'erreur rouge retournée par le backend / Stripe Test Mode : la réservation **reste** en `awaiting_payment` (non confirmée) et l'utilisateur peut immédiatement réessayer avec la carte de test `4242...`.
4. Expliquer aussi qu'à l'expiration de la fenêtre de 24h (`payment_deadline_at < now()`), le scheduler 30s (`expireOverdueAwaitingPayments`) bascule automatiquement la réservation en `cancelled_unpaid` / `expired` et libère le véhicule.
**Expected result:** Zéro passage à `confirmed` sur échec paiement, aucune écriture `payments` validée frauduleusement, possibilité de reprise de paiement tant que le délai de 24h court.
**Professor explanation:** "If a card fails validation or is declined, no ledger confirmation occurs and the reservation stays safely in awaiting payment so the client can retry before the 24-hour window automatically expires."
**Technical explanation:** `StripePaymentService` vérifie le résultat Stripe / validation test avant de démarrer la transaction de confirmation. L'expiration automatique `30s` est testée dans `stripe-auto-activate.spec.ts` / `stripe-booking-lifecycle.e2e-spec.ts`.
**Verification:** Rafraîchir `/reservations/[num]` après l'échec : le statut est toujours `awaiting_payment` et le compteur tourne encore.
**Alternative scenario:** Laisser expirer la deadline (ou utiliser `Cancel Unpaid` côté admin) -> libération du véhicule.
**Estimated duration:** 2 min
**Recovery procedure:** Cliquer sur `Quick Fill Test Card` si vous voulez ensuite finaliser ce paiement.
**Statut de vérification:** `[TESTÉ — AUTOMATISÉ]` (`stripe-booking-lifecycle.e2e-spec.ts`)

---

### DEMO-061
**Scenario ID:** DEMO-061
**Functionality:** Détection automatique des No-Show (`confirmed -> no_show` après délai de grâce)
**Objective:** Expliquer et prouver le traitement automatique des clients qui ne se présentent pas au showroom (`NoShowService`).
**Prerequisites:** Environnement backend démarré (scheduler `60s`) ou exécution de `no-show.service.spec.ts` / `availability.e2e-spec.ts`.
**Interface:** Terminal / Tests automatisés + Code (`backend/src/reservations/no-show.service.ts`) + Admin (`/admin/history`).
**Step-by-step actions:**
1. Expliquer la règle au professeur : pour toute réservation `confirmed` non retirée `120 minutes` (2 heures) après `pickup_at` (évalué dans le fuseau horaire exact de l'agence, ex. `Europe/Budapest`), le service **`NoShowService`** (exécuté toutes les **60 secondes**) la marque automatiquement `no_show`.
2. Montrer que ce passage à `no_show` libère immédiatement le véhicule pour le reste de la période (le statut `no_show` ne bloque plus la contrainte GiST) et envoie un e-mail d'avis au client + une alerte au tableau de bord admin.
3. Montrer le filtre **`No Show`** dans `/admin/history` et lancer en terminal : `cd backend; npx vitest run src/reservations/no-show.service.spec.ts` (`5 tests passed`).
**Expected result:** Passage automatique idempotent sans jamais marquer `no_show` une location déjà passée par check-in (`active_rental` / `converted`).
**Professor explanation:** "A background scheduler checks every 60 seconds using each agency's local timezone. If a confirmed customer fails to check in within the 120-minute grace window after pickup, the system marks the booking `no_show` and frees the vehicle."
**Technical explanation:** `NoShowService` (`@Cron` / interval `60 000 ms`, `graceMinutes = 120`) + validation d'idempotence et fuseau horaire dans `availability.e2e-spec.ts` (*automatically marks an overdue confirmed reservation no-show and releases its future block*).
**Verification:** Résultat vert de `no-show.service.spec.ts` et des tests E2E `availability.e2e-spec.ts`.
**Alternative scenario:** Si un check-in a déjà démarré la location, elle reste strictement protégée contre le scan `no_show`.
**Estimated duration:** 1 min 30
**Recovery procedure:** Aucune.
**Statut de vérification:** `[TESTÉ — AUTOMATISÉ]` (`no-show.service.spec.ts` + `availability.e2e-spec.ts`)

---

### DEMO-062
**Scenario ID:** DEMO-062
**Functionality:** Archivage automatique conditionnel (18 codes bloqueurs métier)
**Objective:** Montrer comment le système nettoie automatiquement les vues actives tout en interdisant strictement l'archivage dès qu'un risque financier ou opérationnel persiste.
**Prerequisites:** Backend ou Terminal pour exécuter `auto-archive.e2e-spec.ts` (PostgreSQL requis).
**Interface:** Terminal (`vitest`) + UI `/admin/reservations` (`Current` vs `Archived`).
**Step-by-step actions:**
1. Expliquer que toutes les **30 secondes**, `ReservationAutoArchiveService` inspecte les réservations terminales (`completed`, `cancelled`, `cancelled_unpaid`, `rejected`, `expired`, `no_show`).
2. Citer les verrous de sécurité : le service évalue **18 codes bloqueurs (`ArchiveBlockerCode`)** — il **refuse** d'archiver si une caution est encore `held`, s'il y a une location active, un retour non clôturé, une préparation véhicule en cours, une mission transport ou une demande de paiement agence en attente !
3. Lancer en terminal : `cd backend; npx vitest run --config ./vitest.config.e2e.ts test/auto-archive.e2e-spec.ts` (`11 tests passed`) pour prouver ces 18 gardes en direct.
**Expected result:** 11/11 tests réussis prouvant la règle zéro-perte comptable et l'idempotence des sweeps d'archivage.
**Professor explanation:** "Every 30 seconds, our auto-archive worker evaluates terminal bookings against 18 safety blocker checks—guaranteeing a booking is never archived while a deposit is held, a return is unresolved, or an audit check is pending."
**Technical explanation:** `backend/src/reservations/reservation-auto-archive.service.ts` + `test/auto-archive.e2e-spec.ts` (vérifié dans nos logs : test 8 vérifie tous les bloqueurs, test 10 prouve l'idempotence concurrente).
**Verification:** Affichage de `11 passed` dans la sortie Vitest.
**Alternative scenario:** Une réservation archivée automatiquement ou manuellement peut être restaurée à tout moment dans `/admin/reservations` (`DEMO-035`) et reste protégée contre une ré-archivage automatique.
**Estimated duration:** 1 min 30
**Recovery procedure:** Aucune.
**Statut de vérification:** `[TESTÉ — AUTOMATISÉ]` (`auto-archive.e2e-spec.ts`)
