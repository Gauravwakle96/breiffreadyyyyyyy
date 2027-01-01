import React from 'react';
import { Loader2, RefreshCw, Sparkles } from 'lucide-react';
import type { Project, ProjectBlueprint } from '../../types/buildsignal';

export function BlueprintView({
  project,
  isGenerating,
  onRegenerate,
  onUpdateBlueprint,
}: {
  project: Project;
  isGenerating: boolean;
  onRegenerate: (mode: 'gemini' | 'deterministic') => void;
  onUpdateBlueprint: (patch: Partial<ProjectBlueprint>) => void;
}) {
  const bp = project.blueprint;

  return (
    <div className="space-y-6 view-enter">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-100">Project Blueprint</h1>
          <p className="text-sm text-slate-400 mt-1">
            Editable implementation specification strictly separating confirmed scope from proposed recommendations and unresolved questions.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 no-print">
          <button
            type="button"
            disabled={isGenerating}
            onClick={() => onRegenerate('gemini')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-[#22D3EE] text-[#07090F] rounded-md hover:bg-cyan-300 disabled:opacity-50 whitespace-nowrap"
          >
            {isGenerating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
            Regenerate (Gemini)
          </button>
          <button
            type="button"
            disabled={isGenerating}
            onClick={() => onRegenerate('deterministic')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-200 border border-[#1F293D] rounded-md hover:bg-[#141B2B] whitespace-nowrap"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Rebuild from Confirmed State
          </button>
        </div>
      </div>

      {!bp ? (
        <div className="bg-[#0E131F] border border-[#1F293D] rounded-lg p-10 text-center">
          <p className="text-sm text-slate-300">No blueprint generated yet.</p>
          <button
            type="button"
            onClick={() => onRegenerate('deterministic')}
            className="mt-4 px-4 py-2 text-xs font-medium bg-[#22D3EE] text-[#07090F] rounded-md"
          >
            Generate Blueprint Now
          </button>
        </div>
      ) : (
        <div className="space-y-5">
          <div className="bg-[#0E131F] border border-[#1F293D] rounded-lg p-5 space-y-4 print-surface">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400 border-b border-[#1F293D] pb-3">
              <span>Source: {bp.source} · Version v{project.currentVersion}</span>
              <span className="font-mono">{new Date(bp.generatedAt).toLocaleString()}</span>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1.5">Overview (Editable)</label>
              <textarea
                value={bp.overview}
                rows={3}
                onChange={(e) => onUpdateBlueprint({ overview: e.target.value })}
                className="w-full px-3 py-2 text-sm bg-[#07090F] border border-[#1F293D] rounded-md text-slate-100 leading-relaxed"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1.5">Business Objective (Editable)</label>
              <input
                value={bp.businessObjective}
                onChange={(e) => onUpdateBlueprint({ businessObjective: e.target.value })}
                className="w-full px-3 py-2 text-sm bg-[#07090F] border border-[#1F293D] rounded-md text-slate-100"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div className="bg-[#0E131F] border border-[#1F293D] rounded-lg p-5 print-surface">
              <h2 className="text-sm font-semibold text-emerald-400 mb-3">Confirmed Scope</h2>
              <ul className="space-y-1.5 text-xs text-slate-200 list-disc list-inside">
                {bp.confirmedScope.length > 0 ? (
                  bp.confirmedScope.map((item, i) => <li key={i}>{item}</li>)
                ) : (
                  <li className="text-slate-400 list-none">No requirements confirmed yet.</li>
                )}
              </ul>
            </div>

            <div className="bg-[#0E131F] border border-[#1F293D] rounded-lg p-5 print-surface">
              <h2 className="text-sm font-semibold text-violet-300 mb-3">Proposed Decisions (Not Confirmed)</h2>
              <ul className="space-y-1.5 text-xs text-slate-200 list-disc list-inside">
                {bp.proposedDecisions.length > 0 ? (
                  bp.proposedDecisions.map((item, i) => <li key={i}>{item}</li>)
                ) : (
                  <li className="text-slate-400 list-none">None pending.</li>
                )}
              </ul>
            </div>

            <div className="bg-[#0E131F] border border-[#1F293D] rounded-lg p-5 print-surface">
              <h2 className="text-sm font-semibold text-slate-100 mb-3">User Personas</h2>
              <ul className="space-y-1.5 text-xs text-slate-300 list-disc list-inside">
                {bp.userPersonas.map((p, i) => <li key={i}>{p}</li>)}
              </ul>
            </div>

            <div className="bg-[#0E131F] border border-[#1F293D] rounded-lg p-5 print-surface">
              <h2 className="text-sm font-semibold text-slate-100 mb-3">Technical Constraints</h2>
              <ul className="space-y-1.5 text-xs text-slate-300 list-disc list-inside">
                {bp.technicalConstraints.map((c, i) => <li key={i}>{c}</li>)}
              </ul>
            </div>
          </div>

          <div className="bg-[#0E131F] border border-[#1F293D] rounded-lg p-5 print-surface">
            <h2 className="text-sm font-semibold text-slate-100 mb-3">User Stories</h2>
            <ul className="space-y-2 text-xs text-slate-200 list-disc list-inside">
              {bp.userStories.length > 0 ? (
                bp.userStories.map((s, i) => <li key={i} className="leading-relaxed">{s}</li>)
              ) : (
                <li className="text-slate-400 list-none">Confirm requirements to populate user stories.</li>
              )}
            </ul>
          </div>

          {/* Phases (explicitly marked estimates) */}
          <div className="bg-[#0E131F] border border-[#1F293D] rounded-lg p-5 print-surface">
            <h2 className="text-sm font-semibold text-slate-100 mb-4">Suggested Implementation Sequence (Estimates)</h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {bp.phases.map((p, i) => (
                <div key={i} className="border border-[#1F293D] bg-[#07090F] rounded-md p-4">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-mono text-[#22D3EE]">{p.phase}</span>
                    <span className="text-slate-400">{p.estimatedDurationLabel}</span>
                  </div>
                  <h3 className="mt-2 text-sm font-semibold text-slate-100">{p.title}</h3>
                  <p className="mt-1 text-xs text-slate-400">{p.objective}</p>
                  <ul className="mt-3 space-y-1 text-xs text-slate-300 list-disc list-inside">
                    {p.deliverables.map((d, j) => <li key={j}>{d}</li>)}
                  </ul>
                </div>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div className="bg-[#0E131F] border border-[#1F293D] rounded-lg p-5 print-surface">
              <h2 className="text-sm font-semibold text-slate-100 mb-3">Out of Scope (Exclusions)</h2>
              <ul className="space-y-1.5 text-xs text-slate-300 list-disc list-inside">
                {bp.outOfScope.map((o, i) => <li key={i}>{o}</li>)}
              </ul>
            </div>
            <div className="bg-[#0E131F] border border-[#1F293D] rounded-lg p-5 print-surface">
              <h2 className="text-sm font-semibold text-amber-400 mb-3">Outstanding Questions (To Be Confirmed)</h2>
              <ul className="space-y-1.5 text-xs text-slate-300 list-disc list-inside">
                {bp.outstandingQuestions.length > 0 ? (
                  bp.outstandingQuestions.map((q, i) => <li key={i}>{q}</li>)
                ) : (
                  <li className="text-emerald-400 list-none">All questions resolved.</li>
                )}
              </ul>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
