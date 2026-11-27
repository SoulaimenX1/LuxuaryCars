# Production Build, Docker Status & Runtime Operations

## 1. Compiling & Starting Production Bundles

```bash
# Backend (NestJS SWC -> backend/dist/main.js)
cd backend
npm run build
npm run start:prod

# Frontend (Next.js Turbopack -> frontend/.next/)
cd ../frontend
npm run build
npm run start
```

## 2. Containerization / Docker Note

The repository currently contains **no `Dockerfile` or `docker-compose.yml`**; applications deploy directly as managed Node.js `24+` processes paired with PostgreSQL `15+`. In production, place TLS-terminating reverse proxy rules in front of `:3000` and `:3001` to add CSP/HSTS headers on Next.js SSR HTML responses and proxy `/api/*` seamlessly.

## 3. Active Background Workers Inside NestJS Runtime

| Worker | File | Interval | Purpose |
| :--- | :--- | :---: | :--- |
| Payment Expiration & Rental Auto-Activate | `finance/stripe-payment.service.ts` | `30s` | Cancels unpaid expired holds; activates eligible stays |
| Transactional Email Outbox | `notifications/email-outbox.service.ts` | `30s` | Decrypts `enc:v1:` payloads, sends SMTP/Mailpit, redacts body |
| No-Show Deadline Monitor | `reservations/no-show.service.ts` | `60s` | Marks uncollected bookings `no_show` past agency grace period |
| Auto-Archive Reconciliation | `reservations/reservation-auto-archive.service.ts` | `30s` | Archives settled finalized stays |
| Reminder Notifications Scan | `notifications/inbox.service.ts` | `15m` | Emits T-48h/T-24h/T-2h alerts & expiring licence reminders |
