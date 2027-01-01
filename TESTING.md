# BuildSignal Verification, Benchmark & Pilot Testing Report

All automated results below were executed directly against the repository and running Node/Express + Vite application on `http://localhost:3000`. External human usability pilot scores are intentionally **not fabricated**; the standardized evaluation protocol for external participants is included below.

## 1. Vitest Unit, Deterministic Engine, Security & Workbook Suite (`npm test`)
- **Runner**: Vitest v5.1.2 (`vitest.config.ts` -> `src/__tests__/**/*.test.ts`)
- **Observed Result**: **42/42 tests passed** across 2 test files (`src/__tests__/security.test.ts`: 6 tests; `src/__tests__/buildsignal.test.ts`: 36 tests).
- **Verified Coverage**:
  - `scrypt` async password hashing, per-user session isolation, SHA-256 session storage in SQLite WAL, owner-only CRUD enforcement (`403` cross-owner), review token rotation/revocation, CSRF & XSS sanitization checks.
  - 5-sheet protected `.xlsx` workbook build (`Client Clarifications`, `Overview & Integrity`, `Confirmed & Scoped`, `Tasks & Acceptance`, `Quote & Proof Audit`), valid client reply round-trip import, and hard rejection of unknown IDs, bad enums, formula injections (`=`, `+`, `-`, `@`), and non-PKZIP payloads.
  - Browser-local PII Shield (`EMAIL`, `UPI`, `PHONE`, `GSTIN`, `PAN`, `AADHAAR`, `PIN`, `ADDRESS`, `PERSON`) masking with false-positive protection (`₹50,000`, `50,000 users`), zero cross-session map leakage, and lossless local restoration.
  - Hinglish WhatsApp multi-message thread parsing, Hinglish vague/conflict/exclusion detection, and verbatim quote offset verification.
  - 7-Question ProofChain Integrity Audit + automatic `Outdated` invalidation + `v1` snapshot rollback.
  - Server document parsing (`TXT`, `MD`, `CSV`, `PDF`, binary/oversized/extension rejection) and PNG/JPG/WEBP magic-byte verification for OCR uploads.
  - 12-industry universal deterministic pipeline and 26-case evaluation dataset (`EV-01`–`EV-26`).

## 2. Headless Browser E2E Verification (`npx playwright test`)
- **Runner**: Playwright v1.66.1 (`playwright.config.ts`, Chromium headless against `http://localhost:3000`)
- **Observed Result**: **5/5 end-to-end specs passed (18.3s)** (`e2e/buildsignal.spec.ts`):
  1. `renders live judge demo sandboxes, Hinglish Trap Scanner & PII Masked Preview cleanly` (2.6s, 0 uncaught page errors)
  2. `switches cleanly between Brief (5) and ProofChain (All) modes and opens Privacy & Trust` (2.5s)
  3. `runs ProofChain 7-Question Integrity Audit, CHG-T01 invalidation, and v1 rollback` (3.3s)
  4. `downloads protected 5-sheet .xlsx client sign-off workbook from Exports` (4.3s, verified `*-signoff.xlsx` download > 2 KB)
  5. `persists HttpOnly authenticated session cleanly across page reload` (4.1s, verifies SQLite WAL session survives reload)

## 3. Concurrent HTTP Load & Guardrail Benchmark (`node scripts/load-test.mjs`)
Executed against live `http://localhost:3000` (`2027-01-01T14:02:16.101Z`):

| Burst Scenario | Requests | Concurrency | Wall (ms) | p50 (ms) | p95 (ms) | Max (ms) | Status Breakdown |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| `GET /api/health` | 60 | 15 | 131.4 | 18.71 | 41.05 | 66.05 | `60 × 200` |
| `GET /api/public/review/:token` (invalid token probe) | 20 | 5 | 51.8 | 5.82 | 34.22 | 34.22 | `20 × 404` |
| `POST /api/export/xlsx` (missing CSRF header) | 20 | 10 | 33.1 | 17.24 | 22.76 | 22.76 | `20 × 403` |

## 4. Standardized External Usability Pilot Protocol (Pending External Participants)
Status: **Ready to run — no external participant scores have been collected or fabricated.**

| Task ID | Participant Scenario | Target Completion Criteria | Pass / Time Notes |
| --- | --- | --- | --- |
| `UX-01` | Paste a raw Hinglish WhatsApp brief and inspect Privacy Shield preview | Identifies >= 2 vague phrases, timeline conflict, and confirms phone/UPI tokens are masked before AI | *Pending pilot* |
| `UX-02` | Toggle `Brief (5)` mode vs `ProofChain (All)` mode | Finds Client Review and Blueprint in under 15s using Brief mode | *Pending pilot* |
| `UX-03` | Complete offline `.xlsx` Client Clarifications round-trip | Downloads `-signoff.xlsx`, picks `Approve` in yellow dropdown column, re-imports, confirms updated status & version bump | *Pending pilot* |
| `UX-04` | Run `CHG-T01` change-impact invalidation and `Restore v1` | Identifies `Outdated` evidence & `Blocked` gate verdict, then restores `v1` cleanly | *Pending pilot* |
| `UX-05` | Post-task SUS (System Usability Scale) 10-item survey | Collect anonymous 1–5 Likert ratings across 5+ founders/engineers and report sample mean | *Pending pilot* |
