import React from 'react';
import { ArrowRight, CheckCircle2, FileSearch, GitBranch, Layers, ShieldCheck, Sliders } from 'lucide-react';
import type { AppView, Project } from '../../types/buildsignal';
import { calculateReadiness } from '../../engine/deterministic';

export function OverviewView({
  projects,
  activeProject,
  geminiConfigured,
  onSelectProject,
  onNavigate,
  onOpenNewProject,
}: {
  projects: Project[];
  activeProject: Project;
  geminiConfigured: boolean;
  onSelectProject: (id: string) => void;
  onNavigate: (view: AppView) => void;
  onOpenNewProject: () => void;
}) {
  const readiness = calculateReadiness(activeProject);

  const walkthroughSteps: Array<{
    step: string;
    title: string;
    desc: string;
    view: AppView;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    {
      step: '01',
      title: 'Inspect Verbatim Evidence',
      desc: 'Every extracted requirement is matched character-by-character against the raw client text. Unmatched quotes are rejected.',
      view: 'evidence',
      icon: FileSearch,
    },
    {
      step: '02',
      title: 'Simulate Ambiguous Scenarios',
      desc: 'Compare 500 vs. 5,000 vs. 50,000 user tiers or Razorpay vs. Stripe before writing code. Lock a decision to update the requirement.',
      view: 'scenarios',
      icon: Sliders,
    },
    {
      step: '03',
      title: 'Verify Testability Rules',
      desc: 'Deterministic checks flag vague phrases like "fast" or "modern" as Not Testable until numeric thresholds and verification methods exist.',
      view: 'criteria',
      icon: ShieldCheck,
    },
    {
      step: '04',
      title: 'Trace Change Impact & Versions',
      desc: 'Inspect the interactive dependency graph, preview downstream blast radius of a proposed change, and roll back via saved snapshots.',
      view: 'impact',
      icon: GitBranch,
    },
  ];

  return (
    <div className="space-y-8 view-enter">
      {/* Primary Hero Band */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch border-b border-[#1F293D] pb-8">
        <div className="lg:col-span-7 flex flex-col justify-center">
          <p className="text-xs font-medium text-[#22D3EE] tracking-wide mb-3">
            Requirement Intelligence · Evidence Verification · Version Control
          </p>
          <h1 className="text-3xl sm:text-5xl font-bold tracking-tight text-slate-100 leading-[1.12]">
            Turn vague ideas into testable, build-ready projects.
          </h1>
          <p className="mt-4 text-sm sm:text-base text-slate-300 leading-relaxed max-w-2xl">
            BuildSignal separates confirmed client facts from vague wording and missing decisions.
            AI assists reasoning, while deterministic code enforces quote accuracy, readiness scoring,
            testability rules, and dependency impact.
          </p>
          <div className="mt-7 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => onNavigate('workspace')}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium bg-[#22D3EE] text-[#07090F] rounded-md hover:bg-cyan-300 transition-colors whitespace-nowrap"
            >
              Open Active Workspace
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onOpenNewProject}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-slate-200 border border-[#1F293D] rounded-md hover:bg-[#0E131F] transition-colors whitespace-nowrap"
            >
              Create New Project
            </button>
            <button
              type="button"
              onClick={() => onNavigate('validation')}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-violet-300 hover:text-violet-200 transition-colors whitespace-nowrap"
            >
              Run 20-Case Evaluation
            </button>
          </div>
          <p className="mt-4 text-xs text-slate-400">
            Active engine: {geminiConfigured ? 'Gemini API available (server-side)' : 'Deterministic Demo Mode (no API key needed)'} · {projects.length} local projects stored
          </p>
        </div>

        {/* Live Active Project Preview Surface */}
        <div className="lg:col-span-5 bg-[#0E131F] border border-[#1F293D] rounded-lg p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-4 border-b border-[#1F293D] pb-3">
              <span className="text-xs font-medium text-slate-400">Live Project Snapshot</span>
              <span className="font-mono text-xs text-slate-400 tabular-nums">v{activeProject.currentVersion}</span>
            </div>
            <h2 className="mt-4 text-lg font-semibold text-slate-100">{activeProject.name}</h2>
            <p className="mt-1 text-xs text-slate-400">
              {activeProject.category} · {activeProject.isDemo ? 'Demo dataset' : 'User project'} · {activeProject.analysisSource}
            </p>

            <div className="mt-5 grid grid-cols-2 gap-4 border-t border-[#1F293D] pt-4">
              <div>
                <p className="text-xs text-slate-400">Readiness Score</p>
                <p className="mt-1 font-mono text-2xl font-semibold text-[#22D3EE] tabular-nums">
                  {readiness.overallScore}/100
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-400">Verified Quotes</p>
                <p className="mt-1 font-mono text-2xl font-semibold text-slate-100 tabular-nums">
                  {readiness.verifiedQuotesCount}/{readiness.totalRequirements}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-400">Pending Decisions</p>
                <p className="mt-1 font-mono text-xl font-semibold text-amber-400 tabular-nums">
                  {readiness.pendingDecisions}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-400">Open Critical Risks</p>
                <p className="mt-1 font-mono text-xl font-semibold text-rose-400 tabular-nums">
                  {readiness.openCriticalRisks}
                </p>
              </div>
            </div>
          </div>

          <div className="mt-5 pt-4 border-t border-[#1F293D] flex items-center justify-between text-xs">
            <span className="text-slate-400">
              {readiness.blockers.length} blocker{readiness.blockers.length === 1 ? '' : 's'} preventing build-ready sign-off
            </span>
            <button
              type="button"
              onClick={() => onNavigate('blueprint')}
              className="text-[#22D3EE] hover:text-cyan-300 font-medium whitespace-nowrap"
            >
              View Blueprint
            </button>
          </div>
        </div>
      </section>

      {/* Core Pipeline / 3-Minute Judge Walkthrough */}
      <section>
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 mb-5">
          <div>
            <h2 className="text-xl font-semibold text-slate-100">Core Engineering Pipeline</h2>
            <p className="text-sm text-slate-400 mt-1">
              Click any step below to demonstrate the end-to-end workflow in roughly three minutes.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
          {walkthroughSteps.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.step}
                type="button"
                onClick={() => onNavigate(item.view)}
                className="text-left bg-[#0E131F] border border-[#1F293D] hover:border-[#2E3D59] rounded-lg p-5 transition-colors group flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-xs text-slate-400 tabular-nums">{item.step}</span>
                    <Icon className="w-4 h-4 text-[#22D3EE]" />
                  </div>
                  <h3 className="mt-3 text-sm font-semibold text-slate-100 group-hover:text-[#22D3EE] transition-colors">
                    {item.title}
                  </h3>
                  <p className="mt-2 text-xs text-slate-400 leading-relaxed">{item.desc}</p>
                </div>
                <span className="mt-4 inline-flex items-center gap-1 text-xs font-medium text-slate-300 group-hover:text-[#22D3EE]">
                  Open module
                  <ArrowRight className="w-3.5 h-3.5" />
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Three Distinct Sample Scenarios */}
      <section className="border-t border-[#1F293D] pt-8">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="text-lg font-semibold text-slate-100">Sample Scenarios Ready to Inspect</h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Each demo dataset tests a distinct failure mode — vague scale, conflicting capacities, or schedule contradictions.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('dashboard')}
            className="text-xs font-medium text-[#22D3EE] hover:text-cyan-300 whitespace-nowrap"
          >
            Open Dashboard
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {projects.slice(0, 3).map((proj) => {
            const r = calculateReadiness(proj);
            const isSelected = proj.id === activeProject.id;
            return (
              <div
                key={proj.id}
                className={`bg-[#0E131F] border rounded-lg p-5 flex flex-col justify-between ${
                  isSelected ? 'border-[#22D3EE]/60' : 'border-[#1F293D]'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2 text-xs text-slate-400">
                    <span>{proj.category}</span>
                    <span className="font-mono tabular-nums">{r.overallScore}/100</span>
                  </div>
                  <h3 className="mt-2 text-sm font-semibold text-slate-100">{proj.name}</h3>
                  <p className="mt-1.5 text-xs text-slate-400 leading-relaxed line-clamp-2">
                    {proj.description}
                  </p>
                  <div className="mt-3 flex items-center gap-3 text-xs text-slate-400 font-mono tabular-nums">
                    <span>{r.totalRequirements} reqs</span>
                    <span>·</span>
                    <span>{r.conflictingCount} conflicts</span>
                    <span>·</span>
                    <span>{r.missingCount} missing</span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onSelectProject(proj.id);
                    onNavigate('workspace');
                  }}
                  className="mt-4 inline-flex items-center justify-between w-full px-3 py-2 text-xs font-medium text-slate-200 border border-[#1F293D] hover:bg-[#141B2B] rounded-md transition-colors"
                >
                  <span>{isSelected ? 'Continue Inspecting' : 'Load Scenario'}</span>
                  {isSelected ? <CheckCircle2 className="w-3.5 h-3.5 text-[#22D3EE]" /> : <Layers className="w-3.5 h-3.5 text-slate-400" />}
                </button>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
