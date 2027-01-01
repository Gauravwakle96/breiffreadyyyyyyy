import React, { useState } from 'react';
import { Check, CheckCircle2, CircleHelp, Copy, MessageSquare, XCircle } from 'lucide-react';
import type { Project, Requirement } from '../../types/buildsignal';
import { StatusText } from '../shared/UiPrimitives';

export function ClientReviewView({
  project,
  onClientDecision,
  onSelectScenario,
  onAddComment,
  onNotify,
}: {
  project: Project;
  onClientDecision: (reqId: string, approval: NonNullable<Requirement['clientApproval']>) => void;
  onSelectScenario: (scenarioId: string, optionId: string) => void;
  onAddComment: (msg: string, relatedRequirementId?: string) => void;
  onNotify: (text: string, tone?: 'info' | 'success' | 'error') => void;
}) {
  const [commentText, setCommentText] = useState('');
  const [commentReqId, setCommentReqId] = useState<string>('');
  const [copiedLink, setCopiedLink] = useState(false);

  const shareUrl = `${window.location.origin}/?review=${project.reviewToken}`;

  function handleCopyLink() {
    navigator.clipboard?.writeText(shareUrl).then(() => {
      setCopiedLink(true);
      onNotify('Review link copied (contains no API keys or private credentials).', 'success');
      setTimeout(() => setCopiedLink(false), 2000);
    });
  }

  function handleSubmitComment(e: React.FormEvent) {
    e.preventDefault();
    if (!commentText.trim()) return;
    onAddComment(commentText.trim(), commentReqId || undefined);
    setCommentText('');
  }

  const approvedCount = project.requirements.filter((r) => r.clientApproval === 'Approved').length;

  return (
    <div className="space-y-6 view-enter">
      {/* Transparent Local Simulation Disclosure */}
      <div className="bg-[#0E131F] border border-violet-500/35 rounded-lg p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <p className="text-xs font-semibold text-violet-300">
            Simulated Local Client Review Session
          </p>
          <p className="text-xs text-slate-300 mt-0.5">
            This view demonstrates the clean client-facing approval flow without internal engineering controls.
            It runs locally in browser storage and does not represent multi-user cloud authentication.
          </p>
        </div>
        <button
          type="button"
          onClick={handleCopyLink}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-100 border border-[#2E3D59] rounded-md hover:bg-[#141B2B] whitespace-nowrap shrink-0"
        >
          {copiedLink ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
          {copiedLink ? 'Copied' : 'Copy Review Link'}
        </button>
      </div>

      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-100">{project.name} — Client Sign-Off</h1>
          <p className="text-sm text-slate-400 mt-1">
            Review confirmed items, choose preferred options, reject assumptions, and leave written clarifications.
          </p>
        </div>
        <p className="font-mono text-xs text-[#22D3EE] tabular-nums">
          {approvedCount}/{project.requirements.length} requirements approved
        </p>
      </div>

      {/* Requirement Approval Cards */}
      <div className="space-y-3">
        {project.requirements.map((r) => (
          <div
            key={r.id}
            className="bg-[#0E131F] border border-[#1F293D] rounded-lg p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
          >
            <div className="space-y-1.5 flex-1">
              <div className="flex flex-wrap items-center gap-x-2.5 text-xs">
                <span className="font-mono text-slate-400 tabular-nums">{r.id}</span>
                <span className="text-slate-600">·</span>
                <StatusText status={r.status} />
                <span className="text-slate-600">·</span>
                <span className="text-slate-300 font-medium">
                  Client: {r.clientApproval || 'Pending'}
                </span>
              </div>
              <h2 className="text-sm font-semibold text-slate-100">{r.title}</h2>
              <p className="text-xs text-slate-300 leading-relaxed">{r.description}</p>
              {r.evidenceQuote && (
                <p className="text-xs text-slate-400 italic">Your wording: “{r.evidenceQuote}”</p>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => onClientDecision(r.id, 'Approved')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border transition-colors ${
                  r.clientApproval === 'Approved'
                    ? 'bg-emerald-500/20 border-emerald-500/50 text-emerald-300'
                    : 'border-[#1F293D] text-slate-200 hover:bg-[#141B2B]'
                }`}
              >
                <CheckCircle2 className="w-3.5 h-3.5" /> Approve
              </button>
              <button
                type="button"
                onClick={() => onClientDecision(r.id, 'Clarification Requested')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border transition-colors ${
                  r.clientApproval === 'Clarification Requested'
                    ? 'bg-amber-500/20 border-amber-500/50 text-amber-300'
                    : 'border-[#1F293D] text-slate-200 hover:bg-[#141B2B]'
                }`}
              >
                <CircleHelp className="w-3.5 h-3.5" /> Clarify
              </button>
              <button
                type="button"
                onClick={() => onClientDecision(r.id, 'Rejected')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border transition-colors ${
                  r.clientApproval === 'Rejected'
                    ? 'bg-red-500/20 border-red-500/50 text-red-300'
                    : 'border-[#1F293D] text-slate-200 hover:bg-[#141B2B]'
                }`}
              >
                <XCircle className="w-3.5 h-3.5" /> Reject
              </button>
            </div>
          </div>
        ))}
      </div>

      {/* Scenario Choices for Client */}
      {project.scenarioGroups.length > 0 && (
        <section className="bg-[#0E131F] border border-[#1F293D] rounded-lg p-5 space-y-4">
          <h2 className="text-sm font-semibold text-slate-100">Open Option Decisions</h2>
          <div className="space-y-4">
            {project.scenarioGroups.map((s) => (
              <div key={s.id} className="border-t border-[#1F293D] pt-4 first:border-t-0 first:pt-0 space-y-2">
                <p className="text-xs font-medium text-slate-200">
                  {s.domain}: “{s.ambiguousPhrase}”
                </p>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                  {s.options.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onSelectScenario(s.id, opt.id)}
                      className={`text-left p-3 rounded-md border text-xs transition-colors ${
                        s.selectedOptionId === opt.id
                          ? 'border-[#22D3EE] bg-[#22D3EE]/10 text-slate-100'
                          : 'border-[#1F293D] bg-[#07090F] text-slate-300 hover:border-[#2E3D59]'
                      }`}
                    >
                      <p className="font-semibold">{opt.label}</p>
                      <p className="mt-1 text-slate-400">{opt.performanceTarget}</p>
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Client Comments */}
      <section className="bg-[#0E131F] border border-[#1F293D] rounded-lg p-5 space-y-4">
        <div className="flex items-center gap-2">
          <MessageSquare className="w-4 h-4 text-[#22D3EE]" />
          <h2 className="text-sm font-semibold text-slate-100">Review Comments</h2>
        </div>

        <form onSubmit={handleSubmitComment} className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
          <select
            value={commentReqId}
            onChange={(e) => setCommentReqId(e.target.value)}
            className="sm:col-span-3 px-3 py-2 text-xs bg-[#07090F] border border-[#1F293D] rounded-md text-slate-200"
          >
            <option value="">General Project Comment</option>
            {project.requirements.map((r) => (
              <option key={r.id} value={r.id}>{r.id}</option>
            ))}
          </select>
          <input
            value={commentText}
            onChange={(e) => setCommentText(e.target.value)}
            placeholder="Add clarification answer or feedback (simulated client)..."
            className="sm:col-span-7 px-3 py-2 text-xs bg-[#07090F] border border-[#1F293D] rounded-md text-slate-100"
          />
          <button
            type="submit"
            disabled={!commentText.trim()}
            className="sm:col-span-2 px-3 py-2 text-xs font-medium bg-[#22D3EE] text-[#07090F] rounded-md hover:bg-cyan-300 disabled:opacity-50"
          >
            Post
          </button>
        </form>

        <div className="divide-y divide-[#1F293D]">
          {project.comments.length === 0 ? (
            <p className="text-xs text-slate-400 pt-2">No review comments posted yet.</p>
          ) : (
            project.comments.map((c) => (
              <div key={c.id} className="py-3 text-xs">
                <div className="flex items-center justify-between gap-2 text-slate-400">
                  <span>
                    <strong className="text-slate-200">{c.authorName}</strong> · {c.role}
                    {c.relatedRequirementId ? ` · ${c.relatedRequirementId}` : ''}
                  </span>
                  <span className="font-mono text-[11px]">{new Date(c.createdAt).toLocaleString()}</span>
                </div>
                <p className="mt-1 text-slate-200 leading-relaxed">{c.message}</p>
              </div>
            ))
          )}
        </div>
      </section>
    </div>
  );
}
