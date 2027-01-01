import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ExternalLink,
  GitCommit,
  Link2,
  Plus,
  RotateCcw,
  ShieldAlert,
  Trash2,
} from 'lucide-react';
import type {
  DevelopmentTask,
  EvidenceKind,
  ImplementationEvidence,
  ImplementationEvidenceStatus,
  Project,
  TaskStatus,
} from '../../types/buildsignal';
import {
  calculateProofChainCoverage,
  computeReleaseReadiness,
  isSafeHttpUrl,
} from '../../engine/deterministic';

interface ProofChainViewProps {
  project: Project;
  onAddTask: (task: Omit<DevelopmentTask, 'id' | 'updatedAt'>) => void;
  onUpdateTaskStatus: (taskId: string, status: TaskStatus) => void;
  onDeleteTask: (taskId: string) => void;
  onAddEvidence: (evidence: Omit<ImplementationEvidence, 'id' | 'submittedAt'>) => void;
  onUpdateEvidenceStatus: (evidenceId: string, status: ImplementationEvidenceStatus) => void;
  onDeleteEvidence: (evidenceId: string) => void;
  onUpdateCriterionExecution: (criterionId: string, executionStatus: 'Not Executed' | 'Passed' | 'Failed' | 'Blocked') => void;
  onApplyChangeProposal?: (proposalId: string) => void;
  onRestoreVersion?: (versionId: string) => void;
}

const EVIDENCE_KINDS: EvidenceKind[] = [
  'Commit',
  'Pull Request',
  'API Test',
  'Screenshot',
  'Build Log',
  'Manual Note',
  'Deployment',
];

const TASK_STATUS_COLOR: Record<TaskStatus, string> = {
  Todo: 'text-slate-300',
  'In Progress': 'text-cyan-300',
  Done: 'text-emerald-300',
  Outdated: 'text-amber-300',
};

const EVIDENCE_STATUS_COLOR: Record<ImplementationEvidenceStatus, string> = {
  Submitted: 'text-slate-300',
  'Pending Review': 'text-cyan-300',
  Verified: 'text-emerald-300',
  Rejected: 'text-rose-300',
  Outdated: 'text-amber-300',
};

export function ProofChainView({
  project,
  onAddTask,
  onUpdateTaskStatus,
  onDeleteTask,
  onAddEvidence,
  onUpdateEvidenceStatus,
  onDeleteEvidence,
  onUpdateCriterionExecution,
  onApplyChangeProposal,
  onRestoreVersion,
}: ProofChainViewProps) {
  const tasks = project.tasks || [];
  const evidence = project.implementationEvidence || [];
  const activeReqs = useMemo(
    () => project.requirements.filter((r) => r.category !== 'exclusion'),
    [project.requirements]
  );

  const [selectedReqId, setSelectedReqId] = useState<string>(activeReqs[0]?.id || '');
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [newTaskOwner, setNewTaskOwner] = useState('Engineering');
  const [newEvKind, setNewEvKind] = useState<EvidenceKind>('Commit');
  const [newEvRef, setNewEvRef] = useState('');
  const [newEvSummary, setNewEvSummary] = useState('');
  const [evError, setEvError] = useState('');

  const coverage = useMemo(() => calculateProofChainCoverage(project), [project]);
  const readiness = useMemo(() => computeReleaseReadiness(project), [project]);

  const effectiveSelectedId = activeReqs.some((r) => r.id === selectedReqId)
    ? selectedReqId
    : activeReqs[0]?.id || '';
  const selectedReq = activeReqs.find((r) => r.id === effectiveSelectedId) || null;
  const reqCriteria = project.acceptanceCriteria.filter((c) => c.requirementId === effectiveSelectedId);
  const reqTasks = tasks.filter((t) => t.requirementId === effectiveSelectedId);
  const reqEvidence = evidence.filter((e) => e.requirementId === effectiveSelectedId);
  const relatedPendingChange = project.changeProposals.find(
    (c) => c.status === 'Pending Review' && c.targetRequirementId === effectiveSelectedId
  );

  function handleCreateTask(e: React.FormEvent) {
    e.preventDefault();
    if (!effectiveSelectedId || !newTaskTitle.trim()) return;
    onAddTask({
      requirementId: effectiveSelectedId,
      title: newTaskTitle.trim(),
      owner: newTaskOwner.trim() || 'Unassigned',
      status: 'Todo',
      dependsOnTaskIds: [],
    });
    setNewTaskTitle('');
  }

  function handleCreateEvidence(e: React.FormEvent) {
    e.preventDefault();
    setEvError('');
    if (!effectiveSelectedId || !newEvRef.trim() || !newEvSummary.trim()) {
      setEvError('Provide both a reference and concise verification summary.');
      return;
    }
    if (/^(javascript|data|vbscript):/i.test(newEvRef.trim())) {
      setEvError('Unsafe URL scheme blocked. Use plain text notes or http/https links.');
      return;
    }
    onAddEvidence({
      requirementId: effectiveSelectedId,
      taskId: reqTasks[0]?.id,
      kind: newEvKind,
      reference: newEvRef.trim(),
      summary: newEvSummary.trim(),
      status: 'Pending Review',
    });
    setNewEvRef('');
    setNewEvSummary('');
  }

  const prevVersion = project.versions.length > 1 ? project.versions[project.versions.length - 2] : null;

  return (
    <div className="space-y-6 view-enter">
      {/* Header Summary */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-800 pb-5">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-widest text-cyan-400">
            ProofChain Intelligence
          </p>
          <h1 className="mt-1 font-display text-2xl font-semibold text-white">
            Requirement-to-Release Proof Graph
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Trace every client quote through acceptance criteria, development tasks, implementation evidence, and executed test results.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-4 text-right">
          <div>
            <p className="text-[11px] uppercase tracking-wider text-slate-500">Release Gate</p>
            <p
              className={`font-display text-lg font-semibold ${
                readiness.isReleaseReady
                  ? 'text-emerald-300'
                  : readiness.label === 'Blocked'
                  ? 'text-rose-300'
                  : 'text-amber-300'
              }`}
            >
              {readiness.label} · {readiness.score}/100
            </p>
          </div>
          {prevVersion && onRestoreVersion && (
            <button
              type="button"
              onClick={() => onRestoreVersion(prevVersion.id)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-[#141B2B] px-3 py-2 text-xs font-medium text-slate-200 hover:border-cyan-500/50 hover:text-white"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Restore v{prevVersion.versionNumber}
            </button>
          )}
        </div>
      </div>

      {/* Flagship Interactive Change Demo Callout (e.g., Transit Tracking) */}
      {project.changeProposals.some((c) => c.status === 'Pending Review') && onApplyChangeProposal && (
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-amber-500/30 bg-amber-500/5 p-4">
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-300" />
            <div>
              <p className="text-sm font-medium text-amber-100">
                Pending Change Proposal Ready to Test Invalidation
              </p>
              <p className="mt-0.5 text-xs text-slate-300">
                {project.changeProposals.find((c) => c.status === 'Pending Review')!.title} — applying it preserves v{project.currentVersion}, marks affected tasks & evidence as Outdated, resets linked test results, and recalculates Release Readiness.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() =>
              onApplyChangeProposal(project.changeProposals.find((c) => c.status === 'Pending Review')!.id)
            }
            className="shrink-0 rounded-lg bg-amber-400 px-3.5 py-2 text-xs font-semibold text-slate-950 hover:bg-amber-300"
          >
            Apply Change &amp; Trace Impact
          </button>
        </div>
      )}

      {/* Coverage Strip (clean unboxed metrics with animated progress bars) */}
      <div className="grid grid-cols-2 gap-4 rounded-2xl border border-[#1E2A42] bg-[#101626] p-5 sm:grid-cols-5 stagger-1">
        <div>
          <p className="text-[11px] uppercase tracking-wider text-slate-400">Criteria Linked</p>
          <p className="mt-1 font-mono text-xl font-semibold text-white tabular-nums">{coverage.criteriaPct}%</p>
          <div className="mt-1.5 h-1 w-full rounded-full bg-[#080B14] overflow-hidden">
            <div className="h-full w-full progress-bar-fill bg-sky-400 rounded-full" style={{ transform: `scaleX(${Math.max(0.03, coverage.criteriaPct / 100)})` }} />
          </div>
          <p className="mt-1 text-[11px] text-slate-400">{coverage.withCriteria}/{coverage.totalRequirements} active</p>
        </div>
        <div>
          <p className="text-[11px] uppercase tracking-wider text-slate-400">Tasks Linked</p>
          <p className="mt-1 font-mono text-xl font-semibold text-white tabular-nums">{coverage.taskPct}%</p>
          <div className="mt-1.5 h-1 w-full rounded-full bg-[#080B14] overflow-hidden">
            <div className="h-full w-full progress-bar-fill bg-violet-400 rounded-full" style={{ transform: `scaleX(${Math.max(0.03, coverage.taskPct / 100)})` }} />
          </div>
          <p className="mt-1 text-[11px] text-slate-400">{coverage.withTasks}/{coverage.totalRequirements} active</p>
        </div>
        <div>
          <p className="text-[11px] uppercase tracking-wider text-slate-400">Testable Specs</p>
          <p className="mt-1 font-mono text-xl font-semibold text-white tabular-nums">{coverage.testPct}%</p>
          <div className="mt-1.5 h-1 w-full rounded-full bg-[#080B14] overflow-hidden">
            <div className="h-full w-full progress-bar-fill bg-sky-300 rounded-full" style={{ transform: `scaleX(${Math.max(0.03, coverage.testPct / 100)})` }} />
          </div>
          <p className="mt-1 text-[11px] text-slate-400">{coverage.withTests}/{coverage.totalRequirements} active</p>
        </div>
        <div>
          <p className="text-[11px] uppercase tracking-wider text-slate-400">Fully Verified</p>
          <p className="mt-1 font-mono text-xl font-semibold text-emerald-300 tabular-nums">{coverage.verifiedPct}%</p>
          <div className="mt-1.5 h-1 w-full rounded-full bg-[#080B14] overflow-hidden">
            <div className="h-full w-full progress-bar-fill bg-emerald-400 rounded-full" style={{ transform: `scaleX(${Math.max(0.03, coverage.verifiedPct / 100)})` }} />
          </div>
          <p className="mt-1 text-[11px] text-slate-400">{coverage.fullyVerified}/{coverage.totalRequirements} proven</p>
        </div>
        <div>
          <p className="text-[11px] uppercase tracking-wider text-slate-400">Outdated Nodes</p>
          <p
            className={`mt-1 font-mono text-xl font-semibold tabular-nums ${
              coverage.outdatedNodes > 0 ? 'text-amber-300 check-pop' : 'text-slate-300'
            }`}
          >
            {coverage.outdatedNodes}
          </p>
          <div className="mt-1.5 h-1 w-full rounded-full bg-[#080B14] overflow-hidden">
            <div className={`h-full w-full progress-bar-fill rounded-full ${coverage.outdatedNodes > 0 ? 'bg-amber-400' : 'bg-slate-700'}`} style={{ transform: `scaleX(${coverage.outdatedNodes > 0 ? Math.min(1, coverage.outdatedNodes / 4) : 0.04})` }} />
          </div>
          <p className="mt-1 text-[11px] text-slate-400">
            {coverage.implementedUnverified} impl. unverified
          </p>
        </div>
      </div>

      {/* Main Split: Requirement Selector + Full ProofChain Inspector */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left: Requirement list */}
        <div className="space-y-2 lg:col-span-4">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            Active Requirements ({activeReqs.length})
          </h2>
          <div className="space-y-2">
            {activeReqs.map((req) => {
              const rTasks = tasks.filter((t) => t.requirementId === req.id);
              const rEv = evidence.filter((e) => e.requirementId === req.id);
              const rCrit = project.acceptanceCriteria.filter((c) => c.requirementId === req.id);
              const isOutdated =
                rTasks.some((t) => t.status === 'Outdated') ||
                rEv.some((e) => e.status === 'Outdated');
              const isProven =
                req.status === 'Confirmed' &&
                rCrit.some((c) => c.executionStatus === 'Passed') &&
                rTasks.some((t) => t.status === 'Done') &&
                rEv.some((e) => e.status === 'Verified') &&
                !isOutdated;

              return (
                <button
                  key={req.id}
                  type="button"
                  onClick={() => setSelectedReqId(req.id)}
                  className={`card-lift w-full rounded-xl border p-3.5 text-left ${
                    effectiveSelectedId === req.id
                      ? 'border-sky-400/60 bg-[#172035]'
                      : 'border-[#1E2A42] bg-[#101626]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[11px] text-sky-300">{req.id}</span>
                    <span
                      className={`inline-flex items-center gap-1 text-[11px] font-medium ${
                        isOutdated
                          ? 'text-amber-300 check-pop'
                          : isProven
                          ? 'text-emerald-300 check-pop'
                          : 'text-slate-400'
                      }`}
                    >
                      {isProven && <CheckCircle2 className="h-3 w-3" />}
                      {isOutdated ? 'Outdated' : isProven ? 'Verified Chain' : req.status}
                    </span>
                  </div>
                  <p className="mt-1 text-sm font-medium text-white">{req.title}</p>
                  <p className="mt-1 font-mono text-[11px] text-slate-500">
                    {rCrit.length} AC · {rTasks.length} Tasks · {rEv.length} Evidence
                  </p>
                </button>
              );
            })}
          </div>
        </div>

        {/* Right: Connected 7-stage chain inspector */}
        <div className="space-y-5 lg:col-span-8">
          {selectedReq ? (
            <>
              {/* Visual Chain Strip */}
              <div className="rounded-xl border border-slate-800 bg-[#0E131F] p-4">
                <div className="flex flex-wrap items-center gap-2 text-[11px] font-medium text-slate-300">
                  <span className="text-cyan-300">Source Quote</span>
                  <ArrowRight className="h-3 w-3 text-slate-600" />
                  <span className="text-white">{selectedReq.id}</span>
                  <ArrowRight className="h-3 w-3 text-slate-600" />
                  <span className={reqCriteria.length > 0 ? 'text-emerald-300' : 'text-rose-300'}>
                    {reqCriteria.length} Criteria
                  </span>
                  <ArrowRight className="h-3 w-3 text-slate-600" />
                  <span className={reqTasks.length > 0 ? 'text-emerald-300' : 'text-amber-300'}>
                    {reqTasks.length} Tasks
                  </span>
                  <ArrowRight className="h-3 w-3 text-slate-600" />
                  <span className={reqEvidence.length > 0 ? 'text-emerald-300' : 'text-amber-300'}>
                    {reqEvidence.length} Evidence
                  </span>
                  <ArrowRight className="h-3 w-3 text-slate-600" />
                  <span
                    className={
                      reqCriteria.some((c) => c.executionStatus === 'Passed') &&
                      !reqTasks.some((t) => t.status === 'Outdated')
                        ? 'text-emerald-300'
                        : 'text-slate-400'
                    }
                  >
                    {reqCriteria.some((c) => c.executionStatus === 'Passed') ? 'Test Recorded' : 'Unverified'}
                  </span>
                </div>

                <div className="mt-4 border-t border-slate-800 pt-3">
                  <p className="text-xs font-medium text-white">{selectedReq.title}</p>
                  <p className="mt-1 text-xs text-slate-400">{selectedReq.description}</p>
                  {selectedReq.evidenceQuote ? (
                    <blockquote className="mt-2 font-mono text-[11px] text-cyan-200">
                      &ldquo;{selectedReq.evidenceQuote}&rdquo;
                      <span className="ml-2 text-slate-500">
                        ({selectedReq.verificationState === 'verified_exact' ? 'exact match' : selectedReq.verificationState})
                      </span>
                    </blockquote>
                  ) : (
                    <p className="mt-2 text-[11px] text-amber-300">No source quote attached — marked missing or proposed.</p>
                  )}
                </div>

                {relatedPendingChange && onApplyChangeProposal && (
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-100">
                    <span>Pending change: {relatedPendingChange.title}</span>
                    <button
                      type="button"
                      onClick={() => onApplyChangeProposal(relatedPendingChange.id)}
                      className="rounded bg-amber-400 px-2.5 py-1 text-[11px] font-semibold text-slate-950 hover:bg-amber-300"
                    >
                      Apply Now
                    </button>
                  </div>
                )}
              </div>

              {/* Linked Acceptance Criteria & Test Execution */}
              <div className="rounded-xl border border-slate-800 bg-[#0E131F] p-4">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Acceptance Criteria &amp; Test Results ({reqCriteria.length})
                </h3>
                {reqCriteria.length === 0 ? (
                  <p className="mt-2 text-xs text-slate-500">
                    No acceptance criteria linked yet. Add criteria in the Acceptance Criteria view.
                  </p>
                ) : (
                  <div className="mt-3 divide-y divide-slate-800/80">
                    {reqCriteria.map((ac) => (
                      <div key={ac.id} className="flex flex-wrap items-start justify-between gap-3 py-3 first:pt-0 last:pb-0">
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-[11px] text-violet-300">{ac.id}</span>
                            <span className="text-[11px] text-slate-500">{ac.testability.status}</span>
                          </div>
                          <p className="mt-1 text-xs text-slate-200">
                            <span className="text-slate-500">Then:</span> {ac.then}
                          </p>
                        </div>
                        <select
                          value={ac.executionStatus}
                          onChange={(e) =>
                            onUpdateCriterionExecution(
                              ac.id,
                              e.target.value as 'Not Executed' | 'Passed' | 'Failed' | 'Blocked'
                            )
                          }
                          aria-label={`Test status for ${ac.id}`}
                          className="rounded-lg border border-slate-700 bg-[#07090F] px-2.5 py-1.5 text-xs text-slate-100 outline-none focus:border-cyan-400"
                        >
                          <option value="Not Executed">Not Executed</option>
                          <option value="Passed">Passed</option>
                          <option value="Failed">Failed</option>
                          <option value="Blocked">Blocked</option>
                        </select>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Development Tasks */}
              <div className="rounded-xl border border-slate-800 bg-[#0E131F] p-4">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Development Tasks ({reqTasks.length})
                </h3>
                <div className="mt-3 space-y-2">
                  {reqTasks.length === 0 ? (
                    <p className="text-xs text-slate-500">No development tasks linked yet.</p>
                  ) : (
                    reqTasks.map((t) => (
                      <div
                        key={t.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-800 bg-[#141B2B] px-3 py-2"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-[11px] text-cyan-300">{t.id}</span>
                            <span className={`text-[11px] font-medium ${TASK_STATUS_COLOR[t.status]}`}>
                              {t.status}
                            </span>
                            <span className="text-[11px] text-slate-500">· {t.owner}</span>
                          </div>
                          <p className="mt-0.5 text-xs text-slate-100">{t.title}</p>
                        </div>
                        <div className="flex items-center gap-2">
                          <select
                            value={t.status}
                            onChange={(e) => onUpdateTaskStatus(t.id, e.target.value as TaskStatus)}
                            aria-label={`Status for task ${t.id}`}
                            className="rounded border border-slate-700 bg-[#07090F] px-2 py-1 text-[11px] text-slate-200"
                          >
                            <option value="Todo">Todo</option>
                            <option value="In Progress">In Progress</option>
                            <option value="Done">Done</option>
                            <option value="Outdated">Outdated</option>
                          </select>
                          <button
                            type="button"
                            onClick={() => onDeleteTask(t.id)}
                            className="p-1 text-slate-500 hover:text-rose-300"
                            aria-label={`Delete task ${t.id}`}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>

                <form onSubmit={handleCreateTask} className="mt-3 flex flex-wrap gap-2">
                  <input
                    type="text"
                    value={newTaskTitle}
                    onChange={(e) => setNewTaskTitle(e.target.value)}
                    placeholder="Add development task title…"
                    className="min-w-[200px] flex-1 rounded-lg border border-slate-700 bg-[#07090F] px-3 py-1.5 text-xs text-white outline-none focus:border-cyan-400"
                  />
                  <input
                    type="text"
                    value={newTaskOwner}
                    onChange={(e) => setNewTaskOwner(e.target.value)}
                    placeholder="Owner"
                    className="w-32 rounded-lg border border-slate-700 bg-[#07090F] px-3 py-1.5 text-xs text-white outline-none focus:border-cyan-400"
                  />
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1 rounded-lg bg-cyan-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-cyan-400"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add Task
                  </button>
                </form>
              </div>

              {/* Implementation Evidence */}
              <div className="rounded-xl border border-slate-800 bg-[#0E131F] p-4">
                <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-400">
                  <GitCommit className="h-3.5 w-3.5 text-cyan-400" />
                  Implementation Evidence ({reqEvidence.length})
                </h3>
                <div className="mt-3 space-y-2">
                  {reqEvidence.length === 0 ? (
                    <p className="text-xs text-slate-500">
                      No commits, PR links, API tests, or manual verification notes attached yet.
                    </p>
                  ) : (
                    reqEvidence.map((ev) => {
                      const clickable = isSafeHttpUrl(ev.reference);
                      return (
                        <div
                          key={ev.id}
                          className="flex flex-wrap items-start justify-between gap-3 rounded-lg border border-slate-800 bg-[#141B2B] px-3 py-2.5"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2 text-[11px]">
                              <span className="font-mono text-cyan-300">{ev.id}</span>
                              <span className="text-slate-400">{ev.kind}</span>
                              <span className={`font-medium ${EVIDENCE_STATUS_COLOR[ev.status]}`}>
                                {ev.status}
                              </span>
                            </div>
                            <p className="mt-1 flex items-center gap-1.5 text-xs text-slate-200">
                              <Link2 className="h-3 w-3 shrink-0 text-slate-500" />
                              {clickable ? (
                                <a
                                  href={ev.reference}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 text-cyan-300 hover:underline"
                                >
                                  {ev.reference}
                                  <ExternalLink className="h-3 w-3" />
                                </a>
                              ) : (
                                <span className="font-mono text-[11px]">{ev.reference}</span>
                              )}
                            </p>
                            <p className="mt-1 text-[11px] text-slate-400">{ev.summary}</p>
                          </div>
                          <div className="flex items-center gap-2">
                            <select
                              value={ev.status}
                              onChange={(e) =>
                                onUpdateEvidenceStatus(ev.id, e.target.value as ImplementationEvidenceStatus)
                              }
                              aria-label={`Verification status for ${ev.id}`}
                              className="rounded border border-slate-700 bg-[#07090F] px-2 py-1 text-[11px] text-slate-200"
                            >
                              <option value="Submitted">Submitted</option>
                              <option value="Pending Review">Pending Review</option>
                              <option value="Verified">Verified</option>
                              <option value="Rejected">Rejected</option>
                              <option value="Outdated">Outdated</option>
                            </select>
                            <button
                              type="button"
                              onClick={() => onDeleteEvidence(ev.id)}
                              className="p-1 text-slate-500 hover:text-rose-300"
                              aria-label={`Delete evidence ${ev.id}`}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>

                <form onSubmit={handleCreateEvidence} className="mt-3 space-y-2 border-t border-slate-800/80 pt-3">
                  <div className="grid gap-2 sm:grid-cols-3">
                    <select
                      value={newEvKind}
                      onChange={(e) => setNewEvKind(e.target.value as EvidenceKind)}
                      className="rounded-lg border border-slate-700 bg-[#07090F] px-2.5 py-1.5 text-xs text-white"
                      aria-label="Evidence kind"
                    >
                      {EVIDENCE_KINDS.map((k) => (
                        <option key={k} value={k}>
                          {k}
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      value={newEvRef}
                      onChange={(e) => setNewEvRef(e.target.value)}
                      placeholder="https://github.com/... or commit hash / note"
                      className="rounded-lg border border-slate-700 bg-[#07090F] px-3 py-1.5 text-xs text-white outline-none focus:border-cyan-400 sm:col-span-2"
                    />
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <input
                      type="text"
                      value={newEvSummary}
                      onChange={(e) => setNewEvSummary(e.target.value)}
                      placeholder="What does this evidence prove?"
                      className="min-w-[200px] flex-1 rounded-lg border border-slate-700 bg-[#07090F] px-3 py-1.5 text-xs text-white outline-none focus:border-cyan-400"
                    />
                    <button
                      type="submit"
                      className="inline-flex items-center gap-1 rounded-lg bg-violet-500 px-3 py-1.5 text-xs font-semibold text-white hover:bg-violet-400"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Attach Evidence
                    </button>
                  </div>
                  {evError && <p className="text-[11px] text-rose-300">{evError}</p>}
                </form>
              </div>
            </>
          ) : (
            <p className="text-sm text-slate-400">No active requirements available yet.</p>
          )}
        </div>
      </div>

      {/* Release Blockers Summary */}
      <div className="rounded-xl border border-slate-800 bg-[#0E131F] p-4">
        <div className="flex items-center gap-2">
          {readiness.isReleaseReady ? (
            <CheckCircle2 className="h-4 w-4 text-emerald-300" />
          ) : (
            <ShieldAlert className="h-4 w-4 text-amber-300" />
          )}
          <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-300">
            Release Readiness Blockers ({readiness.blockers.length})
          </h2>
        </div>
        {readiness.blockers.length === 0 ? (
          <p className="mt-2 text-xs text-emerald-300">
            Every active requirement has confirmed scope, linked tasks, passing tests, and verified evidence with zero outdated nodes.
          </p>
        ) : (
          <ul className="mt-2 grid gap-1.5 text-xs text-slate-300 sm:grid-cols-2">
            {readiness.blockers.map((b, i) => (
              <li key={i} className="flex items-start gap-2">
                <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-amber-400" />
                <span>{b}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
