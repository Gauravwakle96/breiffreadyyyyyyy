import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ClipboardCopy,
  FileSearch,
  GitBranch,
  Layers,
  Link2,
  MessageSquareWarning,
  ShieldCheck,
  Sparkles,
  Zap,
} from 'lucide-react';
import type { AppView, Project } from '../../types/buildsignal';
import {
  analyzeRequestDeterministic,
  calculateProofChainCoverage,
  calculateReadiness,
  computeReleaseReadiness,
  detectNumericConflicts,
  findVagueTerms,
} from '../../engine/deterministic';

const QUICK_PROMPTS = [
  {
    label: 'WhatsApp: Delivery app ASAP',
    name: 'Neighborhood Delivery App',
    text: 'Need a modern fast food delivery app ASAP like big apps. Customers order food, pay online and track riders. Keep it simple and cheap. Launch in 3 weeks, maybe 2 months for full version. Support many users.',
  },
  {
    label: 'Email: Clinic booking portal',
    name: 'Clinic Booking Portal',
    text: 'Build a user-friendly medical appointment website quickly where patients book doctors, get reminders, and see reports. First email said 500 users, follow-up says 25,000 users. Budget is limited. Cancellation rules undefined.',
  },
  {
    label: 'Brief: Transit live tracking',
    name: 'City Bus Ticket & Tracking',
    text: 'Build a platform where users search bus routes, book tickets, pay online, receive digital tickets and track vehicles. Vehicle tracking should refresh every 30 seconds. Payment gateway not decided yet.',
  },
];

export function OverviewView({
  projects,
  activeProject,
  geminiConfigured,
  onSelectProject,
  onNavigate,
  onOpenNewProject,
  onQuickCreateProject,
}: {
  projects: Project[];
  activeProject: Project;
  geminiConfigured: boolean;
  onSelectProject: (id: string) => void;
  onNavigate: (view: AppView) => void;
  onOpenNewProject: () => void;
  onQuickCreateProject?: (draft: { name: string; originalRequest: string }) => void;
}) {
  const [pasteInput, setPasteInput] = useState(QUICK_PROMPTS[0].text);
  const [pasteTitle, setPasteTitle] = useState(QUICK_PROMPTS[0].name);
  const [copiedReply, setCopiedReply] = useState(false);

  const readiness = useMemo(() => calculateReadiness(activeProject), [activeProject]);
  const proofCoverage = useMemo(() => calculateProofChainCoverage(activeProject), [activeProject]);
  const releaseGate = useMemo(() => computeReleaseReadiness(activeProject), [activeProject]);

  // Live deterministic trap scanner on whatever the user pastes right in the hero!
  const liveScan = useMemo(() => {
    const text = pasteInput.trim();
    if (text.length < 10) {
      return { vague: [] as string[], conflicts: [] as ReturnType<typeof detectNumericConflicts>, missing: [] as string[], clarity: 0 };
    }
    const vague = findVagueTerms(text);
    const conflicts = detectNumericConflicts(text);
    const analyzed = analyzeRequestDeterministic(text);
    const missing = analyzed.requirements
      .filter((r) => r.status === 'Missing')
      .map((r) => r.title);
    const penalty = Math.min(82, vague.length * 10 + conflicts.length * 22 + missing.length * 14);
    const clarity = Math.max(12, 100 - penalty);
    return { vague, conflicts, missing, clarity };
  }, [pasteInput]);

  const replyQuestionsText = useMemo(() => {
    const lines = ['Hi! Before we lock scope and timeline, could you clarify a few quick details?'];
    let n = 1;
    if (liveScan.vague.length > 0) {
      lines.push(`${n++}. What concrete target should we use instead of "${liveScan.vague.slice(0, 3).join('", "')}"?`);
    }
    for (const c of liveScan.conflicts.slice(0, 2)) {
      lines.push(`${n++}. ${c.topic}: ${c.explanation}`);
    }
    for (const m of liveScan.missing.slice(0, 3)) {
      lines.push(`${n++}. ${m} — what would you prefer?`);
    }
    return lines.join('\n');
  }, [liveScan]);

  function handleCopyClientReply() {
    navigator.clipboard?.writeText(replyQuestionsText).catch(() => {});
    setCopiedReply(true);
    setTimeout(() => setCopiedReply(false), 2200);
  }

  const realWorldProblems: Array<{
    pain: string;
    fix: string;
    desc: string;
    actionLabel: string;
    view: AppView;
    accent: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    {
      pain: '"Make it fast & modern" → unpaid rework',
      fix: 'Catch vague words before coding',
      desc: 'Spot fuzzy adjectives, missing deadlines, and conflicting numbers straight from a chat message — with copy-ready questions to send back.',
      actionLabel: 'Inspect Evidence Vault',
      view: 'evidence',
      accent: 'text-sky-300',
      icon: MessageSquareWarning,
    },
    {
      pain: '"I thought we agreed on 50,000 users"',
      fix: 'Lock real trade-offs together',
      desc: 'Show clients the concrete difference between MVP (500 users) and growth scale (5,000+) before anyone signs off on a budget.',
      actionLabel: 'Open Scenario Simulator',
      view: 'scenarios',
      accent: 'text-violet-300',
      icon: FileSearch,
    },
    {
      pain: 'A tiny mid-sprint change breaks everything',
      fix: 'Auto-flag stale tasks & tests',
      desc: 'Change vehicle tracking from 30s refresh to live GPS? Watch ProofChain instantly mark outdated tasks, stale evidence, and old tests.',
      actionLabel: 'Try ProofChain Live',
      view: 'proofchain',
      accent: 'text-emerald-300',
      icon: Link2,
    },
    {
      pain: '"Wait, did anyone actually test that?"',
      fix: 'Block release until proven',
      desc: 'Refuse to mark a build Release Ready while critical requirements lack passing tests, verified evidence, or client approval.',
      actionLabel: 'Check Release Gate',
      view: 'impact',
      accent: 'text-amber-300',
      icon: ShieldCheck,
    },
  ];

  const clarityColor =
    liveScan.clarity >= 75 ? 'text-emerald-300' : liveScan.clarity >= 45 ? 'text-amber-300' : 'text-rose-300';
  const clarityBg =
    liveScan.clarity >= 75 ? 'bg-emerald-400' : liveScan.clarity >= 45 ? 'bg-amber-400' : 'bg-rose-400';

  return (
    <div className="space-y-10 view-enter">
      {/* Interactive Hero: Instant Problem Solver */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch border-b border-[#1E2A42] pb-10">
        <div className="lg:col-span-6 flex flex-col justify-center">
          <p className="text-xs font-medium text-sky-300 tracking-wide mb-3 stagger-1">
            Stop building from guesswork · ProofChain Intelligence
          </p>
          <h1 className="text-3xl sm:text-5xl font-bold tracking-tight text-slate-100 leading-[1.1] stagger-1">
            Paste a messy client message. Catch the traps in seconds.
          </h1>
          <p className="mt-4 text-sm sm:text-base text-slate-300 leading-relaxed max-w-xl stagger-2">
            Clients send half-baked WhatsApp notes and emails. BuildSignal turns them into verified requirements,
            honest trade-offs, test plans, and a live proof chain that catches stale work when scope shifts.
          </p>

          <div className="mt-7 flex flex-wrap items-center gap-3 stagger-3">
            <button
              type="button"
              onClick={() => onNavigate('proofchain')}
              className="btn-spring inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold bg-sky-400 text-slate-950 rounded-lg hover:bg-sky-300 whitespace-nowrap"
            >
              <Link2 className="w-4 h-4" />
              Try Transit ProofChain Demo
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onOpenNewProject}
              className="btn-spring inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-slate-200 border border-[#1E2A42] bg-[#101626] rounded-lg hover:border-sky-400/50 hover:text-white whitespace-nowrap"
            >
              Create Full Project
            </button>
          </div>

          {/* Active Project Quick Status Strip */}
          <div className="mt-7 pt-5 border-t border-[#1E2A42]/80 grid grid-cols-3 gap-4 stagger-4">
            <div>
              <p className="text-[11px] text-slate-400">Active Spec</p>
              <p className="mt-0.5 font-mono text-lg font-semibold text-sky-300 tabular-nums">
                {readiness.overallScore}/100
              </p>
            </div>
            <div>
              <p className="text-[11px] text-slate-400">Verified Chain</p>
              <p className="mt-0.5 font-mono text-lg font-semibold text-emerald-300 tabular-nums">
                {proofCoverage.fullyVerified}/{proofCoverage.totalRequirements}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-slate-400">Release Gate</p>
              <p
                className={`mt-0.5 font-display text-sm font-semibold pt-0.5 ${
                  releaseGate.isReleaseReady
                    ? 'text-emerald-300'
                    : releaseGate.label === 'Blocked'
                    ? 'text-rose-300'
                    : 'text-amber-300'
                }`}
              >
                {releaseGate.label}
              </p>
            </div>
          </div>

          <p className="mt-3 text-xs text-slate-500">
            {geminiConfigured ? 'Gemini API ready server-side' : 'Offline-ready deterministic rules'} · {projects.length} projects available
          </p>
        </div>

        {/* Right: Playful, Live "Instant Trap Scanner" Playground */}
        <div className="lg:col-span-6 bg-[#101626] border border-[#1E2A42] rounded-2xl p-5 sm:p-6 flex flex-col justify-between card-lift stagger-2">
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#1E2A42]">
              <div className="flex items-center gap-2">
                <Zap className="w-4 h-4 text-sky-300" />
                <span className="text-sm font-semibold text-white">Live Message Trap Scanner</span>
              </div>
              <span className={`font-mono text-xs font-semibold tabular-nums ${clarityColor}`}>
                Clarity {liveScan.clarity}/100
              </span>
            </div>

            {/* 1-click relatable examples */}
            <div className="mt-3 flex flex-wrap gap-1.5">
              {QUICK_PROMPTS.map((qp) => (
                <button
                  key={qp.label}
                  type="button"
                  onClick={() => {
                    setPasteTitle(qp.name);
                    setPasteInput(qp.text);
                  }}
                  className={`btn-spring px-2.5 py-1 text-[11px] font-medium rounded-md border transition-colors ${
                    pasteInput === qp.text
                      ? 'border-sky-400/60 bg-sky-400/15 text-sky-200'
                      : 'border-[#1E2A42] bg-[#080B14] text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {qp.label}
                </button>
              ))}
            </div>

            <textarea
              value={pasteInput}
              onChange={(e) => setPasteInput(e.target.value)}
              rows={3}
              aria-label="Paste any messy client request to scan instantly"
              placeholder="Paste a messy WhatsApp message, email, or Slack note here..."
              className="mt-3 w-full rounded-xl border border-[#1E2A42] bg-[#080B14] px-3.5 py-2.5 text-xs sm:text-sm text-slate-100 placeholder:text-slate-500 leading-relaxed focus:border-sky-400"
            />

            {/* Animated Clarity Progress Bar */}
            <div className="mt-3 h-1.5 w-full rounded-full bg-[#080B14] overflow-hidden">
              <div
                className={`h-full w-full progress-bar-fill rounded-full ${clarityBg}`}
                style={{ transform: `scaleX(${Math.max(0.04, liveScan.clarity / 100)})` }}
              />
            </div>

            {/* Live Trap Findings */}
            <div className="mt-4 grid grid-cols-3 gap-3 text-center">
              <div className="rounded-xl bg-[#080B14]/80 border border-[#1E2A42] py-2.5 px-2">
                <p className="font-mono text-xl font-bold text-amber-300 tabular-nums">{liveScan.vague.length}</p>
                <p className="text-[11px] text-slate-400 mt-0.5">Vague words</p>
              </div>
              <div className="rounded-xl bg-[#080B14]/80 border border-[#1E2A42] py-2.5 px-2">
                <p className="font-mono text-xl font-bold text-rose-300 tabular-nums">{liveScan.conflicts.length}</p>
                <p className="text-[11px] text-slate-400 mt-0.5">Conflicts</p>
              </div>
              <div className="rounded-xl bg-[#080B14]/80 border border-[#1E2A42] py-2.5 px-2">
                <p className="font-mono text-xl font-bold text-violet-300 tabular-nums">{liveScan.missing.length}</p>
                <p className="text-[11px] text-slate-400 mt-0.5">Missing info</p>
              </div>
            </div>

            {(liveScan.vague.length > 0 || liveScan.conflicts.length > 0) && (
              <div className="mt-3 flex items-start gap-2 text-xs text-slate-300 bg-[#080B14]/60 rounded-xl px-3 py-2 border border-[#1E2A42]/80">
                <AlertTriangle className="w-3.5 h-3.5 text-amber-300 shrink-0 mt-0.5" />
                <p className="leading-relaxed">
                  {liveScan.vague.length > 0 && (
                    <span>
                      Caught vague wording:{' '}
                      <span className="text-amber-200 font-medium">{liveScan.vague.slice(0, 4).join(', ')}</span>.{' '}
                    </span>
                  )}
                  {liveScan.conflicts[0] && (
                    <span className="text-rose-200">{liveScan.conflicts[0].topic}.</span>
                  )}
                </p>
              </div>
            )}
          </div>

          <div className="mt-4 pt-3 border-t border-[#1E2A42] flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={handleCopyClientReply}
              className="btn-spring inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-200 border border-[#1E2A42] bg-[#080B14] rounded-lg hover:border-sky-400/50"
            >
              {copiedReply ? (
                <>
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-300 check-pop" />
                  <span className="text-emerald-200">Questions Copied!</span>
                </>
              ) : (
                <>
                  <ClipboardCopy className="w-3.5 h-3.5 text-sky-300" />
                  Copy Reply Questions
                </>
              )}
            </button>

            <button
              type="button"
              disabled={pasteInput.trim().length < 10}
              onClick={() => {
                if (onQuickCreateProject) {
                  onQuickCreateProject({ name: pasteTitle, originalRequest: pasteInput.trim() });
                } else {
                  onNavigate('workspace');
                }
              }}
              className="btn-spring inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-violet-400 text-slate-950 rounded-lg hover:bg-violet-300 disabled:opacity-50"
            >
              <Sparkles className="w-3.5 h-3.5" />
              Turn Into Full Spec
            </button>
          </div>
        </div>
      </section>

      {/* Real-Life Problems Section */}
      <section>
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 mb-5">
          <div>
            <h2 className="text-xl font-semibold text-slate-100">Real problems people actually open this for</h2>
            <p className="text-sm text-slate-400 mt-1">
              Every module maps to a real moment where freelancer, agency, or student projects go off the rails.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
          {realWorldProblems.map((item, idx) => {
            const Icon = item.icon;
            return (
              <button
                key={item.fix}
                type="button"
                onClick={() => onNavigate(item.view)}
                className={`card-lift text-left bg-[#101626] border border-[#1E2A42] rounded-2xl p-5 group flex flex-col justify-between stagger-${(idx % 4) + 1}`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-medium text-slate-500">0{idx + 1}</span>
                    <Icon className={`w-4 h-4 ${item.accent} transition-transform duration-200 group-hover:scale-110`} />
                  </div>
                  <p className="mt-3 text-xs italic text-slate-400">{item.pain}</p>
                  <h3 className="mt-1.5 text-sm font-semibold text-slate-100 group-hover:text-sky-300 transition-colors">
                    {item.fix}
                  </h3>
                  <p className="mt-2 text-xs text-slate-400 leading-relaxed">{item.desc}</p>
                </div>
                <span className="mt-4 inline-flex items-center gap-1 text-xs font-medium text-slate-300 group-hover:text-sky-300">
                  {item.actionLabel}
                  <ArrowRight className="w-3.5 h-3.5 transition-transform duration-150 group-hover:translate-x-0.5" />
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* All Demo Scenarios (showing flagship Transit first + E-Com, Medical, Education) */}
      <section className="border-t border-[#1E2A42] pt-8">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="text-lg font-semibold text-slate-100">Ready-to-Explore Real Scenarios</h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Start with Public Transit to test live ProofChain invalidation, or explore E-Commerce, Healthcare, and EdTech.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('dashboard')}
            className="text-xs font-medium text-sky-300 hover:text-sky-200 whitespace-nowrap"
          >
            Open Dashboard
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
          {projects.slice(0, 4).map((proj, idx) => {
            const r = calculateReadiness(proj);
            const isSelected = proj.id === activeProject.id;
            const barColor = r.overallScore >= 70 ? 'bg-emerald-400' : r.overallScore >= 45 ? 'bg-sky-400' : 'bg-amber-400';
            return (
              <div
                key={proj.id}
                className={`card-lift bg-[#101626] border rounded-2xl p-5 flex flex-col justify-between stagger-${(idx % 4) + 1} ${
                  isSelected ? 'border-sky-400/60' : 'border-[#1E2A42]'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2 text-xs text-slate-400">
                    <span className="truncate">{proj.category}</span>
                    <span className="font-mono tabular-nums text-slate-200">{r.overallScore}/100</span>
                  </div>
                  <div className="mt-2 h-1 w-full rounded-full bg-[#080B14] overflow-hidden">
                    <div
                      className={`h-full w-full progress-bar-fill rounded-full ${barColor}`}
                      style={{ transform: `scaleX(${Math.max(0.04, r.overallScore / 100)})` }}
                    />
                  </div>
                  <h3 className="mt-3 text-sm font-semibold text-slate-100">{proj.name}</h3>
                  <p className="mt-1.5 text-xs text-slate-400 leading-relaxed line-clamp-2">
                    {proj.description}
                  </p>
                  <div className="mt-3 flex flex-wrap items-center gap-2 text-[11px] text-slate-400 font-mono tabular-nums">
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
                    onNavigate(proj.id === 'proj-transit-demo' ? 'proofchain' : 'workspace');
                  }}
                  className="btn-spring mt-4 inline-flex items-center justify-between w-full px-3.5 py-2 text-xs font-medium text-slate-100 border border-[#1E2A42] bg-[#080B14] hover:border-sky-400/50 rounded-lg"
                >
                  <span>{proj.id === 'proj-transit-demo' ? 'Open ProofChain' : isSelected ? 'Continue Working' : 'Load Scenario'}</span>
                  {isSelected ? <CheckCircle2 className="w-3.5 h-3.5 text-emerald-300" /> : proj.id === 'proj-transit-demo' ? <GitBranch className="w-3.5 h-3.5 text-sky-300" /> : <Layers className="w-3.5 h-3.5 text-slate-400" />}
                </button>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
