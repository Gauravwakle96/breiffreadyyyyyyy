import { z } from 'zod';

const safeId = z.string().trim().min(1).max(80);
const safeStr = (max: number) => z.string().max(max);

export const RequirementRecordSchema = z.object({
  id: safeId,
  title: safeStr(220),
  description: safeStr(2000),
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
  evidenceQuote: safeStr(1200),
  sourceStart: z.number().int().nullable(),
  sourceEnd: z.number().int().nullable(),
  verificationState: z.enum(['verified_exact', 'verified_normalized', 'unverified', 'none_provided']),
  confidence: z.enum(['High', 'Medium', 'Low']),
  ambiguityLevel: z.enum(['None', 'Low', 'Medium', 'High']),
  statusReason: safeStr(600),
  vagueTerms: z.array(safeStr(80)).max(30),
  conflictWithId: safeId.optional(),
  notes: safeStr(2000).optional(),
  origin: z.enum(['client_text', 'ai_suggestion', 'manual']),
  clientApproval: z.enum(['Pending', 'Approved', 'Rejected', 'Clarification Requested']).optional(),
});

export const ScenarioOptionRecordSchema = z.object({
  id: safeId,
  label: safeStr(200),
  summary: safeStr(1000),
  technicalChanges: z.array(safeStr(300)).max(20),
  infrastructure: safeStr(500),
  performanceTarget: safeStr(400),
  testingRequired: safeStr(500),
  complexityImpact: z.enum(['Low', 'Medium', 'High', 'Very High']),
  unverifiedAssumptions: z.array(safeStr(400)).max(20),
  isEstimate: z.literal(true),
  rewrittenRequirement: safeStr(1000),
});

export const ScenarioGroupRecordSchema = z.object({
  id: safeId,
  requirementId: safeId,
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
  ambiguousPhrase: safeStr(400),
  whyAmbiguous: safeStr(1000),
  options: z.array(ScenarioOptionRecordSchema).max(10),
  selectedOptionId: safeId.nullable(),
  requiresClientClarification: z.boolean(),
  decisionNote: safeStr(1000),
  decidedAt: safeStr(80).nullable(),
});

export const AcceptanceCriterionRecordSchema = z.object({
  id: safeId,
  requirementId: safeId,
  given: safeStr(800),
  when: safeStr(800),
  then: safeStr(1000),
  expectedOutcome: safeStr(800),
  verificationMethod: safeStr(400),
  priority: z.enum(['Critical', 'High', 'Medium', 'Low']),
  caseType: z.enum(['Happy Path', 'Negative', 'Edge Case']),
  approvalStatus: z.enum(['Pending', 'Approved', 'Rejected']),
  executionStatus: z.enum(['Not Executed', 'Passed', 'Failed', 'Blocked']),
  testability: z.object({
    status: z.enum(['Potentially Testable', 'Partially Testable', 'Not Testable']),
    score: z.number().min(0).max(100),
    hasObservableBehavior: z.boolean(),
    hasMeasurableThreshold: z.boolean(),
    hasDefinedConditions: z.boolean(),
    hasExpectedOutcome: z.boolean(),
    hasVerificationMethod: z.boolean(),
    missingElements: z.array(safeStr(200)).max(20),
    suggestedClarification: safeStr(600),
    reason: safeStr(600),
  }),
});

export const RiskItemRecordSchema = z.object({
  id: safeId,
  title: safeStr(240),
  description: safeStr(1200),
  severity: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4), z.literal(5)]),
  likelihood: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4), z.literal(5)]),
  score: z.number().min(1).max(25),
  impactLabel: safeStr(300),
  relatedRequirementIds: z.array(safeId).max(40),
  evidenceRef: safeStr(600),
  mitigation: safeStr(1000),
  status: z.enum(['Open', 'Mitigating', 'Resolved', 'Accepted']),
  isEstimate: z.literal(true),
});

export const DependencyRecordSchema = z.object({
  id: safeId,
  sourceId: safeId,
  targetId: safeId,
  relationshipType: z.enum(['derives', 'verifies', 'blocks', 'depends_on', 'impacts']),
  isProposed: z.boolean(),
});

export const DevelopmentTaskRecordSchema = z.object({
  id: safeId,
  requirementId: safeId,
  title: safeStr(260),
  owner: safeStr(120),
  status: z.enum(['Todo', 'In Progress', 'Done', 'Outdated']),
  dependsOnTaskIds: z.array(safeId).max(40),
  updatedAt: safeStr(80),
});

export const GitHubEvidenceCheckRecordSchema = z.object({
  repo: safeStr(160),
  kind: z.enum(['commit', 'pr']),
  sha: safeStr(80),
  state: safeStr(60),
  merged: z.boolean().optional(),
  author: safeStr(120),
  timestamp: safeStr(80),
  titleOrMessage: safeStr(400),
  changedFiles: z.array(safeStr(300)).max(50),
  relevanceScore: z.number().min(0).max(100),
  relevanceStatus: z.enum(['Aligned', 'Weak Match — Verify Manually']),
  relevanceReason: safeStr(400),
  verifiedAt: safeStr(80),
});

export const ImplementationEvidenceRecordSchema = z.object({
  id: safeId,
  requirementId: safeId,
  taskId: safeId.optional(),
  kind: z.enum(['Commit', 'Pull Request', 'API Test', 'Screenshot', 'Build Log', 'Manual Note', 'Deployment']),
  reference: safeStr(600),
  summary: safeStr(1000),
  status: z.enum(['Submitted', 'Pending Review', 'Verified', 'Rejected', 'Outdated']),
  submittedAt: safeStr(80),
  githubVerification: GitHubEvidenceCheckRecordSchema.optional(),
});

export const ChangeProposalRecordSchema = z.object({
  id: safeId,
  title: safeStr(240),
  targetRequirementId: safeId.nullable(),
  changeType: z.enum(['New Requirement', 'Modification', 'Removal', 'Contradiction', 'Clarification', 'Out of Scope']),
  beforeText: safeStr(2000),
  afterText: safeStr(2000),
  rationale: safeStr(1200),
  impactedRequirementIds: z.array(safeId).max(60),
  impactedCriterionIds: z.array(safeId).max(120),
  impactedRiskIds: z.array(safeId).max(60),
  impactedTaskIds: z.array(safeId).max(100).optional(),
  impactedEvidenceIds: z.array(safeId).max(100).optional(),
  impactSummary: safeStr(1200),
  unresolvedDecisions: z.array(safeStr(500)).max(25),
  status: z.enum(['Pending Review', 'Approved', 'Rejected', 'Clarification Requested', 'Applied']),
  createdAt: safeStr(80),
});

export const DecisionRecordSchema = z.object({
  id: safeId,
  relatedEntityId: safeId,
  entityType: z.enum(['scenario', 'requirement', 'change', 'risk', 'client_review', 'evidence', 'task']),
  decision: safeStr(300),
  explanation: safeStr(1200),
  actor: z.enum(['Builder', 'Simulated Client']),
  createdAt: safeStr(80),
});

export const ReviewCommentRecordSchema = z.object({
  id: safeId,
  relatedRequirementId: safeId.optional(),
  authorName: safeStr(120),
  role: z.enum(['Builder', 'Simulated Client']),
  message: safeStr(1500),
  createdAt: safeStr(80),
});

export const BlueprintRecordSchema = z.object({
  overview: safeStr(2000),
  businessObjective: safeStr(1200),
  userPersonas: z.array(safeStr(300)).max(30),
  userStories: z.array(safeStr(600)).max(60),
  confirmedScope: z.array(safeStr(500)).max(60),
  technicalConstraints: z.array(safeStr(500)).max(40),
  proposedDecisions: z.array(safeStr(500)).max(40),
  phases: z
    .array(
      z.object({
        phase: safeStr(80),
        title: safeStr(200),
        objective: safeStr(800),
        deliverables: z.array(safeStr(300)).max(25),
        estimatedDurationLabel: safeStr(120),
        isEstimate: z.literal(true),
      })
    )
    .max(12),
  milestones: z.array(safeStr(400)).max(30),
  outOfScope: z.array(safeStr(400)).max(30),
  outstandingQuestions: z.array(safeStr(500)).max(40),
  generatedAt: safeStr(80),
  source: z.enum(['gemini', 'deterministic-demo', 'manual']),
});

export const ProjectVersionRecordSchema = z.object({
  id: safeId,
  versionNumber: z.number().int().min(1).max(100_000),
  label: safeStr(200),
  reason: safeStr(600),
  snapshot: z.object({
    requirements: z.array(RequirementRecordSchema).max(120),
    scenarioGroups: z.array(ScenarioGroupRecordSchema).max(80),
    acceptanceCriteria: z.array(AcceptanceCriterionRecordSchema).max(200),
    risks: z.array(RiskItemRecordSchema).max(80),
    dependencies: z.array(DependencyRecordSchema).max(500),
    tasks: z.array(DevelopmentTaskRecordSchema).max(150).optional(),
    implementationEvidence: z.array(ImplementationEvidenceRecordSchema).max(200).optional(),
    blueprint: BlueprintRecordSchema.nullable(),
  }),
  createdAt: safeStr(80),
});

export const ProjectDocumentRecordSchema = z.object({
  id: safeId,
  name: safeStr(160),
  mimeType: safeStr(120),
  sizeBytes: z.number().int().min(0).max(6 * 1024 * 1024),
  kind: z.enum(['txt', 'md', 'csv', 'pdf', 'docx', 'image', 'paste']),
  textContent: safeStr(45_000),
  chunks: z
    .array(
      z.object({
        id: safeId,
        docId: safeId,
        docName: safeStr(160),
        index: z.number().int().min(0).max(200),
        text: safeStr(2000),
        locationLabel: safeStr(240),
      })
    )
    .max(100),
  uploadedAt: safeStr(80),
  charCount: z.number().int().min(0).max(50_000),
  pageCount: z.number().int().min(0).max(2000).optional(),
  needsVisionOcr: z.boolean().optional(),
});

export const DomainIntelligenceRecordSchema = z.object({
  industry: safeStr(160),
  domain: safeStr(180),
  projectCategory: safeStr(160),
  stakeholders: z.array(safeStr(160)).max(25),
  userRoles: z.array(safeStr(160)).max(25),
  businessObjectives: z.array(safeStr(300)).max(20),
  operationalConstraints: z.array(safeStr(300)).max(20),
  likelyWorkflows: z.array(safeStr(300)).max(25),
  domainRisks: z.array(safeStr(300)).max(25),
  technicalRecommendations: z.array(safeStr(300)).max(25),
  confidence: z.enum(['High', 'Medium', 'Low']),
  userCorrected: z.boolean(),
  source: z.enum(['gemini', 'deterministic-demo', 'manual']),
  updatedAt: safeStr(80),
});

export const ArchitectureRecordSchema = z.object({
  overview: safeStr(1600),
  recommendedStack: z.array(safeStr(200)).max(25),
  options: z
    .array(
      z.object({
        name: safeStr(160),
        summary: safeStr(800),
        pros: z.array(safeStr(240)).max(12),
        tradeoffs: z.array(safeStr(240)).max(12),
        bestFor: safeStr(300),
      })
    )
    .max(6),
  databaseEntities: z.array(safeStr(240)).max(30),
  apiBoundaries: z.array(safeStr(240)).max(30),
  scalabilityNotes: z.array(safeStr(300)).max(20),
  securityNotes: z.array(safeStr(300)).max(20),
  generatedAt: safeStr(80),
  source: z.enum(['gemini', 'deterministic-demo', 'manual']),
  modelLabel: safeStr(80).optional(),
});

export const CopilotMessageRecordSchema = z.object({
  id: safeId,
  role: z.enum(['user', 'assistant']),
  content: safeStr(4000),
  citedIds: z.array(safeStr(80)).max(30),
  suggestedNextActions: z.array(safeStr(240)).max(12),
  createdAt: safeStr(80),
  source: z.enum(['gemini', 'deterministic-local', 'user']),
});

export const ProjectEnvelopeSchema = z.object({
  id: z.string().trim().min(3).max(100).regex(/^[a-zA-Z0-9_-]+$/),
  name: z.string().trim().min(1).max(160),
  category: safeStr(100),
  clientName: safeStr(120),
  description: safeStr(1600),
  expectedDeadline: safeStr(120),
  budgetRange: safeStr(120),
  preferredTech: safeStr(240),
  complexity: z.enum(['Low', 'Medium', 'High', 'Enterprise']),
  originalRequest: safeStr(16_000),
  reviewToken: safeStr(120),
  isDemo: z.boolean(),
  archived: z.boolean().optional(),
  analysisSource: z.enum(['gemini', 'deterministic-demo', 'manual']),
  analysisModelLabel: safeStr(80).optional(),
  lastAnalyzedAt: safeStr(80).nullable(),
  currentVersion: z.number().int().min(1).max(100_000),
  requirements: z.array(RequirementRecordSchema).max(120),
  scenarioGroups: z.array(ScenarioGroupRecordSchema).max(80),
  acceptanceCriteria: z.array(AcceptanceCriterionRecordSchema).max(200),
  risks: z.array(RiskItemRecordSchema).max(80),
  dependencies: z.array(DependencyRecordSchema).max(500),
  tasks: z.array(DevelopmentTaskRecordSchema).max(150).optional(),
  implementationEvidence: z.array(ImplementationEvidenceRecordSchema).max(200).optional(),
  changeProposals: z.array(ChangeProposalRecordSchema).max(80),
  decisions: z.array(DecisionRecordSchema).max(200),
  comments: z.array(ReviewCommentRecordSchema).max(250),
  blueprint: BlueprintRecordSchema.nullable(),
  versions: z.array(ProjectVersionRecordSchema).max(30),
  intake: z
    .object({
      problemStatement: safeStr(1500).optional(),
      targetCustomers: safeStr(1000).optional(),
      expectedOutcomes: safeStr(1500).optional(),
      referenceLinks: z.array(safeStr(500)).max(20).optional(),
      mode: z.enum(['demo', 'customer']).optional(),
    })
    .optional(),
  documents: z.array(ProjectDocumentRecordSchema).max(15).optional(),
  domainIntel: DomainIntelligenceRecordSchema.optional(),
  architecture: ArchitectureRecordSchema.optional(),
  copilotHistory: z.array(CopilotMessageRecordSchema).max(80).optional(),
  blueprintApprovedSections: z.array(safeStr(60)).max(20).optional(),
  clientThreads: z
    .array(
      z.object({
        id: safeId,
        sender: safeStr(120),
        timestamp: safeStr(80),
        body: safeStr(2000),
      })
    )
    .max(200)
    .optional(),
  createdAt: safeStr(80),
  updatedAt: safeStr(80),
});
