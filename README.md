# BuildSignal 2.0

> **From Client Request to Verified Product.**

BuildSignal is a universal, customer-driven AI Project Intelligence and Requirements Engineering platform powered by **ProofChain Intelligence** — connecting every client quote and uploaded brief through requirements, architecture options, acceptance criteria, development tasks, implementation evidence, test results, and release readiness.

## Core Principle

**AI assists reasoning; deterministic code enforces correctness.** BuildSignal never presents assumptions as confirmed requirements, rejects unverified quotations, isolates project documents per project, and refuses to mark a project **Release Ready** while linked tasks, evidence, or tests are missing, failed, or outdated.

## Key Capabilities

- **Universal Project Intake & Document Parsing**: Guided multi-step intake with drag-and-drop uploads (`.txt`, `.md`, `.csv`, `.pdf`, `.docx`, up to 5 MB) parsed server-side via `/api/documents/parse` and chunked into project-scoped context.
- **Dynamic Domain & Architecture Intelligence**: Infers industry, domain, stakeholders, user roles, and operational constraints with inline **Correct Domain** editing, plus stack options, trade-offs, DB entities, API boundaries, scalability, and security notes.
- **Project-Scoped Copilot**: Conversational Q&A grounded exclusively in the active project's requirements, evidence, risks, and uploaded chunks — with honest `Gemini Grounded` vs. `Deterministic Local Query` badges and cited IDs.
- **ProofChain Intelligence & Traceability Graph**: Interactive SVG graph (`Client Request → Source Quote → Req → Criteria → Tasks → Impl. Proof → Tests → Release Gate`) plus automatic invalidation when a requirement changes (*periodic 30s → live real-time tracking*) and 1-click `v1` rollback.
- **Evidence Vault, Scenarios & Testability**: Exact/normalized substring verification with character offsets, vagueness/conflict/duplicate detection, `isEstimate: true` planning-estimate scenario options, and Given/When/Then testability scoring.
- **Blueprint Section Locking & Live Client Review**: Per-section Approve/Lock and AI Regenerate controls inside Blueprint, plus token-scoped server-synced Client Review rooms (`/?review=<token>`).
- **Accounts, Security & Operations**: `scrypt` password hashing with random per-user salts, persisted SHA-256-hashed `HttpOnly` cookie sessions (12h TTL) with Bearer fallback, Origin CSRF checks on cookie mutations, owner-scoped CRUD (`/api/projects/*`), auth-protected `PATCH /api/ai/config`, and live AI usage telemetry.
- **Warm Accessible Workspace**: Light warm cream (`#FCFBF7`), botanical green (`#1F7A53`), and sunlight yellow (`#EAB308`) design system with compositor-only motion honoring `prefers-reduced-motion` and lazy-loaded heavy views.
- **Real Exports & Evaluation**: Live **Release Proof Report**, formula-safe CSV, Markdown blueprint, JSON snapshot, print-to-PDF layout, and automated multi-industry deterministic test suites.

## Gemini Configuration

BuildSignal defaults to `gemini-3.5-flash-lite` (fast free-tier model, server-side only via `GEMINI_API_KEY`) with `gemini-helium` selectable by signed-in users from **Settings**. No API key inputs appear in the browser UI.

## Scripts

```bash
npm install
npm run dev      # Starts Express + Vite on http://localhost:3000
npm run test     # Runs Vitest unit, ProofChain, context, parser, multi-industry & auth tests
npm run lint     # TypeScript type-check (tsc --noEmit)
npm run build    # Builds production frontend bundle to dist/
npm run start    # Starts production Express server
```

## Documentation

- [ARCHITECTURE.md](./ARCHITECTURE.md) — System design, API routes, deterministic vs. AI boundary, and security notes.
- [SUBMISSION.md](./SUBMISSION.md) — 3-minute ProofChain demo script, honest reference check disclosure, and implemented vs. partial status matrix.
