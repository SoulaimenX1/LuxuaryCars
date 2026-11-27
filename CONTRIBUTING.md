# Contributing to LUXUAR

Thank you for contributing to LUXUAR. Please follow these engineering standards before submitting a pull request.

## Development Setup

1. Ensure **Node.js 24+** (`.nvmrc`) and **PostgreSQL 15+** are installed.
2. Copy `backend/.env.example` to `backend/.env` and configure local database and test credentials.
3. Optional: copy `frontend/.env.example` to `frontend/.env.local` if running on non-default ports.
4. Install dependencies in both `backend/` and `frontend/`.
5. Apply backend database migrations (`cd backend && npm run migration:run`).

## Engineering Standards

- **Migrations:** Never introduce runtime DDL or ad-hoc SQL patch files for new changes; author explicit TypeORM migrations in `backend/src/database/migrations/`.
- **Type Safety & Linting:** All changes must pass strict `tsc --noEmit`, `oxlint --type-aware`, and `eslint . --max-warnings=0`.
- **Module Boundaries:** Preserve NestJS dependency injection boundaries and keep ESM `.js` extensions on relative imports in `backend/src/`.
- **Security:** Do not commit `.env*` secrets, database dumps, or bypass authentication/MFA/PostgreSQL overlap constraints.

## Required Verification Before Merging

### Backend (`backend/`)
```bash
npm run lint
npx tsc --noEmit
npm run build
npm run test
npm run test:e2e
```

### Frontend (`frontend/`)
```bash
npx eslint . --max-warnings=0
npx tsc --noEmit
npm run build
```

## Pull Request Process

1. Keep PRs focused, with clear summaries and linked test evidence.
2. Update relevant documentation (`docs/`, `.env.example`) when changing API contracts, env configuration, or schema design.
3. Ensure all `.github/workflows/ci.yml` checks pass cleanly.
