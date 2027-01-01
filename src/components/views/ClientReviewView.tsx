import React, { useState } from 'react';
import { Check, CheckCircle2, CircleHelp, Copy, Globe2, MessageSquare, RefreshCw, XCircle } from 'lucide-react';
import type { Project, Requirement } from '../../types/buildsignal';
import { StatusText } from '../shared/UiPrimitives';

export function ClientReviewView({
  project,
  isPublicReviewSession,
  canManageReviewToken,
  onRotateReviewToken,
  onClientDecision,
  onSelectScenario,
  onAddComment,
  onNotify,
}: {
  project: Project;
  isPublicReviewSession?: boolean;
  canManageReviewToken?: boolean;
  onRotateReviewToken?: () => void;
  onClientDecision: (reqId: string, approval: NonNullable<Requirement['clientApproval']>) => void;
  onSelectScenario: (scenarioId: string, optionId: string) => void;
  onAddComment: (msg: string, relatedRequirementId?: string, authorName?: string) => void;
  onNotify: (text: string, tone?: 'info' | 'success' | 'error') => void;
}) {
  const [commentText, setCommentText] = useState('');
  const [commentReqId, setCommentReqId] = useState<string>('');
  const [authorName, setAuthorName] = useState(project.clientName || 'Client Reviewer');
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
    onAddComment(commentText.trim(), commentReqId || undefined, authorName.trim() || 'Client Reviewer');
    setCommentText('');
  }

  const approvedCount = project.requirements.filter((r) => r.clientApproval === 'Approved').length;

  return (
    <div className="space-y-6 view-enter">
      {/* Transparent Sync Mode Banner */}
      <div
        className={`rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border ${
          isPublicReviewSession
            ? 'bg-[#F2F0EB] border-[#0F0E0D]/40'
            : 'bg-[#FDF2E4]/85 border-[#F0CAA1]'
        }`}
      >
        <div className="flex items-start gap-2.5">
          <Globe2 className={`w-4 h-4 mt-0.5 shrink-0 ${isPublicReviewSession ? 'text-[#0F0E0D]' : 'text-[#9A3F0B]'}`} />
          <div>
            <p className={`text-xs font-bold ${isPublicReviewSession ? 'text-[#0F0E0D]' : 'text-[#9A3F0B]'}`}>
              {isPublicReviewSession
                ? 'Live Shared Client Review Link — Server Synced'
                : project.isDemo
                ? 'Demo Client Review Session (Local Preview)'
                : 'Account Project Review — Syncs via Share Link'}
            </p>
            <p className="text-xs text-[#4F4B45] mt-0.5">
              {isPublicReviewSession
                ? 'Your approvals and comments save directly to the project owner’s server record via this secure token.'
                : project.isDemo
                ? 'Save a copy to your account to generate a live server-synced share link for real external clients.'
                : 'Share this link with your client. Links expire after 30 days and can be rotated anytime.'}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {canManageReviewToken && onRotateReviewToken && (
            <button
              type="button"
              onClick={onRotateReviewToken}
              className="btn-spring inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#4F4B45] bg-[#FFFFFF] border border-[#D4CEC4] rounded-xl hover:text-[#0F0E0D] hover:bg-[#F2F0EB] whitespace-nowrap"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Rotate Link
            </button>
          )}
          <button
            type="button"
            onClick={handleCopyLink}
            className="btn-spring inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#0F0E0D] bg-[#FFFFFF] border border-[#D4CEC4] rounded-xl hover:bg-[#F2F0EB] whitespace-nowrap shrink-0"
          >
            {copiedLink ? <Check className="w-3.5 h-3.5 text-[#0F0E0D]" /> : <Copy className="w-3.5 h-3.5" />}
            {copiedLink ? 'Copied!' : 'Copy Review Link'}
          </button>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-[#0F0E0D]">{project.name} — Client Sign-Off</h1>
          <p className="text-sm text-[#4F4B45] mt-1">
            Approve confirmed items, ask for clarification, reject assumptions, and leave written replies.
          </p>
        </div>
        <p className="font-mono text-xs font-bold text-[#0F0E0D] bg-[#F2F0EB] border border-[#D4CEC4] px-3 py-1.5 rounded-lg tabular-nums">
          {approvedCount}/{project.requirements.length} approved
        </p>
      </div>

      {/* Requirement Approval Cards */}
      <div className="space-y-3">
        {project.requirements.map((r) => (
          <div
            key={r.id}
            className="bg-[#FFFFFF] border border-[#E6E2DA] rounded-2xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 card-lift"
          >
            <div className="space-y-1.5 flex-1">
              <div className="flex flex-wrap items-center gap-x-2.5 text-xs">
                <span className="font-mono font-semibold text-[#767169] tabular-nums">{r.id}</span>
                <span className="text-[#D4CEC4]">·</span>
                <StatusText status={r.status} />
                <span className="text-[#D4CEC4]">·</span>
                <span className="text-[#0F0E0D] font-semibold">
                  Client: {r.clientApproval || 'Pending'}
                </span>
              </div>
              <h2 className="text-sm font-bold text-[#0F0E0D]">{r.title}</h2>
              <p className="text-xs text-[#4F4B45] leading-relaxed">{r.description}</p>
              {r.evidenceQuote && (
                <p className="text-xs text-[#767169] italic">Your wording: “{r.evidenceQuote}”</p>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => onClientDecision(r.id, 'Approved')}
                className={`btn-spring inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border ${
                  r.clientApproval === 'Approved'
                    ? 'bg-[#0F0E0D] border-[#0F0E0D] text-white check-pop'
                    : 'bg-[#F7F6F3] border-[#E6E2DA] text-[#0F0E0D] hover:bg-[#F2F0EB]'
                }`}
              >
                <CheckCircle2 className="w-3.5 h-3.5" /> Approve
              </button>
              <button
                type="button"
                onClick={() => onClientDecision(r.id, 'Clarification Requested')}
                className={`btn-spring inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border ${
                  r.clientApproval === 'Clarification Requested'
                    ? 'bg-[#FDF2E4] border-[#CA8A04] text-[#9A3F0B] check-pop'
                    : 'bg-[#F7F6F3] border-[#E6E2DA] text-[#0F0E0D] hover:bg-[#FDF2E4]/60'
                }`}
              >
                <CircleHelp className="w-3.5 h-3.5" /> Clarify
              </button>
              <button
                type="button"
                onClick={() => onClientDecision(r.id, 'Rejected')}
                className={`btn-spring inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border ${
                  r.clientApproval === 'Rejected'
                    ? 'bg-[#FEF2F2] border-[#DC2626] text-[#B91C1C] check-pop'
                    : 'bg-[#F7F6F3] border-[#E6E2DA] text-[#0F0E0D] hover:bg-[#FEF2F2]'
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
        <section className="bg-[#FFFFFF] border border-[#E6E2DA] rounded-2xl p-5 space-y-4">
          <h2 className="text-sm font-bold text-[#0F0E0D]">Open Option Decisions</h2>
          <div className="space-y-4">
            {project.scenarioGroups.map((s) => (
              <div key={s.id} className="border-t border-[#E6E2DA] pt-4 first:border-t-0 first:pt-0 space-y-2">
                <p className="text-xs font-semibold text-[#0F0E0D]">
                  {s.domain}: “{s.ambiguousPhrase}”
                </p>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                  {s.options.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onSelectScenario(s.id, opt.id)}
                      className={`btn-spring text-left p-3.5 rounded-xl border text-xs ${
                        s.selectedOptionId === opt.id
                          ? 'border-[#0F0E0D] bg-[#F2F0EB] text-[#0F0E0D]'
                          : 'border-[#E6E2DA] bg-[#F7F6F3] text-[#4F4B45] hover:border-[#0F0E0D]/40'
                      }`}
                    >
                      <p className="font-bold text-[#0F0E0D]">{opt.label}</p>
                      <p className="mt-1 text-[#4F4B45]">{opt.performanceTarget}</p>
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Client Comments */}
      <section className="bg-[#FFFFFF] border border-[#E6E2DA] rounded-2xl p-5 space-y-4">
        <div className="flex items-center gap-2">
          <MessageSquare className="w-4 h-4 text-[#0F0E0D]" />
          <h2 className="text-sm font-bold text-[#0F0E0D]">Review Comments</h2>
        </div>

        <form onSubmit={handleSubmitComment} className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
          <input
            value={authorName}
            onChange={(e) => setAuthorName(e.target.value)}
            placeholder="Your name"
            className="sm:col-span-3 px-3 py-2 text-xs bg-[#F7F6F3] border border-[#E6E2DA] rounded-lg text-[#0F0E0D] focus:border-[#0F0E0D] focus:outline-none"
          />
          <select
            value={commentReqId}
            onChange={(e) => setCommentReqId(e.target.value)}
            className="sm:col-span-2 px-3 py-2 text-xs bg-[#F7F6F3] border border-[#E6E2DA] rounded-lg text-[#0F0E0D] focus:border-[#0F0E0D] focus:outline-none"
          >
            <option value="">General</option>
            {project.requirements.map((r) => (
              <option key={r.id} value={r.id}>{r.id}</option>
            ))}
          </select>
          <input
            value={commentText}
            onChange={(e) => setCommentText(e.target.value)}
            placeholder="Add clarification answer or feedback..."
            className="sm:col-span-5 px-3 py-2 text-xs bg-[#F7F6F3] border border-[#E6E2DA] rounded-lg text-[#0F0E0D] focus:border-[#0F0E0D] focus:outline-none"
          />
          <button
            type="submit"
            disabled={!commentText.trim()}
            className="btn-spring sm:col-span-2 px-3 py-2 text-xs font-bold bg-[#0F0E0D] text-white rounded-lg hover:bg-[#232220] disabled:opacity-50"
          >
            Post
          </button>
        </form>

        <div className="divide-y divide-[#E6E2DA]">
          {project.comments.length === 0 ? (
            <p className="text-xs text-[#767169] pt-2">No review comments posted yet.</p>
          ) : (
            project.comments.map((c) => (
              <div key={c.id} className="py-3 text-xs">
                <div className="flex items-center justify-between gap-2 text-[#767169]">
                  <span>
                    <strong className="text-[#0F0E0D]">{c.authorName}</strong> · {c.role}
                    {c.relatedRequirementId ? ` · ${c.relatedRequirementId}` : ''}
                  </span>
                  <span className="font-mono text-[11px]">{new Date(c.createdAt).toLocaleString()}</span>
                </div>
                <p className="mt-1 text-[#0F0E0D] leading-relaxed">{c.message}</p>
              </div>
            ))
          )}
        </div>
      </section>
    </div>
  );
}
