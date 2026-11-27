# Stored Functions, Triggers, Sequences & Views

## Summary
- **Stored Functions:** `7`
- **Triggers:** `17`
- **Sequences:** `14`
- **Views:** `0` (legacy summary views intentionally dropped by migration `CleanUnusedViewsDemoTablesAndDuplicateIndexes1792705600000`)

## Integrity Highlights
- **Financial Audit Immutability:** `protect_financial_audit_log()` attached to `audit_logs` (`trg_financial_audit_immutable`) rejects `UPDATE` and `DELETE`.
- **Payment Ledger Immutability:** `reject_payment_mutation()` attached to `payments` (`trg_payments_append_only`) enforces append-only accounting entries.
- **Reservation vs Maintenance Mutual Exclusion:** `trg_reservation_vs_unavailability()` and `trg_unavailability_vs_reservation()` block conflicting maintenance windows and bookings symmetrically.
- **Odometer Monotonicity:** `trg_inspection_mileage()` prevents inspection mileage from decreasing below previously recorded vehicle mileage.

## PostgreSQL Sequences (14)

| Sequence Name | Data Type | Start | Increment | Max Value | Cycle |
| :--- | :--- | :---: | :---: | :--- | :---: |
| `audit_logs_id_seq` | `bigint` | 1 | 1 | 9223372036854775807 | NO |
| `contract_number_seq` | `bigint` | 1 | 1 | 9223372036854775807 | NO |
| `credit_note_number_seq` | `bigint` | 1 | 1 | 9223372036854775807 | NO |
| `delay_reference_seq` | `bigint` | 1 | 1 | 9223372036854775807 | NO |
| `document_event_seq` | `bigint` | 1 | 1 | 9223372036854775807 | NO |
| `incident_reference_seq` | `bigint` | 1 | 1 | 9223372036854775807 | NO |
| `invoice_number_seq` | `bigint` | 1 | 1 | 9223372036854775807 | NO |
| `mfa_verification_attempts_id_seq` | `bigint` | 1 | 1 | 9223372036854775807 | NO |
| `reassignment_reference_seq` | `bigint` | 1 | 1 | 9223372036854775807 | NO |
| `reservation_number_seq` | `bigint` | 1 | 1 | 9223372036854775807 | NO |
| `transport_mission_number_seq` | `bigint` | 1 | 1 | 9223372036854775807 | NO |
| `typeorm_migrations_id_seq` | `integer` | 1 | 1 | 2147483647 | NO |
| `vehicle_preparation_reference_seq` | `bigint` | 1 | 1 | 9223372036854775807 | NO |
| `vehicle_return_reference_seq` | `bigint` | 1 | 1 | 9223372036854775807 | NO |

## Active Table Triggers (17)

| Table | Trigger Name | Full Definition |
| :--- | :--- | :--- |
| [`audit_logs`](DATA_DICTIONARY.md#table-audit_logs) | `trg_financial_audit_immutable` | `CREATE TRIGGER trg_financial_audit_immutable BEFORE DELETE OR UPDATE ON audit_logs FOR EACH ROW EXECUTE FUNCTION protect_financial_audit_log()` |
| [`delivery_pricing_rules`](DATA_DICTIONARY.md#table-delivery_pricing_rules) | `trg_delivery_pricing_rules_updated_at` | `CREATE TRIGGER trg_delivery_pricing_rules_updated_at BEFORE UPDATE ON delivery_pricing_rules FOR EACH ROW EXECUTE FUNCTION set_updated_at()` |
| [`driver_profiles`](DATA_DICTIONARY.md#table-driver_profiles) | `trg_driver_profiles_updated_at` | `CREATE TRIGGER trg_driver_profiles_updated_at BEFORE UPDATE ON driver_profiles FOR EACH ROW EXECUTE FUNCTION set_updated_at()` |
| [`inspections`](DATA_DICTIONARY.md#table-inspections) | `trg_inspections_mileage` | `CREATE TRIGGER trg_inspections_mileage BEFORE INSERT ON inspections FOR EACH ROW EXECUTE FUNCTION trg_inspection_mileage()` |
| [`invoices`](DATA_DICTIONARY.md#table-invoices) | `trg_invoices_updated_at` | `CREATE TRIGGER trg_invoices_updated_at BEFORE UPDATE ON invoices FOR EACH ROW EXECUTE FUNCTION set_updated_at()` |
| [`payments`](DATA_DICTIONARY.md#table-payments) | `trg_payments_append_only` | `CREATE TRIGGER trg_payments_append_only BEFORE DELETE OR UPDATE ON payments FOR EACH ROW EXECUTE FUNCTION reject_payment_mutation()` |
| [`rentals`](DATA_DICTIONARY.md#table-rentals) | `trg_rentals_updated_at` | `CREATE TRIGGER trg_rentals_updated_at BEFORE UPDATE ON rentals FOR EACH ROW EXECUTE FUNCTION set_updated_at()` |
| [`reservation_service_points`](DATA_DICTIONARY.md#table-reservation_service_points) | `trg_reservation_service_points_updated_at` | `CREATE TRIGGER trg_reservation_service_points_updated_at BEFORE UPDATE ON reservation_service_points FOR EACH ROW EXECUTE FUNCTION set_updated_at()` |
| [`reservations`](DATA_DICTIONARY.md#table-reservations) | `trg_reservations_updated_at` | `CREATE TRIGGER trg_reservations_updated_at BEFORE UPDATE ON reservations FOR EACH ROW EXECUTE FUNCTION set_updated_at()` |
| [`reservations`](DATA_DICTIONARY.md#table-reservations) | `trg_reservations_vs_unavailability` | `CREATE TRIGGER trg_reservations_vs_unavailability BEFORE INSERT OR UPDATE OF vehicle_id, pickup_at, return_at, status ON reservations FOR EACH ROW EXECUTE FUNCTION trg_reservation_vs_unavailability()` |
| [`security_deposits`](DATA_DICTIONARY.md#table-security_deposits) | `trg_security_deposits_updated_at` | `CREATE TRIGGER trg_security_deposits_updated_at BEFORE UPDATE ON security_deposits FOR EACH ROW EXECUTE FUNCTION set_updated_at()` |
| [`service_zones`](DATA_DICTIONARY.md#table-service_zones) | `trg_service_zones_updated_at` | `CREATE TRIGGER trg_service_zones_updated_at BEFORE UPDATE ON service_zones FOR EACH ROW EXECUTE FUNCTION set_updated_at()` |
| [`transport_missions`](DATA_DICTIONARY.md#table-transport_missions) | `trg_transport_missions_updated_at` | `CREATE TRIGGER trg_transport_missions_updated_at BEFORE UPDATE ON transport_missions FOR EACH ROW EXECUTE FUNCTION set_updated_at()` |
| [`users`](DATA_DICTIONARY.md#table-users) | `trg_users_updated_at` | `CREATE TRIGGER trg_users_updated_at BEFORE UPDATE ON users FOR EACH ROW EXECUTE FUNCTION set_updated_at()` |
| [`vehicle_editorial_reviews`](DATA_DICTIONARY.md#table-vehicle_editorial_reviews) | `trg_editorial_reviews_updated` | `CREATE TRIGGER trg_editorial_reviews_updated BEFORE UPDATE ON vehicle_editorial_reviews FOR EACH ROW EXECUTE FUNCTION set_updated_at()` |
| [`vehicle_unavailability`](DATA_DICTIONARY.md#table-vehicle_unavailability) | `trg_unavailability_vs_reservations` | `CREATE TRIGGER trg_unavailability_vs_reservations BEFORE INSERT OR UPDATE OF vehicle_id, starts_at, ends_at ON vehicle_unavailability FOR EACH ROW EXECUTE FUNCTION trg_unavailability_vs_reservation()` |
| [`vehicles`](DATA_DICTIONARY.md#table-vehicles) | `trg_vehicles_updated_at` | `CREATE TRIGGER trg_vehicles_updated_at BEFORE UPDATE ON vehicles FOR EACH ROW EXECUTE FUNCTION set_updated_at()` |

## Stored PL/pgSQL Functions (7)

### `find_available_vehicles()`

```sql
CREATE OR REPLACE FUNCTION public.find_available_vehicles(p_from timestamp with time zone, p_to timestamp with time zone)
 RETURNS SETOF vehicles
 LANGUAGE sql
 STABLE
AS $function$

  SELECT v.*

  FROM vehicles v

  WHERE v.status = 'active'

    AND NOT EXISTS (

      SELECT 1 FROM reservations r

      WHERE r.vehicle_id = v.id

        AND r.status IN ('pending', 'confirmed', 'converted')

        AND r.period && tstzrange(p_from, p_to, '[)'))

    AND NOT EXISTS (

      SELECT 1 FROM vehicle_unavailability u

      WHERE u.vehicle_id = v.id

        AND u.period && tstzrange(p_from, p_to, '[)'));

$function$
```

### `protect_financial_audit_log()`

```sql
CREATE OR REPLACE FUNCTION public.protect_financial_audit_log()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
BEGIN
    IF OLD.action IN (
        'FINANCIAL_PAYMENT_RECORDED',
        'SECURITY_DEPOSIT_RECEIVED',
        'SECURITY_DEPOSIT_SETTLED',
        'FINANCIAL_CHARGE_RECORDED',
        'FINANCIAL_INVOICE_ISSUED'
    ) THEN
        RAISE EXCEPTION 'Financial audit records are immutable';
    END IF;
    RETURN OLD;
END; $function$
```

### `reject_payment_mutation()`

```sql
CREATE OR REPLACE FUNCTION public.reject_payment_mutation()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
BEGIN
    RAISE EXCEPTION 'Payment ledger records are append-only';
END; $function$
```

### `set_updated_at()`

```sql
CREATE OR REPLACE FUNCTION public.set_updated_at()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$

BEGIN

  NEW.updated_at := now();

  RETURN NEW;

END; $function$
```

### `trg_inspection_mileage()`

```sql
CREATE OR REPLACE FUNCTION public.trg_inspection_mileage()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
DECLARE
    handover_exists boolean;
    start_km integer;
BEGIN
    IF NEW.type = 'return' THEN
        SELECT EXISTS (
            SELECT 1 FROM inspections
            WHERE rental_id = NEW.rental_id AND type = 'handover'
        ), (
            SELECT mileage_km FROM inspections
            WHERE rental_id = NEW.rental_id AND type = 'handover'
            LIMIT 1
        )
        INTO handover_exists, start_km;

        IF NOT handover_exists THEN
            RAISE EXCEPTION 'A handover inspection is required before the return inspection';
        END IF;

        IF NEW.mileage_km IS NOT NULL AND start_km IS NOT NULL
           AND NEW.mileage_km < start_km THEN
            RAISE EXCEPTION 'Return mileage (%) is lower than handover mileage (%)', NEW.mileage_km, start_km;
        END IF;
    END IF;

    RETURN NEW;
END; $function$
```

### `trg_reservation_vs_unavailability()`

```sql
CREATE OR REPLACE FUNCTION public.trg_reservation_vs_unavailability()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
BEGIN
  IF NEW.status IN ('pending', 'awaiting_payment', 'confirmed', 'active_rental', 'converted') THEN
    PERFORM 1 FROM vehicles WHERE id = NEW.vehicle_id FOR UPDATE;
    IF EXISTS (
      SELECT 1 FROM vehicle_unavailability u
      WHERE u.vehicle_id = NEW.vehicle_id
        AND u.period && tstzrange(NEW.pickup_at, NEW.return_at, '[)')
    ) THEN
      RAISE EXCEPTION 'Vehicle % is unavailable during the requested period', NEW.vehicle_id
        USING ERRCODE = '23P01';
    END IF;
  END IF;
  RETURN NEW;
END;
$function$
```

### `trg_unavailability_vs_reservation()`

```sql
CREATE OR REPLACE FUNCTION public.trg_unavailability_vs_reservation()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
BEGIN
  PERFORM 1 FROM vehicles WHERE id = NEW.vehicle_id FOR UPDATE;
  IF EXISTS (
    SELECT 1 FROM reservations r
    WHERE r.vehicle_id = NEW.vehicle_id
      AND r.status IN ('pending', 'awaiting_payment', 'confirmed', 'active_rental', 'converted')
      AND r.period && tstzrange(NEW.starts_at, NEW.ends_at, '[)')
  ) THEN
    RAISE EXCEPTION 'Vehicle % has reservations during this period', NEW.vehicle_id
      USING ERRCODE = '23P01';
  END IF;
  RETURN NEW;
END;
$function$
```
