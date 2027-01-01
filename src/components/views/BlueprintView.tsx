import React, { useMemo } from 'react';
import { CheckCircle2, Loader2, Lock, RefreshCw, ShieldAlert, Sparkles, Unlock } from 'lucide-react';
import type { Project, ProjectBlueprint } from '../../types/buildsignal';
import { auditProofChainIntegrity } from '../../engine/deterministic';

export type RegenerableBlueprintSection =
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

export function BlueprintView({
  project,
  isGenerating,
  busySection,
  onRegenerate,
  onRegenerateSection,
  onToggleSectionLock,
  onUpdateBlueprint,
}: {
  project: Project;
  isGenerating: boolean;
  busySection: string | null;
  onRegenerate: (mode: 'gemini' | 'deterministic') => void;
  onRegenerateSection: (section: RegenerableBlueprintSection) => void;
  onToggleSectionLock: (section: string) => void;
  onUpdateBlueprint: (patch: Partial<ProjectBlueprint>) => void;
}) {
  const bp = project.blueprint;
  const locked = new Set(project.blueprintApprovedSections || []);
  const integrity = useMemo(() => auditProofChainIntegrity(project), [project]);

  function SectionControls({ section }: { section: RegenerableBlueprintSection }) {
    const isLocked = locked.has(section);
    const isBusy = busySection === section;
    return (
      <div className="flex items-center gap-1.5 no-print">
        <button
          type="button"
          onClick={() => onToggleSectionLock(section)}
          title={isLocked ? 'Unlock section for regeneration' : 'Approve & lock section'}
          className={`btn-spring inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold rounded-md border ${
            isLocked
              ? 'bg-[#F2F0EB] border-[#0F0E0D]/40 text-[#0F0E0D]'
              : 'bg-[#F7F6F3] border-[#E6E2DA] text-[#767169] hover:text-[#0F0E0D]'
          }`}
        >
          {isLocked ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}
          {isLocked ? 'Approved' : 'Lock'}
        </button>
        <button
          type="button"
          disabled={isLocked || isBusy || isGenerating}
          onClick={() => onRegenerateSection(section)}
          title={isLocked ? 'Unlock before regenerating' : 'Regenerate only this section with Gemini'}
          className="btn-spring inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold rounded-md bg-[#FDF2E4] border border-[#F0CAA1] text-[#9A3F0B] hover:bg-[#FEF08A] disabled:opacity-40"
        >
          {isBusy ? <Loader2 className="w-3 h-3 animate-spin" /> : <RefreshCw className="w-3 h-3" />}
          Regen
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6 view-enter">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-[#0F0E0D]">Build-Ready Specification</p>
          <h1 className="text-2xl sm:text-3xl font-bold text-[#0F0E0D] mt-1">Project Blueprint</h1>
          <p className="text-sm text-[#4F4B45] mt-1">
            Lock approved sections so you can regenerate individual drafts without losing confirmed decisions.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 no-print">
          <button
            type="button"
            disabled={isGenerating}
            onClick={() => onRegenerate('gemini')}
            className="btn-spring inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold bg-[#0F0E0D] text-white rounded-xl hover:bg-[#232220] disabled:opacity-50 whitespace-nowrap"
          >
            {isGenerating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
            Regenerate Unlocked (Gemini)
          </button>
          <button
            type="button"
            disabled={isGenerating}
            onClick={() => onRegenerate('deterministic')}
            className="btn-spring inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#0F0E0D] bg-[#FFFFFF] border border-[#D4CEC4] rounded-xl hover:bg-[#F2F0EB] whitespace-nowrap"
          >
            <RefreshCw className="w-3.5 h-3.5 text-[#0F0E0D]" />
            Rebuild from Confirmed State
          </button>
        </div>
      </div>

      {/* ProofChain Integrity & Release Gate Summary */}
      <div
        className={`rounded-2xl border p-4 flex flex-wrap items-center justify-between gap-3 ${
          integrity.isReleaseReady
            ? 'border-[#15803D]/30 bg-[#F0FDF4]'
            : integrity.releaseVerdictLabel === 'Blocked'
            ? 'border-[#B91C1C]/25 bg-[#FEF2F2]'
            : 'border-[#CA8A04]/40 bg-[#FDF2E4]'
        }`}
      >
        <div className="flex items-start gap-2.5 min-w-0 flex-1">
          {integrity.isReleaseReady ? (
            <CheckCircle2 className="w-4 h-4 text-[#166534] shrink-0 mt-0.5" />
          ) : (
            <ShieldAlert className="w-4 h-4 text-[#9A3F0B] shrink-0 mt-0.5" />
          )}
          <div className="min-w-0">
            <p className="text-xs font-bold text-[#0F0E0D]">
              Release Gate: {integrity.releaseVerdictLabel}
            </p>
            <p className="text-xs text-[#4F4B45] mt-0.5">{integrity.releaseVerdictReason}</p>
          </div>
        </div>
        <div className="flex flex-wrap gap-3 font-mono text-[11px] text-[#0F0E0D]">
          <span>Approved: {integrity.approvedRequirementIds.length}/{integrity.rows.length}</span>
          <span>Verified Ev: {integrity.verifiedEvidenceIds.length}</span>
          <span>Passing Tests: {integrity.passingTestIds.length}</span>
          <span>Invalidated: {integrity.invalidatedItems.length}</span>
        </div>
      </div>

      {!bp ? (
        <div className="bg-[#FFFFFF] border border-[#E6E2DA] rounded-2xl p-10 text-center">
          <p className="text-sm text-[#4F4B45]">No blueprint generated yet.</p>
          <button
            type="button"
            onClick={() => onRegenerate('deterministic')}
            className="btn-spring mt-4 px-4 py-2 text-xs font-bold bg-[#0F0E0D] text-white rounded-xl"
          >
            Generate Blueprint Now
          </button>
        </div>
      ) : (
        <div className="space-y-5">
          <div className="bg-[#FFFFFF] border border-[#E6E2DA] rounded-2xl p-5 space-y-4 print-surface">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#767169] border-b border-[#E6E2DA] pb-3">
              <span>Source: <strong className="text-[#0F0E0D]">{bp.source}</strong> · Version v{project.currentVersion}</span>
              <span className="font-mono">{new Date(bp.generatedAt).toLocaleString()}</span>
            </div>

            <div>
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <label className="text-xs font-bold text-[#0F0E0D]">Overview (Editable)</label>
                <SectionControls section="overview" />
              </div>
              <textarea
                value={bp.overview}
                rows={3}
                disabled={locked.has('overview')}
                onChange={(e) => onUpdateBlueprint({ overview: e.target.value })}
                className="w-full px-3 py-2 text-sm bg-[#F7F6F3] border border-[#E6E2DA] rounded-xl text-[#0F0E0D] leading-relaxed disabled:opacity-75 focus:border-[#0F0E0D] focus:outline-none"
              />
            </div>

            <div>
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <label className="text-xs font-bold text-[#0F0E0D]">Business Objective (Editable)</label>
                <SectionControls section="businessObjective" />
              </div>
              <input
                value={bp.businessObjective}
                disabled={locked.has('businessObjective')}
                onChange={(e) => onUpdateBlueprint({ businessObjective: e.target.value })}
                className="w-full px-3 py-2 text-sm bg-[#F7F6F3] border border-[#E6E2DA] rounded-xl text-[#0F0E0D] disabled:opacity-75 focus:border-[#0F0E0D] focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <ListCard title="Confirmed Scope" accent="text-[#0F0E0D]" items={bp.confirmedScope} empty="No requirements confirmed yet." controls={<SectionControls section="confirmedScope" />} />
            <ListCard title="Proposed Decisions (Not Confirmed)" accent="text-[#9A3F0B]" items={bp.proposedDecisions} empty="None pending." controls={<SectionControls section="proposedDecisions" />} />
            <ListCard title="User Personas" accent="text-[#0F0E0D]" items={bp.userPersonas} empty="None listed." controls={<SectionControls section="userPersonas" />} />
            <ListCard title="Technical Constraints" accent="text-[#0F0E0D]" items={bp.technicalConstraints} empty="None listed." controls={<SectionControls section="technicalConstraints" />} />
          </div>

          <ListCard title="User Stories" accent="text-[#0F0E0D]" items={bp.userStories} empty="Confirm requirements to populate user stories." controls={<SectionControls section="userStories" />} />

          {/* Phases (explicitly marked estimates) */}
          <div className="bg-[#FFFFFF] border border-[#E6E2DA] rounded-2xl p-5 print-surface">
            <h2 className="text-sm font-bold text-[#0F0E0D] mb-4">Suggested Implementation Sequence (Estimates)</h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {bp.phases.map((p, i) => (
                <div key={i} className="border border-[#E6E2DA] bg-[#F7F6F3] rounded-xl p-4 card-lift">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-mono font-bold text-[#0F0E0D]">{p.phase}</span>
                    <span className="text-[#9A3F0B] bg-[#FDF2E4] border border-[#F0CAA1] px-2 py-0.5 rounded-md font-medium text-[11px]">
                      {p.estimatedDurationLabel}
                    </span>
                  </div>
                  <h3 className="mt-2.5 text-sm font-bold text-[#0F0E0D]">{p.title}</h3>
                  <p className="mt-1 text-xs text-[#4F4B45]">{p.objective}</p>
                  <ul className="mt-3 space-y-1 text-xs text-[#0F0E0D] list-disc list-inside">
                    {p.deliverables.map((d, j) => <li key={j}>{d}</li>)}
                  </ul>
                </div>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <ListCard title="Out of Scope (Exclusions)" accent="text-[#0F0E0D]" items={bp.outOfScope} empty="None specified." controls={<SectionControls section="outOfScope" />} />
            <ListCard title="Outstanding Questions (To Confirm)" accent="text-[#9A3F0B]" items={bp.outstandingQuestions} empty="All questions resolved." controls={<SectionControls section="outstandingQuestions" />} />
          </div>
        </div>
      )}
    </div>
  );
}

function ListCard({
  title,
  accent,
  items,
  empty,
  controls,
}: {
  title: string;
  accent: string;
  items: string[];
  empty: string;
  controls: React.ReactNode;
}) {
  return (
    <div className="bg-[#FFFFFF] border border-[#E6E2DA] rounded-2xl p-5 print-surface">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <h2 className={`text-sm font-bold ${accent}`}>{title}</h2>
        {controls}
      </div>
      <ul className="space-y-1.5 text-xs text-[#0F0E0D] list-disc list-inside leading-relaxed">
        {items.length > 0 ? (
          items.map((item, i) => <li key={i}>{item}</li>)
        ) : (
          <li className="text-[#767169] list-none italic">{empty}</li>
        )}
      </ul>
    </div>
  );
}
