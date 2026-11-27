# 10 — Démonstration Base de Données PostgreSQL (`92` Tables, Contraintes & Script SQL Live)

Ce document couvre intégralement la **Partie 11** : compréhension du modèle relationnel (`92` tables de base, `0` vue, `21` enums), mécanismes d'intégrité au niveau SGBD, et **script complet de requêtes SQL strictement en lecture seule (`SELECT`)** directement alignées sur les scénarios précédents (`DEMO-099` à `DEMO-102`).

> [!IMPORTANT]
> Toutes les requêtes ci-dessous ont été vérifiées par interrogation directe de `information_schema.columns` sur la base `luxury_car_rental`. Elles sont **100 % en lecture seule** et n'exposent jamais de mot de passe (`password_hash`), de hash de code de récupération (`code_hash`) ni de secret Stripe/JWT.

---

## 1. Cartographie synthétique des 92 tables PostgreSQL

| Domaine | Tables principales (noms exacts en base `luxury_car_rental`) | Rôle & Relations clés |
| :--- | :--- | :--- |
| **Identité, Auth & MFA Zero-Trust** | `users`, `customer_profiles`, `driver_profiles`, `refresh_tokens`, `one_time_tokens`, `passkey_credentials`, `webauthn_challenges`, `mfa_recovery_codes`, `mfa_verification_attempts`, `admin_mfa_elevations`, `admin_security_enrollments`, `audit_logs` | `customer_profiles.user_id -> users.id` ; `passkey_credentials` & `mfa_recovery_codes` liés à `users.id` ; `admin_mfa_elevations` trace les fenêtres 30 min |
| **Catalogue & Flotte** | `brands`, `categories`, `vehicle_models`, `vehicles`, `vehicle_images`, `rental_locations`, `location_hours`, `vehicle_rental_locations`, `vehicle_location_events`, `agency_staff_assignments` | `vehicles.model_id -> vehicle_models` -> `brands`/`categories` ; `vehicles.home_location_id` & `current_location_id` -> `rental_locations` |
| **Disponibilité & Réservations** | `reservations`, `reservation_extras`, `reservation_preferences`, `reservation_checkin_credentials`, `reservation_service_points`, `reservation_service_point_revisions`, `vehicle_unavailability`, `vehicle_unavailability_audit`, `delivery_quotes`, `service_zones`, `delivery_pricing_rules` | Contrainte GiST `EXCLUDE USING gist` sur `reservations.period` & `vehicle_unavailability.period` ; `reservation_checkin_credentials` stocke le hash PIN 8 chiffres |
| **Locations, Remises & Retours** | `rentals`, `rental_extensions`, `rental_extension_requests`, `rental_extension_request_events`, `inspections`, `inspection_damages`, `inspection_photos`, `customer_handovers`, `customer_handover_events`, `vehicle_returns`, `return_inspections`, `return_damages`, `return_evidence`, `return_events`, `vehicle_preparations`, `preparation_cleaning_tasks`, `preparation_events`, `preparation_evidence`, `rental_fee_policy` | `rentals.reservation_id -> reservations.id` ; `vehicle_returns`, `inspections` et `vehicle_preparations` tracent l'état physique de sortie/retour et remise en service |
| **Maintenance, Incidents & Retards** | `vehicle_maintenance_logs`, `incidents`, `incident_damages`, `incident_events`, `incident_evidence`, `incident_vehicle_actions`, `operational_delays`, `delay_events`, `delay_reschedules`, `delay_contact_attempts`, `transport_missions`, `mission_events`, `mission_reassignments`, `relocation_requests`, `relocation_events`, `collection_requests`, `collection_events`, `driver_shifts` | `vehicle_maintenance_logs.vehicle_id -> vehicles.id` ; traçabilité complète des incidents, retards et préparations |
| **Finance & Documents** | `payments`, `security_deposits`, `additional_charges`, `invoices`, `invoice_items`, `credit_notes`, `documents`, `document_events`, `stripe_processed_events` | `payments.reservation_id -> reservations.id`, `security_deposits`, `invoices.rental_id -> rentals.id` ; trigger immuabilité `trg_payments_append_only` |
| **Privilèges, Notifications & Paramètres** | `premium_extras`, `premium_promotions`, `favorite_vehicles`, `vehicle_reviews`, `vehicle_editorial_reviews`, `notifications`, `user_notifications`, `notification_preferences`, `customer_email_outbox`, `notification_delivery_logs`, `platform_settings`, `reassignment_events`, `typeorm_migrations` | `favorite_vehicles` & `vehicle_reviews` liés à `vehicles` / `users` ; `platform_settings` clé/valeur JSONB/texte (tarification dynamique, règles scopées, réglages) |

---

## 2. Comment la base protège l'intégrité des données (les 4 piliers PostgreSQL)

1. **Contrainte d'exclusion GiST (`EXCLUDE USING gist`) :** Empêche mathématiquement deux réservations actives (statuts `pending`, `awaiting_payment`, `confirmed`, `converted`, `active_rental`) ou deux indisponibilités d'avoir des plages horaires `period` (`tstzrange`) qui se chevauchent sur le même `vehicle_id`. En cas de double clic concurrentiel milliseconde, PostgreSQL renvoie le code SQL **`23P01`** traduit en HTTP `409 Conflict`.
2. **Déclencheurs d'immuabilité (`trg_payments_append_only` & `trg_financial_audit_immutable`) :** Empêchent toute requête SQL applicative `UPDATE` ou `DELETE` de falsifier une ligne de paiement (`payments`) ou un log d'audit financier (`audit_logs`).
3. **Verrouillage pessimiste non bloquant pour tiers (`FOR UPDATE OF v SKIP LOCKED`) :** Utilisé lors de la création de réservation pour sérialiser proprement l'allocation sur le même véhicule physique sans bloquer les réservations sur les 58 autres véhicules.
4. **Intégrité référentielle complète (`0` clé étrangère non indexée) :** `258` contraintes de clé étrangère indexées garantissant la cohérence client $\rightarrow$ réservation $\rightarrow$ location $\rightarrow$ facture / dépôt.

---

## 3. Scénarios & Requêtes SQL Lecture Seule prêtes pour le Live

### Commande d'ouverture d'une console SQL interactive sur votre poste :
```powershell
cd "C:\Users\soulaimen pc\Downloads\LuxuaryCars-main\LuxuaryCars-main\backend"
# Ouverture interactive psql (le mot de passe DB vous est demandé ou pris depuis PGPASSWORD local)
psql -h 127.0.0.1 -p 5432 -U postgres -d luxury_car_rental
```

---

### DEMO-099
**Scenario ID:** DEMO-099
**Functionality:** Traçage SQL en direct : Client, Permis, Véhicules et Réservation créée (`pending -> confirmed -> completed`)
**Objective:** Montrer au professeur l'effet exact des actions Frontend/Backend sur les tables relationnelles `users`, `customer_profiles`, `reservations` et `vehicles`.
**Prerequisites:** Avoir exécuté une réservation pendant la démo (ou observer `RES-2026-...` déjà en base).
**Interface:** Terminal `psql` (lecture seule).
**Step-by-step actions:**
1. Exécuter la requête suivante dans `psql` pour relier client + profil permis + réservation + modèle + agence :
   ```sql
   SELECT
     r.reservation_number,
     r.status,
     r.pickup_at,
     r.return_at,
     r.rental_days,
     r.daily_price,
     r.total_amount,
     r.deposit_amount,
     r.promotion_code,
     u.email AS customer_email,
     u.email_verified_at IS NOT NULL AS email_verified,
     cp.license_country,
     cp.license_expires_on,
     b.name || ' ' || m.name AS vehicle,
     v.license_plate,
     rl.code AS agency_code
   FROM reservations r
   JOIN users u ON u.id = r.customer_id
   LEFT JOIN customer_profiles cp ON cp.user_id = u.id
   JOIN vehicles v ON v.id = r.vehicle_id
   JOIN vehicle_models m ON m.id = v.model_id
   JOIN brands b ON b.id = m.brand_id
   LEFT JOIN rental_locations rl ON rl.id = v.home_location_id
   ORDER BY r.created_at DESC
   LIMIT 10;
   ```
2. Après approbation Admin (`DEMO-048`) puis paiement (`DEMO-049`), ré-exécuter la même requête pour montrer l'évolution immédiate de `status`, `payment_deadline_at`, `paid_at` et `deposit_refund_status`.
**Expected result:** Jointure propre affichant toutes les preuves relationnelles sans exposer `password_hash` ni `license_number` complet si non désiré.
**Professor explanation:** "In PostgreSQL, every UI booking binds together the verified user profile, driving licence expiration, physical vehicle ID, and flagship agency location inside a transactional `reservations` row."
**Technical explanation:** Jointure 6 tables vérifiée directement dans `luxury_car_rental` (`reservations` -> `users`, `customer_profiles`, `vehicles`, `vehicle_models`, `brands`, `rental_locations`).
**Verification:** Le montant `total_amount` et `status` en base correspondent au centime près à l'interface web.
**Alternative scenario:** Montrer les options souscrites sur une réservation : `SELECT r.reservation_number, re.name_snapshot, re.pricing_snapshot, re.amount_snapshot FROM reservation_extras re JOIN reservations r ON r.id = re.reservation_id ORDER BY r.created_at DESC LIMIT 10;`.
**Estimated duration:** 1 min 30
**Recovery procedure:** Requête 100% `SELECT` (aucun nettoyage requis).
**Statut de vérification:** `[VÉRIFIÉ — CODE & BASE LIVE]`

---

### DEMO-100
**Scenario ID:** DEMO-100
**Functionality:** Audit SQL de la chaîne financière, Outbox chiffrée & Paramètres Dynamiques
**Objective:** Prouver en SQL la séparation `payments` / `security_deposits` / `invoices`, l'idempotence `stripe_processed_events` et le chiffrement/rédaction dans `customer_email_outbox`.
**Prerequisites:** Terminal `psql` ouvert.
**Interface:** Terminal `psql` (lecture seule).
**Step-by-step actions:**
1. **Écritures comptables & Cautions (`payments`, `security_deposits`, `invoices`) :**
   ```sql
   SELECT p.id, r.reservation_number, p.type, p.method, p.provider,
          p.amount, p.currency, p.paid_at, p.is_simulated
   FROM payments p
   LEFT JOIN reservations r ON r.id = p.reservation_id
   ORDER BY p.created_at DESC
   LIMIT 10;

   SELECT sd.id, r.reservation_number, sd.status, sd.amount,
          sd.retained_amount, sd.retention_reason
   FROM security_deposits sd
   LEFT JOIN reservations r ON r.id = sd.reservation_id
   ORDER BY sd.created_at DESC
   LIMIT 10;

   SELECT i.invoice_number, i.status, i.subtotal, i.tax_rate,
          i.tax_amount, i.total_amount, i.issued_at
   FROM invoices i
   ORDER BY i.created_at DESC
   LIMIT 10;
   ```
2. **Idempotence Stripe & Rédaction Outbox AES-256-GCM :**
   ```sql
   SELECT event_id, event_type, created_at
   FROM stripe_processed_events
   ORDER BY created_at DESC
   LIMIT 5;

   SELECT template_type, status, attempt_count,
          left(message, 45) AS body_preview, sent_at
   FROM customer_email_outbox
   ORDER BY created_at DESC
   LIMIT 10;
   ```
3. **Configuration Moteur de Prix & Règles actives (`platform_settings`) :**
   ```sql
   SELECT key, left(value, 140) AS value_preview, updated_at
   FROM platform_settings
   ORDER BY key;
   ```
**Expected result:** Visibilité directe sur `body_preview = '[REDACTED AFTER DELIVERY]'` pour les e-mails déjà envoyés, séparation nette `rental_payment` vs `deposit_payment` vs `refund`, et clés `dynamic_pricing_enabled` / `approved_pricing_rules`.
**Professor explanation:** "Our PostgreSQL ledger isolates rental revenue from held security deposits, deduplicates Stripe webhooks via `stripe_processed_events`, and proves that delivered emails have their token content redacted after dispatch."
**Technical explanation:** Noms exacts de tables et colonnes vérifiés via `information_schema.columns`.
**Verification:** Aucune erreur SQL, aucune donnée secrète affichée.
**Alternative scenario:** Si `stripe_processed_events` est vide en local (paiements via formulaire carte test sans webhook CLI), l'expliquer et rappeler que `stripe-booking-lifecycle.e2e-spec.ts` prouve son remplissage exact sur webhook.
**Estimated duration:** 1 min 30
**Recovery procedure:** Aucune.
**Statut de vérification:** `[VÉRIFIÉ — CODE & BASE LIVE]`

---

### DEMO-101
**Scenario ID:** DEMO-101
**Functionality:** Inspection SQL de la sécurité : Contrainte GiST `EXCLUDE`, Triggers d'immuabilité, Audit Logs & MFA
**Objective:** Prouver au niveau catalogue système (`pg_constraint`, `pg_trigger`, `audit_logs`, `admin_mfa_elevations`, `passkey_credentials`) que l'intégrité et la sécurité reposent directement sur PostgreSQL.
**Prerequisites:** Terminal `psql` ouvert.
**Interface:** Terminal `psql` (lecture seule).
**Step-by-step actions:**
1. **Contraintes GiST anti-chevauchement & Triggers immuables :**
   ```sql
   SELECT conname, contype, pg_get_constraintdef(oid) AS definition
   FROM pg_constraint
   WHERE conrelid IN ('reservations'::regclass, 'vehicle_unavailability'::regclass)
     AND contype = 'x';

   SELECT tgname, tgrelid::regclass AS table_name, tgenabled
   FROM pg_trigger
   WHERE NOT tgisinternal
     AND tgrelid IN ('payments'::regclass, 'audit_logs'::regclass)
   ORDER BY tgname;
   ```
2. **Activité MFA Zero-Trust, Passkeys & Codes d'urgence (sans exposer les hachages !) :**
   ```sql
   SELECT u.email, count(pc.id) AS passkey_count, u.mfa_enrolled
   FROM users u
   LEFT JOIN passkey_credentials pc ON pc.user_id = u.id
   WHERE u.role IN ('admin', 'staff')
   GROUP BY u.id, u.email, u.mfa_enrolled;

   SELECT action, entity_type, entity_id, ip_address, created_at
   FROM audit_logs
   ORDER BY created_at DESC
   LIMIT 15;
   ```
**Expected result:** Affichage de la définition exacte de la contrainte d'exclusion GiST (`contype = 'x'`), des triggers actifs (`tgenabled = 'O'`) et des 15 dernières entrées d'audit.
**Professor explanation:** "At the database layer, PostgreSQL exclusion constraints mathematically prevent overlapping active reservations (`contype = 'x'`), while non-internal triggers lock payments and audit logs into strictly append-only history."
**Technical explanation:** Interrogation directe des tables système `pg_constraint` et `pg_trigger` de PostgreSQL 15.
**Verification:** Vérifier que `EXCLUDE USING gist` porte bien sur `vehicle_id` et `period` (`WITH &&`).
**Alternative scenario:** Montrer aussi `vehicle_unavailability_audit` : `SELECT vehicle_id, reason, release_reason, released_at FROM vehicle_unavailability_audit ORDER BY released_at DESC LIMIT 5;`.
**Estimated duration:** 1 min 30
**Recovery procedure:** Aucune.
**Statut de vérification:** `[VÉRIFIÉ — CODE & BASE LIVE]`

---

### DEMO-102
**Scenario ID:** DEMO-102
**Functionality:** Connexion complète Frontend -> BFF -> Backend -> PostgreSQL & Audit de santé DB
**Objective:** Démontrer l'audit automatisé d'intégrité du schéma (`npm run db:audit`) prouvant `0` FK non indexée et la cohérence globale.
**Prerequisites:** Terminal PowerShell dans `backend/`.
**Interface:** Terminal PowerShell.
**Step-by-step actions:**
1. Lancer la commande d'audit en lecture seule du dépôt :
   ```powershell
   cd "C:\Users\soulaimen pc\Downloads\LuxuaryCars-main\LuxuaryCars-main\backend"
   npm run db:audit
   ```
2. Commenter devant le professeur la sortie obtenue : comptages des tables principales, taille de la base, **`unindexed_fks: 0`**, et état du pipeline complet (Action navigateur -> BFF Cookie HttpOnly `/api/*` -> DTO ValidationPipe + Guards -> TypeORM/pg Transaction -> Contraintes & Triggers PostgreSQL).
**Expected result:** Sortie propre sans erreur affichant `unindexed_fks: 0`.
**Professor explanation:** "Our built-in database audit script inspects live PostgreSQL catalogs to verify row distribution across domains and confirm zero unindexed foreign keys across all 92 tables."
**Technical explanation:** `backend/database-audit.mjs` exécute des requêtes en lecture seule sur `pg_constraint`, `pg_index` et `information_schema`.
**Verification:** Présence explicite de `unindexed_fks: 0` dans la sortie console.
**Alternative scenario:** Si un fichier de sauvegarde doit être généré avant un test à risque : `npm run db:backup` suivi de `npm run db:backup:verify`.
**Estimated duration:** 1 min
**Recovery procedure:** Aucune.
**Statut de vérification:** `[VÉRIFIÉ — CODE & BASE LIVE]`
