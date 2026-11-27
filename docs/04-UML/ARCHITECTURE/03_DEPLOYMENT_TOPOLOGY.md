# Deployment & Operations Topology Diagram

Runtime services, GitHub Actions CI & nightly backup pipelines, local CLI operational tooling, and database backup storage.

- **Rendered SVG Preview:** [`03_DEPLOYMENT_TOPOLOGY.svg`](03_DEPLOYMENT_TOPOLOGY.svg)
- **Editable Mermaid Source:** [`03_DEPLOYMENT_TOPOLOGY.mmd`](03_DEPLOYMENT_TOPOLOGY.mmd)

```mermaid
flowchart LR
    subgraph ClientTier ["Client Tier"]
        Users["Browsers (Desktop / Mobile 320px-1920px)"]
    end

    subgraph AppHost ["Application Host (Node.js 24 LTS)"]
        NextProd["Next.js Production Server (:3000)"]
        NestProd["NestJS Compiled API node dist/main (:3001)"]
        OpsCli["Ops CLI: migration:run, create-admin, recover-admin-mfa, backup-db.mjs"]
    end

    subgraph DbHost ["PostgreSQL 15+ Server (:5432)"]
        LiveDB[("luxury_car_rental (SSL Configurable, Pool Max 20)")]
        BackupStore[("backend/backups/*.pgdump + .sha256")]
    end

    subgraph CI ["GitHub Actions Workflows"]
        CiJob["ci.yml: oxlint, tsc, unit tests, nest build, eslint, next build"]
        Nightly["nightly-db-backup.yml (02:30 UTC): pg_dump + pg_restore --list + SHA-256"]
    end

    Users -->|HTTPS| NextProd
    NextProd -->|Internal HTTP / REST + SSE| NestProd
    NestProd --> LiveDB
    OpsCli --> LiveDB
    OpsCli --> BackupStore
    Nightly -->|Creates & Verifies| BackupStore
```
