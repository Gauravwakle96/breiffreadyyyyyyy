import React, { Suspense, lazy, useEffect, useMemo, useState } from 'react';
import {
  Bot,
  CheckSquare,
  Compass,
  Download,
  FileSearch,
  FileText,
  FolderPlus,
  GitBranch,
  Home,
  LayoutDashboard,
  Link2,
  Loader2,
  Lock,
  Menu,
  MessageSquare,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Sliders,
  Sparkles,
  User,
  X,
} from 'lucide-react';
import type {
  AcceptanceCriterion,
  AppView,
  ChangeProposal,
  CopilotMessage,
  DevelopmentTask,
  ImplementationEvidence,
  ImplementationEvidenceStatus,
  Project,
  ProjectBlueprint,
  ProjectSnapshot,
  Requirement,
  RiskItem,
  ScenarioGroup,
  TaskStatus,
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
  invalidateProofChainForRequirements,
  parseWhatsAppThread,
  verifyQuoteInSource,
} from './engine/deterministic';
import { restorePiiLocally, scrubPiiForAi } from './engine/piiShield';
import {
  answerCopilotDeterministic,
  retrieveRelevantContext,
} from './engine/context';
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
  apiAskAssistant,
  apiDeleteProject,
  apiFetchMe,
  apiFetchPublicReview,
  apiGenerateArchitecture,
  apiGenerateBlueprint,
  apiGenerateCriteria,
  apiGenerateScenarios,
  apiInferDomain,
  apiListProjects,
  apiLogout,
  apiPostPublicReviewComment,
  apiPostPublicReviewDecision,
  apiRegenerateBlueprintSection,
  apiRotateReviewToken,
  apiSaveProject,
  apiVerifyGitHubEvidence,
  fetchServerHealth,
  type AuthUser,
  type ExcelImportedUpdate,
  type ServerHealth,
} from './services/api';
import {
  AppErrorBoundary,
  ToastStack,
  type ToastMessage,
} from './components/shared/UiPrimitives';
import { OverviewView } from './components/views/OverviewView';
import { WorkspaceView } from './components/views/WorkspaceView';
import { EvidenceVaultView } from './components/views/EvidenceVaultView';
import { ScenarioSimulatorView } from './components/views/ScenarioSimulatorView';
import { AcceptanceCriteriaView } from './components/views/AcceptanceCriteriaView';
import { AuthModal } from './components/views/AuthModal';
import { RisksView } from './components/views/RisksView';
import { ClientReviewView } from './components/views/ClientReviewView';
import { BlueprintView, type RegenerableBlueprintSection } from './components/views/BlueprintView';
import { ExportsView, SettingsView } from './components/views/ExportsSettingsView';
import { UniversalIntakeModal, type UniversalProjectDraft } from './components/views/UniversalIntakeModal';
import { PrivacyView } from './components/views/PrivacyView';

const DashboardView = lazy(() =>
  import('./components/views/DashboardView').then((m) => ({ default: m.DashboardView }))
);
const ProofChainView = lazy(() =>
  import('./components/views/ProofChainView').then((m) => ({ default: m.ProofChainView }))
);
const ImpactGraphView = lazy(() =>
  import('./components/views/ImpactGraphView').then((m) => ({ default: m.ImpactGraphView }))
);
const ValidationEvalView = lazy(() =>
  import('./components/views/ValidationEvalView').then((m) => ({ default: m.ValidationEvalView }))
);
const ArchitectureView = lazy(() =>
  import('./components/views/ArchitectureView').then((m) => ({ default: m.ArchitectureView }))
);
const CopilotView = lazy(() =>
  import('./components/views/CopilotView').then((m) => ({ default: m.CopilotView }))
);

const NAV_GROUPS: Array<{
  title: string;
  items: Array<{ id: AppView; label: string; icon: React.ComponentType<{ className?: string }> }>;
}> = [
  {
    title: 'Overview',
    items: [
      { id: 'overview', label: 'Home', icon: Home },
      { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
      { id: 'copilot', label: 'Project Copilot', icon: Bot },
    ],
  },
  {
    title: 'Specification',
    items: [
      { id: 'workspace', label: 'Requirements', icon: FileText },
      { id: 'evidence', label: 'Evidence Vault', icon: FileSearch },
      { id: 'scenarios', label: 'Scenarios', icon: Sliders },
      { id: 'criteria', label: 'Testability', icon: CheckSquare },
      { id: 'architecture', label: 'Domain & Arch', icon: Compass },
    ],
  },
  {
    title: 'Control',
    items: [
      { id: 'proofchain', label: 'ProofChain', icon: Link2 },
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
      { id: 'privacy', label: 'Privacy & Trust', icon: Lock },
      { id: 'settings', label: 'Settings', icon: Settings },
    ],
  },
];

const BRIEF_MODE_VIEWS = new Set<AppView>(['overview', 'workspace', 'client-review', 'blueprint', 'exports']);

function snapshotOf(p: Project): ProjectSnapshot {
  return {
    requirements: JSON.parse(JSON.stringify(p.requirements)),
    scenarioGroups: JSON.parse(JSON.stringify(p.scenarioGroups)),
    acceptanceCriteria: JSON.parse(JSON.stringify(p.acceptanceCriteria)),
    risks: JSON.parse(JSON.stringify(p.risks)),
    dependencies: JSON.parse(JSON.stringify(p.dependencies)),
    tasks: JSON.parse(JSON.stringify(p.tasks || [])),
    implementationEvidence: JSON.parse(JSON.stringify(p.implementationEvidence || [])),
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

function appendVersion(versions: Project['versions'], entry: Project['versions'][number]) {
  return [...versions, entry].slice(-25);
}

export default function App() {
  const [projects, setProjects] = useState<Project[]>(() => loadProjects());
  const [settings, setSettings] = useState<AppSettings>(() => loadSettings());
  const [activeView, setActiveView] = useState<AppView>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [showNewModal, setShowNewModal] = useState(false);
  const [health, setHealth] = useState<ServerHealth>({
    ok: false,
    geminiConfigured: false,
    model: 'gemini-helium',
  });
  const [busyTask, setBusyTask] = useState<string | null>(null);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [authUser, setAuthUser] = useState<AuthUser | null>(null);
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [publicReviewToken, setPublicReviewToken] = useState<string | null>(null);
  const [busySection, setBusySection] = useState<string | null>(null);
  const [workspaceMode, setWorkspaceMode] = useState<'brief' | 'proofchain'>('proofchain');
  const [verifyingEvidenceId, setVerifyingEvidenceId] = useState<string | null>(null);

  const notify = (text: string, tone: ToastMessage['tone'] = 'info') => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev.slice(-3), { id, text, tone }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  };

  // Persist ONLY local/guest projects in localStorage so private server-synced account projects never leak on shared browsers
  useEffect(() => {
    if (!authUser) {
      saveProjects(projects);
    }
  }, [projects, authUser]);

  useEffect(() => {
    saveSettings(settings);
  }, [settings]);

  // Fetch server health, restore HttpOnly cookie session, & check ?review=<token> link
  useEffect(() => {
    fetchServerHealth().then(setHealth);

    // Restore persisted cookie session automatically on refresh
    apiFetchMe()
      .then(async (data) => {
        if (data?.user) {
          setAuthUser(data.user);
          const { projects: serverProjects } = await apiListProjects().catch(() => ({ projects: [] as Project[] }));
          if (serverProjects.length > 0) {
            setProjects((prev) => {
              const serverIds = new Set(serverProjects.map((sp) => sp.id));
              return [...serverProjects, ...prev.filter((lp) => lp.isDemo && !serverIds.has(lp.id))];
            });
          }
        }
      })
      .catch(() => {});

    const params = new URLSearchParams(window.location.search);
    const reviewToken = params.get('review');
    if (reviewToken) {
      apiFetchPublicReview(reviewToken)
        .then(({ project: pub }) => {
          setPublicReviewToken(reviewToken);
          const hydrated: Project = {
            id: pub.id,
            name: pub.name,
            category: pub.category,
            clientName: pub.clientName,
            description: pub.description,
            expectedDeadline: 'Shared Review Link',
            budgetRange: 'Shared Review Link',
            preferredTech: 'Shared Review Link',
            complexity: 'Medium',
            originalRequest: pub.originalRequest,
            reviewToken: pub.reviewToken,
            isDemo: false,
            analysisSource: 'deterministic-demo',
            lastAnalyzedAt: pub.updatedAt,
            currentVersion: pub.currentVersion,
            requirements: pub.requirements,
            scenarioGroups: pub.scenarioGroups,
            acceptanceCriteria: [],
            risks: [],
            dependencies: [],
            tasks: [],
            implementationEvidence: [],
            changeProposals: [],
            decisions: [],
            comments: pub.comments,
            blueprint: null,
            versions: [],
            createdAt: pub.updatedAt,
            updatedAt: pub.updatedAt,
          };
          setProjects((prev) => (prev.some((p) => p.id === hydrated.id) ? prev.map((p) => (p.id === hydrated.id ? { ...p, ...hydrated } : p)) : [hydrated, ...prev]));
          setSettings((s) => ({ ...s, activeProjectId: hydrated.id }));
          setActiveView('client-review');
          notify(`Loaded live shared review link for "${pub.name}".`, 'info');
        })
        .catch(() => {
          const matched = projects.find((p) => p.reviewToken === reviewToken);
          if (matched) {
            setSettings((s) => ({ ...s, activeProjectId: matched.id }));
            setActiveView('client-review');
          }
        });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const activeProject = useMemo(() => {
    return projects.find((p) => p.id === settings.activeProjectId) || projects[0] || null;
  }, [projects, settings.activeProjectId]);

  useEffect(() => {
    if (projects.length > 0) {
      if (!settings.activeProjectId || !projects.some((p) => p.id === settings.activeProjectId)) {
        setSettings((s) => ({ ...s, activeProjectId: projects[0].id }));
      }
    } else if (settings.activeProjectId) {
      setSettings((s) => ({ ...s, activeProjectId: null }));
    }
  }, [projects, settings.activeProjectId]);

  const updateProject = (id: string, updater: (p: Project) => Project) => {
    setProjects((prev) =>
      prev.map((p) => {
        if (p.id !== id) return p;
        const next = { ...updater(p), updatedAt: new Date().toISOString() };
        if (authUser && !next.isDemo) {
          apiSaveProject(next)
            .then(({ project: saved }) => {
              if (saved.reviewToken !== next.reviewToken) {
                setProjects((curr) => curr.map((item) => (item.id === saved.id ? { ...item, reviewToken: saved.reviewToken } : item)));
              }
            })
            .catch((err) => {
              notify(err instanceof Error ? `Server sync failed: ${err.message}` : 'Server sync failed.', 'error');
            });
        }
        return next;
      })
    );
  };

  const handleAuthenticated = async (user: AuthUser) => {
    setAuthUser(user);
    try {
      const { projects: serverProjects } = await apiListProjects();
      if (serverProjects.length > 0) {
        setProjects((prev) => {
          const serverIds = new Set(serverProjects.map((sp) => sp.id));
          return [...serverProjects, ...prev.filter((lp) => !serverIds.has(lp.id))];
        });
        setSettings((s) => ({ ...s, activeProjectId: serverProjects[0].id }));
      }
      notify(`Signed in as ${user.displayName} (${serverProjects.length} server project(s)).`, 'success');
    } catch {
      notify(`Signed in as ${user.displayName}.`, 'success');
    }
  };

  const handleSignOut = async () => {
    await apiLogout().catch(() => {});
    setAuthUser(null);
    const localOnly = loadProjects();
    setProjects(localOnly);
    setSettings((s) => ({ ...s, activeProjectId: localOnly[0]?.id || 'proj-transit-demo' }));
    notify('Signed out and cleared account projects from memory.', 'info');
  };

  const handleImportCurrentToServer = async () => {
    if (!authUser || !activeProject) return;
    const copy: Project = {
      ...JSON.parse(JSON.stringify(activeProject)),
      id: activeProject.isDemo ? `proj-${Date.now()}` : activeProject.id,
      name: activeProject.isDemo ? `${activeProject.name} (Account Copy)` : activeProject.name,
      reviewToken: activeProject.reviewToken,
      isDemo: false,
    };
    try {
      const { project: saved } = await apiSaveProject(copy);
      setProjects((prev) => [saved, ...prev.filter((p) => p.id !== saved.id)]);
      setSettings((s) => ({ ...s, activeProjectId: saved.id }));
      notify(`Saved "${saved.name}" to your server account.`, 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to save project to server.', 'error');
    }
  };

  const handleRotateReviewToken = async () => {
    if (!authUser || !activeProject || activeProject.isDemo) return;
    try {
      const res = await apiRotateReviewToken(activeProject.id);
      setProjects((prev) =>
        prev.map((p) => (p.id === activeProject.id ? { ...p, reviewToken: res.reviewToken } : p))
      );
      notify('Rotated client review link — previous share URL is now invalidated.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to rotate review link.', 'error');
    }
  };

  const selectProject = (id: string) => {
    setSettings((s) => ({ ...s, activeProjectId: id }));
  };

  const navigate = (view: AppView) => {
    setActiveView(view);
    setMobileMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  /* ── Universal Project Creation (with uploaded docs & customer mode) ── */
  const handleCreateProject = (draft: UniversalProjectDraft) => {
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
      tasks: [],
      implementationEvidence: [],
      changeProposals: [],
      decisions: [],
      comments: [],
      intake: {
        problemStatement: draft.problemStatement,
        targetCustomers: draft.targetCustomers,
        expectedOutcomes: draft.expectedOutcomes,
        referenceLinks: draft.referenceLinks,
        mode: 'customer',
      },
      documents: draft.documents,
      clientThreads: (() => {
        const parsed = parseWhatsAppThread(draft.originalRequest);
        return parsed.length >= 2 ? parsed : undefined;
      })(),
      copilotHistory: [],
      blueprintApprovedSections: [],
      blueprint: {
        ...analyzed.blueprint,
        overview: `${draft.name} — Initial deterministic pass generated on creation. Click "Analyze with Gemini" to include uploaded documents and deeper extraction.`,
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
        reason: `Initial deterministic scan (${draft.documents.length} uploaded doc(s) attached).`,
        snapshot: snapshotOf(created),
        createdAt: now,
      },
    ];
    setProjects((prev) => [created, ...prev]);
    setSettings((s) => ({ ...s, activeProjectId: created.id }));
    setShowNewModal(false);
    setActiveView('workspace');
    if (authUser) {
      apiSaveProject(created)
        .then(({ project: saved }) => {
          setProjects((prev) => prev.map((p) => (p.id === saved.id ? saved : p)));
        })
        .catch(() => {});
    }
    notify(
      draft.documents.length > 0
        ? `Created "${created.name}" with ${draft.documents.length} parsed source doc(s)!`
        : `Created "${created.name}" with initial deterministic scan.`,
      'success'
    );
  };

  const handleQuickCreateProject = (draft: { name: string; originalRequest: string }) => {
    handleCreateProject({
      name: draft.name,
      category: 'Client Brief',
      clientName: 'Client',
      description: draft.originalRequest.slice(0, 140),
      problemStatement: '',
      targetCustomers: '',
      expectedOutcomes: '',
      expectedDeadline: 'To be confirmed',
      budgetRange: 'To be confirmed',
      preferredTech: 'To be confirmed',
      complexity: 'Medium',
      originalRequest: draft.originalRequest,
      referenceLinks: [],
      documents: [],
    });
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
    const target = projects.find((p) => p.id === id);
    if (authUser && target && !target.isDemo) {
      apiDeleteProject(id).catch(() => {});
    }
    const remaining = projects.filter((p) => p.id !== id);
    setProjects(remaining);
    if (settings.activeProjectId === id) {
      setSettings((s) => ({ ...s, activeProjectId: remaining[0].id }));
    }
    notify('Project deleted.', 'info');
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
            versions: appendVersion(p.versions, entry),
          };
        });
        notify('Deterministic Demo Analysis complete (clearly labeled local rules).', 'success');
        return;
      }

      const { contextText } = retrieveRelevantContext(activeProject, activeProject.originalRequest);
      const reqScrub = scrubPiiForAi(activeProject.originalRequest);
      const ctxScrub = scrubPiiForAi(contextText, reqScrub.map);
      const rawApiRes = await apiAnalyzeRequest(activeProject.name, reqScrub.maskedText, ctxScrub.maskedText);
      const apiRes = restorePiiLocally(rawApiRes, ctxScrub.map);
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
          versions: appendVersion(p.versions, entry),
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
        versions: appendVersion(p.versions, entry),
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
        const reqScrub = scrubPiiForAi(activeProject.originalRequest);
        const maskedReq = restorePiiLocally(req, reqScrub.map);
        const maskedReqObj = {
          ...maskedReq,
          title: scrubPiiForAi(req.title, reqScrub.map).maskedText,
          description: scrubPiiForAi(req.description, reqScrub.map).maskedText,
        };
        const rawRes = await apiGenerateScenarios(reqScrub.maskedText, maskedReqObj);
        const res = restorePiiLocally(rawRes, reqScrub.map);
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
      const reqScrub = scrubPiiForAi(activeProject.originalRequest);
      const rawRes = await apiGenerateCriteria(reqScrub.maskedText, {
        ...req,
        title: scrubPiiForAi(req.title, reqScrub.map).maskedText,
        description: scrubPiiForAi(req.description, reqScrub.map).maskedText,
      });
      const res = restorePiiLocally(rawRes, reqScrub.map);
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
        const s1 = scrubPiiForAi(target.description);
        const s2 = scrubPiiForAi(input.afterText, s1.map);
        const rawRes = await apiAnalyzeImpact({
          beforeText: s1.maskedText,
          afterText: s2.maskedText,
          targetTitle: scrubPiiForAi(target.title, s2.map).maskedText,
          relatedTitles: activeProject.requirements
            .filter((r) => graphImpact.impactedRequirementIds.includes(r.id))
            .map((r) => `${r.id}: ${scrubPiiForAi(r.title, s2.map).maskedText}`),
        });
        const res = restorePiiLocally(rawRes, s2.map);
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
    let invalidatedCounts = { tasks: 0, evidence: 0, criteria: 0 };
    updateProject(activeProject.id, (p) => {
      const chg = p.changeProposals.find((c) => c.id === changeId);
      if (!chg) return p;
      const { nextNum, entry } = makeVersion(p, `Applied ${chg.id}`, chg.title);
      const impactedReqIds = chg.impactedRequirementIds.length > 0
        ? chg.impactedRequirementIds
        : chg.targetRequirementId
        ? [chg.targetRequirementId]
        : [];
      const inv = invalidateProofChainForRequirements(
        impactedReqIds,
        p.acceptanceCriteria,
        p.tasks || [],
        p.implementationEvidence || []
      );
      invalidatedCounts = {
        tasks: inv.impactedTaskIds.length,
        evidence: inv.impactedEvidenceIds.length,
        criteria: inv.impactedCriterionIds.length,
      };
      return {
        ...p,
        currentVersion: nextNum,
        requirements: p.requirements.map((r) =>
          r.id === chg.targetRequirementId
            ? { ...r, description: chg.afterText, statusReason: `Updated by ${chg.id} (v${nextNum}). Linked downstream proofs require re-verification.` }
            : r
        ),
        acceptanceCriteria: inv.nextCriteria,
        tasks: inv.nextTasks,
        implementationEvidence: inv.nextEvidence,
        changeProposals: p.changeProposals.map((c) =>
          c.id === changeId
            ? {
                ...c,
                status: 'Applied',
                impactedTaskIds: inv.impactedTaskIds,
                impactedEvidenceIds: inv.impactedEvidenceIds,
                impactedCriterionIds: inv.impactedCriterionIds,
              }
            : c
        ),
        decisions: [
          {
            id: `DEC-${Date.now()}`,
            relatedEntityId: chg.id,
            entityType: 'change',
            decision: `Applied ${chg.id}: ${chg.title}`,
            explanation: `Invalidated ${inv.impactedTaskIds.length} task(s), ${inv.impactedEvidenceIds.length} evidence item(s), and reset ${inv.impactedCriterionIds.length} criterion test(s).`,
            actor: 'Builder',
            createdAt: new Date().toISOString(),
          },
          ...p.decisions,
        ],
        versions: appendVersion(p.versions, entry),
      };
    });
    notify(
      invalidatedCounts.tasks > 0 || invalidatedCounts.evidence > 0
        ? `Applied ${changeId}: marked ${invalidatedCounts.tasks} task(s) & ${invalidatedCounts.evidence} evidence item(s) Outdated and reset ${invalidatedCounts.criteria} test(s).`
        : `Applied ${changeId} and saved new baseline version.`,
      'success'
    );
  };

  /* ── ProofChain Task & Implementation Evidence Handlers ── */
  const handleAddTask = (draft: Omit<DevelopmentTask, 'id' | 'updatedAt'>) => {
    updateProject(activeProject.id, (p) => {
      const existing = p.tasks || [];
      const nextTask: DevelopmentTask = {
        ...draft,
        id: `TSK-${String(existing.length + 1).padStart(3, '0')}`,
        updatedAt: new Date().toISOString(),
      };
      const nextTasks = [...existing, nextTask];
      return {
        ...p,
        tasks: nextTasks,
        dependencies: buildDefaultDependencies(
          p.requirements,
          p.acceptanceCriteria,
          p.risks,
          nextTasks,
          p.implementationEvidence || []
        ),
      };
    });
    notify('Added development task to ProofChain.', 'success');
  };

  const handleUpdateTaskStatus = (taskId: string, status: TaskStatus) => {
    updateProject(activeProject.id, (p) => ({
      ...p,
      tasks: (p.tasks || []).map((t) =>
        t.id === taskId ? { ...t, status, updatedAt: new Date().toISOString() } : t
      ),
    }));
  };

  const handleDeleteTask = (taskId: string) => {
    updateProject(activeProject.id, (p) => {
      const nextTasks = (p.tasks || []).filter((t) => t.id !== taskId);
      return {
        ...p,
        tasks: nextTasks,
        dependencies: buildDefaultDependencies(
          p.requirements,
          p.acceptanceCriteria,
          p.risks,
          nextTasks,
          p.implementationEvidence || []
        ),
      };
    });
    notify(`Removed task ${taskId}.`, 'info');
  };

  const handleAddEvidence = (draft: Omit<ImplementationEvidence, 'id' | 'submittedAt'>) => {
    updateProject(activeProject.id, (p) => {
      const existing = p.implementationEvidence || [];
      const nextEv: ImplementationEvidence = {
        ...draft,
        id: `EVD-${String(existing.length + 1).padStart(3, '0')}`,
        submittedAt: new Date().toISOString(),
      };
      const nextEvidence = [...existing, nextEv];
      return {
        ...p,
        implementationEvidence: nextEvidence,
        dependencies: buildDefaultDependencies(
          p.requirements,
          p.acceptanceCriteria,
          p.risks,
          p.tasks || [],
          nextEvidence
        ),
      };
    });
    notify('Attached implementation evidence for review.', 'success');
  };

  const handleUpdateEvidenceStatus = (evidenceId: string, status: ImplementationEvidenceStatus) => {
    updateProject(activeProject.id, (p) => ({
      ...p,
      implementationEvidence: (p.implementationEvidence || []).map((e) =>
        e.id === evidenceId ? { ...e, status } : e
      ),
    }));
  };

  const handleVerifyGitHubEvidence = async (evidenceId: string) => {
    if (!activeProject) return;
    const ev = (activeProject.implementationEvidence || []).find((e) => e.id === evidenceId);
    if (!ev) return;
    const linkedReq = activeProject.requirements.find((r) => r.id === ev.requirementId);
    setVerifyingEvidenceId(evidenceId);
    try {
      const { verification } = await apiVerifyGitHubEvidence({
        url: ev.reference.trim(),
        requirementTitle: linkedReq?.title,
        requirementDescription: linkedReq?.description,
      });
      updateProject(activeProject.id, (p) => ({
        ...p,
        implementationEvidence: (p.implementationEvidence || []).map((item) =>
          item.id === evidenceId ? { ...item, githubVerification: verification } : item
        ),
      }));
      notify(
        `GitHub verified (${verification.repo} · ${verification.relevanceStatus} ${verification.relevanceScore}%).`,
        verification.relevanceStatus === 'Aligned' ? 'success' : 'info'
      );
    } catch (err) {
      notify(err instanceof Error ? err.message : 'GitHub verification failed.', 'error');
    } finally {
      setVerifyingEvidenceId(null);
    }
  };

  const handleDeleteEvidence = (evidenceId: string) => {
    updateProject(activeProject.id, (p) => {
      const nextEvidence = (p.implementationEvidence || []).filter((e) => e.id !== evidenceId);
      return {
        ...p,
        implementationEvidence: nextEvidence,
        dependencies: buildDefaultDependencies(
          p.requirements,
          p.acceptanceCriteria,
          p.risks,
          p.tasks || [],
          nextEvidence
        ),
      };
    });
    notify(`Removed evidence ${evidenceId}.`, 'info');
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
        tasks: JSON.parse(JSON.stringify(target.snapshot.tasks || [])),
        implementationEvidence: JSON.parse(JSON.stringify(target.snapshot.implementationEvidence || [])),
        blueprint: target.snapshot.blueprint ? JSON.parse(JSON.stringify(target.snapshot.blueprint)) : null,
        versions: appendVersion(p.versions, entry),
      };
    });
    notify(`Restored snapshot from v${versionNumber}.`, 'success');
  };

  const handleImportExcelUpdates = (updates: ExcelImportedUpdate[]) => {
    if (!activeProject || updates.length === 0) return;
    const updateById = new Map(updates.map((u) => [u.requirementId, u]));
    const now = new Date().toISOString();
    updateProject(activeProject.id, (p) => {
      const { nextNum, entry } = makeVersion(
        p,
        'Client Excel Sign-Off Imported',
        `Imported ${updates.length} client review update(s) via .xlsx round-trip.`
      );
      const nextReqs = p.requirements.map((r) => {
        const up = updateById.get(r.id);
        if (!up) return r;
        const confirmedFromApproval =
          up.approval === 'Approved' && r.status === 'Needs Clarification' ? 'Confirmed' : r.status;
        return {
          ...r,
          clientApproval: up.approval,
          status: confirmedFromApproval,
          notes: up.comment ? `${r.notes ? `${r.notes}\n` : ''}[Excel Reply] ${up.comment}` : r.notes,
        };
      });
      const newComments = updates
        .filter((u) => Boolean(u.comment))
        .map((u, idx) => ({
          id: `CMT-XLSX-${Date.now()}-${idx}`,
          relatedRequirementId: u.requirementId,
          authorName: p.clientName || 'Client (Excel)',
          role: 'Simulated Client' as const,
          message: u.comment!,
          createdAt: now,
        }));
      const newDecisions = updates.map((u, idx) => ({
        id: `DEC-XLSX-${Date.now()}-${idx}`,
        relatedEntityId: u.requirementId,
        entityType: 'client_review' as const,
        decision: `Excel Import: ${u.approval}`,
        explanation: u.comment ? `Client reply: ${u.comment}` : 'Updated via validated Excel round-trip import.',
        actor: 'Simulated Client' as const,
        createdAt: now,
      }));
      return {
        ...p,
        currentVersion: nextNum,
        requirements: nextReqs,
        comments: [...newComments, ...p.comments],
        decisions: [...newDecisions, ...p.decisions],
        versions: appendVersion(p.versions, entry),
      };
    });
    notify(`Imported ${updates.length} validated client update(s) from Excel and saved a new baseline version.`, 'success');
  };

  /* ── Blueprint Regeneration ── */
  const handleRegenerateBlueprint = async (mode: 'gemini' | 'deterministic') => {
    setBusyTask('blueprint');
    try {
      if (mode === 'gemini' && settings.aiConsentGranted && !settings.preferDemoMode) {
        const s = scrubPiiForAi(activeProject.originalRequest);
        const maskedProject: Project = {
          ...activeProject,
          originalRequest: s.maskedText,
          description: scrubPiiForAi(activeProject.description, s.map).maskedText,
          requirements: activeProject.requirements.map((r) => ({
            ...r,
            description: scrubPiiForAi(r.description, s.map).maskedText,
            evidenceQuote: scrubPiiForAi(r.evidenceQuote, s.map).maskedText,
          })),
        };
        const rawRes = await apiGenerateBlueprint(maskedProject);
        const res = restorePiiLocally(rawRes, s.map);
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

  /* ── BuildSignal 2.0 Domain, Architecture, Copilot & Section Regen ── */
  const handleInferDomain = async (userCorrectedDomain?: string) => {
    if (!activeProject) return;
    setBusyTask('domain');
    try {
      const { contextText } = retrieveRelevantContext(activeProject, userCorrectedDomain || activeProject.originalRequest);
      const s1 = scrubPiiForAi(activeProject.originalRequest);
      const s2 = scrubPiiForAi(contextText, s1.map);
      const rawRes = await apiInferDomain({
        projectName: activeProject.name,
        description: scrubPiiForAi(activeProject.description, s2.map).maskedText,
        originalRequest: s1.maskedText,
        projectContext: s2.maskedText,
        userCorrectedDomain,
      });
      const res = restorePiiLocally(rawRes, s2.map);
      updateProject(activeProject.id, (p) => ({
        ...p,
        category: res.domain,
        domainIntel: {
          industry: res.industry,
          domain: res.domain,
          projectCategory: res.projectCategory,
          stakeholders: res.stakeholders,
          userRoles: res.userRoles,
          businessObjectives: res.businessObjectives,
          operationalConstraints: res.operationalConstraints,
          likelyWorkflows: res.likelyWorkflows,
          domainRisks: res.domainRisks,
          technicalRecommendations: res.technicalRecommendations,
          confidence: res.confidence,
          userCorrected: Boolean(userCorrectedDomain),
          source: 'gemini',
          updatedAt: new Date().toISOString(),
        },
      }));
      notify(
        userCorrectedDomain
          ? `Domain updated to "${res.domain}" and re-analyzed.`
          : `Detected domain: ${res.industry} — ${res.domain}.`,
        'success'
      );
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Domain inference failed.', 'error');
    } finally {
      setBusyTask(null);
    }
  };

  const handleGenerateArchitecture = async () => {
    if (!activeProject) return;
    setBusyTask('architecture');
    try {
      const { contextText } = retrieveRelevantContext(activeProject, activeProject.name);
      const s = scrubPiiForAi(contextText);
      const rawRes = await apiGenerateArchitecture({
        projectName: activeProject.name,
        projectContext: s.maskedText,
        preferredTech: activeProject.preferredTech,
      });
      const res = restorePiiLocally(rawRes, s.map);
      updateProject(activeProject.id, (p) => ({
        ...p,
        architecture: {
          overview: res.overview,
          recommendedStack: res.recommendedStack,
          options: res.options,
          databaseEntities: res.databaseEntities,
          apiBoundaries: res.apiBoundaries,
          scalabilityNotes: res.scalabilityNotes,
          securityNotes: res.securityNotes,
          generatedAt: new Date().toISOString(),
          source: 'gemini',
          modelLabel: res.model,
        },
      }));
      notify('Architecture options generated from live project context.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Architecture generation failed.', 'error');
    } finally {
      setBusyTask(null);
    }
  };

  const handleAskCopilot = async (question: string, mode: 'gemini' | 'local') => {
    if (!activeProject) return;
    const userMsg: CopilotMessage = {
      id: `COP-U-${Date.now()}`,
      role: 'user',
      content: question,
      citedIds: [],
      suggestedNextActions: [],
      createdAt: new Date().toISOString(),
      source: 'user',
    };
    updateProject(activeProject.id, (p) => ({
      ...p,
      copilotHistory: [...(p.copilotHistory || []), userMsg],
    }));

    setBusyTask('copilot');
    try {
      if (mode === 'local' || !settings.aiConsentGranted || settings.preferDemoMode) {
        const local = answerCopilotDeterministic(activeProject, question);
        const reply: CopilotMessage = {
          id: `COP-A-${Date.now()}`,
          role: 'assistant',
          content: local.answer,
          citedIds: local.citedIds,
          suggestedNextActions: local.suggestedNextActions,
          createdAt: new Date().toISOString(),
          source: 'deterministic-local',
        };
        updateProject(activeProject.id, (p) => ({
          ...p,
          copilotHistory: [...(p.copilotHistory || []), reply],
        }));
        return;
      }

      const { contextText } = retrieveRelevantContext(activeProject, question, 7500);
      const s1 = scrubPiiForAi(question);
      const s2 = scrubPiiForAi(contextText, s1.map);
      const rawRes = await apiAskAssistant({
        projectName: activeProject.name,
        question: s1.maskedText,
        projectContext: s2.maskedText,
      });
      const res = restorePiiLocally(rawRes, s2.map);
      const reply: CopilotMessage = {
        id: `COP-A-${Date.now()}`,
        role: 'assistant',
        content: res.answer,
        citedIds: res.citedIds,
        suggestedNextActions: res.suggestedNextActions,
        createdAt: new Date().toISOString(),
        source: 'gemini',
      };
      updateProject(activeProject.id, (p) => ({
        ...p,
        copilotHistory: [...(p.copilotHistory || []), reply],
      }));
    } catch (err) {
      const local = answerCopilotDeterministic(activeProject, question);
      const fallbackReply: CopilotMessage = {
        id: `COP-A-${Date.now()}`,
        role: 'assistant',
        content: `Gemini error (${err instanceof Error ? err.message : 'unavailable'}). Showing honest deterministic local lookup instead:\n\n${local.answer}`,
        citedIds: local.citedIds,
        suggestedNextActions: local.suggestedNextActions,
        createdAt: new Date().toISOString(),
        source: 'deterministic-local',
      };
      updateProject(activeProject.id, (p) => ({
        ...p,
        copilotHistory: [...(p.copilotHistory || []), fallbackReply],
      }));
    } finally {
      setBusyTask(null);
    }
  };

  const handleRegenerateBlueprintSection = async (section: RegenerableBlueprintSection) => {
    if (!activeProject || !activeProject.blueprint) return;
    if ((activeProject.blueprintApprovedSections || []).includes(section)) {
      notify(`Unlock "${section}" before regenerating.`, 'info');
      return;
    }
    setBusySection(section);
    try {
      const { contextText } = retrieveRelevantContext(activeProject, section);
      const s = scrubPiiForAi(contextText);
      const rawRes = await apiRegenerateBlueprintSection({
        projectName: activeProject.name,
        section,
        projectContext: s.maskedText,
      });
      const res = restorePiiLocally(rawRes, s.map);
      updateProject(activeProject.id, (p) => {
        if (!p.blueprint) return p;
        const nextBp: ProjectBlueprint = { ...p.blueprint, generatedAt: new Date().toISOString() };
        if (section === 'overview' && res.textValue) nextBp.overview = res.textValue;
        else if (section === 'businessObjective' && res.textValue) nextBp.businessObjective = res.textValue;
        else if (Array.isArray(res.listValue)) {
          (nextBp as unknown as Record<string, unknown>)[section] = res.listValue;
        }
        return { ...p, blueprint: nextBp };
      });
      notify(`Regenerated "${section}" section via Gemini.`, 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Section regeneration failed.', 'error');
    } finally {
      setBusySection(null);
    }
  };

  const activeReadiness = useMemo(() => {
    if (!activeProject) {
      return {
        overallScore: 0,
        band: 'Low' as const,
        totalRequirements: 0,
        confirmedCount: 0,
        needsClarificationCount: 0,
        missingCount: 0,
        conflictingCount: 0,
        assumedCount: 0,
        proposedCount: 0,
        verifiedQuotesCount: 0,
        unverifiedQuotesCount: 0,
        criteriaCoveragePct: 0,
        testableCount: 0,
        untestableCount: 0,
        openCriticalRisks: 0,
        pendingChanges: 0,
        pendingDecisions: 0,
        formulaComponents: [],
        blockers: ['No active project selected. Create your first project to start.'],
      };
    }
    return calculateReadiness(activeProject);
  }, [activeProject]);

  const currentNavLabel =
    NAV_GROUPS.flatMap((g) => g.items).find((i) => i.id === activeView)?.label || 'Home';

  const visibleNavGroups = useMemo(() => {
    if (workspaceMode === 'proofchain') return NAV_GROUPS;
    return NAV_GROUPS.map((group) => ({
      ...group,
      items: group.items.filter((item) => BRIEF_MODE_VIEWS.has(item.id)),
    })).filter((group) => group.items.length > 0);
  }, [workspaceMode]);

  const SidebarContent = (
    <div className="flex flex-col h-full glass-sidebar">
      <div className="h-14 px-4 flex items-center justify-between border-b border-[#E6E2DA]/80 shrink-0">
        <button
          type="button"
          onClick={() => navigate('overview')}
          className="inline-flex items-center gap-3 font-display text-base font-extrabold tracking-tight text-[#0F0E0D] hover:opacity-90 transition-opacity whitespace-nowrap"
        >
          <span className="w-8 h-8 rounded-xl bg-gradient-to-tr from-[#0F0E0D] via-[#262422] to-[#DF691B] text-white inline-flex items-center justify-center shadow-md ring-1 ring-black/10">
            <Sparkles className="w-4 h-4 text-[#F4A236]" />
          </span>
          <div className="flex flex-col text-left">
            <span className="text-sm font-extrabold tracking-tight text-[#0F0E0D] leading-none">BuildSignal</span>
            <span className="text-[10px] font-mono font-medium text-[#767169] tracking-wider mt-0.5">ProofChain 2.0</span>
          </div>
        </button>
        <button
          type="button"
          onClick={() => setSidebarCollapsed(true)}
          className="hidden lg:flex p-1.5 rounded-lg text-[#767169] hover:text-[#0F0E0D] hover:bg-black/5 transition-colors"
          title="Collapse sidebar"
          aria-label="Collapse sidebar"
        >
          <PanelLeftClose className="w-4 h-4" />
        </button>
      </div>

      {/* Mode Switcher */}
      <div className="px-3 pt-3 pb-2 border-b border-[#E6E2DA]/75 bg-[#F8F7F3]/40">
        <div
          role="group"
          aria-label="Workspace detail mode"
          className="grid grid-cols-2 gap-1 rounded-xl border border-[#DCD6CC] bg-[#FFFFFF] p-0.5 text-[11px] font-semibold"
        >
          <button
            type="button"
            onClick={() => {
              setWorkspaceMode('brief');
              if (!BRIEF_MODE_VIEWS.has(activeView)) setActiveView('overview');
            }}
            className={`rounded-lg py-1.5 transition-colors ${
              workspaceMode === 'brief' ? 'bg-[#0F0E0D] text-white' : 'text-[#4F4B45] hover:text-[#0F0E0D]'
            }`}
          >
            Brief (5)
          </button>
          <button
            type="button"
            onClick={() => setWorkspaceMode('proofchain')}
            className={`rounded-lg py-1.5 transition-colors ${
              workspaceMode === 'proofchain' ? 'bg-[#0F0E0D] text-white' : 'text-[#4F4B45] hover:text-[#0F0E0D]'
            }`}
          >
            ProofChain (All)
          </button>
        </div>
      </div>

      {/* Active Project Selector */}
      <div className="p-3 border-b border-[#E6E2DA]/75 bg-[#F8F7F3]/60">
        <div className="flex items-center justify-between px-1 mb-1.5">
          <label className="text-[11px] font-semibold text-[#4F4B45]">Active Project</label>
          <span className="text-[10px] font-bold tracking-wide text-[#0F0E0D]">
            {activeProject ? (activeProject.isDemo ? 'DEMO' : 'CUSTOMER') : 'EMPTY'}
          </span>
        </div>
        {projects.length > 0 && activeProject ? (
          <>
            <select
              aria-label="Select active project"
              value={activeProject.id}
              onChange={(e) => selectProject(e.target.value)}
              className="w-full px-2.5 py-1.5 text-xs font-semibold bg-white border border-[#DCD6CC] rounded-xl text-[#0F0E0D] shadow-[inset_0_1px_0_rgba(255,255,255,0.95),0_2px_8px_-4px_rgba(15,14,13,0.08)]"
            >
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
            <div className="mt-2.5 px-1 flex items-center justify-between text-[11px] font-mono font-semibold text-[#4F4B45] tabular-nums">
              <span>Readiness {activeReadiness.overallScore}/100</span>
              <span>v{activeProject.currentVersion}</span>
            </div>
            <div className="mt-1.5 mx-1 h-1.5 rounded-full progress-gloss-track overflow-hidden">
              <div
                className="h-full w-full progress-bar-fill rounded-full bg-gradient-to-r from-[#DF691B] to-[#F4A236]"
                style={{ transform: `scaleX(${Math.max(0.04, activeReadiness.overallScore / 100)})` }}
              />
            </div>
          </>
        ) : (
          <button
            type="button"
            onClick={() => setShowNewModal(true)}
            className="w-full mt-1 px-3 py-2 text-xs font-bold text-center text-[#DF691B] bg-white border border-dashed border-[#DF691B]/40 rounded-xl hover:bg-[#DF691B]/5 transition-colors"
          >
            + Create First Project
          </button>
        )}
      </div>

      {/* Navigation Groups */}
      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5" aria-label="Main navigation">
        {visibleNavGroups.map((group) => (
          <div key={group.title}>
            <p className="px-2.5 mb-1.5 text-[10px] font-bold uppercase tracking-wider text-[#767169]">{group.title}</p>
            <div className="space-y-0.5">
              {group.items.map((item) => {
                const Icon = item.icon;
                const active = activeView === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => navigate(item.id)}
                    className={`w-full flex items-center gap-2.5 px-2.5 py-2 text-xs font-semibold rounded-xl transition-all duration-150 whitespace-nowrap ${
                      active
                        ? 'nav-item-gloss text-white'
                        : 'text-[#4F4B45] border border-transparent hover:bg-black/[0.04] hover:text-[#0F0E0D] hover:translate-x-0.5'
                    }`}
                  >
                    <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-[#F4A236]' : 'text-[#767169]'}`} />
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
    <div className="relative min-h-screen bg-transparent text-[#0F0E0D] flex">
      {/* Ambient Refractive Light Layer */}
      <div className="ambient-canvas no-print" aria-hidden="true">
        <div className="ambient-orb ambient-orb-emerald" />
        <div className="ambient-orb ambient-orb-gold" />
        <div className="ambient-orb ambient-orb-mint" />
      </div>

      {/* Desktop Collapsible Sidebar */}
      <aside
        className={`hidden lg:block shrink-0 sticky top-0 h-screen no-print transition-all duration-300 ease-in-out ${
          sidebarCollapsed
            ? 'w-0 -translate-x-full overflow-hidden opacity-0 pointer-events-none'
            : 'w-[248px] translate-x-0 opacity-100'
        }`}
      >
        <div className="w-[248px] h-full">
          {SidebarContent}
        </div>
      </aside>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex no-print">
          <div className="fixed inset-0 bg-[#0F0E0D]/40 backdrop-blur-md" onClick={() => setMobileMenuOpen(false)} />
          <div className="relative w-64 max-w-[82vw] h-full z-50">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              className="absolute top-3.5 right-3 p-1.5 text-[#4F4B45] hover:text-[#0F0E0D]"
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
        {/* Floating Luminous Top Header */}
        <header className="sticky top-0 z-30 h-14 glass-header px-4 lg:px-8 flex items-center justify-between gap-4 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 -ml-2 text-[#4F4B45] hover:text-[#0F0E0D] rounded-lg"
              aria-label="Open navigation menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={() => setSidebarCollapsed((prev) => !prev)}
              className="hidden lg:flex p-2 -ml-2 text-[#4F4B45] hover:text-[#0F0E0D] hover:bg-black/5 rounded-lg transition-colors items-center justify-center"
              title={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            >
              {sidebarCollapsed ? (
                <PanelLeftOpen className="w-5 h-5 text-[#DF691B]" />
              ) : (
                <PanelLeftClose className="w-5 h-5 text-[#767169]" />
              )}
            </button>
            <div className="flex items-center gap-2 text-xs text-[#767169] min-w-0">
              <span className="hidden sm:inline truncate max-w-[220px] font-medium">
                {activeProject ? activeProject.name : 'No Active Project'}
              </span>
              <span className="hidden sm:inline text-[#D2CCC1]">/</span>
              <span className="text-[#0F0E0D] font-bold whitespace-nowrap">{currentNavLabel}</span>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setShowAuthModal(true)}
              className="btn-gloss-glass inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-full whitespace-nowrap"
            >
              <User className="w-3.5 h-3.5 text-[#0F0E0D]" />
              <span className="hidden sm:inline">{authUser ? authUser.displayName : 'Account'}</span>
            </button>
            <button
              type="button"
              onClick={() => setShowNewModal(true)}
              className="btn-obsidian inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-bold rounded-full whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              New Project
            </button>
          </div>
        </header>

        {/* Main Viewport */}
        <main className="flex-1 w-full max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-6 lg:py-8">
          <AppErrorBoundary onResetView={() => navigate('overview')}>
          <Suspense
            fallback={
              <div className="flex items-center justify-center py-20 text-sm text-[#1F7A53] gap-2">
                <Loader2 className="w-5 h-5 animate-spin" /> Loading workspace view...
              </div>
            }
          >
            {activeView === 'overview' && (
              <OverviewView
                projects={projects}
                activeProject={activeProject}
                geminiConfigured={health.geminiConfigured}
                onSelectProject={selectProject}
                onNavigate={navigate}
                onOpenNewProject={() => setShowNewModal(true)}
                onQuickCreateProject={handleQuickCreateProject}
              />
            )}

            {activeView === 'dashboard' && (
              <DashboardView
                projects={projects}
                activeProjectId={activeProject ? activeProject.id : ''}
                onSelectProject={selectProject}
                onDuplicateProject={handleDuplicateProject}
                onDeleteProject={handleDeleteProject}
                onOpenNewProject={() => setShowNewModal(true)}
                onNavigate={navigate}
              />
            )}

            {!activeProject && activeView !== 'overview' && activeView !== 'dashboard' && activeView !== 'settings' && activeView !== 'privacy' && (
              <div className="max-w-xl mx-auto py-16 px-6 text-center bg-white border border-[#E6E2DA] rounded-[24px] shadow-sm">
                <div className="w-14 h-14 mx-auto mb-4 rounded-2xl bg-[#0F0E0D] text-white flex items-center justify-center shadow-md">
                  <FolderPlus className="w-7 h-7 text-[#F4A236]" />
                </div>
                <h2 className="text-xl font-bold text-[#0F0E0D] tracking-tight">No Active Project</h2>
                <p className="mt-2 text-xs text-[#6E6A63] max-w-sm mx-auto leading-relaxed">
                  All demo projects have been removed. Create your own custom project or start from a client brief.
                </p>
                <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={() => setShowNewModal(true)}
                    className="btn-obsidian inline-flex items-center gap-2 px-5 py-2 text-xs font-bold rounded-full shadow"
                  >
                    <Plus className="w-4 h-4" />
                    Create New Project
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate('overview')}
                    className="btn-gloss-glass px-4 py-2 text-xs font-semibold rounded-full"
                  >
                    Go to Overview
                  </button>
                </div>
              </div>
            )}

            {activeProject && (
              <>
                {activeView === 'copilot' && (
              <CopilotView
                project={activeProject}
                isBusy={busyTask === 'copilot'}
                geminiConfigured={health.geminiConfigured}
                onAsk={handleAskCopilot}
                onClearHistory={() => {
                  updateProject(activeProject.id, (p) => ({ ...p, copilotHistory: [] }));
                  notify('Cleared Copilot conversation history.', 'info');
                }}
              />
            )}

            {activeView === 'architecture' && (
              <ArchitectureView
                project={activeProject}
                isBusyDomain={busyTask === 'domain'}
                isBusyArch={busyTask === 'architecture'}
                geminiConfigured={health.geminiConfigured}
                onInferDomain={handleInferDomain}
                onGenerateArchitecture={handleGenerateArchitecture}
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

            {activeView === 'proofchain' && (
              <ProofChainView
                project={activeProject}
                onAddTask={handleAddTask}
                onUpdateTaskStatus={handleUpdateTaskStatus}
                onDeleteTask={handleDeleteTask}
                onAddEvidence={handleAddEvidence}
                onUpdateEvidenceStatus={handleUpdateEvidenceStatus}
                onVerifyGitHubEvidence={handleVerifyGitHubEvidence}
                verifyingEvidenceId={verifyingEvidenceId}
                onDeleteEvidence={handleDeleteEvidence}
                onUpdateCriterionExecution={(cid, executionStatus) =>
                  handleUpdateCriterion(cid, { executionStatus })
                }
                onApplyChangeProposal={handleApplyChange}
                onRestoreVersion={(versionId) => {
                  const v = activeProject.versions.find((x) => x.id === versionId);
                  if (v) handleRestoreVersion(v.versionNumber);
                }}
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
                  }));
                  notify('Logged new risk item.', 'success');
                }}
              />
            )}

            {activeView === 'client-review' && (
              <ClientReviewView
                project={activeProject}
                isPublicReviewSession={Boolean(publicReviewToken && activeProject.reviewToken === publicReviewToken)}
                canManageReviewToken={Boolean(authUser && !activeProject.isDemo && !publicReviewToken)}
                onRotateReviewToken={handleRotateReviewToken}
                onClientDecision={async (reqId, approval) => {
                  if (publicReviewToken && activeProject.reviewToken === publicReviewToken) {
                    try {
                      await apiPostPublicReviewDecision(publicReviewToken, { reqId, approval });
                      setProjects((prev) =>
                        prev.map((p) =>
                          p.id !== activeProject.id
                            ? p
                            : {
                                ...p,
                                requirements: p.requirements.map((r) =>
                                  r.id === reqId ? { ...r, clientApproval: approval } : r
                                ),
                              }
                        )
                      );
                      notify(`Synced decision: ${reqId} marked ${approval}.`, 'success');
                    } catch (err) {
                      notify(err instanceof Error ? err.message : 'Failed to sync decision to server.', 'error');
                    }
                    return;
                  }
                  handleUpdateRequirement(reqId, { clientApproval: approval });
                  notify(`Marked ${reqId} as ${approval}.`, 'success');
                }}
                onSelectScenario={(sid, oid) => handleSelectScenarioOption(sid, oid, 'Simulated Client')}
                onAddComment={async (message, relatedRequirementId, authorName) => {
                  if (publicReviewToken && activeProject.reviewToken === publicReviewToken) {
                    try {
                      const { comment } = await apiPostPublicReviewComment(publicReviewToken, {
                        authorName: authorName || activeProject.clientName || 'Client Reviewer',
                        message,
                        relatedRequirementId,
                      });
                      setProjects((prev) =>
                        prev.map((p) =>
                          p.id !== activeProject.id ? p : { ...p, comments: [comment, ...p.comments] }
                        )
                      );
                      notify('Comment synced to the project owner’s server record.', 'success');
                    } catch (err) {
                      notify(err instanceof Error ? err.message : 'Failed to post comment.', 'error');
                    }
                    return;
                  }
                  updateProject(activeProject.id, (p) => ({
                    ...p,
                    comments: [
                      {
                        id: `CMT-${Date.now()}`,
                        relatedRequirementId,
                        authorName: authorName || p.clientName || 'Simulated Client',
                        role: 'Simulated Client',
                        message,
                        createdAt: new Date().toISOString(),
                      },
                      ...p.comments,
                    ],
                  }));
                  notify('Posted review comment.', 'success');
                }}
                onImportExcelUpdates={handleImportExcelUpdates}
                onNotify={notify}
              />
            )}

            {activeView === 'blueprint' && (
              <BlueprintView
                project={activeProject}
                isGenerating={busyTask === 'blueprint'}
                busySection={busySection}
                onRegenerate={handleRegenerateBlueprint}
                onRegenerateSection={handleRegenerateBlueprintSection}
                onToggleSectionLock={(section) =>
                  updateProject(activeProject.id, (p) => {
                    const prev = new Set(p.blueprintApprovedSections || []);
                    if (prev.has(section)) prev.delete(section);
                    else prev.add(section);
                    return { ...p, blueprintApprovedSections: Array.from(prev) };
                  })
                }
                onUpdateBlueprint={(patch) =>
                  updateProject(activeProject.id, (p) => ({
                    ...p,
                    blueprint: p.blueprint ? { ...p.blueprint, ...patch } : null,
                  }))
                }
              />
            )}

            {activeView === 'validation' && <ValidationEvalView project={activeProject} />}

            {activeView === 'exports' && (
              <ExportsView
                project={activeProject}
                onImportExcelUpdates={handleImportExcelUpdates}
                onNotify={notify}
              />
            )}
              </>
            )}

            {activeView === 'privacy' && (
              <PrivacyView
                geminiConfigured={health.geminiConfigured}
                isSignedIn={Boolean(authUser)}
                onNavigate={navigate}
              />
            )}

            {activeView === 'settings' && (
              <SettingsView
                settings={settings}
                health={health}
                isSignedIn={Boolean(authUser)}
                onUpdateSettings={(patch) => setSettings((s) => ({ ...s, ...patch }))}
                onResetDemos={() => {
                  const fresh = resetToDemoProjects();
                  setProjects(fresh);
                  setSettings((s) => ({ ...s, activeProjectId: null }));
                  notify('Cleared workspace. Ready for your custom projects.', 'info');
                }}
                onClearData={() => {
                  clearAllLocalData();
                  const fresh = resetToDemoProjects();
                  setProjects(fresh);
                  setSettings({
                    aiConsentGranted: true,
                    preferDemoMode: false,
                    activeProjectId: null,
                  });
                  notify('Cleared browser data. Ready to create your first project.', 'info');
                }}
                onNotify={notify}
              />
            )}
          </Suspense>
          </AppErrorBoundary>
        </main>
      </div>

      <UniversalIntakeModal
        open={showNewModal}
        onClose={() => setShowNewModal(false)}
        onCreate={handleCreateProject}
      />
      <AuthModal
        isOpen={showAuthModal}
        onClose={() => setShowAuthModal(false)}
        currentUser={authUser}
        onAuthenticated={handleAuthenticated}
        onSignOut={handleSignOut}
        onImportLocalToAccount={authUser ? handleImportCurrentToServer : undefined}
      />
      <ToastStack
        toasts={toasts}
        onDismiss={(id) => setToasts((prev) => prev.filter((t) => t.id !== id))}
      />
    </div>
  );
}
