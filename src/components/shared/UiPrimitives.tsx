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

/* ── Unboxed Semantic Status Labels (color + icon + text, zero pill clutter) ── */

export function StatusText({ status }: { status: RequirementStatus }) {
  switch (status) {
    case 'Confirmed':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-400 whitespace-nowrap">
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
          Confirmed
        </span>
      );
    case 'Needs Clarification':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-400 whitespace-nowrap">
          <CircleHelp className="w-3.5 h-3.5 shrink-0" />
          Needs Clarification
        </span>
      );
    case 'Missing':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-rose-400 whitespace-nowrap">
          <XCircle className="w-3.5 h-3.5 shrink-0" />
          Missing
        </span>
      );
    case 'Conflicting':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-red-400 whitespace-nowrap">
          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
          Conflicting
        </span>
      );
    case 'Assumed':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-orange-300 whitespace-nowrap">
          <Info className="w-3.5 h-3.5 shrink-0" />
          Assumed
        </span>
      );
    case 'Proposed':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-violet-400 whitespace-nowrap">
          <Sparkles className="w-3.5 h-3.5 shrink-0" />
          Proposed
        </span>
      );
  }
}

export function VerificationText({ state }: { state: QuoteVerificationState }) {
  if (state === 'verified_exact') {
    return <span className="text-xs font-medium text-emerald-400 whitespace-nowrap">Verified exact</span>;
  }
  if (state === 'verified_normalized') {
    return <span className="text-xs font-medium text-cyan-300 whitespace-nowrap">Verified normalized</span>;
  }
  if (state === 'unverified') {
    return <span className="text-xs font-medium text-red-400 whitespace-nowrap">Unverified quote</span>;
  }
  return <span className="text-xs font-medium text-slate-400 whitespace-nowrap">No quote</span>;
}

export function TestabilityText({ status }: { status: TestabilityStatus }) {
  if (status === 'Potentially Testable') {
    return <span className="text-xs font-medium text-emerald-400 whitespace-nowrap">Potentially Testable</span>;
  }
  if (status === 'Partially Testable') {
    return <span className="text-xs font-medium text-amber-400 whitespace-nowrap">Partially Testable</span>;
  }
  return <span className="text-xs font-medium text-rose-400 whitespace-nowrap">Not Testable</span>;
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
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-title"
    >
      <div className="w-full max-w-md bg-[#0E131F] border border-[#1F293D] rounded-lg p-6">
        <div className="flex items-start justify-between gap-4">
          <h3 id="confirm-title" className="text-base font-semibold text-slate-100">
            {title}
          </h3>
          <button
            type="button"
            onClick={onCancel}
            className="text-slate-400 hover:text-slate-200 p-1 rounded"
            aria-label="Close dialog"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <p className="mt-3 text-sm text-slate-300 leading-relaxed">{message}</p>
        <div className="mt-6 flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onCancel}
            className="px-4 py-2 text-xs font-medium text-slate-300 border border-[#1F293D] rounded-md hover:bg-[#141B2B] transition-colors whitespace-nowrap"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className={`px-4 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              destructive
                ? 'bg-red-600 hover:bg-red-500 text-white'
                : 'bg-[#22D3EE] hover:bg-cyan-300 text-[#07090F]'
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
          className={`flex items-center justify-between gap-3 px-4 py-3 text-xs font-medium rounded-md border bg-[#0E131F] ${
            t.tone === 'success'
              ? 'border-emerald-500/40 text-emerald-200'
              : t.tone === 'error'
              ? 'border-red-500/40 text-red-200'
              : 'border-[#2E3D59] text-slate-200'
          }`}
        >
          <span>{t.text}</span>
          <button
            type="button"
            onClick={() => onDismiss(t.id)}
            className="text-slate-400 hover:text-white shrink-0"
            aria-label="Dismiss notification"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      ))}
    </div>
  );
}

/* ── New Project Modal ── */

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
  const [category, setCategory] = useState('Web Application');
  const [clientName, setClientName] = useState('');
  const [description, setDescription] = useState('');
  const [expectedDeadline, setExpectedDeadline] = useState('');
  const [budgetRange, setBudgetRange] = useState('');
  const [preferredTech, setPreferredTech] = useState('');
  const [complexity, setComplexity] = useState<'Low' | 'Medium' | 'High' | 'Enterprise'>('Medium');
  const [originalRequest, setOriginalRequest] = useState('');
  const [error, setError] = useState('');

  if (!open) return null;

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (name.trim().length < 2) {
      setError('Enter a project name (at least 2 characters).');
      return;
    }
    if (originalRequest.trim().length < 12) {
      setError('Paste the client project request (at least 12 characters).');
      return;
    }
    onCreate({
      name: name.trim(),
      category: category.trim() || 'General',
      clientName: clientName.trim(),
      description: description.trim(),
      expectedDeadline: expectedDeadline.trim(),
      budgetRange: budgetRange.trim(),
      preferredTech: preferredTech.trim(),
      complexity,
      originalRequest: originalRequest.trim(),
    });
    setName('');
    setClientName('');
    setDescription('');
    setExpectedDeadline('');
    setBudgetRange('');
    setPreferredTech('');
    setOriginalRequest('');
    setError('');
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="create-project-title"
    >
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-2xl bg-[#0E131F] border border-[#1F293D] rounded-lg p-6 my-8"
      >
        <div className="flex items-center justify-between border-b border-[#1F293D] pb-4">
          <div>
            <h2 id="create-project-title" className="text-lg font-semibold text-slate-100">
              Create New Project
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Optional metadata fields can be skipped and clarified later.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-slate-200 p-1 rounded"
            aria-label="Close modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-slate-300 mb-1.5">
              Project Name *
            </label>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Clinic Booking Portal"
              className="w-full px-3 py-2 text-sm bg-[#07090F] border border-[#1F293D] rounded-md text-slate-100 placeholder:text-slate-500 focus:border-[#22D3EE]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">Category</label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-[#07090F] border border-[#1F293D] rounded-md text-slate-100 focus:border-[#22D3EE]"
            >
              <option>Web Application</option>
              <option>E-Commerce</option>
              <option>Healthcare</option>
              <option>EdTech</option>
              <option>SaaS Platform</option>
              <option>Internal Tool</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">Complexity</label>
            <select
              value={complexity}
              onChange={(e) => setComplexity(e.target.value as NewProjectDraft['complexity'])}
              className="w-full px-3 py-2 text-sm bg-[#07090F] border border-[#1F293D] rounded-md text-slate-100 focus:border-[#22D3EE]"
            >
              <option value="Low">Low</option>
              <option value="Medium">Medium</option>
              <option value="High">High</option>
              <option value="Enterprise">Enterprise</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">Client Name (optional)</label>
            <input
              value={clientName}
              onChange={(e) => setClientName(e.target.value)}
              placeholder="Client or identifier"
              className="w-full px-3 py-2 text-sm bg-[#07090F] border border-[#1F293D] rounded-md text-slate-100 placeholder:text-slate-500"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">Expected Deadline (optional)</label>
            <input
              value={expectedDeadline}
              onChange={(e) => setExpectedDeadline(e.target.value)}
              placeholder="e.g. June 15 or TBC"
              className="w-full px-3 py-2 text-sm bg-[#07090F] border border-[#1F293D] rounded-md text-slate-100 placeholder:text-slate-500"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">Budget Range (optional)</label>
            <input
              value={budgetRange}
              onChange={(e) => setBudgetRange(e.target.value)}
              placeholder="e.g. ₹75,000 – ₹1,00,000"
              className="w-full px-3 py-2 text-sm bg-[#07090F] border border-[#1F293D] rounded-md text-slate-100 placeholder:text-slate-500"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">Preferred Stack (optional)</label>
            <input
              value={preferredTech}
              onChange={(e) => setPreferredTech(e.target.value)}
              placeholder="e.g. React, PostgreSQL"
              className="w-full px-3 py-2 text-sm bg-[#07090F] border border-[#1F293D] rounded-md text-slate-100 placeholder:text-slate-500"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-slate-300 mb-1.5">Short Description (optional)</label>
            <input
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="One-sentence summary of the project"
              className="w-full px-3 py-2 text-sm bg-[#07090F] border border-[#1F293D] rounded-md text-slate-100 placeholder:text-slate-500"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-slate-300 mb-1.5">
              Original Client Request (preserved verbatim) *
            </label>
            <textarea
              value={originalRequest}
              onChange={(e) => setOriginalRequest(e.target.value)}
              rows={5}
              placeholder="Paste the client's email, chat message, or brief here..."
              className="w-full px-3 py-2.5 text-sm bg-[#07090F] border border-[#1F293D] rounded-md text-slate-100 placeholder:text-slate-500 focus:border-[#22D3EE]"
            />
          </div>
        </div>

        {error && (
          <p className="mt-3 text-xs text-red-400" role="alert">
            {error}
          </p>
        )}

        <div className="mt-6 flex items-center justify-end gap-3 border-t border-[#1F293D] pt-4">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-medium text-slate-300 border border-[#1F293D] rounded-md hover:bg-[#141B2B] whitespace-nowrap"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="px-4 py-2 text-xs font-medium bg-[#22D3EE] text-[#07090F] rounded-md hover:bg-cyan-300 transition-colors whitespace-nowrap"
          >
            Create Project
          </button>
        </div>
      </form>
    </div>
  );
}
