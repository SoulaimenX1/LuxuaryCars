# Component Architecture — LUXUAR

- **Frontend Component Diagram:** [`02_FRONTEND_NEXTJS_COMPONENT_ARCHITECTURE.svg`](../04-UML/ARCHITECTURE/02_FRONTEND_NEXTJS_COMPONENT_ARCHITECTURE.svg) ([source](../04-UML/ARCHITECTURE/02_FRONTEND_NEXTJS_COMPONENT_ARCHITECTURE.mmd))
- **Backend UML Class Diagrams:** [docs/04-UML/CLASS/](../04-UML/CLASS/)

## Frontend Component Inventory (`frontend/src/`)

| Directory | File Count | Responsibility |
| :--- | :---: | :--- |
| `src/app/**/page.tsx` | `38` | Public showcase, auth screens, customer `/account/**`, admin `/admin/**` |
| `src/app/**/layout.tsx` | `12` | Root layout, `/account` portal shell, `/admin` sidebar shell, theme wrappers |
| `src/app/api/**/route.ts` | `95` | Server-side BFF proxies enforcing HTTP-only auth cookie injection & PDF streaming |
| `src/components/` | `40` TS/TSX (`59` w/ CSS) | Reusable primitives (`components/ui/`), `SearchParamsSync`, fleet showcase, booking configurator, contract PDF viewer, passkey controls |
| `src/lib/` | `17` `.ts` modules | `api.ts`, `server-auth.ts`, `deep-links.ts`, error normalization, booking date resolution |
| `src/proxy.ts` | `1` | Edge/middleware RBAC route enforcement & token refresh rotation |

## Backend Module Inventory (`backend/src/` — `22` Modules)

- **Core & Auth:** `app.module.ts`, `auth.module.ts`, `users.module.ts`, `profile.module.ts`, `customer-profiles.module.ts`
- **Fleet & Logistics:** `vehicles.module.ts`, `locations.module.ts`, `availability.module.ts`, `vehicle-movements.module.ts`, `delivery.module.ts`
- **Booking & Stay Lifecycle:** `reservations.module.ts`, `reservation-archive.module.ts`, `rentals.module.ts`, `returns.module.ts`, `premium.module.ts`
- **Finance & Intelligence:** `finance.module.ts`, `pricing.module.ts`, `dashboard.module.ts`
- **Operations & Security Admin:** `notifications.module.ts`, `admin-customers.module.ts`, `admin-security.module.ts`, `settings.module.ts`
