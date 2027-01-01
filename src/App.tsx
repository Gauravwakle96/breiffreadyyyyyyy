import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckSquare,
  Download,
  FileSearch,
  FileText,
  GitBranch,
  Home,
  LayoutDashboard,
  Menu,
  MessageSquare,
  Plus,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Sliders,
  X,
} from 'lucide-react';
import type {
  AcceptanceCriterion,
  AppView,
  ChangeProposal,
  Project,
  ProjectBlueprint,
  ProjectSnapshot,
  Requirement,
  RiskItem,
  ScenarioGroup,
} from './types/buildsignal';
import {
  analyzeRequestDeterministic,
  buildDefaultDependencies,
  calculateReadiness,
  calculateRiskScore,
  computeDependencyImpact,
  evaluateTestability,
  generateBlueprintFromState,
  generateCriteriaDeterministic,
  generateScenariosDeterministic,
  verifyQuoteInSource,
} from './engine/deterministic';
import {
  clearAllLocalData,
  loadProjects,
  loadSettings,
  resetToDemoProjects,
  saveProjects,
  saveSettings,
  type AppSettings,
} from './services/storage';
import {
  apiAnalyzeImpact,
  apiAnalyzeRequest,
  apiGenerateBlueprint,
  apiGenerateCriteria,
  apiGenerateScenarios,
  fetchServerHealth,
  type ServerHealth,
} from './services/api';
import {
  CreateProjectModal,
  ToastStack,
  type NewProjectDraft,
  type ToastMessage,
} from './components/shared/UiPrimitives';
import { OverviewView } from './components/views/OverviewView';
import { DashboardView } from './components/views/DashboardView';
import { WorkspaceView } from './components/views/WorkspaceView';
import { EvidenceVaultView } from './components/views/EvidenceVaultView';
import { ScenarioSimulatorView } from './components/views/ScenarioSimulatorView';
import { AcceptanceCriteriaView } from './components/views/AcceptanceCriteriaView';
import { ImpactGraphView } from './components/views/ImpactGraphView';
import { RisksView } from './components/views/RisksView';
import { ClientReviewView } from './components/views/ClientReviewView';
import { BlueprintView } from './components/views/BlueprintView';
import { ValidationEvalView } from './components/views/ValidationEvalView';
import { ExportsView, SettingsView } from './components/views/ExportsSettingsView';

const NAV_GROUPS: Array<{
  title: string;
  items: Array<{ id: AppView; label: string; icon: React.ComponentType<{ className?: string }> }>;
}> = [
  {
    title: 'Overview',
    items: [
      { id: 'overview', label: 'Home', icon: Home },
      { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    ],
  },
  {
    title: 'Specification',
    items: [
      { id: 'workspace', label: 'Requirements', icon: FileText },
      { id: 'evidence', label: 'Evidence Vault', icon: FileSearch },
      { id: 'scenarios', label: 'Scenarios', icon: Sliders },
      { id: 'criteria', label: 'Testability', icon: CheckSquare },
    ],
  },
  {
    title: 'Control',
    items: [
      { id: 'impact', label: 'Impact & Versions', icon: GitBranch },
      { id: 'risks', label: 'Risk Matrix', icon: ShieldAlert },
      { id: 'client-review', label: 'Client Review', icon: MessageSquare },
      { id: 'blueprint', label: 'Blueprint', icon: FileText },
    ],
  },
  {
    title: 'Quality',
    items: [
      { id: 'validation', label: 'Validation & Eval', icon: ShieldCheck },
      { id: 'exports', label: 'Exports', icon: Download },
      { id: 'settings', label: 'Settings', icon: Settings },
    ],
  },
];

function snapshotOf(p: Project): ProjectSnapshot {
  return {
    requirements: JSON.parse(JSON.stringify(p.requirements)),
    scenarioGroups: JSON.parse(JSON.stringify(p.scenarioGroups)),
    acceptanceCriteria: JSON.parse(JSON.stringify(p.acceptanceCriteria)),
    risks: JSON.parse(JSON.stringify(p.risks)),
    dependencies: JSON.parse(JSON.stringify(p.dependencies)),
    blueprint: p.blueprint ? JSON.parse(JSON.stringify(p.blueprint)) : null,
  };
}

function makeVersion(project: Project, label: string, reason: string) {
  const nextNum = project.currentVersion + 1;
  return {
    nextNum,
    entry: {
      id: `VER-${String(nextNum).padStart(3, '0')}`,
      versionNumber: nextNum,
      label,
      reason,
      snapshot: snapshotOf(project),
      createdAt: new Date().toISOString(),
    },
  };
}

export default function App() {
  const [projects, setProjects] = useState<Project[]>(() => loadProjects());
  const [settings, setSettings] = useState<AppSettings>(() => loadSettings());
  const [activeView, setActiveView] = useState<AppView>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [showNewModal, setShowNewModal] = useState(false);
  const [health, setHealth] = useState<ServerHealth>({
    ok: false,
    geminiConfigured: false,
    model: 'gemini-helium',
  });
  const [busyTask, setBusyTask] = useState<string | null>(null);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const notify = (text: string, tone: ToastMessage['tone'] = 'info') => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev.slice(-3), { id, text, tone }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  };

  // Persist projects and settings
  useEffect(() => {
    saveProjects(projects);
  }, [projects]);

  useEffect(() => {
    saveSettings(settings);
  }, [settings]);

  // Fetch server health status & check ?review=<token> link
  useEffect(() => {
    fetchServerHealth().then(setHealth);
    const params = new URLSearchParams(window.location.search);
    const reviewToken = params.get('review');
    if (reviewToken) {
      const matched = projects.find((p) => p.reviewToken === reviewToken);
      if (matched) {
        setSettings((s) => ({ ...s, activeProjectId: matched.id }));
        setActiveView('client-review');
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const activeProject = useMemo(() => {
    return projects.find((p) => p.id === settings.activeProjectId) || projects[0];
  }, [projects, settings.activeProjectId]);

  const updateProject = (id: string, updater: (p: Project) => Project) => {
    setProjects((prev) =>
      prev.map((p) => (p.id === id ? { ...updater(p), updatedAt: new Date().toISOString() } : p))
    );
  };

  const selectProject = (id: string) => {
    setSettings((s) => ({ ...s, activeProjectId: id }));
  };

  const navigate = (view: AppView) => {
    setActiveView(view);
    setMobileMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  /* ── Project CRUD ── */
  const handleCreateProject = (draft: NewProjectDraft) => {
    const now = new Date().toISOString();
    const id = `proj-${Date.now()}`;
    const analyzed = analyzeRequestDeterministic(draft.originalRequest);
    const created: Project = {
      id,
      name: draft.name,
      category: draft.category,
      clientName: draft.clientName,
      description: draft.description || draft.originalRequest.slice(0, 140),
      expectedDeadline: draft.expectedDeadline,
      budgetRange: draft.budgetRange,
      preferredTech: draft.preferredTech,
      complexity: draft.complexity,
      originalRequest: draft.originalRequest,
      reviewToken: `bs-${Math.random().toString(36).slice(2, 10)}`,
      isDemo: false,
      analysisSource: 'deterministic-demo',
      lastAnalyzedAt: now,
      currentVersion: 1,
      requirements: analyzed.requirements,
      scenarioGroups: analyzed.scenarioGroups,
      acceptanceCriteria: analyzed.acceptanceCriteria,
      risks: analyzed.risks,
      dependencies: analyzed.dependencies,
      changeProposals: [],
      decisions: [],
      comments: [],
      blueprint: {
        ...analyzed.blueprint,
        overview: `${draft.name} — Initial deterministic pass generated on creation. Click "Analyze with Gemini" for deeper language extraction.`,
      },
      versions: [],
      createdAt: now,
      updatedAt: now,
    };
    created.versions = [
      {
        id: 'VER-001',
        versionNumber: 1,
        label: 'Initial Project Created',
        reason: 'Initial deterministic scan from verbatim client request.',
        snapshot: snapshotOf(created),
        createdAt: now,
      },
    ];
    setProjects((prev) => [created, ...prev]);
    setSettings((s) => ({ ...s, activeProjectId: created.id }));
    setShowNewModal(false);
    setActiveView('workspace');
    notify(`Created "${created.name}" with initial deterministic scan.`, 'success');
  };

  const handleDuplicateProject = (id: string) => {
    const target = projects.find((p) => p.id === id);
    if (!target) return;
    const now = new Date().toISOString();
    const copy: Project = {
      ...JSON.parse(JSON.stringify(target)),
      id: `proj-${Date.now()}`,
      name: `${target.name} (Copy)`,
      reviewToken: `bs-${Math.random().toString(36).slice(2, 10)}`,
      isDemo: false,
      createdAt: now,
      updatedAt: now,
    };
    setProjects((prev) => [copy, ...prev]);
    selectProject(copy.id);
    notify(`Duplicated "${target.name}".`, 'success');
  };

  const handleDeleteProject = (id: string) => {
    if (projects.length <= 1) return;
    const remaining = projects.filter((p) => p.id !== id);
    setProjects(remaining);
    if (settings.activeProjectId === id) {
      setSettings((s) => ({ ...s, activeProjectId: remaining[0].id }));
    }
    notify('Project deleted from local storage.', 'info');
  };

  /* ── Request Analysis (Real Gemini vs. Explicit Deterministic Demo) ── */
  const handleRunAnalysis = async (mode: 'gemini' | 'deterministic') => {
    if (!activeProject) return;
    if (mode === 'gemini' && (!settings.aiConsentGranted || settings.preferDemoMode)) {
      notify(
        !settings.aiConsentGranted
          ? 'External AI consent is turned off in Settings. Running Deterministic Demo Analysis is available.'
          : 'Demo mode preference is enabled in Settings. Switch off to call Gemini.',
        'error'
      );
      return;
    }

    setBusyTask('analyze');
    try {
      if (mode === 'deterministic') {
        const res = analyzeRequestDeterministic(activeProject.originalRequest);
        updateProject(activeProject.id, (p) => {
          const { nextNum, entry } = makeVersion(p, 'Deterministic Re-Analysis', 'Ran local rule-based requirement analyzer.');
          return {
            ...p,
            analysisSource: 'deterministic-demo',
            lastAnalyzedAt: new Date().toISOString(),
            currentVersion: nextNum,
            requirements: res.requirements,
            scenarioGroups: res.scenarioGroups,
            acceptanceCriteria: res.acceptanceCriteria,
            risks: res.risks,
            dependencies: res.dependencies,
            blueprint: { ...res.blueprint, overview: `${p.name} — ${res.blueprint.overview}` },
            versions: [...p.versions, entry],
          };
        });
        notify('Deterministic Demo Analysis complete (clearly labeled local rules).', 'success');
        return;
      }

      const apiRes = await apiAnalyzeRequest(activeProject.name, activeProject.originalRequest);
      // Enforce deterministic quote verification on every AI-returned requirement!
      const verifiedReqs: Requirement[] = apiRes.requirements.map((item, idx) => {
        const v = verifyQuoteInSource(activeProject.originalRequest, item.evidenceQuote);
        const isUnverified = v.state === 'unverified';
        return {
          id: `REQ-${String(idx + 1).padStart(3, '0')}`,
          title: item.title,
          description: item.description,
          category: item.category,
          // Never allow an unverified quote to stand as Confirmed!
          status: isUnverified && item.status === 'Confirmed' ? 'Proposed' : item.status,
          evidenceQuote: item.evidenceQuote,
          sourceStart: v.start,
          sourceEnd: v.end,
          verificationState: v.state,
          confidence: isUnverified ? 'Low' : item.confidence,
          ambiguityLevel: item.ambiguityLevel,
          statusReason: isUnverified
            ? `${item.statusReason} (Quote failed deterministic verification and was downgraded from Confirmed.)`
            : item.statusReason,
          vagueTerms: item.vagueTerms,
          origin: v.state === 'none_provided' || isUnverified ? 'ai_suggestion' : 'client_text',
          clientApproval: 'Pending',
        };
      });

      const scenarios = generateScenariosDeterministic(verifiedReqs);
      const criteria = generateCriteriaDeterministic(verifiedReqs);
      const risks: RiskItem[] = apiRes.conflicts.map((cf, i) => {
        const { score, band } = calculateRiskScore(5, 4);
        return {
          id: `RSK-${String(i + 1).padStart(3, '0')}`,
          title: `Conflict: ${cf.title}`,
          description: cf.explanation,
          severity: 5,
          likelihood: 4,
          score,
          impactLabel: `${band} · Flagged by Gemini and ready for reconciliation.`,
          relatedRequirementIds: [],
          evidenceRef: cf.quotes[0] || 'Multiple source phrases',
          mitigation: 'Resolve conflicting statements in Client Review Room.',
          status: 'Open',
          isEstimate: true,
        };
      });
      const deps = buildDefaultDependencies(verifiedReqs, criteria, risks);
      const bp = generateBlueprintFromState({
        name: activeProject.name,
        description: apiRes.summary,
        requirements: verifiedReqs,
        risks,
        source: 'gemini',
      });

      updateProject(activeProject.id, (p) => {
        const { nextNum, entry } = makeVersion(p, 'Gemini Analysis', `Structured extraction via ${apiRes.model} + deterministic quote checks.`);
        return {
          ...p,
          analysisSource: 'gemini',
          analysisModelLabel: apiRes.model,
          lastAnalyzedAt: new Date().toISOString(),
          currentVersion: nextNum,
          requirements: verifiedReqs,
          scenarioGroups: scenarios,
          acceptanceCriteria: criteria,
          risks: risks.length > 0 ? risks : p.risks,
          dependencies: deps,
          blueprint: bp,
          versions: [...p.versions, entry],
        };
      });

      const rejected = verifiedReqs.filter((r) => r.verificationState === 'unverified').length;
      notify(
        rejected > 0
          ? `Gemini extracted ${verifiedReqs.length} requirements (${rejected} unverified quote(s) downgraded).`
          : `Gemini extracted ${verifiedReqs.length} verified requirements.`,
        'success'
      );
    } catch (err) {
      notify(
        err instanceof Error ? err.message : 'Gemini request failed. You can run Deterministic Demo Analysis.',
        'error'
      );
    } finally {
      setBusyTask(null);
    }
  };

  /* ── Requirement Mutations ── */
  const handleUpdateRequirement = (reqId: string, patch: Partial<Requirement>) => {
    updateProject(activeProject.id, (p) => ({
      ...p,
      requirements: p.requirements.map((r) => {
        if (r.id !== reqId) return r;
        const merged = { ...r, ...patch };
        if (typeof patch.evidenceQuote === 'string') {
          const v = verifyQuoteInSource(p.originalRequest, patch.evidenceQuote);
          merged.sourceStart = v.start;
          merged.sourceEnd = v.end;
          merged.verificationState = v.state;
        }
        return merged;
      }),
    }));
  };

  const handleAddRequirement = (req: Omit<Requirement, 'id' | 'sourceStart' | 'sourceEnd' | 'verificationState'>) => {
    updateProject(activeProject.id, (p) => {
      const nextId = `REQ-${String(p.requirements.length + 1).padStart(3, '0')}`;
      const v = verifyQuoteInSource(p.originalRequest, req.evidenceQuote);
      const created: Requirement = {
        ...req,
        id: nextId,
        sourceStart: v.start,
        sourceEnd: v.end,
        verificationState: v.state,
      };
      return {
        ...p,
        requirements: [...p.requirements, created],
        dependencies: [
          ...p.dependencies,
          {
            id: `DEP-${Date.now()}`,
            sourceId: 'ORIGINAL-REQUEST',
            targetId: nextId,
            relationshipType: 'derives',
            isProposed: req.origin !== 'client_text',
          },
        ],
      };
    });
    notify('Added requirement.', 'success');
  };

  const handleDeleteRequirement = (reqId: string) => {
    updateProject(activeProject.id, (p) => ({
      ...p,
      requirements: p.requirements.filter((r) => r.id !== reqId),
      acceptanceCriteria: p.acceptanceCriteria.filter((c) => c.requirementId !== reqId),
      dependencies: p.dependencies.filter((d) => d.sourceId !== reqId && d.targetId !== reqId),
    }));
    notify(`Removed ${reqId}.`, 'info');
  };

  /* ── Scenario Simulator Handlers ── */
  const handleSelectScenarioOption = (scenarioId: string, optionId: string, actor: 'Builder' | 'Simulated Client' = 'Builder') => {
    updateProject(activeProject.id, (p) => {
      const group = p.scenarioGroups.find((s) => s.id === scenarioId);
      const opt = group?.options.find((o) => o.id === optionId);
      if (!group || !opt) return p;

      const { nextNum, entry } = makeVersion(
        p,
        `Scenario Locked (${group.id})`,
        `Selected "${opt.label}" for ${group.requirementId}.`
      );

      const updatedReqs = p.requirements.map((r) =>
        r.id === group.requirementId
          ? {
              ...r,
              description: opt.rewrittenRequirement,
              status: 'Confirmed' as const,
              ambiguityLevel: 'Low' as const,
              statusReason: `Resolved via Scenario Simulator (${opt.label}).`,
              vagueTerms: [],
            }
          : r
      );

      const updatedCriteria = p.acceptanceCriteria.map((c) => {
        if (c.requirementId !== group.requirementId) return c;
        const nextThen = opt.rewrittenRequirement;
        const nextMethod = opt.testingRequired;
        return {
          ...c,
          then: nextThen,
          expectedOutcome: opt.performanceTarget,
          verificationMethod: nextMethod,
          testability: evaluateTestability({
            given: c.given,
            when: c.when,
            then: nextThen,
            expectedOutcome: opt.performanceTarget,
            verificationMethod: nextMethod,
          }),
        };
      });

      const updatedGroups: ScenarioGroup[] = p.scenarioGroups.map((s) =>
        s.id === scenarioId
          ? {
              ...s,
              selectedOptionId: optionId,
              requiresClientClarification: false,
              decidedAt: new Date().toISOString(),
            }
          : s
      );

      return {
        ...p,
        currentVersion: nextNum,
        requirements: updatedReqs,
        acceptanceCriteria: updatedCriteria,
        scenarioGroups: updatedGroups,
        decisions: [
          {
            id: `DEC-${Date.now()}`,
            relatedEntityId: scenarioId,
            entityType: 'scenario',
            decision: `Selected ${opt.label}`,
            explanation: `Updated ${group.requirementId} and re-scored linked acceptance criteria.`,
            actor,
            createdAt: new Date().toISOString(),
          },
          ...p.decisions,
        ],
        versions: [...p.versions, entry],
      };
    });
    notify('Scenario selected — requirement updated, testability recalculated, snapshot saved.', 'success');
  };

  const handleGenerateScenarioForReq = async (requirementId: string, mode: 'gemini' | 'deterministic') => {
    const req = activeProject.requirements.find((r) => r.id === requirementId);
    if (!req) return;
    setBusyTask('scenario');
    try {
      if (mode === 'gemini' && settings.aiConsentGranted && !settings.preferDemoMode) {
        const res = await apiGenerateScenarios(activeProject.originalRequest, req);
        const newGroup: ScenarioGroup = {
          id: `SCN-${String(activeProject.scenarioGroups.length + 1).padStart(3, '0')}`,
          requirementId: req.id,
          domain: res.domain as ScenarioGroup['domain'],
          ambiguousPhrase: res.ambiguousPhrase,
          whyAmbiguous: res.whyAmbiguous,
          selectedOptionId: null,
          requiresClientClarification: false,
          decisionNote: '',
          decidedAt: null,
          options: res.options.map((o, i) => ({
            ...o,
            id: `OPT-${Date.now()}-${i}`,
            isEstimate: true,
          })),
        };
        updateProject(activeProject.id, (p) => ({
          ...p,
          scenarioGroups: [newGroup, ...p.scenarioGroups],
        }));
        notify(`Gemini generated ${newGroup.options.length} scenarios for ${req.id}.`, 'success');
      } else {
        const generated = generateScenariosDeterministic([req]);
        if (generated.length === 0) {
          notify('No domain ambiguity detected automatically; try Gemini for custom scenarios.', 'info');
        } else {
          updateProject(activeProject.id, (p) => ({
            ...p,
            scenarioGroups: [...generated, ...p.scenarioGroups],
          }));
          notify(`Generated deterministic scenario options for ${req.id}.`, 'success');
        }
      }
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to generate scenarios.', 'error');
    } finally {
      setBusyTask(null);
    }
  };

  /* ── Acceptance Criteria Handlers ── */
  const handleUpdateCriterion = (id: string, patch: Partial<AcceptanceCriterion>) => {
    updateProject(activeProject.id, (p) => ({
      ...p,
      acceptanceCriteria: p.acceptanceCriteria.map((c) => {
        if (c.id !== id) return c;
        const merged = { ...c, ...patch };
        merged.testability = evaluateTestability({
          given: merged.given,
          when: merged.when,
          then: merged.then,
          expectedOutcome: merged.expectedOutcome,
          verificationMethod: merged.verificationMethod,
        });
        return merged;
      }),
    }));
  };

  const handleAddCriterion = (input: Omit<AcceptanceCriterion, 'id' | 'testability'>) => {
    updateProject(activeProject.id, (p) => {
      const nextId = `AC-${String(p.acceptanceCriteria.length + 1).padStart(3, '0')}`;
      const created: AcceptanceCriterion = {
        ...input,
        id: nextId,
        testability: evaluateTestability(input),
      };
      return {
        ...p,
        acceptanceCriteria: [...p.acceptanceCriteria, created],
        dependencies: [
          ...p.dependencies,
          {
            id: `DEP-${Date.now()}`,
            sourceId: input.requirementId,
            targetId: nextId,
            relationshipType: 'verifies',
            isProposed: false,
          },
        ],
      };
    });
    notify('Added acceptance criterion and scored testability.', 'success');
  };

  const handleGenerateCriteria = async (requirementId: string) => {
    const req = activeProject.requirements.find((r) => r.id === requirementId);
    if (!req) return;
    setBusyTask('criteria');
    try {
      const res = await apiGenerateCriteria(activeProject.originalRequest, req);
      updateProject(activeProject.id, (p) => {
        let count = p.acceptanceCriteria.length;
        const added: AcceptanceCriterion[] = res.criteria.map((c) => {
          count += 1;
          return {
            id: `AC-${String(count).padStart(3, '0')}`,
            requirementId: req.id,
            ...c,
            approvalStatus: 'Pending',
            executionStatus: 'Not Executed',
            testability: evaluateTestability(c),
          };
        });
        return {
          ...p,
          acceptanceCriteria: [...p.acceptanceCriteria, ...added],
          dependencies: [
            ...p.dependencies,
            ...added.map((a, i) => ({
              id: `DEP-${Date.now()}-${i}`,
              sourceId: req.id,
              targetId: a.id,
              relationshipType: 'verifies' as const,
              isProposed: false,
            })),
          ],
        };
      });
      notify(`Gemini drafted ${res.criteria.length} criteria for ${req.id} (scored deterministically).`, 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to generate acceptance criteria.', 'error');
    } finally {
      setBusyTask(null);
    }
  };

  /* ── Change Proposals & Version Restore ── */
  const handleCreateChangeProposal = async (input: {
    targetRequirementId: string;
    title: string;
    afterText: string;
    rationale: string;
    useGemini: boolean;
  }) => {
    const target = activeProject.requirements.find((r) => r.id === input.targetRequirementId);
    if (!target) return;
    const graphImpact = computeDependencyImpact(
      target.id,
      activeProject.dependencies,
      activeProject.requirements,
      activeProject.acceptanceCriteria,
      activeProject.risks
    );

    setBusyTask('impact');
    try {
      let changeType: ChangeProposal['changeType'] = 'Modification';
      let impactSummary = `Directly updates ${target.id} and potentially affects ${graphImpact.impactedCriterionIds.length} criterion/criteria and ${graphImpact.impactedRiskIds.length} risk(s).`;
      let unresolvedDecisions: string[] = [];

      if (input.useGemini && settings.aiConsentGranted && !settings.preferDemoMode) {
        const res = await apiAnalyzeImpact({
          beforeText: target.description,
          afterText: input.afterText,
          targetTitle: target.title,
          relatedTitles: activeProject.requirements
            .filter((r) => graphImpact.impactedRequirementIds.includes(r.id))
            .map((r) => `${r.id}: ${r.title}`),
        });
        changeType = res.changeType;
        impactSummary = res.impactSummary;
        unresolvedDecisions = res.unresolvedDecisions;
      }

      const proposal: ChangeProposal = {
        id: `CHG-${String(activeProject.changeProposals.length + 1).padStart(3, '0')}`,
        title: input.title,
        targetRequirementId: target.id,
        changeType,
        beforeText: target.description,
        afterText: input.afterText,
        rationale: input.rationale,
        impactedRequirementIds: graphImpact.impactedRequirementIds,
        impactedCriterionIds: graphImpact.impactedCriterionIds,
        impactedRiskIds: graphImpact.impactedRiskIds,
        impactSummary,
        unresolvedDecisions,
        status: 'Pending Review',
        createdAt: new Date().toISOString(),
      };

      updateProject(activeProject.id, (p) => ({
        ...p,
        changeProposals: [proposal, ...p.changeProposals],
      }));
      notify(`Created change proposal ${proposal.id} for review.`, 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Impact analysis failed.', 'error');
    } finally {
      setBusyTask(null);
    }
  };

  const handleApplyChange = (changeId: string) => {
    updateProject(activeProject.id, (p) => {
      const chg = p.changeProposals.find((c) => c.id === changeId);
      if (!chg) return p;
      const { nextNum, entry } = makeVersion(p, `Applied ${chg.id}`, chg.title);
      return {
        ...p,
        currentVersion: nextNum,
        requirements: p.requirements.map((r) =>
          r.id === chg.targetRequirementId
            ? { ...r, description: chg.afterText, statusReason: `Updated by ${chg.id} (v${nextNum}).` }
            : r
        ),
        changeProposals: p.changeProposals.map((c) =>
          c.id === changeId ? { ...c, status: 'Applied' } : c
        ),
        versions: [...p.versions, entry],
      };
    });
    notify(`Applied ${changeId} and saved new baseline version.`, 'success');
  };

  const handleRestoreVersion = (versionNumber: number) => {
    updateProject(activeProject.id, (p) => {
      const target = p.versions.find((v) => v.versionNumber === versionNumber);
      if (!target) return p;
      const { nextNum, entry } = makeVersion(
        p,
        `Restored v${versionNumber}`,
        `Rolled back baseline to snapshot v${versionNumber} (${target.label}).`
      );
      return {
        ...p,
        currentVersion: nextNum,
        requirements: JSON.parse(JSON.stringify(target.snapshot.requirements)),
        scenarioGroups: JSON.parse(JSON.stringify(target.snapshot.scenarioGroups)),
        acceptanceCriteria: JSON.parse(JSON.stringify(target.snapshot.acceptanceCriteria)),
        risks: JSON.parse(JSON.stringify(target.snapshot.risks)),
        dependencies: JSON.parse(JSON.stringify(target.snapshot.dependencies)),
        blueprint: target.snapshot.blueprint ? JSON.parse(JSON.stringify(target.snapshot.blueprint)) : null,
        versions: [...p.versions, entry],
      };
    });
    notify(`Restored snapshot from v${versionNumber}.`, 'success');
  };

  /* ── Blueprint Regeneration ── */
  const handleRegenerateBlueprint = async (mode: 'gemini' | 'deterministic') => {
    setBusyTask('blueprint');
    try {
      if (mode === 'gemini' && settings.aiConsentGranted && !settings.preferDemoMode) {
        const res = await apiGenerateBlueprint(activeProject);
        const bp: ProjectBlueprint = {
          overview: res.overview,
          businessObjective: res.businessObjective,
          userPersonas: res.userPersonas,
          userStories: res.userStories,
          confirmedScope: res.confirmedScope,
          technicalConstraints: res.technicalConstraints,
          proposedDecisions: res.proposedDecisions,
          phases: res.phases.map((ph) => ({ ...ph, isEstimate: true })),
          milestones: res.milestones,
          outOfScope: res.outOfScope,
          outstandingQuestions: res.outstandingQuestions,
          generatedAt: new Date().toISOString(),
          source: 'gemini',
        };
        updateProject(activeProject.id, (p) => ({ ...p, blueprint: bp }));
        notify('Project Blueprint regenerated via Gemini.', 'success');
      } else {
        const bp = generateBlueprintFromState({
          name: activeProject.name,
          description: activeProject.description,
          requirements: activeProject.requirements,
          risks: activeProject.risks,
          source: 'deterministic-demo',
        });
        updateProject(activeProject.id, (p) => ({ ...p, blueprint: bp }));
        notify('Blueprint rebuilt strictly from confirmed local project state.', 'success');
      }
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Blueprint generation failed.', 'error');
    } finally {
      setBusyTask(null);
    }
  };

  const activeReadiness = useMemo(() => calculateReadiness(activeProject), [activeProject]);

  const currentNavLabel =
    NAV_GROUPS.flatMap((g) => g.items).find((i) => i.id === activeView)?.label || 'Home';

  const SidebarContent = (
    <div className="flex flex-col h-full bg-[#0E131F] border-r border-[#1F293D]">
      <div className="h-14 px-5 flex items-center border-b border-[#1F293D] shrink-0">
        <button
          type="button"
          onClick={() => navigate('overview')}
          className="font-display text-base font-bold tracking-tight text-slate-100 whitespace-nowrap"
        >
          BuildSignal
        </button>
      </div>

      {/* Active Project Selector */}
      <div className="p-3 border-b border-[#1F293D]">
        <label className="block text-[11px] font-medium text-slate-400 px-1 mb-1">Active Project</label>
        <select
          aria-label="Select active project"
          value={activeProject.id}
          onChange={(e) => selectProject(e.target.value)}
          className="w-full px-2.5 py-1.5 text-xs bg-[#07090F] border border-[#1F293D] rounded-md text-slate-100 focus:border-[#22D3EE]"
        >
          {projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
        <div className="mt-2 px-1 flex items-center justify-between text-[11px] font-mono text-slate-400 tabular-nums">
          <span>Readiness {activeReadiness.overallScore}/100</span>
          <span>v{activeProject.currentVersion}</span>
        </div>
      </div>

      {/* Navigation Groups */}
      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5" aria-label="Main navigation">
        {NAV_GROUPS.map((group) => (
          <div key={group.title}>
            <p className="px-2.5 mb-1.5 text-[11px] font-medium text-slate-500">{group.title}</p>
            <div className="space-y-0.5">
              {group.items.map((item) => {
                const Icon = item.icon;
                const active = activeView === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => navigate(item.id)}
                    className={`w-full flex items-center gap-2.5 px-2.5 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-[#141B2B] text-[#22D3EE]'
                        : 'text-slate-300 hover:bg-[#141B2B]/60 hover:text-slate-100'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </nav>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#07090F] text-[#F1F5F9] flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-[240px] shrink-0 sticky top-0 h-screen no-print">
        {SidebarContent}
      </aside>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex no-print">
          <div className="fixed inset-0 bg-black/70" onClick={() => setMobileMenuOpen(false)} />
          <div className="relative w-64 max-w-[82vw] h-full z-50">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              className="absolute top-3.5 right-3 p-1.5 text-slate-400 hover:text-white"
              aria-label="Close navigation menu"
            >
              <X className="w-4 h-4" />
            </button>
            {SidebarContent}
          </div>
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Clean Single-Row Top Header */}
        <header className="sticky top-0 z-30 h-14 bg-[#07090F]/95 backdrop-blur border-b border-[#1F293D] px-4 lg:px-8 flex items-center justify-between gap-4 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 -ml-2 text-slate-300 hover:text-white rounded-md"
              aria-label="Open navigation menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-xs text-slate-400 min-w-0">
              <span className="hidden sm:inline truncate max-w-[200px]">{activeProject.name}</span>
              <span className="hidden sm:inline text-slate-600">/</span>
              <span className="text-slate-100 font-medium whitespace-nowrap">{currentNavLabel}</span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setShowNewModal(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium bg-[#22D3EE] text-[#07090F] rounded-md hover:bg-cyan-300 transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            New Project
          </button>
        </header>

        {/* Main Viewport */}
        <main className="flex-1 w-full max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-6 lg:py-8">
          {activeView === 'overview' && (
            <OverviewView
              projects={projects}
              activeProject={activeProject}
              geminiConfigured={health.geminiConfigured}
              onSelectProject={selectProject}
              onNavigate={navigate}
              onOpenNewProject={() => setShowNewModal(true)}
            />
          )}

          {activeView === 'dashboard' && (
            <DashboardView
              projects={projects}
              activeProjectId={activeProject.id}
              onSelectProject={selectProject}
              onDuplicateProject={handleDuplicateProject}
              onDeleteProject={handleDeleteProject}
              onOpenNewProject={() => setShowNewModal(true)}
              onNavigate={navigate}
            />
          )}

          {activeView === 'workspace' && (
            <WorkspaceView
              project={activeProject}
              isAnalyzing={busyTask === 'analyze'}
              geminiConfigured={health.geminiConfigured}
              aiConsentGranted={settings.aiConsentGranted}
              onUpdateRequestText={(text) =>
                updateProject(activeProject.id, (p) => ({
                  ...p,
                  originalRequest: text,
                  requirements: p.requirements.map((r) => {
                    const v = verifyQuoteInSource(text, r.evidenceQuote);
                    return { ...r, sourceStart: v.start, sourceEnd: v.end, verificationState: v.state };
                  }),
                }))
              }
              onRunAnalysis={handleRunAnalysis}
              onUpdateRequirement={handleUpdateRequirement}
              onAddRequirement={handleAddRequirement}
              onDeleteRequirement={handleDeleteRequirement}
            />
          )}

          {activeView === 'evidence' && (
            <EvidenceVaultView
              project={activeProject}
              onUpdateRequirement={handleUpdateRequirement}
              onNotify={notify}
            />
          )}

          {activeView === 'scenarios' && (
            <ScenarioSimulatorView
              project={activeProject}
              isGenerating={busyTask === 'scenario'}
              onSelectOption={(sid, oid) => handleSelectScenarioOption(sid, oid, 'Builder')}
              onToggleClarification={(sid, flag) =>
                updateProject(activeProject.id, (p) => ({
                  ...p,
                  scenarioGroups: p.scenarioGroups.map((s) =>
                    s.id === sid ? { ...s, requiresClientClarification: flag } : s
                  ),
                }))
              }
              onGenerateScenarioForReq={handleGenerateScenarioForReq}
            />
          )}

          {activeView === 'criteria' && (
            <AcceptanceCriteriaView
              project={activeProject}
              isGenerating={busyTask === 'criteria'}
              onUpdateCriterion={handleUpdateCriterion}
              onAddCriterion={handleAddCriterion}
              onDeleteCriterion={(id) => {
                updateProject(activeProject.id, (p) => ({
                  ...p,
                  acceptanceCriteria: p.acceptanceCriteria.filter((c) => c.id !== id),
                  dependencies: p.dependencies.filter((d) => d.sourceId !== id && d.targetId !== id),
                }));
                notify(`Removed ${id}.`, 'info');
              }}
              onGenerateCriteria={(rid) => handleGenerateCriteria(rid)}
            />
          )}

          {activeView === 'impact' && (
            <ImpactGraphView
              project={activeProject}
              isAnalyzingImpact={busyTask === 'impact'}
              onCreateChangeProposal={handleCreateChangeProposal}
              onReviewChange={(cid, status) => {
                updateProject(activeProject.id, (p) => ({
                  ...p,
                  changeProposals: p.changeProposals.map((c) =>
                    c.id === cid ? { ...c, status } : c
                  ),
                }));
                notify(`Updated ${cid} to ${status}.`, 'info');
              }}
              onApplyChange={handleApplyChange}
              onRestoreVersion={handleRestoreVersion}
            />
          )}

          {activeView === 'risks' && (
            <RisksView
              project={activeProject}
              onUpdateRiskStatus={(riskId, status) =>
                updateProject(activeProject.id, (p) => ({
                  ...p,
                  risks: p.risks.map((r) => (r.id === riskId ? { ...r, status } : r)),
                }))
              }
              onAddRisk={(risk: Omit<RiskItem, 'id' | 'score' | 'isEstimate'>) => {
                const { score } = calculateRiskScore(risk.severity, risk.likelihood);
                updateProject(activeProject.id, (p) => ({
                  ...p,
                  risks: [
                    ...p.risks,
                    { ...risk, id: `RSK-${String(p.risks.length + 1).padStart(3, '0')}`, score, isEstimate: true },
                  ],
                }))
                notify('Logged new risk item.', 'success');
              }}
            />
          )}

          {activeView === 'client-review' && (
            <ClientReviewView
              project={activeProject}
              onClientDecision={(reqId, approval) => {
                handleUpdateRequirement(reqId, { clientApproval: approval });
                notify(`Simulated client marked ${reqId} as ${approval}.`, 'success');
              }}
              onSelectScenario={(sid, oid) => handleSelectScenarioOption(sid, oid, 'Simulated Client')}
              onAddComment={(message, relatedRequirementId) => {
                updateProject(activeProject.id, (p) => ({
                  ...p,
                  comments: [
                    {
                      id: `CMT-${Date.now()}`,
                      relatedRequirementId,
                      authorName: p.clientName || 'Simulated Client',
                      role: 'Simulated Client',
                      message,
                      createdAt: new Date().toISOString(),
                    },
                    ...p.comments,
                  ],
                }));
                notify('Posted simulated client comment.', 'success');
              }}
              onNotify={notify}
            />
          )}

          {activeView === 'blueprint' && (
            <BlueprintView
              project={activeProject}
              isGenerating={busyTask === 'blueprint'}
              onRegenerate={handleRegenerateBlueprint}
              onUpdateBlueprint={(patch) =>
                updateProject(activeProject.id, (p) => ({
                  ...p,
                  blueprint: p.blueprint ? { ...p.blueprint, ...patch } : null,
                }))
              }
            />
          )}

          {activeView === 'validation' && <ValidationEvalView project={activeProject} />}

          {activeView === 'exports' && <ExportsView project={activeProject} onNotify={notify} />}

          {activeView === 'settings' && (
            <SettingsView
              settings={settings}
              health={health}
              onUpdateSettings={(patch) => setSettings((s) => ({ ...s, ...patch }))}
              onResetDemos={() => {
                const fresh = resetToDemoProjects();
                setProjects(fresh);
                setSettings((s) => ({ ...s, activeProjectId: fresh[0].id }));
                notify('Reset to the 3 curated judge demo projects.', 'success');
              }}
              onClearData={() => {
                clearAllLocalData();
                const fresh = resetToDemoProjects();
                setProjects(fresh);
                setSettings({
                  aiConsentGranted: true,
                  preferDemoMode: false,
                  activeProjectId: fresh[0].id,
                });
                notify('Cleared browser data and restored fresh defaults.', 'info');
              }}
            />
          )}
        </main>
      </div>

      <CreateProjectModal
        open={showNewModal}
        onClose={() => setShowNewModal(false)}
        onCreate={handleCreateProject}
      />
      <ToastStack
        toasts={toasts}
        onDismiss={(id) => setToasts((prev) => prev.filter((t) => t.id !== id))}
      />
    </div>
  );
}
