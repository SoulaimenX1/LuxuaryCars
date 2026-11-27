# 02 — Inventaire Exhaustif des Fonctionnalités Implémentées

Cet inventaire recense **exclusivement** ce qui a été vérifié dans le code source (`backend/src/**`, `frontend/src/**`) et la base de données (`luxury_car_rental`), en distinguant clairement les fonctionnalités complètes de bout en bout et les capacités backend sans bouton dédié dans l'interface Web ou volontairement bridées par règle métier.

---

## 1. Interface Frontend (`frontend/src/app/` — 36 pages & proxy BFF)

### 1.1 Pages publiques (5 routes + 1 redirection legacy)
| Route | Composant principal | Fonctionnalités clés vérifiées |
| :--- | :--- | :--- |
| `/` | `app/page.tsx` | Page d'accueil éditoriale, recherche rapide par dates (`from`/`to`), barre des marques de la flotte (`FleetBrandsStrip`), mise en avant dynamique, liens vers le catalogue |
| `/vehicles` | `app/vehicles/page.tsx` | Catalogue interactif de la flotte (`59` véhicules en base) : filtre par dates disponibles (`/api/vehicles/available`), recherche texte, filtre par catégorie, marque, tri (prix croissant/décroissant, année, nom), aperçu rapide (`VehicleQuickViewModal`), toggle Favoris |
| `/vehicles/[id]` | `app/vehicles/[id]/page.tsx` | Fiche détaillée d'un véhicule physique : galerie photos multi-images, spécifications complètes, agence attribuée + horaires (`rental_locations`), avis clients vérifiés et notes éditoriales, bouton « Reserve this vehicle », bouton Favoris |
| `/vehicles/[id]/reserve` | `app/vehicles/[id]/reserve/page.tsx` | Parcours unifié de réservation en **8 étapes** : (1) résumé véhicule, (2) calendrier mensuel couleur (`available`/`partial`/`unavailable`/`past`) + alternatives si indisponible (`UnavailableAlternatives`), (3) sélection créneaux 30 min selon horaires agence, (4) extras (`premium_extras`), (5) code promo (`premium_promotions`), (6) vérification permis client, (7) devis autoritaire dynamique (`BookingPriceSummary`), (8) revue et création + modales blocage e-mail non vérifié / permis manquant |
| `/contact` | `app/contact/page.tsx` | Page d'information concierge et coordonnées issues des paramètres plateforme (`platform_settings`) |
| `/reservations/new` | `app/reservations/new/page.tsx` | Redirection côté serveur conservant `vehicleId`, `pickupDate`, `returnDate` vers `/vehicles/[id]/reserve` |

### 1.2 Authentification & Sécurité utilisateur (6 routes)
| Route | Fonctionnalités clés |
| :--- | :--- |
| `/register` | Inscription client (prénom, nom, e-mail, téléphone optionnel, mot de passe $\ge 12$ caractères avec confirmation), protection anti-énumération |
| `/verify-email` | Confirmation automatique via `?token=...` en URL (`POST /api/auth/verify-email/confirm`), compte à rebours de redirection (`4s`), formulaire de renvoi manuel (`POST /api/auth/verify-email/request`) avec compteur `Retry-After` en cas de `429` |
| `/login` | Connexion e-mail/mot de passe, connexion biométrique sans mot de passe par Passkey WebAuthn (`startAuthentication`), gestion du `preAuthToken` Admin redirigé vers `/mfa/verify`, redirection sécurisée (`sanitizeRedirectPath`) |
| `/forgot-password` & `/reset-password` | Demande de réinitialisation par e-mail + confirmation avec nouveau mot de passe $\ge 12$ caractères |
| `/mfa/verify` | Portail Zero-Trust Admin post-mot de passe : défi `POST /api/auth/mfa/challenge`, vérification Passkey (`method: 'passkey'`), code de récupération d'urgence `XXXX-XXXX-XXXX-XXXX` (`method: 'recovery'`), mode lecture seule (`Skip for now — View dashboard only`), enrôlement par token initial (`setupRequired`) avec affichage unique des 10 codes (Copie + Téléchargement `.txt`) |

### 1.3 Espace Client authentifié (10 routes)
| Route | Fonctionnalités clés |
| :--- | :--- |
| `/account` | Tableau de bord client : KPIs temps réel, statut du permis, prochaine réservation, location active en cours |
| `/account/profile` | Consultation, création et édition du profil & permis de conduire (`dateOfBirth`, adresse, `licenseNumber`, `licenseCountry`, `licenseIssuedOn`, `licenseExpiresOn`), gestion des Passkeys biométriques client (`PasskeyManager variant="customer"`) |
| `/account/reservations` | Liste des réservations classée dans les **6 catégories UI** (`Pending Approval`, `Awaiting Payment`, `Confirmed`, `Active Rental`, `Completed`, `Rejected`), recherche, tri, stepper 5 étapes, bouton `Showroom Check-In Pass` (PIN 8 chiffres), modale Contrat, annulation (`PATCH .../cancel`), lien Dossier / Paiement |
| `/reservations/[reservationNumber]/confirmation` | Accusé de réception officiel post-création lisant PostgreSQL |
| `/reservations/[reservationNumber]` | Dossier détaillé d'une réservation : tracker 5 étapes, compte à rebours 24h en `awaiting_payment`, accès direct au portail de paiement, détail remboursement/rétention de caution |
| `/account/payments` | Portefeuille financier client : montants payés, restants dus, statuts dépôts |
| `/account/payments/[reservationNumber]` | Portail de paiement double : **Option A** formulaire carte intégré (`confirm-card-payment` avec bouton *Quick Fill Test Card* `4242...` + lien *Stripe Hosted Checkout* `/checkout`) et **Option B** demande de paiement en agence (`agency-payment/request`), bannière statut attente/rejet agence, historique paiements & téléchargement reçu PDF |
| `/account/rentals` | Suivi des locations actives, en retard et passées (`GET /api/rentals/me`), inspection de remise extensible (kilométrage, carburant %, état), extensions, contrat & facture PDF |
| `/account/premium` | Collection privée : statut fidélité (`MEMBER`/`SILVER`/`GOLD`/`PLATINUM` — reconnu à titre informatif), véhicules favoris, soumission d'avis véhicule + service après clôture |
| `/notifications` | Centre de notifications temps réel via **SSE (`EventSource`)** + repli polling 60s, onglets par catégorie (`All`, `Unread`, `Bookings`, `Rentals`, `Payments`, `Security`, `Fleet`, `Fleet news archive`), recherche, export CSV, archivage groupé, panneau Préférences |

### 1.4 Console d'Administration (14 pages sous `/admin/*` + `AdminStepUpProvider`)
1. `/admin` : **Dashboard** (fenêtres `7D`/`30D`/`90D`, statut Moteur de Prix, 6 KPIs, graphe SVG interactif CA/Réservations, répartition par statut, Top véhicules, Risques & Actions, export CSV).
2. `/admin/vehicles` : **Fleet management** en 4 onglets (*Fleet* liste/grille/filtre/statuts/retrait, *Media Studio* upload photo couverture/galerie $\le 8\text{ Mo}$ + logo marque, *Public Catalogue* aperçu avec tiroir édition prix inline & publication, *Atelier Forms* gestion complète Marques/Catégories/Modèles/Véhicules).
3. `/admin/availability` : **Availability calendar** (grille mensuelle par véhicule + blocages manuels de maintenance créer/modifier/libérer vers archive).
4. `/admin/maintenance` : **Maintenance** en 3 onglets (*Active*, *Legacy Review*, *History*), démarrage maintenance manuelle/urgence (détection conflits réservations), clôture avec double case sécurité obligatoire, et panneau d'alertes **Maintenance Prédictive**.
5. `/admin/customers` : **Customers CRM** (liste filtrable par statut/vérification/tri, dossier client 4 onglets *Overview*, *Licence*, *Reservations*, *Activity*, actions *Suspend* / *Reactivate*).
6. `/admin/reservations` : **Reservations** (KPIs cliquables par statut + filtre Archive/Courant/Tous, recherche/tri, export CSV, tiroir latéral Dossier avec `Approve`, `Reject` + raison, `Cancel Unpaid`, `Edit Dates/Vehicle` avec prévisualisation prix/dispo obligatoire en 2 étapes, `Archive`/`Restore`/`Delete`, panneau financier embarqué `ReservationFinancePanel`).
7. `/admin/finance` : **Payments & Revenue** en 4 onglets (*Agency Requests* Approve Cash/Card/Wire ou Reject, *Transactions Ledger*, *Receipts & Invoices* téléchargement PDF, *Payment History* + export CSV).
8. `/admin/rentals` : **Active rentals** (sync bouton `Auto-Activate Due Rentals`, KPIs, filtres Actives/Retard/Retournées/Clôturées, téléchargement Contrat PDF).
9. `/admin/returns` : **Returns & deposits** (file des locations `active_rental`/`converted`, filtres Overdue/Due Today, modale règlement caution **Full Refund / Partial Refund / Zero Refund** + `excessDamageAmount` + notes via `action: 'return_refund'`).
10. `/admin/history` : **History & Logs** en 2 sections (*Terminal Reservations* + *System Audit Logs* filtrables par entité/recherche).
11. `/admin/pricing` : **Pricing & Intelligence** (Master switch Dynamic Pricing On/Off avec modal confirmation MFA, liste des règles scopées actives + Rollback + Audit log, KPIs Prévision de demande, graphe Forecast SVG, cartes Recommandations avec tiroir Simulateur d'élasticité + Apply/Dismiss).
12. `/admin/notifications` : **Notifications** (`NotificationCenter variant="admin"` SSE).
13. `/admin/security` : **Security & Passkeys** (badge état `Verified · MM:SS` / `Read-only` / `Setup required`, bouton Lock/Verify, `PasskeyManager variant="admin"` avec régénération des 10 codes protégée par Passkey $\le 120\text{ s}$, `AdminSecurityActivity` filtrable).
14. `/admin/settings` : **Platform settings** (`13` paramètres configurables : fenêtre paiement 24h, TVA %, âges min Supercar/Hypercar, années permis, jours rétention caution, horaires showroom, contacts concierge, devise de base, `strictLicenceVerification`, `predictiveAnalyticsEnabled`).

### 1.5 Fonctionnalités transversales UI (`components/`)
- **Thème Clair / Sombre (`theme-toggle.tsx`)** avec classe `.dark` / `data-theme`, persistance `localStorage` + attribut `suppressHydrationWarning`.
- **Convertisseur Multi-Devises (`currency-provider.tsx`)** : affichage EUR / USD / GBP / CHF via `/api/currency-rates` (la facturation PostgreSQL & Stripe reste en EUR).
- **Zero-Trust Step-Up Automatique (`AdminStepUpProvider.tsx`)** : intercepte globalement `window.fetch` sur `/api/admin/*`, capture tout HTTP `403 ADMIN_MFA_STEP_UP_REQUIRED` ou `FRESH_PASSKEY_REQUIRED`, ouvre la modale biométrique/récupération et rejoue automatiquement la mutation après validation.

---

## 2. Architecture Backend (`backend/src/` — 17 modules domaine)

| Module | Contrôleur(s) | Rôle & mécanismes notables |
| :--- | :--- | :--- |
| `AuthModule` | `AuthController`, `MfaController`, `PasskeysController` | Argon2id (min 12 car.), timing equalization (~45ms), tokens e-mail (max 300s) & reset (3600s), JWT Access/Refresh + rotation & révocation anti-réutilisation, Rate Limit multi-axes, WebAuthn SimpleWebAuthn v13, 3 états Admin MFA |
| `UsersModule` | Via Auth / Profiles | Persistance utilisateurs, rôles (`customer`, `staff`, `admin`), statuts (`active`, `suspended`), sessions & tokens |
| `CustomerProfilesModule` & `ProfileModule` | `CustomerProfilesController`, `ProfileController` | Profil conducteur, permis de conduire, validation date de naissance & expiration du permis |
| `VehiclesModule` | `VehiclesController` | CRUD marques (+ logos), catégories, modèles, véhicules physiques (`active`, `inactive`, `maintenance`, `retired`), galerie & photos (max 8 Mo), maintenance manuelle |
| `LocationsModule` & `VehicleMovementsModule` | `LocationsController`, `VehicleMovementsController` | `10` agences, affectation mono-agence par véhicule, historique mouvements entre agences |
| `ZonesModule` & `DeliveryModule` | `DeliveryController` | Zones de service (`service_zones`) & calculateur devis `POST /booking/quotes` *(mode Door-to-Door bridé à la réservation finale)* |
| `AvailabilityModule` | `AvailabilityController` | Calendrier mensuel (`SLOT_MINUTES=30`), vérification d'intervalle strict, proposition prochaine plage libre + 6 véhicules similaires (scan 90 jours) |
| `ReservationsModule` | `ReservationsController`, `ReservationsAdminController` | Cycle 11 statuts, concurrence PostgreSQL (`FOR UPDATE OF v SKIP LOCKED` + GiST `23P01`), édition avec preview/apply, archive manuelle, code check-in 8 chiffres (5 essais + cooldown 60s), `NoShowService` (60s), `ReservationAutoArchiveService` (30s, 18 codes bloqueurs) |
| `RentalsModule` | `RentalsController`, `RentalsCustomerController` | Contrat de location, check-in agence PIN + inspection départ + max 5 photos privées (`5 Mo`), extension de durée, isolement agence staff |
| `ReturnsModule` | `ReturnsController` | Politique frais (`rental_fee_policy`), inspection retour, préparation véhicule, libération, clôture conditionnelle (solde + facture + caution soldée) |
| `PricingModule` | `AdminPricingController` & `DynamicPricingService` | Toggle maître DB, moteur 4 facteurs + plafond `[0.75, 1.45]` + remise durée, règles scopées avec garde-fou $\pm 50\%$ (`€50–€50 000`) & rollback |
| `PremiumModule` | `PremiumController`, `PremiumAdminController` | Favoris, fidélité (`MEMBER`/`SILVER`/`GOLD`/`PLATINUM`), avis vérifiés post-location, devis `/premium/quote`, CRUD options & promos |
| `DashboardModule` | `DashboardController` | KPIs, BI financière/utilisation, `FleetMaintenanceIntelligenceService` (seuils déterministes), `PricingDemandIntelligenceService` (EWMA, OLS, Bayésien empirique $k=3$, élasticité), `OperationsRiskMonitorService` (alertes & remédiation) |
| `FinanceModule` | `FinanceController`, `StripeController`, `AgencyPaymentController` | Stripe Checkout + webhook `stripe_processed_events` + paiement carte intégré + mode agence Cash/POS/Wire + double circuit retour + ledger `payments` + génération PDFKit (Contrat, Facture, Reçu) + CRON 30s auto-activate & expiration impayés |
| `NotificationsModule` | `NotificationsController`, `InboxController`, `AdminCommunicationsController` | Boîte privée + SSE stream (ping 25s), `EmailOutboxService` chiffré AES-256-GCM + rédaction post-envoi + worker 30s vers Mailpit, scanner rappels 15 min (permis 30j + 48h/24h/2h) |
| `AdminCustomersModule`, `AdminSecurityModule`, `SettingsModule` | Contrôleurs respectifs | CRM clients, vue sécurité + audit logs expurgés (`[REDACTED_CONFIDENTIAL]`) + statut TLS PostgreSQL (`pg_stat_ssl`), configuration plateforme |

---

## 3. Écarts critiques entre Backend et UI (à maîtriser pour le jury)

| Domaine | Ce qui existe en Backend / API | Ce qui est câblé dans l'UI Frontend | Impact pour votre démonstration |
| :--- | :--- | :--- | :--- |
| **Remise & Retour Véhicule (`Path A` vs `Path B`)** | **Path A** : `POST /rentals/admin/start` (PIN 8 chiffres + inspection départ → `converted`) et `POST /returns/admin/:id/return` / `release` / `close` + `/returns/admin/policy` ; **Path B** : `PATCH /reservations/admin/...` (`handover` / `return_refund`) + auto-activation | `/account/reservations` génère bien le PIN (`check-in-code`). Côté Admin, `/admin/rentals` n'expose pas de modale « Saisir PIN client », utilisant `/auto-activate`, et `/admin/returns` appelle uniquement `return_refund` (**Path B**). Les routes `/rentals/admin/start`, `/returns/admin/*` et `/admin/operations/rentals` existent en proxy BFF/API. | Démontrez l'UI normale via Path B (`Auto-Activate` + `/admin/returns`), et expliquez (ou testez via PowerShell / `returns.e2e-spec.ts`) l'existence du circuit d'inspection détaillé Path A. |
| **Livraison « Door-to-Door » & Multi-agences** | Tables `service_zones`, `delivery_pricing_rules`, `POST /booking/quotes`, `ZonesService` | Supprimée de l'UI `/vehicles/[id]/reserve` ; le backend rejette explicitement `DOOR_TO_DOOR` ou un lieu différent de l'agence attribuée au véhicule. | Expliquez clairement qu'il s'agit d'un durcissement métier délibéré (mono-agence stricte par véhicule physique). |
| **Outbox Admin E-mails (`/admin/communications`)** | `AdminCommunicationsController` + 4 routes BFF `/api/admin/communications/*` existent | Aucun lien de navigation dans `/admin/notifications` ne rend actuellement de tableau outbox (l'onglet Admin rend `NotificationCenter`). | Pour démontrer l'outbox e-mail en direct, utilisez **Mailpit (`:8025`)** + la table SQL `customer_email_outbox` (ou un `curl`/Invoke-RestMethod vers `/api/admin/communications/outbox`). |
| **Operations Risk Actions (`/admin/dashboard/operations-risk`)** | `OperationsRiskMonitorService` + 5 routes BFF `/api/admin/dashboard/operations-risk/*` | Le Dashboard affiche `operationalHighlights` en lecture/navigation, sans bouton direct d'appel aux actions `/actions/cancel-expired`, `/resolve`, etc. | Démontré par le test unitaire `operations-risk-monitor.spec.ts` (`15` tests) et disponible en API. |
| **Toggle `emailEnabled` dans Préférences Notifications** | `PATCH /notifications/inbox/preferences` lève `400 Email delivery is not configured` si `emailEnabled: true` | `NotificationCenter` force `emailEnabled: false` lors de l'enregistrement des préférences. | Montrez que les préférences modulent uniquement les catégories in-app, tandis que l'outbox SMTP transactionnel reste actif pour tous les événements critiques. |
