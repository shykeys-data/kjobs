# ADR-001: Kysely and plain SQL migrations instead of Prisma

Status: Accepted, 12 Dec 2026. Replaces ADR-004 in Developer Brief v2.0.

## Context
The brief chose Prisma. Prisma downloads a native schema engine from binaries.prisma.sh when it installs and when it migrates. The build machine could not reach that host, and the live server (DirectAdmin on CloudLinux, LiteSpeed) may block it too, or run a libc the prebuilt engine doesn't support. A deploy that depends on a download from a third-party host at install time is a deploy that can fail at 2am.

## Decision
- Query MySQL with Kysely 0.29 over the mysql2 driver. Both are plain JavaScript; nothing downloads at install.
- Keep the schema in numbered SQL files (`packages/db/migrations/NNN_name.sql`). A small runner applies each file once and records it in `schema_migrations`.
- Keep the table types by hand in `packages/db/src/types.ts`. Integration tests run against a real MySQL 8 database and catch drift.

## Consequences
- Good: no native engine, nothing fetched at install, queries stay typed, the SQL we run is the SQL we read.
- Cost: no auto-generated migrations. Each schema change means writing the SQL and updating the types in the same commit.
- Rollback: migrations only move forward. To undo one, write the next migration.
