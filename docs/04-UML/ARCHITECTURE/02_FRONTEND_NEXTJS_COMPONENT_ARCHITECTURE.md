# Component Diagram — Next.js 16 Frontend & BFF Structure

Organization of `frontend/src/` across App Router pages, `proxy.ts`, 40 component files (`59` assets), `17` `lib/` utilities, and `95` server BFF route handlers.

- **Rendered SVG Preview:** [`02_FRONTEND_NEXTJS_COMPONENT_ARCHITECTURE.svg`](02_FRONTEND_NEXTJS_COMPONENT_ARCHITECTURE.svg)
- **Editable Mermaid Source:** [`02_FRONTEND_NEXTJS_COMPONENT_ARCHITECTURE.mmd`](02_FRONTEND_NEXTJS_COMPONENT_ARCHITECTURE.mmd)

```mermaid
flowchart LR
    subgraph AppRouter ["frontend/src/app/ (38 Pages + 12 Layouts)"]
        PublicPages["Public & Auth Pages (15 routes)"]
        AccountPages["Customer Portal /account/** (7 routes)"]
        AdminPages["Admin Control Centre /admin/** (16 routes)"]
        BffApi["BFF Handlers /api/** (95 route.ts files)"]
    end

    subgraph LibLayer ["frontend/src/lib/ (17 Modules)"]
        ApiLib["api.ts & api-error / error-messages"]
        AuthLib["server-auth.ts & auth cookies"]
        DeepLinks["deep-links.ts (Canonical URL Builders & Validators)"]
        RecentBooking["recent-booking-dates.ts"]
    end

    subgraph Components ["frontend/src/components/ (40 Component Files)"]
        UiKit["ui/ Design System Primitives (AppButton, AppAlert, AppBadge, AppField...)"]
        NavSync["SearchParamsSync.tsx & Theme / Navbar / NotificationBell"]
        DomainComps["Catalog, Booking, Contract Viewer, Passkey & Admin Controls"]
    end

    Edge["frontend/src/proxy.ts (Session Refresh & Role Redirects)"]

    Edge --> PublicPages
    Edge --> AccountPages
    Edge --> AdminPages
    PublicPages --> Components
    AccountPages --> Components
    AdminPages --> Components
    Components --> DeepLinks
    Components --> BffApi
    BffApi --> AuthLib
    BffApi --> ApiLib
```
