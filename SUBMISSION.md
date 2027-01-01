# BuildSignal — Submission & Honesty Report

## Tagline
**"From Client Request to Verified Product."**

## Reference Check (Honesty Disclosure)
External competitor URLs provided earlier returned **no publicly indexed source code** in automated search during initial verification, and no code, branding, or assets were copied. Every feature described below reflects BuildSignal's actual implemented and verified codebase.

## Signature Innovation: ProofChain Intelligence
BuildSignal connects every artifact in a single traceable chain:
```text
Client Brief / Hinglish Thread / Screenshot → Verified Quote → Requirement → Scenarios → Acceptance Criteria → Dev Tasks → Implementation / GitHub Evidence → 7-Question Integrity Audit → Release Gate
```

### Curated Live Judge Sandboxes (Zero API Key Required)
1. **Neighborhood Delivery App** (`proj-delivery-demo`, Client Brief · Active · 60/100) — live conflict & missing requirement discovery (`8 reqs · 1 conflict · 2 missing`).
2. **ChaiConnect** (`proj-chai-demo`, Web Application · 92/100) — high-readiness verified consumer brief (`15 reqs · 0 conflicts · 0 missing`).
3. **Public Transit Booking & Vehicle Tracking** (`proj-transit-demo`, Flagship ProofChain · 77/100) — live change-impact invalidation (`CHG-T01`) and `v1` rollback.
4. **E-Commerce Storefront Platform** (`proj-ecommerce-demo`, E-Commerce · 65/100).
5. **Regional Telemedicine Clinic Portal** (`proj-medical-demo`, Healthcare).
6. **Adaptive Exam Prep Studio** (`proj-education-demo`, EdTech).

## Implemented Capabilities

### Core & Differentiators
- **Brief Mode (5 views) & ProofChain Mode (all 17 views)**: Switch between simplified client/founder workflow and full ProofChain engineering audit.
- **7-Question ProofChain Integrity Audit & Requirement Matrix**: Answers approval, linked evidence, verified evidence, passing tests, incomplete gaps, change-invalidated proofs, and release verdict (`Verified` / `Blocked` / `Invalidated` / `Incomplete`).
- **Browser-Local PII Shield & Hinglish WhatsApp Threads**: Masks phone numbers, emails, UPI IDs, GSTIN, PAN, Aadhaar, PINs, addresses, and named contacts before outbound Gemini calls without exposing the token map; preserves budgets/user metrics; detects Hinglish vague terms (`jaldi`, `sasta`, `baad me`), timeline/budget conflicts (`hafte` vs `mahine`), and exclusions (`mat rakhna`).
- **Protected 5-Sheet Excel Workbook (`.xlsx`) & Client Round-Trip**: Generates formatted 5-sheet sign-off workbooks and imports validated client replies (`Approve`, `Clarify`, `Reject`) into `clientApproval`, `ReviewComment`, `DecisionRecord`, and immutable `ProjectVersion` snapshots.
- **Screenshot / Scanned PDF OCR & Deep GitHub Verification**: Magic-byte validated image/PDF OCR (`/api/documents/ocr`) and SSRF-safe GitHub Commit/PR inspection (`/api/evidence/verify-github`) with keyword overlap scoring.
- **Privacy & Trust View**: Interactive inspector showing masked outbound payloads alongside explicit engineering limitations.
- **Validation Benchmark**: 26-case deterministic evaluation suite (`EV-01`–`EV-26`) plus automated Vitest & Playwright suites documented in [TESTING.md](./TESTING.md).

### Known Environment Boundaries
- **Persistence**: Single-instance SQLite WAL (`.buildsignal-data/buildsignal.db`) + Guest `localStorage` fallback.
- **Vision OCR & Live Gemini**: Requires server-side `GEMINI_API_KEY`; deterministic local parsing, evaluation, ProofChain audit, Excel workbooks, and GitHub public API checks operate cleanly with zero key.
- **GitHub Private Repos / Rate Limits**: Unauthenticated GitHub lookups work for public commits/PRs cleanly; private repos or high request volume use optional `GITHUB_TOKEN`.
- **External Usability Study**: Standardized protocol and scorecard prepared in [TESTING.md](./TESTING.md); no external human participant scores are fabricated.
