# BuildSignal

> **From Client Request to Verified Product.**

BuildSignal is a universal, customer-driven AI Project Intelligence and Requirements Engineering platform powered by **ProofChain Intelligence** — connecting every client quote, Hinglish/English WhatsApp brief, screenshot, and uploaded document through requirements, architecture options, acceptance criteria, development tasks, implementation evidence, client sign-off workbooks, test results, and release readiness.

## Core Principle

**AI assists reasoning; deterministic code enforces correctness.** BuildSignal never presents assumptions as confirmed requirements, masks local PII before outbound Gemini calls (`PII Shield`), rejects unverified quotations and tampered spreadsheets, isolates project documents per project, and refuses to mark a project **Release Ready** while linked tasks, evidence, or tests are missing, failed, or outdated.

## Key Capabilities

- **Brief Mode (5 Views) & ProofChain Mode (All 17 Views)**: Switch cleanly between focused stakeholder review (`Home`, `Requirements`, `Client Review`, `Blueprint`, `Exports`) and full engineering traceability.
- **Universal Project Intake, Hinglish Threads & Screenshot OCR**: Drag-and-drop uploads (`.txt`, `.md`, `.csv`, `.pdf`, `.docx`, `.png`, `.jpg`, `.webp`, up to 5 MB) with magic-byte checks, `WhatsApp Hinglish` multi-message parsing, and multimodal Gemini Vision OCR (`/api/documents/ocr`).
- **Browser-Local PII Shield & Privacy Dashboard**: Masks emails, phones, UPI IDs, GSTIN, PAN, Aadhaar, PINs, addresses, and labeled names before outbound Gemini calls (`store: false`), while keeping the restoration lookup strictly in browser memory. Inspect behavior interactively in **Privacy & Trust**.
- **Protected 5-Sheet Excel Round-Trip (`.xlsx`)**: Export a styled 5-sheet sign-off workbook (`Client Clarifications`, `Overview & Integrity`, `Confirmed & Scoped`, `Tasks & Acceptance`, `Quote & Proof Audit`), let clients pick dropdown decisions offline, and re-import verified replies cleanly with formula injection & ID checks (`/api/export/xlsx`, `/api/import/xlsx`).
- **ProofChain Traceability, 7-Question Integrity Audit & GitHub Verification**: Clickable SVG traceability graph, filterable **Requirement Integrity Matrix**, SSRF-safe `/api/evidence/verify-github` Commit/PR metadata + relevance scoring, automatic invalidation on scope changes, and 1-click `v1` rollback.
- **Dynamic Domain, Copilot & Testability**: Industry-agnostic domain classification, architecture trade-offs, grounded Project Copilot, 26-case deterministic validation benchmark (`EV-01`–`EV-26`), and formula-safe exports.
- **Accounts & Security**: `scrypt` salted password hashing, SQLite WAL persistence (`.buildsignal-data/buildsignal.db`), SHA-256-hashed `HttpOnly` cookie sessions (`SameSite=None; Partitioned` over HTTPS), CSRF header + Origin checks, and token-scoped server-synced Client Review links (`/?review=<token>`).

## Gemini Configuration

BuildSignal defaults to `gemini-3.5-flash-lite` (server-side only via `GEMINI_API_KEY`, `store: false`) with `gemini-helium` selectable by signed-in users from **Settings**. No API key inputs appear in the browser UI.

## Scripts

```bash
npm install
npm run dev       # Starts Express + Vite on http://localhost:3000
npm run test      # Runs Vitest unit, security, Excel round-trip, OCR & PII Shield tests
npm run lint      # TypeScript type-check (tsc --noEmit)
npm run build     # Builds production frontend bundle to dist/
npm run start     # Starts production Express server
```

## Documentation

- [ARCHITECTURE.md](./ARCHITECTURE.md) — System design, API routes, SQLite WAL store, deterministic vs. AI boundary, and security controls.
- [SUBMISSION.md](./SUBMISSION.md) — Judge demo script covering all 6 curated scenarios, honest reference check, and implemented vs. verified matrix.
- [TESTING.md](./TESTING.md) — Vitest, Playwright E2E, HTTP load benchmark outputs, and standardized usability pilot protocol.
