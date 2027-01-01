# Security Summary

**Reviewed Files**: 14
**Issues Resolved**: 12

### Issues Resolved
| Area | File | Line | What Was Happening | Impact | Status | How It Was Fixed |
|---|---|---|---|---|---|---|
| Global AI Config Mutation | `server.ts` | 423 | Any signed-in user could mutate server-wide AI model and lower the hourly request cap for all other users. | High | Fixed | Scoped AI model and hourly quota settings strictly per authenticated account in SQLite (`user_ai_config`), leaving server capacity ceilings under environment control. |
| Client Review Token Collisions | `server/authStore.ts` | 276 | Client payloads supplied arbitrary short `reviewToken` strings without uniqueness checks, expiry, or revocation controls. | High | Fixed | Generated 144-bit server-only `reviewToken` values on creation, enforced SQLite `UNIQUE` constraints, preserved existing tokens on updates, added 30-day expiry, and added owner-only rotate/revoke endpoints. |
| Flat JSON Storage & Sync Hashing | `server/authStore.ts` | 64 | Users, sessions, and projects relied on single-file synchronous JSON reads/rewrites, synchronous `scryptSync` calls, and a global 200-session truncation list. | High | Fixed | Migrated to ACID SQLite (`node:sqlite` WAL mode) with automatic `store.json` migration, async `scrypt` hashing, and per-user session caps (15 sessions per user). |
| Missing Security Headers | `server.ts` | 405 | Express advertised `X-Powered-By: Express` and returned responses without `Content-Security-Policy`, `nosniff`, `Referrer-Policy`, or HSTS headers. | High | Fixed | Disabled `X-Powered-By`, added compression, and enforced CSP (`frame-ancestors` compatible with preview), `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`, and HTTPS HSTS. |
| Unauthenticated AI / Upload Quota Abuse | `server.ts` | 443 | Unauthenticated requests shared the global AI counter and lacked isolated per-guest upload/inference ceilings. | High | Fixed | Separated guest IP quotas (`8 AI/min`, `25 AI/hr`, `6 uploads/min`) from per-account quotas and enforced a server-wide hourly safety ceiling. |
| File Parser Isolation & Signature Checks | `server/contextEngine.ts` | 119 | File routing relied only on extensions without checking PDF/DOCX binary headers, ZIP decompression limits, or parser timeouts. | High | Fixed | Added `%PDF-` magic-byte verification, ZIP central-directory size/entry inspection (`<= 25 MB` uncompressed), full-buffer null-byte checks, and a memory-bounded `worker_threads` sandbox (`server/parseWorker.mjs`) with a 12s timeout. |
| CSRF & Raw Token Exposure | `server.ts` / `src/App.tsx` | 363 | Requests omitting `Origin` bypassed cookie mutation checks, raw session tokens were echoed in login JSON, and post-refresh logout skipped server revocation while syncing private projects to `localStorage`. | High | Fixed | Enforced Origin/Referer + `X-Requested-With: BuildSignal` verification, switched strictly to `HttpOnly` cookie sessions, cleared cookies reliably on logout, and stopped writing signed-in account projects into browser `localStorage`. |
| Unvalidated Nested Project Arrays | `server/projectSchema.ts` | 1 | `PUT /api/projects/:id` accepted `z.array(z.any())` for core nested collections. | Medium | Fixed | Replaced `z.any()` arrays with strict bounded Zod schemas in `ProjectEnvelopeSchema` and persisted strictly validated output. |
| Prompt Delimiter Isolation | `server.ts` | 219 | Untrusted briefs and uploaded document excerpts were interpolated directly into prompts without delimiter escaping. | Medium | Fixed | Wrapped untrusted text in escaped `<UNTRUSTED_DATA>` blocks accompanied by explicit system isolation rules. |
| Operational Error Exposure | `server/authStore.ts` | 535 | `GET /api/ai/usage` returned recent global errors to unauthenticated callers. | Medium | Fixed | Scoped telemetry and recent error lists exclusively to the authenticated caller (`recentErrors: []` for unauthenticated callers). |
| Rate-Limiter Memory Growth & Routing | `server.ts` | 65 | Rate-limit IP buckets never evicted stale entries and missed `/api/*` paths served `index.html` in production. | Medium | Fixed | Added TTL-pruned bounded rate limiters (`5,000` max entries) and an explicit JSON `404` handler for unknown `/api/*` paths plus graceful `SIGTERM` shutdown. |
| Public Scratch Artifact & Crash Recovery | `src/App.tsx` | 1536 | An unused paste artifact existed inside `public/` and the SPA lacked a React `ErrorBoundary` and `fetch` timeouts on health/usage calls. | Medium | Fixed | Deleted the unused artifact, wrapped routed views in `AppErrorBoundary`, added `AbortController` timeouts, capped version snapshots, and split heavy vendor chunks cleanly. |

### Safeguards Verified
| Area | File | How It's Protected |
|---|---|---|
| API Keys & Secrets | `server.ts` | `GEMINI_API_KEY` is read exclusively from server `process.env` and never sent to client bundles. |
| Password & Session Storage | `server/authStore.ts` | User passwords use async `scrypt` with random 16-byte salts and `timingSafeEqual`; session tokens are SHA-256 hashed in SQLite and sent via `HttpOnly` cookies. |
| Output Rendering & Exports | `src/engine/deterministic.ts`, `src/engine/exports.ts` | External links verify `http:` / `https:` schemes (`isSafeHttpUrl`), React escapes text bindings, and CSV exports escape formula prefixes (`escapeCsvCell`). |
| Dependency Tree | `package.json` | Verified clean with `bun audit` (zero known vulnerabilities). |

## PoC Verification

### Unauthenticated Global Config Tampering & Quota Isolation

#### Summary
| Field | Value |
|---|---|
| Issue Type | Cross-User Configuration Tampering & Quota Isolation |
| Impact | High |
| Affected File | `server.ts` (`PATCH /api/ai/config`) & `server/authStore.ts:813` |
| Test Scenario | Signed-in User 1 updates model to `gemini-helium` and hourly limit to `15`; User 2 queries active config and guest caller queries `/api/ai/usage`. |

#### How It Was Fixed
`PATCH /api/ai/config` writes only to the authenticated user's row in SQLite `user_ai_config` (`user_id = req.authUser.id`), and `getUsageSnapshotForActor` filters usage counters and `recentErrors` by `actor_key`.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | `PATCH /api/ai/config` passes `requireCsrfGuard` and `requireAuth` at `server.ts:399` | Identifies `req.authUser.id` |
| 2 | Calls `store.updateUserAiConfig(req.authUser!.id, parsed.data)` at `server.ts:435` | Writes row scoped strictly to User 1 |
| 3 | User 2 calls `store.getUserAiConfig(u2.user.id)` (`security.test.ts:127`) | User 2 retains `gemini-3.5-flash-lite` and `120/hr` |

#### Conclusion
**Fix Verified** - No user can alter another user's model preference or exhaust another account's hourly quota.

### Spoofed File Upload & Cross-Owner Review Token Guard

#### Summary
| Field | Value |
|---|---|
| Issue Type | File Signature Bypass & Client Review Token Collision |
| Impact | High |
| Affected File | `server/contextEngine.ts` & `server/authStore.ts:450` |
| Test Scenario | Submitting plaintext disguised with `.pdf` or `.docx` extensions, and attempting to reuse another user's `reviewToken` or overwrite another owner's project. |

#### How It Was Fixed
`verifyMagicSignature` and `verifyDocxArchiveSafety` inspect file headers and ZIP central directories before spawning `server/parseWorker.mjs`, while `upsertProjectForOwner` ignores client-supplied tokens on creation and preserves existing server tokens on update.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Fake `.pdf` enters `parseUploadedDocumentBuffer` (`server/contextEngine.ts`) | Fails `%PDF-` header check (`INVALID_MAGIC_BYTES`) |
| 2 | Owner B calls `upsertProjectForOwner` referencing Owner A's `project.id` (`server/authStore.ts:450`) | Rejected with `403 Forbidden`; new projects receive unique `bs_...` server tokens |
| 3 | Owner rotates token via `rotateReviewTokenForOwner` (`server/authStore.ts:517`) | Old token returns `404` and revoked token returns `410` |

#### Conclusion
**Fix Verified** - Disguised archives cannot reach PDF/DOCX parsers and review tokens cannot collide across project owners.
