# BuildSignal

> **From Client Request to Verified Product.**

BuildSignal is an AI-assisted Project Intelligence and Requirements Engineering platform powered by **ProofChain Intelligence** — connecting every client quote through requirements, acceptance criteria, development tasks, implementation evidence, test results, and release readiness.

## Core Principle

**AI assists reasoning; deterministic code enforces correctness.** BuildSignal never presents assumptions as confirmed requirements, rejects unverified quotations, and refuses to mark a project **Release Ready** while linked tasks, evidence, or tests are missing, failed, or outdated.

## Key Capabilities

- **ProofChain Intelligence**: Interactive Requirement-to-Release inspector linking quotes, acceptance criteria, development tasks, implementation evidence (commit/PR/test/note with safe URL validation), and test execution status.
- **Flagship Transit Demo**: Pre-loaded **Public Transportation Ticket Booking & Vehicle Tracking** project with a 1-click change proposal (*periodic 30s → live real-time tracking*) that marks affected tasks and evidence `Outdated`, resets tests, and preserves `v1` for instant rollback.
- **Evidence Vault & Testability Intelligence**: Exact/normalized substring verification with character offsets, vagueness detection, conflict checks, duplicate detection, and Given/When/Then testability scoring.
- **Scenario Simulator & Risk Matrix**: Compare interpretations of vague terms with explicit planning-estimate labels, interactive `Severity × Likelihood` risk matrix, and automated snapshot versioning.
- **Accounts & Persistence**: Guest Demo Mode works immediately in browser `localStorage`; optional server-backed accounts use `scrypt` password hashing, random per-user salts, in-memory Bearer sessions, owner-scoped CRUD (`/api/projects/*`), and sanitized public review links (`/api/public/review/:token`).
- **Real Exports & Evaluation**: Live **Release Proof Report**, formula-safe CSV, Markdown blueprint, JSON snapshot, print-to-PDF layout, and a 20-scenario deterministic regression runner.

## Scripts

```bash
npm install
npm run dev      # Starts Express + Vite on http://localhost:3000
npm run test     # Runs Vitest unit, ProofChain, auth/security & 20-scenario regression tests
npm run lint     # TypeScript type-check (tsc --noEmit)
npm run build    # Builds production frontend bundle to dist/
npm run start    # Starts production Express server
```

## Documentation

- [ARCHITECTURE.md](./ARCHITECTURE.md) — System design, API routes, deterministic vs. AI boundary, and security notes.
- [SUBMISSION.md](./SUBMISSION.md) — 3-minute ProofChain demo script, honest reference check disclosure, and implemented vs. partial status matrix.
