# 03 — PostgreSQL Database Overview

The LUXUAR platform runs on **PostgreSQL 15+** (database `luxury_car_rental`) with `synchronize: false` and `migrationsRun: false` configured in [createDatabaseConfig](../../backend/src/database/database.config.ts). All structural changes are managed through versioned TypeORM migrations and SQL integrity guards.

## Live Verified Database Metrics

| Metric | Verified Count | Architecture Notes |
| :--- | :---: | :--- |
| **Base Tables** | **92** | Partitioned across **12** logical domains in `public` schema |
| **Columns** | **1188** | Strictly typed columns incl. `uuid`, `citext`, `numeric(10,2)`, `timestamptz`, `tsrange`, `jsonb`, `bytea` |
| **PostgreSQL Extensions** | **2** | `btree_gist` (`1.7`, temporal range exclusion indexes) & `citext` (`1.6`, case-insensitive emails) |
| **Custom Enum Types** | **21** | Enforces valid workflow statuses, roles, charges, payment methods, and severities at storage level |
| **Constraints** | **589** | `PRIMARY KEY`, `FOREIGN KEY` (258 FK references), `UNIQUE`, `CHECK`, `EXCLUDE` |
| **Indexes** | **426** | `0` unindexed foreign keys, `0` redundant duplicate indexes, plus GiST exclusion indexes |
| **Sequences** | **14** | Auto-increment counters and human-readable business reference sequences (`RES-`, `INV-`, etc.) |
| **PL/pgSQL Functions & Triggers** | **7 / 17** | Reservation/maintenance overlap rejection, immutable audit logs & payments, odometer monotonicity |
| **Views** | **0** | Legacy summary views removed in `CleanUnusedViewsDemoTablesAndDuplicateIndexes1792705600000` |
| **TypeORM Entities vs Direct SQL** | **10 Entities** | Core tables use TypeORM `*.entity.ts` mappings; operational & analytical tables use parameterized TypeORM `DataSource` queries inside transactions |
| **Migrations** | **27 rows** | Recorded in `typeorm_migrations` across `25` TypeScript migration files |

## Pool & Timeout Hardening (`database.config.ts`)

- **Pool Size (`DB_POOL_MAX`):** `20` max connections (range `1..100`)
- **Idle Timeout (`DB_POOL_IDLE_TIMEOUT_MS`):** `30,000 ms`
- **Connection Timeout (`DB_POOL_CONNECTION_TIMEOUT_MS`):** `5,000 ms`
- **Statement Timeout (`DB_STATEMENT_TIMEOUT_MS`):** `15,000 ms`
- **Idle-in-Transaction Timeout (`DB_IDLE_IN_TRANSACTION_SESSION_TIMEOUT_MS`):** `30,000 ms`
- **TLS/SSL:** Configurable via `DB_SSL` and `DB_SSL_REJECT_UNAUTHORIZED`

## Database Documentation Index

- **[Global Entity-Relationship Diagram](GLOBAL_ERD.md)** ([`global-erd.svg`](global-erd.svg))
- **[Module ERDs (12 Domains)](ERD_BY_MODULE/)**
- **[Complete Data Dictionary (92 Tables)](DATA_DICTIONARY.md)**
- **[Table Relationships (258 FKs)](TABLE_RELATIONSHIPS.md)**
- **[Constraints (589)](CONSTRAINTS.md)** · **[Indexes (426)](INDEXES.md)**
- **[Triggers, Functions & Sequences](TRIGGERS_AND_FUNCTIONS.md)** · **[Enums (21)](ENUMS.md)**
- **[Migrations & Legacy Patches](MIGRATIONS.md)** · **[SQL Schemas Summary](SQL_SCHEMAS.md)** · **[Full DDL Export](create_all_tables.sql)**
