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
          <h1 className="text-2xl font-bold text-[#0F0E0D]">Scenario Simulator</h1>
          <p className="text-sm text-[#767169] mt-1">
            Compare plausible interpretations of vague requirements before coding begins. Planning estimates are illustrative — never presented as executed load tests.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={targetReqId}
            onChange={(e) => setTargetReqId(e.target.value)}
            className="px-3 py-1.5 text-xs bg-[#FFFFFF] border border-[#E6E2DA] rounded-md text-[#0F0E0D] max-w-[240px]"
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
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#0F0E0D] text-white rounded-md hover:bg-[#232220] disabled:opacity-50 whitespace-nowrap"
          >
            {isGenerating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
            Generate (Gemini)
          </button>
        </div>
      </div>

      {project.scenarioGroups.length === 0 ? (
        <div className="bg-[#FFFFFF] border border-[#E6E2DA] rounded-lg p-10 text-center">
          <p className="text-sm text-[#4F4B45]">No scenario simulations created yet for this project.</p>
          <p className="text-xs text-[#767169] mt-1">
            Choose a requirement above and generate alternative interpretations.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Ambiguity Queue */}
          <div className="lg:col-span-4 bg-[#FFFFFF] border border-[#E6E2DA] rounded-lg overflow-hidden self-start">
            <div className="px-4 py-3 border-b border-[#E6E2DA] text-xs font-medium text-[#4F4B45]">
              Ambiguous Requirements ({project.scenarioGroups.length})
            </div>
            <div className="divide-y divide-[#E6E2DA]">
              {project.scenarioGroups.map((s) => {
                const selected = s.id === activeGroup?.id;
                const locked = Boolean(s.selectedOptionId);
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setActiveId(s.id)}
                    className={`w-full text-left px-4 py-3.5 transition-colors ${
                      selected ? 'bg-[#F2F0EB]' : 'hover:bg-[#F2F0EB]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-mono text-[#767169] tabular-nums">{s.requirementId} · {s.domain}</span>
                      {locked ? (
                        <span className="inline-flex items-center gap-1 text-[#0F0E0D] font-medium">
                          <CheckCircle2 className="w-3.5 h-3.5" /> Locked
                        </span>
                      ) : s.requiresClientClarification ? (
                        <span className="inline-flex items-center gap-1 text-[#854D0E] font-medium">
                          <CircleHelp className="w-3.5 h-3.5" /> Client Ask
                        </span>
                      ) : (
                        <span className="text-[#767169]">Open</span>
                      )}
                    </div>
                    <p className="mt-1 text-sm font-medium text-[#0F0E0D]">“{s.ambiguousPhrase}”</p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Comparison Cards */}
          {activeGroup && (
            <div className="lg:col-span-8 space-y-5">
              <div className="bg-[#FFFFFF] border border-[#E6E2DA] rounded-lg p-5">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-mono text-[#0F0E0D] tabular-nums">
                      {activeGroup.id} · Links to {activeGroup.requirementId} · {activeGroup.domain}
                    </p>
                    <h2 className="mt-1 text-lg font-semibold text-[#0F0E0D]">
                      Ambiguous Phrase: “{activeGroup.ambiguousPhrase}”
                    </h2>
                    <p className="mt-1.5 text-xs text-[#4F4B45] leading-relaxed">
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
                        ? 'border-[#CA8A04]/50 text-[#854D0E] bg-[#FDF2E4]'
                        : 'border-[#E6E2DA] text-[#4F4B45] hover:bg-[#F2F0EB]'
                    }`}
                  >
                    {activeGroup.requiresClientClarification ? 'Flagged for Client' : 'Ask Client'}
                  </button>
                </div>

                {linkedReq && (
                  <div className="mt-4 pt-3 border-t border-[#E6E2DA] text-xs">
                    <span className="text-[#767169]">Current requirement text: </span>
                    <span className="text-[#0F0E0D]">{linkedReq.description}</span>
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
                      className={`bg-[#FFFFFF] border rounded-lg p-5 flex flex-col justify-between transition-colors ${
                        isChosen ? 'border-[#0F0E0D]/40' : 'border-[#E6E2DA]'
                      }`}
                    >
                      <div className="space-y-3">
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="text-sm font-semibold text-[#0F0E0D]">{opt.label}</h3>
                          <span className="text-xs text-[#9A3F0B] whitespace-nowrap shrink-0">
                            {opt.complexityImpact} complexity
                          </span>
                        </div>
                        <p className="text-xs text-[#4F4B45] leading-relaxed">{opt.summary}</p>

                        <div className="space-y-2 pt-2 border-t border-[#E6E2DA] text-xs">
                          <div>
                            <p className="text-[#767169] font-medium">Target SLA / Behavior</p>
                            <p className="text-[#0F0E0D] mt-0.5">{opt.performanceTarget}</p>
                          </div>
                          <div>
                            <p className="text-[#767169] font-medium">Infrastructure (illustrative estimate)</p>
                            <p className="text-[#4F4B45] mt-0.5">{opt.infrastructure}</p>
                          </div>
                          <div>
                            <p className="text-[#767169] font-medium">Technical Changes</p>
                            <ul className="list-disc list-inside text-[#4F4B45] mt-0.5 space-y-0.5">
                              {opt.technicalChanges.map((tc, idx) => (
                                <li key={idx}>{tc}</li>
                              ))}
                            </ul>
                          </div>
                          <div>
                            <p className="text-[#767169] font-medium">Required Testing</p>
                            <p className="text-[#4F4B45] mt-0.5">{opt.testingRequired}</p>
                          </div>
                          {opt.unverifiedAssumptions.length > 0 && (
                            <div>
                              <p className="text-[#854D0E] font-medium">Unverified Assumptions</p>
                              <p className="text-[#4F4B45] mt-0.5">{opt.unverifiedAssumptions.join(' · ')}</p>
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="mt-5 pt-4 border-t border-[#E6E2DA] space-y-3">
                        <div className="text-xs">
                          <span className="text-[#767169]">Rewritten measurable requirement:</span>
                          <p className="mt-1 text-[#0F0E0D] bg-[#F7F6F3] border border-[#E6E2DA] rounded p-2.5 leading-relaxed">
                            {opt.rewrittenRequirement}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => onSelectOption(activeGroup.id, opt.id)}
                          className={`w-full px-4 py-2 text-xs font-medium rounded-md transition-colors ${
                            isChosen
                              ? 'bg-[#F2F0EB] text-[#0F0E0D] border border-[#0F0E0D]/40'
                              : 'bg-[#0F0E0D] text-white hover:bg-[#232220]'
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
              <div className="bg-[#FFFFFF] border border-[#E6E2DA] rounded-lg p-5">
                <h3 className="text-sm font-semibold text-[#0F0E0D] mb-3">Decision History</h3>
                {project.decisions.filter((d) => d.entityType === 'scenario').length === 0 ? (
                  <p className="text-xs text-[#767169]">
                    No scenario decisions recorded yet. Select an interpretation above to log a baseline update.
                  </p>
                ) : (
                  <div className="divide-y divide-[#E6E2DA] text-xs">
                    {project.decisions
                      .filter((d) => d.entityType === 'scenario')
                      .map((d) => (
                        <div key={d.id} className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                          <div>
                            <span className="font-mono text-[#767169] mr-2">{d.relatedEntityId}</span>
                            <span className="font-medium text-[#0F0E0D]">{d.decision}</span>
                            <p className="text-[#767169] mt-0.5">{d.explanation}</p>
                          </div>
                          <span className="font-mono text-[11px] text-[#767169] whitespace-nowrap">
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
