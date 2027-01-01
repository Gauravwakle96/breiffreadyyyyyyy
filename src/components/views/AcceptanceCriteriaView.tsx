import React, { useState } from 'react';
import { CheckCircle2, Loader2, Plus, Sparkles, Trash2, XCircle } from 'lucide-react';
import type { AcceptanceCriterion, Project, TestExecutionStatus } from '../../types/buildsignal';
import { evaluateTestability } from '../../engine/deterministic';
import { TestabilityText } from '../shared/UiPrimitives';

export function AcceptanceCriteriaView({
  project,
  isGenerating,
  onUpdateCriterion,
  onAddCriterion,
  onDeleteCriterion,
  onGenerateCriteria,
}: {
  project: Project;
  isGenerating: boolean;
  onUpdateCriterion: (id: string, patch: Partial<AcceptanceCriterion>) => void;
  onAddCriterion: (criterion: Omit<AcceptanceCriterion, 'id' | 'testability'>) => void;
  onDeleteCriterion: (id: string) => void;
  onGenerateCriteria: (requirementId: string, mode: 'gemini' | 'deterministic') => void;
}) {
  const [reqFilter, setReqFilter] = useState<string>('ALL');
  const [targetReqId, setTargetReqId] = useState<string>(project.requirements[0]?.id || '');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [showNew, setShowNew] = useState(false);

  const [newGiven, setNewGiven] = useState('');
  const [newWhen, setNewWhen] = useState('');
  const [newThen, setNewThen] = useState('');
  const [newMethod, setNewMethod] = useState('');

  const visible = project.acceptanceCriteria.filter((c) =>
    reqFilter === 'ALL' ? true : c.requirementId === reqFilter
  );

  const testableCount = project.acceptanceCriteria.filter((c) => c.testability.status === 'Potentially Testable').length;
  const partialCount = project.acceptanceCriteria.filter((c) => c.testability.status === 'Partially Testable').length;
  const untestableCount = project.acceptanceCriteria.filter((c) => c.testability.status === 'Not Testable').length;

  function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!newThen.trim() || !targetReqId) return;
    onAddCriterion({
      requirementId: targetReqId,
      given: newGiven.trim() || 'Staging environment is active',
      when: newWhen.trim() || 'User triggers the workflow',
      then: newThen.trim(),
      expectedOutcome: newThen.trim(),
      verificationMethod: newMethod.trim() || 'To be confirmed',
      priority: 'High',
      caseType: 'Happy Path',
      approvalStatus: 'Pending',
      executionStatus: 'Not Executed',
    });
    setNewGiven('');
    setNewWhen('');
    setNewThen('');
    setNewMethod('');
    setShowNew(false);
  }

  return (
    <div className="space-y-6 view-enter">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-100">Acceptance Criteria & Testability</h1>
          <p className="text-sm text-slate-400 mt-1">
            Every criterion is scored deterministically for measurable outcomes and verification methods. Tests default to <span className="text-slate-200">Not Executed</span> until actually run.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={targetReqId}
            onChange={(e) => setTargetReqId(e.target.value)}
            className="px-3 py-1.5 text-xs bg-[#0E131F] border border-[#1F293D] rounded-md text-slate-100 max-w-[220px]"
          >
            {project.requirements.map((r) => (
              <option key={r.id} value={r.id}>
                {r.id}: {r.title}
              </option>
            ))}
          </select>
          <button
            type="button"
            disabled={isGenerating || !targetReqId}
            onClick={() => onGenerateCriteria(targetReqId, 'gemini')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#22D3EE] text-[#07090F] rounded-md hover:bg-cyan-300 disabled:opacity-50 whitespace-nowrap"
          >
            {isGenerating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
            Generate (Gemini)
          </button>
          <button
            type="button"
            onClick={() => setShowNew((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-200 border border-[#1F293D] rounded-md hover:bg-[#141B2B] whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Criterion
          </button>
        </div>
      </div>

      {/* Deterministic Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="bg-[#0E131F] border border-[#1F293D] rounded-lg p-4">
          <p className="text-xs text-slate-400">Potentially Testable</p>
          <p className="mt-1 font-mono text-xl font-semibold text-emerald-400 tabular-nums">{testableCount}</p>
        </div>
        <div className="bg-[#0E131F] border border-[#1F293D] rounded-lg p-4">
          <p className="text-xs text-slate-400">Partially Testable</p>
          <p className="mt-1 font-mono text-xl font-semibold text-amber-400 tabular-nums">{partialCount}</p>
        </div>
        <div className="bg-[#0E131F] border border-[#1F293D] rounded-lg p-4">
          <p className="text-xs text-slate-400">Not Testable (Missing Thresholds)</p>
          <p className="mt-1 font-mono text-xl font-semibold text-rose-400 tabular-nums">{untestableCount}</p>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs text-slate-400">Filter by requirement:</span>
        <select
          value={reqFilter}
          onChange={(e) => setReqFilter(e.target.value)}
          className="px-3 py-1.5 text-xs bg-[#0E131F] border border-[#1F293D] rounded-md text-slate-100"
        >
          <option value="ALL">All Requirements ({project.acceptanceCriteria.length})</option>
          {project.requirements.map((r) => (
            <option key={r.id} value={r.id}>
              {r.id}: {r.title}
            </option>
          ))}
        </select>
      </div>

      {showNew && (
        <form onSubmit={handleCreate} className="bg-[#0E131F] border border-[#1F293D] rounded-lg p-5 grid grid-cols-1 md:grid-cols-2 gap-3">
          <div className="md:col-span-2 text-sm font-semibold text-slate-100">
            New Criterion for {targetReqId}
          </div>
          <input
            value={newGiven}
            onChange={(e) => setNewGiven(e.target.value)}
            placeholder="Given (precondition)..."
            className="px-3 py-2 text-xs bg-[#07090F] border border-[#1F293D] rounded-md text-slate-100"
          />
          <input
            value={newWhen}
            onChange={(e) => setNewWhen(e.target.value)}
            placeholder="When (trigger action)..."
            className="px-3 py-2 text-xs bg-[#07090F] border border-[#1F293D] rounded-md text-slate-100"
          />
          <input
            value={newThen}
            onChange={(e) => setNewThen(e.target.value)}
            placeholder="Then (measurable outcome, e.g., return HTTP 401 within 500ms) *"
            className="px-3 py-2 text-xs bg-[#07090F] border border-[#1F293D] rounded-md text-slate-100 md:col-span-2"
          />
          <input
            value={newMethod}
            onChange={(e) => setNewMethod(e.target.value)}
            placeholder="Verification method (e.g., Automated integration test)"
            className="px-3 py-2 text-xs bg-[#07090F] border border-[#1F293D] rounded-md text-slate-100"
          />
          <div className="flex items-center justify-end gap-2">
            <button type="button" onClick={() => setShowNew(false)} className="px-3 py-2 text-xs text-slate-400">
              Cancel
            </button>
            <button type="submit" className="px-4 py-2 text-xs font-medium bg-[#22D3EE] text-[#07090F] rounded-md hover:bg-cyan-300">
              Save & Score
            </button>
          </div>
        </form>
      )}

      {/* Criteria List */}
      <div className="space-y-4">
        {visible.length === 0 ? (
          <div className="bg-[#0E131F] border border-[#1F293D] rounded-lg p-10 text-center text-sm text-slate-400">
            No acceptance criteria linked to this filter yet.
          </div>
        ) : (
          visible.map((c) => {
            const isEditing = editingId === c.id;
            const liveTest = evaluateTestability({
              given: c.given,
              when: c.when,
              then: c.then,
              expectedOutcome: c.expectedOutcome,
              verificationMethod: c.verificationMethod,
            });
            return (
              <div key={c.id} className="bg-[#0E131F] border border-[#1F293D] rounded-lg p-5 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#1F293D] pb-3">
                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs">
                    <span className="font-mono text-slate-300 font-semibold tabular-nums">{c.id}</span>
                    <span className="text-slate-600">·</span>
                    <span className="font-mono text-[#22D3EE] tabular-nums">{c.requirementId}</span>
                    <span className="text-slate-600">·</span>
                    <span className="text-slate-400">{c.caseType}</span>
                    <span className="text-slate-600">·</span>
                    <TestabilityText status={liveTest.status} />
                    <span className="font-mono text-slate-400 tabular-nums">({liveTest.score}/100)</span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      aria-label={`Execution status for ${c.id}`}
                      value={c.executionStatus}
                      onChange={(e) =>
                        onUpdateCriterion(c.id, { executionStatus: e.target.value as TestExecutionStatus })
                      }
                      className="px-2 py-1 text-xs bg-[#07090F] border border-[#1F293D] rounded text-slate-200"
                    >
                      <option value="Not Executed">Not Executed</option>
                      <option value="Passed">Passed (Verified)</option>
                      <option value="Failed">Failed</option>
                      <option value="Blocked">Blocked</option>
                    </select>
                    <button
                      type="button"
                      onClick={() => onUpdateCriterion(c.id, { approvalStatus: 'Approved' })}
                      className={`p-1.5 rounded ${c.approvalStatus === 'Approved' ? 'text-emerald-400' : 'text-slate-400 hover:text-emerald-300'}`}
                      title="Approve criterion"
                      aria-label={`Approve ${c.id}`}
                    >
                      <CheckCircle2 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onUpdateCriterion(c.id, { approvalStatus: 'Rejected' })}
                      className={`p-1.5 rounded ${c.approvalStatus === 'Rejected' ? 'text-red-400' : 'text-slate-400 hover:text-red-300'}`}
                      title="Reject criterion"
                      aria-label={`Reject ${c.id}`}
                    >
                      <XCircle className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingId(isEditing ? null : c.id)}
                      className="px-2.5 py-1 text-xs text-slate-300 border border-[#1F293D] rounded hover:bg-[#141B2B]"
                    >
                      {isEditing ? 'Done' : 'Edit'}
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteCriterion(c.id)}
                      className="p-1.5 text-slate-400 hover:text-red-400 rounded"
                      aria-label={`Delete ${c.id}`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {isEditing ? (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                    <div>
                      <label className="block text-slate-400 mb-1">Given</label>
                      <input
                        value={c.given}
                        onChange={(e) => onUpdateCriterion(c.id, { given: e.target.value })}
                        className="w-full px-3 py-1.5 bg-[#07090F] border border-[#2E3D59] rounded text-slate-100"
                      />
                    </div>
                    <div>
                      <label className="block text-slate-400 mb-1">When</label>
                      <input
                        value={c.when}
                        onChange={(e) => onUpdateCriterion(c.id, { when: e.target.value })}
                        className="w-full px-3 py-1.5 bg-[#07090F] border border-[#2E3D59] rounded text-slate-100"
                      />
                    </div>
                    <div className="md:col-span-2">
                      <label className="block text-slate-400 mb-1">Then</label>
                      <input
                        value={c.then}
                        onChange={(e) =>
                          onUpdateCriterion(c.id, { then: e.target.value, expectedOutcome: e.target.value })
                        }
                        className="w-full px-3 py-1.5 bg-[#07090F] border border-[#2E3D59] rounded text-slate-100"
                      />
                    </div>
                    <div className="md:col-span-2">
                      <label className="block text-slate-400 mb-1">Verification Method</label>
                      <input
                        value={c.verificationMethod}
                        onChange={(e) => onUpdateCriterion(c.id, { verificationMethod: e.target.value })}
                        className="w-full px-3 py-1.5 bg-[#07090F] border border-[#2E3D59] rounded text-slate-100"
                      />
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs leading-relaxed">
                    <div>
                      <span className="font-medium text-slate-400">Given</span>
                      <p className="mt-1 text-slate-200">{c.given}</p>
                    </div>
                    <div>
                      <span className="font-medium text-slate-400">When</span>
                      <p className="mt-1 text-slate-200">{c.when}</p>
                    </div>
                    <div>
                      <span className="font-medium text-slate-400">Then</span>
                      <p className="mt-1 text-slate-100">{c.then}</p>
                    </div>
                  </div>
                )}

                <div className="pt-3 border-t border-[#1F293D] flex flex-col md:flex-row md:items-center justify-between gap-2 text-xs">
                  <div className="text-slate-400">
                    <span className="text-slate-300 font-medium">Verification:</span> {c.verificationMethod} ·{' '}
                    <span>{liveTest.reason}</span>
                  </div>
                  {liveTest.missingElements.length > 0 && (
                    <span className="text-amber-300">
                      Suggested fix: {liveTest.suggestedClarification}
                    </span>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
