# BuildSignal Architecture

BuildSignal is a universal AI Project Intelligence and Requirements Engineering platform built around **ProofChain Intelligence**: a deterministic Requirement-to-Release Proof Graph linking client requests (English, Hinglish, WhatsApp threads, uploaded documents, and screenshots) through architecture, implementation evidence, client Excel/web sign-offs, and release readiness.

## High-Level System Architecture

```text
Browser (React 19 + TypeScript + Vite 8 + Tailwind CSS v4)
  ├── Brief Mode (5 views) / ProofChain Mode (17 views, 6 lazy-loaded)
  ├── Guest Demo Mode (localStorage fallback, 6 curated judge demo sandboxes)
  ├── Authenticated Account Mode (HttpOnly cookie session + CSRF header)
  ├── Browser-Local PII Shield (src/engine/piiShield.ts — local closure map only)
  ├── Deterministic Engine (src/engine/deterministic.ts + auditProofChainIntegrity)
  └── Project-Scoped Context & Local Copilot (src/engine/context.ts)
          │
          ▼ HTTPS / JSON / Multipart
Express Server (server.ts, port 3000, vite.middlewares in dev)
  ├── /api/health                   Server, active model & persistence mode (sqlite-wal)
  ├── /api/ai/usage                 Per-actor AI request telemetry & redacted error log
  ├── /api/ai/config                Model & hourly cap updates (requireAuth)
  ├── /api/documents/parse          Rate-limited TXT/MD/CSV/PDF/DOCX parser (5 MB cap, worker isolated)
  ├── /api/documents/ocr            Magic-byte checked PNG/JPG/WEBP/PDF OCR via Gemini Vision
  ├── /api/evidence/verify-github   SSRF-allowlisted GitHub Commit/PR metadata & relevance scorer
  ├── /api/export/xlsx              Protected 5-sheet client sign-off workbook generator
  ├── /api/import/xlsx              Strict PKZIP, formula-injection, ID & enum workbook validator
  ├── /api/auth/*                   scrypt + salt register, login, me, logout
  ├── /api/projects/*               Owner-scoped project CRUD & review-token rotation/revocation
  ├── /api/public/review/:token     Sanitized server-synced public client review endpoints
  └── /api/ai/*                     Server-side Gemini proxy (Zod + 90s timeout + store: false)
          │
          ├── .buildsignal-data/buildsignal.db (SQLite WAL, foreign keys, hashed sessions)
          └── @google/genai (gemini-3.5-flash-lite default, gemini-helium selectable)
```

## Deterministic vs. AI Boundary

| Responsibility | Execution Layer | Reason |
| --- | --- | --- |
| Requirement extraction, domain inference, architecture, Copilot Q&A, Vision OCR | Server-side Gemini (`@google/genai`, `store: false`) | Natural-language synthesis & image transcription |
| PII masking & restoration (`scrubPiiForAi` / `restorePiiLocally`) | Browser memory (`src/engine/piiShield.ts`) | Sensitive contact/ID tokens never leave the user's device |
| Document parsing & image magic-byte checks | Server-side `server/contextEngine.ts` + Worker thread | Blocks MIME spoofing, ZIP bombs, and binary payloads |
| Excel workbook build & strict round-trip validation | Server-side `server/excelWorkbook.ts` (`exceljs`) | Guards formulas, column integrity, unknown IDs, and bad enums |
| 7-Question Integrity Audit, quote verification, conflicts, Hinglish signals, readiness score | Deterministic TS (`src/engine/deterministic.ts`) | Auditable, repeatable release gates with zero hallucination |
| GitHub Commit/PR verification | Server-side `https://github.com/...` allowlist + token overlap | Prevents SSRF while surfacing real changed files & state |
| Auth hashing, persisted hashed sessions & owner isolation | Node `crypto.scrypt` + SHA-256 + `timingSafeEqual` + SQLite WAL | Passwords, sessions, and ownership checks stay strictly server-side |

## Security & Privacy Controls

- **API keys**: `GEMINI_API_KEY` remains strictly server-side; zero API key inputs exist in the UI.
- **Sessions & Cookies**: Raw session tokens are never stored on disk; SQLite holds SHA-256 digests (`12h` TTL). `HttpOnly` cookies use `Secure; SameSite=None; Partitioned` over HTTPS and `SameSite=Lax` over HTTP, paired with Origin + `X-Requested-With: BuildSignal` CSRF checks.
- **Upload & Workbook Boundaries**: 5 MB cap on documents/images with strict magic-byte validation (`%PDF-`, `PK\x03\x04` + Central Directory scan, PNG/JPG/WEBP headers); 2 MB cap and PKZIP check on `.xlsx` uploads; formula injection blocked on both CSV and `.xlsx`.
- **Worksheet Protection Disclosure**: `.xlsx` sheet protection locks reference columns and enforces Excel dropdown validation (`Pending,Approve,Clarify,Reject`) for workflow integrity, and is explicitly documented as non-cryptographic; server import re-validates every cell independently.
