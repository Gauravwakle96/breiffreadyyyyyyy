# BuildSignal 2.0 Architecture

BuildSignal is a universal AI Project Intelligence and Requirements Engineering platform built around **ProofChain Intelligence**: a deterministic Requirement-to-Release Proof Graph linking client requests and uploaded documents through architecture, implementation evidence, and release readiness.

## High-Level System Architecture

```text
Browser (React 19 + TypeScript + Vite 8 + Tailwind CSS v4)
  ├── Warm Cream / Botanical Green / Sunlight Yellow UI (16 views, 6 lazy-loaded)
  ├── Guest Demo Mode (localStorage fallback, 4 curated demo projects)
  ├── Authenticated Account Mode (HttpOnly cookie session + Bearer fallback)
  ├── Deterministic Engine (src/engine/deterministic.ts)
  └── Project-Scoped Context & Local Copilot (src/engine/context.ts)
          │
          ▼ HTTPS / JSON / Multipart
Express Server (server.ts, port 3000, attached Vite HMR WS in dev)
  ├── /api/health                 Server, active model & Gemini availability
  ├── /api/ai/usage               Request count, latency, tokens & redacted errors
  ├── /api/ai/config              Model & hourly cap updates (requireAuth)
  ├── /api/documents/parse        Rate-limited TXT/MD/CSV/PDF/DOCX parser (5 MB cap)
  ├── /api/auth/*                 scrypt + salt register, login, me, logout
  ├── /api/projects/*             Owner-scoped project CRUD (requireAuth)
  ├── /api/public/review/:token   Sanitized server-synced public client review endpoints
  └── /api/ai/*                   Server-side Gemini proxy (Zod + 90s timeout + retry)
          │
          ├── .buildsignal-data/store.json (schema v2, hashed sessions, atomic write, 0600)
          └── @google/genai (gemini-3.5-flash-lite default, gemini-helium selectable)
```

## Deterministic vs. AI Boundary

| Responsibility | Execution Layer | Reason |
| --- | --- | --- |
| Requirement extraction, domain inference, architecture, Copilot Q&A, blueprint section regen | Server-side Gemini (`@google/genai`) | Natural-language synthesis benefits from an LLM |
| Document parsing & chunking (TXT/MD/CSV/PDF/DOCX) | Server-side `server/contextEngine.ts` (self-contained) | Validates file types/sizes and extracts text safely for production Node |
| Project-scoped context retrieval & local Copilot fallback | Deterministic TS (`src/engine/context.ts`) | Prevents cross-project data leakage and works without an API key |
| Quote verification & character offsets | Deterministic TS (`verifyQuoteInSource`) | Prevents hallucinated citations from standing as Confirmed |
| Vagueness, numeric conflicts, duplicate pairs | Deterministic TS | Repeatable and testable across industries |
| Testability scoring & readiness formula | Deterministic TS | Auditable 100-point weighted breakdown with blockers |
| Dependency traversal & cycle detection | Deterministic TS (BFS + 3-color DFS) | Exact graph math with zero model drift |
| ProofChain coverage, invalidation & release gate | Deterministic TS | Guarantees changed requirements invalidate stale proofs |
| Auth hashing, persisted hashed sessions & owner isolation | Server Node `crypto.scrypt` + SHA-256 + `timingSafeEqual` | Passwords, sessions, and ownership checks stay strictly server-side |

## Core ProofChain & 2.0 Data Model

```text
Project
  ├── originalRequest (verbatim client text) + intake metadata
  ├── documents[] (ProjectDocument with parsed textContent & DocumentChunk[])
  ├── domainIntel (industry, domain, stakeholders, userRoles, constraints, userCorrected)
  ├── architecture (options, pros/trade-offs, entities, API boundaries, security, scalability)
  ├── copilotHistory[] (grounded messages with citedIds & source: gemini | local)
  ├── blueprintApprovedSections[] (locked section IDs preserved during regeneration)
  ├── requirements[] (evidenceQuote, sourceStart/End, verificationState, status, clientApproval)
  ├── scenarioGroups[] (options with explicit isEstimate: true, rewrittenRequirement)
  ├── acceptanceCriteria[] (given/when/then, testability report, executionStatus)
  ├── tasks[] (DevelopmentTask: Todo | In Progress | Done | Outdated, dependsOnTaskIds)
  ├── implementationEvidence[] (Commit | PR | API Test | Screenshot | Build Log | Manual Note | Deployment)
  ├── risks[] (severity, likelihood, score = S * L, status)
  ├── dependencies[] (derives | verifies | blocks | depends_on | impacts)
  ├── changeProposals[] (beforeText/afterText, impacted IDs, status)
  └── versions[] (immutable snapshots including tasks & implementationEvidence for rollback)
```

## API Reference

- `GET /api/health` — Returns `{ ok, geminiConfigured, model, persistenceMode }`.
- `GET /api/ai/usage` — Returns live AI request stats, average latency, hourly cap, active model, and redacted recent errors.
- `PATCH /api/ai/config` — Auth-protected (`requireAuth`) endpoint to switch allowed models (`gemini-3.5-flash-lite` | `gemini-helium`) or update hourly request cap.
- `POST /api/documents/parse` — Rate-limited multipart upload parser supporting `.txt`, `.md`, `.csv`, `.pdf` (`pdf-parse` v2), and `.docx` (`mammoth`), enforcing 5 MB size cap, empty/binary/encrypted rejection, and chunking.
- `POST /api/auth/register` — Creates a user (`email`, `displayName`, `password` min 8), issues a persisted SHA-256-hashed session (`HttpOnly` cookie + Bearer token).
- `POST /api/auth/login` — Verifies password with `scrypt` + `timingSafeEqual` and issues a session cookie + token.
- `GET /api/auth/me` — Returns `{ user }` for a valid session cookie or Bearer token (`401` otherwise).
- `POST /api/auth/logout` — Revokes the hashed session in store and clears the `HttpOnly` cookie.
- `GET /api/projects` — Lists projects owned by the authenticated user.
- `PUT /api/projects/:id` — Creates or updates a project if owned by the authenticated user (`403` cross-owner).
- `DELETE /api/projects/:id` — Deletes a project owned by the authenticated user (`403` cross-owner, `404` missing).
- `GET /api/public/review/:token` — Returns a sanitized review payload (no `ownerId`, email, or credentials).
- `POST /api/public/review/:token/comment` — Persists a validated client review comment to the server project record.
- `POST /api/public/review/:token/decision` — Persists a requirement's `clientApproval` state to the server project record.
- `POST /api/ai/analyze|domain|architecture|assistant|scenarios|criteria|impact|blueprint|blueprint-section` — Rate-limited structured Gemini endpoints validated via Zod with 90s timeout guard and 1 corrective retry.

## Security & Privacy Notes

- **API keys**: `GEMINI_API_KEY` stays strictly server-side; zero API key inputs exist in the UI.
- **Persisted hashed sessions**: Raw tokens are never stored on disk; `.buildsignal-data/store.json` keeps only SHA-256 digests with 12h TTL. `HttpOnly` cookies use `Secure; SameSite=None; Partitioned` over HTTPS and `SameSite=Lax` over local HTTP, with Origin checks on cookie-authenticated mutations.
- **Upload safety**: Extension allow-list, 5 MB limit, null-byte binary rejection for text extensions, encrypted/corrupt file handling, and filename sanitization.
- **Safe links & CSV safety**: Evidence links reject `javascript:`, `data:`, and `vbscript:` schemes; CSV exports neutralize spreadsheet formula prefixes (`=`, `+`, `-`, `@`, `\t`, `\r`).
- **Storage path safety**: `.buildsignal-data/store.json` is resolved inside the workspace data directory, guarded with `withDbLock`, written atomically with `0o600` permissions, and excluded from Git.
- **Production Node boot**: `server/contextEngine.ts` has zero imports from `src/engine/*`, allowing `NODE_ENV=production node server.ts` to boot cleanly on Node 22.
