# ERD — Notifications, User Inbox & Encrypted Email Outbox

- **Domain Functionality:** SSE Real-Time Inbox & Transactional Email Outbox
- **Tables Covered (5):** [`notifications`](../DATA_DICTIONARY.md#table-notifications), [`user_notifications`](../DATA_DICTIONARY.md#table-user_notifications), [`notification_preferences`](../DATA_DICTIONARY.md#table-notification_preferences), [`customer_email_outbox`](../DATA_DICTIONARY.md#table-customer_email_outbox), [`notification_delivery_logs`](../DATA_DICTIONARY.md#table-notification_delivery_logs)
- **Rendered SVG Preview:** [`11_NOTIFICATIONS_AND_OUTBOX.svg`](11_NOTIFICATIONS_AND_OUTBOX.svg) · **Editable Mermaid Source:** [`11_NOTIFICATIONS_AND_OUTBOX.mmd`](11_NOTIFICATIONS_AND_OUTBOX.mmd)

```mermaid
erDiagram
    customer_email_outbox {
        uuid id PK
        uuid customer_id FK
        varchar subject
        text message
        varchar status
        timestamptz created_at
        timestamptz sent_at
        varchar event_key
        varchar template_type
        varchar recipient_email
        uuid notification_id FK
        integer attempt_count
        integer max_attempts
        timestamptz next_attempt_at
        text last_error
        timestamptz locked_at
        timestamptz updated_at
        text html_message
    }
    notification_delivery_logs {
        uuid id PK
        uuid notification_id FK
        varchar channel
        varchar status
        text error_message
        timestamptz created_at
    }
    notification_preferences {
        uuid user_id PK,FK
        boolean booking_updates
        boolean rental_reminders
        boolean fleet_news
        boolean email_enabled
        timestamptz updated_at
    }
    notifications {
        uuid id PK
        notification_type type
        varchar title
        text message
        uuid vehicle_id FK
        boolean is_published
        timestamptz created_at
    }
    user_notifications {
        uuid id PK
        uuid recipient_id FK,UK
        varchar category
        varchar priority
        varchar title
        text message
        varchar entity_type
        uuid entity_id
        varchar action_url
        varchar event_key UK
        timestamptz read_at
        timestamptz archived_at
        timestamptz created_at
        varchar notification_type
        varchar audience
        timestamptz delivered_at
    }
    users {
        uuid id PK
    }
    vehicles {
        uuid id PK
        uuid model_id FK
        uuid home_location_id FK
        uuid current_location_id FK
    }
    user_notifications ||--o{ customer_email_outbox : "notification_id"
    user_notifications ||--o{ notification_delivery_logs : "notification_id"
    users ||--o{ customer_email_outbox : "customer_id"
    users ||--o{ user_notifications : "recipient_id"
    users ||--o| notification_preferences : "user_id"
    vehicles ||--o{ notifications : "vehicle_id"
```
