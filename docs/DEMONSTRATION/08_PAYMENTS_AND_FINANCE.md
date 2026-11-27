# 08 — Scénarios de Démonstration : Paiements & Opérations Financières

Ce document couvre de bout en bout la **Partie 8** (Stripe Test Mode, échecs de paiement, webhooks idempotents, encaissements manuels en agence, cautions, remboursements, grand livre & génération PDFKit) : scénarios **`DEMO-086` à `DEMO-092`**.

> [!NOTE]
> Tous les flux ci-dessous fonctionnent **exclusivement en Stripe Test Mode** (`STRIPE_TEST_MODE=true`) et n'engagent aucun prélèvement bancaire réel.

---

### DEMO-086
**Scenario ID:** DEMO-086
**Functionality:** Paiement en ligne carte Test Mode & Option Stripe Hosted Checkout
**Objective:** Démontrer le règlement complet (location + dépôt de garantie) depuis `/account/payments/[reservationNumber]` avec confirmation transactionnelle.
**Prerequisites:** Réservation `RES-2026-XXXXXX` au statut `awaiting_payment` (ex. `RES-2026-000002`).
**Interface:** Navigateur Client (`/account/payments/RES-2026-XXXXXX`) + Console Finance (`/admin/finance`).
**Step-by-step actions:**
1. Ouvrir `http://localhost:3000/account/payments/RES-2026-XXXXXX`.
2. Vérifier le décompte 24h restant, la décomposition claire **Total Location** + **Caution Séquestre** = `Total Due`, et les deux modes (*Pay Online by Card* vs *Pay at Agency*).
3. Dans **Option A (Carte intégrée)**, cliquer sur **`Quick Fill Test Card`** (`4242 4242 4242 4242`, `12/28`, `888`, `FR`, `75008`) et soumettre. *(Alternative : cliquer sur le bouton secondaire **Stripe Hosted Checkout** appelant `POST /api/reservations/by-number/:num/checkout` si `STRIPE_SECRET_KEY` `sk_test_...` est configurée).*
4. Constater l'affichage de la bannière de confirmation (`Payment confirmed successfully!`), la mise à jour instantanée du tableau **Payment History** sur la même page et le changement vers `confirmed`.
**Expected result:** Création de deux écritures distinctes (`rental_payment` et `deposit_payment`) dans `payments`, création de `security_deposits` (`status = 'held'`), génération d'une facture `invoices` et réception d'un reçu Mailpit.
**Professor explanation:** "Our payment portal separates rental charges from refundable security deposits and operates strictly in Stripe Test Mode. Whether paid via the embedded card form or Stripe Hosted Checkout, confirmation creates append-only ledger records and locks the escrow hold."
**Technical explanation:** `POST /api/finance/confirm-card-payment/:num` (`StripeController.confirmEmbeddedCardPayment` -> `StripePaymentService`). Si `STRIPE_SECRET_KEY` test réelle est configurée, Stripe Hosted Checkout passe par `/checkout` -> redirection `session.url` -> retour `?success=1`.
**Verification:** Dans `/admin/finance` -> `Transactions Ledger`, la transaction apparaît avec le badge `STRIPE_VERIFIED`.
**Alternative scenario:** Appeler `POST /finance/stripe/admin/simulate-payment/:num` (endpoint uniquement autorisé hors production `NODE_ENV !== 'production'` pour démonstrations/tests automatisés).
**Estimated duration:** 2 min 30
**Recovery procedure:** Aucune modification à annuler (écritures comptables immuables).
**Statut de vérification:** `[TESTÉ — AUTOMATISÉ]` (`stripe-booking-lifecycle.e2e-spec.ts`, `f18-finance.e2e-spec.ts`)

---

### DEMO-087
**Scenario ID:** DEMO-087
**Functionality:** Échec de paiement, Rejet carte & Expirations automatiques (`awaiting_payment -> cancelled_unpaid`)
**Objective:** Prouver qu'aucune anomalie financière n'est enregistrée lorsqu'un paiement échoue ou expire.
**Prerequisites:** Réservation `awaiting_payment`.
**Interface:** Navigateur (`/account/payments/[num]`) + Admin (`/admin/reservations`).
**Step-by-step actions:**
1. Saisir une carte invalide/refusée (ex. `4000 0000 0000 0002`, expiration `01/20`) : le système rejette avant de valider la réservation et garde le statut `awaiting_payment`.
2. Expliquer qu'en cas d'oubli du client après `24h` (`payment_deadline_at < now()`), le scheduler backend `30s` (`expireOverdueAwaitingPayments`) bascule automatiquement la réservation en `cancelled_unpaid` / `expired` et restitue le véhicule.
3. Montrer comment l'admin peut déclencher manuellement cette annulation depuis `/admin/reservations` avec **`Cancel Unpaid`** si le délai ou l'engagement est rompu.
**Expected result:** Intégrité totale du grand livre (`amountPaidEur = 0.00`, zéro fausse confirmation) et réouverture immédiate du véhicule sur le calendrier.
**Professor explanation:** "Failed or incomplete card attempts never corrupt the financial ledger: bookings remain awaiting payment for up to 24 hours, after which our 30-second background job automatically expires unpaid holds and frees the car."
**Technical explanation:** Validation côté `StripePaymentService` + timer 30s (`expireOverdueAwaitingPayments`). Prouvé dans `stripe-booking-lifecycle.e2e-spec.ts`.
**Verification:** Le compteur `collectedRevenueEur` sur `/admin` reste strictement inchangé après un échec de paiement.
**Alternative scenario:** N/A.
**Estimated duration:** 1 min 30
**Recovery procedure:** Cliquer sur `Quick Fill Test Card` si vous voulez payer cette réservation par la suite.
**Statut de vérification:** `[TESTÉ — AUTOMATISÉ]` (`stripe-booking-lifecycle.e2e-spec.ts`)

---

### DEMO-088
**Scenario ID:** DEMO-088
**Functionality:** Webhooks Stripe, vérification de signature & Idempotence (`stripe_processed_events`)
**Objective:** Prouver que les webhooks Stripe asynchrones ne peuvent jamais créditer deux fois la même réservation même si Stripe renvoie l'événement plusieurs fois.
**Prerequisites:** Terminal PowerShell (`stripe-booking-lifecycle.e2e-spec.ts`).
**Interface:** Terminal Vitest (`backend/`) + Code (`stripe-payment.service.ts`).
**Step-by-step actions:**
1. Expliquer l'architecture webhook (`POST /finance/stripe/webhook`) :
   - Validation cryptographique de l'en-tête `stripe-signature` via `STRIPE_WEBHOOK_SECRET` (ou validateur test local en mode sandbox).
   - Insertion atomique de l'identifiant d'événement (`event.id`) dans la table **`stripe_processed_events`** (`UNIQUE`) : si Stripe rejoue le même événement (`checkout.session.completed`, `charge.refunded`), le second appel est ignoré proprement (idempotence garantie).
2. Exécuter le test E2E HTTP complet sur PostgreSQL :
   `cd backend; npx vitest run --config ./vitest.config.e2e.ts test/stripe-booking-lifecycle.e2e-spec.ts` (`13 tests passed`).
**Expected result:** Passage des 13 tests E2E Stripe couvrant paiement, synchronisation de statut, rejeu webhook idempotent et non-collision avec paiement agence.
**Professor explanation:** "Stripe webhooks are verified cryptographically and deduplicated in PostgreSQL using the `stripe_processed_events` table, guaranteeing exact-once financial processing even under duplicate webhook retries."
**Technical explanation:** `StripeController.handleWebhook` + `StripePaymentService.handleWebhookEvent` + table `stripe_processed_events`.
**Verification:** Sortie `13 passed` de `stripe-booking-lifecycle.e2e-spec.ts` + inspection table `stripe_processed_events` en SQL (`DEMO-103`).
**Alternative scenario:** Envoi d'un webhook avec signature invalide -> rejet HTTP `400 Bad Request`.
**Estimated duration:** 1 min 30
**Recovery procedure:** Aucune.
**Statut de vérification:** `[TESTÉ — AUTOMATISÉ]` (`stripe-booking-lifecycle.e2e-spec.ts`)

---

### DEMO-089
**Scenario ID:** DEMO-089
**Functionality:** Paiement alternatif en Agence (Demande Client -> Approbation/Rejet Comptoir)
**Objective:** Démontrer le paiement physique au comptoir (Espèces, TPE carte physique ou Virement) encadré par double validation Client + Admin.
**Prerequisites:** Réservation `awaiting_payment`.
**Interface:** Client (`/account/payments/[num]`) + Admin (`/admin/finance`).
**Step-by-step actions:**
1. Côté Client (`/account/payments/[num]`), cliquer sur **`Option B — Pay at Agency`**, choisir l'agence et saisir une note (ex. `Arriving at 10:00 with corporate debit card`), puis cliquer sur **`Request Agency Payment`**.
2. Observer la bannière dorée **`Awaiting Agency Payment Approval`** (avec possibilité pour le client de basculer à tout moment vers **`Switch to Instant Card Payment →`** s'il change d'avis).
3. Côté Admin (`/admin/finance` -> onglet **`Agency Requests`**), montrer la demande entrante, cliquer sur **`Approve & Record Payment`**, attester le moyen réel (`Physical POS Card Terminal` / `Cash` / `Wire`) et valider.
4. *(Cas alternatif)* : montrer sur une autre demande l'action **`Reject`** avec motif obligatoire, qui laisse la réservation en `awaiting_payment` pour paiement carte.
**Expected result:** Passage en `confirmed` avec badge `MANUAL_VERIFIED` dans le grand livre (`payments.method = 'card'|'cash'|'bank_transfer'`), notifications SSE et e-mail envoyées.
**Professor explanation:** "Customers who prefer paying on arrival can submit an agency payment request. An administrator must physically attest receipt—by cash, POS terminal, or bank transfer—which logs a `MANUAL_VERIFIED` entry cleanly separated from Stripe revenue."
**Technical explanation:** `AgencyPaymentController` (`POST /finance/agency-payment/request/:num`, `/admin/agency-payments/:num/approve`, `/reject`) relié à `/admin/finance`.
**Verification:** Sur `/admin`, comparer les métriques `verifiedStripeRevenueEur` et `verifiedManualRevenueEur`.
**Alternative scenario:** Si le client paie finalement par Stripe pendant qu'une demande agence était en attente, un rejet ultérieur de la demande agence n'annule **jamais** le paiement Stripe déjà vérifié (`stripe-booking-lifecycle.e2e-spec.ts` test 6c).
**Estimated duration:** 2 min 30
**Recovery procedure:** Aucune.
**Statut de vérification:** `[TESTÉ — AUTOMATISÉ]` (`stripe-booking-lifecycle.e2e-spec.ts`)

---

### DEMO-090
**Scenario ID:** DEMO-090
**Functionality:** Dépôts de garantie (Escrow), Retenues pour dommages, Remboursements & Frais additionnels
**Objective:** Prouver la gestion complète de la caution séquestre et sa traçabilité financière lors du retour véhicule.
**Prerequisites:** Une location active (`active_rental` ou `converted`).
**Interface:** Admin (`/admin/returns` + `/admin/reservations` -> `ReservationFinancePanel`) + Client (`/reservations/[num]`).
**Step-by-step actions:**
1. Sur `/admin/returns`, ouvrir **`Confirm Return & Settle Deposit`**.
2. Montrer les 3 modes : **Full Refund** (restitution 100%), **Partial Refund** (ex. retenue `300 €` pour rayure pare-chocs + remboursement du solde) et **Zero Refund** (100% retenu + champ **`Excess Damage Amount €`** si les dégâts dépassent même la caution !).
3. Valider un remboursement partiel avec justification obligatoire (`Reason`) et notes d'inspection.
4. Ouvrir ensuite le grand livre `/admin/finance` (et le dossier client `/reservations/[num]`) pour constater les écritures de remboursement (`refund`), `depositRefundStatus = 'partially_refunded'`, `depositRetainedAmount`, et `stripeRefundId` (si payé via Stripe).
5. Montrer aussi dans `/admin/reservations` -> `ReservationFinancePanel` les formulaires administratifs permettant d'enregistrer un versement/remboursement externe attesté ou un encaissement de dépôt.
**Expected result:** Aucun écart arithmétique possible : `refunded + retained = depositAmount`, écriture de remboursement ajoutée dans `payments` sans jamais effacer les paiements d'origine.
**Professor explanation:** "Security deposits are held in escrow separately from rental revenue. At return, staff can process a full, partial, or zero refund with mandatory justification and excess damage tracking, recording linked refund rows in our append-only ledger."
**Technical explanation:** `StripePaymentService.processReturnAndDepositSettlement`, `FinanceService`, tables `security_deposits`, `payments`, `charges` (frais supplémentaires retard/carburant/km en Path A via `ReturnsService`).
**Verification:** Lancer `cd backend; npx vitest run --config ./vitest.config.e2e.ts test/f18-finance.e2e-spec.ts` (`14 tests passed`) et `test/finance.e2e-spec.ts` (`3 tests passed`).
**Alternative scenario:** En Path A (`ReturnsController`), un dossier ne peut jamais passer en `closed` tant que le solde location n'est pas à `0`, la facture émise et la caution soldée (`returns.e2e-spec.ts`).
**Estimated duration:** 2 min 30
**Recovery procedure:** Aucune.
**Statut de vérification:** `[TESTÉ — AUTOMATISÉ]` (`f18-finance.e2e-spec.ts`, `finance.e2e-spec.ts`, `returns.e2e-spec.ts`)

---

### DEMO-091
**Scenario ID:** DEMO-091
**Functionality:** Synchronisation financière & Calcul exact des revenus sur le Dashboard (`collectedRevenueEur` vs `depositsHeld`)
**Objective:** Prouver comment chaque paiement ou remboursement met à jour automatiquement les agrégats financiers du tableau de bord exécutif.
**Prerequisites:** Dashboard `/admin` + `/admin/finance`.
**Interface:** Navigateur (`/admin` et `/admin/finance`).
**Step-by-step actions:**
1. Relever avant un paiement/remboursement les chiffres de `/admin` : `Collected Revenue` et `Deposits Held`.
2. Exécuter un paiement (`DEMO-086`) ou un retour/remboursement (`DEMO-090`).
3. Revenir sur `/admin` et cliquer sur le bouton **`Refresh`** dans l'en-tête (`DashboardHeaderControls`) : montrer l'augmentation immédiate de `Collected Revenue` (uniquement la part location `rental_payment`, hors caution !) et la baisse de `Deposits Held` lors de la restitution d'une caution.
4. Montrer la ventilation `Verified Stripe Revenue` vs `Verified Manual Revenue` et `Pending Pipeline`.
**Expected result:** Séparation comptable exacte : la caution ne fausse jamais le chiffre d'affaires encaissé, et les réservations `pending`/`awaiting_payment` restent isolées dans `pendingPipelineEur`.
**Professor explanation:** "Every payment and deposit refund flows straight into our executive dashboard: rental payments update collected revenue—broken down by Stripe versus manual agency collections—while refundable deposits are tracked solely under held escrow."
**Technical explanation:** `DashboardIntelligenceService` agrège `payments` par `type` (`rental_payment`, `charge_payment`, `refund`, hors `is_synthetic_audit`) et `security_deposits` (`status = 'held'`).
**Verification:** La somme des factures/paiements `rental_payment` nets dans `/admin/finance` égale `collectedRevenueEur`.
**Alternative scenario:** Si un paiement est marqué `is_synthetic_audit = true` (anciens jeux de test), il est exclu des revenus réels affichés (`dashboard-intelligence.spec.ts`).
**Estimated duration:** 1 min 30
**Recovery procedure:** Aucune.
**Statut de vérification:** `[TESTÉ — AUTOMATISÉ]` (`dashboard-intelligence.spec.ts`) + `[VÉRIFIÉ — CODE & BASE LIVE]`

---

### DEMO-092
**Scenario ID:** DEMO-092
**Functionality:** Génération dynamique de Contrats, Factures et Reçus PDF (`PDFKit`)
**Objective:** Démontrer la génération côté backend de 3 vrais documents PDF officiels synchronisés avec la base de données.
**Prerequisites:** Une réservation confirmée ou clôturée (`RES-2026-000004` ou celle de la démo).
**Interface:** Client (`/account/payments`, `/account/rentals`) ou Admin (`/admin/finance` -> `Receipts & Invoices`, `/admin/rentals`).
**Step-by-step actions:**
1. Dans `/admin/finance` -> onglet **`Receipts & Invoices`** (ou depuis `/admin/rentals` / tiroir `/admin/reservations`), télécharger successivement :
   - Le **Contrat de location PDF** (`/finance/admin/:rentalId/documents/contract`)
   - La **Facture officielle PDF** (`/finance/admin/:rentalId/documents/invoice`)
   - Le **Reçu de paiement PDF** (`/finance/admin/payments/:paymentId/receipt`)
2. Ouvrir un PDF dans le navigateur pour montrer la typographie, le logo de la marque automobile, la ventilation HT/TVA (issue de `platform_settings.vat_rate_percentage`), les montants de caution et les numéros officiels (`RES-...`, `CTR-...`, `INV-...`).
3. Montrer aussi côté client (`/account/payments`) que le client peut télécharger ses propres documents (et est bloqué en `403`/`404` s'il demande l'ID d'un autre client).
**Expected result:** Fichiers PDF binaires générés dynamiquement par `PDFKit` avec en-têtes `Content-Type: application/pdf` et `Content-Disposition: attachment`.
**Professor explanation:** "Official PDF contracts, VAT invoices, and payment receipts are dynamically rendered server-side with PDFKit directly from PostgreSQL ledger records, complete with brand logos and customer authorization checks."
**Technical explanation:** `backend/src/finance/finance-documents.ts` + `FinanceController` + `app/api/admin/operations/[...segments]/route.ts`. Testé par `luxury-pdf.spec.ts` (`12 tests passed`).
**Verification:** Lancer `cd backend; npx vitest run src/finance/luxury-pdf.spec.ts` montrant la génération réelle des buffers PDF `%PDF-`.
**Alternative scenario:** Essayer de télécharger une facture client en étant un autre client -> rejet sécurité par filtrage `customer_id`.
**Estimated duration:** 2 min
**Recovery procedure:** Fermer les onglets PDF ouverts.
**Statut de vérification:** `[TESTÉ — AUTOMATISÉ]` (`luxury-pdf.spec.ts`)
