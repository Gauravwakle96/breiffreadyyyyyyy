import type {
  Project,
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

async function postJson<T>(url: string, body: unknown, timeoutMs = 45000): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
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
  try {
    const res = await fetch('/api/health');
    if (!res.ok) return { ok: false, geminiConfigured: false, model: 'unknown' };
    return (await res.json()) as ServerHealth;
  } catch {
    return { ok: false, geminiConfigured: false, model: 'offline' };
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

export async function apiAnalyzeRequest(projectName: string, originalRequest: string) {
  return postJson<AnalyzeApiResult>('/api/ai/analyze', { projectName, originalRequest });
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
