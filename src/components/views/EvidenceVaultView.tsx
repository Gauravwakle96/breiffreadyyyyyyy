import React, { useMemo, useState } from 'react';
import { Check, Copy, Search } from 'lucide-react';
import type { Project, Requirement } from '../../types/buildsignal';
import { VAGUE_TERMS_DICTIONARY, verifyQuoteInSource } from '../../engine/deterministic';
import { StatusText, VerificationText } from '../shared/UiPrimitives';

export function EvidenceVaultView({
  project,
  onUpdateRequirement,
  onNotify,
}: {
  project: Project;
  onUpdateRequirement: (reqId: string, patch: Partial<Requirement>) => void;
  onNotify: (text: string, tone?: 'info' | 'success' | 'error') => void;
}) {
  const [selectedReqId, setSelectedReqId] = useState<string>(project.requirements[0]?.id || '');
  const [copiedQuestions, setCopiedQuestions] = useState(false);

  const selectedReq = project.requirements.find((r) => r.id === selectedReqId) || project.requirements[0];

  const highlightedParts = useMemo(() => {
    const src = project.originalRequest;
    if (!selectedReq || !selectedReq.evidenceQuote.trim()) {
      return [{ text: src, highlighted: false }];
    }
    const v = verifyQuoteInSource(src, selectedReq.evidenceQuote);
    if (v.start === null || v.end === null) {
      return [{ text: src, highlighted: false }];
    }
    return [
      { text: src.slice(0, v.start), highlighted: false },
      { text: src.slice(v.start, v.end), highlighted: true },
      { text: src.slice(v.end), highlighted: false },
    ];
  }, [project.originalRequest, selectedReq]);

  const prioritizedQuestions = useMemo(() => {
    return project.requirements
      .filter((r) => r.status !== 'Confirmed')
      .sort((a, b) => {
        const rank = (s: Requirement['status']) =>
          s === 'Conflicting' ? 0 : s === 'Missing' ? 1 : s === 'Needs Clarification' ? 2 : 3;
        return rank(a.status) - rank(b.status);
      })
      .map((r, i) => ({
        index: i + 1,
        id: r.id,
        status: r.status,
        question:
          r.status === 'Conflicting'
            ? `Reconcile conflict on "${r.title}": ${r.description}`
            : r.vagueTerms.length > 0
            ? `For "${r.title}", define measurable targets to replace vague term(s): ${r.vagueTerms.join(', ')}.`
            : `Please confirm the exact requirement and acceptance expectation for "${r.title}".`,
      }));
  }, [project.requirements]);

  function handleCopyQuestions() {
    const text = prioritizedQuestions
      .map((q) => `${q.index}. [${q.status}] ${q.question}`)
      .join('\n');
    navigator.clipboard?.writeText(text).then(() => {
      setCopiedQuestions(true);
      onNotify('Prioritized client questions copied to clipboard.', 'success');
      setTimeout(() => setCopiedQuestions(false), 2000);
    });
  }

  const verifiedCount = project.requirements.filter(
    (r) => r.verificationState === 'verified_exact' || r.verificationState === 'verified_normalized'
  ).length;
  const unverifiedCount = project.requirements.filter((r) => r.verificationState === 'unverified').length;

  return (
    <div className="space-y-6 view-enter">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-100">Evidence Vault</h1>
          <p className="text-sm text-slate-400 mt-1">
            Deterministic substring verification checks every quotation against the verbatim client request. Unsupported claims are rejected.
          </p>
        </div>
        <div className="flex items-center gap-4 text-xs font-mono tabular-nums">
          <span className="text-emerald-400">{verifiedCount} verified</span>
          <span className="text-slate-600">·</span>
          <span className="text-red-400">{unverifiedCount} rejected</span>
        </div>
      </div>

      {/* Split Inspector */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left: Requirement Evidence List */}
        <div className="lg:col-span-5 bg-[#0E131F] border border-[#1F293D] rounded-lg overflow-hidden">
          <div className="px-4 py-3 border-b border-[#1F293D] flex items-center justify-between text-xs text-slate-400">
            <span className="font-medium text-slate-200">Extracted Claims</span>
            <span className="inline-flex items-center gap-1">
              <Search className="w-3.5 h-3.5" /> Select to inspect
            </span>
          </div>
          <div className="divide-y divide-[#1F293D] max-h-[460px] overflow-y-auto">
            {project.requirements.map((r) => {
              const active = r.id === selectedReq?.id;
              return (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => setSelectedReqId(r.id)}
                  className={`w-full text-left px-4 py-3.5 transition-colors ${
                    active ? 'bg-[#141B2B]' : 'hover:bg-[#141B2B]/50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-mono text-slate-400 tabular-nums">{r.id}</span>
                    <VerificationText state={r.verificationState} />
                  </div>
                  <p className="mt-1 text-sm font-medium text-slate-100">{r.title}</p>
                  <div className="mt-1 flex items-center gap-2 text-xs">
                    <StatusText status={r.status} />
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Right: Highlighted Original Request + Quote Editor */}
        <div className="lg:col-span-7 space-y-5">
          <div className="bg-[#0E131F] border border-[#1F293D] rounded-lg p-5">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-sm font-semibold text-slate-100">Original Request (Highlighted Match)</h2>
              {selectedReq && selectedReq.sourceStart !== null && (
                <span className="font-mono text-xs text-[#22D3EE] tabular-nums">
                  Offset {selectedReq.sourceStart}–{selectedReq.sourceEnd}
                </span>
              )}
            </div>
            <div className="p-4 bg-[#07090F] border border-[#1F293D] rounded-md text-sm leading-7 text-slate-200 whitespace-pre-wrap">
              {highlightedParts.map((part, i) =>
                part.highlighted ? (
                  <mark
                    key={i}
                    className="bg-[#22D3EE]/25 text-[#F1F5F9] rounded px-1 py-0.5 ring-1 ring-[#22D3EE]/50"
                  >
                    {part.text}
                  </mark>
                ) : (
                  <span key={i}>{part.text}</span>
                )
              )}
            </div>

            {selectedReq && (
              <div className="mt-4 pt-4 border-t border-[#1F293D] space-y-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-slate-300">Manual Quote Correction ({selectedReq.id})</span>
                  <VerificationText state={selectedReq.verificationState} />
                </div>
                <textarea
                  value={selectedReq.evidenceQuote}
                  onChange={(e) => onUpdateRequirement(selectedReq.id, { evidenceQuote: e.target.value })}
                  rows={2}
                  placeholder="Copy an exact phrase from the original request above..."
                  className="w-full px-3 py-2 text-xs bg-[#07090F] border border-[#1F293D] rounded-md text-slate-100 focus:border-[#22D3EE]"
                />
                <p className="text-xs text-slate-400">
                  {verifyQuoteInSource(project.originalRequest, selectedReq.evidenceQuote).explanation}
                </p>

                {selectedReq.vagueTerms.length > 0 && (
                  <div className="pt-2 space-y-1.5">
                    <p className="text-xs font-medium text-amber-400">Flagged Vague Wording</p>
                    {selectedReq.vagueTerms.map((term) => (
                      <p key={term} className="text-xs text-slate-300">
                        <span className="font-mono text-amber-300">{term}</span>: {VAGUE_TERMS_DICTIONARY[term] || 'Ambiguous wording requires concrete definition.'}
                      </p>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Copyable Client Clarification Questions */}
          <div className="bg-[#0E131F] border border-[#1F293D] rounded-lg p-5">
            <div className="flex items-center justify-between gap-3 mb-3">
              <div>
                <h2 className="text-sm font-semibold text-slate-100">Prioritized Questions for Client</h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  Copy and send directly before committing to development.
                </p>
              </div>
              <button
                type="button"
                disabled={prioritizedQuestions.length === 0}
                onClick={handleCopyQuestions}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#22D3EE] border border-[#22D3EE]/40 rounded-md hover:bg-[#22D3EE]/10 disabled:opacity-50 whitespace-nowrap"
              >
                {copiedQuestions ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                {copiedQuestions ? 'Copied' : 'Copy List'}
              </button>
            </div>
            {prioritizedQuestions.length === 0 ? (
              <p className="text-xs text-slate-400">No open clarification questions remain.</p>
            ) : (
              <ol className="space-y-2.5 text-xs text-slate-200 list-decimal list-inside">
                {prioritizedQuestions.map((q) => (
                  <li key={q.id} className="leading-relaxed">
                    <span className="font-mono text-slate-400 mr-1.5">[{q.status}]</span>
                    {q.question}
                  </li>
                ))}
              </ol>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
