# LUXUAR Platform — Complete Technical Documentation (`START_HERE`)

Welcome to the master technical documentation portal for **LUXUAR**, a full-stack luxury automotive rental, reservations, payments, Zero-Trust security, and fleet intelligence platform built with **Next.js `16.3.8`**, **NestJS `12`**, **TypeScript**, and **PostgreSQL `15+`**.

> All metrics, diagrams, OpenAPI specifications, ERDs, and test records in this `docs/` system are generated directly from verified live codebase AST parsing and PostgreSQL `15+` catalog inspection.

---

## Navigation Guide

| Section | Directory / File | Contents & Audience |
| :--- | :--- | :--- |
| **01 · System Architecture** | [`01-SYSTEM/`](01-SYSTEM/PROJECT_OVERVIEW.md) | [Project Overview](01-SYSTEM/PROJECT_OVERVIEW.md), [System Architecture](01-SYSTEM/SYSTEM_ARCHITECTURE.md), [Component Architecture](01-SYSTEM/COMPONENT_DIAGRAM.md), [Deployment Architecture](01-SYSTEM/DEPLOYMENT_DIAGRAM.md), [Roles & Permissions](01-SYSTEM/ROLES_AND_PERMISSIONS.md) |
| **02 · Functionalities (`16` Modules)** | [`02-FUNCTIONALITIES/`](02-FUNCTIONALITIES/README.md) | Complete module-by-module specifications covering operations, business rules, FE pages, BE components, endpoints, tables, UML links, errors & tests |
| **03 · PostgreSQL Database (`92` Tables)** | [`03-DATABASE/`](03-DATABASE/DATABASE_OVERVIEW.md) | [Database Overview](03-DATABASE/DATABASE_OVERVIEW.md), [Global ERD](03-DATABASE/GLOBAL_ERD.md), [12 Module ERDs](03-DATABASE/ERD_BY_MODULE/), [Complete Data Dictionary](03-DATABASE/DATA_DICTIONARY.md), [Table Relationships](03-DATABASE/TABLE_RELATIONSHIPS.md), [Constraints](03-DATABASE/CONSTRAINTS.md), [Indexes](03-DATABASE/INDEXES.md), [Triggers & Functions](03-DATABASE/TRIGGERS_AND_FUNCTIONS.md), [Enums](03-DATABASE/ENUMS.md), [Migrations](03-DATABASE/MIGRATIONS.md), [Executable DDL](03-DATABASE/create_all_tables.sql) |
| **04 · UML Diagrams (`43` Rendered SVGs)** | [`04-UML/`](04-UML/) | [Use Case Diagrams](04-UML/USE_CASE/01_GLOBAL_USE_CASE.md), [AST Class Diagrams](04-UML/CLASS/01_DOMAIN_ENTITIES_CLASS.md), [Sequence Diagrams](04-UML/SEQUENCE/01_REGISTRATION_AND_EMAIL_VERIFICATION.md), [Activity Diagrams](04-UML/ACTIVITY/01_BOOKING_TO_PAYMENT_ACTIVITY.md), [State Diagrams](04-UML/STATE/01_RESERVATION_LIFECYCLE_STATE.md), [Architecture Diagrams](04-UML/ARCHITECTURE/01_HIGH_LEVEL_SYSTEM_ARCHITECTURE.md) |
| **05 · API Reference & OpenAPI 3.1** | [`05-API/`](05-API/API_REFERENCE.md) | [Complete API Reference](05-API/API_REFERENCE.md) (`209` Backend + `95` Next.js BFF routes) & [OpenAPI 3.1 YAML](05-API/openapi.yaml) |
| **06 · Security & Zero-Trust MFA** | [`06-SECURITY/`](06-SECURITY/SECURITY_ARCHITECTURE.md) | [Security Architecture](06-SECURITY/SECURITY_ARCHITECTURE.md), [Zero-Trust MFA, Passkeys & Break-Glass Recovery](06-SECURITY/ZERO_TRUST_MFA_AND_PASSKEYS.md), [Threat Model & Residual Gaps](06-SECURITY/THREAT_MODEL_AND_HARDENING.md) |
| **07 · Testing & Quality Verification** | [`07-TESTING/`](07-TESTING/TESTING_OVERVIEW.md) | [Testing Strategy & Results](07-TESTING/TESTING_OVERVIEW.md) (`45` unit specs / `457` tests, `11` E2E specs / `106` tests, Playwright E2E) |
| **08 · Deployment & Operations** | [`08-DEPLOYMENT/`](08-DEPLOYMENT/INSTALLATION_AND_CONFIG.md) | [Installation & Env Setup](08-DEPLOYMENT/INSTALLATION_AND_CONFIG.md), [Production Builds & Runtime](08-DEPLOYMENT/PRODUCTION_BUILD_AND_RUNTIME.md), [CI/CD, Backups & Recovery](08-DEPLOYMENT/CICD_BACKUP_AND_RECOVERY.md) |
| **09 · Audit & Rebuild Report** | [`AUDIT_AND_DOCUMENTATION_REPORT.md`](AUDIT_AND_DOCUMENTATION_REPORT.md) | Executive audit summary, defect analysis, removed legacy artifacts, coverage matrix, and test records |

---

## Verified Quick Metrics

- **Backend (`backend/`):** `22` NestJS modules · `32` controllers (`29` files) · `209` REST/SSE endpoints · `35` services · `45` DTO files · `10` TypeORM entity classes · `45` unit test files (`457` tests) · `11` E2E suites (`106` tests)
- **Frontend (`frontend/`):** `38` App Router pages · `12` layouts · `95` BFF `/api/**` routes · `40` TS/TSX component modules (`59` files) · `17` `lib/` utilities · edge RBAC `src/proxy.ts`
- **PostgreSQL (`15+`):** `92` tables · `1,188` columns · `21` custom enums · `589` constraints (`258` FK references) · `426` indexes (`0` unindexed FKs) · `14` sequences · `7` functions · `17` triggers · `27` executed migration entries (`25` `.ts` files)
