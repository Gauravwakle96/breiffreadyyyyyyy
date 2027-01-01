# LAVKAR (ProofChain 2.0) — Official Product Documentation & Submission Report

> **From Client Request to Verified Product.**  
> *Official Hackathon Submission Documentation for Round 2 & Round 3 Evaluation.*

---

## 1. Executive Summary & Project Overview

**BuildSignal (ProofChain 2.0)** is a universal, customer-driven AI Project Intelligence and Requirements Engineering platform powered by **ProofChain Intelligence**. It bridges the dangerous chasm between messy client briefs (WhatsApp messages, chaotic email threads, unorganized PDFs, and screenshots) and verifiable engineering deliverables. 

Unlike traditional AI assistants that hallucinate assumptions, BuildSignal enforces strict architectural integrity: **AI assists reasoning; deterministic code enforces correctness.** Every requirement is bound to source citations, acceptance criteria, engineering tasks, GitHub commit/PR verification, and release gates.

* **Team Name**: LAVKAR
* **Team Leader**: Gaurav Wakle (`gauravwakle96@gmail.com`)
* **Team Members**: Gaurav Fakirrao Wakle, Rudransh Jaiswal, Omkar Jadhav, Vaibhav Kawde
* **Live Product URL**: `https://ais-pre-bynex6l7rwkbptnkzagvx4-992482354910.asia-northeast1.run.app`
* **Source Repository**: Public GitHub Repository

---

## 2. Problem Statement & Target Users

### The Problem
Software development projects routinely fail or suffer catastrophic scope creep due to ambiguous initial client requests. Agencies, freelancers, and product engineering teams waste hundreds of hours reconciling conflicting stakeholder requirements, unstructured WhatsApp briefs, and undocumented expectations. Traditional project management tools (Jira, Notion, Trello) track tasks *after* scope is defined, but offer zero protection against bad intake data or unverified assumptions.

### Target Users
1. **Product Agencies & Software Consultancies**: Needing instant brief analysis, scope locking, and client sign-off workbooks.
2. **Freelancers & Solopreneurs**: Needing automated requirement extraction and clear change-impact tracking without heavy tooling.
3. **Enterprise Engineering Leads**: Enforcing strict release gates where no build can be marked "Release Ready" unless backed by verified tests and code evidence.

---

## 3. Product Solution & Signature Innovation (ProofChain)

BuildSignal's flagship innovation is the **ProofChain Intelligence Engine**, which establishes an unbroken cryptographic-style traceability chain across the product lifecycle:

```text
Client Brief / Hinglish Thread / Screenshot 
  ↓ 
Verified Source Quote 
  ↓ 
Structured Requirement (AI + Deterministic Scanner) 
  ↓ 
Scenario Trade-Offs & Architectural Decisions 
  ↓ 
BDD Acceptance Criteria & Testability Scores 
  ↓ 
Engineering Tasks & Implementation Evidence 
  ↓ 
SSRF-Safe GitHub Commit & PR Verification 
  ↓ 
7-Question ProofChain Integrity Audit & Release Gate
```

### Key Differentiators
* **Deterministic Quote Verification**: Rejects unverified AI quotations and automatically downgrades unverified statements from *Confirmed* to *Proposed*.
* **Browser-Local PII Shield**: Sanitizes emails, phone numbers, UPI IDs, GSTIN, PAN, Aadhaar, PINs, addresses, and named contacts before outbound Gemini calls (`store: false`) while keeping the restoration token map strictly in browser memory.
* **Protected 5-Sheet Excel Sign-Off Round-Trip (`.xlsx`)**: Generates formatted workbooks for offline client review and re-imports validated approvals securely with formula injection & ID checks.
* **Live Dependency Invalidation**: When a requirement or design changes, linked tasks, evidence items, and tests automatically flag as *Outdated*, forcing re-verification before release.

---

## 4. End-to-End User Workflow & 6 Curated Judge Sandboxes

Users can instantly test BuildSignal with zero configuration using 6 pre-loaded judge scenarios:
1. **Neighborhood Delivery App** (`proj-delivery-demo`): Fast-food ordering & rider tracking (`8 reqs · 1 conflict · 2 missing`).
2. **ChaiConnect** (`proj-chai-demo`): High-readiness digital platform for a specialty chai business (`15 reqs · 0 conflicts · 0 missing`).
3. **Public Transit Booking & Vehicle Tracking** (`proj-transit-demo`): Flagship ProofChain demo with live change-impact invalidation (`CHG-T01`) and `v1` rollback.
4. **E-Commerce Storefront Platform** (`proj-ecommerce-demo`): Online storefront with catalog, cart, and order tracking.
5. **Regional Telemedicine Clinic Portal** (`proj-medical-demo`): Healthcare booking and patient reminders.
6. **Adaptive Exam Prep Studio** (`proj-education-demo`): EdTech student assessment platform.

### Dual Workspace Modes
* **Brief Mode (5 Views)**: Streamlined view for founders and clients (`Home`, `Requirements`, `Client Review`, `Blueprint`, `Exports`).
* **ProofChain Mode (All 17 Views)**: Comprehensive engineering view including Architecture, Scenario Simulator, Evidence Vault, Testability Matrix, Impact & Versions, Risk Matrix, Validation Benchmark, and Privacy & Trust.

---

## 5. Technology Stack & Architecture

* **Frontend**: React 19, TypeScript, Tailwind CSS, Lucide Icons, Vite SPA.
* **Backend**: Node.js, Express, TypeScript (`tsx server.ts`), Vite middleware in development mode.
* **Database & Persistence**: SQLite with Write-Ahead Logging (WAL) and `better-sqlite3`, featuring asynchronous salted password hashing (`scrypt`) and signed `HttpOnly` session cookies (`SameSite=None; Secure`).
* **AI Integration**: Server-side proxy (`/api/*`) utilizing `@google/genai` (Gemini Flash / Gemini Helium) with `store: false` privacy compliance, accompanied by robust deterministic local fallbacks for 100% offline availability.

---

## 6. Testing, Reliability, and Validation Benchmarks

### Testing Coverage
* **Vitest Unit & Integration Suite (`42/42 Passing`)**:
  * `security.test.ts`: Validates scrypt password hashing, session isolation, and 5-sheet `.xlsx` workbook generation with formula injection protection and secure re-import parsing.
  * `buildsignal.test.ts`: Tests deterministic brief analysis, document parsing (`.txt`, `.md`, `.csv`, `.pdf`), PII redaction/restoration, and quote verification.
* **Playwright E2E Suite (`5/5 Passing`)**: Validates core user navigation, brief intake, and ProofChain graph interactions.
* **Validation Benchmark**: 26-case deterministic test benchmark (`EV-01`–`EV-26`) scoring extraction accuracy and testability.

### Reliability Improvements
* Comprehensive error boundaries prevent UI crashes.
* Global error listener gracefully intercepts and suppresses third-party browser extension conflicts (e.g. extension fetch getter overrides).
* Graceful fallback to local deterministic parsing if external API keys or network connectivity are absent.

---

## 7. Privacy, Security, Accessibility & Responsible Design

* **Zero API Key Exposure**: No API keys are requested or stored in the browser; all AI calls route through secure server-side proxies (`/api/*`).
* **Browser-Local PII Shield**: Protects sensitive user data from reaching third-party LLMs by scrubbing PII locally and restoring it only in client memory.
* **Secure Authentication**: Salted `scrypt` hashing with HttpOnly, CSRF-protected session cookies.
* **Accessible & Responsive UI**: Designed with high-contrast warm editorial aesthetics, accessible typography, explicit ARIA labels, and responsive layout across mobile and desktop viewports.

---

## 8. Known Limitations & Future Roadmap

### Known Limitations
* **Single-Instance Storage**: Persistent data is stored in a local SQLite WAL database (`.buildsignal-data/buildsignal.db`) with `localStorage` guest fallback. High-availability multi-region replication requires external PostgreSQL migration.
* **Unauthenticated GitHub Public Lookups**: Real-time GitHub commit/PR verification works seamlessly for public repositories; private repositories require an optional server-side `GITHUB_TOKEN`.

### Future Roadmap
* **PostgreSQL / Cloud SQL Migration**: Scale-out persistence for multi-tenant enterprise agency deployments.
* **Real-Time WebSockets Collaboration**: Multi-user simultaneous editing on ProofChain graphs and client review rooms.
* **Jira / Linear Two-Way Sync**: Push confirmed engineering tasks directly to external issue trackers.

---

## 9. Team & Contribution Details

* **Team Name**: LAVKAR
* **Team Leader**: Gaurav Wakle (`gauravwakle96@gmail.com`)
* **Team Members**: Gaurav Fakirrao Wakle, Rudransh Jaiswal, Omkar Jadhav, Vaibhav Kawde
* **Contributions**: Full-stack architecture, deterministic engine design, PII shield implementation, Excel workbook generation & parsing, SQLite WAL backend hardening, testing suites, UI/UX design, and documentation.
