# BuildSignal — Submission & Honesty Report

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
BuildSignal connects every artifact in a single traceable chain:
```text
Client Request → Verified Quote → Requirement → Acceptance Criteria → Development Tasks → Implementation Evidence → Test Results → Release Readiness
```

### 3-Minute Live Demo Script (Public Transit Flagship Scenario)
1. Open BuildSignal — **Public Transit Booking & Vehicle Tracking** loads immediately with zero API key needed.
2. Open **ProofChain** in the sidebar. Point out the verified slice (`REQ-T01` Route Search: `Done` task, `Passed` test, `Verified` evidence) and the open gaps (`REQ-T04` Payment Gateway missing, `REQ-T05` Refund Rules missing).
3. Click **Apply Change & Trace Impact** on `CHG-T01` (*Upgrade Vehicle Tracking from Periodic 30s to Live Real-Time*).
4. Watch **Release Gate** drop as `TSK-T03` (polling task) and `EVD-T02` (30s polling evidence) switch to `Outdated`, `AC-T03` resets to `Not Executed`, and `v1` is preserved automatically.
5. Click **Restore v1** to roll back requirements, tasks, evidence, and criteria in one click.
6. Open **Exports** to review the live **Release Proof Report** and export CSV, Markdown, JSON, or printable PDF.

## Implemented vs. Partial vs. Future

### Fully Implemented
- 14-view React + TypeScript obsidian workspace (`Home`, `Dashboard`, `Requirements`, `Evidence Vault`, `Scenarios`, `Testability`, `ProofChain`, `Impact & Versions`, `Risk Matrix`, `Client Review`, `Blueprint`, `Validation & Eval`, `Exports`, `Settings`).
- Deterministic quote verification, vagueness/conflict/duplicate detection, testability checker, 5-part readiness formula, BFS dependency impact traversal, 3-color DFS circular dependency check, and 8-check validation audit.
- ProofChain coverage metrics, task & implementation evidence CRUD (with safe URL validation), automatic change-proposal invalidation, and snapshot rollback.
- Real Express server endpoints: server-side Gemini proxy (`/api/ai/*`), `scrypt` password-hashed accounts (`/api/auth/*`), owner-scoped project CRUD (`/api/projects/*`), and sanitized public review links (`/api/public/review/:token`).
- 4 curated demo scenarios (Transit ProofChain, E-Commerce, Medical, Education) and 20-scenario deterministic regression runner.
- Real CSV (formula-neutralized), Markdown, JSON, and print-to-PDF exports.

### Partially Implemented / Environment Limits
- **Persistence backend**: Uses a local server-side JSON store (`.buildsignal-data/store.json`) with atomic writes and owner checks rather than a hosted relational SQL database or Firestore (Firebase setup was declined by the user).
- **Email password reset / SMTP**: Not configured in this environment.
- **Sessions**: In-memory Bearer tokens (12h TTL) clear when the server restarts or the browser page reloads.
- **GitHub/Jira live webhooks**: Implementation evidence supports validated commit/PR URLs and manual notes, but does not pull live webhooks automatically.
- **Client Review Room**: Supports both real token-scoped server review links (for saved account projects) and local demo simulation.

### Not Yet Tested Externally
- Automated cross-browser Playwright E2E runs and screen-reader audits.
- External real-customer usability sessions (zero fabricated metrics or testimonials claimed).

## External Libraries & Services
- React 19, TypeScript, Vite 8, Tailwind CSS v4, Recharts, Lucide React
- Express 4, Zod, `@google/genai` (server-side only, optional `GEMINI_API_KEY`)
- Vitest (unit & deterministic regression testing)
