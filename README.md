# BuildSignal

> **Turn vague ideas into testable, build-ready projects.**

BuildSignal transforms unstructured client project requests into verified, testable, implementation-ready specifications — uniting **Evidence Verification**, **Scenario Simulation**, **Deterministic Testability Intelligence**, **Dependency Impact & Version Control**, a **Simulated Client Review Room**, and a **20-Scenario Regression Evaluation Runner**.

## Core Principle

**AI assists reasoning; deterministic code enforces correctness.** BuildSignal never presents an assumption as a confirmed client requirement and never marks a requirement ready until someone can objectively verify it.

## Architecture

- **Frontend (`src/`)**: React 19, TypeScript, Vite, Tailwind CSS v4, Recharts, Lucide icons.
- **Deterministic Engine (`src/engine/deterministic.ts`)**: Pure TypeScript modules handling exact/normalized quote verification, character-offset extraction, vagueness flagging, numeric/timeline conflict detection, Jaccard duplicate detection, weighted readiness scoring, `Severity × Likelihood` risk scoring, testability checks, and BFS dependency impact traversal.
- **Server Proxy (`server.ts`)**: Express server hosting all Gemini API calls server-side via `@google/genai` (`ai.interactions.create`, model `gemini-helium`, `store: false`), strict JSON Schema output, Zod validation with corrective retry, rate limiting, and Vite dev middleware.
- **Persistence (`src/services/storage.ts`)**: Versioned browser `localStorage` storing projects, scenario decisions, criteria, risks, comments, change proposals, and restorable baseline snapshots.
- **Exports (`src/engine/exports.ts`)**: Real downloadable **CSV** (Requirements & Criteria), **Markdown** (Blueprint), **JSON** (Full Snapshot), and styled **Printable PDF** (`window.print()`).

## Three Signature Differentiators

1. **Requirement Scenario Simulator** — Compares alternative interpretations of vague wording (e.g., 500 vs. 5,000 vs. 50,000 concurrent users; Razorpay vs. Stripe; Email/Password vs. OAuth SSO), displays illustrative technical/testing trade-offs, logs decisions, rewrites the requirement, and saves a restorable snapshot.
2. **Testability Intelligence** — Deterministically checks observable behavior verbs, numeric thresholds/HTTP status assertions, preconditions, expected outcomes, and verification methods. Subjective wording like *"fast"* or *"modern"* fails as `Not Testable`.
3. **Requirement Impact Graph & Version Control** — Interactive layered SVG graph tracing `Original Request -> Requirements -> Acceptance Criteria -> Risks`, paired with a Change Proposal workbench (before/after diff, human approve/reject/clarify, blast-radius traversal) and one-click snapshot rollback.

## Setup & Scripts

```bash
npm install
npm run dev      # Starts Express + Vite on http://localhost:3000
npm run test     # Runs Vitest unit & 20-scenario regression evaluation suite
npm run lint     # TypeScript type-check (tsc --noEmit)
npm run build    # Builds production frontend bundle to dist/
npm run start    # Starts server in production mode
```

### Environment Variables

See `.env.example`:
- `GEMINI_API_KEY`: Server-side API key used exclusively by `server.ts`. Never exposed in client bundles or shared review links.

## 3-Minute Judge Demonstration Guide

1. Open **Home** with the pre-loaded **E-Commerce Storefront Platform** sample (no API key required).
2. Open **Evidence Vault** to inspect exact character-offset highlighting, rejected quotes, and copyable client clarification questions.
3. Open **Scenarios**, compare Tier A / B / C for *"fast and support many users"*, and lock an interpretation. Watch the requirement update, `AC-005` testability recalculate, and a new version snapshot save.
4. Open **Impact & Versions**, click `REQ-004` to trace blast radius, review `CHG-001` (Switch to Google & Apple SSO), approve & apply, then test **Restore** on `v1`.
5. Open **Validation & Eval** to inspect the transparent readiness formula and run all **20 deterministic regression scenarios** live.
6. Open **Client Review** to approve requirements as a simulated client, then export the spec from **Exports**.

## Known Limitations & Disclosures

- Persistence is browser-local (`localStorage`), not a multi-user cloud database.
- The **Client Review Room** runs as a clearly labeled local simulation (not authenticated multi-user collaboration).
- Risk scores and scenario infrastructure descriptions are illustrative planning estimates — BuildSignal does not execute real load tests, security audits, or regulatory certifications.
