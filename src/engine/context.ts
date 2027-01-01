import type {
  DocumentChunk,
  Project,
} from '../types/buildsignal';
import { calculateProofChainCoverage, calculateReadiness, computeReleaseReadiness } from './deterministic';

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'with', 'that', 'this', 'from', 'have', 'what', 'which',
  'when', 'where', 'will', 'would', 'should', 'could', 'about', 'into', 'your',
  'their', 'there', 'they', 'them', 'been', 'being', 'more', 'some', 'such', 'than',
  'then', 'also', 'only', 'just', 'make', 'must', 'need', 'does', 'done', 'are',
  'was', 'were', 'not', 'but', 'can', 'has', 'had', 'its', 'our', 'who', 'how',
]);

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s_-]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !STOP_WORDS.has(w));
}

export function chunkDocumentText(
  docId: string,
  docName: string,
  rawText: string,
  maxChunkChars = 900,
  overlap = 120
): DocumentChunk[] {
  const cleaned = rawText.replace(/\r\n/g, '\n').trim();
  if (!cleaned) return [];

  const chunks: DocumentChunk[] = [];
  let cursor = 0;
  let index = 0;

  while (cursor < cleaned.length && index < 80) {
    let end = Math.min(cleaned.length, cursor + maxChunkChars);
    if (end < cleaned.length) {
      const lastParagraph = cleaned.lastIndexOf('\n\n', end);
      const lastNewline = cleaned.lastIndexOf('\n', end);
      const lastSentence = cleaned.lastIndexOf('. ', end);
      const breakPoint = Math.max(lastParagraph, lastNewline, lastSentence);
      if (breakPoint > cursor + Math.floor(maxChunkChars * 0.45)) {
        end = breakPoint + 1;
      }
    }
    const text = cleaned.slice(cursor, end).trim();
    if (text.length > 0) {
      chunks.push({
        id: `${docId}-C${index + 1}`,
        docId,
        docName,
        index,
        text,
        locationLabel: `${docName} · Section ${index + 1}`,
      });
      index += 1;
    }
    if (end >= cleaned.length) break;
    cursor = Math.max(cursor + 1, end - overlap);
  }

  return chunks;
}

export function retrieveRelevantContext(
  project: Project,
  query: string,
  maxChars = 6500
): {
  contextText: string;
  citedChunks: DocumentChunk[];
} {
  const terms = new Set(tokenize(query));
  const allChunks: DocumentChunk[] = (project.documents || []).flatMap((d) =>
    d.chunks && d.chunks.length > 0
      ? d.chunks
      : chunkDocumentText(d.id, d.name, d.textContent)
  );

  const scored = allChunks
    .map((chunk) => {
      if (terms.size === 0) return { chunk, score: 1 / (chunk.index + 1) };
      const lower = chunk.text.toLowerCase();
      let score = 0;
      for (const t of terms) {
        if (lower.includes(t)) score += 2;
      }
      if (chunk.index === 0) score += 0.25;
      return { chunk, score };
    })
    .sort((a, b) => b.score - a.score || a.chunk.index - b.chunk.index);

  const selectedChunks: DocumentChunk[] = [];
  let usedChars = 0;

  const domainBlock = project.domainIntel
    ? [
        `Domain / Industry: ${project.domainIntel.industry} — ${project.domainIntel.domain} (${project.domainIntel.projectCategory})${
          project.domainIntel.userCorrected ? ' [USER CORRECTED]' : ''
        }`,
        `Stakeholders: ${project.domainIntel.stakeholders.join(', ') || 'None'}`,
        `User Roles: ${project.domainIntel.userRoles.join(', ') || 'None'}`,
        `Operational Constraints: ${project.domainIntel.operationalConstraints.join('; ') || 'None'}`,
      ].join('\n')
    : `Category: ${project.category}`;

  const intakeBlock = [
    `Project Name: ${project.name}`,
    `Client: ${project.clientName}`,
    `Budget: ${project.budgetRange} | Timeline: ${project.expectedDeadline} | Preferred Tech: ${project.preferredTech}`,
    project.intake?.problemStatement ? `Problem Statement: ${project.intake.problemStatement}` : '',
    project.intake?.targetCustomers ? `Target Customers: ${project.intake.targetCustomers}` : '',
    project.intake?.expectedOutcomes ? `Expected Outcomes: ${project.intake.expectedOutcomes}` : '',
    domainBlock,
  ]
    .filter(Boolean)
    .join('\n');

  const reqSummary = project.requirements
    .slice(0, 35)
    .map((r) => `- ${r.id} [${r.status}/${r.category}] ${r.title}: ${r.description}`)
    .join('\n');

  const acSummary = project.acceptanceCriteria
    .slice(0, 30)
    .map((c) => `- ${c.id} (${c.requirementId}, ${c.executionStatus}, ${c.testability.status}): ${c.expectedOutcome}`)
    .join('\n');

  const riskSummary = project.risks
    .slice(0, 15)
    .map((r) => `- ${r.id} [${r.status}, score ${r.score}] ${r.title}: ${r.mitigation}`)
    .join('\n');

  const taskSummary = (project.tasks || [])
    .slice(0, 20)
    .map((t) => `- ${t.id} (${t.requirementId}, ${t.status}) ${t.title}`)
    .join('\n');

  const evSummary = (project.implementationEvidence || [])
    .slice(0, 20)
    .map((e) => `- ${e.id} (${e.requirementId}, ${e.status}) ${e.kind}: ${e.reference}`)
    .join('\n');

  const decisionSummary = project.decisions
    .slice(0, 12)
    .map((d) => `- ${d.id} [${d.actor}] ${d.decision}: ${d.explanation}`)
    .join('\n');

  const baseText = [
    intakeBlock,
    reqSummary ? `\nREQUIREMENTS:\n${reqSummary}` : '',
    acSummary ? `\nACCEPTANCE CRITERIA:\n${acSummary}` : '',
    taskSummary ? `\nTASKS:\n${taskSummary}` : '',
    evSummary ? `\nIMPLEMENTATION EVIDENCE:\n${evSummary}` : '',
    riskSummary ? `\nRISKS:\n${riskSummary}` : '',
    decisionSummary ? `\nDECISIONS:\n${decisionSummary}` : '',
  ]
    .filter(Boolean)
    .join('\n');

  usedChars = baseText.length;

  const docBudget = Math.max(0, maxChars - usedChars - 120);
  const chunkLines: string[] = [];
  for (const item of scored) {
    if (docBudget <= 0) break;
    if (chunkLines.join('\n').length + item.chunk.text.length + 60 > docBudget) break;
    selectedChunks.push(item.chunk);
    chunkLines.push(`[${item.chunk.locationLabel}]\n${item.chunk.text}`);
  }

  const contextText = [
    baseText.slice(0, maxChars),
    chunkLines.length > 0 ? `\nUPLOADED DOCUMENT EXCERPTS:\n${chunkLines.join('\n\n')}` : '',
  ]
    .filter(Boolean)
    .join('\n');

  return { contextText, citedChunks: selectedChunks };
}

export function answerCopilotDeterministic(
  project: Project,
  question: string
): {
  answer: string;
  citedIds: string[];
  suggestedNextActions: string[];
} {
  const q = question.toLowerCase();
  const readiness = calculateReadiness(project);
  const coverage = calculateProofChainCoverage(project);
  const release = computeReleaseReadiness(project);

  if (/unclear|ambiguous|vague|clarif|missing|conflict/.test(q)) {
    const open = project.requirements.filter((r) =>
      ['Needs Clarification', 'Missing', 'Conflicting', 'Assumed'].includes(r.status)
    );
    if (open.length === 0) {
      return {
        answer: 'No open ambiguous, missing, or conflicting requirements are currently flagged in this project. You can review Testability and ProofChain next.',
        citedIds: project.requirements.slice(0, 4).map((r) => r.id),
        suggestedNextActions: ['Run ProofChain verification', 'Review Client Review approvals'],
      };
    }
    return {
      answer: `There are ${open.length} requirement(s) that still need attention before development:\n\n${open
        .slice(0, 8)
        .map((r) => `• ${r.id} (${r.status}): ${r.title} — ${r.statusReason}`)
        .join('\n')}`,
      citedIds: open.slice(0, 8).map((r) => r.id),
      suggestedNextActions: [
        'Open Scenarios to lock exact thresholds',
        'Ask the client to confirm items in Client Review',
      ],
    };
  }

  if (/test|criteria|untested|verify|verification|qa/.test(q)) {
    const missingTests = coverage.gaps.withoutTests;
    const failed = project.acceptanceCriteria.filter((c) => c.executionStatus === 'Failed');
    const untestable = project.acceptanceCriteria.filter((c) => c.testability.status === 'Not Testable');
    return {
      answer: [
        `Test & verification status for "${project.name}":`,
        `• Acceptance criteria coverage: ${coverage.criteriaPct}% (${coverage.withCriteria}/${coverage.totalRequirements})`,
        `• Passing test coverage: ${coverage.testPct}% (${coverage.withTests}/${coverage.totalRequirements})`,
        missingTests.length ? `• Requirements missing passing tests: ${missingTests.join(', ')}` : '• All active requirements have passing tests.',
        failed.length ? `• Failed criteria right now: ${failed.map((f) => f.id).join(', ')}` : '',
        untestable.length ? `• Criteria scored Not Testable: ${untestable.map((u) => u.id).join(', ')}` : '',
      ]
        .filter(Boolean)
        .join('\n'),
      citedIds: [...missingTests.slice(0, 5), ...failed.map((f) => f.id), ...untestable.map((u) => u.id)],
      suggestedNextActions: ['Add measurable thresholds in Testability', 'Update execution results inside ProofChain'],
    };
  }

  if (/build first|first|priority|roadmap|start|phase|task/.test(q)) {
    const confirmed = project.requirements.filter((r) => r.status === 'Confirmed');
    const blockers = project.requirements.filter((r) => r.status === 'Conflicting' || r.status === 'Missing');
    const todoTasks = (project.tasks || []).filter((t) => t.status === 'Todo' || t.status === 'In Progress');
    return {
      answer: [
        `Recommended starting order based on your project records (readiness ${readiness.overallScore}/100):`,
        blockers.length
          ? `1. Unblock first: resolve ${blockers.map((b) => `${b.id} (${b.title})`).join(', ')}.`
          : '1. No hard conflict/missing blockers remain — safe to start sprint planning.',
        confirmed.length
          ? `2. Safe confirmed requirements to build first: ${confirmed.slice(0, 5).map((r) => `${r.id} (${r.title})`).join(', ')}.`
          : '2. Confirm at least one core requirement before starting implementation.',
        todoTasks.length
          ? `3. Active ProofChain tasks queued: ${todoTasks.slice(0, 4).map((t) => `${t.id}: ${t.title}`).join('; ')}.`
          : '3. Add concrete engineering tasks in ProofChain to trace delivery.',
      ].join('\n'),
      citedIds: [...blockers.slice(0, 3), ...confirmed.slice(0, 3)].map((r) => r.id),
      suggestedNextActions: ['Check Architecture view for stack & entities', 'Review Blueprint phases'],
    };
  }

  if (/release|ready|ship|deploy|block/.test(q)) {
    return {
      answer: [
        `Release Gate verdict: ${release.label} (Proof score ${release.score}/100).`,
        `• Verified requirements: ${release.verifiedRequirements}/${release.totalActiveRequirements}`,
        `• Failed tests: ${release.failedTestsCount} | Not executed: ${release.notExecutedTestsCount}`,
        `• Outdated items: ${release.outdatedItemsCount} | Pending evidence: ${release.pendingEvidenceCount}`,
        release.blockers.length
          ? `\nBlockers to clear:\n${release.blockers.map((b) => `• ${b}`).join('\n')}`
          : '\nNo release blockers are active.',
      ].join('\n'),
      citedIds: [...coverage.gaps.outdatedRequirements, ...coverage.gaps.implementedUnverified].slice(0, 8),
      suggestedNextActions: ['Resolve blockers in ProofChain', 'Export Release Proof Report when ready'],
    };
  }

  const matchedReqs = project.requirements.filter((r) => {
    const tokens = tokenize(question);
    const hay = `${r.title} ${r.description} ${r.evidenceQuote}`.toLowerCase();
    return tokens.some((t) => hay.includes(t));
  });

  if (matchedReqs.length > 0) {
    return {
      answer: `I found ${matchedReqs.length} matching requirement(s) in "${project.name}":\n\n${matchedReqs
        .slice(0, 6)
        .map((r) => `• ${r.id} [${r.status}]: ${r.title} — ${r.description}`)
        .join('\n')}`,
      citedIds: matchedReqs.slice(0, 6).map((r) => r.id),
      suggestedNextActions: ['Ask about unclear items, risks, tests, or release blockers'],
    };
  }

  return {
    answer: `Local project summary for "${project.name}" (Readiness ${readiness.overallScore}/100, Release Gate: ${release.label}):\n• ${project.requirements.length} requirements (${readiness.confirmedCount} Confirmed, ${readiness.needsClarificationCount} Needs Clarification, ${readiness.conflictingCount} Conflicting, ${readiness.missingCount} Missing)\n• ${project.documents?.length || 0} uploaded source document(s)\n• ${project.risks.length} tracked risk(s) (${readiness.openCriticalRisks} high/critical)\n\nAsk a more specific question about unclear requirements, tests, tasks, risks, or release readiness — or enable Gemini for full reasoning.`,
    citedIds: project.requirements.slice(0, 4).map((r) => r.id),
    suggestedNextActions: [
      'What requirements are still unclear?',
      'What should my team build first?',
      'What blocks release readiness?',
    ],
  };
}
