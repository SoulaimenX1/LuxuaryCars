# ERD — Platform Settings, Dynamic Pricing Config & Migrations

- **Domain Functionality:** Platform Configuration, Dynamic Pricing Rules & Schema Tracking
- **Tables Covered (2):** [`platform_settings`](../DATA_DICTIONARY.md#table-platform_settings), [`typeorm_migrations`](../DATA_DICTIONARY.md#table-typeorm_migrations)
- **Rendered SVG Preview:** [`12_PLATFORM_SETTINGS_AND_MIGRATIONS.svg`](12_PLATFORM_SETTINGS_AND_MIGRATIONS.svg) · **Editable Mermaid Source:** [`12_PLATFORM_SETTINGS_AND_MIGRATIONS.mmd`](12_PLATFORM_SETTINGS_AND_MIGRATIONS.mmd)

```mermaid
erDiagram
    platform_settings {
        varchar key PK
        text value
        varchar category
        text description
        uuid updated_by FK
        timestamptz updated_at
    }
    typeorm_migrations {
        integer id PK
        bigint timestamp
        varchar name
    }
    users {
        uuid id PK
    }
    users ||--o{ platform_settings : "updated_by"
```
