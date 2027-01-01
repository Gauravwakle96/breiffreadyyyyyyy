import React, { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  CircleHelp,
  Info,
  Sparkles,
  X,
  XCircle,
} from 'lucide-react';
import type { QuoteVerificationState, RequirementStatus, TestabilityStatus } from '../../types/buildsignal';

/* ── Unboxed Semantic Status Labels (WCAG AA on warm ivory/white) ── */

export function StatusText({ status }: { status: RequirementStatus }) {
  switch (status) {
    case 'Confirmed':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1F7A53] whitespace-nowrap">
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
          Confirmed
        </span>
      );
    case 'Needs Clarification':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#854D0E] whitespace-nowrap">
          <CircleHelp className="w-3.5 h-3.5 shrink-0" />
          Needs Clarification
        </span>
      );
    case 'Missing':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#B91C1C] whitespace-nowrap">
          <XCircle className="w-3.5 h-3.5 shrink-0" />
          Missing
        </span>
      );
    case 'Conflicting':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#991B1B] whitespace-nowrap">
          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
          Conflicting
        </span>
      );
    case 'Assumed':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#9A3412] whitespace-nowrap">
          <Info className="w-3.5 h-3.5 shrink-0" />
          Assumed
        </span>
      );
    case 'Proposed':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1D5C43] whitespace-nowrap">
          <Sparkles className="w-3.5 h-3.5 shrink-0" />
          Proposed
        </span>
      );
  }
}

export function VerificationText({ state }: { state: QuoteVerificationState }) {
  if (state === 'verified_exact') {
    return <span className="text-xs font-semibold text-[#1F7A53] whitespace-nowrap">Verified exact</span>;
  }
  if (state === 'verified_normalized') {
    return <span className="text-xs font-semibold text-[#2B6E52] whitespace-nowrap">Verified normalized</span>;
  }
  if (state === 'unverified') {
    return <span className="text-xs font-semibold text-[#B91C1C] whitespace-nowrap">Unverified quote</span>;
  }
  return <span className="text-xs font-medium text-[#64746B] whitespace-nowrap">No quote</span>;
}

export function TestabilityText({ status }: { status: TestabilityStatus }) {
  if (status === 'Potentially Testable') {
    return <span className="text-xs font-semibold text-[#1F7A53] whitespace-nowrap">Potentially Testable</span>;
  }
  if (status === 'Partially Testable') {
    return <span className="text-xs font-semibold text-[#854D0E] whitespace-nowrap">Partially Testable</span>;
  }
  return <span className="text-xs font-semibold text-[#B91C1C] whitespace-nowrap">Not Testable</span>;
}

/* ── Confirmation Modal ── */

export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = 'Confirm',
  destructive = false,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  destructive?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F0E0D]/40 backdrop-blur-md p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-title"
    >
      <div className="w-full max-w-md glass-modal rounded-3xl p-6 check-pop">
        <div className="flex items-start justify-between gap-4">
          <h3 id="confirm-title" className="text-base font-bold text-[#0F0E0D]">
            {title}
          </h3>
          <button
            type="button"
            onClick={onCancel}
            className="text-[#767169] hover:text-[#0F0E0D] p-1 rounded-lg"
            aria-label="Close dialog"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <p className="mt-3 text-sm text-[#4F4B45] leading-relaxed">{message}</p>
        <div className="mt-6 flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onCancel}
            className="btn-gloss-glass px-4 py-2 text-xs font-semibold rounded-full whitespace-nowrap"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className={`px-4 py-2 text-xs font-bold rounded-full whitespace-nowrap ${
              destructive
                ? 'btn-spring bg-gradient-to-b from-[#DC2626] to-[#B91C1C] hover:brightness-105 text-white border border-[#991B1B]/40 shadow-[inset_0_1px_0_rgba(255,255,255,0.35),0_8px_20px_-8px_rgba(185,28,28,0.5)]'
                : 'btn-obsidian'
            }`}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

/* ── Toast Notification Bar ── */

export interface ToastMessage {
  id: string;
  text: string;
  tone: 'info' | 'success' | 'error';
}

export function ToastStack({
  toasts,
  onDismiss,
}: {
  toasts: ToastMessage[];
  onDismiss: (id: string) => void;
}) {
  if (toasts.length === 0) return null;
  return (
    <div className="fixed bottom-5 right-5 z-50 flex flex-col gap-2 max-w-sm no-print">
      {toasts.map((t) => (
        <div
          key={t.id}
          role="status"
          className={`check-pop glass-toast flex items-center justify-between gap-3 px-4 py-3 text-xs font-semibold rounded-2xl border ${
            t.tone === 'success'
              ? 'bg-[#0D0D0E]/92 border-white/15 text-white'
              : t.tone === 'error'
              ? 'bg-[#FEF2F2]/94 border-[#FECACA] text-[#991B1B]'
              : 'bg-[#FDF2E4]/94 border-[#F0CAA1] text-[#9A3F0B]'
          }`}
        >
          <span>{t.text}</span>
          <button
            type="button"
            onClick={() => onDismiss(t.id)}
            className="text-current opacity-70 hover:opacity-100 shrink-0"
            aria-label="Dismiss notification"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      ))}
    </div>
  );
}

/* ── Legacy New Project Draft interface kept exported for compatibility ── */

export interface NewProjectDraft {
  name: string;
  category: string;
  clientName: string;
  description: string;
  expectedDeadline: string;
  budgetRange: string;
  preferredTech: string;
  complexity: 'Low' | 'Medium' | 'High' | 'Enterprise';
  originalRequest: string;
}

export function CreateProjectModal({
  open,
  onClose,
  onCreate,
}: {
  open: boolean;
  onClose: () => void;
  onCreate: (draft: NewProjectDraft) => void;
}) {
  const [name, setName] = useState('');
  const [originalRequest, setOriginalRequest] = useState('');
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F0E0D]/40 backdrop-blur-md p-4">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (name.trim().length < 2 || originalRequest.trim().length < 12) return;
          onCreate({
            name: name.trim(),
            category: 'General',
            clientName: 'Customer',
            description: originalRequest.trim().slice(0, 140),
            expectedDeadline: 'TBD',
            budgetRange: 'TBD',
            preferredTech: 'Recommended',
            complexity: 'Medium',
            originalRequest: originalRequest.trim(),
          });
        }}
        className="w-full max-w-lg glass-modal rounded-3xl p-6 space-y-4 check-pop"
      >
        <h2 className="text-lg font-bold text-[#0F0E0D]">Create Project</h2>
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Project Name"
          className="w-full px-3.5 py-2 text-sm bg-white border border-[#D4CEC4] rounded-xl text-[#0F0E0D]"
        />
        <textarea
          value={originalRequest}
          onChange={(e) => setOriginalRequest(e.target.value)}
          rows={4}
          placeholder="Client request..."
          className="w-full px-3.5 py-2 text-sm bg-white border border-[#D4CEC4] rounded-xl text-[#0F0E0D]"
        />
        <div className="flex justify-end gap-2.5">
          <button type="button" onClick={onClose} className="btn-gloss-glass px-4 py-2 text-xs font-semibold rounded-full">Cancel</button>
          <button type="submit" className="btn-obsidian px-4 py-2 text-xs font-bold rounded-full">Create</button>
        </div>
      </form>
    </div>
  );
}
