# System Architecture Diagram — Full-Stack LUXUAR Platform

End-to-end runtime topology showing Next.js `16.3.8` App Router + BFF, NestJS `12` modular API, PostgreSQL `15+`, Stripe, WebAuthn, and Mailpit/SMTP.

- **Rendered SVG Preview:** [`01_HIGH_LEVEL_SYSTEM_ARCHITECTURE.svg`](01_HIGH_LEVEL_SYSTEM_ARCHITECTURE.svg)
- **Editable Mermaid Source:** [`01_HIGH_LEVEL_SYSTEM_ARCHITECTURE.mmd`](01_HIGH_LEVEL_SYSTEM_ARCHITECTURE.mmd)

```mermaid
flowchart TB
    Browser["Web Browser / Mobile Client (Porcelaine & Obsidienne UI)"]

    subgraph FE ["Frontend Layer — Next.js 16.3.8 (Port 3000)"]
        Proxy["src/proxy.ts (RBAC Routing + Refresh Rotation)"]
        Pages["38 App Router Pages (Public / Account / Admin)"]
        BFF["95 BFF Route Handlers (/api/** + HTTP-Only Cookies)"]
    end

    subgraph BE ["Backend Layer — NestJS 12 REST & SSE API (Port 3001)"]
        HTTP["main.ts (Security Headers, Fetch-Metadata CSRF, ValidationPipe)"]
        Guards["AuthRateLimitGuard -> JwtAuthGuard -> RolesGuard -> MfaGuard + AdminZeroTrustInterceptor"]
        Mods["20 Business Modules / 32 Controllers (209 Endpoints) / 35 Services / PDF 1.4 Engine"]
        Sched["5 Background Schedulers (Stripe Expiry 30s, Outbox 30s, No-Show 60s, AutoArchive 30s, Reminders 15m)"]
    end

    subgraph Data ["Data & External Services"]
        PG[("PostgreSQL 15+ (92 Tables, 21 Enums, 17 Triggers, GiST EXCLUDE)")]
        Stripe["Stripe Payment Gateway & Webhooks"]
        SMTP["SMTP / Local Mailpit Email Relay"]
        WebAuthn["FIDO2 / WebAuthn Platform Authenticators"]
    end

    Browser -->|HTTPS / Cookies| Proxy
    Proxy --> Pages
    Pages --> BFF
    Browser -.->|Passkey Challenge| WebAuthn
    BFF -->|HTTP + Bearer JWT| HTTP
    HTTP --> Guards
    Guards --> Mods
    Mods --> PG
    Sched --> PG
    Mods -->|Checkout & HMAC Webhook| Stripe
    Sched -->|AES-256-GCM Decrypted Mail| SMTP
    Mods -->|SSE Stream| FE
```
