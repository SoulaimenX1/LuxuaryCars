# LUXUAR Frontend Web Application

Next.js 16.3.8 (`App Router`, React 19.2.8) web interface and BFF proxy layer for LUXUAR, spanning public showroom browsing, live reservation checkout, customer account/billing portals, WebAuthn Passkey enrollment, and the multi-module Admin Control Centre across Porcelaine (light) and Obsidienne (dark) design tokens.

## Setup

```bash
npm ci
cp .env.example .env.local   # Optional: override NEXT_PUBLIC_API_URL / NEXT_PUBLIC_SITE_URL
npm run dev                  # http://localhost:3000
```

## Scripts

```bash
npm run dev                  # Start Next.js development server
npm run build                # Compile production bundle
npm run start                # Serve compiled production bundle
npx eslint . --max-warnings=0
npx tsc --noEmit
```

## Structure

- `src/app/` — App Router pages (`/` public fleet, `/vehicles/**`, `/login`, `/register`, `/mfa/verify`, `/account/**`, `/admin/**`, and BFF routes under `src/app/api/`)
- `src/components/` — Modular UI components (public showcase, booking flow, contract viewer, passkeys, customer account, admin consoles)
- `src/lib/` — Typed API client, auth session utilities, and canonical deep-link builders
- `public/` — Static branding assets and showcase photography
