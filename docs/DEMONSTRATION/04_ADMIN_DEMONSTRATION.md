# 04 — Scénarios de Démonstration : Console d'Administration (14 Modules)

Ce document couvre l'inspection et la démonstration systématique des **14 sections** de la console d'administration (`/admin` à `/admin/settings`), sans omettre les sous-onglets, filtres, tris, modales, exports CSV et protections Zero-Trust MFA : scénarios **`DEMO-022` à `DEMO-046`**.

> [!IMPORTANT]
> **Rappel Zero-Trust :** En session Admin, les lectures (`GET`) fonctionnent en mode `ADMIN_READ_ONLY`, tandis que **toute mutation** (`POST`, `PATCH`, `PUT`, `DELETE`) exige une élévation active (`ADMIN_VERIFIED`, durée 30 minutes / 1800s). Si vous êtes en lecture seule lors d'une action, `AdminStepUpProvider` ouvrira automatiquement la modale Passkey / Code de récupération puis rejouera votre action !

---

## Module 01 — Dashboard & KPIs Exécutifs (`DEMO-022`)

### DEMO-022
**Scenario ID:** DEMO-022
**Functionality:** Tableau de bord exécutif, fenêtres temporelles, graphique CA & KPIs
**Objective:** Montrer la vue de pilotage temps réel (flotte, revenus collectés Stripe vs Manuel, pipeline en attente, taux de conversion et d'utilisation, points d'alerte).
**Prerequisites:** Connecté en Admin (`demo.admin@luxuar.local`).
**Interface:** Navigateur sur `http://localhost:3000/admin`.
**Step-by-step actions:**
1. Ouvrir `/admin`. Observer l'en-tête *MAISON EXECUTIVE CONSOLE* et l'agence phare affichée.
2. Cliquer sur les sélecteurs de période **`7D`**, **`30D`** et **`90D`** (`DashboardHeaderControls`) pour recharger les indicateurs et leurs variations vs période précédente (`revenueDelta`, `bookingsDelta`).
3. Survoler les points du graphique SVG (`DashboardTelemetryChart`) pour lire l'infobulle exacte par jour/période (nombre de réservations + EUR encaissés).
4. Montrer les cartes KPIs (`FLEET`, `COLLECTED REVENUE`, `RESERVATIONS`, `DEPOSITS HELD`, `UTILIZATION`) et les barres de distribution des statuts.
5. Inspecter la carte **Risk & Actions** (`operationalHighlights`) en bas à droite et cliquer sur le bouton **`Export CSV`** (export des réservations à venir).
**Expected result:** Mise à jour dynamique des KPIs selon `days=7|30|90`, rendu net du graphe SVG, téléchargement d'un fichier `luxecars-upcoming-bookings-*.csv`.
**Professor explanation:** "This is the Executive Console. Administrators switch between 7, 30, and 90-day telemetry windows to monitor collected Stripe versus manual revenue, escrow deposits held, fleet utilization, and operational priorities, with one-click CSV exports."
**Technical explanation:** `frontend/src/app/admin/page.tsx` (Server Component) interroge en parallèle `/dashboard/admin`, `/dashboard/admin/intelligence?days=...` (`DashboardIntelligenceService`) et `/admin/pricing/status` (`DynamicPricingService`).
**Verification:** Comparer les chiffres `Active` vs `Total` de la carte `FLEET` avec `SELECT status, count(*) FROM vehicles GROUP BY status`.
**Alternative scenario:** Si une agrégation BI échouait, une bannière dégradée non bloquante (`Telemetry offline · baseline counts only`) s'affiche tout en conservant les compteurs de base.
**Estimated duration:** 2 min
**Recovery procedure:** Cliquer sur `30D` pour revenir à la fenêtre par défaut.
**Statut de vérification:** `[TESTÉ — AUTOMATISÉ]` (`dashboard-intelligence.spec.ts`) + `[VÉRIFIÉ — CODE & BASE LIVE]`

---

## Module 02 — Gestion de la Flotte (`DEMO-023` à `DEMO-027`)

### DEMO-023
**Scenario ID:** DEMO-023
**Functionality:** Onglet Fleet — Vue Liste/Grille, filtres, recherche, changement de statut & CSV
**Objective:** Montrer la gestion opérationnelle des `59` véhicules physiques de la flotte.
**Prerequisites:** Sur `http://localhost:3000/admin/vehicles`, onglet **`Fleet`** actif.
**Interface:** Navigateur (`/admin/vehicles`).
**Step-by-step actions:**
1. Montrer les KPIs cliquables en haut de l'onglet `Fleet` (`Total Vehicles`, `Active`, `Inactive`, `Maintenance`, `Retired`). Cliquer sur `Active` puis revenir à `All`.
2. Utiliser la recherche texte (par marque, modèle, plaque `LC-0026` ou VIN) et les sélecteurs de filtre (Catégorie, Marque, Agence).
3. Basculer entre la vue **Liste** et la vue **Grille** (`List` / `LayoutGrid`).
4. Cliquer sur le menu/inspecteur d'un véhicule pour changer son statut (`active` <-> `inactive`, ex. `Suspend / Make Inactive`) ou ouvrir son dossier complet.
5. Cliquer sur `Export CSV` pour montrer l'export instantané de l'inventaire filtré.
**Expected result:** Filtrage multi-critères immédiat, pagination côté interface et mise à jour persistée en base après élévation MFA.
**Professor explanation:** "In Fleet Management, admins filter all physical vehicles by status, brand, category, or agency, toggle between grid and table layouts, update operational availability status, and export fleet inventories."
**Technical explanation:** `frontend/src/app/admin/vehicles/page.tsx` charge `GET /api/admin/vehicles` (`VehiclesController.getAdminOverview`) et `GET /api/admin/vehicles?maintenanceOverview=1`. Les mutations appellent `PATCH /api/admin/vehicles`.
**Verification:** Un véhicule passé en `inactive` disparaît immédiatement du catalogue public `/vehicles` et ne peut plus être réservé (`availability.e2e-spec.ts`).
**Alternative scenario:** Tenter de mettre en `inactive` ou `retired` un véhicule ayant une location active en cours : le backend bloque l'opération avec une erreur explicite.
**Estimated duration:** 2 min
**Recovery procedure:** Remettre le véhicule de test à son statut `active` d'origine.
**Statut de vérification:** `[TESTÉ — AUTOMATISÉ]` (`availability.e2e-spec.ts`) + `[VÉRIFIÉ — CODE & BASE LIVE]`

---

### DEMO-024
**Scenario ID:** DEMO-024
**Functionality:** Onglet Atelier Forms — Gestion des Marques, Logos, Catégories et Modèles
**Objective:** Démontrer la gestion complète de la taxonomie catalogue (`brands`, `categories`, `vehicle_models`) avec upload de logo de marque.
**Prerequisites:** Session Admin vérifiée MFA (le clic sur l'onglet **`Atelier Forms`** appelle `ensureVerified()`).
**Interface:** Navigateur (`/admin/vehicles` -> onglet `Atelier Forms`).
**Step-by-step actions:**
1. Cliquer sur l'onglet **`Atelier Forms`** (si non vérifié MFA, la modale Step-Up s'ouvre d'abord).
2. Dans la sous-barre taxonomie, passer successivement sur les sous-onglets **`Brands`**, **`Categories`** et **`Models`**.
3. Dans **`Brands`** -> *01 · Brand Registry* : saisir une marque fictive (ex. `Pagani Demo`) et cliquer sur `Add Brand`.
4. Dans la liste `Automotive Brands`, montrer les boutons d'upload/suppression de logo (`POST /api/admin/vehicles/brand-logo`) et le bouton de suppression (avec alerte cascade si des modèles existent).
5. Passer dans **`Categories`** (*Add Fleet Category*, ex. `Track Special`) puis dans **`Models`** (*Add Vehicle Model* : choisir marque + catégorie + nom de modèle + carrosserie).
**Expected result:** Création en base dans `brands`, `categories` et `vehicle_models`, immédiatement disponibles dans les menus déroulants du formulaire véhicule.
**Professor explanation:** "The Atelier Forms tab manages the entire vehicle taxonomy—brands with custom SVG/PNG logos, fleet categories, and vehicle models—enforcing referential integrity before allowing deletions."
**Technical explanation:** `CatalogManager` + formulaires dans `admin/vehicles/page.tsx` envoient `POST/DELETE` vers `/api/admin/vehicles` (`VehiclesController` -> `VehiclesService` + `brand-logos.storage.ts`).
**Verification:** Retrouver la marque et le modèle créés dans les listes de droite avec leur compteur mis à jour.
**Alternative scenario:** Tenter d'ajouter une marque déjà existante ou de moins de 2 caractères : validation HTML/DTO bloque et affiche l'erreur métier.
**Estimated duration:** 2 min
**Recovery procedure:** Cliquer sur l'icône poubelle (`Delete`) pour supprimer la catégorie/modèle/marque fictif créé pendant la démonstration.
**Statut de vérification:** `[TESTÉ — AUTOMATISÉ]` (`brand-logos.spec.ts`) + `[VÉRIFIÉ — CODE & BASE LIVE]`

---

### DEMO-025
**Scenario ID:** DEMO-025
**Functionality:** Onglet Atelier Forms — Création et modification d'un véhicule physique
**Objective:** Montrer la fiche d'immatriculation complète (VIN, plaque, spécifications techniques, agence d'attache, tarifs et description éditoriale).
**Prerequisites:** Dans `/admin/vehicles` -> **`Atelier Forms`** (sous le bloc taxonomie).
**Interface:** Navigateur (`/admin/vehicles` -> `Atelier Forms`).
**Step-by-step actions:**
1. Faire défiler vers les formulaires **Create Vehicle** (sections : *Vehicle Identity & Registration*, *Technical Specifications & Performance*, *Pricing, Deposit & Valuation*, *Operations, Editions & Editorial*, *Media & Asset Associations*).
2. Montrer les champs requis : Modèle, Plaque (`DEMO-999`), VIN (`17` caractères), Année, Couleur, Agence assignée (`BUD-SHOWROOM`), Kilométrage, Puissance (CV), 0–100 km/h, Vitesse max, Prix journalier (`€`), Caution (`€`).
3. Pour modifier un véhicule existant sans polluer le catalogue, utiliser le bloc **`Select Vehicle to Update`**, sélectionner un véhicule existant (ex. un exemplaire DB12) et modifier temporairement sa description ou son prix.
4. Enregistrer la modification puis observer la répercussion sur la liste `Fleet`.
**Expected result:** Création / mise à jour persistante en table `vehicles` avec liaison mono-agence (`location_id`) et génération automatique d'une annonce flotte éventuelle.
**Professor explanation:** "Administrators create or edit individual physical vehicles here, binding each chassis VIN and license plate to technical specs, pricing, security deposit, and one dedicated operational agency."
**Technical explanation:** `CreateVehicleDto` / `UpdateVehicleDto` via `/api/admin/vehicles` -> `VehiclesController.createVehicle` / `updateVehicle` (`VehiclesService`).
**Verification:** Vérifier sur la carte dans l'onglet `Fleet` ou sur `/vehicles` que les valeurs mises à jour s'affichent bien.
**Alternative scenario:** Saisir un `VIN` ou une plaque en doublon : PostgreSQL rejette via contrainte d'unicité et le backend retourne `409 Conflict` avec message clair.
**Estimated duration:** 2 min
**Recovery procedure:** Remettre la valeur d'origine du véhicule modifié via `Select Vehicle to Update`.
**Statut de vérification:** `[VÉRIFIÉ — CODE & BASE LIVE]`

---

### DEMO-026
**Scenario ID:** DEMO-026
**Functionality:** Onglet Media Studio — Photo de couverture, galerie multi-images (`<= 8 Mo`) & Lightbox
**Objective:** Démontrer l'upload binaire sécurisé d'images véhicules, la gestion de l'image principale et la suppression de médias.
**Prerequisites:** Session Admin vérifiée ; disposer d'une petite image `.jpg`/`.png`/`.webp` de test sur le PC.
**Interface:** Navigateur (`/admin/vehicles` -> onglet **`Media Studio`**).
**Step-by-step actions:**
1. Cliquer sur l'onglet **`Media Studio`**.
2. Montrer les statistiques DAM en haut (`Total Photos`, `Vehicles missing cover photo`).
3. Sélectionner un véhicule dans la grille Media Studio.
4. Cliquer sur `Upload Cover` (`/api/admin/vehicles/image`) ou `Add Gallery Photo` (`/api/admin/vehicles/gallery`) et sélectionner une image locale valide (`<= 8 Mo`).
5. Ouvrir la visionneuse **Lightbox**, définir une photo comme principale (`Set as Primary`) ou supprimer la photo de test ajoutée (`/api/admin/vehicles/media/[mediaId]`).
**Expected result:** Validation MIME/magic-bytes côté serveur, stockage dans le répertoire média + enregistrement en table `vehicle_images`, affichage immédiat sur la fiche publique.
**Professor explanation:** "The Media Studio manages high-resolution cover photos and multi-image galleries up to 8 MB per asset, validating image files on the server and updating the public showroom immediately."
**Technical explanation:** `admin/vehicles/media-handler.ts` transmet le `FormData` vers `VehiclesController` (`vehicles-images.storage.ts` & `vehicle-media.queries.ts`). Le maximum de `8 Mo` et la vérification d'extension/format sont testés dans `vehicle-media.spec.ts`.
**Verification:** Cliquer sur le bouton poubelle d'une image de test et constater sa disparition de la galerie.
**Alternative scenario:** Tenter d'uploader un fichier `.txt`/`.exe` renommé en `.jpg` ou dépassant 8 Mo : rejet immédiat côté backend (`400 Bad Request`).
**Estimated duration:** 1 min 30
**Recovery procedure:** Supprimer l'image de démo uploadée via l'icône corbeille dans `Media Studio`.
**Statut de vérification:** `[TESTÉ — AUTOMATISÉ]` (`vehicle-media.spec.ts`) + `[ANALYSÉ — MANUEL / UI NAVIGATEUR]`

---

### DEMO-027
**Scenario ID:** DEMO-027
**Functionality:** Onglet Public Catalogue & Tiroir d'édition rapide (`CatalogManageDrawer`)
**Objective:** Montrer la prévisualisation fidèle du catalogue client directement dans `/admin/vehicles` avec possibilité d'ajuster prix, caution et visibilité publication en 1 clic.
**Prerequisites:** Sur `/admin/vehicles` -> onglet **`Public Catalogue`**.
**Interface:** Navigateur (`/admin/vehicles` -> `Public Catalogue`).
**Step-by-step actions:**
1. Cliquer sur l'onglet **`Public Catalogue`** (`PublicCatalogView.tsx`).
2. Filtrer ou trier les véhicules visibles, ouvrir le menu d'actions (`...`) ou cliquer sur `Manage` sur une voiture.
3. Dans le tiroir **`CatalogManageDrawer`**, inspecter les raccourcis contextuels (`Availability`, `Maintenance`, `Open public page`).
4. Tester le bouton de bascule **`Publish / Unpublish`** (statut `active` <-> `inactive`) ou modifier rapidement `Daily Price (€)` et `Security Deposit (€)` puis cliquer sur `Save pricing`.
**Expected result:** Retour visuel immédiat dans le tiroir et répercussion instantanée sur `/vehicles`.
**Professor explanation:** "Public Catalogue provides a live preview of how the fleet appears to customers, equipped with a quick-manage drawer to toggle publication or update daily rates and deposits in place."
**Technical explanation:** `PublicCatalogView.tsx` et `CatalogManageDrawer.tsx` déclenchent `onSavePricing` et `onTogglePublish` vers `/api/admin/vehicles`.
**Verification:** Ouvrir le lien public dans un nouvel onglet pour confirmer le changement de tarif ou de publication.
**Alternative scenario:** Saisir un prix négatif ou nul dans `CatalogManageDrawer` : erreur de validation inline bloquant l'enregistrement.
**Estimated duration:** 1 min 30
**Recovery procedure:** Rétablir le prix initial et le statut `Published` (`active`).
**Statut de vérification:** `[VÉRIFIÉ — CODE & BASE LIVE]`

---

## Module 03 — Calendrier de Disponibilité & Immobilisations (`DEMO-028`)

### DEMO-028
**Scenario ID:** DEMO-028
**Functionality:** Grille mensuelle globale + Création, modification et libération d'un bloc d'indisponibilité technique
**Objective:** Démontrer comment l'admin visualise les réservations et blocages sur un mois, crée un bloc de maintenance (`vehicle_unavailability`), puis le libère proprement vers l'historique immuable.
**Prerequisites:** Véhicule actif sans réservation pendant une fenêtre future (ex. `J+20` à `J+22`).
**Interface:** Navigateur sur `http://localhost:3000/admin/availability`.
**Step-by-step actions:**
1. Ouvrir `/admin/availability`. Sélectionner un véhicule et naviguer de mois en mois.
2. Remplir le formulaire d'immobilisation technique : choisir le véhicule, date/heure de début (`J+20 09:00`), date/heure de fin (`J+22 18:00`), motif (ex. `Detailing & Ceramic Coating`), notes.
3. Cliquer sur le bouton de création (`Block vehicle` / `Save`). Observer le bloc apparaître sur la grille et l'appel à `POST /api/admin/availability`.
4. Cliquer sur `Edit` sur ce bloc pour décaler l'heure de fin (`PATCH /api/admin/availability/[id]`).
5. Saisir un motif de libération optionnel et cliquer sur `Release` (`DELETE /api/admin/availability/[id]`) pour archiver le bloc et restaurer la disponibilité.
**Expected result:** Création/mise à jour bloquante dans `vehicle_unavailability` (empêchant toute réservation cliente sur ces créneaux), puis archivage non destructif dans `vehicle_unavailability_audit` lors de la libération.
**Professor explanation:** "The Availability Grid lets administrators block specific vehicles for technical downtime or detailing. Blocks immediately prevent conflicting customer bookings, and when released, they are archived non-destructively into an audit history table."
**Technical explanation:** `frontend/src/app/admin/availability/page.tsx` interagit avec `ReservationsAdminController` (`GET/POST/PATCH/DELETE availability`). L'audit sans suppression destructive de l'historique est prouvé par `maintenance-audit.e2e-spec.ts`.
**Verification:** Montrer l'apparition de la ligne dans le panneau d'historique (`/api/admin/availability/history`).
**Alternative scenario:** Essayer de créer un bloc technique qui chevauche une réservation confirmée existante : PostgreSQL/backend rejette avec erreur de conflit.
**Estimated duration:** 2 min 30
**Recovery procedure:** Toujours cliquer sur `Release` sur le bloc créé pendant la démo pour laisser le véhicule libre.
**Statut de vérification:** `[TESTÉ — AUTOMATISÉ]` (`availability.e2e-spec.ts`, `maintenance-audit.e2e-spec.ts`)

---

## Module 04 — Maintenance & Télémétrie Atelier (`DEMO-029` à `DEMO-030`)

### DEMO-029
**Scenario ID:** DEMO-029
**Functionality:** Workflow Maintenance — Mise en atelier, avertissement conflits, clôture contrôlée & onglets Active/Review/History
**Objective:** Montrer la mise en maintenance d'un véhicule, l'audit des réservations impactées, et la remise en service sécurisée par double confirmation technique.
**Prerequisites:** Un véhicule actif sur `/admin/maintenance`.
**Interface:** Navigateur sur `http://localhost:3000/admin/maintenance`.
**Step-by-step actions:**
1. Ouvrir `http://localhost:3000/admin/maintenance`. Montrer les 3 onglets : **`Active`**, **`Legacy Review`** (masqué ou vide s'il n'y a pas d'héritage) et **`History`**.
2. Cliquer sur **`Put Vehicle in Maintenance`** (`Start maintenance`), sélectionner un véhicule de test, un motif et des notes, puis valider (`POST /api/admin/vehicles` `resource: 'maintenance-start'`).
3. Constater le passage du véhicule dans l'onglet `Active` (statut `maintenance`) et l'éventuel avertissement (`affectedReservationsCount`) s'il a des réservations futures.
4. Cliquer sur **`Finish Maintenance`** sur ce véhicule : montrer la modale exigeant de cocher obligatoirement **`repairsConfirmed`** et **`safetyChecksConfirmed`**, ajouter une note de fin et valider (`maintenance-finish`).
5. Passer dans l'onglet **`History`** et cliquer sur `Export CSV`.
**Expected result:** Transition contrôlée `active` -> `maintenance` -> `active`, création d'un journal daté dans l'historique de maintenance.
**Professor explanation:** "Maintenance workflows protect fleet safety: putting a car into maintenance triggers conflict warnings for upcoming bookings, and restoring it to service enforces mandatory repair and safety check confirmations."
**Technical explanation:** `admin/maintenance/page.tsx` appelle `VehiclesController` (`startMaintenance`, `finishMaintenance`, `getMaintenanceOverview`). Règles testées dans `vehicle-maintenance.spec.ts`.
**Verification:** Vérifier que le bouton de validation finale reste bloqué si les deux cases sécurité ne sont pas cochées.
**Alternative scenario:** Tenter de soumettre `Finish Maintenance` avec une seule case cochée : message d'erreur `Confirm both repairs and safety checks before completing maintenance.` sans appel API destructif.
**Estimated duration:** 2 min 30
**Recovery procedure:** Clôturer la maintenance lancée pendant la démo pour remettre le véhicule en `active`.
**Statut de vérification:** `[TESTÉ — AUTOMATISÉ]` (`vehicle-maintenance.spec.ts`) + `[VÉRIFIÉ — CODE & BASE LIVE]`

---

### DEMO-030
**Scenario ID:** DEMO-030
**Functionality:** Panneau d'Intelligence & Maintenance Prédictive (Seuils kilométriques / jours)
**Objective:** Montrer les cartes de santé flotte (`FleetMaintenanceIntelligenceService`) directement intégrées dans `/admin/maintenance`.
**Prerequisites:** `/admin/maintenance` ouvert.
**Interface:** Navigateur (`/admin/maintenance` -> vue Fleet Health / Predictive Overview).
**Step-by-step actions:**
1. Sur `/admin/maintenance`, montrer la section de surveillance prédictive alimentée par `GET /api/admin/dashboard/maintenance/overview`.
2. Cliquer sur une fiche véhicule pour ouvrir le tiroir de détails et montrer le score de santé (`healthScore`), le kilométrage restant avant révision (palier `10 000 km`), l'historique des coûts et les zones de dommages récurrentes.
3. Expliquer la logique déterministe au professeur (voir fiche algorithmique `DEMO-070` dans `06_PRICING_AND_ALGORITHMS.md`).
**Expected result:** Classement automatique des véhicules (`OVERDUE`, `DUE SOON`, `HEALTHY`) sans intervention humaine manuelle.
**Professor explanation:** "Our Maintenance Intelligence module monitors odometer intervals against a 10,000-kilometer threshold and recurring damage zones, flagging vehicles as Due Soon or Overdue before breakdowns occur."
**Technical explanation:** `FleetMaintenanceIntelligenceService` + `fleet-maintenance.analytics.ts` analysent `vehicles`, `vehicle_maintenance_logs` (`10 000 km` intervalle, `1 500 km` / `14 jours` avant alerte) et les dommages (`incident_damages`, `return_damages`, `inspection_damages`).
**Verification:** Appeler `GET /api/admin/dashboard/maintenance/overview` dans DevTools pour voir le JSON complet.
**Alternative scenario:** Véhicule sans aucun kilométrage récent ni incident : score maximal sain (`OK`).
**Estimated duration:** 1 min 30
**Recovery procedure:** Fermer le tiroir de détails.
**Statut de vérification:** `[TESTÉ — AUTOMATISÉ]` (`fleet-maintenance-intelligence.spec.ts`)

---

## Module 05 — CRM Clients (`DEMO-031`)

### DEMO-031
**Scenario ID:** DEMO-031
**Functionality:** Recherche CRM, dossier client en 4 onglets & suspension/réactivation de compte
**Objective:** Démontrer l'administration des comptes clients (`users` + `customer_profiles`), la vérification du permis de conduire et le contrôle d'accès par suspension.
**Prerequisites:** Présence de clients en base (dont `demo.alice@luxuar.local`).
**Interface:** Navigateur sur `http://localhost:3000/admin/customers`.
**Step-by-step actions:**
1. Ouvrir `/admin/customers`. Utiliser la recherche et les filtres (`Status`: `all`/`active`/`suspended`, `Verification`, tri `newest`).
2. Sélectionner `demo.alice@luxuar.local` (ou un client de démo) pour ouvrir le dossier latéral.
3. Parcourir les **4 onglets du dossier client** : **`Overview`**, **`Licence`** (montrer alerte si permis expiré), **`Reservations`** (raccourci direct vers `/admin/rentals` ou dossier) et **`Activity`**.
4. Cliquer sur **`Suspend Account`** sur un compte secondaire de test (ex. Client B `demo.bob@luxuar.local` — ne pas bloquer le client principal en plein milieu si vous en avez besoin tout de suite), confirmer (MFA).
5. Montrer que le statut passe à `suspended`, puis cliquer sur **`Reactivate Account`** pour le rétablir immédiatement.
**Expected result:** Suspension immédiate empêchant connexion & création de réservation pour le client ciblé tout en préservant strictement son historique financier et ses réservations ; réactivation tout aussi immédiate.
**Professor explanation:** "The Customer CRM inspects customer profiles across four tabs—Overview, Licence compliance, Reservations, and Activity—and lets administrators suspend or reactivate accounts while strictly preserving financial ledgers."
**Technical explanation:** `frontend/src/app/admin/customers/page.tsx` appelle `GET /api/admin/customers` et `PATCH /api/admin/customers/[customerId]` (`AdminCustomersController` -> `AdminCustomersService`).
**Verification:** Un client suspendu tentant `POST /auth/login` reçoit `401` / rejet de compte suspendu (vérifié par `auth.service.spec.ts` : `should reject a suspended account`).
**Alternative scenario:** Tenter la suspension sans élévation MFA : interception par `AdminStepUpProvider` demandant le Passkey ou code de récupération.
**Estimated duration:** 2 min 30
**Recovery procedure:** Toujours cliquer sur **`Reactivate Account`** sur le compte utilisé pour le test !
**Statut de vérification:** `[TESTÉ — AUTOMATISÉ]` (`admin-customers.service.spec.ts`, `auth.service.spec.ts`)

---

## Module 06 — Gestion des Réservations (`DEMO-032` à `DEMO-035`)

### DEMO-032
**Scenario ID:** DEMO-032
**Functionality:** Tableau de bord Réservations, filtres KPIs, recherche, archivage & export CSV
**Objective:** Montrer la tour de contrôle des réservations (`All`, `Pending`, `Awaiting Payment`, `Confirmed`, `Active Rental`, `Completed`, `Archived`).
**Prerequisites:** Réservations présentes en base.
**Interface:** Navigateur sur `http://localhost:3000/admin/reservations`.
**Step-by-step actions:**
1. Ouvrir `http://localhost:3000/admin/reservations`.
2. Cliquer sur les cartes KPIs supérieures pour filtrer instantanément par statut (`Pending`, `Awaiting Payment`, etc.).
3. Basculer la barre segmentée d'archivage entre **`Current (Not Archived)`**, **`Archived`** et **`All Records`**.
4. Saisir un numéro `RES-2026-...` ou nom client dans `Search bookings…`, puis cliquer sur **`Export CSV`**.
5. Cliquer sur une ligne pour ouvrir le **tiroir latéral `Reservation Dossier`**.
**Expected result:** Filtrage croisé instantané (statut + archive + recherche), ouverture du tiroir complet avec véhicule, client, horaires, montants et panneau financier `ReservationFinancePanel`.
**Professor explanation:** "The Reservations hub centralizes every booking by lifecycle status and archive state, with a slide-over dossier showing customer details, pricing breakdown, and embedded financial actions."
**Technical explanation:** `frontend/src/app/admin/reservations/page.tsx` charge `GET /api/admin/reservations`, `GET /api/admin/vehicles`, `GET /api/admin/customers`, plus `/api/admin/operations/finance/reservations/:id` dans le tiroir.
**Verification:** Le compteur `Archived (...)` reflète les lignes ayant `archived_at IS NOT NULL`.
**Alternative scenario:** Lien direct `/admin/reservations?status=pending` depuis le Dashboard ouvre directement les réservations en attente.
**Estimated duration:** 1 min 30
**Recovery procedure:** Cliquer sur `Show All Reservations` / `Reset filters`.
**Statut de vérification:** `[VÉRIFIÉ — CODE & BASE LIVE]`

---

### DEMO-033
**Scenario ID:** DEMO-033
**Functionality:** Approbation, Rejet motivé & Annulation d'une réservation impayée
**Objective:** Montrer les 3 décisions administratives de base sur une demande client.
**Prerequisites:** Une réservation `pending` (pour Approve ou Reject) et une réservation `awaiting_payment` (pour Cancel Unpaid).
**Interface:** Navigateur (`/admin/reservations` -> Tiroir Dossier).
**Step-by-step actions:**
1. Ouvrir une réservation `pending` dans le tiroir latéral.
2. Pour montrer l'**Approbation** : cliquer sur **`Approve & Request Payment`**, lire la modale de confirmation (fenêtre de paiement 24h via Stripe Checkout) et confirmer (`PATCH /api/admin/reservations` `action: 'approve'`).
3. Pour montrer le **Rejet** (sur une autre réservation `pending` dédiée) : cliquer sur **`Reject`**, saisir un motif entre `5` et `500` caractères (obligatoire, inclus dans l'e-mail client) et cliquer sur `Confirm Rejection`.
4. Pour montrer **`Cancel Unpaid`** (sur une réservation `awaiting_payment` de test) : cliquer sur **`Cancel Unpaid`** -> passage en `cancelled_unpaid` et libération du véhicule.
**Expected result:** Transition atomique des statuts + envoi automatique d'un e-mail dans Mailpit + notification SSE côté client ; les réservations rejetées ou annulées sans frein d'audit peuvent être archivées automatiquement.
**Professor explanation:** "Concierge admins can approve pending bookings to open a 24-hour Stripe payment window, reject requests with a mandatory customer-facing reason, or cancel unpaid holds to release vehicles back to the fleet."
**Technical explanation:** `ReservationsAdminController` -> `ReservationsAdminService` (`approveReservation`, `rejectReservation`, `cancelUnpaid`). Validation stricte du motif `5–500` caractères et intégration `EmailOutboxService` + `ReservationAutoArchiveService`.
**Verification:** Contrôler l'apparition de l'e-mail dans Mailpit (`:8025`) immédiatement après l'action.
**Alternative scenario:** Essayer de rejeter avec un motif de 3 caractères (`Non`) : le bouton `Confirm Rejection` reste désactivé (`rejectReason.trim().length < 5`).
**Estimated duration:** 2 min 30
**Recovery procedure:** Créer une nouvelle réservation `pending` côté client ou restaurer la sauvegarde avant le passage suivant.
**Statut de vérification:** `[TESTÉ — AUTOMATISÉ]` (`reservations-admin.service.spec.ts`, `stripe-booking-lifecycle.e2e-spec.ts`)

---

### DEMO-034
**Scenario ID:** DEMO-034
**Functionality:** Modification de dates ou de véhicule avec prévisualisation serveur obligatoire (`Preview -> Save`)
**Objective:** Prouver que la modification admin d'une réservation vérifie la disponibilité (en s'excluant elle-même !) et recalcule le prix réel avant de sauvegarder.
**Prerequisites:** Une réservation éditable (`pending` ou `awaiting_payment`, bouton `Edit Dates / Vehicle` visible).
**Interface:** Navigateur (`/admin/reservations` -> Tiroir -> `Edit Dates / Vehicle`).
**Step-by-step actions:**
1. Dans le tiroir d'une réservation `pending` ou `awaiting_payment`, cliquer sur **`Edit Dates / Vehicle`**.
2. Décaler la date de retour de `+1 jour` (ou changer de véhicule).
3. Remarquer que le bouton `Save changes` impose d'abord de cliquer sur **`Check availability & price`** (`POST /api/admin/reservations/[num]/edit`), calculant l'écart tarifaire exact (`priceDifference`).
4. Une fois la prévisualisation validée, cliquer sur **`Save changes`** (`PATCH /api/admin/reservations/[num]/edit`) et confirmer.
**Expected result:** Recalcul serveur autoritaire du montant total, réactualisation instantanée du dossier et du panneau financier.
**Professor explanation:** "Administrators can modify a booking's dates or assigned vehicle, using a two-step preview-and-apply safeguard that checks database availability—excluding the current booking—and recalculates the exact price delta."
**Technical explanation:** `admin/reservations/page.tsx` verrouille `saveEdit()` via une signature JSON `editValidated === JSON.stringify(payload)`. Le backend exclut l'ID courant lors du contrôle de chevauchement (testé dans `availability.e2e-spec.ts`).
**Verification:** Changer une valeur *après* avoir prévisualisé : l'UI réinitialise `editValidated = null` et ré-exige une prévisualisation.
**Alternative scenario:** Choisir une plage qui chevauche une autre réservation sur ce même véhicule : la prévisualisation affiche `The new period is unavailable` et bloque la sauvegarde.
**Estimated duration:** 2 min
**Recovery procedure:** Remettre la date de retour initiale via `Edit Dates / Vehicle`.
**Statut de vérification:** `[TESTÉ — AUTOMATISÉ]` (`availability.e2e-spec.ts`, `reservations-admin.service.spec.ts`)

---

### DEMO-035
**Scenario ID:** DEMO-035
**Functionality:** Archivage manuel, Restauration, Suppression sécurisée & Panneau Financier embarqué
**Objective:** Montrer le cycle d'archivage/restauration et l'enregistrement manuel d'un règlement ou dépôt dans `ReservationFinancePanel`.
**Prerequisites:** Réservation archivée ou terminée/annulée.
**Interface:** Navigateur (`/admin/reservations` -> Tiroir).
**Step-by-step actions:**
1. Sur une réservation terminée/rejetée non encore archivée, cliquer sur **`📦 Archive Record`**.
2. Passer sur le filtre **`Archived`**, rouvrir la réservation et cliquer sur **`↺ Restore to Current`** (note : une réservation restaurée manuellement est protégée contre la ré-archivage automatique pendant les sweeps CRON !).
3. Sur une réservation `cancelled`, montrer le bouton rouge **`Delete`** (confirmé par modale + MFA).
4. Sur une réservation `confirmed` ou `active_rental`, faire défiler dans le tiroir jusqu'à **`FINANCIAL DOSSIER & LEDGER`** (`ReservationFinancePanel`) : montrer les boutons PDF (`Contract`, `Invoice`, `Receipt`) et les formulaires comptables de vérification externe.
**Expected result:** Archivage/restauration réversibles, protection des restaurations manuelles, suppression limitée strictement aux cas autorisés sans écriture financière immuable.
**Professor explanation:** "Completed or cancelled bookings can be manually archived or restored—with restored bookings respected by our 30-second auto-archive worker—while settled dossiers embed full financial ledgers and PDF document downloads."
**Technical explanation:** Test `11. respects manual restoreReservation from scheduled sweeps` dans `auto-archive.e2e-spec.ts` prouve la persistance du flag `manual_unarchive` ; `ReservationFinancePanel.tsx` communique avec `/api/admin/operations/finance/*`.
**Verification:** Vérifier que la réservation restaurée ne re-disparaît pas au bout de 30 secondes (sweep `ReservationAutoArchiveService`).
**Alternative scenario:** Tenter de supprimer une réservation ayant déjà des paiements Stripe/ledger : bloqué par sécurité comptable (`trg_payments_append_only` / contraintes FK).
**Estimated duration:** 2 min
**Recovery procedure:** Restaurer toute réservation archivée si vous souhaitez la garder visible.
**Statut de vérification:** `[TESTÉ — AUTOMATISÉ]` (`auto-archive.e2e-spec.ts`) + `[VÉRIFIÉ — CODE & BASE LIVE]`

---

## Module 07 — Paiements & Revenus (`DEMO-036` à `DEMO-037`)

### DEMO-036
**Scenario ID:** DEMO-036
**Functionality:** File d'attente des demandes de paiement en agence (Approuver Cash/TPE/Virement ou Rejeter)
**Objective:** Montrer la gestion manuelle des clients ayant choisi « Pay at Agency » sur `/account/payments/[num]`.
**Prerequisites:** Une réservation `awaiting_payment` avec `agencyPaymentStatus = 'agency_payment_requested'`.
**Interface:** Navigateur sur `http://localhost:3000/admin/finance` -> onglet **`Agency Requests`**.
**Step-by-step actions:**
1. Ouvrir `http://localhost:3000/admin/finance`, onglet **`Agency Requests`**.
2. Repérer la demande en attente, vérifier les détails client, montant dû (location + caution) et agence choisie.
3. Cliquer sur **`Approve & Record Payment`** : dans la modale, sélectionner le moyen attesté (`Cash`, `Physical POS Card Terminal`, ou `Wire / Direct Bank Transfer`), ajouter une note comptable et valider.
4. Ou, pour démontrer le rejet d'une demande comptoir, cliquer sur **`Reject`** avec un motif obligatoire (le client reste en `awaiting_payment` et peut alors payer par carte Stripe).
**Expected result:** Insertion immuable des paiements (`rental_payment` + `deposit_payment`) dans `payments` + passage de la réservation à `confirmed` + e-mail de confirmation au client.
**Professor explanation:** "When a customer requests to pay at the agency counter, concierge admins review the request here, attest the physical payment method—cash, POS card, or bank transfer—and unlock the booking, or reject the request back to online card checkout."
**Technical explanation:** `admin/finance/page.tsx` appelle `POST /api/admin/agency-payments/[num]/approve` ou `/reject` -> `AgencyPaymentController`. Prouvé dans `stripe-booking-lifecycle.e2e-spec.ts` (`6c. A rejected agency payment request does NOT invalidate an independently verified Stripe payment`).
**Verification:** Basculer immédiatement sur l'onglet **`Transactions Ledger`** : les deux lignes `MANUAL_VERIFIED` y apparaissent.
**Alternative scenario:** Soumettre un rejet sans motif : bloqué avec toast `A rejection reason is mandatory.`
**Estimated duration:** 2 min
**Recovery procedure:** Aucune (les écritures comptables `payments` sont append-only par trigger).
**Statut de vérification:** `[TESTÉ — AUTOMATISÉ]` (`stripe-booking-lifecycle.e2e-spec.ts`)

---

### DEMO-037
**Scenario ID:** DEMO-037
**Functionality:** Grand Livre des Transactions, Documents PDF (Factures/Reçus) & Historique financier
**Objective:** Montrer la piste d'audit financière, les filtres de source (`STRIPE_VERIFIED`, `MANUAL_VERIFIED`), l'export CSV et le téléchargement des PDF générés par `PDFKit`.
**Prerequisites:** Au moins un paiement enregistré en base.
**Interface:** Navigateur (`/admin/finance` -> onglets **`Transactions Ledger`**, **`Receipts & Invoices`**, **`Payment History`**).
**Step-by-step actions:**
1. Passer sur l'onglet **`Transactions Ledger`** : filtrer par méthode ou statut d'intégrité (`STRIPE_VERIFIED`, `MANUAL_VERIFIED`, `PENDING`, `FAILED_REJECTED`).
2. Passer sur l'onglet **`Receipts & Invoices`** : cliquer sur le bouton de téléchargement d'une facture PDF ou d'un reçu officiel.
3. Ouvrir le PDF téléchargé pour montrer au professeur la mise en page luxe générée par le backend (logo marque, numéros de contrat/facture, ventilation location/TVA/caution).
4. Passer sur **`Payment History`** et cliquer sur `Export CSV`.
**Expected result:** Téléchargement binaire direct `application/pdf` généré à la volée par NestJS, totaux réconciliés entre paiements et dépôts.
**Professor explanation:** "The Payments and Revenue module gives finance officers a searchable, append-only ledger distinguishing Stripe-verified and counter-verified transactions, plus one-click download of dynamically generated PDF invoices and receipts."
**Technical explanation:** `finance-documents.ts` utilise `PDFKit` pour générer Contrats, Factures et Reçus via `/api/admin/operations/finance/:id/documents/:type` (proxy vers `FinanceController`).
**Verification:** Ouvrir le fichier `.pdf` téléchargé et vérifier la correspondance exacte des montants avec le grand livre.
**Alternative scenario:** Tenter de télécharger un document sans être authentifié : le BFF `/api/admin/operations/[...segments]` renvoie `401 Authentication required`.
**Estimated duration:** 2 min
**Recovery procedure:** Fermer la visionneuse PDF.
**Statut de vérification:** `[TESTÉ — AUTOMATISÉ]` (`luxury-pdf.spec.ts`, `finance.service.spec.ts`)

---

## Module 08 — Locations Actives (`DEMO-038`)

### DEMO-038
**Scenario ID:** DEMO-038
**Functionality:** Suivi des locations actives, synchronisation Auto-Activation & Contrats PDF
**Objective:** Démontrer l'activation en masse des locations confirmées arrivées à l'heure de départ, le tri par urgence de retour et les contrats PDF.
**Prerequisites:** Présence d'au moins une réservation `confirmed` (ou `active_rental` / `RES-2026-000003`).
**Interface:** Navigateur sur `http://localhost:3000/admin/rentals`.
**Step-by-step actions:**
1. Ouvrir `http://localhost:3000/admin/rentals`.
2. Montrer les KPIs et les filtres (`All Active`, `Overdue`, `Returned`, `Closed`) + le tri (`Return deadline (soonest)`, `Started at (newest)`, `Contract number (A-Z)`).
3. Cliquer sur le bouton **`Auto-Sync Active Rentals`** (`handleAutoActivate`) : observer la confirmation MFA éventuelle puis l'appel `POST /api/admin/rentals/auto-activate`.
4. Sur une carte de location active, cliquer sur **`Download Contract PDF`** pour générer et ouvrir le contrat de location PDFKit.
5. Mentionner honnêtement au jury que ce tableau reflète les locations issues soit de l'auto-activation Stripe (`active_rental`), soit du endpoint d'agence PIN `POST /rentals/admin/start` (`converted`).
**Expected result:** Toutes les réservations `confirmed` avec `pickup_at <= now()` et paiement+caution validés basculent en `active_rental` + création d'enregistrement `rentals`.
**Professor explanation:** "Active Rentals tracks every vehicle currently in customer custody, highlights overdue returns, generates downloadable PDF contracts, and includes an auto-activation sync for confirmed bookings whose pickup time has arrived."
**Technical explanation:** `admin/rentals/page.tsx` appelle `GET /api/admin/rentals` et `POST /api/admin/rentals/auto-activate` -> `POST /finance/stripe/admin/auto-activate` (`StripePaymentService.autoActivateConfirmedRentals`, également lancé automatiquement toutes les 30s).
**Verification:** Le toast indique le nombre exact `activatedCount` retourné par le backend (testé dans `stripe-auto-activate.spec.ts`).
**Alternative scenario:** Si une réservation `confirmed` n'a pas sa caution ou son paiement intégral validé en base, l'auto-activation l'ignore par sécurité sans erreur bloquante.
**Estimated duration:** 2 min
**Recovery procedure:** Aucune.
**Statut de vérification:** `[TESTÉ — AUTOMATISÉ]` (`stripe-auto-activate.spec.ts`, `rentals.service.spec.ts`)

---

## Module 09 — Retours & Règlement des Cautions (`DEMO-039`)

### DEMO-039
**Scenario ID:** DEMO-039
**Functionality:** Confirmation de retour physique & règlement de caution (Remboursement intégral, partiel ou rétention)
**Objective:** Montrer la clôture complète d'une location avec arbitrage sur le dépôt de garantie (Stripe Refund ou remboursement comptoir) et facturation éventuelle de dommages excédentaires.
**Prerequisites:** Au moins une location en cours (`active_rental` ou `converted`, ex. `RES-2026-000003`).
**Interface:** Navigateur sur `http://localhost:3000/admin/returns`.
**Step-by-step actions:**
1. Ouvrir `http://localhost:3000/admin/returns`. Montrer les filtres **`All`**, **`Overdue`** et **`Due Today`**, la recherche et l'export CSV.
2. Cliquer sur **`Confirm Return & Settle Deposit`** sur la location en cours.
3. Dans la modale, présenter les 3 options : **`Full Refund`** (0 € retenu), **`Partial Refund`** (saisir un montant retenu entre `0.01 €` et `< dépôt total`), ou **`Zero Refund`** (100% retenu + champ optionnel `Excess Damage Amount €`).
4. Choisir **`Partial Refund`** (ex. `250 €` retenus), vérifier que le backend/UI exige obligatoirement une `Reason` et un texte dans `Evidence Notes`.
5. Valider (`PATCH /api/admin/reservations` `action: 'return_refund'`) et constater que le dossier passe en **`completed`** avec `depositRefundStatus = 'partially_refunded'`.
**Expected result:** Remboursement Stripe (ou enregistrement comptoir) du solde net `caution - retenue`, libération du véhicule en flotte, passage de la location en `closed` et envoi de l'e-mail récapitulatif au client.
**Professor explanation:** "In Returns and Deposits, staff confirm physical vehicle return and execute escrow deposit settlement—choosing a full refund, a justified partial deduction for minor wear, or zero refund with excess damage recording."
**Technical explanation:** `admin/returns/page.tsx` déclenche `StripeController.returnAndRefund` (`StripePaymentService.processReturnAndDepositSettlement`) qui orchestre Stripe Refund API, `payments`, `security_deposits` et la mise à jour transactionnelle du statut `completed`. *(Note : le circuit alternatif détaillé Path A via `POST /returns/admin/:rentalId/return` est détaillé dans `05_RESERVATION_LIFECYCLE.md`).*
**Verification:** Inspecter ensuite la réservation côté client sur `/reservations/[num]` : le bloc `Deposit Settlement` affiche exactement le montant remboursé et retenu.
**Alternative scenario:** En mode `Partial Refund` sans saisir de raison (`damageReason.trim() === ''`), ou avec une retenue supérieure ou égale au dépôt total en mode partiel : validation locale immédiate empêchant l'envoi.
**Estimated duration:** 2 min 30
**Recovery procedure:** Clôture définitive d'un cycle de test ; restaurer la sauvegarde pré-démo ou re-seeder si vous voulez rejouer ce retour.
**Statut de vérification:** `[TESTÉ — AUTOMATISÉ]` (`stripe-booking-lifecycle.e2e-spec.ts`, `returns.e2e-spec.ts`)

---

## Module 10 — Historique & Journaux d'Audit Système (`DEMO-040`)

### DEMO-040
**Scenario ID:** DEMO-040
**Functionality:** Archives des réservations terminales & Audit Log immuable
**Objective:** Montrer la traçabilité historique de toutes les actions métier et système.
**Prerequisites:** Sur `http://localhost:3000/admin/history`.
**Interface:** Navigateur (`/admin/history`).
**Step-by-step actions:**
1. Ouvrir `http://localhost:3000/admin/history`.
2. Dans la section **`Reservations`** : filtrer par statut terminal (`Completed`, `Cancelled — Unpaid`, `Cancelled`, `Rejected`, `Expired`, `No Show`), plage de dates (`From`/`To`) et recherche.
3. Basculer vers la section **`System Audit Logs`** (`section === 'audit'`).
4. Filtrer par `entityType` (ex. `reservation`, `pricing`, `admin_mfa`, `vehicle`) et rechercher par acteur ou action (`approve`, `MFA`, etc.).
5. Montrer que les payloads sensibles (jetons, codes, secrets) sont automatiquement masqués (`[REDACTED_CONFIDENTIAL]`) et expliquer le trigger PostgreSQL d'immuabilité.
**Expected result:** Journal paginé par 25 entrées issu directement de `audit_logs` sans possibilité d'édition ou de suppression depuis l'interface.
**Professor explanation:** "History and Logs provides both a searchable archive of terminal reservations and an immutable PostgreSQL-enforced system audit log where sensitive credentials and tokens are automatically redacted."
**Technical explanation:** `admin/history/page.tsx` interroge `/api/admin/reservations` et `/api/admin/security/audit-logs` (`AdminSecurityController` -> `AdminSecurityService.getAuditLogs`). La table `audit_logs` est protégée contre `UPDATE`/`DELETE` sur les événements financiers/audit par `trg_financial_audit_immutable`.
**Verification:** Retrouver la trace horodatée des actions effectuées quelques minutes plus tôt (`DEMO-033`, `DEMO-039`, `DEMO-042`) avec l'IP et l'e-mail de l'admin.
**Alternative scenario:** Si l'Admin n'a pas encore élevé sa session ou n'a pas les privilèges requis (`403`), un panneau `auditForbidden` explique pourquoi l'accès aux logs système est restreint.
**Estimated duration:** 1 min 30
**Recovery procedure:** Aucune.
**Statut de vérification:** `[TESTÉ — AUTOMATISÉ]` (`audit-security.e2e-spec.ts`, `admin-security.service.spec.ts`)

---

## Module 11 — Tarification Dynamique & Intelligence Prix (`DEMO-041` à `DEMO-042`)

### DEMO-041
**Scenario ID:** DEMO-041
**Functionality:** Interrupteur maître Tarification Dynamique & Gestion des règles scopées (Rollback)
**Objective:** Prouver que l'administrateur contrôle en direct l'activation globale du moteur dynamique ainsi que les règles approuvées par plaque d'immatriculation.
**Prerequisites:** Sur `http://localhost:3000/admin/pricing` (base actuelle : `dynamicPricingEnabled = true`, règles actives sur `LC-0026`, `LC-0049`, `LC-0051`).
**Interface:** Navigateur (`/admin/pricing`).
**Step-by-step actions:**
1. Ouvrir `http://localhost:3000/admin/pricing`.
2. Montrer le bandeau de statut **Dynamic Pricing Engine** (`ACTIVE` / `OFF`) et les 3 KPIs (*Expected Demand*, *Utilization*, *Pricing Opportunities*).
3. Cliquer sur le bouton d'activation/désactivation (**`Disable Dynamic Pricing`** / **`Enable Dynamic Pricing`**), confirmer la modale MFA (`PATCH /api/admin/pricing/toggle`).
4. Vérifier en live sur `/vehicles/[id]/reserve` que les lignes d'ajustements dynamiques disparaissent quand le switch est sur OFF, puis réactiver sur **ON**.
5. Faire défiler vers le tableau **Active Scoped Pricing Rules** (ex. plaque `LC-0026`) et montrer le bouton **`Rollback`** (annule une règle sur mesure et restaure le prix précédent avec raison d'audit).
**Expected result:** Bascule instantanée entre tarification fixe et dynamique pour tous les nouveaux devis `/premium/quote` ; chaque modification est journalisée.
**Professor explanation:** "Administrators have a real-time master switch for the dynamic pricing engine and can inspect or roll back vehicle-specific pricing overrides at any moment."
**Technical explanation:** `PricingIntelligenceView.tsx` appelle `/api/admin/pricing/status`, `PATCH /api/admin/pricing/toggle` et `POST /api/admin/pricing/rules/:ruleId/rollback` (`AdminPricingController` -> `DynamicPricingService`), stockés en `platform_settings`.
**Verification:** Un rollback demande une justification et enregistre un log d'audit dans `/admin/history`.
**Alternative scenario:** Un utilisateur `staff` (non `admin`) ou un admin en `ADMIN_READ_ONLY` qui appelle `/admin/pricing/toggle` reçoit `403 Forbidden` (prouvé dans `pricing-access-security.spec.ts`).
**Estimated duration:** 2 min 30
**Recovery procedure:** Toujours remettre le switch sur **ACTIVE** et ne pas supprimer les règles de démo (ou réappliquer via `RecommendationDrawer`).
**Statut de vérification:** `[TESTÉ — AUTOMATISÉ]` (`admin-pricing.spec.ts`, `pricing-access-security.spec.ts`)

---

### DEMO-042
**Scenario ID:** DEMO-042
**Functionality:** Prévisions de demande, Cartes Recommandations & Simulateur d'élasticité
**Objective:** Montrer la courbe de prévision de demande, les recommandations scorées et la simulation interactive « What-if » avant application d'un nouveau prix.
**Prerequisites:** `predictiveAnalyticsEnabled = true` ; page `/admin/pricing` chargée.
**Interface:** Navigateur (`/admin/pricing` + `RecommendationDrawer`).
**Step-by-step actions:**
1. Inspecter le graphique de prévision de demande (`Demand Forecast`) sur `/admin/pricing` (tendance historique + bande d'incertitude prévisionnelle).
2. Faire défiler vers les cartes **Pricing Recommendations** (ex. suggestion `+10%` ou `-8%` selon l'occupation).
3. Cliquer sur une recommandation pour ouvrir le tiroir latéral **`RecommendationDrawer`**.
4. Modifier le **Simulated Daily Price (€)** et la durée (**Rental Days**) : observer le recalcul en direct de la variation de demande attendue, du chiffre d'affaires projeté et du niveau de garde-fou (`±50 %` max, bornes `50 €–50 000 €`).
5. Cliquer sur **`Apply Price Rule`** (avec plage de dates optionnelle et motif) OU sur **`Dismiss`** pour enregistrer une décision tracée.
**Expected result:** Appel `POST /recommendations/:id/simulate` en temps réel (debounced), et si appliqué via `/api/admin/pricing/rules/apply`, création de la règle scopée dans `platform_settings.approved_pricing_rules`.
**Professor explanation:** "Our pricing intelligence panel projects booking demand using statistical smoothing and lets admins open any vehicle recommendation in an interactive price elasticity simulator before approving or dismissing the rule."
**Technical explanation:** `PricingIntelligenceView.tsx` et `RecommendationDrawer.tsx` consomment `GET /dashboard/admin/pricing-demand/overview`, `POST .../simulate`, `POST /admin/pricing/rules/apply` et `POST .../dismiss`. Voir `06_PRICING_AND_ALGORITHMS.md` pour les équations exactes.
**Verification:** Si vous appliquez une règle de test, elle apparaît immédiatement dans la liste **Active Scoped Rules** et peut être annulée par `Rollback`.
**Alternative scenario:** Saisir un prix dépassant $\pm 50\%$ du tarif de référence : le serveur rejette avec un message clair grâce au garde-fou anti-erreur de saisie (`SINGLE_STEP_VARIANCE_CAP`).
**Estimated duration:** 2 min 30
**Recovery procedure:** Si vous avez appliqué une règle juste pour la démo, cliquer sur **`Rollback`** sur cette règle immédiatement après.
**Statut de vérification:** `[TESTÉ — AUTOMATISÉ]` (`pricing-demand-intelligence.spec.ts`, `predictive-analytics-security.spec.ts`)

---

## Module 12 — Centre de Notifications Admin (`DEMO-043`)

### DEMO-043
**Scenario ID:** DEMO-043
**Functionality:** Centre d'alertes administrateur temps réel (SSE) & gestion archive
**Objective:** Montrer la réception temps réel côté Admin des nouvelles demandes de réservation, paiements et alertes de sécurité.
**Prerequisites:** Admin connecté sur `/admin/notifications` (ou cloche dans barre admin).
**Interface:** Navigateur (`http://localhost:3000/admin/notifications`).
**Step-by-step actions:**
1. Ouvrir `http://localhost:3000/admin/notifications`.
2. Filtrer par onglets (`All`, `Unread`, `Bookings`, `Rentals`, `Payments`, `Security`, `Fleet`, `Fleet news archive`) et par niveau de priorité.
3. Tester `Mark all as read` et l'archivage en lot des éléments lus (`Archive read`), puis `Export CSV`.
4. Expliquer au jury que le backend dispose en plus d'endpoints `/admin/communications/overview` et `/admin/communications/outbox` (consultables par API / SQL) pour superviser la file SMTP chiffrée.
**Expected result:** Mise à jour immédiate via SSE dès qu'un client crée une réservation ou échoue une vérification, compteur partagé avec la cloche d'en-tête.
**Professor explanation:** "Administrators have their own real-time SSE notification inbox highlighting incoming bookings, payment confirmations, and security alerts such as failed logins or passkey removals."
**Technical explanation:** `admin/notifications/page.tsx` réutilise `NotificationCenter variant="admin"` abonné au flux SSE `GET /api/notifications/inbox/stream` (`InboxController`).
**Verification:** En créant une réservation depuis un onglet client, une notification `Bookings` apparaît instantanément côté Admin sans recharger la page.
**Alternative scenario:** Tester l'accès à la file brute SMTP `/api/admin/communications/outbox` en direct par commande API en Partie 9 (`DEMO-098`).
**Estimated duration:** 1 min
**Recovery procedure:** Aucune.
**Statut de vérification:** `[TESTÉ — AUTOMATISÉ]` (`inbox.service.spec.ts`)

---

## Module 13 — Sécurité & Passkeys Admin (`DEMO-044`)

### DEMO-044
**Scenario ID:** DEMO-044
**Functionality:** Console Security & MFA — État d'élévation, Lock/Verify, Passkeys, Régénération des 10 codes & Journal de sécurité
**Objective:** Montrer le centre de commandement Zero-Trust Admin en action.
**Prerequisites:** Admin connecté sur `http://localhost:3000/admin/security`.
**Interface:** Navigateur (`http://localhost:3000/admin/security`).
**Step-by-step actions:**
1. Ouvrir `http://localhost:3000/admin/security`. Observer le badge d'état en haut à droite (`Verified · MM:SS` ou `Read-only`).
2. Si vérifié, cliquer sur **`Lock`** (`DELETE /api/auth/mfa/step-up`) pour redescendre volontairement en mode lecture seule (`ADMIN_READ_ONLY`), puis sur **`Verify`** pour revalider.
3. Dans `PasskeyManager`, montrer les Passkeys enregistrées (et la suppression qui exige une vérification Passkey fraîche `< 120s`!).
4. Montrer le compteur de codes de récupération d'urgence restants (`remainingRecoveryCodes`) et expliquer que cliquer sur **`Regenerate Codes`** génère 10 nouveaux codes `XXXX-XXXX-XXXX-XXXX` en invalidant les anciens (exige aussi une Passkey fraîche `< 120s`).
5. Faire défiler vers **`AdminSecurityActivity`** : filtrer par `All Events`, `Authentications`, `Failed Verifications`, `Elevation Events`, `Rejected Modifications`, `Passkeys & Recovery`, puis exporter en CSV.
**Expected result:** Contrôle total des facteurs biométriques, décompte temps réel de la fenêtre 30 minutes et visibilité instantanée de chaque incident de sécurité (IP, acteur, type).
**Professor explanation:** "This security console puts Zero-Trust controls in the admin's hands: we can lock the session back to read-only anytime, manage Windows Hello passkeys, regenerate emergency recovery codes under a strict 120-second fresh-passkey check, and audit failed verification attempts."
**Technical explanation:** `admin/security/page.tsx` combine `useAdminStepUp`, `PasskeyManager.tsx` (`variant="admin"`) et `AdminSecurityActivity.tsx` (`/api/admin/security/activity`). Protections validées par `admin-zero-trust-mfa.e2e-spec.ts`.
**Verification:** Chaque verrouillage (`Lock`) et élévation apparaît dans le tableau `AdminSecurityActivity` après rafraîchissement.
**Alternative scenario:** Essayer de supprimer une Passkey ou régénérer les codes alors que la session a été élevée via un code de récupération (et non une Passkey récente < 120s) : le backend retourne `403 FRESH_PASSKEY_REQUIRED` et l'UI exige un prompt Passkey dédié.
**Estimated duration:** 2 min 30
**Recovery procedure:** Toujours conserver en lieu sûr les codes si vous régénérez en live (recommandation : montrer le bouton et l'exigence 120s sans écraser vos codes de secours préparés pour la démo, sauf si vous sauvegardez les nouveaux immédiatement).
**Statut de vérification:** `[TESTÉ — AUTOMATISÉ]` (`admin-zero-trust-mfa.e2e-spec.ts`)

---

## Module 14 — Paramètres de la Plateforme (`DEMO-045` à `DEMO-046`)

### DEMO-045
**Scenario ID:** DEMO-045
**Functionality:** Configuration des 13 paramètres globaux, validations et bouton Discard
**Objective:** Montrer la gouvernance centralisée des règles métier (`platform_settings`) appliquées à toute l'application.
**Prerequisites:** Admin vérifié MFA sur `http://localhost:3000/admin/settings`.
**Interface:** Navigateur (`http://localhost:3000/admin/settings`).
**Step-by-step actions:**
1. Ouvrir `http://localhost:3000/admin/settings`.
2. Parcourir les 13 paramètres éditables : fenêtre de paiement (`24h` défaut), taux de TVA (`%`), âges min Supercar (`25`) & Hypercar (`28`), années de permis min, jours rétention caution, heures d'ouverture/fermeture showroom, devise de base, e-mail/téléphone concierge, case `Require verified driving licence before concierge reservation approval`, case `Enable predictive pricing intelligence`.
3. Modifier temporairement le téléphone de support ou l'âge minimum, observer l'apparition du bouton **`Discard changes`**, puis cliquer sur **`Save changes`**.
4. Constater le toast de confirmation et la mise à jour de l'horodatage `Updated ...`.
**Expected result:** Validation DTO/Service (`SettingsService.update`), journalisation audit et effet immédiat sur `/contact` et les contrôles d'éligibilité.
**Professor explanation:** "Platform Settings govern critical business policies across the entire stack—such as the 24-hour payment window, VAT rate, minimum driver age for supercars versus hypercars, showroom hours, and predictive analytics activation."
**Technical explanation:** `admin/settings/page.tsx` soumet `PUT /api/admin/settings` (`SettingsController.updateSettings` -> `SettingsService`), persisté dans la table `platform_settings` et validé dans `settings.service.spec.ts`.
**Verification:** Ouvrir `/contact` après sauvegarde : les nouveaux horaires ou téléphone s'y affichent.
**Alternative scenario:** Saisir un taux de TVA négatif ou une heure de fermeture antérieure à l'heure d'ouverture (`showroomClosesAt <= showroomOpensAt`) : validation client/serveur bloque l'enregistrement.
**Estimated duration:** 2 min
**Recovery procedure:** Cliquer sur **`Discard changes`** si vous testez sans sauvegarder, ou remettre les valeurs initiales si vous avez sauvegardé.
**Statut de vérification:** `[TESTÉ — AUTOMATISÉ]` (`settings.service.spec.ts`)

---

### DEMO-046
**Scenario ID:** DEMO-046
**Functionality:** Gestion du contenu du site web (CMS léger : Éditorial Véhicules, Annonces Flotte & Coordonnées)
**Objective:** Répondre avec honnêteté à la question « Comment modifie-t-on le contenu public du site ? » en montrant exactement ce qui est administrable sans déployer de code.
**Prerequisites:** Admin connecté.
**Interface:** `/admin/vehicles` (`Atelier Forms` -> description/éditorial + images/logos), `/admin/settings` (coordonnées), `/admin/notifications` (consultation des annonces publiées dans `fleet news archive`).
**Step-by-step actions:**
1. Montrer que le contenu textuel et visuel public des véhicules (descriptions éditoriales, éditions spéciales, photos HD, logos de marques) se gère dans `/admin/vehicles` (`Atelier Forms` + `Media Studio`).
2. Montrer que les textes de contact et horaires showroom se gèrent dans `/admin/settings`.
3. Préciser qu'il n'existe **pas** de constructeur de pages CMS générique pour réécrire les paragraphes statiques de la page d'accueil `/` ni de formulaire UI pour créer manuellement une annonce marketing libre (`fleet announcements` sont générés automatiquement lors des ajouts/mises à jour véhicules ou par API `notifications`).
**Expected result:** Vision exacte et transparente de la séparation entre données dynamiques administrables et pages éditoriales versionnées dans Next.js.
**Professor explanation:** "Website catalog content—including vehicle descriptions, editorial flags, high-resolution photos, brand logos, and agency contact hours—is dynamically managed through Fleet Management and Platform Settings, while static marketing copy lives in version-controlled Next.js components."
**Technical explanation:** Données dynamiques stockées en `vehicles`, `vehicle_images`, `brands`, `platform_settings`, `notifications`. Aucun module CMS tiers ou table `cms_pages` n'est présent dans les `92` tables vérifiées.
**Verification:** Toute modification sur la description d'un véhicule dans `/admin/vehicles` apparaît sur `/vehicles/[id]`.
**Alternative scenario:** N/A (section informative et démonstration de transparence architecturale).
**Estimated duration:** 1 min
**Recovery procedure:** Aucune.
**Statut de vérification:** `[VÉRIFIÉ — CODE & BASE LIVE]`
