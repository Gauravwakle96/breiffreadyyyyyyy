import type {
  AiUsageSnapshot,
  ArchitectureOption,
  GitHubEvidenceCheck,
  Project,
  ProjectDocument,
  Requirement,
} from '../types/buildsignal';

export interface ServerHealth {
  ok: boolean;
  geminiConfigured: boolean;
  model: string;
}

export class ApiClientError extends Error {
  status: number;
  code: string;
  constructor(message: string, status = 500, code = 'API_ERROR') {
    super(message);
    this.status = status;
    this.code = code;
  }
}

const CSRF_HEADER = { 'X-Requested-With': 'BuildSignal' } as const;

async function postJson<T>(url: string, body: unknown, timeoutMs = 120000): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(url, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json', ...CSRF_HEADER },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new ApiClientError(
        data?.error || `Request failed with status ${res.status}`,
        res.status,
        data?.code || 'UPSTREAM_ERROR'
      );
    }
    return data as T;
  } catch (err) {
    if (err instanceof ApiClientError) throw err;
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new ApiClientError('Request timed out while waiting for Gemini response.', 408, 'TIMEOUT');
    }
    throw new ApiClientError(
      err instanceof Error ? err.message : 'Network request failed.',
      0,
      'NETWORK_ERROR'
    );
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchServerHealth(): Promise<ServerHealth> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const res = await fetch('/api/health', {
      credentials: 'include',
      signal: controller.signal,
    });
    if (!res.ok) return { ok: false, geminiConfigured: false, model: 'unknown' };
    return (await res.json()) as ServerHealth;
  } catch {
    return { ok: false, geminiConfigured: false, model: 'offline' };
  } finally {
    clearTimeout(timer);
  }
}

export interface AnalyzeApiResult {
  summary: string;
  model: string;
  requirements: Array<{
    title: string;
    description: string;
    category: Requirement['category'];
    status: Requirement['status'];
    evidenceQuote: string;
    confidence: Requirement['confidence'];
    ambiguityLevel: Requirement['ambiguityLevel'];
    statusReason: string;
    vagueTerms: string[];
  }>;
  conflicts: Array<{ title: string; explanation: string; quotes: string[] }>;
  clarificationQuestions: Array<{ priority: 'Critical' | 'High' | 'Medium'; question: string; reason: string }>;
}

export async function apiAnalyzeRequest(
  projectName: string,
  originalRequest: string,
  projectContext?: string
) {
  return postJson<AnalyzeApiResult>('/api/ai/analyze', {
    projectName,
    originalRequest,
    projectContext,
  });
}

export async function apiUploadDocument(file: File): Promise<ProjectDocument> {
  const form = new FormData();
  form.append('file', file);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 30000);
  try {
    const res = await fetch('/api/documents/parse', {
      method: 'POST',
      credentials: 'include',
      headers: { ...CSRF_HEADER },
      body: form,
      signal: controller.signal,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new ApiClientError(
        data?.error || `Upload failed with status ${res.status}`,
        res.status,
        data?.code || 'UPLOAD_ERROR'
      );
    }
    return data.document as ProjectDocument;
  } catch (err) {
    if (err instanceof ApiClientError) throw err;
    throw new ApiClientError(err instanceof Error ? err.message : 'Document upload failed.', 0, 'NETWORK_ERROR');
  } finally {
    clearTimeout(timer);
  }
}

export async function apiOcrDocument(file: File): Promise<{
  document: ProjectDocument;
  extractedText: string;
  confidenceNote: string;
  warning: string;
}> {
  const form = new FormData();
  form.append('file', file);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 65000);
  try {
    const res = await fetch('/api/documents/ocr', {
      method: 'POST',
      credentials: 'include',
      headers: { ...CSRF_HEADER },
      body: form,
      signal: controller.signal,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new ApiClientError(
        data?.error || `OCR failed with status ${res.status}`,
        res.status,
        data?.code || 'OCR_ERROR'
      );
    }
    return data as {
      document: ProjectDocument;
      extractedText: string;
      confidenceNote: string;
      warning: string;
    };
  } catch (err) {
    if (err instanceof ApiClientError) throw err;
    throw new ApiClientError(err instanceof Error ? err.message : 'Screenshot OCR failed.', 0, 'NETWORK_ERROR');
  } finally {
    clearTimeout(timer);
  }
}

export function apiVerifyGitHubEvidence(input: {
  url: string;
  requirementTitle?: string;
  requirementDescription?: string;
}) {
  return postJson<{ verification: GitHubEvidenceCheck }>('/api/evidence/verify-github', input, 15000);
}

export async function apiExportWorkbook(project: Project): Promise<Blob> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 30000);
  try {
    const res = await fetch('/api/export/xlsx', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json', ...CSRF_HEADER },
      body: JSON.stringify({ project }),
      signal: controller.signal,
    });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      throw new ApiClientError(
        data?.error || `Excel export failed (${res.status})`,
        res.status,
        data?.code || 'EXPORT_ERROR'
      );
    }
    return await res.blob();
  } finally {
    clearTimeout(timer);
  }
}

export interface ExcelImportedUpdate {
  requirementId: string;
  approval: NonNullable<Requirement['clientApproval']>;
  comment?: string;
}

export async function apiImportWorkbook(
  file: File,
  project: Project
): Promise<{ updates: ExcelImportedUpdate[]; warnings: string[] }> {
  const form = new FormData();
  form.append('file', file);
  form.append('project', JSON.stringify(project));
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 30000);
  try {
    const res = await fetch('/api/import/xlsx', {
      method: 'POST',
      credentials: 'include',
      headers: { ...CSRF_HEADER },
      body: form,
      signal: controller.signal,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new ApiClientError(
        data?.error || `Excel import failed (${res.status})`,
        res.status,
        data?.code || 'IMPORT_ERROR'
      );
    }
    return data as { updates: ExcelImportedUpdate[]; warnings: string[] };
  } catch (err) {
    if (err instanceof ApiClientError) throw err;
    throw new ApiClientError(err instanceof Error ? err.message : 'Excel import failed.', 0, 'NETWORK_ERROR');
  } finally {
    clearTimeout(timer);
  }
}

export async function apiFetchAiUsage(): Promise<AiUsageSnapshot> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const res = await fetch('/api/ai/usage', {
      credentials: 'include',
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new ApiClientError('Could not fetch AI usage metrics.', res.status, 'USAGE_ERROR');
    }
    return (await res.json()) as AiUsageSnapshot;
  } finally {
    clearTimeout(timer);
  }
}

export async function apiUpdateAiConfig(patch: {
  activeModel?: 'gemini-helium' | 'gemini-3.5-flash-lite';
  usageLimitPerHour?: number;
}): Promise<AiUsageSnapshot> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10000);
  try {
    const res = await fetch('/api/ai/config', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', ...CSRF_HEADER },
      credentials: 'include',
      body: JSON.stringify(patch),
      signal: controller.signal,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new ApiClientError(data?.error || 'Could not update AI configuration.', res.status, data?.code || 'CONFIG_ERROR');
    }
    return data as AiUsageSnapshot;
  } finally {
    clearTimeout(timer);
  }
}

export interface DomainIntelApiResult {
  model: string;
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
  confidence: 'High' | 'Medium' | 'Low';
}

export async function apiInferDomain(input: {
  projectName: string;
  description: string;
  originalRequest: string;
  projectContext?: string;
  userCorrectedDomain?: string;
}) {
  return postJson<DomainIntelApiResult>('/api/ai/domain', input);
}

export interface ArchitectureApiResult {
  model: string;
  overview: string;
  recommendedStack: string[];
  options: ArchitectureOption[];
  databaseEntities: string[];
  apiBoundaries: string[];
  scalabilityNotes: string[];
  securityNotes: string[];
}

export async function apiGenerateArchitecture(input: {
  projectName: string;
  projectContext: string;
  preferredTech?: string;
}) {
  return postJson<ArchitectureApiResult>('/api/ai/architecture', input);
}

export interface AssistantApiResult {
  model: string;
  answer: string;
  citedIds: string[];
  suggestedNextActions: string[];
}

export async function apiAskAssistant(input: {
  projectName: string;
  question: string;
  projectContext: string;
}) {
  return postJson<AssistantApiResult>('/api/ai/assistant', input);
}

export async function apiRegenerateBlueprintSection(input: {
  projectName: string;
  section:
    | 'overview'
    | 'businessObjective'
    | 'userPersonas'
    | 'userStories'
    | 'confirmedScope'
    | 'technicalConstraints'
    | 'proposedDecisions'
    | 'milestones'
    | 'outOfScope'
    | 'outstandingQuestions';
  projectContext: string;
}) {
  return postJson<{
    model: string;
    section: string;
    textValue?: string;
    listValue?: string[];
  }>('/api/ai/blueprint-section', input);
}

export interface ScenariosApiResult {
  model: string;
  domain: string;
  ambiguousPhrase: string;
  whyAmbiguous: string;
  options: Array<{
    label: string;
    summary: string;
    technicalChanges: string[];
    infrastructure: string;
    performanceTarget: string;
    testingRequired: string;
    complexityImpact: 'Low' | 'Medium' | 'High' | 'Very High';
    unverifiedAssumptions: string[];
    rewrittenRequirement: string;
  }>;
}

export async function apiGenerateScenarios(originalRequest: string, requirement: Requirement) {
  return postJson<ScenariosApiResult>('/api/ai/scenarios', {
    originalRequest,
    requirement: {
      id: requirement.id,
      title: requirement.title,
      description: requirement.description,
      evidenceQuote: requirement.evidenceQuote,
    },
  });
}

export interface CriteriaApiResult {
  model: string;
  criteria: Array<{
    given: string;
    when: string;
    then: string;
    expectedOutcome: string;
    verificationMethod: string;
    priority: 'Critical' | 'High' | 'Medium' | 'Low';
    caseType: 'Happy Path' | 'Negative' | 'Edge Case';
  }>;
}

export async function apiGenerateCriteria(originalRequest: string, requirement: Requirement) {
  return postJson<CriteriaApiResult>('/api/ai/criteria', {
    originalRequest,
    requirement: {
      id: requirement.id,
      title: requirement.title,
      description: requirement.description,
      category: requirement.category,
      status: requirement.status,
    },
  });
}

export interface ImpactApiResult {
  model: string;
  changeType: 'New Requirement' | 'Modification' | 'Removal' | 'Contradiction' | 'Clarification' | 'Out of Scope';
  impactSummary: string;
  affectedAreas: string[];
  unresolvedDecisions: string[];
}

export async function apiAnalyzeImpact(input: {
  beforeText: string;
  afterText: string;
  targetTitle: string;
  relatedTitles: string[];
}) {
  return postJson<ImpactApiResult>('/api/ai/impact', input);
}

export interface BlueprintApiResult {
  model: string;
  overview: string;
  businessObjective: string;
  userPersonas: string[];
  userStories: string[];
  confirmedScope: string[];
  technicalConstraints: string[];
  proposedDecisions: string[];
  phases: Array<{
    phase: string;
    title: string;
    objective: string;
    deliverables: string[];
    estimatedDurationLabel: string;
  }>;
  milestones: string[];
  outOfScope: string[];
  outstandingQuestions: string[];
}

export async function apiGenerateBlueprint(project: Project) {
  return postJson<BlueprintApiResult>('/api/ai/blueprint', {
    name: project.name,
    category: project.category,
    description: project.description,
    requirements: project.requirements.map((r) => ({
      id: r.id,
      title: r.title,
      status: r.status,
      category: r.category,
      description: r.description,
    })),
  });
}

/* ── Account Auth & Owner-Scoped Persistence (HttpOnly cookie + CSRF header, zero raw tokens in JS) ── */

export interface AuthUser {
  id: string;
  email: string;
  displayName: string;
  role?: 'member' | 'admin';
  createdAt: string;
}

export interface AuthSessionResponse {
  user: AuthUser;
}

async function authedJson<T>(
  url: string,
  opts: { method: 'GET' | 'POST' | 'PUT' | 'DELETE'; body?: unknown; timeoutMs?: number }
): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), opts.timeoutMs ?? 15000);
  const headers: Record<string, string> = { ...CSRF_HEADER };
  if (opts.body !== undefined) headers['Content-Type'] = 'application/json';

  try {
    const res = await fetch(url, {
      method: opts.method,
      headers,
      credentials: 'include',
      body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
      signal: controller.signal,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new ApiClientError(
        data?.error || `Request failed with status ${res.status}`,
        res.status,
        data?.code || 'API_ERROR'
      );
    }
    return data as T;
  } catch (err) {
    if (err instanceof ApiClientError) throw err;
    throw new ApiClientError(err instanceof Error ? err.message : 'Network error.', 0, 'NETWORK_ERROR');
  } finally {
    clearTimeout(timer);
  }
}

export function apiRegister(input: { email: string; displayName: string; password: string }) {
  return authedJson<AuthSessionResponse>('/api/auth/register', { method: 'POST', body: input });
}

export function apiLogin(input: { email: string; password: string }) {
  return authedJson<AuthSessionResponse>('/api/auth/login', { method: 'POST', body: input });
}

export function apiLogout() {
  return authedJson<{ ok: boolean }>('/api/auth/logout', { method: 'POST' });
}

export function apiFetchMe() {
  return authedJson<{ user: AuthUser }>('/api/auth/me', { method: 'GET' });
}

export function apiListProjects() {
  return authedJson<{ projects: Project[] }>('/api/projects', { method: 'GET' });
}

export function apiSaveProject(project: Project) {
  return authedJson<{ project: Project }>(`/api/projects/${encodeURIComponent(project.id)}`, {
    method: 'PUT',
    body: { project },
  });
}

export function apiRotateReviewToken(projectId: string) {
  return authedJson<{ ok: true; reviewToken: string; expiresAt: string }>(
    `/api/projects/${encodeURIComponent(projectId)}/review-token/rotate`,
    { method: 'POST' }
  );
}

export function apiRevokeReviewToken(projectId: string, revoked: boolean) {
  return authedJson<{ ok: true; revoked: boolean }>(
    `/api/projects/${encodeURIComponent(projectId)}/review-token/revoke`,
    { method: 'POST', body: { revoked } }
  );
}

export function apiDeleteProject(projectId: string) {
  return authedJson<{ ok: boolean }>(`/api/projects/${encodeURIComponent(projectId)}`, {
    method: 'DELETE',
  });
}

export interface PublicReviewProject {
  id: string;
  name: string;
  category: string;
  clientName: string;
  description: string;
  originalRequest: string;
  currentVersion: number;
  reviewToken: string;
  requirements: Project['requirements'];
  scenarioGroups: Project['scenarioGroups'];
  comments: Project['comments'];
  updatedAt: string;
}

export function apiFetchPublicReview(reviewToken: string) {
  return authedJson<{ project: PublicReviewProject }>(
    `/api/public/review/${encodeURIComponent(reviewToken)}`,
    { method: 'GET' }
  );
}

export function apiPostPublicReviewComment(
  reviewToken: string,
  input: { authorName: string; message: string; relatedRequirementId?: string }
) {
  return authedJson<{ comment: Project['comments'][number] }>(
    `/api/public/review/${encodeURIComponent(reviewToken)}/comment`,
    { method: 'POST', body: input }
  );
}

export function apiPostPublicReviewDecision(
  reviewToken: string,
  input: { reqId: string; approval: NonNullable<Requirement['clientApproval']> }
) {
  return authedJson<{ requirement: Requirement }>(
    `/api/public/review/${encodeURIComponent(reviewToken)}/decision`,
    { method: 'POST', body: input }
  );
}
