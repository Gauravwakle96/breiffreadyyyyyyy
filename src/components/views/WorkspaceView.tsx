import React, { useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  ClipboardCopy,
  FileUp,
  Loader2,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Wand2,
} from 'lucide-react';
import type {
  Project,
  Requirement,
  RequirementCategory,
  RequirementStatus,
} from '../../types/buildsignal';
import {
  detectNumericConflicts,
  findDuplicatePairs,
  findVagueTerms,
  verifyQuoteInSource,
} from '../../engine/deterministic';
import { StatusText, VerificationText } from '../shared/UiPrimitives';

const STATUS_OPTIONS: RequirementStatus[] = [
  'Confirmed',
  'Needs Clarification',
  'Missing',
  'Conflicting',
  'Assumed',
  'Proposed',
];

const CATEGORY_OPTIONS: RequirementCategory[] = [
  'functional',
  'non-functional',
  'business',
  'role',
  'constraint',
  'dependency',
  'deliverable',
  'deadline',
  'exclusion',
  'assumption',
  'missing',
];

export function WorkspaceView({
  project,
  isAnalyzing,
  geminiConfigured,
  aiConsentGranted,
  onUpdateRequestText,
  onRunAnalysis,
  onUpdateRequirement,
  onAddRequirement,
  onDeleteRequirement,
}: {
  project: Project;
  isAnalyzing: boolean;
  geminiConfigured: boolean;
  aiConsentGranted: boolean;
  onUpdateRequestText: (text: string) => void;
  onRunAnalysis: (mode: 'gemini' | 'deterministic') => void;
  onUpdateRequirement: (reqId: string, patch: Partial<Requirement>) => void;
  onAddRequirement: (req: Omit<Requirement, 'id' | 'sourceStart' | 'sourceEnd' | 'verificationState'>) => void;
  onDeleteRequirement: (reqId: string) => void;
}) {
  const [draftText, setDraftText] = useState(project.originalRequest);
  const [statusFilter, setStatusFilter] = useState<'All' | RequirementStatus>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [showAddForm, setShowAddForm] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newCat, setNewCat] = useState<RequirementCategory>('functional');
  const [newStatus, setNewStatus] = useState<RequirementStatus>('Needs Clarification');
  const [newQuote, setNewQuote] = useState('');
  const [copiedQuestions, setCopiedQuestions] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const liveVagueTerms = useMemo(() => findVagueTerms(draftText), [draftText]);
  const liveConflicts = useMemo(() => detectNumericConflicts(draftText), [draftText]);
  const liveClarityScore = useMemo(() => {
    const missingCount = project.requirements.filter((r) => r.status === 'Missing').length;
    const penalty = Math.min(80, liveVagueTerms.length * 10 + liveConflicts.length * 20 + missingCount * 8);
    return Math.max(15, 100 - penalty);
  }, [liveVagueTerms, liveConflicts, project.requirements]);

  function handleCopyQuestions() {
    const items = project.requirements.filter((r) => r.status !== 'Confirmed' && r.category !== 'exclusion');
    const lines = [`Quick questions before we start "${project.name}":`];
    items.slice(0, 8).forEach((r, i) => {
      lines.push(`${i + 1}. ${r.title} — ${r.statusReason}`);
    });
    if (items.length === 0) {
      lines.push('No open clarification questions — everything is confirmed!');
    }
    navigator.clipboard?.writeText(lines.join('\n')).catch(() => {});
    setCopiedQuestions(true);
    setTimeout(() => setCopiedQuestions(false), 2200);
  }

  // Sync draft when switching projects
  React.useEffect(() => {
    setDraftText(project.originalRequest);
    setEditingId(null);
  }, [project.id, project.originalRequest]);

  const duplicateIds = useMemo(() => {
    const pairs = findDuplicatePairs(project.requirements);
    const set = new Set<string>();
    for (const [a, b] of pairs) {
      set.add(a);
      set.add(b);
    }
    return set;
  }, [project.requirements]);

  const filteredReqs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return project.requirements.filter((r) => {
      if (statusFilter !== 'All' && r.status !== statusFilter) return false;
      if (!q) return true;
      return (
        r.id.toLowerCase().includes(q) ||
        r.title.toLowerCase().includes(q) ||
        r.description.toLowerCase().includes(q) ||
        r.evidenceQuote.toLowerCase().includes(q)
      );
    });
  }, [project.requirements, statusFilter, searchQuery]);

  function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 200_000) return;
    const reader = new FileReader();
    reader.onload = () => {
      const content = String(reader.result || '').slice(0, 16000);
      setDraftText(content);
      onUpdateRequestText(content);
    };
    reader.readAsText(file);
  }

  function handleSaveNewReq(e: React.FormEvent) {
    e.preventDefault();
    if (!newTitle.trim()) return;
    onAddRequirement({
      title: newTitle.trim(),
      description: newDesc.trim() || newTitle.trim(),
      category: newCat,
      status: newStatus,
      evidenceQuote: newQuote.trim(),
      confidence: 'Medium',
      ambiguityLevel: newStatus === 'Confirmed' ? 'Low' : 'Medium',
      statusReason: 'Added manually inside Requirement Workspace.',
      vagueTerms: [],
      origin: 'manual',
      clientApproval: 'Pending',
    });
    setNewTitle('');
    setNewDesc('');
    setNewQuote('');
    setShowAddForm(false);
  }

  const textDirty = draftText !== project.originalRequest;

  return (
    <div className="space-y-6 view-enter">
      <div>
        <h1 className="text-2xl font-bold text-slate-100">Request & Requirement Workspace</h1>
        <p className="text-sm text-slate-400 mt-1">
          Original client wording is stored verbatim. Run structured extraction, edit classifications, or flag assumptions manually.
        </p>
      </div>

      {/* Original Request Ingestion Panel */}
      <section className="bg-[#0E131F] border border-[#1F293D] rounded-lg p-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-3">
          <div>
            <h2 className="text-sm font-semibold text-slate-100">Original Client Request</h2>
            <p className="text-xs text-slate-400 mt-0.5 font-mono tabular-nums">
              {draftText.length} / 16,000 chars · Last source: {project.analysisSource}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept=".txt,.md,text/plain"
              className="hidden"
              onChange={handleFileUpload}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-300 border border-[#1F293D] rounded-md hover:bg-[#141B2B] whitespace-nowrap"
            >
              <FileUp className="w-3.5 h-3.5" />
              Import .txt/.md
            </button>
            {textDirty && (
              <button
                type="button"
                onClick={() => onUpdateRequestText(draftText)}
                className="px-3 py-1.5 text-xs font-medium text-[#22D3EE] border border-[#22D3EE]/40 rounded-md hover:bg-[#22D3EE]/10 whitespace-nowrap"
              >
                Save Draft Text
              </button>
            )}
          </div>
        </div>

        <textarea
          value={draftText}
          onChange={(e) => setDraftText(e.target.value)}
          rows={5}
          maxLength={16000}
          placeholder="Paste the client's project email, chat note, or brief here..."
          className="w-full px-3.5 py-3 text-sm bg-[#080B14] border border-[#1E2A42] rounded-xl text-slate-100 placeholder:text-slate-500 leading-relaxed focus:border-sky-400"
        />

        {/* Live Clarity Meter */}
        <div className="mt-3 space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="text-slate-400">
              Live Request Clarity:{' '}
              <span
                className={`font-mono font-semibold tabular-nums ${
                  liveClarityScore >= 75 ? 'text-emerald-300' : liveClarityScore >= 45 ? 'text-amber-300' : 'text-rose-300'
                }`}
              >
                {liveClarityScore}/100
              </span>
            </span>
            <span className="text-[11px] text-slate-400">
              {liveVagueTerms.length > 0 ? (
                <>
                  Flagged words: <span className="text-amber-300">{liveVagueTerms.slice(0, 5).join(', ')}</span>
                </>
              ) : (
                <span className="text-emerald-300">No common vague adjectives detected</span>
              )}
              {liveConflicts.length > 0 && (
                <span className="text-rose-300 ml-2">· {liveConflicts.length} numeric/date conflict</span>
              )}
            </span>
          </div>
          <div className="h-1.5 w-full rounded-full bg-[#080B14] overflow-hidden">
            <div
              className={`h-full w-full progress-bar-fill rounded-full ${
                liveClarityScore >= 75 ? 'bg-emerald-400' : liveClarityScore >= 45 ? 'bg-amber-400' : 'bg-rose-400'
              }`}
              style={{ transform: `scaleX(${Math.max(0.05, liveClarityScore / 100)})` }}
            />
          </div>
        </div>

        <div className="mt-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={isAnalyzing || draftText.trim().length < 10}
              onClick={() => {
                if (textDirty) onUpdateRequestText(draftText);
                onRunAnalysis('gemini');
              }}
              className="btn-spring inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold bg-sky-400 text-slate-950 rounded-lg hover:bg-sky-300 disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap"
            >
              {isAnalyzing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
              Analyze with Gemini
            </button>
            <button
              type="button"
              disabled={isAnalyzing || draftText.trim().length < 10}
              onClick={() => {
                if (textDirty) onUpdateRequestText(draftText);
                onRunAnalysis('deterministic');
              }}
              className="btn-spring inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-slate-200 border border-[#1E2A42] rounded-lg hover:bg-[#172035] disabled:opacity-50 whitespace-nowrap"
            >
              <Wand2 className="w-3.5 h-3.5 text-violet-300" />
              Run Deterministic Demo Analysis
            </button>
            <button
              type="button"
              onClick={handleCopyQuestions}
              className="btn-spring inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-200 border border-[#1E2A42] bg-[#080B14] rounded-lg hover:border-sky-400/50 whitespace-nowrap"
            >
              {copiedQuestions ? (
                <>
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-300 check-pop" />
                  <span className="text-emerald-200">Questions Copied!</span>
                </>
              ) : (
                <>
                  <ClipboardCopy className="w-3.5 h-3.5 text-sky-300" />
                  Copy Questions for Client
                </>
              )}
            </button>
          </div>
          <p className="text-xs text-slate-400">
            {!aiConsentGranted
              ? 'External AI consent is disabled in Settings.'
              : geminiConfigured
              ? 'Gemini calls run server-side and are Zod-validated.'
              : 'No server key detected — use Deterministic Demo Analysis.'}
          </p>
        </div>
      </section>

      {/* Extracted Requirements Table */}
      <section className="bg-[#0E131F] border border-[#1F293D] rounded-lg overflow-hidden">
        <div className="p-4 border-b border-[#1F293D] flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1 p-1 bg-[#07090F] border border-[#1F293D] rounded-md">
            {(['All', ...STATUS_OPTIONS] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                  statusFilter === st
                    ? 'bg-[#141B2B] text-slate-100'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {st}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <div className="relative flex-1 sm:w-56">
              <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filter requirements..."
                className="w-full pl-8 pr-3 py-1.5 text-xs bg-[#07090F] border border-[#1F293D] rounded-md text-slate-100 placeholder:text-slate-500"
              />
            </div>
            <button
              type="button"
              onClick={() => setShowAddForm((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-200 border border-[#1F293D] rounded-md hover:bg-[#141B2B] whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Item
            </button>
          </div>
        </div>

        {showAddForm && (
          <form onSubmit={handleSaveNewReq} className="p-4 border-b border-[#1F293D] bg-[#07090F]/70 grid grid-cols-1 md:grid-cols-12 gap-3">
            <input
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="Requirement title *"
              className="md:col-span-4 px-3 py-1.5 text-xs bg-[#0E131F] border border-[#1F293D] rounded-md text-slate-100"
            />
            <select
              value={newCat}
              onChange={(e) => setNewCat(e.target.value as RequirementCategory)}
              className="md:col-span-2 px-2 py-1.5 text-xs bg-[#0E131F] border border-[#1F293D] rounded-md text-slate-100"
            >
              {CATEGORY_OPTIONS.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
            <select
              value={newStatus}
              onChange={(e) => setNewStatus(e.target.value as RequirementStatus)}
              className="md:col-span-2 px-2 py-1.5 text-xs bg-[#0E131F] border border-[#1F293D] rounded-md text-slate-100"
            >
              {STATUS_OPTIONS.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
            <input
              value={newQuote}
              onChange={(e) => setNewQuote(e.target.value)}
              placeholder="Exact quote from request (optional)"
              className="md:col-span-4 px-3 py-1.5 text-xs bg-[#0E131F] border border-[#1F293D] rounded-md text-slate-100"
            />
            <input
              value={newDesc}
              onChange={(e) => setNewDesc(e.target.value)}
              placeholder="Detailed description"
              className="md:col-span-9 px-3 py-1.5 text-xs bg-[#0E131F] border border-[#1F293D] rounded-md text-slate-100"
            />
            <div className="md:col-span-3 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowAddForm(false)}
                className="px-3 py-1.5 text-xs text-slate-400 hover:text-slate-200"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-3 py-1.5 text-xs font-medium bg-[#22D3EE] text-[#07090F] rounded-md hover:bg-cyan-300"
              >
                Save Requirement
              </button>
            </div>
          </form>
        )}

        <div className="divide-y divide-[#1F293D]">
          {filteredReqs.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-400">
              No requirements match the current filter.
            </div>
          ) : (
            filteredReqs.map((r) => {
              const isEditing = editingId === r.id;
              const isDup = duplicateIds.has(r.id);
              const quotePreview = verifyQuoteInSource(project.originalRequest, r.evidenceQuote);
              return (
                <div key={r.id} className="p-4 hover:bg-[#141B2B]/50 transition-colors">
                  <div className="flex flex-col md:flex-row md:items-start justify-between gap-3">
                    <div className="space-y-1.5 flex-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs">
                        <span className="font-mono text-slate-400 tabular-nums">{r.id}</span>
                        <span className="text-slate-600">·</span>
                        <StatusText status={r.status} />
                        <span className="text-slate-600">·</span>
                        <span className="text-slate-400 capitalize">{r.category}</span>
                        <span className="text-slate-600">·</span>
                        <VerificationText state={r.verificationState} />
                        {isDup && (
                          <>
                            <span className="text-slate-600">·</span>
                            <span className="text-amber-400 font-medium">Possible duplicate</span>
                          </>
                        )}
                      </div>

                      {isEditing ? (
                        <div className="pt-2 space-y-2">
                          <input
                            value={r.title}
                            onChange={(e) => onUpdateRequirement(r.id, { title: e.target.value })}
                            className="w-full px-3 py-1.5 text-sm bg-[#07090F] border border-[#2E3D59] rounded-md text-slate-100"
                          />
                          <textarea
                            value={r.description}
                            rows={2}
                            onChange={(e) => onUpdateRequirement(r.id, { description: e.target.value })}
                            className="w-full px-3 py-1.5 text-xs bg-[#07090F] border border-[#2E3D59] rounded-md text-slate-200"
                          />
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                            <select
                              value={r.status}
                              onChange={(e) =>
                                onUpdateRequirement(r.id, { status: e.target.value as RequirementStatus })
                              }
                              className="px-2 py-1.5 text-xs bg-[#07090F] border border-[#2E3D59] rounded-md text-slate-100"
                            >
                              {STATUS_OPTIONS.map((s) => (
                                <option key={s} value={s}>{s}</option>
                              ))}
                            </select>
                            <input
                              value={r.evidenceQuote}
                              onChange={(e) => onUpdateRequirement(r.id, { evidenceQuote: e.target.value })}
                              placeholder="Source quote"
                              className="sm:col-span-2 px-3 py-1.5 text-xs bg-[#07090F] border border-[#2E3D59] rounded-md text-slate-200"
                            />
                          </div>
                          <p className="text-[11px] text-slate-400">Live quote check: {quotePreview.explanation}</p>
                        </div>
                      ) : (
                        <>
                          <h3 className="text-sm font-semibold text-slate-100">{r.title}</h3>
                          <p className="text-xs text-slate-300 leading-relaxed">{r.description}</p>
                          {r.evidenceQuote && (
                            <p className="text-xs text-slate-400 italic">
                              “{r.evidenceQuote}”
                              {r.sourceStart !== null && (
                                <span className="not-italic font-mono text-[11px] text-slate-500 ml-2 tabular-nums">
                                  chars {r.sourceStart}–{r.sourceEnd}
                                </span>
                              )}
                            </p>
                          )}
                          <p className="text-xs text-slate-400">
                            {r.statusReason}
                            {r.vagueTerms.length > 0 && (
                              <span className="text-amber-300 ml-1">
                                (Vague: {r.vagueTerms.join(', ')})
                              </span>
                            )}
                          </p>
                        </>
                      )}
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => setEditingId(isEditing ? null : r.id)}
                        className="px-2.5 py-1 text-xs font-medium text-slate-300 border border-[#1F293D] rounded hover:bg-[#141B2B] whitespace-nowrap"
                      >
                        {isEditing ? 'Done' : 'Edit'}
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteRequirement(r.id)}
                        className="p-1.5 text-slate-400 hover:text-red-400 rounded"
                        aria-label={`Delete ${r.id}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </section>
    </div>
  );
}
