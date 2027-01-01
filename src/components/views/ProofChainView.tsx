import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ExternalLink,
  GitCommit,
  Link2,
  Loader2,
  Plus,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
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
  auditProofChainIntegrity,
  calculateProofChainCoverage,
  computeReleaseReadiness,
  isSafeHttpUrl,
} from '../../engine/deterministic';
import { ProofChainGraph } from '../shared/ProofChainGraph';

interface ProofChainViewProps {
  project: Project;
  onAddTask: (task: Omit<DevelopmentTask, 'id' | 'updatedAt'>) => void;
  onUpdateTaskStatus: (taskId: string, status: TaskStatus) => void;
  onDeleteTask: (taskId: string) => void;
  onAddEvidence: (evidence: Omit<ImplementationEvidence, 'id' | 'submittedAt'>) => void;
  onUpdateEvidenceStatus: (evidenceId: string, status: ImplementationEvidenceStatus) => void;
  onVerifyGitHubEvidence?: (evidenceId: string) => Promise<void>;
  verifyingEvidenceId?: string | null;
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
  Todo: 'text-[#4F4B45]',
  'In Progress': 'text-[#0F0E0D]',
  Done: 'text-[#0F0E0D]',
  Outdated: 'text-[#854D0E]',
};

const EVIDENCE_STATUS_COLOR: Record<ImplementationEvidenceStatus, string> = {
  Submitted: 'text-[#4F4B45]',
  'Pending Review': 'text-[#0F0E0D]',
  Verified: 'text-[#0F0E0D]',
  Rejected: 'text-[#B91C1C]',
  Outdated: 'text-[#854D0E]',
};

export function ProofChainView({
  project,
  onAddTask,
  onUpdateTaskStatus,
  onDeleteTask,
  onAddEvidence,
  onUpdateEvidenceStatus,
  onVerifyGitHubEvidence,
  verifyingEvidenceId,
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
  const [auditFilter, setAuditFilter] = useState<'all' | 'Verified' | 'Invalidated' | 'Blocked' | 'Incomplete'>('all');
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [newTaskOwner, setNewTaskOwner] = useState('Engineering');
  const [newEvKind, setNewEvKind] = useState<EvidenceKind>('Commit');
  const [newEvRef, setNewEvRef] = useState('');
  const [newEvSummary, setNewEvSummary] = useState('');
  const [evError, setEvError] = useState('');

  const coverage = useMemo(() => calculateProofChainCoverage(project), [project]);
  const readiness = useMemo(() => computeReleaseReadiness(project), [project]);
  const integrity = useMemo(() => auditProofChainIntegrity(project), [project]);
  const filteredAuditRows = useMemo(
    () => (auditFilter === 'all' ? integrity.rows : integrity.rows.filter((row) => row.rowStatus === auditFilter)),
    [auditFilter, integrity.rows]
  );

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
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#E6E2DA] pb-5">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-widest text-[#0F0E0D]">
            ProofChain Intelligence
          </p>
          <h1 className="mt-1 font-display text-2xl font-semibold text-[#0F0E0D]">
            Requirement-to-Release Proof Graph
          </h1>
          <p className="mt-1 text-sm text-[#767169]">
            Trace every client quote through acceptance criteria, development tasks, implementation evidence, and executed test results.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-4 text-right">
          <div>
            <p className="text-[11px] uppercase tracking-wider text-[#767169]">Release Gate</p>
            <p
              className={`font-display text-lg font-semibold ${
                readiness.isReleaseReady
                  ? 'text-[#0F0E0D]'
                  : readiness.label === 'Blocked'
                  ? 'text-[#B91C1C]'
                  : 'text-[#854D0E]'
              }`}
            >
              {readiness.label} · {readiness.score}/100
            </p>
          </div>
          {prevVersion && onRestoreVersion && (
            <button
              type="button"
              onClick={() => onRestoreVersion(prevVersion.id)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#D4CEC4] bg-[#F2F0EB] px-3 py-2 text-xs font-medium text-[#0F0E0D] hover:border-[#0F0E0D]/50 hover:text-[#0F0E0D]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Restore v{prevVersion.versionNumber}
            </button>
          )}
        </div>
      </div>

      {/* Flagship Interactive Change Demo Callout (e.g., Transit Tracking) */}
      {project.changeProposals.some((c) => c.status === 'Pending Review') && onApplyChangeProposal && (
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#CA8A04]/50 bg-[#FDF2E4] p-4">
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-[#854D0E]" />
            <div>
              <p className="text-sm font-medium text-[#9A3F0B]">
                Pending Change Proposal Ready to Test Invalidation
              </p>
              <p className="mt-0.5 text-xs text-[#4F4B45]">
                {project.changeProposals.find((c) => c.status === 'Pending Review')!.title} — applying it preserves v{project.currentVersion}, marks affected tasks & evidence as Outdated, resets linked test results, and recalculates Release Readiness.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() =>
              onApplyChangeProposal(project.changeProposals.find((c) => c.status === 'Pending Review')!.id)
            }
            className="btn-amber-gloss shrink-0 rounded-full px-4 py-2 text-xs font-semibold"
          >
            Apply Change &amp; Trace Impact
          </button>
        </div>
      )}

      {/* Interactive SVG ProofChain Trace Map */}
      <ProofChainGraph
        project={project}
        selectedReqId={effectiveSelectedId || null}
        onSelectReq={setSelectedReqId}
      />

      {/* Coverage Strip (clean unboxed metrics with animated progress bars) */}
      <div className="grid grid-cols-2 gap-4 rounded-2xl border border-[#E6E2DA] bg-[#FFFFFF] p-5 sm:grid-cols-5 stagger-1">
        <div>
          <p className="text-[11px] uppercase tracking-wider text-[#767169]">Criteria Linked</p>
          <p className="mt-1 font-mono text-xl font-semibold text-[#0F0E0D] tabular-nums">{coverage.criteriaPct}%</p>
          <div className="mt-1.5 h-1 w-full rounded-full bg-[#F7F6F3] overflow-hidden">
            <div className="h-full w-full progress-bar-fill bg-[#0F0E0D] rounded-full" style={{ transform: `scaleX(${Math.max(0.03, coverage.criteriaPct / 100)})` }} />
          </div>
          <p className="mt-1 text-[11px] text-[#767169]">{coverage.withCriteria}/{coverage.totalRequirements} active</p>
        </div>
        <div>
          <p className="text-[11px] uppercase tracking-wider text-[#767169]">Tasks Linked</p>
          <p className="mt-1 font-mono text-xl font-semibold text-[#0F0E0D] tabular-nums">{coverage.taskPct}%</p>
          <div className="mt-1.5 h-1 w-full rounded-full bg-[#F7F6F3] overflow-hidden">
            <div className="h-full w-full progress-bar-fill bg-[#DF691B] rounded-full" style={{ transform: `scaleX(${Math.max(0.03, coverage.taskPct / 100)})` }} />
          </div>
          <p className="mt-1 text-[11px] text-[#767169]">{coverage.withTasks}/{coverage.totalRequirements} active</p>
        </div>
        <div>
          <p className="text-[11px] uppercase tracking-wider text-[#767169]">Testable Specs</p>
          <p className="mt-1 font-mono text-xl font-semibold text-[#0F0E0D] tabular-nums">{coverage.testPct}%</p>
          <div className="mt-1.5 h-1 w-full rounded-full bg-[#F7F6F3] overflow-hidden">
            <div className="h-full w-full progress-bar-fill bg-[#DF691B] rounded-full" style={{ transform: `scaleX(${Math.max(0.03, coverage.testPct / 100)})` }} />
          </div>
          <p className="mt-1 text-[11px] text-[#767169]">{coverage.withTests}/{coverage.totalRequirements} active</p>
        </div>
        <div>
          <p className="text-[11px] uppercase tracking-wider text-[#767169]">Fully Verified</p>
          <p className="mt-1 font-mono text-xl font-semibold text-[#0F0E0D] tabular-nums">{coverage.verifiedPct}%</p>
          <div className="mt-1.5 h-1 w-full rounded-full bg-[#F7F6F3] overflow-hidden">
            <div className="h-full w-full progress-bar-fill bg-[#0F0E0D] rounded-full" style={{ transform: `scaleX(${Math.max(0.03, coverage.verifiedPct / 100)})` }} />
          </div>
          <p className="mt-1 text-[11px] text-[#767169]">{coverage.fullyVerified}/{coverage.totalRequirements} proven</p>
        </div>
        <div>
          <p className="text-[11px] uppercase tracking-wider text-[#767169]">Outdated Nodes</p>
          <p
            className={`mt-1 font-mono text-xl font-semibold tabular-nums ${
              coverage.outdatedNodes > 0 ? 'text-[#854D0E] check-pop' : 'text-[#4F4B45]'
            }`}
          >
            {coverage.outdatedNodes}
          </p>
          <div className="mt-1.5 h-1.5 w-full rounded-full progress-gloss-track overflow-hidden">
            <div className={`h-full w-full progress-bar-fill rounded-full ${coverage.outdatedNodes > 0 ? 'bg-[#DF691B]' : 'bg-[#C2D2BC]'}`} style={{ transform: `scaleX(${coverage.outdatedNodes > 0 ? Math.min(1, coverage.outdatedNodes / 4) : 0.04})` }} />
          </div>
          <p className="mt-1 text-[11px] text-[#767169]">
            {coverage.implementedUnverified} impl. unverified
          </p>
        </div>
      </div>

      {/* Main Split: Requirement Selector + Full ProofChain Inspector */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left: Requirement list */}
        <div className="space-y-2 lg:col-span-4">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-[#767169]">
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
                      ? 'border-[#0F0E0D]/50 bg-[#F2F0EB]'
                      : 'border-[#E6E2DA] bg-[#FFFFFF]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[11px] text-[#0F0E0D]">{req.id}</span>
                    <span
                      className={`inline-flex items-center gap-1 text-[11px] font-medium ${
                        isOutdated
                          ? 'text-[#854D0E] check-pop'
                          : isProven
                          ? 'text-[#0F0E0D] check-pop'
                          : 'text-[#767169]'
                      }`}
                    >
                      {isProven && <CheckCircle2 className="h-3 w-3" />}
                      {isOutdated ? 'Outdated' : isProven ? 'Verified Chain' : req.status}
                    </span>
                  </div>
                  <p className="mt-1 text-sm font-medium text-[#0F0E0D]">{req.title}</p>
                  <p className="mt-1 font-mono text-[11px] text-[#767169]">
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
              <div className="rounded-xl border border-[#E6E2DA] bg-[#FFFFFF] p-4">
                <div className="flex flex-wrap items-center gap-2 text-[11px] font-medium text-[#4F4B45]">
                  <span className="text-[#0F0E0D]">Source Quote</span>
                  <ArrowRight className="h-3 w-3 text-[#94A396]" />
                  <span className="text-[#0F0E0D]">{selectedReq.id}</span>
                  <ArrowRight className="h-3 w-3 text-[#94A396]" />
                  <span className={reqCriteria.length > 0 ? 'text-[#0F0E0D]' : 'text-[#B91C1C]'}>
                    {reqCriteria.length} Criteria
                  </span>
                  <ArrowRight className="h-3 w-3 text-[#94A396]" />
                  <span className={reqTasks.length > 0 ? 'text-[#0F0E0D]' : 'text-[#854D0E]'}>
                    {reqTasks.length} Tasks
                  </span>
                  <ArrowRight className="h-3 w-3 text-[#94A396]" />
                  <span className={reqEvidence.length > 0 ? 'text-[#0F0E0D]' : 'text-[#854D0E]'}>
                    {reqEvidence.length} Evidence
                  </span>
                  <ArrowRight className="h-3 w-3 text-[#94A396]" />
                  <span
                    className={
                      reqCriteria.some((c) => c.executionStatus === 'Passed') &&
                      !reqTasks.some((t) => t.status === 'Outdated')
                        ? 'text-[#0F0E0D]'
                        : 'text-[#767169]'
                    }
                  >
                    {reqCriteria.some((c) => c.executionStatus === 'Passed') ? 'Test Recorded' : 'Unverified'}
                  </span>
                </div>

                <div className="mt-4 border-t border-[#E6E2DA] pt-3">
                  <p className="text-xs font-medium text-[#0F0E0D]">{selectedReq.title}</p>
                  <p className="mt-1 text-xs text-[#767169]">{selectedReq.description}</p>
                  {selectedReq.evidenceQuote ? (
                    <blockquote className="mt-2 font-mono text-[11px] text-[#0F0E0D]">
                      &ldquo;{selectedReq.evidenceQuote}&rdquo;
                      <span className="ml-2 text-[#767169]">
                        ({selectedReq.verificationState === 'verified_exact' ? 'exact match' : selectedReq.verificationState})
                      </span>
                    </blockquote>
                  ) : (
                    <p className="mt-2 text-[11px] text-[#854D0E]">No source quote attached — marked missing or proposed.</p>
                  )}
                </div>

                {relatedPendingChange && onApplyChangeProposal && (
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#CA8A04]/50 bg-[#FDF2E4] px-3 py-2 text-xs text-[#9A3F0B]">
                    <span>Pending change: {relatedPendingChange.title}</span>
                    <button
                      type="button"
                      onClick={() => onApplyChangeProposal(relatedPendingChange.id)}
                      className="btn-amber-gloss rounded-full px-3 py-1 text-[11px] font-semibold"
                    >
                      Apply Now
                    </button>
                  </div>
                )}
              </div>

              {/* Linked Acceptance Criteria & Test Execution */}
              <div className="rounded-xl border border-[#E6E2DA] bg-[#FFFFFF] p-4">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[#767169]">
                  Acceptance Criteria &amp; Test Results ({reqCriteria.length})
                </h3>
                {reqCriteria.length === 0 ? (
                  <p className="mt-2 text-xs text-[#767169]">
                    No acceptance criteria linked yet. Add criteria in the Acceptance Criteria view.
                  </p>
                ) : (
                  <div className="mt-3 divide-y divide-[#E6E2DA]">
                    {reqCriteria.map((ac) => (
                      <div key={ac.id} className="flex flex-wrap items-start justify-between gap-3 py-3 first:pt-0 last:pb-0">
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-[11px] text-[#9A3F0B]">{ac.id}</span>
                            <span className="text-[11px] text-[#767169]">{ac.testability.status}</span>
                          </div>
                          <p className="mt-1 text-xs text-[#0F0E0D]">
                            <span className="text-[#767169]">Then:</span> {ac.then}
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
                          className="rounded-xl border border-[#D4CEC4] bg-white/85 px-2.5 py-1.5 text-xs text-[#0F0E0D] outline-none"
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
              <div className="rounded-xl border border-[#E6E2DA] bg-[#FFFFFF] p-4">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[#767169]">
                  Development Tasks ({reqTasks.length})
                </h3>
                <div className="mt-3 space-y-2">
                  {reqTasks.length === 0 ? (
                    <p className="text-xs text-[#767169]">No development tasks linked yet.</p>
                  ) : (
                    reqTasks.map((t) => (
                      <div
                        key={t.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#E6E2DA] bg-[#F2F0EB] px-3 py-2"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-[11px] text-[#0F0E0D]">{t.id}</span>
                            <span className={`text-[11px] font-medium ${TASK_STATUS_COLOR[t.status]}`}>
                              {t.status}
                            </span>
                            <span className="text-[11px] text-[#767169]">· {t.owner}</span>
                          </div>
                          <p className="mt-0.5 text-xs text-[#0F0E0D]">{t.title}</p>
                        </div>
                        <div className="flex items-center gap-2">
                          <select
                            value={t.status}
                            onChange={(e) => onUpdateTaskStatus(t.id, e.target.value as TaskStatus)}
                            aria-label={`Status for task ${t.id}`}
                            className="rounded border border-[#D4CEC4] bg-[#F7F6F3] px-2 py-1 text-[11px] text-[#0F0E0D]"
                          >
                            <option value="Todo">Todo</option>
                            <option value="In Progress">In Progress</option>
                            <option value="Done">Done</option>
                            <option value="Outdated">Outdated</option>
                          </select>
                          <button
                            type="button"
                            onClick={() => onDeleteTask(t.id)}
                            className="p-1 text-[#767169] hover:text-[#B91C1C]"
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
                    className="min-w-[200px] flex-1 rounded-xl border border-[#D4CEC4] bg-white/85 px-3 py-1.5 text-xs text-[#0F0E0D] outline-none"
                  />
                  <input
                    type="text"
                    value={newTaskOwner}
                    onChange={(e) => setNewTaskOwner(e.target.value)}
                    placeholder="Owner"
                    className="w-32 rounded-xl border border-[#D4CEC4] bg-white/85 px-3 py-1.5 text-xs text-[#0F0E0D] outline-none"
                  />
                  <button
                    type="submit"
                    className="btn-gloss-green inline-flex items-center gap-1 rounded-xl px-3.5 py-1.5 text-xs font-semibold"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add Task
                  </button>
                </form>
              </div>

              {/* Implementation Evidence */}
              <div className="rounded-xl border border-[#E6E2DA] bg-[#FFFFFF] p-4">
                <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#767169]">
                  <GitCommit className="h-3.5 w-3.5 text-[#0F0E0D]" />
                  Implementation Evidence ({reqEvidence.length})
                </h3>
                <div className="mt-3 space-y-2">
                  {reqEvidence.length === 0 ? (
                    <p className="text-xs text-[#767169]">
                      No commits, PR links, API tests, or manual verification notes attached yet.
                    </p>
                  ) : (
                    reqEvidence.map((ev) => {
                      const clickable = isSafeHttpUrl(ev.reference);
                      const isGitHubUrl = /^https:\/\/github\.com\/[^/]+\/[^/]+\/(commit|pull)\//.test(ev.reference.trim());
                      const gh = ev.githubVerification;
                      return (
                        <div
                          key={ev.id}
                          className="flex flex-wrap items-start justify-between gap-3 rounded-lg border border-[#E6E2DA] bg-[#F2F0EB] px-3 py-2.5"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2 text-[11px]">
                              <span className="font-mono text-[#0F0E0D]">{ev.id}</span>
                              <span className="text-[#767169]">{ev.kind}</span>
                              <span className={`font-medium ${EVIDENCE_STATUS_COLOR[ev.status]}`}>
                                {ev.status}
                              </span>
                            </div>
                            <p className="mt-1 flex items-center gap-1.5 text-xs text-[#0F0E0D]">
                              <Link2 className="h-3 w-3 shrink-0 text-[#767169]" />
                              {clickable ? (
                                <a
                                  href={ev.reference}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 text-[#0F0E0D] hover:underline break-all"
                                >
                                  {ev.reference}
                                  <ExternalLink className="h-3 w-3 shrink-0" />
                                </a>
                              ) : (
                                <span className="font-mono text-[11px]">{ev.reference}</span>
                              )}
                            </p>
                            <p className="mt-1 text-[11px] text-[#767169]">{ev.summary}</p>
                            {gh && (
                              <div className="mt-2 rounded-lg border border-[#DCD6CC] bg-[#FFFFFF] px-2.5 py-2 text-[11px] space-y-1">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <span className="font-mono font-semibold text-[#0F0E0D]">
                                    {gh.repo} · {gh.kind === 'pr' ? 'PR' : 'Commit'} {gh.sha.slice(0, 7)} ({gh.state})
                                  </span>
                                  <span
                                    className={`inline-flex items-center gap-1 font-semibold ${
                                      gh.relevanceStatus === 'Aligned' ? 'text-[#166534]' : 'text-[#9A3F0B]'
                                    }`}
                                  >
                                    <ShieldCheck className="w-3 h-3" />
                                    {gh.relevanceStatus} · {gh.relevanceScore}%
                                  </span>
                                </div>
                                <p className="text-[#4F4B45]">
                                  Author: <span className="font-medium text-[#0F0E0D]">{gh.author}</span> · Changed files: {gh.changedFiles.length} · Checked {new Date(gh.verifiedAt).toLocaleDateString()}
                                </p>
                                <p className="text-[#0F0E0D] truncate">{gh.titleOrMessage}</p>
                                <p className="text-[#767169]">{gh.relevanceReason}</p>
                              </div>
                            )}
                          </div>
                          <div className="flex flex-wrap items-center gap-2">
                            {isGitHubUrl && onVerifyGitHubEvidence && (
                              <button
                                type="button"
                                disabled={verifyingEvidenceId === ev.id}
                                onClick={() => onVerifyGitHubEvidence(ev.id)}
                                className="inline-flex items-center gap-1 rounded border border-[#D4CEC4] bg-[#FFFFFF] px-2 py-1 text-[11px] font-semibold text-[#0F0E0D] hover:bg-[#F7F6F3] disabled:opacity-60"
                              >
                                {verifyingEvidenceId === ev.id ? (
                                  <Loader2 className="h-3 w-3 animate-spin" />
                                ) : (
                                  <ShieldCheck className="h-3 w-3 text-[#166534]" />
                                )}
                                Verify GitHub
                              </button>
                            )}
                            <select
                              value={ev.status}
                              onChange={(e) =>
                                onUpdateEvidenceStatus(ev.id, e.target.value as ImplementationEvidenceStatus)
                              }
                              aria-label={`Verification status for ${ev.id}`}
                              className="rounded border border-[#D4CEC4] bg-[#F7F6F3] px-2 py-1 text-[11px] text-[#0F0E0D]"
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
                              className="p-1 text-[#767169] hover:text-[#B91C1C]"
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

                <form onSubmit={handleCreateEvidence} className="mt-3 space-y-2 border-t border-[#E6E2DA]/80 pt-3">
                  <div className="grid gap-2 sm:grid-cols-3">
                    <select
                      value={newEvKind}
                      onChange={(e) => setNewEvKind(e.target.value as EvidenceKind)}
                      className="rounded-lg border border-[#D4CEC4] bg-[#F7F6F3] px-2.5 py-1.5 text-xs text-[#0F0E0D]"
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
                      className="rounded-xl border border-[#D4CEC4] bg-white/85 px-3 py-1.5 text-xs text-[#0F0E0D] outline-none sm:col-span-2"
                    />
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <input
                      type="text"
                      value={newEvSummary}
                      onChange={(e) => setNewEvSummary(e.target.value)}
                      placeholder="What does this evidence prove?"
                      className="min-w-[200px] flex-1 rounded-xl border border-[#D4CEC4] bg-white/85 px-3 py-1.5 text-xs text-[#0F0E0D] outline-none"
                    />
                    <button
                      type="submit"
                      className="btn-gloss-gold inline-flex items-center gap-1 rounded-xl px-3.5 py-1.5 text-xs font-bold"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Attach Evidence
                    </button>
                  </div>
                  {evError && <p className="text-[11px] text-[#B91C1C]">{evError}</p>}
                </form>
              </div>
            </>
          ) : (
            <p className="text-sm text-[#767169]">No active requirements available yet.</p>
          )}
        </div>
      </div>

      {/* 7-Question Verification Integrity Audit */}
      <div className="rounded-2xl border border-[#E6E2DA] bg-[#FFFFFF] p-5 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E6E2DA] pb-4">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-widest text-[#767169]">
              Traceable Verification Integrity
            </p>
            <h2 className="mt-1 font-display text-lg font-semibold text-[#0F0E0D]">
              7-Question ProofChain Integrity Audit
            </h2>
            <p className="mt-0.5 text-xs text-[#4F4B45]">
              Deterministic audit answering approval, evidence verification, passing tests, incomplete gaps, change invalidation, and release verdict.
            </p>
          </div>
          <span
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold ${
              integrity.isReleaseReady
                ? 'border-[#15803D]/30 bg-[#F0FDF4] text-[#166534]'
                : integrity.releaseVerdictLabel === 'Blocked'
                ? 'border-[#B91C1C]/30 bg-[#FEF2F2] text-[#B91C1C]'
                : 'border-[#CA8A04]/40 bg-[#FDF2E4] text-[#9A3F0B]'
            }`}
          >
            {integrity.isReleaseReady ? <CheckCircle2 className="h-3.5 w-3.5" /> : <ShieldAlert className="h-3.5 w-3.5" />}
            {integrity.releaseVerdictLabel}
          </span>
        </div>

        <div className="grid gap-3 md:grid-cols-2">
          {integrity.questions.map((q) => (
            <div
              key={q.id}
              className={`rounded-xl border p-3.5 ${
                q.status === 'pass'
                  ? 'border-[#E6E2DA] bg-[#F7F6F3]'
                  : q.status === 'fail'
                  ? 'border-[#B91C1C]/25 bg-[#FEF2F2]/60'
                  : 'border-[#CA8A04]/30 bg-[#FDF2E4]/60'
              } ${q.id === 'release_ready' ? 'md:col-span-2' : ''}`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-semibold text-[#0F0E0D]">{q.question}</p>
                <span
                  className={`font-mono text-[11px] font-semibold ${
                    q.status === 'pass' ? 'text-[#166534]' : q.status === 'fail' ? 'text-[#B91C1C]' : 'text-[#9A3F0B]'
                  }`}
                >
                  {q.headline}
                </span>
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-[#4F4B45]">{q.detail}</p>
              {q.requirementIds.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {q.requirementIds.slice(0, 6).map((rid) => (
                    <button
                      key={rid}
                      type="button"
                      onClick={() => setSelectedReqId(rid)}
                      className="rounded border border-[#D4CEC4] bg-[#FFFFFF] px-2 py-0.5 font-mono text-[10px] font-medium text-[#0F0E0D] hover:border-[#0F0E0D]"
                    >
                      {rid}
                    </button>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>

        {/* Per-Requirement Filterable Integrity Table */}
        <div className="space-y-3 pt-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[#767169]">
              Requirement Integrity Matrix ({filteredAuditRows.length})
            </h3>
            <div className="flex flex-wrap gap-1.5">
              {(['all', 'Invalidated', 'Blocked', 'Incomplete', 'Verified'] as const).map((filterKey) => (
                <button
                  key={filterKey}
                  type="button"
                  onClick={() => setAuditFilter(filterKey)}
                  className={`rounded-lg border px-2.5 py-1 text-[11px] font-medium ${
                    auditFilter === filterKey
                      ? 'border-[#0F0E0D] bg-[#0F0E0D] text-white'
                      : 'border-[#E6E2DA] bg-[#F7F6F3] text-[#4F4B45] hover:text-[#0F0E0D]'
                  }`}
                >
                  {filterKey === 'all' ? 'All' : filterKey}
                </button>
              ))}
            </div>
          </div>

          <div className="overflow-x-auto rounded-xl border border-[#E6E2DA]">
            <table className="w-full border-collapse text-left text-xs">
              <thead className="bg-[#F7F6F3] text-[11px] uppercase tracking-wider text-[#767169]">
                <tr>
                  <th className="px-3 py-2.5 font-semibold">Requirement</th>
                  <th className="px-3 py-2.5 font-semibold">Client Approval</th>
                  <th className="px-3 py-2.5 font-semibold">Evidence &amp; Why</th>
                  <th className="px-3 py-2.5 font-semibold">Tests</th>
                  <th className="px-3 py-2.5 font-semibold">Integrity Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E6E2DA] bg-[#FFFFFF]">
                {filteredAuditRows.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-3 py-4 text-center text-xs text-[#767169]">
                      No requirements match this filter.
                    </td>
                  </tr>
                ) : (
                  filteredAuditRows.map((row) => (
                    <tr
                      key={row.requirementId}
                      onClick={() => setSelectedReqId(row.requirementId)}
                      className={`cursor-pointer transition-colors hover:bg-[#F7F6F3] ${
                        effectiveSelectedId === row.requirementId ? 'bg-[#F2F0EB]' : ''
                      }`}
                    >
                      <td className="px-3 py-2.5 align-top">
                        <div className="font-mono text-[11px] font-semibold text-[#0F0E0D]">{row.requirementId}</div>
                        <div className="mt-0.5 font-medium text-[#0F0E0D]">{row.title}</div>
                      </td>
                      <td className="px-3 py-2.5 align-top text-[#4F4B45]">{row.clientApproval}</td>
                      <td className="px-3 py-2.5 align-top max-w-xs text-[#4F4B45]">
                        <div className="font-mono text-[11px] text-[#0F0E0D]">
                          {row.verifiedEvidenceCount} verified / {row.unverifiedEvidenceCount} unverified
                        </div>
                        <div className="mt-0.5 text-[11px] leading-snug text-[#767169]">{row.evidenceReason}</div>
                      </td>
                      <td className="px-3 py-2.5 align-top font-mono text-[11px] text-[#0F0E0D]">
                        {row.passedTestsCount}/{row.totalTestsCount} passed
                      </td>
                      <td className="px-3 py-2.5 align-top">
                        <span
                          className={`inline-block font-mono text-[11px] font-semibold ${
                            row.rowStatus === 'Verified'
                              ? 'text-[#166534]'
                              : row.rowStatus === 'Invalidated'
                              ? 'text-[#9A3F0B]'
                              : row.rowStatus === 'Blocked'
                              ? 'text-[#B91C1C]'
                              : 'text-[#4F4B45]'
                          }`}
                        >
                          {row.rowStatus}
                        </span>
                        {row.incompleteReasons.length > 0 && (
                          <div className="mt-0.5 text-[11px] text-[#767169]">
                            {row.incompleteReasons.slice(0, 2).join('; ')}
                          </div>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Release Blockers Summary */}
      <div className="rounded-xl border border-[#E6E2DA] bg-[#FFFFFF] p-4">
        <div className="flex items-center gap-2">
          {readiness.isReleaseReady ? (
            <CheckCircle2 className="h-4 w-4 text-[#0F0E0D]" />
          ) : (
            <ShieldAlert className="h-4 w-4 text-[#854D0E]" />
          )}
          <h2 className="text-xs font-semibold uppercase tracking-wider text-[#4F4B45]">
            Release Readiness Blockers ({readiness.blockers.length})
          </h2>
        </div>
        {readiness.blockers.length === 0 ? (
          <p className="mt-2 text-xs text-[#0F0E0D]">
            Every active requirement has confirmed scope, linked tasks, passing tests, and verified evidence with zero outdated nodes.
          </p>
        ) : (
          <ul className="mt-2 grid gap-1.5 text-xs text-[#4F4B45] sm:grid-cols-2">
            {readiness.blockers.map((b, i) => (
              <li key={i} className="flex items-start gap-2">
                <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-[#DF691B]" />
                <span>{b}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
