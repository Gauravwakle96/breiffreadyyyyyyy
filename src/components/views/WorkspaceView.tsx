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
        <h1 className="text-2xl font-bold text-[#0F0E0D]">Request & Requirement Workspace</h1>
        <p className="text-sm text-[#767169] mt-1">
          Original client wording is stored verbatim. Run structured extraction, edit classifications, or flag assumptions manually.
        </p>
      </div>

      {/* Original Request Ingestion Panel */}
      <section className="bg-[#FFFFFF] border border-[#E6E2DA] rounded-lg p-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-3">
          <div>
            <h2 className="text-sm font-semibold text-[#0F0E0D]">Original Client Request</h2>
            <p className="text-xs text-[#767169] mt-0.5 font-mono tabular-nums">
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
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#4F4B45] border border-[#E6E2DA] rounded-md hover:bg-[#F2F0EB] whitespace-nowrap"
            >
              <FileUp className="w-3.5 h-3.5" />
              Import .txt/.md
            </button>
            {textDirty && (
              <button
                type="button"
                onClick={() => onUpdateRequestText(draftText)}
                className="px-3 py-1.5 text-xs font-medium text-[#0F0E0D] border border-[#0F0E0D] rounded-md hover:bg-[#F2F0EB] whitespace-nowrap"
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
          className="w-full px-3.5 py-3 text-sm bg-[#F7F6F3] border border-[#E6E2DA] rounded-xl text-[#0F0E0D] placeholder:text-[#767169] leading-relaxed focus:border-[#0F0E0D]/50"
        />

        {/* Live Clarity Meter */}
        <div className="mt-3 space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="text-[#767169]">
              Live Request Clarity:{' '}
              <span
                className={`font-mono font-semibold tabular-nums ${
                  liveClarityScore >= 75 ? 'text-[#0F0E0D]' : liveClarityScore >= 45 ? 'text-[#854D0E]' : 'text-[#B91C1C]'
                }`}
              >
                {liveClarityScore}/100
              </span>
            </span>
            <span className="text-[11px] text-[#767169]">
              {liveVagueTerms.length > 0 ? (
                <>
                  Flagged words: <span className="text-[#854D0E]">{liveVagueTerms.slice(0, 5).join(', ')}</span>
                </>
              ) : (
                <span className="text-[#0F0E0D]">No common vague adjectives detected</span>
              )}
              {liveConflicts.length > 0 && (
                <span className="text-[#B91C1C] ml-2">· {liveConflicts.length} numeric/date conflict</span>
              )}
            </span>
          </div>
          <div className="h-1.5 w-full rounded-full bg-[#F7F6F3] overflow-hidden">
            <div
              className={`h-full w-full progress-bar-fill rounded-full ${
                liveClarityScore >= 75 ? 'bg-[#0F0E0D]' : liveClarityScore >= 45 ? 'bg-[#DF691B]' : 'bg-[#DC2626]'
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
              className="btn-spring inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold bg-[#0F0E0D] text-white rounded-lg hover:bg-[#232220] disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap"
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
              className="btn-spring inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-[#0F0E0D] border border-[#E6E2DA] rounded-lg hover:bg-[#F2F0EB] disabled:opacity-50 whitespace-nowrap"
            >
              <Wand2 className="w-3.5 h-3.5 text-[#9A3F0B]" />
              Run Deterministic Demo Analysis
            </button>
            <button
              type="button"
              onClick={handleCopyQuestions}
              className="btn-spring inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#0F0E0D] border border-[#E6E2DA] bg-[#F7F6F3] rounded-lg hover:border-[#0F0E0D]/50 whitespace-nowrap"
            >
              {copiedQuestions ? (
                <>
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#0F0E0D] check-pop" />
                  <span className="text-[#232220]">Questions Copied!</span>
                </>
              ) : (
                <>
                  <ClipboardCopy className="w-3.5 h-3.5 text-[#0F0E0D]" />
                  Copy Questions for Client
                </>
              )}
            </button>
          </div>
          <p className="text-xs text-[#767169]">
            {!aiConsentGranted
              ? 'External AI consent is disabled in Settings.'
              : geminiConfigured
              ? 'Gemini calls run server-side and are Zod-validated.'
              : 'No server key detected — use Deterministic Demo Analysis.'}
          </p>
        </div>
      </section>

      {/* Extracted Requirements Table */}
      <section className="bg-[#FFFFFF] border border-[#E6E2DA] rounded-lg overflow-hidden">
        <div className="p-4 border-b border-[#E6E2DA] flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1 p-1 bg-[#F7F6F3] border border-[#E6E2DA] rounded-md">
            {(['All', ...STATUS_OPTIONS] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                  statusFilter === st
                    ? 'bg-[#F2F0EB] text-[#0F0E0D]'
                    : 'text-[#767169] hover:text-[#0F0E0D]'
                }`}
              >
                {st}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <div className="relative flex-1 sm:w-56">
              <Search className="w-3.5 h-3.5 text-[#767169] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filter requirements..."
                className="w-full pl-8 pr-3 py-1.5 text-xs bg-[#F7F6F3] border border-[#E6E2DA] rounded-md text-[#0F0E0D] placeholder:text-[#767169]"
              />
            </div>
            <button
              type="button"
              onClick={() => setShowAddForm((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#0F0E0D] border border-[#E6E2DA] rounded-md hover:bg-[#F2F0EB] whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Item
            </button>
          </div>
        </div>

        {showAddForm && (
          <form onSubmit={handleSaveNewReq} className="p-4 border-b border-[#E6E2DA] bg-[#F7F6F3] grid grid-cols-1 md:grid-cols-12 gap-3">
            <input
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="Requirement title *"
              className="md:col-span-4 px-3 py-1.5 text-xs bg-[#FFFFFF] border border-[#E6E2DA] rounded-md text-[#0F0E0D]"
            />
            <select
              value={newCat}
              onChange={(e) => setNewCat(e.target.value as RequirementCategory)}
              className="md:col-span-2 px-2 py-1.5 text-xs bg-[#FFFFFF] border border-[#E6E2DA] rounded-md text-[#0F0E0D]"
            >
              {CATEGORY_OPTIONS.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
            <select
              value={newStatus}
              onChange={(e) => setNewStatus(e.target.value as RequirementStatus)}
              className="md:col-span-2 px-2 py-1.5 text-xs bg-[#FFFFFF] border border-[#E6E2DA] rounded-md text-[#0F0E0D]"
            >
              {STATUS_OPTIONS.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
            <input
              value={newQuote}
              onChange={(e) => setNewQuote(e.target.value)}
              placeholder="Exact quote from request (optional)"
              className="md:col-span-4 px-3 py-1.5 text-xs bg-[#FFFFFF] border border-[#E6E2DA] rounded-md text-[#0F0E0D]"
            />
            <input
              value={newDesc}
              onChange={(e) => setNewDesc(e.target.value)}
              placeholder="Detailed description"
              className="md:col-span-9 px-3 py-1.5 text-xs bg-[#FFFFFF] border border-[#E6E2DA] rounded-md text-[#0F0E0D]"
            />
            <div className="md:col-span-3 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowAddForm(false)}
                className="px-3 py-1.5 text-xs text-[#767169] hover:text-[#0F0E0D]"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-3 py-1.5 text-xs font-medium bg-[#0F0E0D] text-white rounded-md hover:bg-[#232220]"
              >
                Save Requirement
              </button>
            </div>
          </form>
        )}

        <div className="divide-y divide-[#E6E2DA]">
          {filteredReqs.length === 0 ? (
            <div className="p-10 text-center text-sm text-[#767169]">
              No requirements match the current filter.
            </div>
          ) : (
            filteredReqs.map((r) => {
              const isEditing = editingId === r.id;
              const isDup = duplicateIds.has(r.id);
              const quotePreview = verifyQuoteInSource(project.originalRequest, r.evidenceQuote);
              return (
                <div key={r.id} className="p-4 hover:bg-[#F2F0EB] transition-colors">
                  <div className="flex flex-col md:flex-row md:items-start justify-between gap-3">
                    <div className="space-y-1.5 flex-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs">
                        <span className="font-mono text-[#767169] tabular-nums">{r.id}</span>
                        <span className="text-[#94A396]">·</span>
                        <StatusText status={r.status} />
                        <span className="text-[#94A396]">·</span>
                        <span className="text-[#767169] capitalize">{r.category}</span>
                        <span className="text-[#94A396]">·</span>
                        <VerificationText state={r.verificationState} />
                        {isDup && (
                          <>
                            <span className="text-[#94A396]">·</span>
                            <span className="text-[#854D0E] font-medium">Possible duplicate</span>
                          </>
                        )}
                      </div>

                      {isEditing ? (
                        <div className="pt-2 space-y-2">
                          <input
                            value={r.title}
                            onChange={(e) => onUpdateRequirement(r.id, { title: e.target.value })}
                            className="w-full px-3 py-1.5 text-sm bg-[#F7F6F3] border border-[#D4CEC4] rounded-md text-[#0F0E0D]"
                          />
                          <textarea
                            value={r.description}
                            rows={2}
                            onChange={(e) => onUpdateRequirement(r.id, { description: e.target.value })}
                            className="w-full px-3 py-1.5 text-xs bg-[#F7F6F3] border border-[#D4CEC4] rounded-md text-[#0F0E0D]"
                          />
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                            <select
                              value={r.status}
                              onChange={(e) =>
                                onUpdateRequirement(r.id, { status: e.target.value as RequirementStatus })
                              }
                              className="px-2 py-1.5 text-xs bg-[#F7F6F3] border border-[#D4CEC4] rounded-md text-[#0F0E0D]"
                            >
                              {STATUS_OPTIONS.map((s) => (
                                <option key={s} value={s}>{s}</option>
                              ))}
                            </select>
                            <input
                              value={r.evidenceQuote}
                              onChange={(e) => onUpdateRequirement(r.id, { evidenceQuote: e.target.value })}
                              placeholder="Source quote"
                              className="sm:col-span-2 px-3 py-1.5 text-xs bg-[#F7F6F3] border border-[#D4CEC4] rounded-md text-[#0F0E0D]"
                            />
                          </div>
                          <p className="text-[11px] text-[#767169]">Live quote check: {quotePreview.explanation}</p>
                        </div>
                      ) : (
                        <>
                          <h3 className="text-sm font-semibold text-[#0F0E0D]">{r.title}</h3>
                          <p className="text-xs text-[#4F4B45] leading-relaxed">{r.description}</p>
                          {r.evidenceQuote && (
                            <p className="text-xs text-[#767169] italic">
                              “{r.evidenceQuote}”
                              {r.sourceStart !== null && (
                                <span className="not-italic font-mono text-[11px] text-[#767169] ml-2 tabular-nums">
                                  chars {r.sourceStart}–{r.sourceEnd}
                                </span>
                              )}
                            </p>
                          )}
                          <p className="text-xs text-[#767169]">
                            {r.statusReason}
                            {r.vagueTerms.length > 0 && (
                              <span className="text-[#854D0E] ml-1">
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
                        className="px-2.5 py-1 text-xs font-medium text-[#4F4B45] border border-[#E6E2DA] rounded hover:bg-[#F2F0EB] whitespace-nowrap"
                      >
                        {isEditing ? 'Done' : 'Edit'}
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteRequirement(r.id)}
                        className="p-1.5 text-[#767169] hover:text-[#B91C1C] rounded"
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
