import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  analyzeRequestDeterministic,
  auditProofChainIntegrity,
  buildDefaultDependencies,
  calculateProofChainCoverage,
  calculateReadiness,
  calculateRiskScore,
  computeDependencyImpact,
  computeReleaseReadiness,
  detectCircularDependencies,
  detectNumericConflicts,
  evaluateTestability,
  findDuplicatePairs,
  findVagueTerms,
  invalidateProofChainForRequirements,
  isSafeHttpUrl,
  parseWhatsAppThread,
  runProjectValidationChecks,
  verifyQuoteInSource,
} from '../engine/deterministic';
import { restorePiiLocally, scrubPiiForAi } from '../engine/piiShield';
import {
  answerCopilotDeterministic,
  chunkDocumentText,
  retrieveRelevantContext,
} from '../engine/context';
import {
  buildBlueprintMarkdown,
  buildCriteriaCsv,
  buildProjectJson,
  buildRequirementsCsv,
} from '../engine/exports';
import { createSampleProjects } from '../data/samples';
import { runEvaluationSuite } from '../data/evaluation';
import { AIAnalysisResponseSchema, AICriteriaResponseSchema } from '../types/buildsignal';
import { BuildSignalStore, hashPassword, verifyPassword } from '../../server/authStore';
import {
  MAX_UPLOAD_BYTES,
  buildOcrDocumentRecord,
  parseUploadedDocumentBuffer,
  verifyImageMagicSignature,
} from '../../server/contextEngine';

const getEcom = () => createSampleProjects().find((p) => p.id === 'proj-ecommerce-demo')!;
const getTransit = () => createSampleProjects().find((p) => p.id === 'proj-transit-demo')!;

describe('Evidence Verification (Hallucination Guard)', () => {
  const source = 'Build an online store with product listings, shopping cart, and order tracking. Do not include a mobile app.';

  it('verifies exact verbatim substrings with character offsets', () => {
    const res = verifyQuoteInSource(source, 'shopping cart');
    expect(res.state).toBe('verified_exact');
    expect(res.start).toBe(45);
    expect(res.end).toBe(58);
  });

  it('accepts normalized whitespace and casing matches', () => {
    const res = verifyQuoteInSource('Support   Dark   Mode  views.', 'support dark mode');
    expect(res.state).toBe('verified_normalized');
    expect(res.start).toBe(0);
  });

  it('rejects fabricated quotes not present in source', () => {
    const res = verifyQuoteInSource(source, 'integrate Stripe recurring billing');
    expect(res.state).toBe('unverified');
    expect(res.start).toBeNull();
  });

  it('marks empty quote as none_provided', () => {
    const res = verifyQuoteInSource(source, '   ');
    expect(res.state).toBe('none_provided');
  });
});

describe('Vagueness, Conflict & Duplicate Detection', () => {
  it('flags subjective terms reliably', () => {
    const terms = findVagueTerms('Build a modern, fast, scalable website ASAP with limited budget.');
    expect(terms).toContain('modern');
    expect(terms).toContain('fast');
    expect(terms).toContain('scalable');
    expect(terms).toContain('asap');
    expect(terms).toContain('limited');
  });

  it('detects diverging user counts (500 vs 50,000)', () => {
    const conflicts = detectNumericConflicts('Initially 500 users. Later note asks for 50,000 users.');
    expect(conflicts.some((c) => c.topic.includes('User Capacity'))).toBe(true);
  });

  it('detects conflicting launch months', () => {
    const conflicts = detectNumericConflicts('Launch in April. Stakeholders also expect July.');
    expect(conflicts.some((c) => c.topic.includes('Launch Dates'))).toBe(true);
  });

  it('detects near-duplicate requirements via token overlap', () => {
    const reqs = getEcom().requirements;
    const dupes = findDuplicatePairs([
      reqs[0],
      { ...reqs[0], id: 'REQ-DUP', title: 'Product Listings and Browsing View' },
    ]);
    expect(dupes.length).toBeGreaterThanOrEqual(1);
  });
});

describe('Testability Intelligence & Risk Scoring', () => {
  it('flags vague performance goals as Not Testable', () => {
    const report = evaluateTestability({
      then: 'The website should be fast and modern',
      verificationMethod: 'TBD',
    });
    expect(report.status).toBe('Not Testable');
    expect(report.hasMeasurableThreshold).toBe(false);
  });

  it('classifies concrete numeric SLAs with verification method as Potentially Testable', () => {
    const report = evaluateTestability({
      given: 'Staging environment active with catalog data',
      when: '500 concurrent users load the homepage',
      then: '95% of requests must return HTTP 200 within 2 seconds',
      expectedOutcome: 'p95 latency <= 2000ms under 500 concurrent users',
      verificationMethod: 'Automated load test (k6)',
    });
    expect(report.status).toBe('Potentially Testable');
    expect(report.score).toBeGreaterThanOrEqual(80);
  });

  it('computes transparent severity x likelihood risk scores', () => {
    expect(calculateRiskScore(5, 4)).toEqual({ score: 20, band: 'Critical' });
    expect(calculateRiskScore(3, 4)).toEqual({ score: 12, band: 'High' });
    expect(calculateRiskScore(2, 3)).toEqual({ score: 6, band: 'Medium' });
    expect(calculateRiskScore(1, 2)).toEqual({ score: 2, band: 'Low' });
  });
});

describe('Readiness Formula, Dependency Impact & Exports', () => {
  it('calculates deterministic readiness breakdown summing correctly', () => {
    const ecom = getEcom();
    const readiness = calculateReadiness(ecom);
    expect(readiness.totalRequirements).toBe(ecom.requirements.length);
    expect(readiness.overallScore).toBeGreaterThanOrEqual(0);
    expect(readiness.overallScore).toBeLessThanOrEqual(100);
    const sum = readiness.formulaComponents.reduce((acc, c) => acc + c.contribution, 0);
    expect(Math.min(100, sum)).toBe(readiness.overallScore);
    expect(readiness.blockers.length).toBeGreaterThan(0);
  });

  it('traces downstream impact across dependencies', () => {
    const ecom = getEcom();
    const deps = buildDefaultDependencies(ecom.requirements, ecom.acceptanceCriteria, ecom.risks);
    const impact = computeDependencyImpact('REQ-002', deps, ecom.requirements, ecom.acceptanceCriteria, ecom.risks);
    expect(impact.impactedRequirementIds).toContain('REQ-002');
    expect(impact.impactedCriterionIds).toContain('AC-002');
  });

  it('generates non-empty CSV, Markdown, and JSON exports from real project data', () => {
    const ecom = getEcom();
    expect(buildRequirementsCsv(ecom)).toContain('REQ-001');
    expect(buildCriteriaCsv(ecom)).toContain('AC-001');
    expect(buildBlueprintMarkdown(ecom)).toContain(ecom.name);
    const parsed = JSON.parse(buildProjectJson(ecom));
    expect(parsed.project.id).toBe(ecom.id);
    expect(parsed.readiness.totalRequirements).toBe(ecom.requirements.length);
  });

  it('validates AI JSON payloads with Zod and rejects malformed structures', () => {
    const valid = AIAnalysisResponseSchema.safeParse({
      summary: 'Valid summary for test request',
      requirements: [
        {
          title: 'Login',
          description: 'Users can authenticate securely.',
          category: 'functional',
          status: 'Needs Clarification',
          evidenceQuote: 'log in',
          confidence: 'High',
          ambiguityLevel: 'Medium',
          statusReason: 'Auth method unspecified',
          vagueTerms: ['secure'],
        },
      ],
      conflicts: [],
      clarificationQuestions: [],
    });
    expect(valid.success).toBe(true);

    const invalid = AICriteriaResponseSchema.safeParse({ criteria: [{ given: 'x' }] });
    expect(invalid.success).toBe(false);
  });
});

describe('26-Scenario Regression Evaluation Suite', () => {
  it('passes all 26 deterministic evaluation cases', () => {
    const results = runEvaluationSuite();
    expect(results.length).toBe(26);
    const failed = results.filter((r) => !r.passed);
    expect(failed, JSON.stringify(failed, null, 2)).toHaveLength(0);
  });

  it('produces distinct outputs for distinct sample requests', () => {
    const a = analyzeRequestDeterministic('Build a food delivery site with live tracking. Budget is $5,000.');
    const b = analyzeRequestDeterministic('Create an HR payroll dashboard with tax filing. Do not include mobile app.');
    expect(a.requirements[0].title).not.toBe(b.requirements[0].title);
  });

  it('neutralizes spreadsheet formula injection in CSV exports', () => {
    const ecom = getEcom();
    ecom.requirements[0].title = '=CMD("calc")';
    const csv = buildRequirementsCsv(ecom);
    expect(csv).toContain("'=CMD");
    expect(csv).not.toMatch(/(?:^|,)=CMD/);
  });

  it('detects circular dependencies via DFS cycle detection', () => {
    const cyclic = [
      { id: 'D1', sourceId: 'REQ-A', targetId: 'REQ-B', relationshipType: 'blocks' as const, isProposed: false },
      { id: 'D2', sourceId: 'REQ-B', targetId: 'REQ-C', relationshipType: 'depends_on' as const, isProposed: false },
      { id: 'D3', sourceId: 'REQ-C', targetId: 'REQ-A', relationshipType: 'blocks' as const, isProposed: false },
    ];
    const cycles = detectCircularDependencies(cyclic);
    expect(cycles.length).toBeGreaterThanOrEqual(1);
    expect(cycles[0]).toContain('REQ-A');

    const ecom = getEcom();
    expect(detectCircularDependencies(ecom.dependencies)).toHaveLength(0);
  });

  it('runs all 8 automated deterministic project validation checks', () => {
    const ecom = getEcom();
    const checks = runProjectValidationChecks(ecom);
    expect(checks).toHaveLength(8);
    expect(checks.find((c) => c.id === 'VAL-03')?.passed).toBe(true); // verified sample quotes
    expect(checks.find((c) => c.id === 'VAL-06')?.passed).toBe(true); // acyclic graph
  });
});

describe('ProofChain Intelligence & Flagship Transit Demo', () => {
  it('computes honest ProofChain coverage and blocks incomplete projects from Release Ready', () => {
    const transit = getTransit();
    const cov = calculateProofChainCoverage(transit);
    expect(cov.fullyVerified).toBe(2); // REQ-T01 and REQ-T03 verified in baseline v1
    expect(cov.outdatedNodes).toBe(0);
    const gate = computeReleaseReadiness(transit);
    expect(gate.isReleaseReady).toBe(false);
    expect(gate.label).toBe('Blocked');
  });

  it('invalidates linked tasks, evidence, and tests when tracking changes from 30s polling to live', () => {
    const transit = getTransit();
    const beforeGate = computeReleaseReadiness(transit);
    const inv = invalidateProofChainForRequirements(
      ['REQ-T03'],
      transit.acceptanceCriteria,
      transit.tasks || [],
      transit.implementationEvidence || []
    );
    expect(inv.impactedTaskIds).toContain('TSK-T03');
    expect(inv.impactedEvidenceIds).toContain('EVD-T02');
    expect(inv.impactedCriterionIds).toContain('AC-T03');
    expect(inv.nextTasks.find((t) => t.id === 'TSK-T03')?.status).toBe('Outdated');
    expect(inv.nextEvidence.find((e) => e.id === 'EVD-T02')?.status).toBe('Outdated');
    expect(inv.nextCriteria.find((c) => c.id === 'AC-T03')?.executionStatus).toBe('Not Executed');

    const afterGate = computeReleaseReadiness({
      ...transit,
      tasks: inv.nextTasks,
      implementationEvidence: inv.nextEvidence,
      acceptanceCriteria: inv.nextCriteria,
    });
    expect(afterGate.outdatedItemsCount).toBe(2);
    expect(afterGate.score).toBeLessThan(beforeGate.score);

    const postAudit = auditProofChainIntegrity({
      ...transit,
      tasks: inv.nextTasks,
      implementationEvidence: inv.nextEvidence,
      acceptanceCriteria: inv.nextCriteria,
    });
    expect(postAudit.questions).toHaveLength(7);
    expect(postAudit.invalidatedItems.length).toBeGreaterThanOrEqual(2);
    expect(postAudit.invalidatedItems.some((i) => i.itemId === 'EVD-T02' && i.itemType === 'Evidence')).toBe(true);
    expect(postAudit.isReleaseReady).toBe(false);
    expect(postAudit.rows.find((r) => r.requirementId === 'REQ-T03')?.rowStatus).toBe('Invalidated');
  });

  it('answers all 7 ProofChain integrity questions and grants Release Ready only when every chain is approved & verified', () => {
    const transit = getTransit();
    const baselineAudit = auditProofChainIntegrity(transit);
    expect(baselineAudit.questions.map((q) => q.id)).toEqual([
      'approved',
      'evidence_linked',
      'evidence_verified',
      'tests_passing',
      'incomplete',
      'invalidated',
      'release_ready',
    ]);
    expect(baselineAudit.incompleteRequirementReasons.length).toBeGreaterThan(0);
    expect(baselineAudit.isReleaseReady).toBe(false);

    const withPendingEv = auditProofChainIntegrity({
      ...transit,
      implementationEvidence: [
        ...(transit.implementationEvidence || []),
        {
          id: 'EVD-UNVERIFIED-TEST',
          requirementId: transit.requirements[0].id,
          kind: 'Pull Request',
          reference: 'https://github.com/org/repo/pull/42',
          summary: 'Awaiting QA review',
          status: 'Pending Review',
          submittedAt: new Date().toISOString(),
        },
      ],
    });
    expect(withPendingEv.unverifiedEvidenceReasons.some((u) => u.evidenceId === 'EVD-UNVERIFIED-TEST')).toBe(true);

    // Construct a fully approved, confirmed, tested, verified 1-requirement project
    const cleanProject = {
      ...transit,
      requirements: [
        {
          ...transit.requirements[0],
          id: 'REQ-CLEAN-1',
          status: 'Confirmed' as const,
          clientApproval: 'Approved' as const,
          verificationState: 'verified_exact' as const,
        },
      ],
      acceptanceCriteria: [
        {
          ...transit.acceptanceCriteria[0],
          id: 'AC-CLEAN-1',
          requirementId: 'REQ-CLEAN-1',
          executionStatus: 'Passed' as const,
        },
      ],
      tasks: [
        {
          id: 'TSK-CLEAN-1',
          requirementId: 'REQ-CLEAN-1',
          title: 'Build feature',
          owner: 'Eng',
          status: 'Done' as const,
          dependsOnTaskIds: [],
          updatedAt: new Date().toISOString(),
        },
      ],
      implementationEvidence: [
        {
          id: 'EVD-CLEAN-1',
          requirementId: 'REQ-CLEAN-1',
          taskId: 'TSK-CLEAN-1',
          kind: 'Commit' as const,
          reference: 'https://github.com/org/repo/commit/abcdef1',
          summary: 'Verified implementation',
          status: 'Verified' as const,
          submittedAt: new Date().toISOString(),
        },
      ],
      risks: [],
      changeProposals: [],
    };
    const cleanAudit = auditProofChainIntegrity(cleanProject);
    expect(cleanAudit.isReleaseReady).toBe(true);
    expect(cleanAudit.releaseVerdictLabel).toBe('Release Ready');
    expect(cleanAudit.incompleteRequirementReasons).toHaveLength(0);
    expect(cleanAudit.invalidatedItems).toHaveLength(0);
  });

  it('allows only safe http/https URLs for clickable evidence links', () => {
    expect(isSafeHttpUrl('https://github.com/org/repo/commit/abc')).toBe(true);
    expect(isSafeHttpUrl('http://localhost:3000/test')).toBe(true);
    expect(isSafeHttpUrl('javascript:alert(1)')).toBe(false);
    expect(isSafeHttpUrl('data:text/html,<script>alert(1)</script>')).toBe(false);
  });
});

describe('Server Auth Store & Owner Isolation', () => {
  let tmpDir: string;
  let dbPath: string;
  let store: BuildSignalStore;

  beforeAll(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'buildsignal-unit-auth-'));
    dbPath = path.resolve(tmpDir, 'buildsignal.db');
    store = new BuildSignalStore(tmpDir);
  });

  afterAll(() => {
    store.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('hashes and verifies passwords with per-user scrypt salt', async () => {
    const hashed = await hashPassword('strong-pass-123');
    expect(hashed.hash).not.toContain('strong-pass-123');
    expect(await verifyPassword('strong-pass-123', hashed.salt, hashed.hash)).toBe(true);
    expect(await verifyPassword('wrong-pass', hashed.salt, hashed.hash)).toBe(false);
  });

  it('enforces cross-owner isolation and strips private metadata from public review links', async () => {
    const suffix = Date.now();
    const alice = await store.registerUser({
      email: `alice.${suffix}@example.test`,
      displayName: 'Alice Test',
      password: 'password-alice-1',
    });
    const bob = await store.registerUser({
      email: `bob.${suffix}@example.test`,
      displayName: 'Bob Test',
      password: 'password-bob-123',
    });
    expect('user' in alice && 'user' in bob).toBe(true);
    if (!('user' in alice) || !('user' in bob)) return;

    const authCheck = await store.authenticateUser({ email: alice.user.email, password: 'password-alice-1' });
    expect('token' in authCheck).toBe(true);

    const transit = getTransit();
    const ownedProject = {
      ...transit,
      id: `test-proj-${suffix}`,
      reviewToken: `tok-${suffix}`,
      isDemo: false,
    };
    const saved = store.upsertProjectForOwner(alice.user.id, ownedProject);
    expect('ok' in saved && saved.ok).toBe(true);
    if (!('ok' in saved)) return;

    // Server issues high-entropy reviewToken rather than trusting weak client string
    expect(saved.project.reviewToken).not.toBe(ownedProject.reviewToken);
    expect(saved.project.reviewToken.startsWith('bs_')).toBe(true);

    // Bob must be blocked (403) from overwriting or deleting Alice's project
    const bobEdit = store.upsertProjectForOwner(bob.user.id, saved.project);
    expect('status' in bobEdit && bobEdit.status).toBe(403);
    const bobDelete = store.deleteProjectForOwner(bob.user.id, ownedProject.id);
    expect('status' in bobDelete && bobDelete.status).toBe(403);

    // Public review route strips ownerId and email
    const pubResult = store.getPublicReviewProject(saved.project.reviewToken);
    expect('project' in pubResult).toBe(true);
    if (!('project' in pubResult)) return;
    expect(pubResult.project.id).toBe(ownedProject.id);
    expect('ownerId' in pubResult.project).toBe(false);
    expect('email' in pubResult.project).toBe(false);

    // Alice can delete her own project
    const aliceDelete = store.deleteProjectForOwner(alice.user.id, ownedProject.id);
    expect('ok' in aliceDelete && aliceDelete.ok).toBe(true);
  });

  it('persists only SHA-256 hashed session tokens in SQLite and revokes cleanly', async () => {
    const suffix = Date.now() + 7;
    const reg = await store.registerUser({
      email: `sess.${suffix}@example.test`,
      displayName: 'Session Tester',
      password: 'strong-session-pass-9',
    });
    expect('user' in reg).toBe(true);
    if (!('user' in reg)) return;

    const rawToken = store.issueSessionToken(reg.user.id);
    expect(store.getUserBySessionToken(rawToken)?.id).toBe(reg.user.id);

    const checkDb = new DatabaseSync(dbPath, { readOnly: true });
    const sessionRow = checkDb.prepare('SELECT token_hash FROM sessions WHERE user_id = ?').get(reg.user.id) as
      | { token_hash: string }
      | undefined;
    checkDb.close();
    expect(sessionRow?.token_hash).toBeDefined();
    expect(sessionRow?.token_hash).not.toBe(rawToken);
    expect(sessionRow?.token_hash).toMatch(/^[a-f0-9]{64}$/);

    const diskRaw = fs.readFileSync(dbPath, 'utf-8');
    expect(diskRaw).not.toContain(rawToken);

    store.revokeSessionToken(rawToken);
    expect(store.getUserBySessionToken(rawToken)).toBeNull();
  });
});

describe('Context Retrieval, Project Isolation & Local Copilot', () => {
  it('chunks long documents with overlapping context labels', () => {
    const longText = Array.from({ length: 30 }, (_, i) => `Sentence ${i + 1} describes operational requirement rule alpha.`).join(' ');
    const chunks = chunkDocumentText('DOC-1', 'spec.md', longText, 400, 80);
    expect(chunks.length).toBeGreaterThan(2);
    expect(chunks[0].locationLabel).toBe('spec.md · Section 1');
    expect(chunks.every((c) => c.docId === 'DOC-1')).toBe(true);
  });

  it('isolates document context strictly to the active project', () => {
    const projA = getEcom();
    const projB = getTransit();
    const secretMarker = 'UNIQUE_MARITIME_SECRET_9941';
    const docB = {
      id: 'DOC-B',
      name: 'transit-private.txt',
      mimeType: 'text/plain',
      sizeBytes: 64,
      kind: 'txt' as const,
      textContent: `Confidential clause: ${secretMarker} applies only to Project B.`,
      chunks: chunkDocumentText('DOC-B', 'transit-private.txt', `Confidential clause: ${secretMarker} applies only to Project B.`),
      uploadedAt: new Date().toISOString(),
      charCount: 64,
    };
    const ctxA = retrieveRelevantContext({ ...projA, documents: [] }, secretMarker);
    const ctxB = retrieveRelevantContext({ ...projB, documents: [docB] }, secretMarker);
    expect(ctxA.contextText).not.toContain(secretMarker);
    expect(ctxB.contextText).toContain(secretMarker);
  });

  it('answers unclear, test, build-first, and release-blocker queries deterministically', () => {
    const transit = getTransit();
    const unclear = answerCopilotDeterministic(transit, 'What requirements are still unclear?');
    expect(unclear.answer.length).toBeGreaterThan(20);
    expect(unclear.citedIds.length).toBeGreaterThan(0);

    const tests = answerCopilotDeterministic(transit, 'Which tests are missing or failed?');
    expect(tests.answer).toContain('Acceptance criteria coverage');

    const buildFirst = answerCopilotDeterministic(transit, 'What should we build first?');
    expect(buildFirst.answer).toContain('Recommended starting order');

    const release = answerCopilotDeterministic(transit, 'What blocks release readiness?');
    expect(release.answer).toContain('Release Gate verdict:');
  });
});

describe('Universal 12-Industry Deterministic Pipeline', () => {
  const scenarios = [
    {
      industry: 'Agriculture Cold-Chain',
      prompt: 'Build a cold-chain IoT temperature monitor for 400 refrigerated trucks with SMS alerts when cargo exceeds 4C for 10 minutes. Must be fast.',
    },
    {
      industry: 'Veterinary Clinic',
      prompt: 'Create a veterinary appointment and vaccination record system for 3 clinics with owner reminders. Initially 500 pets, later note says 50,000 pets.',
    },
    {
      industry: 'Banking Loan Underwriting',
      prompt: 'Develop a small-business loan underwriting portal with document verification, credit rule scoring, and audit logs. Do not include crypto payouts.',
    },
    {
      industry: 'Maritime Cargo',
      prompt: 'Build a container manifest tracker for port operators with customs hold alerts, bill of lading uploads, and role-based access.',
    },
    {
      industry: 'Cybersecurity SOC Triage',
      prompt: 'Create an incident triage console ingesting SIEM alerts, SLA escalation timers within 15 minutes, and post-mortem exports.',
    },
    {
      industry: 'Real Estate Leasing',
      prompt: 'Develop a commercial lease management app tracking renewals, maintenance tickets, and rent invoices. Launch in April or July.',
    },
    {
      industry: 'Manufacturing PLC Inventory',
      prompt: 'Build a factory spare-parts inventory tracker syncing PLC downtime counters with reorder notifications and barcode scanning.',
    },
    {
      industry: 'Restaurant Kitchen Ops',
      prompt: 'Create a kitchen display system syncing table orders, prep station timers under 5 seconds, allergen warnings, and shift summaries.',
    },
    {
      industry: 'Municipal Waste Routing',
      prompt: 'Develop a city waste collection route optimizer for 120 trucks with missed-pickup citizen reports and depot weigh-in records.',
    },
    {
      industry: 'Nonprofit Grant Disbursement',
      prompt: 'Build a grant application portal with committee scoring rubrics, milestone disbursements, and tax receipt generation.',
    },
    {
      industry: 'Solar Microgrid Dispatch',
      prompt: 'Create a microgrid dispatch dashboard monitoring battery state of charge, inverter faults, and peak-shaving schedules.',
    },
    {
      industry: 'Hotel Housekeeping',
      prompt: 'Develop a hotel room turnover tracker connecting front-desk checkouts with housekeeping checklists and inspection photos.',
    },
  ];

  it('extracts requirements, checks quotes, risks, criteria, ProofChain coverage, and exports across 12 distinct industries', () => {
    const firstTitles = new Set<string>();
    const base = getEcom();

    for (const s of scenarios) {
      const analysis = analyzeRequestDeterministic(s.prompt);
      expect(analysis.requirements.length, s.industry).toBeGreaterThan(0);
      firstTitles.add(`${s.industry}:${analysis.requirements[0].title}`);

      // Every extracted evidenceQuote that exists must verify truthfully in the original request
      for (const req of analysis.requirements) {
        if (req.evidenceQuote.trim()) {
          const check = verifyQuoteInSource(s.prompt, req.evidenceQuote);
          expect(check.state, `${s.industry} -> ${req.evidenceQuote}`).not.toBe('unverified');
        }
      }

      const project = {
        ...base,
        id: `test-${s.industry.toLowerCase().replace(/\s+/g, '-')}`,
        name: s.industry,
        category: s.industry,
        originalRequest: s.prompt,
        requirements: analysis.requirements,
        acceptanceCriteria: analysis.acceptanceCriteria,
        risks: analysis.risks,
        dependencies: analysis.dependencies,
      };
      const cov = calculateProofChainCoverage(project);
      expect(cov.totalRequirements).toBeGreaterThan(0);
      const md = buildBlueprintMarkdown(project);
      expect(md).toContain(s.industry);
      const csv = buildRequirementsCsv(project);
      expect(csv.length).toBeGreaterThan(20);
    }

    expect(firstTitles.size).toBe(12);
  });
});

function buildMinimalPdfBuffer(text: string): Buffer {
  const safeText = text.replace(/[()\\]/g, '');
  const stream = `BT /F1 12 Tf 72 720 Td (${safeText}) Tj ET`;
  const objs = [
    '1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n',
    '2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj\n',
    '3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >> endobj\n',
    `4 0 obj << /Length ${Buffer.byteLength(stream, 'utf8')} >> stream\n${stream}\nendstream endobj\n`,
    '5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj\n',
  ];
  let body = '%PDF-1.4\n';
  const offsets: number[] = [0];
  for (const obj of objs) {
    offsets.push(Buffer.byteLength(body, 'utf8'));
    body += obj;
  }
  const xrefPos = Buffer.byteLength(body, 'utf8');
  body += `xref\n0 ${objs.length + 1}\n`;
  body += '0000000000 65535 f \n';
  for (let i = 1; i < offsets.length; i++) {
    body += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  body += `trailer << /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF\n`;
  return Buffer.from(body, 'utf8');
}

describe('Server Document Parser Validation', () => {
  it('parses valid TXT, MD, CSV, and PDF buffers into chunked documents', async () => {
    const txt = await parseUploadedDocumentBuffer({
      originalname: 'brief.txt',
      mimetype: 'text/plain',
      buffer: Buffer.from('Client requests role-based dashboard and invoice export within 30 days.'),
    });
    expect('document' in txt && txt.document.kind === 'txt' && txt.document.chunks.length > 0).toBe(true);

    const md = await parseUploadedDocumentBuffer({
      originalname: 'scope.md',
      mimetype: 'text/markdown',
      buffer: Buffer.from('# Scope\n- Support SSO login\n- Audit trail export'),
    });
    expect('document' in md && md.document.kind === 'md').toBe(true);

    const csv = await parseUploadedDocumentBuffer({
      originalname: 'reqs.csv',
      mimetype: 'text/csv',
      buffer: Buffer.from('id,title\n1,Login\n2,Billing Export'),
    });
    expect('document' in csv && csv.document.kind === 'csv').toBe(true);

    const pdf = await parseUploadedDocumentBuffer({
      originalname: 'client-brief.pdf',
      mimetype: 'application/pdf',
      buffer: buildMinimalPdfBuffer('BuildSignal PDF extraction test brief'),
    });
    expect('document' in pdf && pdf.document.kind === 'pdf' && pdf.document.textContent.includes('BuildSignal')).toBe(true);
  });

  it('rejects unsupported extensions, empty files, oversized files, and binary content disguised as text', async () => {
    const exe = await parseUploadedDocumentBuffer({
      originalname: 'malware.exe',
      mimetype: 'application/octet-stream',
      buffer: Buffer.from('MZfakebinary'),
    });
    expect('code' in exe && exe.code === 'UNSUPPORTED_FILE_TYPE').toBe(true);

    const empty = await parseUploadedDocumentBuffer({
      originalname: 'empty.txt',
      mimetype: 'text/plain',
      buffer: Buffer.alloc(0),
    });
    expect('code' in empty && empty.code === 'EMPTY_FILE').toBe(true);

    const oversized = await parseUploadedDocumentBuffer({
      originalname: 'huge.txt',
      mimetype: 'text/plain',
      buffer: Buffer.alloc(MAX_UPLOAD_BYTES + 10, 'a'),
    });
    expect('code' in oversized && oversized.code === 'FILE_TOO_LARGE').toBe(true);

    const binaryAsTxt = await parseUploadedDocumentBuffer({
      originalname: 'fake.txt',
      mimetype: 'text/plain',
      buffer: Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x00, 0x00, 0x01, 0x02]),
    });
    expect('code' in binaryAsTxt && binaryAsTxt.code === 'BINARY_CONTENT').toBe(true);
  });
});

describe('PII Shield & Hinglish WhatsApp Threads', () => {
  it('masks Indian & global PII without altering budgets, user metrics, or isolated maps', () => {
    const userAInput = 'Client Name: Priya Sharma. Call +91 9876543210, UPI priya@okaxis, GSTIN 27ABCDE1234F1Z5, PIN: 411001, Budget ₹50,000 for 50,000 users.';
    const userBInput = 'Client Name: Rahul Verma. Call +91 9123456789, UPI rahul@ybl.';

    const scrubA = scrubPiiForAi(userAInput);
    const scrubB = scrubPiiForAi(userBInput);

    expect(scrubA.maskedText).toContain('[PHONE_1]');
    expect(scrubA.maskedText).toContain('[UPI_1]');
    expect(scrubA.maskedText).toContain('[GSTIN_1]');
    expect(scrubA.maskedText).toContain('[PIN_1]');
    expect(scrubA.maskedText).toContain('₹50,000');
    expect(scrubA.maskedText).toContain('50,000 users');
    expect(scrubA.maskedText).not.toContain('9876543210');
    expect(scrubA.maskedText).not.toContain('priya@okaxis');

    // Cross-user isolation: restoring using User B's map cannot leak User A's values
    const restoredWrong = restorePiiLocally('[PHONE_1] [UPI_1]', scrubB.map);
    expect(restoredWrong).not.toContain('9876543210');
    expect(restoredWrong).not.toContain('priya@okaxis');

    // Same-session local restoration matches verbatim
    expect(restorePiiLocally(scrubA.maskedText, scrubA.map)).toBe(userAInput);
  });

  it('parses multi-message WhatsApp Hinglish threads and preserves verbatim quote verification', () => {
    const threadText = [
      '[10:12 AM] Client: Bhai ek simple sa chai app jaldi banwana hai, sasta rakhna.',
      '[10:14 AM] Client: 2 hafte me launch chahiye par full app 2 mahine me complete karna.',
      '[10:16 AM] Client: iOS app abhi mat rakhna, analytics baad me dekhte hain.',
    ].join('\n');
    const msgs = parseWhatsAppThread(threadText);
    expect(msgs).toHaveLength(3);
    expect(msgs[0].sender).toBe('Client');

    const analyzed = analyzeRequestDeterministic(threadText);
    expect(analyzed.requirements.some((r) => r.category === 'exclusion')).toBe(true);
    expect(analyzed.risks.some((r) => r.title.includes('Timeline'))).toBe(true);
    for (const r of analyzed.requirements) {
      if (r.evidenceQuote) {
        expect(verifyQuoteInSource(threadText, r.evidenceQuote).state).not.toBe('unverified');
      }
    }
  });

  it('verifies PNG/JPG/WEBP magic bytes, rejects spoofed headers, and builds chunked OCR documents', () => {
    const validPng = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00]);
    const validJpg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
    const validWebp = Buffer.concat([Buffer.from('RIFF'), Buffer.alloc(4), Buffer.from('WEBP')]);
    const spoofedPng = Buffer.from('<html>alert(1)</html>', 'utf8');

    const pngCheck = verifyImageMagicSignature('chat.png', validPng);
    const jpgCheck = verifyImageMagicSignature('board.jpg', validJpg);
    const webpCheck = verifyImageMagicSignature('wireframe.webp', validWebp);
    expect('ok' in pngCheck && pngCheck.ok).toBe(true);
    expect('ok' in jpgCheck && jpgCheck.ok).toBe(true);
    expect('ok' in webpCheck && webpCheck.ok).toBe(true);

    const rejected = verifyImageMagicSignature('evil.png', spoofedPng);
    expect('code' in rejected && rejected.code === 'INVALID_MAGIC_BYTES').toBe(true);

    const doc = buildOcrDocumentRecord({
      originalname: 'whatsapp-chat.png',
      mimeType: 'image/png',
      sizeBytes: validPng.length,
      kind: 'image',
      extractedText: 'Client requests role-based approval and GST invoice export in 14 days.',
    });
    expect(doc.kind).toBe('image');
    expect(doc.chunks.length).toBe(1);
    expect(doc.textContent).toContain('GST invoice export');
  });
});
