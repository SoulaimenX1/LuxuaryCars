# Sequence Diagram — Real-Time SSE Notifications & Encrypted Email Outbox Delivery

Per-user SSE notification push (`InboxController`) with 25s heartbeat, 15m scheduled pickup/licence reminders, and AES-256-GCM outbox delivery + post-delivery token redaction.

- **Rendered SVG Preview:** [`10_EMAIL_OUTBOX_AND_SSE_NOTIFICATIONS.svg`](10_EMAIL_OUTBOX_AND_SSE_NOTIFICATIONS.svg)
- **Editable Mermaid Source:** [`10_EMAIL_OUTBOX_AND_SSE_NOTIFICATIONS.mmd`](10_EMAIL_OUTBOX_AND_SSE_NOTIFICATIONS.mmd)

```mermaid
sequenceDiagram
    autonumber
    actor User as Authenticated User
    participant FE as Frontend NotificationBell / /notifications
    participant SSE as InboxController (@Sse stream)
    participant Inb as InboxService (15m Reminder Scan)
    participant Out as EmailOutboxService (30s Worker)
    participant DB as PostgreSQL (user_notifications, customer_email_outbox, notification_delivery_logs)
    participant SMTP as SMTP / Mailpit Server

    FE->>SSE: GET /notifications/inbox/stream (JWT Bearer)
    SSE->>Inb: Subscribe(req.user.id)
    SSE-->>FE: { type: "connected" }
    loop Every 25s idle
        SSE-->>FE: { type: "ping" }
    end

    loop Every 15 minutes
        Inb->>DB: Query confirmed bookings at T-48h, T-24h, T-2h & expiring licences
        Inb->>DB: INSERT user_notifications ON CONFLICT DO NOTHING (dedup_key)
        Inb->>SSE: Publish event ONLY to userId's listeners
        SSE-->>FE: Push { type: "notification", item }
    end

    loop Every 30s (EMAIL_OUTBOX_SCAN_INTERVAL_MS)
        Out->>DB: Fetch pending/retryable customer_email_outbox rows
        Out->>Out: Decrypt enc:v1: AES-256-GCM body/html via HKDF key
        Out->>SMTP: Send email & dot-stuff body
        alt Delivery Succeeded
            Out->>DB: UPDATE body='[REDACTED AFTER DELIVERY]' & log in notification_delivery_logs
        else Temporary Failure (< maxAttempts=3)
            Out->>DB: Increment retry count with backoff delay (EMAIL_OUTBOX_BASE_DELAY_MS)
        end
    end
```
