# BuildSignal 2.0 — Submission & Honesty Report

## Tagline
**"From Client Request to Verified Product."**

## Reference Check (Honesty Disclosure)
The external URLs provided for comparison were checked with web search and returned **no publicly indexed content** in this environment:
- `https://reqwise-analyser.vercel.app/` (unindexed / inaccessible)
- `https://briefready-2145.ai.studio/` (unindexed / inaccessible)
- `https://briefready-dusky-six.vercel.app/` (unindexed / inaccessible)
- `https://github.com/Gauravwakle96/briefready` (unindexed / inaccessible)
- `https://github.com/Gauravwakle96/breiffreadyyyyyyy` (unindexed / inaccessible)

No code, branding, layout, or proprietary content was copied from those projects. Every claim below describes only BuildSignal's actual implemented code.

## Signature Innovation: ProofChain Intelligence
BuildSignal connects every artifact in a single traceable, interactive SVG chain:
```text
Client Request → Verified Quote → Requirement → Acceptance Criteria → Development Tasks → Implementation Evidence → Test Results → Release Readiness
```

### 3-Minute Live Demo Script (Universal Intake + Public Transit ProofChain)
1. Open BuildSignal — the warm cream, botanical green, and sunlight yellow workspace loads **Public Transit Booking & Vehicle Tracking** immediately with zero API key needed.
2. Click **New Project** to show **Universal Intake** with drag-and-drop document upload (`.txt`, `.md`, `.csv`, `.pdf`, `.docx`), then open **Domain & Arch** to demonstrate dynamic domain inference (with inline **Correct Domain**) and architecture trade-offs.
3. Open **ProofChain** in the sidebar to inspect the interactive clickable SVG traceability graph, the verified slice (`REQ-T01`), and the open gaps (`REQ-T04`, `REQ-T05`).
4. Click **Apply Change & Trace Impact** on `CHG-T01` (*Upgrade Vehicle Tracking from Periodic 30s to Live Real-Time*). Watch **Release Gate** drop as `TSK-T03` and `EVD-T02` turn `Outdated` and `v1` is preserved automatically.
5. Click **Restore v1** to roll back requirements, tasks, evidence, and criteria in one click.
6. Ask **Project Copilot** *"What blocks release readiness?"* to show exact cited IDs and honest `Gemini Grounded` vs. `Deterministic Local Query` labeling, then open **Blueprint** (Approve/Lock + Regen per section) and **Exports** (Release Proof Report, CSV, Markdown, JSON, print-to-PDF).

## Implemented vs. Partial vs. Future

### Fully Implemented
- 16-view React + TypeScript warm accessible workspace (`Home`, `Dashboard`, `Requirements`, `Domain & Arch`, `Evidence Vault`, `Scenarios`, `Testability`, `ProofChain`, `Impact & Versions`, `Risk Matrix`, `Client Review`, `Blueprint`, `Project Copilot`, `Validation & Eval`, `Exports`, `Settings`) with 6 lazy-loaded views and `prefers-reduced-motion` support.
- Universal multi-step project intake with real server-side document parsing (`TXT`, `MD`, `CSV`, `PDF` via `pdf-parse` v2, `DOCX` via `mammoth`, 5 MB cap, empty/binary/encrypted/type checks) and project-scoped chunk retrieval.
- Deterministic quote verification, vagueness/conflict/duplicate detection, testability checker, 5-part readiness formula, BFS dependency impact traversal, 3-color DFS circular dependency check, and 8-check validation audit.
- ProofChain interactive SVG graph, task & implementation evidence CRUD (with safe URL validation), automatic change-proposal invalidation, and snapshot rollback.
- Real Express server endpoints: server-side Gemini proxy (`/api/ai/*` defaulting to `gemini-3.5-flash-lite` with `gemini-helium` selectable and 90s timeout guard), auth-protected `PATCH /api/ai/config`, live `/api/ai/usage`, `scrypt` password-hashed accounts with persisted SHA-256-hashed `HttpOnly` sessions (12h TTL, surviving restarts), owner-scoped project CRUD (`/api/projects/*`), and server-synced public review links (`/?review=<token>`).
- 4 curated demo scenarios (Transit ProofChain, E-Commerce, Medical, Education), 20-scenario regression suite, and 12 unfamiliar-industry deterministic pipeline tests.
- Real CSV (formula-neutralized), Markdown, JSON, and print-to-PDF exports.

### Partially Implemented / Environment Limits
- **Persistence backend**: Uses a local server-side JSON store (`.buildsignal-data/store.json`, schema v2, atomic writes with `withDbLock`, `0o600` permissions) rather than a hosted multi-instance SQL database or Firestore (Firebase setup was declined by the user).
- **Email password reset / SMTP**: Not configured in this environment.
- **GitHub/Jira live webhooks**: Implementation evidence supports validated commit/PR URLs and manual notes, but does not pull live webhooks automatically.
- **Optical OCR**: Image-only scanned PDFs are rejected cleanly with a helpful error message rather than OCR-processed.

### Not Yet Tested Externally
- Automated cross-browser Playwright E2E runs and formal screen-reader audits.
- External real-customer usability sessions (zero fabricated metrics or testimonials claimed).

## External Libraries & Services
- React 19, TypeScript, Vite 8, Tailwind CSS v4, Recharts, Lucide React
- Express 4, Zod, Multer, `pdf-parse` v2, Mammoth, `@google/genai` (server-side only, optional `GEMINI_API_KEY`)
- Vitest (unit, context, parser, multi-industry & auth regression testing)
