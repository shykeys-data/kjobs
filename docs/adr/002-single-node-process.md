# ADR-002: One Node process for the API and the web pages, a cron job for the worker

Status: Accepted, 12 Dec 2026.

## Context
The host gives each DirectAdmin account one Node.js app behind LiteSpeed, 8 MySQL connections per user, and no Redis or Docker. Staging and live share those 8 connections.

## Decision
- NestJS serves `/api/*` and mounts React Router's server-side request handler for every other path. Page loaders call the core services directly through `getLoadContext`, with no HTTP hop.
- Background work runs in a separate entry (`apps/server/dist/worker.js`) started by cron every 5 minutes. It takes a MySQL lock (`GET_LOCK('kjobs_worker')`) so two runs never overlap, and stops itself after 4 minutes.
- Tasks live in a MySQL `tasks` table, claimed with `FOR UPDATE SKIP LOCKED`.
- Connection budget: web 3, worker 2, staging 2, leaving 1 spare for a manual session.

## Consequences
- Good: one thing to restart, no queue service to run, works on shared hosting.
- Cost: imports wait up to 5 minutes after they fall due. That is fine for job listings.
- If traffic outgrows one process, move to a VPS and run the same entries under a process manager. No code changes needed.
