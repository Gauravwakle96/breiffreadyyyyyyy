import { describe, expect, it } from 'vitest';
import {
  analyzeRequestDeterministic,
  buildDefaultDependencies,
  calculateReadiness,
  calculateRiskScore,
  computeDependencyImpact,
  detectCircularDependencies,
  detectNumericConflicts,
  evaluateTestability,
  findDuplicatePairs,
  findVagueTerms,
  runProjectValidationChecks,
  verifyQuoteInSource,
} from '../engine/deterministic';
import {
  buildBlueprintMarkdown,
  buildCriteriaCsv,
  buildProjectJson,
  buildRequirementsCsv,
} from '../engine/exports';
import { createSampleProjects } from '../data/samples';
import { runEvaluationSuite } from '../data/evaluation';
import { AIAnalysisResponseSchema, AICriteriaResponseSchema } from '../types/buildsignal';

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
    const reqs = createSampleProjects()[0].requirements;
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
    const [ecom] = createSampleProjects();
    const readiness = calculateReadiness(ecom);
    expect(readiness.totalRequirements).toBe(ecom.requirements.length);
    expect(readiness.overallScore).toBeGreaterThanOrEqual(0);
    expect(readiness.overallScore).toBeLessThanOrEqual(100);
    const sum = readiness.formulaComponents.reduce((acc, c) => acc + c.contribution, 0);
    expect(Math.min(100, sum)).toBe(readiness.overallScore);
    expect(readiness.blockers.length).toBeGreaterThan(0);
  });

  it('traces downstream impact across dependencies', () => {
    const [ecom] = createSampleProjects();
    const deps = buildDefaultDependencies(ecom.requirements, ecom.acceptanceCriteria, ecom.risks);
    const impact = computeDependencyImpact('REQ-002', deps, ecom.requirements, ecom.acceptanceCriteria, ecom.risks);
    expect(impact.impactedRequirementIds).toContain('REQ-002');
    expect(impact.impactedCriterionIds).toContain('AC-002');
  });

  it('generates non-empty CSV, Markdown, and JSON exports from real project data', () => {
    const [ecom] = createSampleProjects();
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

describe('20-Scenario Regression Evaluation Suite', () => {
  it('passes all 20 deterministic evaluation cases', () => {
    const results = runEvaluationSuite();
    expect(results.length).toBe(20);
    const failed = results.filter((r) => !r.passed);
    expect(failed, JSON.stringify(failed, null, 2)).toHaveLength(0);
  });

  it('produces distinct outputs for distinct sample requests', () => {
    const a = analyzeRequestDeterministic('Build a food delivery site with live tracking. Budget is $5,000.');
    const b = analyzeRequestDeterministic('Create an HR payroll dashboard with tax filing. Do not include mobile app.');
    expect(a.requirements[0].title).not.toBe(b.requirements[0].title);
  });

  it('neutralizes spreadsheet formula injection in CSV exports (CWE-1236)', () => {
    const [ecom] = createSampleProjects();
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

    const [ecom] = createSampleProjects();
    expect(detectCircularDependencies(ecom.dependencies)).toHaveLength(0);
  });

  it('runs all 8 automated deterministic project validation checks', () => {
    const [ecom] = createSampleProjects();
    const checks = runProjectValidationChecks(ecom);
    expect(checks).toHaveLength(8);
    expect(checks.find((c) => c.id === 'VAL-03')?.passed).toBe(true); // verified sample quotes
    expect(checks.find((c) => c.id === 'VAL-06')?.passed).toBe(true); // acyclic graph
  });
});
