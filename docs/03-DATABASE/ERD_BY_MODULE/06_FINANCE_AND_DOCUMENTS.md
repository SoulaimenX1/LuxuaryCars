# ERD — Payments, Security Deposits, Invoices & Documents

- **Domain Functionality:** Finance, Stripe Checkout & PDF Documents
- **Tables Covered (9):** [`payments`](../DATA_DICTIONARY.md#table-payments), [`security_deposits`](../DATA_DICTIONARY.md#table-security_deposits), [`additional_charges`](../DATA_DICTIONARY.md#table-additional_charges), [`invoices`](../DATA_DICTIONARY.md#table-invoices), [`invoice_items`](../DATA_DICTIONARY.md#table-invoice_items), [`credit_notes`](../DATA_DICTIONARY.md#table-credit_notes), [`stripe_processed_events`](../DATA_DICTIONARY.md#table-stripe_processed_events), [`documents`](../DATA_DICTIONARY.md#table-documents), [`document_events`](../DATA_DICTIONARY.md#table-document_events)
- **Rendered SVG Preview:** [`06_FINANCE_AND_DOCUMENTS.svg`](06_FINANCE_AND_DOCUMENTS.svg) · **Editable Mermaid Source:** [`06_FINANCE_AND_DOCUMENTS.mmd`](06_FINANCE_AND_DOCUMENTS.mmd)

```mermaid
erDiagram
    additional_charges {
        uuid id PK
        uuid rental_id FK
        charge_type type
        varchar description
        numeric amount
        uuid inspection_damage_id FK
        uuid created_by FK
        timestamptz created_at
    }
    credit_notes {
        uuid id PK
        varchar reference UK
        uuid invoice_id FK
        uuid rental_id FK
        numeric amount
        char currency
        text reason
        uuid document_id FK
        uuid issued_by FK
        timestamptz issued_at
        timestamptz created_at
    }
    document_events {
        uuid id PK
        uuid document_id FK,UK
        integer seq UK
        varchar event_type
        varchar from_status
        varchar to_status
        uuid actor_id FK
        varchar actor_role
        text reason
        jsonb metadata
        timestamptz server_ts
    }
    documents {
        uuid id PK
        uuid rental_id FK
        uuid invoice_id FK
        document_type type
        varchar file_name
        text storage_path UK
        varchar mime_type
        integer size_bytes
        char sha256
        uuid generated_by FK
        timestamptz created_at
        varchar reference
        document_status status
        integer revision
        uuid supersedes_id FK
        jsonb snapshot
        varchar signature_kind
        uuid signed_by FK
    }
    inspection_damages {
        uuid id PK
        uuid inspection_id FK
    }
    invoice_items {
        uuid id PK
        uuid invoice_id FK
        varchar description
        numeric quantity
        numeric unit_price
        numeric line_total
        uuid additional_charge_id FK
    }
    invoices {
        uuid id PK
        varchar invoice_number UK
        uuid rental_id FK
        invoice_status status
        char currency
        numeric subtotal
        numeric tax_rate
        numeric tax_amount
        numeric total_amount
        timestamptz issued_at
        uuid issued_by FK
        timestamptz created_at
        timestamptz updated_at
    }
    payments {
        uuid id PK
        uuid rental_id FK
        payment_type type
        payment_method method
        numeric amount
        char currency
        timestamptz paid_at
        varchar reference
        uuid recorded_by FK
        text notes
        timestamptz created_at
        uuid reservation_id FK
        varchar provider
        boolean is_simulated
        boolean is_demo
    }
    rentals {
        uuid id PK
        uuid reservation_id FK,UK
        uuid opened_by FK
        uuid closed_by FK
    }
    reservations {
        uuid id PK
        uuid customer_id FK
        uuid vehicle_id FK
        uuid decided_by FK
    }
    security_deposits {
        uuid id PK
        uuid rental_id FK,UK
        numeric amount
        deposit_status status
        numeric retained_amount
        text retention_reason
        timestamptz held_at
        timestamptz released_at
        timestamptz created_at
        timestamptz updated_at
        uuid reservation_id FK
    }
    stripe_processed_events {
        uuid id PK
        varchar event_id UK
        varchar event_type
        uuid reservation_id FK
        jsonb payload
        timestamptz created_at
    }
    users {
        uuid id PK
    }
    additional_charges ||--o{ invoice_items : "additional_charge_id"
    documents ||--o{ credit_notes : "document_id"
    documents ||--o{ document_events : "document_id"
    documents ||--o{ documents : "supersedes_id"
    inspection_damages ||--o{ additional_charges : "inspection_damage_id"
    invoices ||--o{ credit_notes : "invoice_id"
    invoices ||--o{ documents : "invoice_id"
    invoices ||--o{ invoice_items : "invoice_id"
    rentals ||--o{ additional_charges : "rental_id"
    rentals ||--o{ credit_notes : "rental_id"
    rentals ||--o{ documents : "rental_id"
    rentals ||--o{ invoices : "rental_id"
    rentals ||--o{ payments : "rental_id"
    rentals ||--o| security_deposits : "rental_id"
    reservations ||--o{ payments : "reservation_id"
    reservations ||--o{ security_deposits : "reservation_id"
    reservations ||--o{ stripe_processed_events : "reservation_id"
    users ||--o{ additional_charges : "created_by"
    users ||--o{ credit_notes : "issued_by"
    users ||--o{ document_events : "actor_id"
    users ||--o{ documents : "generated_by"
    users ||--o{ documents : "revoked_by"
    users ||--o{ documents : "signed_by"
    users ||--o{ invoices : "issued_by"
    users ||--o{ payments : "recorded_by"
```
