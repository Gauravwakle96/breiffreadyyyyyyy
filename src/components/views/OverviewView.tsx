import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  ArrowUpRight,
  Check,
  CheckCircle2,
  ClipboardCopy,
  Eye,
  EyeOff,
  FileSearch,
  GitBranch,
  Layers,
  Link2,
  MessageSquareWarning,
  Plus,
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
import { scrubPiiForAi } from '../../engine/piiShield';

const QUICK_PROMPTS = [
  {
    label: 'Delivery app',
    name: 'Neighborhood Delivery App',
    text: 'Need a modern fast food delivery app ASAP like big apps. Customers order food, pay online and track riders. Keep it simple and cheap. Launch in 3 weeks, maybe 2 months for full version. Support many users.',
  },
  {
    label: 'Clinic portal',
    name: 'Clinic Booking Portal',
    text: 'Build a user-friendly medical appointment website quickly where patients book doctors, get reminders, and see reports. First email said 500 users, follow-up says 25,000 users. Budget is limited. Cancellation rules undefined.',
  },
  {
    label: 'Transit live',
    name: 'City Bus Ticket & Tracking',
    text: 'Build a platform where users search bus routes, book tickets, pay online, receive digital tickets and track vehicles. Vehicle tracking should refresh every 30 seconds. Payment gateway not decided yet.',
  },
  {
    label: 'WhatsApp Hinglish',
    name: 'Chai & Tiffin WhatsApp Brief',
    text: '[10:12 AM] Client: Bhai ek simple sa chai delivery app jaldi banwana hai, thoda fast aur sasta chahiye.\n[10:14 AM] Client: Budget ₹50,000 hai, 2 hafte me launch chahiye par full app 2 mahine me complete karna.\n[10:16 AM] Client: Payment UPI chaiwala@okaxis pe aur call 9876543210 pe rakhna, admin analytics baad me dekhte hain.',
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
  activeProject?: Project | null;
  geminiConfigured: boolean;
  onSelectProject: (id: string) => void;
  onNavigate: (view: AppView) => void;
  onOpenNewProject: () => void;
  onQuickCreateProject?: (draft: { name: string; originalRequest: string }) => void;
}) {
  const [pasteInput, setPasteInput] = useState(QUICK_PROMPTS[0].text);
  const [pasteTitle, setPasteTitle] = useState(QUICK_PROMPTS[0].name);
  const [copiedReply, setCopiedReply] = useState(false);
  const [showMaskedPreview, setShowMaskedPreview] = useState(false);
  const [showExamplesContent, setShowExamplesContent] = useState(true);

  const piiPreview = useMemo(() => scrubPiiForAi(pasteInput), [pasteInput]);

  const readiness = useMemo(() => {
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
        blockers: [],
      };
    }
    return calculateReadiness(activeProject);
  }, [activeProject]);

  const proofCoverage = useMemo(() => {
    if (!activeProject) {
      return {
        totalRequirements: 0,
        withCriteria: 0,
        withTasks: 0,
        withTests: 0,
        implementedUnverified: 0,
        fullyVerified: 0,
        outdatedNodes: 0,
        criteriaPct: 0,
        taskPct: 0,
        testPct: 0,
        verifiedPct: 0,
        gaps: {
          withoutCriteria: [],
          withoutTasks: [],
          withoutTests: [],
          implementedUnverified: [],
          outdatedRequirements: [],
        },
      };
    }
    return calculateProofChainCoverage(activeProject);
  }, [activeProject]);

  const releaseGate = useMemo(() => {
    if (!activeProject) {
      return {
        isReleaseReady: false,
        label: 'Needs Verification' as const,
        score: 0,
        verifiedRequirements: 0,
        totalActiveRequirements: 0,
        failedTestsCount: 0,
        notExecutedTestsCount: 0,
        outdatedItemsCount: 0,
        pendingEvidenceCount: 0,
        blockers: [],
      };
    }
    return computeReleaseReadiness(activeProject);
  }, [activeProject]);

  // Live deterministic trap scanner on whatever the user pastes right inside the floating hero card
  const liveScan = useMemo(() => {
    const text = pasteInput.trim();
    if (text.length < 10) {
      return {
        vague: [] as string[],
        conflicts: [] as ReturnType<typeof detectNumericConflicts>,
        missing: [] as string[],
        clarity: 0,
      };
    }
    const vague = findVagueTerms(text);
    const conflicts = detectNumericConflicts(text);
    const analyzed = analyzeRequestDeterministic(text);
    const missing = analyzed.requirements.filter((r) => r.status === 'Missing').map((r) => r.title);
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

  const amberModules: Array<{
    kicker: string;
    title: string;
    desc: string;
    view: AppView;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    {
      kicker: '01 · EVIDENCE',
      title: 'Catch vague words early',
      desc: 'Spot fuzzy adjectives, missing deadlines, and conflicting numbers straight from chat messages with copy-ready questions.',
      view: 'evidence',
      icon: MessageSquareWarning,
    },
    {
      kicker: '02 · SCENARIOS',
      title: 'Lock real trade-offs',
      desc: 'Compare MVP scale versus growth architecture side by side before anyone signs off on a budget or delivery date.',
      view: 'scenarios',
      icon: FileSearch,
    },
    {
      kicker: '03 · PROOFCHAIN',
      title: 'Trace every change live',
      desc: 'Switch tracking from 30s polling to live GPS and watch linked tasks, evidence, and tests flag as Outdated automatically.',
      view: 'proofchain',
      icon: Link2,
    },
    {
      kicker: '04 · RELEASE',
      title: 'Block unproven builds',
      desc: 'Refuse to mark a project Release Ready while critical requirements lack passing tests, verified evidence, or approval.',
      view: 'impact',
      icon: ShieldCheck,
    },
  ];

  const clarityTone =
    liveScan.clarity >= 75 ? 'text-[#15803D]' : liveScan.clarity >= 45 ? 'text-[#B45309]' : 'text-[#B91C1C]';

  return (
    <div className="space-y-12 view-enter">
      {/* 1. Cinematic Luminous Hero with Floating White Interactive Widget */}
      <section className="luminous-hero rounded-[28px] p-6 sm:p-9 lg:p-11">
        <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
          {/* Left Editorial Headline */}
          <div className="lg:col-span-6 flex flex-col justify-center">
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-white/75 mb-4 stagger-1">
              ProofChain Intelligence · {geminiConfigured ? 'Gemini Ready' : 'Deterministic Engine'}
            </p>
            <h1 className="text-3xl sm:text-5xl font-semibold tracking-tight text-white leading-[1.06] stagger-1">
              Messy client notes.
              <br />
              Verified specs fast.
            </h1>
            <p className="mt-4 text-sm sm:text-[15px] text-white/80 leading-relaxed max-w-md stagger-2">
              Paste a WhatsApp brief, email, or upload PDFs and DOCX files. BuildSignal extracts verified requirements,
              architecture options, test plans, and a live requirement-to-release proof chain.
            </p>

            {/* Compound Action CTA: Highlighted Upload Button + Subdued Secondary Button */}
            <div className="mt-7 flex flex-wrap items-center gap-3.5 stagger-3">
              <div className="inline-flex items-center rounded-full bg-black/40 backdrop-blur-md border border-white/12 p-1 pl-4 shadow-md">
                <span className="text-xs font-medium text-white/75 mr-3 whitespace-nowrap tabular-nums">
                  Spec {readiness.overallScore}/100
                </span>
                <button
                  type="button"
                  onClick={() => onNavigate('proofchain')}
                  className="rounded-full px-3.5 py-1.5 text-xs font-medium text-white/85 bg-white/10 hover:bg-white/20 whitespace-nowrap transition-colors inline-flex items-center gap-1"
                >
                  Try ProofChain
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
              <button
                type="button"
                onClick={onOpenNewProject}
                className="btn-spring inline-flex items-center gap-2 rounded-full px-5 py-3 text-xs font-bold text-white bg-gradient-to-r from-[#DF691B] via-[#E87E25] to-[#F4A236] hover:scale-105 border-2 border-[#FFE0A0] shadow-[0_0_25px_rgba(243,162,54,0.65)] whitespace-nowrap"
              >
                <Sparkles className="w-3.5 h-3.5 text-white animate-spin" style={{ animationDuration: '4s' }} />
                Upload Brief &amp; Start
              </button>
            </div>

            {/* Bottom Quiet Trust Line */}
            <div className="mt-10 pt-5 border-t border-white/15 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-white/75 stagger-4">
              <span className="tabular-nums">
                <strong className="text-white font-semibold">{proofCoverage.fullyVerified}/{proofCoverage.totalRequirements}</strong> verified chain
              </span>
              <span>·</span>
              <span>
                Gate: <strong className="text-white font-semibold">{releaseGate.label}</strong>
              </span>
              <span>·</span>
              <span className="tabular-nums">{projects.length} projects</span>
            </div>
          </div>

          {/* Right: Floating Crisp White Glossy Interactive Copilot/Scanner Card */}
          <div className="lg:col-span-6 flex lg:justify-end stagger-2">
            <div className="gloss-floating-widget w-full max-w-[440px] rounded-[24px] p-5 sm:p-6 flex flex-col">
              {/* Top mini bar matching "Lumina / New Session" */}
              <div className="flex items-center justify-between gap-2 pb-3.5 border-b border-[#ECE8E0]">
                <div className="flex items-center gap-2.5">
                  <span className="jewel-badge w-7 h-7 rounded-full inline-flex items-center justify-center text-white">
                    <Zap className="w-3.5 h-3.5 relative z-10" />
                  </span>
                  <div>
                    <p className="text-xs font-bold text-[#0F0E0D] leading-tight">Trap Scanner</p>
                    <p className="text-[11px] text-[#767169] leading-tight">Instant brief audit</p>
                  </div>
                </div>
                <span className={`font-mono text-xs font-bold tabular-nums ${clarityTone}`}>
                  {liveScan.clarity}/100
                </span>
              </div>

              <h2 className="mt-4 text-lg font-semibold text-[#0F0E0D] leading-snug">
                I can catch scope traps before you code.
              </h2>
              <p className="mt-1 text-xs text-[#767169]">
                Pick a sample or paste any client message below.
              </p>

              {/* Quick selection chips */}
              <div className="mt-3 flex flex-wrap gap-1.5">
                {QUICK_PROMPTS.map((qp) => (
                  <button
                    key={qp.label}
                    type="button"
                    onClick={() => {
                      setPasteTitle(qp.name);
                      setPasteInput(qp.text);
                    }}
                    className={`btn-spring px-3 py-1 text-[11px] font-semibold rounded-full border transition-all ${
                      pasteInput === qp.text
                        ? 'bg-[#0D0D0E] text-white border-[#0D0D0E]'
                        : 'bg-[#F5F3EE] text-[#4F4B45] border-[#E4E0D8] hover:border-[#0F0E0D]/30 hover:text-[#0F0E0D]'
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
                placeholder="Paste a messy WhatsApp message, email, or brief..."
                className="mt-3 w-full rounded-2xl border border-[#E4E0D8] bg-[#FAF9F6] px-3.5 py-2.5 text-xs text-[#0F0E0D] placeholder:text-[#767169] leading-relaxed"
              />

              {/* Compact 3-counter strip */}
              <div className="mt-3 grid grid-cols-3 gap-2 text-center">
                <div className="glass-metric-well rounded-xl py-2 px-1.5">
                  <p className="font-mono text-base font-bold text-[#B45309] tabular-nums">{liveScan.vague.length}</p>
                  <p className="text-[10px] text-[#767169]">Vague</p>
                </div>
                <div className="glass-metric-well rounded-xl py-2 px-1.5">
                  <p className="font-mono text-base font-bold text-[#B91C1C] tabular-nums">{liveScan.conflicts.length}</p>
                  <p className="text-[10px] text-[#767169]">Conflicts</p>
                </div>
                <div className="glass-metric-well rounded-xl py-2 px-1.5">
                  <p className="font-mono text-base font-bold text-[#0F0E0D] tabular-nums">{liveScan.missing.length}</p>
                  <p className="text-[10px] text-[#767169]">Missing</p>
                </div>
              </div>

              {(liveScan.vague.length > 0 || liveScan.conflicts.length > 0) && (
                <div className="mt-2.5 flex items-start gap-2 text-[11px] text-[#4F4B45] bg-[#FAF7F2] rounded-xl px-3 py-2 border border-[#ECE4D6]">
                  <AlertTriangle className="w-3.5 h-3.5 text-[#DF691B] shrink-0 mt-0.5" />
                  <p className="leading-snug line-clamp-2">
                    {liveScan.vague.length > 0 && (
                      <>
                        Flagged: <span className="font-semibold text-[#0F0E0D]">{liveScan.vague.slice(0, 3).join(', ')}</span>.{' '}
                      </>
                    )}
                    {liveScan.conflicts[0] && (
                      <span className="text-[#991B1B] font-medium">{liveScan.conflicts[0].topic}.</span>
                    )}
                  </p>
                </div>
              )}

              {/* PII Shield Transparent Preview Toggle */}
              <div className="mt-2.5 flex items-center justify-between gap-2 text-[11px]">
                <span className="inline-flex items-center gap-1 text-[#4F4B45]">
                  <ShieldCheck className="w-3.5 h-3.5 text-[#166534]" />
                  PII Shield: {piiPreview.redactions.length} item(s) masked before AI
                </span>
                <button
                  type="button"
                  onClick={() => setShowMaskedPreview((v) => !v)}
                  className="inline-flex items-center gap-1 font-medium text-[#0F0E0D] hover:underline"
                >
                  {showMaskedPreview ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                  {showMaskedPreview ? 'Hide masked' : 'Preview Masked AI Payload'}
                </button>
              </div>
              {showMaskedPreview && (
                <div className="mt-2 rounded-xl border border-[#E4E0D8] bg-[#F7F6F3] p-2.5 text-[11px] text-[#0F0E0D] space-y-1.5">
                  <p className="font-mono text-[10px] text-[#767169]">
                    Local token map never leaves your browser:
                  </p>
                  <pre className="whitespace-pre-wrap break-words font-mono text-[11px] leading-relaxed text-[#0F0E0D]">
                    {piiPreview.maskedText}
                  </pre>
                </div>
              )}

              {/* Bottom Obsidian Action Strip matching "Next step · Book your blood draw >" */}
              <div className="mt-3.5 flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleCopyClientReply}
                  className="btn-gloss-glass p-2.5 rounded-full shrink-0"
                  title="Copy client clarification questions"
                  aria-label="Copy client clarification questions"
                >
                  {copiedReply ? (
                    <CheckCircle2 className="w-4 h-4 text-[#15803D] check-pop" />
                  ) : (
                    <ClipboardCopy className="w-4 h-4 text-[#0F0E0D]" />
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
                  className="btn-obsidian flex-1 inline-flex items-center justify-between px-4 py-2.5 rounded-full text-xs font-semibold disabled:opacity-50"
                >
                  <span className="text-white/70 font-normal mr-1 hidden sm:inline">Next step</span>
                  <span className="inline-flex items-center gap-1.5 text-white font-semibold ml-auto">
                    <Sparkles className="w-3.5 h-3.5 text-[#F4A236]" />
                    Turn into full spec
                    <ArrowRight className="w-3.5 h-3.5" />
                  </span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. Signature 3-Phase Editorial Workflow (matches "A 90-day program, not a one-off test.") */}
      <section className="bg-[#FFFFFF] border border-[#E6E2DA] rounded-[28px] p-6 sm:p-9 lg:p-10 card-lift">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="max-w-lg">
            <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#767169] mb-2">
              The workflow
            </p>
            <h2 className="text-2xl sm:text-4xl font-semibold leading-[1.1] tracking-tight">
              <span className="text-[#0F0E0D]">One proof chain,</span>
              <br />
              <span className="text-[#9E988E]">not scattered notes.</span>
            </h2>
          </div>
          <p className="text-xs sm:text-sm text-[#6E6A63] max-w-sm leading-relaxed">
            Every project moves through three clear phases — keeping requirements, engineering tasks, and release evidence permanently aligned.
          </p>
        </div>

        {/* Phase divider markers */}
        <div className="mt-7 grid grid-cols-3 gap-4 text-[10px] font-mono font-semibold uppercase tracking-widest text-[#9E988E] border-b border-[#ECE8E0] pb-2.5">
          <span>Phase 01 · Intake</span>
          <span className="text-[#0F0E0D]">Phase 02 · Verify</span>
          <span>Phase 03 · Ship</span>
        </div>

        {/* 3 Tall Cards — Left Stone, Center Glossy Obsidian, Right Stone */}
        <div className="mt-5 grid grid-cols-1 lg:grid-cols-3 gap-4 items-stretch">
          {/* Phase 1 */}
          <div className="stone-card rounded-[22px] p-5 flex flex-col justify-between">
            <div>
              <p className="text-[10px] font-mono uppercase tracking-wider text-[#767169]">Step 1</p>
              <h3 className="mt-1.5 text-lg font-semibold text-[#0F0E0D]">Intake &amp; domain</h3>
              <p className="mt-2 text-xs text-[#6E6A63] leading-relaxed">
                Upload PDF, DOCX, CSV, or chat briefs. Infer industry, stakeholders, and constraints in seconds.
              </p>
            </div>
            <div className="mt-6 space-y-2">
              <button
                type="button"
                onClick={onOpenNewProject}
                className="w-full flex items-center gap-2 px-3 py-2 rounded-xl bg-white border border-[#E6E2DA] text-xs font-medium text-[#0F0E0D] hover:border-[#0F0E0D]/30 transition-colors"
              >
                <Check className="w-3.5 h-3.5 text-[#0F0E0D]" />
                Multi-file brief upload
              </button>
              <button
                type="button"
                onClick={() => onNavigate('architecture')}
                className="w-full flex items-center gap-2 px-3 py-2 rounded-xl bg-white border border-[#E6E2DA] text-xs font-medium text-[#0F0E0D] hover:border-[#0F0E0D]/30 transition-colors"
              >
                <Check className="w-3.5 h-3.5 text-[#0F0E0D]" />
                Domain &amp; architecture
              </button>
            </div>
          </div>

          {/* Phase 2 — Active Glossy Obsidian Focal Card */}
          <div className="obsidian-card rounded-[22px] p-5 text-white flex flex-col justify-between">
            <div>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-[10px] font-mono uppercase tracking-wider text-white/55">Step 2 · Active</p>
                  <h3 className="mt-1.5 text-lg font-semibold text-white">ProofChain &amp; tests</h3>
                </div>
                <span className="w-7 h-7 rounded-full bg-white text-[#0D0D0E] inline-flex items-center justify-center shrink-0">
                  <Check className="w-3.5 h-3.5" />
                </span>
              </div>
              <p className="mt-2 text-xs text-white/70 leading-relaxed">
                Link every requirement to source quotes, acceptance criteria, dev tasks, and verifiable commit proof.
              </p>

              {/* Glowing Amber Progress Track matching screenshot */}
              <div className="mt-5">
                <div className="flex items-center justify-between text-[11px] font-mono text-white/60 mb-1.5 tabular-nums">
                  <span>Active coverage</span>
                  <span className="text-[#F4A236]">{proofCoverage.fullyVerified}/{proofCoverage.totalRequirements}</span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-white/12 overflow-hidden">
                  <div
                    className="h-full w-full progress-bar-fill rounded-full bg-gradient-to-r from-[#DF691B] to-[#F7C25E]"
                    style={{
                      transform: `scaleX(${Math.max(
                        0.08,
                        proofCoverage.totalRequirements ? proofCoverage.fullyVerified / proofCoverage.totalRequirements : 0.08
                      )})`,
                    }}
                  />
                </div>
              </div>
            </div>

            <div className="mt-6 space-y-2">
              <button
                type="button"
                onClick={() => onNavigate('proofchain')}
                className="w-full flex items-center justify-between px-3 py-2 rounded-xl bg-white/10 hover:bg-white/16 border border-white/12 text-xs font-medium text-white transition-colors"
              >
                <span className="inline-flex items-center gap-2">
                  <GitBranch className="w-3.5 h-3.5 text-[#F4A236]" />
                  Open ProofChain graph
                </span>
                <ArrowRight className="w-3.5 h-3.5 text-white/60" />
              </button>
              <button
                type="button"
                onClick={() => onNavigate('copilot')}
                className="w-full flex items-center justify-between px-3 py-2 rounded-xl bg-white/10 hover:bg-white/16 border border-white/12 text-xs font-medium text-white transition-colors"
              >
                <span className="inline-flex items-center gap-2">
                  <Sparkles className="w-3.5 h-3.5 text-[#F4A236]" />
                  Ask Project Copilot
                </span>
                <ArrowRight className="w-3.5 h-3.5 text-white/60" />
              </button>
            </div>
          </div>

          {/* Phase 3 */}
          <div className="stone-card rounded-[22px] p-5 flex flex-col justify-between">
            <div>
              <p className="text-[10px] font-mono uppercase tracking-wider text-[#767169]">Step 3</p>
              <h3 className="mt-1.5 text-lg font-semibold text-[#0F0E0D]">Approve &amp; ship</h3>
              <p className="mt-2 text-xs text-[#6E6A63] leading-relaxed">
                Lock approved Blueprint sections, share live Client Review links, and export verified release reports.
              </p>
            </div>
            <div className="mt-6 space-y-2">
              <button
                type="button"
                onClick={() => onNavigate('client-review')}
                className="w-full flex items-center gap-2 px-3 py-2 rounded-xl bg-white border border-[#E6E2DA] text-xs font-medium text-[#0F0E0D] hover:border-[#0F0E0D]/30 transition-colors"
              >
                <Check className="w-3.5 h-3.5 text-[#0F0E0D]" />
                Client review room
              </button>
              <button
                type="button"
                onClick={() => onNavigate('exports')}
                className="w-full flex items-center gap-2 px-3 py-2 rounded-xl bg-white border border-[#E6E2DA] text-xs font-medium text-[#0F0E0D] hover:border-[#0F0E0D]/30 transition-colors"
              >
                <Check className="w-3.5 h-3.5 text-[#0F0E0D]" />
                Export release proof
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* 3. Signature Molten-Amber Translucent Glass Capabilities Panel */}
      <section className="amber-showcase rounded-[28px] p-6 sm:p-9">
        <div className="relative z-10 flex flex-col sm:flex-row sm:items-end justify-between gap-3 mb-6">
          <div>
            <p className="text-[11px] font-mono font-semibold uppercase tracking-[0.14em] text-white/80">
              Built for real delivery teams
            </p>
            <h2 className="mt-1.5 text-2xl sm:text-3xl font-semibold text-white tracking-tight">
              Catch expensive surprises before sprint one.
            </h2>
          </div>
          <p className="text-xs text-white/80 max-w-xs leading-relaxed">
            Four focused modules that stop rework, ambiguity, and silent scope drift.
          </p>
        </div>

        <div className="relative z-10 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
          {amberModules.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.kicker}
                type="button"
                onClick={() => onNavigate(item.view)}
                className="amber-glass-card rounded-[22px] p-5 text-left flex flex-col justify-between min-h-[210px] group"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-mono font-semibold tracking-wider text-white/75">
                      {item.kicker}
                    </span>
                    <Icon className="w-4 h-4 text-white/85" />
                  </div>
                  <h3 className="mt-4 text-lg font-semibold text-white leading-snug">
                    {item.title}
                  </h3>
                  <p className="mt-2 text-xs text-white/78 leading-relaxed">
                    {item.desc}
                  </p>
                </div>

                <div className="mt-5 flex justify-end">
                  <span className="w-9 h-9 rounded-full bg-[#0D0D0E] text-white inline-flex items-center justify-center shadow-lg transition-transform duration-200 group-hover:scale-110 group-hover:rotate-12">
                    <ArrowUpRight className="w-4 h-4" />
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* 4. Projects Section */}
      <section id="examples-section">
        <div className="flex items-end justify-between gap-4 mb-5">
          <div>
            <p className="text-[11px] font-mono uppercase tracking-[0.12em] text-[#767169]">Active Workspace</p>
            <h2 className="mt-1 text-xl sm:text-2xl font-semibold text-[#0F0E0D]">Your Projects</h2>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onOpenNewProject}
              className="btn-obsidian px-4 py-2 rounded-full text-xs font-semibold whitespace-nowrap inline-flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" />
              New Project
            </button>
            <button
              type="button"
              onClick={() => onNavigate('dashboard')}
              className="btn-gloss-glass px-4 py-2 rounded-full text-xs font-semibold whitespace-nowrap"
            >
              View all
            </button>
          </div>
        </div>

        {projects.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 view-enter">
            {projects.map((proj, idx) => {
              const r = calculateReadiness(proj);
              const isSelected = Boolean(activeProject && proj.id === activeProject.id);
              return (
                <div
                  key={proj.id}
                  className={`card-lift bg-[#FFFFFF] border rounded-[22px] p-5 flex flex-col justify-between stagger-${(idx % 4) + 1} ${
                    isSelected ? 'border-[#0F0E0D]/40 ring-1 ring-[#0F0E0D]/10' : 'border-[#E6E2DA]'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 text-[11px] text-[#767169]">
                      <span className="truncate font-medium">{proj.category}</span>
                      {isSelected && <span className="font-mono font-semibold text-[#DF691B]">ACTIVE</span>}
                    </div>
                    <p className="mt-3 font-display text-4xl font-semibold text-[#0F0E0D] tabular-nums tracking-tight">
                      {r.overallScore}
                      <span className="text-base font-normal text-[#9E988E]">/100</span>
                    </p>
                    <div className="mt-2 h-1.5 w-full rounded-full progress-gloss-track overflow-hidden">
                      <div
                        className="h-full w-full progress-bar-fill rounded-full bg-gradient-to-r from-[#DF691B] to-[#F4A236]"
                        style={{ transform: `scaleX(${Math.max(0.04, r.overallScore / 100)})` }}
                      />
                    </div>
                    <h3 className="mt-4 text-sm font-semibold text-[#0F0E0D]">{proj.name}</h3>
                    <p className="mt-1 text-xs text-[#6E6A63] leading-relaxed line-clamp-2">{proj.description}</p>
                    <div className="mt-3 flex flex-wrap items-center gap-2 text-[11px] text-[#767169] font-mono tabular-nums">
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
                    className={`mt-4 inline-flex items-center justify-between w-full px-4 py-2.5 text-xs font-semibold rounded-full ${
                      isSelected ? 'btn-obsidian' : 'btn-gloss-glass'
                    }`}
                  >
                    <span>{isSelected ? 'Continue working' : 'Open project'}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="bg-white border border-[#E6E2DA] rounded-[22px] p-8 text-center max-w-lg mx-auto">
            <h3 className="text-base font-semibold text-[#0F0E0D]">No projects created yet</h3>
            <p className="mt-1.5 text-xs text-[#767169] leading-relaxed">
              Create your first project using the intake form above or click below to start with your client brief.
            </p>
            <button
              type="button"
              onClick={onOpenNewProject}
              className="mt-4 btn-obsidian inline-flex items-center gap-2 px-5 py-2 text-xs font-semibold rounded-full"
            >
              <Plus className="w-3.5 h-3.5" />
              Create Project
            </button>
          </div>
        )}
      </section>
    </div>
  );
}
