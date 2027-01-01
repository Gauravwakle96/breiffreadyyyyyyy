import type {
  AcceptanceCriterion,
  Dependency,
  DevelopmentTask,
  ImplementationEvidence,
  ImplementationEvidenceStatus,
  Project,
  ProjectBlueprint,
  ProofChainCoverage,
  ProofChainIntegrityReport,
  ProofChainQuestionAnswer,
  QuoteVerificationState,
  ReadinessBreakdown,
  ReleaseReadinessReport,
  Requirement,
  RequirementIntegrityRow,
  RiskItem,
  RiskLikelihood,
  RiskSeverity,
  ScenarioDomain,
  ScenarioGroup,
  TestabilityReport,
  ThreadMessage,
} from '../types/buildsignal';

/* ── 1. Deterministic Exact & Normalized Quotation Verification ── */

export interface QuoteVerificationResult {
  state: QuoteVerificationState;
  start: number | null;
  end: number | null;
  matchedText: string | null;
  explanation: string;
}

function normalizeTextWithMap(source: string): { normalized: string; indexMap: number[] } {
  const chars: string[] = [];
  const indexMap: number[] = [];
  let lastWasSpace = false;

  for (let i = 0; i < source.length; i++) {
    const raw = source[i];
    const ch = raw === '’' || raw === '‘' ? "'" : raw === '“' || raw === '”' ? '"' : raw.toLowerCase();
    if (/\s/.test(ch)) {
      if (!lastWasSpace && chars.length > 0) {
        chars.push(' ');
        indexMap.push(i);
        lastWasSpace = true;
      }
    } else {
      chars.push(ch);
      indexMap.push(i);
      lastWasSpace = false;
    }
  }
  if (chars[chars.length - 1] === ' ') {
    chars.pop();
    indexMap.pop();
  }
  return { normalized: chars.join(''), indexMap };
}

export function verifyQuoteInSource(sourceText: string, quote: string): QuoteVerificationResult {
  const cleanQuote = quote.trim();
  if (!cleanQuote) {
    return {
      state: 'none_provided',
      start: null,
      end: null,
      matchedText: null,
      explanation: 'No supporting quotation provided — treat as missing or proposed suggestion.',
    };
  }

  if (!sourceText.trim()) {
    return {
      state: 'unverified',
      start: null,
      end: null,
      matchedText: null,
      explanation: 'Original request is empty; quotation cannot be verified.',
    };
  }

  // Exact substring match first (highest integrity)
  const exactIdx = sourceText.indexOf(cleanQuote);
  if (exactIdx !== -1) {
    return {
      state: 'verified_exact',
      start: exactIdx,
      end: exactIdx + cleanQuote.length,
      matchedText: sourceText.slice(exactIdx, exactIdx + cleanQuote.length),
      explanation: `Verified exact match at chars ${exactIdx}–${exactIdx + cleanQuote.length}.`,
    };
  }

  // Normalized whitespace/quote/case match
  const normSource = normalizeTextWithMap(sourceText);
  const normQuote = normalizeTextWithMap(cleanQuote).normalized;
  if (normQuote.length >= 3) {
    const normIdx = normSource.normalized.indexOf(normQuote);
    if (normIdx !== -1) {
      const start = normSource.indexMap[normIdx];
      const endChar = normSource.indexMap[normIdx + normQuote.length - 1];
      const end = endChar !== undefined ? endChar + 1 : start + cleanQuote.length;
      return {
        state: 'verified_normalized',
        start,
        end,
        matchedText: sourceText.slice(start, end),
        explanation: `Verified normalized match at chars ${start}–${end} (minor casing/spacing variance).`,
      };
    }
  }

  return {
    state: 'unverified',
    start: null,
    end: null,
    matchedText: null,
    explanation: 'Rejected: phrase does not appear verbatim or normalized in the original client request.',
  };
}

/* ── 2. Vagueness, Conflict & Exclusion Detection ── */

export const VAGUE_TERMS_DICTIONARY: Record<string, string> = {
  modern: 'Subjective visual style with no design reference, component system, or benchmark.',
  simple: 'Undefined workflow complexity or screen count.',
  fast: 'Missing response-time threshold (e.g., p95 latency) and concurrent load conditions.',
  quickly: 'Missing calendar delivery date or milestone schedule.',
  asap: 'Urgency expressed without an exact deadline or phased release plan.',
  scalable: 'Undefined peak concurrent users, traffic growth, or throughput target.',
  'many users': 'No numeric concurrent or registered user count specified.',
  'large number': 'No measurable user or record volume target specified.',
  thousands: 'Ambiguous order of magnitude — 1,000 vs. 50,000 changes infrastructure materially.',
  secure: 'Missing authentication method, authorization boundaries, encryption, or compliance scope.',
  'mobile-friendly': 'Undefined breakpoint targets, native app vs. responsive web scope.',
  'user-friendly': 'Unmeasurable UX goal without accessibility or usability acceptance criteria.',
  limited: 'Unspecified quantitative constraint (budget cap, storage cap, or seat limit).',
  approximately: 'Approximate target lacks acceptable variance bounds.',
  soon: 'Unanchored timeline without specific calendar date.',
  easy: 'Subjective usability phrase without task-completion criteria.',
  jaldi: 'Hinglish urgency — "jaldi" expresses rush without a calendar date or SLA.',
  sasta: 'Hinglish subjective cost phrasing — confirm exact MVP budget ceiling.',
  'simple sa': 'Hinglish subjective UX phrase lacking explicit workflow boundaries.',
  'thoda fast': 'Hinglish subjective speed phrase missing numeric response-time target.',
  'baad me': 'Deferred scope — "baad me" requires explicit Phase 2 boundary or exclusion.',
  'baad mein': 'Deferred scope — "baad mein" requires explicit Phase 2 boundary or exclusion.',
  'dekhte hain': 'Uncommitted decision leaving scope or provider selection unresolved.',
  'sab kuch': 'Unbounded scope request ("everything") without itemized module list.',
  'zyada users': 'Undefined Hinglish scale target — specify concurrent vs total users.',
};

export function findVagueTerms(text: string): string[] {
  const lower = text.toLowerCase();
  const found: string[] = [];
  for (const term of Object.keys(VAGUE_TERMS_DICTIONARY)) {
    const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(`\\b${escaped}\\b`, 'i');
    if (regex.test(lower)) {
      found.push(term);
    }
  }
  return found;
}

export interface DetectedConflict {
  topic: string;
  explanation: string;
  snippets: string[];
}

export function detectNumericConflicts(sourceText: string): DetectedConflict[] {
  const conflicts: DetectedConflict[] = [];
  const lower = sourceText.toLowerCase();

  // Detect conflicting user counts (e.g., 500 users vs 50,000 users)
  const userMatches = [...sourceText.matchAll(/(\d{1,3}(?:,\d{3})*|\d+)\s*(?:concurrent\s+|active\s+|total\s+)?users?\b/gi)];
  const uniqueUserNums = new Map<number, string>();
  for (const m of userMatches) {
    const num = Number(m[1].replace(/,/g, ''));
    if (Number.isFinite(num) && num > 0 && !uniqueUserNums.has(num)) {
      uniqueUserNums.set(num, m[0]);
    }
  }
  if (uniqueUserNums.size >= 2) {
    const nums = [...uniqueUserNums.keys()].sort((a, b) => a - b);
    const ratio = nums[nums.length - 1] / nums[0];
    if (ratio >= 2) {
      conflicts.push({
        topic: 'Conflicting User Capacity',
        explanation: `Source specifies incompatible user targets (${nums.map((n) => n.toLocaleString()).join(' vs. ')} users). Capacity architecture cannot be finalized until reconciled.`,
        snippets: [...uniqueUserNums.values()],
      });
    }
  }

  // Detect conflicting deadlines (e.g., months or week durations)
  const monthMatches = [...sourceText.matchAll(/\b(january|february|march|april|may|june|july|august|september|october|november|december)\b/gi)];
  const uniqueMonths = [...new Set(monthMatches.map((m) => m[1].toLowerCase()))];
  if (uniqueMonths.length >= 2) {
    conflicts.push({
      topic: 'Conflicting Target Launch Dates',
      explanation: `Multiple distinct target months appear in the request (${uniqueMonths.map((m) => m[0].toUpperCase() + m.slice(1)).join(' vs. ')}). Confirm which milestone is the hard deadline.`,
      snippets: uniqueMonths,
    });
  }

  const weekMatches = [...sourceText.matchAll(/\b(\d+)\s*(?:weeks?|months?|days?|hafta|hafte|mahina|mahine|din)\b/gi)];
  if (weekMatches.length >= 2) {
    const labels = [...new Set(weekMatches.map((m) => m[0].toLowerCase()))];
    if (labels.length >= 2 && /deadline|launch|deliver|ready|by |in |chahiye|banwana|complete|karna/.test(lower)) {
      const normalizedDays = labels.map((l) => {
        const val = Number(l.match(/\d+/)?.[0] || 0);
        if (l.includes('month') || l.includes('mahin')) return val * 30;
        if (l.includes('week') || l.includes('haft')) return val * 7;
        return val;
      });
      const maxD = Math.max(...normalizedDays);
      const minD = Math.min(...normalizedDays);
      if (minD > 0 && maxD / minD >= 1.5) {
        conflicts.push({
          topic: 'Conflicting Timeline Statements',
          explanation: `Duration references diverge significantly (${labels.join(' vs. ')}). Confirm final schedule baseline.`,
          snippets: labels,
        });
      }
    }
  }

  // Detect budget conflict (e.g., "₹50,000" vs "₹2,00,000" or "$5,000" vs "$20,000" or "50k" vs "2 lakh")
  const budgetMatches = [...sourceText.matchAll(/(?:₹|\$|€|£|rs\.?\s*)\s*(\d[\d,]*)(?:\s*(k|lakh|lac))?/gi)];
  const uniqueBudgets = [
    ...new Set(
      budgetMatches.map((m) => {
        const raw = Number(m[1].replace(/,/g, ''));
        const unit = (m[2] || '').toLowerCase();
        if (unit === 'k') return raw * 1000;
        if (unit === 'lakh' || unit === 'lac') return raw * 100_000;
        return raw;
      })
    ),
  ].filter((n) => n > 0);
  if (uniqueBudgets.length >= 2) {
    const sorted = uniqueBudgets.sort((a, b) => a - b);
    if (sorted[sorted.length - 1] / sorted[0] >= 1.5) {
      conflicts.push({
        topic: 'Conflicting Budget Figures',
        explanation: `Multiple diverging budget amounts detected (${budgetMatches.map((m) => m[0]).join(' vs. ')}). Clarify total vs. phase-1 budget.`,
        snippets: budgetMatches.map((m) => m[0]),
      });
    }
  }

  return conflicts;
}

export function parseWhatsAppThread(rawText: string): ThreadMessage[] {
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  const messages: ThreadMessage[] = [];
  let idx = 1;

  for (const line of lines) {
    // Pattern 1: [10:15 AM, 12/05/2026] Sender: Message
    const bracketed = line.match(/^\[([^\]]+)\]\s*([^:]{1,40}):\s*(.+)$/);
    if (bracketed) {
      messages.push({
        id: `MSG-${String(idx++).padStart(3, '0')}`,
        timestamp: bracketed[1].trim(),
        sender: bracketed[2].trim(),
        body: bracketed[3].trim(),
      });
      continue;
    }

    // Pattern 2: 12/05/26, 10:15 am - Sender: Message
    const exported = line.match(/^(\d{1,2}[/-]\d{1,2}[/-]\d{2,4},?\s+[^-]+?)\s*-\s*([^:]{1,40}):\s*(.+)$/);
    if (exported) {
      messages.push({
        id: `MSG-${String(idx++).padStart(3, '0')}`,
        timestamp: exported[1].trim(),
        sender: exported[2].trim(),
        body: exported[3].trim(),
      });
      continue;
    }

    // Pattern 3: Sender: Message
    const labeled = line.match(/^([A-Za-z][A-Za-z0-9\s._-]{1,28}):\s+(.+)$/);
    if (labeled && !/^https?$/i.test(labeled[1])) {
      messages.push({
        id: `MSG-${String(idx++).padStart(3, '0')}`,
        timestamp: `Msg ${idx}`,
        sender: labeled[1].trim(),
        body: labeled[2].trim(),
      });
      continue;
    }

    if (messages.length > 0) {
      messages[messages.length - 1].body += ` ${line}`;
    } else {
      messages.push({
        id: `MSG-${String(idx++).padStart(3, '0')}`,
        timestamp: `Msg ${idx}`,
        sender: 'Client',
        body: line,
      });
    }
  }

  return messages;
}

/* ── 3. Deterministic Duplicate Requirement Detector ── */

function tokenize(text: string): Set<string> {
  const stop = new Set([
    'the', 'a', 'an', 'and', 'or', 'to', 'of', 'in', 'on', 'for', 'with', 'be', 'is', 'are', 'can', 'should', 'must', 'will', 'users', 'user', 'system', 'platform', 'app', 'application', 'website', 'able',
  ]);
  return new Set(
    text
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((w) => w.length > 2 && !stop.has(w))
  );
}

export function findDuplicatePairs(requirements: Requirement[]): Array<[string, string, number]> {
  const pairs: Array<[string, string, number]> = [];
  for (let i = 0; i < requirements.length; i++) {
    const tokensA = tokenize(`${requirements[i].title} ${requirements[i].description}`);
    if (tokensA.size === 0) continue;
    for (let j = i + 1; j < requirements.length; j++) {
      const tokensB = tokenize(`${requirements[j].title} ${requirements[j].description}`);
      if (tokensB.size === 0) continue;
      let overlap = 0;
      for (const t of tokensA) {
        if (tokensB.has(t)) overlap++;
      }
      const union = tokensA.size + tokensB.size - overlap;
      const jaccard = union > 0 ? overlap / union : 0;
      if (jaccard >= 0.52) {
        pairs.push([requirements[i].id, requirements[j].id, Number(jaccard.toFixed(2))]);
      }
    }
  }
  return pairs;
}

/* ── 4. Deterministic Testability Intelligence Engine ── */

const MEASURABLE_PATTERN =
  /(\b\d+(?:\.\d+)?\s*(?:ms|s|sec|seconds?|min|minutes?|hours?|days?|mb|gb|kb|%|percent|users?|requests?|req\/s|rps|items?|characters?|chars?|records?|px|fps|₹|\$|€|£)\b|\b(?:http|status)\s*\d{3}\b|\bp(?:50|95|99)\b|\bwithin\s+\d+|\bat\s+least\s+\d+|\bmaximum\s+of\s+\d+|\bno\s+more\s+than\s+\d+|\bexact(?:ly)?\s+\d+|\bmust\s+(?:not\s+)?(?:reject|return|block|prevent|invalidate|create|display|persist|redirect)\b)/i;

const CONDITION_PATTERN =
  /\b(when|if|under|given|while|during|upon|after|before|with\s+(?:valid|invalid|empty|duplicate|expired|unauthenticated|missing)|for\s+(?:each|all|every|concurrent))\b/i;

const OBSERVABLE_VERB_PATTERN =
  /\b(display|show|render|return|reject|create|save|persist|send|redirect|invalidate|delete|update|block|allow|record|calculate|export|download|generate|notify|lock|prevent|filter|sort|paginate|upload|authenticate|complete|respond|load|process|sync|execute|issue|transition)\b/i;

const VAGUE_ONLY_PATTERN =
  /\b(fast|modern|simple|user-friendly|easy|nice|clean|scalable|many users|large number|quickly|asap|seamless|robust|intuitive|good|better|smooth)\b/i;

export function evaluateTestability(input: {
  given?: string;
  when?: string;
  then: string;
  expectedOutcome?: string;
  verificationMethod?: string;
}): TestabilityReport {
  const combined = `${input.given || ''} ${input.when || ''} ${input.then || ''} ${input.expectedOutcome || ''}`.trim();
  const hasObservableBehavior = OBSERVABLE_VERB_PATTERN.test(combined);
  const hasMeasurableThreshold = MEASURABLE_PATTERN.test(combined);
  const hasDefinedConditions = Boolean((input.given && input.given.trim().length > 6) || CONDITION_PATTERN.test(combined));
  const hasExpectedOutcome = Boolean(
    (input.expectedOutcome && input.expectedOutcome.trim().length > 6) || (input.then && input.then.trim().length > 10)
  );
  const hasVerificationMethod = Boolean(
    input.verificationMethod &&
      input.verificationMethod.trim().length > 4 &&
      !/^(tbd|pending|unknown|to be confirmed|none)$/i.test(input.verificationMethod.trim())
  );
  const containsVague = VAGUE_ONLY_PATTERN.test(combined);

  const missingElements: string[] = [];
  if (!hasObservableBehavior) missingElements.push('Observable system behavior verb (e.g., return, reject, display, persist)');
  if (!hasMeasurableThreshold) missingElements.push('Measurable threshold or deterministic pass/fail rule (e.g., HTTP 401, <= 2s, >= 95%)');
  if (!hasDefinedConditions) missingElements.push('Defined test preconditions / load context');
  if (!hasExpectedOutcome) missingElements.push('Specific expected outcome statement');
  if (!hasVerificationMethod) missingElements.push('Concrete verification method (e.g., integration test, load test, manual checklist)');

  let score = 0;
  if (hasObservableBehavior) score += 20;
  if (hasMeasurableThreshold) score += 30;
  if (hasDefinedConditions) score += 20;
  if (hasExpectedOutcome) score += 15;
  if (hasVerificationMethod) score += 15;

  // Penalize vague adjectives when no numeric threshold anchors them
  if (containsVague && !hasMeasurableThreshold) {
    score = Math.min(score, 40);
  }

  let status: TestabilityReport['status'];
  let reason: string;
  let suggestedClarification: string;

  if (score >= 80 && hasObservableBehavior && hasMeasurableThreshold && hasVerificationMethod) {
    status = 'Potentially Testable';
    reason = 'Contains observable behavior, deterministic threshold/assertion, preconditions, and a verification method. (Not yet executed.)';
    suggestedClarification = 'Ready to execute verification against a staging build; record actual test result once run.';
  } else if (score >= 50) {
    status = 'Partially Testable';
    reason = `Some structure exists, but ${missingElements.length} element${missingElements.length === 1 ? '' : 's'} remain incomplete.`;
    suggestedClarification = `Specify: ${missingElements.slice(0, 2).join('; ')}.`;
  } else {
    status = 'Not Testable';
    reason = containsVague && !hasMeasurableThreshold
      ? 'Uses subjective/vague wording without measurable pass/fail thresholds or testing conditions.'
      : 'Lacks observable outcome, concrete thresholds, and verifiable conditions.';
    suggestedClarification = /fast|performance|load|users|scal/i.test(combined)
      ? 'What is the maximum acceptable response time (e.g., p95 <= 2s) under what concurrent user load?'
      : /secure|auth|login|privacy/i.test(combined)
      ? 'Which auth method, session timeout, and rejection behavior (e.g., HTTP 401 on invalid token) must be verified?'
      : 'Replace subjective wording with a concrete trigger, numeric threshold, and pass/fail verification step.';
  }

  return {
    status,
    score,
    hasObservableBehavior,
    hasMeasurableThreshold,
    hasDefinedConditions,
    hasExpectedOutcome,
    hasVerificationMethod,
    missingElements,
    suggestedClarification,
    reason,
  };
}

/* ── 5. Transparent Risk Scoring Engine ── */

export function calculateRiskScore(severity: RiskSeverity, likelihood: RiskLikelihood): {
  score: number;
  band: 'Critical' | 'High' | 'Medium' | 'Low';
} {
  const score = severity * likelihood;
  if (score >= 16) return { score, band: 'Critical' };
  if (score >= 10) return { score, band: 'High' };
  if (score >= 5) return { score, band: 'Medium' };
  return { score, band: 'Low' };
}

/* ── 6. Transparent Deterministic Readiness Formula ── */

export function calculateReadiness(project: Pick<
  Project,
  'requirements' | 'acceptanceCriteria' | 'risks' | 'scenarioGroups' | 'changeProposals'
>): ReadinessBreakdown {
  const reqs = project.requirements;
  const total = reqs.length;

  const confirmedCount = reqs.filter((r) => r.status === 'Confirmed').length;
  const needsClarificationCount = reqs.filter((r) => r.status === 'Needs Clarification').length;
  const missingCount = reqs.filter((r) => r.status === 'Missing').length;
  const conflictingCount = reqs.filter((r) => r.status === 'Conflicting').length;
  const assumedCount = reqs.filter((r) => r.status === 'Assumed').length;
  const proposedCount = reqs.filter((r) => r.status === 'Proposed').length;

  const clientTextReqs = reqs.filter((r) => r.origin === 'client_text' || r.evidenceQuote.trim().length > 0);
  const verifiedQuotesCount = reqs.filter(
    (r) => r.verificationState === 'verified_exact' || r.verificationState === 'verified_normalized'
  ).length;
  const unverifiedQuotesCount = reqs.filter((r) => r.verificationState === 'unverified').length;

  const criteria = project.acceptanceCriteria;
  const testableCount = criteria.filter((c) => c.testability.status === 'Potentially Testable').length;
  const partiallyTestableCount = criteria.filter((c) => c.testability.status === 'Partially Testable').length;
  const untestableCount = criteria.filter((c) => c.testability.status === 'Not Testable').length;

  const reqsWithCriteria = new Set(criteria.map((c) => c.requirementId));
  const reqsWithVerifiedMethod = new Set(
    criteria
      .filter((c) => c.testability.hasVerificationMethod)
      .map((c) => c.requirementId)
  );

  const openCriticalRisks = project.risks.filter((r) => r.status === 'Open' && r.score >= 16).length;
  const pendingScenarios = project.scenarioGroups.filter((s) => !s.selectedOptionId).length;
  const pendingChanges = project.changeProposals.filter((c) => c.status === 'Pending Review').length;
  const pendingDecisions = pendingScenarios + pendingChanges + conflictingCount;

  const safePct = (num: number, den: number) => (den > 0 ? Math.round((num / den) * 100) : 0);

  // Explicit weighted deterministic formula totaling 100%
  const confirmedPct = safePct(confirmedCount, total);
  const evidencePct = clientTextReqs.length > 0 ? safePct(verifiedQuotesCount, clientTextReqs.length) : 0;
  const criteriaCoveragePct = safePct(reqsWithCriteria.size, total);
  const testabilityPct = safePct(testableCount, criteria.length);
  const conflictFreePct = total > 0 ? Math.round(((total - conflictingCount - missingCount) / total) * 100) : 0;
  const clampedConflictFree = Math.max(0, conflictFreePct);
  const verificationCoveragePct = safePct(reqsWithVerifiedMethod.size, total);

  const formulaComponents = [
    {
      label: 'Confirmed Requirements',
      weight: 25,
      rawPct: confirmedPct,
      contribution: Math.round(confirmedPct * 0.25),
      detail: `${confirmedCount}/${total} marked Confirmed`,
    },
    {
      label: 'Verified Source Evidence',
      weight: 20,
      rawPct: evidencePct,
      contribution: Math.round(evidencePct * 0.2),
      detail: `${verifiedQuotesCount}/${clientTextReqs.length || 0} quotes verified in source text`,
    },
    {
      label: 'Criteria Coverage',
      weight: 20,
      rawPct: criteriaCoveragePct,
      contribution: Math.round(criteriaCoveragePct * 0.2),
      detail: `${reqsWithCriteria.size}/${total} requirements linked to criteria`,
    },
    {
      label: 'Deterministic Testability',
      weight: 20,
      rawPct: testabilityPct,
      contribution: Math.round(testabilityPct * 0.2),
      detail: `${testableCount}/${criteria.length || 0} criteria Potentially Testable`,
    },
    {
      label: 'Conflict & Gap Resolution',
      weight: 15,
      rawPct: clampedConflictFree,
      contribution: Math.round(clampedConflictFree * 0.15),
      detail: `${conflictingCount} conflicts · ${missingCount} missing decisions`,
    },
  ];

  const overallScore = total === 0
    ? 0
    : Math.min(
        100,
        formulaComponents.reduce((sum, item) => sum + item.contribution, 0)
      );

  const blockers: string[] = [];
  if (total === 0) blockers.push('No requirements extracted yet. Analyze the client request first.');
  if (conflictingCount > 0) blockers.push(`${conflictingCount} conflicting requirement${conflictingCount > 1 ? 's' : ''} must be reconciled.`);
  if (missingCount > 0) blockers.push(`${missingCount} missing decision${missingCount > 1 ? 's' : ''} remain unresolved.`);
  if (unverifiedQuotesCount > 0) blockers.push(`${unverifiedQuotesCount} unverified quotation${unverifiedQuotesCount > 1 ? 's' : ''} failed exact source matching.`);
  if (pendingScenarios > 0) blockers.push(`${pendingScenarios} ambiguous scenario${pendingScenarios > 1 ? 's' : ''} awaiting interpretation choice.`);
  if (untestableCount > 0) blockers.push(`${untestableCount} acceptance criteri${untestableCount > 1 ? 'a are' : 'on is'} currently Not Testable.`);
  if (openCriticalRisks > 0) blockers.push(`${openCriticalRisks} critical risk${openCriticalRisks > 1 ? 's' : ''} remain open.`);
  if (pendingChanges > 0) blockers.push(`${pendingChanges} pending change proposal${pendingChanges > 1 ? 's' : ''} require human review.`);

  return {
    overallScore,
    totalRequirements: total,
    confirmedCount,
    needsClarificationCount,
    missingCount,
    conflictingCount,
    assumedCount,
    proposedCount,
    verifiedQuotesCount,
    unverifiedQuotesCount,
    testableCount,
    partiallyTestableCount,
    untestableCount,
    criteriaCoveragePct,
    verificationCoveragePct,
    openCriticalRisks,
    pendingDecisions,
    formulaComponents,
    blockers,
  };
}

/* ── 7. Dependency Traversal & Change Impact Analysis ── */

export function computeDependencyImpact(
  rootId: string,
  dependencies: Dependency[],
  requirements: Requirement[],
  criteria: AcceptanceCriterion[],
  risks: RiskItem[]
): {
  impactedRequirementIds: string[];
  impactedCriterionIds: string[];
  impactedRiskIds: string[];
  traversalPath: string[];
} {
  const adjacency = new Map<string, Set<string>>();
  for (const dep of dependencies) {
    if (!adjacency.has(dep.sourceId)) adjacency.set(dep.sourceId, new Set());
    adjacency.get(dep.sourceId)!.add(dep.targetId);
    // Also check reverse blocking/dependency edges conservatively
    if (dep.relationshipType === 'depends_on' || dep.relationshipType === 'blocks') {
      if (!adjacency.has(dep.targetId)) adjacency.set(dep.targetId, new Set());
      adjacency.get(dep.targetId)!.add(dep.sourceId);
    }
  }

  const visited = new Set<string>([rootId]);
  const queue: string[] = [rootId];
  const traversalPath: string[] = [];

  while (queue.length > 0) {
    const current = queue.shift()!;
    traversalPath.push(current);
    const neighbors = adjacency.get(current);
    if (!neighbors) continue;
    for (const next of neighbors) {
      if (!visited.has(next)) {
        visited.add(next);
        queue.push(next);
      }
    }
  }

  const reqIds = new Set(requirements.map((r) => r.id));
  const critIds = new Set(criteria.map((c) => c.id));
  const riskIds = new Set(risks.map((r) => r.id));

  const impactedRequirementIds = [...visited].filter((id) => reqIds.has(id));
  const impactedCriterionIds = [
    ...new Set([
      ...[...visited].filter((id) => critIds.has(id)),
      ...criteria.filter((c) => impactedRequirementIds.includes(c.requirementId)).map((c) => c.id),
    ]),
  ];
  const impactedRiskIds = [
    ...new Set([
      ...[...visited].filter((id) => riskIds.has(id)),
      ...risks
        .filter((r) => r.relatedRequirementIds.some((rid) => impactedRequirementIds.includes(rid)))
        .map((r) => r.id),
    ]),
  ];

  return {
    impactedRequirementIds,
    impactedCriterionIds,
    impactedRiskIds,
    traversalPath,
  };
}

/**
 * Deterministic 3-color DFS circular dependency detector.
 * Returns arrays of node IDs forming cycles (empty if DAG is acyclic).
 */
export function detectCircularDependencies(dependencies: Dependency[]): string[][] {
  const adj = new Map<string, string[]>();
  for (const d of dependencies) {
    if (!adj.has(d.sourceId)) adj.set(d.sourceId, []);
    adj.get(d.sourceId)!.push(d.targetId);
  }

  const state = new Map<string, 0 | 1 | 2>(); // 0=unvisited, 1=visiting, 2=done
  const stack: string[] = [];
  const cycles: string[][] = [];

  function dfs(node: string) {
    state.set(node, 1);
    stack.push(node);
    const neighbors = adj.get(node) || [];
    for (const next of neighbors) {
      const nextState = state.get(next) || 0;
      if (nextState === 1) {
        const cycleStart = stack.indexOf(next);
        if (cycleStart !== -1) {
          cycles.push([...stack.slice(cycleStart), next]);
        }
      } else if (nextState === 0) {
        dfs(next);
      }
    }
    stack.pop();
    state.set(node, 2);
  }

  for (const node of adj.keys()) {
    if ((state.get(node) || 0) === 0) {
      dfs(node);
    }
  }
  return cycles;
}

export interface ProjectValidationCheck {
  id: string;
  label: string;
  passed: boolean;
  summary: string;
  evidence: string;
  suggestedFix: string;
}

/**
 * Automated 8-point deterministic validation audit over real project state.
 */
export function runProjectValidationChecks(project: Project): ProjectValidationCheck[] {
  const missing = project.requirements.filter((r) => r.status === 'Missing');
  const conflicts = project.requirements.filter((r) => r.status === 'Conflicting');
  const unverified = project.requirements.filter((r) => r.verificationState === 'unverified');
  const untestable = project.acceptanceCriteria.filter((c) => c.testability.status === 'Not Testable');
  const pendingScenarios = project.scenarioGroups.filter((s) => !s.selectedOptionId);
  const cycles = detectCircularDependencies(project.dependencies);
  const highRisks = project.risks.filter((r) => r.status === 'Open' && r.score >= 16);
  const incompleteApprovals = project.requirements.filter((r) => r.clientApproval !== 'Approved');

  return [
    {
      id: 'VAL-01',
      label: 'Missing Requirements Check',
      passed: missing.length === 0,
      summary: missing.length === 0 ? 'No missing decisions flagged.' : `${missing.length} missing decision(s) remain open.`,
      evidence: missing.map((r) => r.id).join(', ') || 'None',
      suggestedFix: 'Resolve missing gateway, deadline, budget, or policy items in Requirements or Scenarios.',
    },
    {
      id: 'VAL-02',
      label: 'Contradictory Requirements Check',
      passed: conflicts.length === 0,
      summary: conflicts.length === 0 ? 'No contradictions detected.' : `${conflicts.length} conflicting requirement(s) active.`,
      evidence: conflicts.map((r) => `${r.id}: ${r.title}`).join('; ') || 'None',
      suggestedFix: 'Reconcile conflicting user counts, deadlines, or budgets before freezing baseline.',
    },
    {
      id: 'VAL-03',
      label: 'Evidence Verification Check',
      passed: unverified.length === 0,
      summary: unverified.length === 0 ? 'Zero unverified quotations present.' : `${unverified.length} quotation(s) failed substring verification.`,
      evidence: unverified.map((r) => r.id).join(', ') || 'All cited quotes match verbatim or normalized source.',
      suggestedFix: 'Correct or remove unverified quotations inside the Evidence Vault.',
    },
    {
      id: 'VAL-04',
      label: 'Acceptance Criteria Testability Check',
      passed: project.acceptanceCriteria.length > 0 && untestable.length === 0,
      summary:
        project.acceptanceCriteria.length === 0
          ? 'No acceptance criteria defined yet.'
          : untestable.length === 0
          ? 'Every criterion meets partial or full testability.'
          : `${untestable.length} criterion/criteria rated Not Testable.`,
      evidence: untestable.map((c) => c.id).join(', ') || 'None',
      suggestedFix: 'Replace subjective wording with numeric thresholds, HTTP status codes, and verification methods.',
    },
    {
      id: 'VAL-05',
      label: 'Scenario Decision Check',
      passed: pendingScenarios.length === 0,
      summary: pendingScenarios.length === 0 ? 'All ambiguous scenario groups resolved.' : `${pendingScenarios.length} scenario group(s) awaiting decision.`,
      evidence: pendingScenarios.map((s) => `${s.id} (${s.domain})`).join(', ') || 'None',
      suggestedFix: 'Lock a preferred interpretation in Scenario Simulator.',
    },
    {
      id: 'VAL-06',
      label: 'Circular Dependency Check',
      passed: cycles.length === 0,
      summary: cycles.length === 0 ? 'Dependency graph is acyclic (valid DAG).' : `${cycles.length} circular dependency loop(s) detected.`,
      evidence: cycles.map((c) => c.join(' -> ')).join(' | ') || 'Zero cycles across directed edges.',
      suggestedFix: 'Break circular blocks/depends_on relationships in the Impact Graph.',
    },
    {
      id: 'VAL-07',
      label: 'Critical Risk Check',
      passed: highRisks.length === 0,
      summary: highRisks.length === 0 ? 'No open critical risks (score >= 16).' : `${highRisks.length} open critical risk(s) require mitigation.`,
      evidence: highRisks.map((r) => `${r.id} (score ${r.score})`).join(', ') || 'None',
      suggestedFix: 'Update mitigation plans or resolve underlying scope blockers in Risk Matrix.',
    },
    {
      id: 'VAL-08',
      label: 'Client Sign-Off Completeness',
      passed: project.requirements.length > 0 && incompleteApprovals.length === 0,
      summary:
        incompleteApprovals.length === 0
          ? 'All requirements approved (simulated client).'
          : `${incompleteApprovals.length}/${project.requirements.length} requirement(s) pending client approval.`,
      evidence: incompleteApprovals.map((r) => r.id).slice(0, 8).join(', ') || 'None',
      suggestedFix: 'Complete sign-off in Client Review Room.',
    },
  ];
}

export function buildDefaultDependencies(
  requirements: Requirement[],
  criteria: AcceptanceCriterion[],
  risks: RiskItem[],
  tasks: DevelopmentTask[] = [],
  evidence: ImplementationEvidence[] = []
): Dependency[] {
  const deps: Dependency[] = [];
  let idx = 1;

  for (const r of requirements) {
    deps.push({
      id: `DEP-${String(idx++).padStart(3, '0')}`,
      sourceId: 'ORIGINAL-REQUEST',
      targetId: r.id,
      relationshipType: 'derives',
      isProposed: r.origin !== 'client_text',
    });
  }

  for (const c of criteria) {
    deps.push({
      id: `DEP-${String(idx++).padStart(3, '0')}`,
      sourceId: c.requirementId,
      targetId: c.id,
      relationshipType: 'verifies',
      isProposed: false,
    });
  }

  for (const t of tasks) {
    deps.push({
      id: `DEP-${String(idx++).padStart(3, '0')}`,
      sourceId: t.requirementId,
      targetId: t.id,
      relationshipType: 'derives',
      isProposed: false,
    });
    for (const parentTaskId of t.dependsOnTaskIds) {
      deps.push({
        id: `DEP-${String(idx++).padStart(3, '0')}`,
        sourceId: parentTaskId,
        targetId: t.id,
        relationshipType: 'depends_on',
        isProposed: false,
      });
    }
  }

  for (const e of evidence) {
    deps.push({
      id: `DEP-${String(idx++).padStart(3, '0')}`,
      sourceId: e.taskId || e.requirementId,
      targetId: e.id,
      relationshipType: 'verifies',
      isProposed: false,
    });
  }

  for (const risk of risks) {
    for (const rid of risk.relatedRequirementIds) {
      deps.push({
        id: `DEP-${String(idx++).padStart(3, '0')}`,
        sourceId: rid,
        targetId: risk.id,
        relationshipType: 'impacts',
        isProposed: true,
      });
    }
  }

  return deps;
}

/* ── 7b. ProofChain Intelligence Coverage & Release Readiness ── */

export function isSafeHttpUrl(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function calculateProofChainCoverage(project: Pick<
  Project,
  'requirements' | 'acceptanceCriteria' | 'tasks' | 'implementationEvidence'
>): ProofChainCoverage {
  const activeReqs = project.requirements.filter((r) => r.category !== 'exclusion');
  const criteria = project.acceptanceCriteria;
  const tasks = project.tasks || [];
  const evidence = project.implementationEvidence || [];

  const withoutCriteria: string[] = [];
  const withoutTasks: string[] = [];
  const withoutTests: string[] = [];
  const implementedUnverified: string[] = [];
  const outdatedRequirements: string[] = [];
  let fullyVerified = 0;

  for (const req of activeReqs) {
    const reqCriteria = criteria.filter((c) => c.requirementId === req.id);
    const reqTasks = tasks.filter((t) => t.requirementId === req.id);
    const reqEvidence = evidence.filter((e) => e.requirementId === req.id);

    const hasCriteria = reqCriteria.length > 0;
    const hasTasks = reqTasks.length > 0;
    const hasPassedTest = reqCriteria.some((c) => c.executionStatus === 'Passed');
    const hasAnyOutdated =
      reqTasks.some((t) => t.status === 'Outdated') ||
      reqEvidence.some((e) => e.status === 'Outdated');
    const hasDoneTask = reqTasks.some((t) => t.status === 'Done');
    const hasVerifiedEvidence = reqEvidence.some((e) => e.status === 'Verified');

    if (!hasCriteria) withoutCriteria.push(req.id);
    if (!hasTasks) withoutTasks.push(req.id);
    if (!hasCriteria || !reqCriteria.some((c) => c.testability.status === 'Potentially Testable')) {
      withoutTests.push(req.id);
    }
    if (hasAnyOutdated) {
      outdatedRequirements.push(req.id);
    }
    if ((hasDoneTask || reqEvidence.length > 0) && (!hasVerifiedEvidence || !hasPassedTest || hasAnyOutdated)) {
      implementedUnverified.push(req.id);
    }
    if (
      req.status === 'Confirmed' &&
      hasCriteria &&
      hasPassedTest &&
      !reqCriteria.some((c) => c.executionStatus === 'Failed') &&
      hasTasks &&
      hasDoneTask &&
      hasVerifiedEvidence &&
      !hasAnyOutdated
    ) {
      fullyVerified += 1;
    }
  }

  const total = activeReqs.length;
  const pct = (n: number) => (total > 0 ? Math.round((n / total) * 100) : 0);
  const withCriteria = total - withoutCriteria.length;
  const withTasks = total - withoutTasks.length;
  const withTests = total - withoutTests.length;
  const outdatedNodes =
    tasks.filter((t) => t.status === 'Outdated').length +
    evidence.filter((e) => e.status === 'Outdated').length;

  return {
    totalRequirements: total,
    withCriteria,
    withTasks,
    withTests,
    implementedUnverified: implementedUnverified.length,
    fullyVerified,
    outdatedNodes,
    criteriaPct: pct(withCriteria),
    taskPct: pct(withTasks),
    testPct: pct(withTests),
    verifiedPct: pct(fullyVerified),
    gaps: {
      withoutCriteria,
      withoutTasks,
      withoutTests,
      implementedUnverified,
      outdatedRequirements,
    },
  };
}

export function computeReleaseReadiness(project: Pick<
  Project,
  'requirements' | 'acceptanceCriteria' | 'risks' | 'scenarioGroups' | 'changeProposals' | 'tasks' | 'implementationEvidence'
>): ReleaseReadinessReport {
  const coverage = calculateProofChainCoverage(project);
  const activeReqs = project.requirements.filter((r) => r.category !== 'exclusion');
  const criteria = project.acceptanceCriteria;
  const tasks = project.tasks || [];
  const evidence = project.implementationEvidence || [];

  const failedTestsCount = criteria.filter((c) => c.executionStatus === 'Failed').length;
  const notExecutedTestsCount = criteria.filter((c) => c.executionStatus === 'Not Executed' || c.executionStatus === 'Blocked').length;
  const outdatedItemsCount =
    tasks.filter((t) => t.status === 'Outdated').length +
    evidence.filter((e) => e.status === 'Outdated').length;
  const pendingEvidenceCount = evidence.filter((e) => e.status === 'Submitted' || e.status === 'Pending Review').length;
  const openCriticalRisks = project.risks.filter((r) => r.status === 'Open' && r.score >= 16).length;
  const conflictsCount = activeReqs.filter((r) => r.status === 'Conflicting').length;
  const missingCount = activeReqs.filter((r) => r.status === 'Missing').length;
  const pendingChanges = project.changeProposals.filter((c) => c.status === 'Pending Review').length;

  const blockers: string[] = [];
  if (activeReqs.length === 0) blockers.push('No active requirements defined.');
  if (conflictsCount > 0) blockers.push(`${conflictsCount} conflicting requirement(s) unresolved.`);
  if (missingCount > 0) blockers.push(`${missingCount} missing decision(s) unresolved.`);
  if (failedTestsCount > 0) blockers.push(`${failedTestsCount} failed test case(s) block release.`);
  if (outdatedItemsCount > 0) blockers.push(`${outdatedItemsCount} task/evidence node(s) marked Outdated after change.`);
  if (notExecutedTestsCount > 0) blockers.push(`${notExecutedTestsCount} test case(s) not executed or blocked.`);
  if (pendingEvidenceCount > 0) blockers.push(`${pendingEvidenceCount} implementation evidence item(s) awaiting verification.`);
  if (openCriticalRisks > 0) blockers.push(`${openCriticalRisks} critical risk(s) remain open.`);
  if (pendingChanges > 0) blockers.push(`${pendingChanges} change proposal(s) pending review.`);
  if (coverage.gaps.withoutCriteria.length > 0) blockers.push(`${coverage.gaps.withoutCriteria.length} requirement(s) lack acceptance criteria.`);
  if (coverage.gaps.withoutTasks.length > 0) blockers.push(`${coverage.gaps.withoutTasks.length} requirement(s) lack linked development tasks.`);

  const specScore = calculateReadiness(project).overallScore;
  const proofScore = coverage.verifiedPct;
  const outdatedPenalty = Math.min(30, outdatedItemsCount * 10);
  const failedPenalty = Math.min(40, failedTestsCount * 20);
  const score = Math.max(
    0,
    Math.min(100, Math.round(specScore * 0.4 + proofScore * 0.6) - outdatedPenalty - failedPenalty)
  );

  const isReleaseReady =
    activeReqs.length > 0 &&
    coverage.fullyVerified === activeReqs.length &&
    failedTestsCount === 0 &&
    outdatedItemsCount === 0 &&
    conflictsCount === 0 &&
    missingCount === 0 &&
    openCriticalRisks === 0 &&
    pendingChanges === 0;

  const label: ReleaseReadinessReport['label'] = isReleaseReady
    ? 'Release Ready'
    : conflictsCount > 0 || missingCount > 0 || failedTestsCount > 0 || outdatedItemsCount > 0 || openCriticalRisks > 0
    ? 'Blocked'
    : 'Needs Verification';

  return {
    isReleaseReady,
    label,
    score,
    verifiedRequirements: coverage.fullyVerified,
    totalActiveRequirements: activeReqs.length,
    failedTestsCount,
    notExecutedTestsCount,
    outdatedItemsCount,
    pendingEvidenceCount,
    blockers,
  };
}

/**
 * Marks linked tasks, evidence, and acceptance criteria as outdated / re-verification needed
 * whenever a requirement changes in scope. Returns updated collections and affected IDs.
 */
export function invalidateProofChainForRequirements(
  impactedReqIds: string[],
  criteria: AcceptanceCriterion[],
  tasks: DevelopmentTask[],
  evidence: ImplementationEvidence[]
): {
  nextCriteria: AcceptanceCriterion[];
  nextTasks: DevelopmentTask[];
  nextEvidence: ImplementationEvidence[];
  impactedTaskIds: string[];
  impactedEvidenceIds: string[];
  impactedCriterionIds: string[];
} {
  const reqSet = new Set(impactedReqIds);
  const now = new Date().toISOString();
  const impactedTaskIds: string[] = [];
  const impactedEvidenceIds: string[] = [];
  const impactedCriterionIds: string[] = [];

  const nextTasks = tasks.map((t) => {
    if (reqSet.has(t.requirementId)) {
      impactedTaskIds.push(t.id);
      return { ...t, status: 'Outdated' as const, updatedAt: now };
    }
    return t;
  });

  const taskSet = new Set(impactedTaskIds);
  const nextEvidence = evidence.map((e) => {
    if (reqSet.has(e.requirementId) || (e.taskId && taskSet.has(e.taskId))) {
      impactedEvidenceIds.push(e.id);
      return { ...e, status: 'Outdated' as const };
    }
    return e;
  });

  const nextCriteria = criteria.map((c) => {
    if (reqSet.has(c.requirementId)) {
      impactedCriterionIds.push(c.id);
      return { ...c, executionStatus: 'Not Executed' as const, approvalStatus: 'Pending' as const };
    }
    return c;
  });

  return {
    nextCriteria,
    nextTasks,
    nextEvidence,
    impactedTaskIds,
    impactedEvidenceIds,
    impactedCriterionIds,
  };
}

function explainUnverifiedEvidence(ev: ImplementationEvidence, reqStatus: Requirement['status']): string {
  switch (ev.status) {
    case 'Outdated':
      return 'Invalidated after requirement scope changed; re-implementation & re-verification required.';
    case 'Rejected':
      return 'Marked Rejected during review — proof does not satisfy requirement acceptance criteria.';
    case 'Pending Review':
      return reqStatus === 'Confirmed'
        ? 'Submitted for review but awaiting reviewer or automated confirmation.'
        : `Awaiting confirmation because linked requirement is ${reqStatus}.`;
    case 'Submitted':
      return 'Submitted raw artifact; not yet checked against acceptance criteria.';
    case 'Verified':
      return 'Verified against requirement and acceptance criteria.';
  }
}

export function auditProofChainIntegrity(
  project: Pick<
    Project,
    'requirements' | 'acceptanceCriteria' | 'risks' | 'scenarioGroups' | 'changeProposals' | 'tasks' | 'implementationEvidence'
  >
): ProofChainIntegrityReport {
  const readiness = computeReleaseReadiness(project);
  const activeReqs = project.requirements.filter((r) => r.category !== 'exclusion');
  const criteria = project.acceptanceCriteria;
  const tasks = project.tasks || [];
  const evidence = project.implementationEvidence || [];
  const changes = project.changeProposals || [];

  const approvedRequirementIds: string[] = [];
  const evidenceLinkedRequirementIds: string[] = [];
  const verifiedEvidenceIds: string[] = [];
  const unverifiedEvidenceReasons: ProofChainIntegrityReport['unverifiedEvidenceReasons'] = [];
  const passingTestIds: string[] = [];
  const incompleteRequirementReasons: ProofChainIntegrityReport['incompleteRequirementReasons'] = [];
  const invalidatedItems: ProofChainIntegrityReport['invalidatedItems'] = [];
  const rows: RequirementIntegrityRow[] = [];

  for (const c of criteria) {
    if (c.executionStatus === 'Passed') {
      passingTestIds.push(c.id);
    }
  }

  for (const req of activeReqs) {
    const reqCriteria = criteria.filter((c) => c.requirementId === req.id);
    const reqTasks = tasks.filter((t) => t.requirementId === req.id);
    const reqTaskIds = new Set(reqTasks.map((t) => t.id));
    const reqEvidence = evidence.filter((e) => e.requirementId === req.id || (e.taskId && reqTaskIds.has(e.taskId)));
    const clientApproval = req.clientApproval ?? 'Pending';
    const quoteVerified =
      req.verificationState === 'verified_exact' || req.verificationState === 'verified_normalized';

    if (clientApproval === 'Approved') {
      approvedRequirementIds.push(req.id);
    }
    if (reqEvidence.length > 0) {
      evidenceLinkedRequirementIds.push(req.id);
    }

    const reqVerifiedEvidence = reqEvidence.filter((e) => e.status === 'Verified');
    const reqUnverifiedEvidence = reqEvidence.filter((e) => e.status !== 'Verified');
    for (const ev of reqVerifiedEvidence) {
      verifiedEvidenceIds.push(ev.id);
    }
    for (const ev of reqUnverifiedEvidence) {
      unverifiedEvidenceReasons.push({
        evidenceId: ev.id,
        requirementId: req.id,
        status: ev.status,
        reason: explainUnverifiedEvidence(ev, req.status),
      });
    }

    const appliedChangesForReq = changes.filter(
      (ch) =>
        (ch.status === 'Applied' || ch.status === 'Approved') &&
        (ch.targetRequirementId === req.id || ch.impactedRequirementIds.includes(req.id))
    );
    const changeTags = appliedChangesForReq.map((ch) => `${ch.id}: ${ch.title}`);

    const outdatedTasks = reqTasks.filter((t) => t.status === 'Outdated');
    const outdatedEv = reqEvidence.filter((e) => e.status === 'Outdated');
    for (const t of outdatedTasks) {
      invalidatedItems.push({
        itemType: 'Task',
        itemId: t.id,
        requirementId: req.id,
        reason: changeTags.length > 0 ? `Invalidated by ${changeTags[0]}` : 'Task marked Outdated after requirement change.',
      });
    }
    for (const e of outdatedEv) {
      invalidatedItems.push({
        itemType: 'Evidence',
        itemId: e.id,
        requirementId: req.id,
        reason: changeTags.length > 0 ? `Invalidated by ${changeTags[0]}` : 'Evidence marked Outdated after requirement change.',
      });
    }

    const passedTestsCount = reqCriteria.filter((c) => c.executionStatus === 'Passed').length;
    const failedTestsCount = reqCriteria.filter((c) => c.executionStatus === 'Failed').length;

    const incompleteReasons: string[] = [];
    if (req.status !== 'Confirmed') {
      incompleteReasons.push(`Requirement status is ${req.status}`);
    }
    if (clientApproval !== 'Approved') {
      incompleteReasons.push(`Client approval is ${clientApproval}`);
    }
    if (req.origin === 'client_text' && !quoteVerified) {
      incompleteReasons.push('Source quote is unverified or missing');
    }
    if (reqCriteria.length === 0) {
      incompleteReasons.push('No acceptance criteria defined');
    } else if (passedTestsCount === 0) {
      incompleteReasons.push('No passing acceptance test recorded');
    }
    if (failedTestsCount > 0) {
      incompleteReasons.push(`${failedTestsCount} acceptance test(s) failed`);
    }
    if (reqTasks.length === 0) {
      incompleteReasons.push('No development task linked');
    } else if (!reqTasks.some((t) => t.status === 'Done')) {
      incompleteReasons.push('Linked development tasks not marked Done');
    }
    if (reqEvidence.length === 0) {
      incompleteReasons.push('No implementation evidence attached');
    } else if (reqVerifiedEvidence.length === 0) {
      incompleteReasons.push('Attached evidence is not yet Verified');
    }
    if (outdatedTasks.length > 0 || outdatedEv.length > 0) {
      incompleteReasons.push('Contains change-invalidated (Outdated) tasks or evidence');
    }

    if (incompleteReasons.length > 0) {
      incompleteRequirementReasons.push({
        requirementId: req.id,
        reasons: incompleteReasons,
      });
    }

    const evidenceReason =
      reqEvidence.length === 0
        ? 'No implementation evidence attached yet.'
        : reqUnverifiedEvidence.length === 0
        ? `${reqVerifiedEvidence.length} verified evidence item(s).`
        : reqUnverifiedEvidence.map((e) => `${e.id} (${e.status}): ${explainUnverifiedEvidence(e, req.status)}`).join(' ');

    const rowStatus: RequirementIntegrityRow['rowStatus'] =
      outdatedTasks.length > 0 || outdatedEv.length > 0
        ? 'Invalidated'
        : req.status === 'Conflicting' || req.status === 'Missing' || failedTestsCount > 0
        ? 'Blocked'
        : incompleteReasons.length === 0
        ? 'Verified'
        : 'Incomplete';

    rows.push({
      requirementId: req.id,
      title: req.title,
      reqStatus: req.status,
      clientApproval,
      quoteVerified,
      hasEvidence: reqEvidence.length > 0,
      verifiedEvidenceCount: reqVerifiedEvidence.length,
      unverifiedEvidenceCount: reqUnverifiedEvidence.length,
      evidenceReason,
      passedTestsCount,
      totalTestsCount: reqCriteria.length,
      invalidatedByChanges: changeTags,
      incompleteReasons,
      rowStatus,
    });
  }

  const unapprovedActiveIds = activeReqs
    .filter((r) => (r.clientApproval ?? 'Pending') !== 'Approved')
    .map((r) => r.id);
  const allBlockers = [
    ...readiness.blockers,
    ...(unapprovedActiveIds.length > 0
      ? [`${unapprovedActiveIds.length} active requirement(s) missing explicit Client Approval (${unapprovedActiveIds.slice(0, 4).join(', ')}).`]
      : []),
  ];
  const isReleaseReady = readiness.isReleaseReady && unapprovedActiveIds.length === 0;
  const releaseVerdictLabel: ReleaseReadinessReport['label'] = isReleaseReady
    ? 'Release Ready'
    : readiness.label;
  const releaseVerdictReason = isReleaseReady
    ? `Release Ready: all ${activeReqs.length} active requirements are client-approved, backed by verified implementation evidence, passing tests, and zero change-invalidated items.`
    : `${releaseVerdictLabel}: ${allBlockers[0] || 'Verification gaps remain before sign-off.'}`;

  const questions: ProofChainQuestionAnswer[] = [
    {
      id: 'approved',
      question: '1. Which requirements are approved?',
      headline: `${approvedRequirementIds.length} of ${activeReqs.length} active approved`,
      detail:
        approvedRequirementIds.length > 0
          ? `Approved: ${approvedRequirementIds.join(', ')}.${unapprovedActiveIds.length > 0 ? ` Pending/other: ${unapprovedActiveIds.join(', ')}.` : ''}`
          : 'No active requirements have explicit Client Approval yet.',
      status: activeReqs.length > 0 && unapprovedActiveIds.length === 0 ? 'pass' : approvedRequirementIds.length > 0 ? 'warn' : 'fail',
      requirementIds: approvedRequirementIds,
    },
    {
      id: 'evidence_linked',
      question: '2. Which requirements have linked evidence?',
      headline: `${evidenceLinkedRequirementIds.length} of ${activeReqs.length} have evidence`,
      detail:
        evidenceLinkedRequirementIds.length > 0
          ? `Linked: ${evidenceLinkedRequirementIds.join(', ')}.`
          : 'No implementation evidence has been linked to any requirement yet.',
      status:
        activeReqs.length > 0 && evidenceLinkedRequirementIds.length === activeReqs.length
          ? 'pass'
          : evidenceLinkedRequirementIds.length > 0
          ? 'warn'
          : 'fail',
      requirementIds: evidenceLinkedRequirementIds,
    },
    {
      id: 'evidence_verified',
      question: '3. Which evidence items are verified vs. unverified — and why?',
      headline: `${verifiedEvidenceIds.length} verified · ${unverifiedEvidenceReasons.length} unverified`,
      detail:
        unverifiedEvidenceReasons.length > 0
          ? unverifiedEvidenceReasons.map((u) => `${u.evidenceId} (${u.requirementId}, ${u.status}): ${u.reason}`).join(' | ')
          : verifiedEvidenceIds.length > 0
          ? `All ${verifiedEvidenceIds.length} linked evidence item(s) are Verified (${verifiedEvidenceIds.join(', ')}).`
          : 'No evidence attached yet to verify.',
      status:
        evidence.length > 0 && unverifiedEvidenceReasons.length === 0
          ? 'pass'
          : verifiedEvidenceIds.length > 0
          ? 'warn'
          : 'fail',
      requirementIds: [...new Set(unverifiedEvidenceReasons.map((u) => u.requirementId))],
    },
    {
      id: 'tests_passing',
      question: '4. Which acceptance tests are passing?',
      headline: `${passingTestIds.length} of ${criteria.length} criteria passing`,
      detail:
        passingTestIds.length > 0
          ? `Passing: ${passingTestIds.join(', ')}. (${readiness.failedTestsCount} failed, ${readiness.notExecutedTestsCount} not executed/blocked).`
          : `0 passing out of ${criteria.length} acceptance criteria (${readiness.failedTestsCount} failed, ${readiness.notExecutedTestsCount} not executed/blocked).`,
      status:
        criteria.length > 0 && passingTestIds.length === criteria.length && readiness.failedTestsCount === 0
          ? 'pass'
          : passingTestIds.length > 0 && readiness.failedTestsCount === 0
          ? 'warn'
          : 'fail',
      requirementIds: [...new Set(criteria.filter((c) => c.executionStatus === 'Passed').map((c) => c.requirementId))],
    },
    {
      id: 'incomplete',
      question: '5. Which requirements are incomplete?',
      headline: `${incompleteRequirementReasons.length} of ${activeReqs.length} incomplete`,
      detail:
        incompleteRequirementReasons.length > 0
          ? incompleteRequirementReasons.map((r) => `${r.requirementId}: ${r.reasons.join('; ')}`).join(' | ')
          : activeReqs.length > 0
          ? 'Zero incomplete requirements — full source-to-test chain closed.'
          : 'No active requirements defined yet.',
      status: activeReqs.length > 0 && incompleteRequirementReasons.length === 0 ? 'pass' : 'warn',
      requirementIds: incompleteRequirementReasons.map((r) => r.requirementId),
    },
    {
      id: 'invalidated',
      question: '6. Which evidence or tests were invalidated by changes?',
      headline: `${invalidatedItems.length} invalidated node(s)`,
      detail:
        invalidatedItems.length > 0
          ? invalidatedItems.map((i) => `${i.itemType} ${i.itemId} (${i.requirementId}): ${i.reason}`).join(' | ')
          : 'No evidence, tasks, or test runs have been invalidated by scope changes.',
      status: invalidatedItems.length === 0 ? 'pass' : 'fail',
      requirementIds: [...new Set(invalidatedItems.map((i) => i.requirementId))],
    },
    {
      id: 'release_ready',
      question: '7. Is the product release-ready — and why or why not?',
      headline: releaseVerdictLabel,
      detail: releaseVerdictReason,
      status: isReleaseReady ? 'pass' : releaseVerdictLabel === 'Blocked' ? 'fail' : 'warn',
      requirementIds: rows.filter((r) => r.rowStatus !== 'Verified').map((r) => r.requirementId),
    },
  ];

  return {
    generatedAt: new Date().toISOString(),
    isReleaseReady,
    releaseVerdictLabel,
    releaseVerdictReason,
    approvedRequirementIds,
    evidenceLinkedRequirementIds,
    verifiedEvidenceIds,
    unverifiedEvidenceReasons,
    passingTestIds,
    incompleteRequirementReasons,
    invalidatedItems,
    questions,
    rows,
  };
}

/* ── 8. Honest Deterministic Demo Analyzer (when offline / Demo Mode) ── */

function splitSentences(text: string): string[] {
  return text
    .split(/(?<=[.!?;\n])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 5);
}

export function analyzeRequestDeterministic(sourceText: string): {
  requirements: Requirement[];
  scenarioGroups: ScenarioGroup[];
  acceptanceCriteria: AcceptanceCriterion[];
  risks: RiskItem[];
  dependencies: Dependency[];
  blueprint: ProjectBlueprint;
} {
  const sentences = splitSentences(sourceText);
  const requirements: Requirement[] = [];
  const lowerAll = sourceText.toLowerCase();
  let reqCounter = 1;
  const nextReqId = () => `REQ-${String(reqCounter++).padStart(3, '0')}`;

  // Detect exclusions explicitly stated (English + Hinglish)
  const exclusionRegex = /\b(do not|don't|exclude|excluding|without|no need for|not include|out of scope|mat rakhna|nahi chahiye|abhi nahi|chhod do)\b/i;

  for (const sentence of sentences) {
    const verification = verifyQuoteInSource(sourceText, sentence);
    const vague = findVagueTerms(sentence);
    const sLower = sentence.toLowerCase();

    if (exclusionRegex.test(sentence)) {
      requirements.push({
        id: nextReqId(),
        title: `Exclusion: ${sentence.slice(0, 48).replace(/[.]+$/, '')}`,
        description: sentence,
        category: 'exclusion',
        status: 'Confirmed',
        evidenceQuote: sentence,
        sourceStart: verification.start,
        sourceEnd: verification.end,
        verificationState: verification.state,
        confidence: 'High',
        ambiguityLevel: 'Low',
        statusReason: 'Explicitly excluded by client wording in the original request.',
        vagueTerms: vague,
        origin: 'client_text',
        clientApproval: 'Pending',
      });
      continue;
    }

    let category: Requirement['category'] = 'functional';
    if (/fast|performance|speed|users|scalable|uptime|latency|load|concurrent/i.test(sLower)) {
      category = 'non-functional';
    } else if (/budget|₹|\$|€|cost|price/i.test(sLower)) {
      category = 'constraint';
    } else if (/april|may|march|june|july|august|september|october|november|december|week|month|deadline|launch|quickly|asap|soon/i.test(sLower)) {
      category = 'deadline';
    } else if (/doctor|patient|student|teacher|instructor|admin|role|permission/i.test(sLower)) {
      category = 'role';
    } else if (/not decided|tbd|later|unclear|undefined/i.test(sLower)) {
      category = 'missing';
    }

    const isMissingPhrase = /not decided|tbd|undefined|unclear|unknown/i.test(sLower);
    const status: Requirement['status'] = isMissingPhrase
      ? 'Missing'
      : vague.length > 0
      ? 'Needs Clarification'
      : 'Confirmed';

    requirements.push({
      id: nextReqId(),
      title: deriveConciseTitle(sentence, category),
      description: sentence,
      category,
      status,
      evidenceQuote: sentence,
      sourceStart: verification.start,
      sourceEnd: verification.end,
      verificationState: verification.state,
      confidence: status === 'Confirmed' ? 'High' : 'Medium',
      ambiguityLevel: isMissingPhrase ? 'High' : vague.length > 1 ? 'High' : vague.length === 1 ? 'Medium' : 'None',
      statusReason: isMissingPhrase
        ? 'Client explicitly flagged this item as undecided.'
        : vague.length > 0
        ? `Contains vague term(s): ${vague.join(', ')}. Clarify measurable criteria before implementation.`
        : 'Clearly stated in the original client request with exact quotation.',
      vagueTerms: vague,
      origin: 'client_text',
      clientApproval: 'Pending',
    });
  }

  // Flag numeric / timeline conflicts
  const conflicts = detectNumericConflicts(sourceText);
  for (const conflict of conflicts) {
    requirements.push({
      id: nextReqId(),
      title: conflict.topic,
      description: conflict.explanation,
      category: 'constraint',
      status: 'Conflicting',
      evidenceQuote: conflict.snippets[0] || '',
      sourceStart: conflict.snippets[0] ? sourceText.toLowerCase().indexOf(conflict.snippets[0].toLowerCase()) : null,
      sourceEnd:
        conflict.snippets[0] && sourceText.toLowerCase().indexOf(conflict.snippets[0].toLowerCase()) !== -1
          ? sourceText.toLowerCase().indexOf(conflict.snippets[0].toLowerCase()) + conflict.snippets[0].length
          : null,
      verificationState: conflict.snippets[0]
        ? verifyQuoteInSource(sourceText, conflict.snippets[0]).state
        : 'none_provided',
      confidence: 'High',
      ambiguityLevel: 'High',
      statusReason: conflict.explanation,
      vagueTerms: [],
      origin: 'client_text',
      clientApproval: 'Pending',
    });
  }

  // Add deterministic missing decision prompts if core project dimensions are absent
  if (!/₹|\$|€|£|budget|cost/i.test(lowerAll)) {
    requirements.push({
      id: nextReqId(),
      title: 'Missing Budget Constraint',
      description: 'No budget range or cost ceiling is stated in the request.',
      category: 'missing',
      status: 'Missing',
      evidenceQuote: '',
      sourceStart: null,
      sourceEnd: null,
      verificationState: 'none_provided',
      confidence: 'High',
      ambiguityLevel: 'High',
      statusReason: 'To be confirmed: budget determines scope phasing and infrastructure choices.',
      vagueTerms: [],
      origin: 'ai_suggestion',
      clientApproval: 'Pending',
    });
  }

  if (!/january|february|march|april|may|june|july|august|september|october|november|december|\d+\s*(?:day|week|month)|deadline|launch/i.test(lowerAll)) {
    requirements.push({
      id: nextReqId(),
      title: 'Missing Target Deadline',
      description: 'No calendar delivery deadline or milestone schedule is defined.',
      category: 'missing',
      status: 'Missing',
      evidenceQuote: '',
      sourceStart: null,
      sourceEnd: null,
      verificationState: 'none_provided',
      confidence: 'High',
      ambiguityLevel: 'High',
      statusReason: 'To be confirmed: establish a firm target date and acceptance review window.',
      vagueTerms: [],
      origin: 'ai_suggestion',
      clientApproval: 'Pending',
    });
  }

  if (/pay|checkout|stripe|razorpay|billing/i.test(lowerAll) && !/stripe|razorpay|paypal|square|adyen|upi/i.test(lowerAll)) {
    requirements.push({
      id: nextReqId(),
      title: 'Undefined Payment Provider & Refund Rules',
      description: 'Online payments are requested without choosing a gateway, supported currencies, or refund/cancellation policy.',
      category: 'missing',
      status: 'Missing',
      evidenceQuote: '',
      sourceStart: null,
      sourceEnd: null,
      verificationState: 'none_provided',
      confidence: 'High',
      ambiguityLevel: 'High',
      statusReason: 'Gateway selection drives SDK integration, webhook verification, and compliance scope.',
      vagueTerms: [],
      origin: 'ai_suggestion',
      clientApproval: 'Pending',
    });
  }

  if (/auth|login|account|register|medical|student|doctor|patient/i.test(lowerAll) && !/oauth|google|apple|sso|mfa|2fa|email\/password|password/i.test(lowerAll)) {
    requirements.push({
      id: nextReqId(),
      title: 'Undefined Authentication & Role Permissions',
      description: 'User accounts are implied without specifying sign-in method, password recovery, session timeout, or role permissions.',
      category: 'role',
      status: 'Needs Clarification',
      evidenceQuote: '',
      sourceStart: null,
      sourceEnd: null,
      verificationState: 'none_provided',
      confidence: 'Medium',
      ambiguityLevel: 'High',
      statusReason: 'Authorization architecture and data access boundaries require explicit client confirmation.',
      vagueTerms: [],
      origin: 'ai_suggestion',
      clientApproval: 'Pending',
    });
  }

  // Generate scenario simulation groups for ambiguous requirements
  const scenarioGroups = generateScenariosDeterministic(requirements);

  // Generate acceptance criteria linked to requirements
  const acceptanceCriteria = generateCriteriaDeterministic(requirements);

  // Generate transparent risk items
  const risks = generateRisksDeterministic(requirements);

  // Build dependency edges
  const dependencies = buildDefaultDependencies(requirements, acceptanceCriteria, risks);

  // Build initial blueprint
  const blueprint = generateBlueprintFromState({
    name: 'Analyzed Project',
    description: sourceText.slice(0, 220),
    requirements,
    risks,
    source: 'deterministic-demo',
  });

  return { requirements, scenarioGroups, acceptanceCriteria, risks, dependencies, blueprint };
}

function deriveConciseTitle(sentence: string, category: Requirement['category']): string {
  const clean = sentence.replace(/[.!?]+$/, '').trim();
  if (clean.length <= 52) return clean;
  const words = clean.split(/\s+/).slice(0, 7).join(' ');
  const prefix = category === 'deadline' ? 'Timeline: ' : category === 'constraint' ? 'Constraint: ' : '';
  return `${prefix}${words}...`;
}

export function generateScenariosDeterministic(requirements: Requirement[]): ScenarioGroup[] {
  const groups: ScenarioGroup[] = [];
  let sIdx = 1;

  for (const r of requirements) {
    const text = `${r.title} ${r.description}`.toLowerCase();
    let domain: ScenarioDomain | null = null;
    if (/fast|performance|many users|large number|concurrent|scalable|thousands/i.test(text)) domain = 'Performance';
    else if (/pay|gateway|checkout|refund/i.test(text)) domain = 'Payments';
    else if (/login|auth|account|password|sso|oauth/i.test(text)) domain = 'Authentication';
    else if (/role|permission|doctor|patient|student|teacher|admin/i.test(text)) domain = 'User Roles';
    else if (/remind|notif|email|sms|push/i.test(text)) domain = 'Notifications';
    else if (/upload|assignment|file|pdf|attachment/i.test(text)) domain = 'File Uploads';

    if (!domain || (r.status === 'Confirmed' && r.vagueTerms.length === 0)) continue;

    if (domain === 'Performance') {
      groups.push({
        id: `SCN-${String(sIdx++).padStart(3, '0')}`,
        requirementId: r.id,
        domain: 'Performance',
        ambiguousPhrase: r.vagueTerms[0] || r.title,
        whyAmbiguous: 'No numeric concurrent-user ceiling or response-time SLA is provided; architecture differs sharply by scale.',
        selectedOptionId: null,
        requiresClientClarification: false,
        decisionNote: '',
        decidedAt: null,
        options: [
          {
            id: `OPT-${sIdx}-A`,
            label: 'Tier A · Up to 500 concurrent users',
            summary: 'Suitable for MVP launch, regional storefront, or small cohort.',
            technicalChanges: ['Single stateless Node/Express API instance', 'Indexed relational database with connection pooling', 'CDN caching for static assets'],
            infrastructure: 'Single container + managed DB (illustrative estimate)',
            performanceTarget: 'p95 homepage & API response <= 2,000 ms under 500 concurrent users',
            testingRequired: 'k6/Artillery smoke load test simulating 500 VUs for 10 min',
            complexityImpact: 'Low',
            unverifiedAssumptions: ['Traffic spikes stay below 2× baseline', 'Media assets compressed before upload'],
            isEstimate: true,
            rewrittenRequirement: '95% of homepage and core API requests must complete within 2,000 ms under 500 concurrent users.',
          },
          {
            id: `OPT-${sIdx}-B`,
            label: 'Tier B · Up to 5,000 concurrent users',
            summary: 'Growth-stage product with promotional campaigns or scheduled bursts.',
            technicalChanges: ['Horizontal autoscaling API cluster', 'Redis read-through caching layer', 'Async job queue for emails and order processing'],
            infrastructure: 'Load-balanced multi-instance cluster + Redis + read replica (illustrative estimate)',
            performanceTarget: 'p95 response <= 1,200 ms under 5,000 concurrent users',
            testingRequired: 'Ramp-up stress test to 5,000 VUs with DB failover drill',
            complexityImpact: 'Medium',
            unverifiedAssumptions: ['Budget supports managed cache & replicas', 'Webhook retries handle burst checkout'],
            isEstimate: true,
            rewrittenRequirement: '95% of core read requests must complete within 1,200 ms under 5,000 concurrent users with zero dropped writes.',
          },
          {
            id: `OPT-${sIdx}-C`,
            label: 'Tier C · Up to 50,000 concurrent users',
            summary: 'High-volume national launch or viral peak traffic.',
            technicalChanges: ['Multi-region edge caching and rate limiting', 'Sharded/partitioned database strategy', 'Event-driven queue isolation for checkout/writes'],
            infrastructure: 'Multi-zone autoscaling fleet + distributed cache + observability (illustrative estimate)',
            performanceTarget: 'p95 response <= 800 ms under 50,000 concurrent users at 99.9% availability',
            testingRequired: 'Distributed chaos + soak testing across multiple load generators',
            complexityImpact: 'Very High',
            unverifiedAssumptions: ['Substantially larger cloud & engineering budget than MVP', 'Dedicated SRE monitoring'],
            isEstimate: true,
            rewrittenRequirement: '95% of read requests must complete within 800 ms under 50,000 concurrent users with 99.9% monthly uptime.',
          },
        ],
      });
    } else if (domain === 'Payments') {
      groups.push({
        id: `SCN-${String(sIdx++).padStart(3, '0')}`,
        requirementId: r.id,
        domain: 'Payments',
        ambiguousPhrase: 'Payment gateway undecided',
        whyAmbiguous: 'Provider choice determines supported local methods (UPI/cards), webhook verification, and refund flows.',
        selectedOptionId: null,
        requiresClientClarification: false,
        decisionNote: '',
        decidedAt: null,
        options: [
          {
            id: `OPT-${sIdx}-A`,
            label: 'Razorpay (India-first UPI & Cards)',
            summary: 'Best fit for INR budgets with UPI, netbanking, and local card settlement.',
            technicalChanges: ['Hosted Checkout integration', 'HMAC-SHA256 webhook signature verification', 'Idempotent order reconciliation table'],
            infrastructure: 'Razorpay server SDK + webhook endpoint',
            performanceTarget: 'Webhook processed and order state updated within 5 seconds',
            testingRequired: 'Sandbox payment success, failed card, duplicate webhook, and refund tests',
            complexityImpact: 'Medium',
            unverifiedAssumptions: ['Merchant KYC approved before launch deadline'],
            isEstimate: true,
            rewrittenRequirement: 'Integrate Razorpay Checkout supporting UPI/cards; update order status via verified webhook within 5 seconds and return HTTP 400 on invalid signatures.',
          },
          {
            id: `OPT-${sIdx}-B`,
            label: 'Stripe (Global Cards & Subscriptions)',
            summary: 'Multi-currency international payments with robust dispute & refund tooling.',
            technicalChanges: ['Stripe Checkout Session API', 'Verified webhook signature handling', 'Automatic invoice/receipt triggers'],
            infrastructure: 'Stripe server SDK + webhook route',
            performanceTarget: 'Checkout session creation <= 1,500 ms; webhook sync <= 5 seconds',
            testingRequired: 'Test-mode card decline, 3DS authentication, partial refund, and replay tests',
            complexityImpact: 'Medium',
            unverifiedAssumptions: ['Client country/entity supports Stripe onboarding'],
            isEstimate: true,
            rewrittenRequirement: 'Integrate Stripe Checkout with verified webhooks; create checkout sessions within 1,500 ms and handle failed/refunded events idempotently.',
          },
        ],
      });
    } else if (domain === 'Authentication') {
      groups.push({
        id: `SCN-${String(sIdx++).padStart(3, '0')}`,
        requirementId: r.id,
        domain: 'Authentication',
        ambiguousPhrase: 'Authentication flow undefined',
        whyAmbiguous: 'Email/password vs. OAuth SSO materially changes account recovery, UI screens, and security testing.',
        selectedOptionId: null,
        requiresClientClarification: false,
        decisionNote: '',
        decidedAt: null,
        options: [
          {
            id: `OPT-${sIdx}-A`,
            label: 'Email & Password + Verification',
            summary: 'Full credential ownership with password reset and hashing.',
            technicalChanges: ['Argon2/bcrypt password hashing', 'Email verification + reset token expiry', 'Rate limiting on login attempts'],
            infrastructure: 'Transactional email provider + secure HTTP-only sessions',
            performanceTarget: 'Lock or throttle after 5 failed attempts in 15 minutes',
            testingRequired: 'Auth negative tests: wrong password, duplicate email, expired reset token',
            complexityImpact: 'Medium',
            unverifiedAssumptions: ['Transactional email sender domain verified'],
            isEstimate: true,
            rewrittenRequirement: 'Users register via email/password hashed with bcrypt/Argon2; invalid credentials return HTTP 401 and 5 failed attempts trigger a 15-minute throttle.',
          },
          {
            id: `OPT-${sIdx}-B`,
            label: 'OAuth SSO (Google & Apple Sign-In)',
            summary: 'Faster onboarding with zero local password storage.',
            technicalChanges: ['OAuth 2.0 callback & CSRF state validation', 'Provider identity linking in DB', 'No password-reset screen required'],
            infrastructure: 'OAuth client apps + provider consent verification',
            performanceTarget: 'Callback exchanges token and establishes session <= 2,000 ms',
            testingRequired: 'Cancelled OAuth, invalid CSRF state, and revoked token tests',
            complexityImpact: 'Medium',
            unverifiedAssumptions: ['Apple Developer account available if iOS sign-in required'],
            isEstimate: true,
            rewrittenRequirement: 'Users sign in via Google/Apple OAuth 2.0 with validated CSRF state; unverified callbacks must return HTTP 403 and establish no session.',
          },
        ],
      });
    } else if (domain === 'User Roles' || domain === 'Notifications' || domain === 'File Uploads') {
      groups.push({
        id: `SCN-${String(sIdx++).padStart(3, '0')}`,
        requirementId: r.id,
        domain,
        ambiguousPhrase: r.title,
        whyAmbiguous: `${domain} rules affect authorization, storage limits, or channel pricing and cannot be guessed safely.`,
        selectedOptionId: null,
        requiresClientClarification: false,
        decisionNote: '',
        decidedAt: null,
        options: [
          {
            id: `OPT-${sIdx}-A`,
            label: 'Strict Minimal MVP Policy',
            summary: `Single default channel / tight explicit permissions for ${domain.toLowerCase()}.`,
            technicalChanges: ['Explicit allow-list rules enforced server-side', 'Conservative size/rate quotas', 'Audit log for denied actions'],
            infrastructure: 'Standard server-side validation + single provider',
            performanceTarget: domain === 'File Uploads' ? 'Max 10 MB per upload (PDF/DOCX/PNG only)' : '100% unauthorized requests rejected with HTTP 403',
            testingRequired: 'Boundary and negative role-access verification suite',
            complexityImpact: 'Low',
            unverifiedAssumptions: ['Client approves conservative MVP defaults'],
            isEstimate: true,
            rewrittenRequirement: domain === 'File Uploads'
              ? 'Restrict assignment uploads to PDF/DOCX/PNG files up to 10 MB; reject oversized or disallowed MIME types with HTTP 400.'
              : `Enforce server-side allow-list rules for ${domain.toLowerCase()}; return HTTP 403 for any unauthorized access attempt.`,
          },
          {
            id: `OPT-${sIdx}-B`,
            label: 'Multi-Tier / Multi-Channel Policy',
            summary: `Configurable matrix supporting multiple channels or delegated permissions.`,
            technicalChanges: ['Role/permission configuration table', 'Channel preference management', 'Retry and delivery status tracking'],
            infrastructure: 'Object storage / multi-channel queue (illustrative estimate)',
            performanceTarget: domain === 'File Uploads' ? 'Max 100 MB with resumable upload & virus scan' : '99% queued notifications dispatched within 60 seconds',
            testingRequired: 'Cross-role privilege escalation and channel failure fallback tests',
            complexityImpact: 'High',
            unverifiedAssumptions: ['Higher ongoing SMS/storage costs approved'],
            isEstimate: true,
            rewrittenRequirement: domain === 'File Uploads'
              ? 'Support resumable uploads up to 100 MB with server-side MIME checks and asynchronous malware scanning before marking submitted.'
              : `Dispatch configured ${domain.toLowerCase()} within 60 seconds with retry tracking and role-scoped server authorization returning HTTP 403 on mismatch.`,
          },
        ],
      });
    }

    if (groups.length >= 6) break;
  }

  return groups;
}

export function generateCriteriaDeterministic(requirements: Requirement[]): AcceptanceCriterion[] {
  const criteria: AcceptanceCriterion[] = [];
  let cIdx = 1;

  for (const r of requirements) {
    if (r.category === 'missing') continue;
    const isConfirmed = r.status === 'Confirmed';
    const baseGiven = isConfirmed
      ? 'An active staging environment with required test data exists'
      : `Requirement ${r.id} has its open clarification resolved`;
    const isPerf = r.category === 'non-functional' || /fast|users|load|performance/i.test(r.description);

    const happyThen = isPerf
      ? r.vagueTerms.length > 0
        ? `The system responds quickly for users (${r.description.slice(0, 80)})`
        : '95% of requests complete within 2,000 ms under specified concurrent load with HTTP 200'
      : r.status === 'Confirmed'
      ? `The system must persist and display the expected result with HTTP 200 for "${r.title}"`
      : `Behavior matches "${r.description.slice(0, 90)}" once client confirms exact threshold`;

    const method = isPerf
      ? 'Automated load test (k6/Artillery) against staging build'
      : r.status === 'Confirmed'
      ? 'Automated integration test + manual QA walkthrough'
      : 'To be confirmed';

    criteria.push({
      id: `AC-${String(cIdx++).padStart(3, '0')}`,
      requirementId: r.id,
      given: baseGiven,
      when: `A user executes the workflow for "${r.title}"`,
      then: happyThen,
      expectedOutcome: happyThen,
      verificationMethod: method,
      priority: r.status === 'Conflicting' ? 'Critical' : isConfirmed ? 'High' : 'Medium',
      caseType: 'Happy Path',
      approvalStatus: 'Pending',
      executionStatus: 'Not Executed',
      testability: evaluateTestability({
        given: baseGiven,
        when: `A user executes the workflow for "${r.title}"`,
        then: happyThen,
        expectedOutcome: happyThen,
        verificationMethod: method,
      }),
    });

    // Add a negative test case for critical functional requirements
    if (r.category === 'functional' || r.category === 'role') {
      const negThen = 'The system must reject invalid or unauthorized input with HTTP 400 or 403 and display a clear error without saving corrupt state';
      criteria.push({
        id: `AC-${String(cIdx++).padStart(3, '0')}`,
        requirementId: r.id,
        given: 'An unauthenticated user or malformed payload is prepared',
        when: `A request is submitted to "${r.title}"`,
        then: negThen,
        expectedOutcome: negThen,
        verificationMethod: 'Automated API negative test suite',
        priority: 'High',
        caseType: 'Negative',
        approvalStatus: 'Pending',
        executionStatus: 'Not Executed',
        testability: evaluateTestability({
          given: 'An unauthenticated user or malformed payload is prepared',
          when: `A request is submitted to "${r.title}"`,
          then: negThen,
          expectedOutcome: negThen,
          verificationMethod: 'Automated API negative test suite',
        }),
      });
    }
  }

  return criteria;
}

export function generateRisksDeterministic(requirements: Requirement[]): RiskItem[] {
  const risks: RiskItem[] = [];
  let rIdx = 1;

  const missingReqs = requirements.filter((r) => r.status === 'Missing');
  for (const m of missingReqs) {
    const severity: RiskSeverity = /payment|auth|deadline|budget/i.test(m.title) ? 4 : 3;
    const likelihood: RiskLikelihood = 4;
    const { score, band } = calculateRiskScore(severity, likelihood);
    risks.push({
      id: `RSK-${String(rIdx++).padStart(3, '0')}`,
      title: `Unresolved: ${m.title}`,
      description: m.description || `Missing decision blocks implementation confidence for ${m.title}.`,
      severity,
      likelihood,
      score,
      impactLabel: `${band} · Potential rework and schedule slip if assumed silently.`,
      relatedRequirementIds: [m.id],
      evidenceRef: m.evidenceQuote || 'No client quotation — flagged as missing decision',
      mitigation: 'Obtain written client confirmation in the Client Review Room before sprint kickoff.',
      status: 'Open',
      isEstimate: true,
    });
  }

  const conflictingReqs = requirements.filter((r) => r.status === 'Conflicting');
  for (const c of conflictingReqs) {
    const severity: RiskSeverity = 5;
    const likelihood: RiskLikelihood = 4;
    const { score, band } = calculateRiskScore(severity, likelihood);
    risks.push({
      id: `RSK-${String(rIdx++).padStart(3, '0')}`,
      title: `Conflict: ${c.title}`,
      description: c.description,
      severity,
      likelihood,
      score,
      impactLabel: `${band} · Architecture or timeline mismatch guarantees scope dispute.`,
      relatedRequirementIds: [c.id],
      evidenceRef: c.evidenceQuote || 'Multiple conflicting statements in source',
      mitigation: 'Freeze conflicting scope items and confirm single canonical baseline value.',
      status: 'Open',
      isEstimate: true,
    });
  }

  const vaguePerf = requirements.filter((r) => r.vagueTerms.length > 0 && r.status === 'Needs Clarification');
  if (vaguePerf.length > 0) {
    const severity: RiskSeverity = 4;
    const likelihood: RiskLikelihood = 3;
    const { score, band } = calculateRiskScore(severity, likelihood);
    risks.push({
      id: `RSK-${String(rIdx++).padStart(3, '0')}`,
      title: 'Subjective / Unmeasurable Acceptance Scope',
      description: `${vaguePerf.length} requirement(s) rely on vague adjectives (${[...new Set(vaguePerf.flatMap((v) => v.vagueTerms))].slice(0, 5).join(', ')}). Completion cannot be objectively signed off.`,
      severity,
      likelihood,
      score,
      impactLabel: `${band} · Subjective "done" criteria raise dispute likelihood at delivery.`,
      relatedRequirementIds: vaguePerf.map((v) => v.id),
      evidenceRef: vaguePerf[0].evidenceQuote || 'Vague wording flagged',
      mitigation: 'Lock concrete Scenario Simulator targets and re-run Testability Checker.',
      status: 'Open',
      isEstimate: true,
    });
  }

  return risks;
}

export function generateBlueprintFromState(input: {
  name: string;
  description: string;
  requirements: Requirement[];
  risks: RiskItem[];
  source: ProjectBlueprint['source'];
}): ProjectBlueprint {
  const confirmed = input.requirements.filter((r) => r.status === 'Confirmed' && r.category !== 'exclusion');
  const unresolved = input.requirements.filter((r) => r.status !== 'Confirmed');
  const exclusions = input.requirements.filter((r) => r.category === 'exclusion');
  const roles = input.requirements.filter((r) => r.category === 'role');
  const constraints = input.requirements.filter((r) => r.category === 'constraint' || r.category === 'deadline');

  return {
    overview: `${input.name} — Verified baseline generated strictly from confirmed requirements and explicit unresolved decisions. ${input.description}`,
    businessObjective: 'Deliver the confirmed core user workflow with measurable acceptance criteria while preventing silent scope assumptions.',
    userPersonas:
      roles.length > 0
        ? roles.map((r) => `${r.title} (${r.status === 'Confirmed' ? 'Confirmed' : 'To be confirmed'})`)
        : ['Primary End User (to be refined)', 'Project Administrator (to be confirmed)'],
    userStories: confirmed.slice(0, 8).map((r) => `As a user, I want ${r.description.replace(/\.$/, '').toLowerCase()} so that the stated requirement is fulfilled.`),
    confirmedScope: confirmed.map((r) => `${r.id}: ${r.title}`),
    technicalConstraints:
      constraints.length > 0
        ? constraints.map((c) => `${c.id}: ${c.description}`)
        : ['To be confirmed — no hard technical constraints recorded yet.'],
    proposedDecisions: unresolved
      .filter((r) => r.origin === 'ai_suggestion' || r.status === 'Proposed')
      .map((r) => `${r.id} (Proposed): ${r.title}`),
    phases: [
      {
        phase: 'Phase 1',
        title: 'Scope Freeze & Decision Sign-Off',
        objective: 'Resolve open conflicts, missing providers, and subjective targets before engineering starts.',
        deliverables: ['Signed requirement baseline', 'Locked scenario targets', 'Approved testability checklist'],
        estimatedDurationLabel: 'Estimate: 3–5 business days',
        isEstimate: true,
      },
      {
        phase: 'Phase 2',
        title: 'Core Domain Implementation',
        objective: 'Build confirmed functional workflows and server-side validation rules.',
        deliverables: confirmed.slice(0, 4).map((r) => r.title).concat(confirmed.length === 0 ? ['Pending confirmed scope'] : []),
        estimatedDurationLabel: 'Estimate: 2–4 weeks (depends on final scope)',
        isEstimate: true,
      },
      {
        phase: 'Phase 3',
        title: 'Acceptance Testing & Delivery Audit',
        objective: 'Execute Given/When/Then criteria, verify negative cases, and record real pass/fail evidence.',
        deliverables: ['Executed test report', 'Open risk review', 'Final handover package'],
        estimatedDurationLabel: 'Estimate: 1 week',
        isEstimate: true,
      },
    ],
    milestones: [
      'M1: All conflicting & missing items resolved in Client Review Room',
      'M2: Confirmed core flows live in staging environment',
      'M3: Acceptance criteria executed with zero unresolved critical blockers',
    ],
    outOfScope:
      exclusions.length > 0
        ? exclusions.map((e) => `${e.id}: ${e.description}`)
        : ['Any feature not explicitly listed in Confirmed Scope is excluded unless approved via Change Proposal.'],
    outstandingQuestions: unresolved.map((r) => `[${r.status}] ${r.title} — ${r.statusReason}`),
    generatedAt: new Date().toISOString(),
    source: input.source,
  };
}
