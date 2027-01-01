import React, { useState } from 'react';
import { CheckCircle2, CircleHelp, Loader2, Sparkles } from 'lucide-react';
import type { Project, ScenarioGroup } from '../../types/buildsignal';

export function ScenarioSimulatorView({
  project,
  isGenerating,
  onSelectOption,
  onToggleClarification,
  onGenerateScenarioForReq,
}: {
  project: Project;
  isGenerating: boolean;
  onSelectOption: (scenarioId: string, optionId: string) => void;
  onToggleClarification: (scenarioId: string, flag: boolean) => void;
  onGenerateScenarioForReq: (requirementId: string, mode: 'gemini' | 'deterministic') => void;
}) {
  const [activeId, setActiveId] = useState<string>(project.scenarioGroups[0]?.id || '');
  const [targetReqId, setTargetReqId] = useState<string>(project.requirements[0]?.id || '');

  React.useEffect(() => {
    if (!project.scenarioGroups.some((s) => s.id === activeId)) {
      setActiveId(project.scenarioGroups[0]?.id || '');
    }
  }, [project.id, project.scenarioGroups, activeId]);

  const activeGroup: ScenarioGroup | undefined =
    project.scenarioGroups.find((s) => s.id === activeId) || project.scenarioGroups[0];
  const linkedReq = activeGroup
    ? project.requirements.find((r) => r.id === activeGroup.requirementId)
    : undefined;

  return (
    <div className="space-y-6 view-enter">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-100">Scenario Simulator</h1>
          <p className="text-sm text-slate-400 mt-1">
            Compare plausible interpretations of vague requirements before coding begins. Planning estimates are illustrative — never presented as executed load tests.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={targetReqId}
            onChange={(e) => setTargetReqId(e.target.value)}
            className="px-3 py-1.5 text-xs bg-[#0E131F] border border-[#1F293D] rounded-md text-slate-100 max-w-[240px]"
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
            onClick={() => onGenerateScenarioForReq(targetReqId, 'gemini')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#22D3EE] text-[#07090F] rounded-md hover:bg-cyan-300 disabled:opacity-50 whitespace-nowrap"
          >
            {isGenerating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
            Generate (Gemini)
          </button>
        </div>
      </div>

      {project.scenarioGroups.length === 0 ? (
        <div className="bg-[#0E131F] border border-[#1F293D] rounded-lg p-10 text-center">
          <p className="text-sm text-slate-300">No scenario simulations created yet for this project.</p>
          <p className="text-xs text-slate-400 mt-1">
            Choose a requirement above and generate alternative interpretations.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Ambiguity Queue */}
          <div className="lg:col-span-4 bg-[#0E131F] border border-[#1F293D] rounded-lg overflow-hidden self-start">
            <div className="px-4 py-3 border-b border-[#1F293D] text-xs font-medium text-slate-300">
              Ambiguous Requirements ({project.scenarioGroups.length})
            </div>
            <div className="divide-y divide-[#1F293D]">
              {project.scenarioGroups.map((s) => {
                const selected = s.id === activeGroup?.id;
                const locked = Boolean(s.selectedOptionId);
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setActiveId(s.id)}
                    className={`w-full text-left px-4 py-3.5 transition-colors ${
                      selected ? 'bg-[#141B2B]' : 'hover:bg-[#141B2B]/50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-mono text-slate-400 tabular-nums">{s.requirementId} · {s.domain}</span>
                      {locked ? (
                        <span className="inline-flex items-center gap-1 text-emerald-400 font-medium">
                          <CheckCircle2 className="w-3.5 h-3.5" /> Locked
                        </span>
                      ) : s.requiresClientClarification ? (
                        <span className="inline-flex items-center gap-1 text-amber-400 font-medium">
                          <CircleHelp className="w-3.5 h-3.5" /> Client Ask
                        </span>
                      ) : (
                        <span className="text-slate-400">Open</span>
                      )}
                    </div>
                    <p className="mt-1 text-sm font-medium text-slate-100">“{s.ambiguousPhrase}”</p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Comparison Cards */}
          {activeGroup && (
            <div className="lg:col-span-8 space-y-5">
              <div className="bg-[#0E131F] border border-[#1F293D] rounded-lg p-5">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-mono text-[#22D3EE] tabular-nums">
                      {activeGroup.id} · Links to {activeGroup.requirementId} · {activeGroup.domain}
                    </p>
                    <h2 className="mt-1 text-lg font-semibold text-slate-100">
                      Ambiguous Phrase: “{activeGroup.ambiguousPhrase}”
                    </h2>
                    <p className="mt-1.5 text-xs text-slate-300 leading-relaxed">
                      {activeGroup.whyAmbiguous}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      onToggleClarification(activeGroup.id, !activeGroup.requiresClientClarification)
                    }
                    className={`px-3 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 ${
                      activeGroup.requiresClientClarification
                        ? 'border-amber-500/50 text-amber-300 bg-amber-500/10'
                        : 'border-[#1F293D] text-slate-300 hover:bg-[#141B2B]'
                    }`}
                  >
                    {activeGroup.requiresClientClarification ? 'Flagged for Client' : 'Ask Client'}
                  </button>
                </div>

                {linkedReq && (
                  <div className="mt-4 pt-3 border-t border-[#1F293D] text-xs">
                    <span className="text-slate-400">Current requirement text: </span>
                    <span className="text-slate-200">{linkedReq.description}</span>
                  </div>
                )}
              </div>

              {/* Options Grid */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {activeGroup.options.map((opt) => {
                  const isChosen = activeGroup.selectedOptionId === opt.id;
                  return (
                    <div
                      key={opt.id}
                      className={`bg-[#0E131F] border rounded-lg p-5 flex flex-col justify-between transition-colors ${
                        isChosen ? 'border-emerald-500/70' : 'border-[#1F293D]'
                      }`}
                    >
                      <div className="space-y-3">
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="text-sm font-semibold text-slate-100">{opt.label}</h3>
                          <span className="text-xs text-violet-300 whitespace-nowrap shrink-0">
                            {opt.complexityImpact} complexity
                          </span>
                        </div>
                        <p className="text-xs text-slate-300 leading-relaxed">{opt.summary}</p>

                        <div className="space-y-2 pt-2 border-t border-[#1F293D] text-xs">
                          <div>
                            <p className="text-slate-400 font-medium">Target SLA / Behavior</p>
                            <p className="text-slate-200 mt-0.5">{opt.performanceTarget}</p>
                          </div>
                          <div>
                            <p className="text-slate-400 font-medium">Infrastructure (illustrative estimate)</p>
                            <p className="text-slate-300 mt-0.5">{opt.infrastructure}</p>
                          </div>
                          <div>
                            <p className="text-slate-400 font-medium">Technical Changes</p>
                            <ul className="list-disc list-inside text-slate-300 mt-0.5 space-y-0.5">
                              {opt.technicalChanges.map((tc, idx) => (
                                <li key={idx}>{tc}</li>
                              ))}
                            </ul>
                          </div>
                          <div>
                            <p className="text-slate-400 font-medium">Required Testing</p>
                            <p className="text-slate-300 mt-0.5">{opt.testingRequired}</p>
                          </div>
                          {opt.unverifiedAssumptions.length > 0 && (
                            <div>
                              <p className="text-amber-400 font-medium">Unverified Assumptions</p>
                              <p className="text-slate-300 mt-0.5">{opt.unverifiedAssumptions.join(' · ')}</p>
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="mt-5 pt-4 border-t border-[#1F293D] space-y-3">
                        <div className="text-xs">
                          <span className="text-slate-400">Rewritten measurable requirement:</span>
                          <p className="mt-1 text-slate-100 bg-[#07090F] border border-[#1F293D] rounded p-2.5 leading-relaxed">
                            {opt.rewrittenRequirement}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => onSelectOption(activeGroup.id, opt.id)}
                          className={`w-full px-4 py-2 text-xs font-medium rounded-md transition-colors ${
                            isChosen
                              ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                              : 'bg-[#22D3EE] text-[#07090F] hover:bg-cyan-300'
                          }`}
                        >
                          {isChosen ? 'Selected & Applied to Requirement' : 'Select This Interpretation'}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Decision History Log */}
              <div className="bg-[#0E131F] border border-[#1F293D] rounded-lg p-5">
                <h3 className="text-sm font-semibold text-slate-100 mb-3">Decision History</h3>
                {project.decisions.filter((d) => d.entityType === 'scenario').length === 0 ? (
                  <p className="text-xs text-slate-400">
                    No scenario decisions recorded yet. Select an interpretation above to log a baseline update.
                  </p>
                ) : (
                  <div className="divide-y divide-[#1F293D] text-xs">
                    {project.decisions
                      .filter((d) => d.entityType === 'scenario')
                      .map((d) => (
                        <div key={d.id} className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                          <div>
                            <span className="font-mono text-slate-400 mr-2">{d.relatedEntityId}</span>
                            <span className="font-medium text-slate-100">{d.decision}</span>
                            <p className="text-slate-400 mt-0.5">{d.explanation}</p>
                          </div>
                          <span className="font-mono text-[11px] text-slate-500 whitespace-nowrap">
                            {new Date(d.createdAt).toLocaleString()}
                          </span>
                        </div>
                      ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
