# BuildSignal Architecture

BuildSignal is an AI-assisted Project Intelligence and Requirements Engineering platform built around **ProofChain Intelligence**: a deterministic Requirement-to-Release Proof Graph linking client requests all the way to verified implementation evidence and release readiness.

## High-Level System Architecture

```text
Browser (React 19 + TypeScript + Vite + Tailwind CSS v4)
  ├── Guest Demo Mode (localStorage fallback, 4 curated demo projects)
  ├── Authenticated Account Mode (in-memory Bearer session token)
  └── ProofChain UI & Deterministic Engine (src/engine/deterministic.ts)
          │
          ▼ HTTPS / JSON
Express Server (server.ts, port 3000)
  ├── /api/health                 Server & Gemini availability check
  ├── /api/auth/*                 scrypt + salt register, login, me, logout
  ├── /api/projects/*             Owner-scoped project CRUD (Bearer required)
  ├── /api/public/review/:token   Sanitized public client review endpoints
  └── /api/ai/*                   Server-side Gemini proxy (Zod + retry)
          │
          ├── .buildsignal-data/store.json (atomic write, mode 0600, gitignored)
          └── @google/genai (ai.interactions.create, store: false)
```

## Deterministic vs. AI Boundary

| Responsibility | Execution Layer | Reason |
| --- | --- | --- |
| Requirement extraction, ambiguity suggestions, blueprint drafting | Server-side Gemini (`@google/genai`) | Natural-language reasoning benefits from an LLM |
| Quote verification & character offsets | Deterministic TS (`verifyQuoteInSource`) | Prevents hallucinated citations from standing as Confirmed |
| Vagueness, numeric conflicts, duplicate pairs | Deterministic TS | Repeatable and testable against regression suite |
| Testability scoring & readiness formula | Deterministic TS | Auditable 100-point weighted breakdown with blockers |
| Dependency traversal & cycle detection | Deterministic TS (BFS + 3-color DFS) | Exact graph math with zero model drift |
| ProofChain coverage, invalidation & release gate | Deterministic TS | Guarantees changed requirements invalidate stale proofs |
| Auth hashing & owner-scoped access checks | Server Node `crypto.scrypt` + `timingSafeEqual` | Passwords and ownership rules must never run in the browser |

## Core ProofChain Data Model

```text
Project
  ├── originalRequest (verbatim client text)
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
- `POST /api/auth/register` — Creates a user (`email`, `displayName`, `password` min 8) and returns `{ user, token }`.
- `POST /api/auth/login` — Verifies password with `scrypt` + `timingSafeEqual` and returns `{ user, token }`.
- `GET /api/auth/me` — Returns `{ user }` for a valid Bearer token (`401` otherwise).
- `POST /api/auth/logout` — Revokes the in-memory Bearer token.
- `GET /api/projects` — Lists projects owned by the authenticated user.
- `PUT /api/projects/:id` — Creates or updates a project if owned by the authenticated user (`403` cross-owner).
- `DELETE /api/projects/:id` — Deletes a project owned by the authenticated user (`403` cross-owner, `404` missing).
- `GET /api/public/review/:token` — Returns a sanitized review payload (no `ownerId`, email, or credentials).
- `POST /api/public/review/:token/comment` — Posts a validated client comment.
- `POST /api/public/review/:token/decision` — Updates a requirement's `clientApproval` state.
- `POST /api/ai/analyze|scenarios|criteria|impact|blueprint` — Rate-limited structured Gemini endpoints validated via Zod with 1 corrective retry.

## Security & Privacy Notes

- **API keys**: `GEMINI_API_KEY` stays strictly server-side; zero API key inputs exist in the UI.
- **Session tokens**: Stored in React memory only (never `localStorage` or `sessionStorage`). Refreshing signs out for safety.
- **Safe links**: Evidence references block `javascript:`, `data:`, and `vbscript:` schemes before rendering clickable links.
- **CSV export safety**: Spreadsheet formula prefixes (`=`, `+`, `-`, `@`, `\t`, `\r`) are neutralized.
- **Storage path safety**: `.buildsignal-data/store.json` is resolved and confined to the workspace data directory, written atomically with `0o600` permissions, and excluded from Git.
- **CORS**: No wildcard CORS headers are set on authenticated routes.
