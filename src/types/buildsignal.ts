import { z } from 'zod';

export type RequirementCategory =
  | 'functional'
  | 'non-functional'
  | 'business'
  | 'role'
  | 'constraint'
  | 'dependency'
  | 'deliverable'
  | 'deadline'
  | 'exclusion'
  | 'assumption'
  | 'missing';

export type RequirementStatus =
  | 'Confirmed'
  | 'Needs Clarification'
  | 'Missing'
  | 'Conflicting'
  | 'Assumed'
  | 'Proposed';

export type ConfidenceLevel = 'High' | 'Medium' | 'Low';
export type AmbiguityLevel = 'None' | 'Low' | 'Medium' | 'High';
export type QuoteVerificationState = 'verified_exact' | 'verified_normalized' | 'unverified' | 'none_provided';
export type TestabilityStatus = 'Potentially Testable' | 'Partially Testable' | 'Not Testable';
export type TestExecutionStatus = 'Not Executed' | 'Passed' | 'Failed' | 'Blocked';
export type RiskSeverity = 1 | 2 | 3 | 4 | 5;
export type RiskLikelihood = 1 | 2 | 3 | 4 | 5;
export type AnalysisSource = 'gemini' | 'deterministic-demo' | 'manual';

export interface Requirement {
  id: string;
  title: string;
  description: string;
  category: RequirementCategory;
  status: RequirementStatus;
  evidenceQuote: string;
  sourceStart: number | null;
  sourceEnd: number | null;
  verificationState: QuoteVerificationState;
  confidence: ConfidenceLevel;
  ambiguityLevel: AmbiguityLevel;
  statusReason: string;
  vagueTerms: string[];
  conflictWithId?: string;
  notes?: string;
  origin: 'client_text' | 'ai_suggestion' | 'manual';
  clientApproval?: 'Pending' | 'Approved' | 'Rejected' | 'Clarification Requested';
}

export type ScenarioDomain =
  | 'Performance'
  | 'Authentication'
  | 'Security'
  | 'User Roles'
  | 'Payments'
  | 'Notifications'
  | 'File Uploads'
  | 'Data Retention'
  | 'Scalability'
  | 'Availability';

export interface ScenarioOption {
  id: string;
  label: string;
  summary: string;
  technicalChanges: string[];
  infrastructure: string;
  performanceTarget: string;
  testingRequired: string;
  complexityImpact: 'Low' | 'Medium' | 'High' | 'Very High';
  unverifiedAssumptions: string[];
  isEstimate: true;
  rewrittenRequirement: string;
}

export interface ScenarioGroup {
  id: string;
  requirementId: string;
  domain: ScenarioDomain;
  ambiguousPhrase: string;
  whyAmbiguous: string;
  options: ScenarioOption[];
  selectedOptionId: string | null;
  requiresClientClarification: boolean;
  decisionNote: string;
  decidedAt: string | null;
}

export interface TestabilityReport {
  status: TestabilityStatus;
  score: number; // 0-100 deterministic score
  hasObservableBehavior: boolean;
  hasMeasurableThreshold: boolean;
  hasDefinedConditions: boolean;
  hasExpectedOutcome: boolean;
  hasVerificationMethod: boolean;
  missingElements: string[];
  suggestedClarification: string;
  reason: string;
}

export interface AcceptanceCriterion {
  id: string;
  requirementId: string;
  given: string;
  when: string;
  then: string;
  expectedOutcome: string;
  verificationMethod: string;
  priority: 'Critical' | 'High' | 'Medium' | 'Low';
  caseType: 'Happy Path' | 'Negative' | 'Edge Case';
  approvalStatus: 'Pending' | 'Approved' | 'Rejected';
  executionStatus: TestExecutionStatus;
  testability: TestabilityReport;
}

export interface RiskItem {
  id: string;
  title: string;
  description: string;
  severity: RiskSeverity;
  likelihood: RiskLikelihood;
  score: number; // deterministic severity * likelihood
  impactLabel: string;
  relatedRequirementIds: string[];
  evidenceRef: string;
  mitigation: string;
  status: 'Open' | 'Mitigating' | 'Resolved' | 'Accepted';
  isEstimate: true;
}

export interface Dependency {
  id: string;
  sourceId: string;
  targetId: string;
  relationshipType: 'derives' | 'verifies' | 'blocks' | 'depends_on' | 'impacts';
  isProposed: boolean;
}

export type ChangeType =
  | 'New Requirement'
  | 'Modification'
  | 'Removal'
  | 'Contradiction'
  | 'Clarification'
  | 'Out of Scope';

export type TaskStatus = 'Todo' | 'In Progress' | 'Done' | 'Outdated';

export interface DevelopmentTask {
  id: string;
  requirementId: string;
  title: string;
  owner: string;
  status: TaskStatus;
  dependsOnTaskIds: string[];
  updatedAt: string;
}

export type EvidenceKind =
  | 'Commit'
  | 'Pull Request'
  | 'API Test'
  | 'Screenshot'
  | 'Build Log'
  | 'Manual Note'
  | 'Deployment';

export type ImplementationEvidenceStatus =
  | 'Submitted'
  | 'Pending Review'
  | 'Verified'
  | 'Rejected'
  | 'Outdated';

export interface GitHubEvidenceCheck {
  repo: string;
  kind: 'commit' | 'pr';
  sha: string;
  state: string;
  merged?: boolean;
  author: string;
  timestamp: string;
  titleOrMessage: string;
  changedFiles: string[];
  relevanceScore: number;
  relevanceStatus: 'Aligned' | 'Weak Match — Verify Manually';
  relevanceReason: string;
  verifiedAt: string;
}

export interface ImplementationEvidence {
  id: string;
  requirementId: string;
  taskId?: string;
  kind: EvidenceKind;
  reference: string;
  summary: string;
  status: ImplementationEvidenceStatus;
  submittedAt: string;
  githubVerification?: GitHubEvidenceCheck;
}

export interface ProofChainCoverage {
  totalRequirements: number;
  withCriteria: number;
  withTasks: number;
  withTests: number;
  implementedUnverified: number;
  fullyVerified: number;
  outdatedNodes: number;
  criteriaPct: number;
  taskPct: number;
  testPct: number;
  verifiedPct: number;
  gaps: {
    withoutCriteria: string[];
    withoutTasks: string[];
    withoutTests: string[];
    implementedUnverified: string[];
    outdatedRequirements: string[];
  };
}

export interface ReleaseReadinessReport {
  isReleaseReady: boolean;
  label: 'Release Ready' | 'Blocked' | 'Needs Verification';
  score: number;
  verifiedRequirements: number;
  totalActiveRequirements: number;
  failedTestsCount: number;
  notExecutedTestsCount: number;
  outdatedItemsCount: number;
  pendingEvidenceCount: number;
  blockers: string[];
}

export interface RequirementIntegrityRow {
  requirementId: string;
  title: string;
  reqStatus: RequirementStatus;
  clientApproval: NonNullable<Requirement['clientApproval']>;
  quoteVerified: boolean;
  hasEvidence: boolean;
  verifiedEvidenceCount: number;
  unverifiedEvidenceCount: number;
  evidenceReason: string;
  passedTestsCount: number;
  totalTestsCount: number;
  invalidatedByChanges: string[];
  incompleteReasons: string[];
  rowStatus: 'Verified' | 'Invalidated' | 'Blocked' | 'Incomplete';
}

export interface ProofChainQuestionAnswer {
  id: 'approved' | 'evidence_linked' | 'evidence_verified' | 'tests_passing' | 'incomplete' | 'invalidated' | 'release_ready';
  question: string;
  headline: string;
  detail: string;
  status: 'pass' | 'warn' | 'fail';
  requirementIds: string[];
}

export interface ProofChainIntegrityReport {
  generatedAt: string;
  isReleaseReady: boolean;
  releaseVerdictLabel: ReleaseReadinessReport['label'];
  releaseVerdictReason: string;
  approvedRequirementIds: string[];
  evidenceLinkedRequirementIds: string[];
  verifiedEvidenceIds: string[];
  unverifiedEvidenceReasons: Array<{ evidenceId: string; requirementId: string; status: ImplementationEvidenceStatus; reason: string }>;
  passingTestIds: string[];
  incompleteRequirementReasons: Array<{ requirementId: string; reasons: string[] }>;
  invalidatedItems: Array<{ itemType: 'Task' | 'Evidence'; itemId: string; requirementId: string; reason: string }>;
  questions: ProofChainQuestionAnswer[];
  rows: RequirementIntegrityRow[];
}

export interface ChangeProposal {
  id: string;
  title: string;
  targetRequirementId: string | null;
  changeType: ChangeType;
  beforeText: string;
  afterText: string;
  rationale: string;
  impactedRequirementIds: string[];
  impactedCriterionIds: string[];
  impactedRiskIds: string[];
  impactedTaskIds?: string[];
  impactedEvidenceIds?: string[];
  impactSummary: string;
  unresolvedDecisions: string[];
  status: 'Pending Review' | 'Approved' | 'Rejected' | 'Clarification Requested' | 'Applied';
  createdAt: string;
}

export interface DecisionRecord {
  id: string;
  relatedEntityId: string;
  entityType: 'scenario' | 'requirement' | 'change' | 'risk' | 'client_review' | 'evidence' | 'task';
  decision: string;
  explanation: string;
  actor: 'Builder' | 'Simulated Client';
  createdAt: string;
}

export interface ReviewComment {
  id: string;
  relatedRequirementId?: string;
  authorName: string;
  role: 'Builder' | 'Simulated Client';
  message: string;
  createdAt: string;
}

export interface BlueprintPhase {
  phase: string;
  title: string;
  objective: string;
  deliverables: string[];
  estimatedDurationLabel: string;
  isEstimate: true;
}

export interface ProjectBlueprint {
  overview: string;
  businessObjective: string;
  userPersonas: string[];
  userStories: string[];
  confirmedScope: string[];
  technicalConstraints: string[];
  proposedDecisions: string[];
  phases: BlueprintPhase[];
  milestones: string[];
  outOfScope: string[];
  outstandingQuestions: string[];
  generatedAt: string;
  source: AnalysisSource;
}

export interface ProjectSnapshot {
  requirements: Requirement[];
  scenarioGroups: ScenarioGroup[];
  acceptanceCriteria: AcceptanceCriterion[];
  risks: RiskItem[];
  dependencies: Dependency[];
  tasks?: DevelopmentTask[];
  implementationEvidence?: ImplementationEvidence[];
  blueprint: ProjectBlueprint | null;
}

export interface ProjectVersion {
  id: string;
  versionNumber: number;
  label: string;
  reason: string;
  snapshot: ProjectSnapshot;
  createdAt: string;
}

export type DocumentKind = 'txt' | 'md' | 'csv' | 'pdf' | 'docx' | 'image' | 'paste';

export interface DocumentChunk {
  id: string;
  docId: string;
  docName: string;
  index: number;
  text: string;
  locationLabel: string;
}

export interface ProjectDocument {
  id: string;
  name: string;
  mimeType: string;
  sizeBytes: number;
  kind: DocumentKind;
  textContent: string;
  chunks: DocumentChunk[];
  uploadedAt: string;
  charCount: number;
  pageCount?: number;
  needsVisionOcr?: boolean;
}

export interface DomainIntelligence {
  industry: string;
  domain: string;
  projectCategory: string;
  stakeholders: string[];
  userRoles: string[];
  businessObjectives: string[];
  operationalConstraints: string[];
  likelyWorkflows: string[];
  domainRisks: string[];
  technicalRecommendations: string[];
  confidence: ConfidenceLevel;
  userCorrected: boolean;
  source: AnalysisSource;
  updatedAt: string;
}

export interface ArchitectureOption {
  name: string;
  summary: string;
  pros: string[];
  tradeoffs: string[];
  bestFor: string;
}

export interface ArchitectureRecommendation {
  overview: string;
  recommendedStack: string[];
  options: ArchitectureOption[];
  databaseEntities: string[];
  apiBoundaries: string[];
  scalabilityNotes: string[];
  securityNotes: string[];
  generatedAt: string;
  source: AnalysisSource;
  modelLabel?: string;
}

export interface CopilotMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  citedIds: string[];
  suggestedNextActions: string[];
  createdAt: string;
  source: 'gemini' | 'deterministic-local' | 'user';
}

export interface AiUsageSnapshot {
  geminiConfigured: boolean;
  activeModel: 'gemini-helium' | 'gemini-3.5-flash-lite';
  allowedModels: Array<'gemini-helium' | 'gemini-3.5-flash-lite'>;
  usageLimitPerHour: number;
  requestsLastHour: number;
  totalRequests: number;
  estimatedInputChars: number;
  estimatedOutputChars: number;
  estimatedTotalTokens: number;
  recentErrors: Array<{
    timestamp: string;
    endpoint: string;
    code: string;
    message: string;
  }>;
}

export interface ProjectIntakeMeta {
  problemStatement?: string;
  targetCustomers?: string;
  expectedOutcomes?: string;
  referenceLinks?: string[];
  mode?: 'demo' | 'customer';
}

export interface Project {
  id: string;
  name: string;
  category: string;
  clientName: string;
  description: string;
  expectedDeadline: string;
  budgetRange: string;
  preferredTech: string;
  complexity: 'Low' | 'Medium' | 'High' | 'Enterprise';
  originalRequest: string;
  reviewToken: string;
  isDemo: boolean;
  archived?: boolean;
  analysisSource: AnalysisSource;
  analysisModelLabel?: string;
  lastAnalyzedAt: string | null;
  currentVersion: number;
  requirements: Requirement[];
  scenarioGroups: ScenarioGroup[];
  acceptanceCriteria: AcceptanceCriterion[];
  risks: RiskItem[];
  dependencies: Dependency[];
  tasks?: DevelopmentTask[];
  implementationEvidence?: ImplementationEvidence[];
  changeProposals: ChangeProposal[];
  decisions: DecisionRecord[];
  comments: ReviewComment[];
  blueprint: ProjectBlueprint | null;
  versions: ProjectVersion[];
  intake?: ProjectIntakeMeta;
  documents?: ProjectDocument[];
  domainIntel?: DomainIntelligence;
  architecture?: ArchitectureRecommendation;
  copilotHistory?: CopilotMessage[];
  blueprintApprovedSections?: string[];
  clientThreads?: ThreadMessage[];
  createdAt: string;
  updatedAt: string;
}

export interface ThreadMessage {
  id: string;
  sender: string;
  timestamp: string;
  body: string;
}

export interface ReadinessBreakdown {
  overallScore: number;
  totalRequirements: number;
  confirmedCount: number;
  needsClarificationCount: number;
  missingCount: number;
  conflictingCount: number;
  assumedCount: number;
  proposedCount: number;
  verifiedQuotesCount: number;
  unverifiedQuotesCount: number;
  testableCount: number;
  partiallyTestableCount: number;
  untestableCount: number;
  criteriaCoveragePct: number;
  verificationCoveragePct: number;
  openCriticalRisks: number;
  pendingDecisions: number;
  formulaComponents: {
    label: string;
    weight: number;
    rawPct: number;
    contribution: number;
    detail: string;
  }[];
  blockers: string[];
}

export interface EvaluationCase {
  id: string;
  title: string;
  category:
    | 'Vague Terms'
    | 'Conflicts'
    | 'Missing Info'
    | 'Roles & Auth'
    | 'Performance'
    | 'Duplicates'
    | 'Exclusions'
    | 'Hallucination Guard'
    | 'Hinglish'
    | 'PII Shield';
  inputText: string;
  injectedQuote?: string;
  expectedVagueTerms?: string[];
  expectedConflict?: boolean;
  expectedMissingCategories?: string[];
  expectedQuoteVerified?: boolean;
  expectedTestability?: TestabilityStatus;
  expectedDuplicates?: boolean;
  expectedExclusionFound?: boolean;
  expectedMaskedSubstrings?: string[];
  expectedUnmaskedSubstrings?: string[];
}

export interface EvaluationResult {
  caseId: string;
  title: string;
  category: EvaluationCase['category'];
  passed: boolean;
  expectedSummary: string;
  actualSummary: string;
  falsePositives: string[];
  falseNegatives: string[];
  notes: string;
}

export type AppView =
  | 'overview'
  | 'dashboard'
  | 'workspace'
  | 'evidence'
  | 'scenarios'
  | 'criteria'
  | 'proofchain'
  | 'architecture'
  | 'copilot'
  | 'impact'
  | 'risks'
  | 'client-review'
  | 'blueprint'
  | 'validation'
  | 'exports'
  | 'privacy'
  | 'settings';

/* ── Shared Zod schemas for validating server AI JSON responses ── */

export const AIRequirementSchema = z.object({
  title: z.string().min(2).max(140),
  description: z.string().min(4).max(600),
  category: z.enum([
    'functional',
    'non-functional',
    'business',
    'role',
    'constraint',
    'dependency',
    'deliverable',
    'deadline',
    'exclusion',
    'assumption',
    'missing',
  ]),
  status: z.enum([
    'Confirmed',
    'Needs Clarification',
    'Missing',
    'Conflicting',
    'Assumed',
    'Proposed',
  ]),
  evidenceQuote: z.string().max(500).default(''),
  confidence: z.enum(['High', 'Medium', 'Low']).default('Medium'),
  ambiguityLevel: z.enum(['None', 'Low', 'Medium', 'High']).default('Low'),
  statusReason: z.string().min(3).max(400),
  vagueTerms: z.array(z.string().max(60)).max(8).default([]),
});

export const AIAnalysisResponseSchema = z.object({
  summary: z.string().min(5).max(600),
  requirements: z.array(AIRequirementSchema).min(1).max(30),
  conflicts: z
    .array(
      z.object({
        title: z.string().max(160),
        explanation: z.string().max(400),
        quotes: z.array(z.string().max(300)).max(4).default([]),
      })
    )
    .max(10)
    .default([]),
  clarificationQuestions: z
    .array(
      z.object({
        priority: z.enum(['Critical', 'High', 'Medium']),
        question: z.string().max(300),
        reason: z.string().max(300),
      })
    )
    .max(12)
    .default([]),
});

export const AIScenarioOptionSchema = z.object({
  label: z.string().min(2).max(120),
  summary: z.string().min(5).max(400),
  technicalChanges: z.array(z.string().max(200)).min(1).max(6),
  infrastructure: z.string().min(3).max(250),
  performanceTarget: z.string().min(3).max(200),
  testingRequired: z.string().min(3).max(250),
  complexityImpact: z.enum(['Low', 'Medium', 'High', 'Very High']),
  unverifiedAssumptions: z.array(z.string().max(200)).max(5).default([]),
  rewrittenRequirement: z.string().min(5).max(400),
});

export const AIScenariosResponseSchema = z.object({
  domain: z.enum([
    'Performance',
    'Authentication',
    'Security',
    'User Roles',
    'Payments',
    'Notifications',
    'File Uploads',
    'Data Retention',
    'Scalability',
    'Availability',
  ]),
  ambiguousPhrase: z.string().min(2).max(200),
  whyAmbiguous: z.string().min(5).max(400),
  options: z.array(AIScenarioOptionSchema).min(2).max(4),
});

export const AICriterionSchema = z.object({
  given: z.string().min(3).max(300),
  when: z.string().min(3).max(300),
  then: z.string().min(3).max(350),
  expectedOutcome: z.string().min(3).max(300),
  verificationMethod: z.string().min(3).max(180),
  priority: z.enum(['Critical', 'High', 'Medium', 'Low']),
  caseType: z.enum(['Happy Path', 'Negative', 'Edge Case']),
});

export const AICriteriaResponseSchema = z.object({
  criteria: z.array(AICriterionSchema).min(1).max(8),
});

export const AIImpactResponseSchema = z.object({
  changeType: z.enum([
    'New Requirement',
    'Modification',
    'Removal',
    'Contradiction',
    'Clarification',
    'Out of Scope',
  ]),
  impactSummary: z.string().min(5).max(500),
  affectedAreas: z.array(z.string().max(180)).max(10).default([]),
  unresolvedDecisions: z.array(z.string().max(250)).max(8).default([]),
});

export const AIBlueprintResponseSchema = z.object({
  overview: z.string().min(10).max(800),
  businessObjective: z.string().min(5).max(500),
  userPersonas: z.array(z.string().max(200)).max(8),
  userStories: z.array(z.string().max(300)).max(14),
  confirmedScope: z.array(z.string().max(250)).max(18),
  technicalConstraints: z.array(z.string().max(250)).max(12),
  proposedDecisions: z.array(z.string().max(250)).max(12),
  phases: z
    .array(
      z.object({
        phase: z.string().max(40),
        title: z.string().max(120),
        objective: z.string().max(300),
        deliverables: z.array(z.string().max(180)).max(8),
        estimatedDurationLabel: z.string().max(80),
      })
    )
    .max(6),
  milestones: z.array(z.string().max(220)).max(10),
  outOfScope: z.array(z.string().max(220)).max(10),
  outstandingQuestions: z.array(z.string().max(260)).max(12),
});

export const AIDomainIntelResponseSchema = z.object({
  industry: z.string().min(2).max(120),
  domain: z.string().min(2).max(140),
  projectCategory: z.string().min(2).max(120),
  stakeholders: z.array(z.string().max(120)).min(1).max(12),
  userRoles: z.array(z.string().max(120)).min(1).max(12),
  businessObjectives: z.array(z.string().max(240)).min(1).max(8),
  operationalConstraints: z.array(z.string().max(240)).max(8).default([]),
  likelyWorkflows: z.array(z.string().max(220)).min(1).max(10),
  domainRisks: z.array(z.string().max(240)).max(10).default([]),
  technicalRecommendations: z.array(z.string().max(220)).max(10).default([]),
  confidence: z.enum(['High', 'Medium', 'Low']).default('Medium'),
});

export const AIArchitectureResponseSchema = z.object({
  overview: z.string().min(10).max(800),
  recommendedStack: z.array(z.string().max(160)).min(1).max(12),
  options: z
    .array(
      z.object({
        name: z.string().min(2).max(120),
        summary: z.string().min(5).max(400),
        pros: z.array(z.string().max(180)).min(1).max(6),
        tradeoffs: z.array(z.string().max(180)).min(1).max(6),
        bestFor: z.string().min(3).max(200),
      })
    )
    .min(2)
    .max(4),
  databaseEntities: z.array(z.string().max(200)).min(1).max(16),
  apiBoundaries: z.array(z.string().max(200)).min(1).max(14),
  scalabilityNotes: z.array(z.string().max(240)).min(1).max(8),
  securityNotes: z.array(z.string().max(240)).min(1).max(8),
});

export const AIAssistantResponseSchema = z.object({
  answer: z.string().min(5).max(2400),
  citedIds: z.array(z.string().max(60)).max(20).default([]),
  suggestedNextActions: z.array(z.string().max(180)).max(6).default([]),
});

export const AIBlueprintSectionResponseSchema = z.object({
  section: z.enum([
    'overview',
    'businessObjective',
    'userPersonas',
    'userStories',
    'confirmedScope',
    'technicalConstraints',
    'proposedDecisions',
    'milestones',
    'outOfScope',
    'outstandingQuestions',
  ]),
  textValue: z.string().max(900).optional(),
  listValue: z.array(z.string().max(300)).max(20).optional(),
});
