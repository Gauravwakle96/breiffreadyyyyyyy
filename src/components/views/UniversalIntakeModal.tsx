import React, { useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  FileText,
  Link as LinkIcon,
  Loader2,
  Plus,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type { Project, ProjectDocument } from '../../types/buildsignal';
import { apiUploadDocument } from '../../services/api';
import { isSafeHttpUrl } from '../../engine/deterministic';

export interface UniversalProjectDraft {
  name: string;
  category: string;
  clientName: string;
  description: string;
  problemStatement: string;
  targetCustomers: string;
  expectedOutcomes: string;
  expectedDeadline: string;
  budgetRange: string;
  preferredTech: string;
  complexity: Project['complexity'];
  originalRequest: string;
  referenceLinks: string[];
  documents: ProjectDocument[];
}

export function UniversalIntakeModal({
  open,
  onClose,
  onCreate,
}: {
  open: boolean;
  onClose: () => void;
  onCreate: (draft: UniversalProjectDraft) => void;
}) {
  const [name, setName] = useState('');
  const [clientName, setClientName] = useState('');
  const [category, setCategory] = useState('Auto-detect with AI');
  const [description, setDescription] = useState('');
  const [problemStatement, setProblemStatement] = useState('');
  const [targetCustomers, setTargetCustomers] = useState('');
  const [expectedOutcomes, setExpectedOutcomes] = useState('');
  const [expectedDeadline, setExpectedDeadline] = useState('');
  const [budgetRange, setBudgetRange] = useState('');
  const [preferredTech, setPreferredTech] = useState('');
  const [complexity, setComplexity] = useState<Project['complexity']>('Medium');
  const [originalRequest, setOriginalRequest] = useState('');
  const [linkInput, setLinkInput] = useState('');
  const [referenceLinks, setReferenceLinks] = useState<string[]>([]);
  const [documents, setDocuments] = useState<ProjectDocument[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const [uploadingName, setUploadingName] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [step, setStep] = useState<1 | 2>(1);
  const fileRef = useRef<HTMLInputElement | null>(null);

  if (!open) return null;

  async function processFiles(files: FileList | null) {
    if (!files || files.length === 0) return;
    setUploadError(null);
    for (const file of Array.from(files)) {
      setUploadingName(file.name);
      try {
        const parsed = await apiUploadDocument(file);
        setDocuments((prev) => [...prev, parsed]);
      } catch (err) {
        setUploadError(err instanceof Error ? err.message : `Failed to parse "${file.name}".`);
      } finally {
        setUploadingName(null);
      }
    }
    if (fileRef.current) fileRef.current.value = '';
  }

  function handleAddLink() {
    const trimmed = linkInput.trim();
    if (!trimmed) return;
    if (!isSafeHttpUrl(trimmed)) {
      setFormError('Reference links must start with http:// or https://');
      return;
    }
    setFormError(null);
    if (!referenceLinks.includes(trimmed)) {
      setReferenceLinks((prev) => [...prev, trimmed]);
    }
    setLinkInput('');
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    const trimmedName = name.trim();
    const combinedRequest =
      originalRequest.trim() ||
      [
        description.trim(),
        problemStatement.trim() ? `Problem: ${problemStatement.trim()}` : '',
        targetCustomers.trim() ? `Users: ${targetCustomers.trim()}` : '',
        expectedOutcomes.trim() ? `Outcomes: ${expectedOutcomes.trim()}` : '',
        documents.length > 0 ? documents[0].textContent.slice(0, 3000) : '',
      ]
        .filter(Boolean)
        .join('\n\n');

    if (trimmedName.length < 2) {
      setFormError('Enter a project title (at least 2 characters).');
      setStep(1);
      return;
    }
    if (combinedRequest.length < 15) {
      setFormError('Describe your project idea, paste a client brief, or upload a readable document (15+ characters).');
      setStep(1);
      return;
    }

    onCreate({
      name: trimmedName,
      category: category.trim() || 'Auto-detect',
      clientName: clientName.trim() || 'Customer',
      description: description.trim() || combinedRequest.slice(0, 160),
      problemStatement: problemStatement.trim(),
      targetCustomers: targetCustomers.trim(),
      expectedOutcomes: expectedOutcomes.trim(),
      expectedDeadline: expectedDeadline.trim() || 'To be confirmed',
      budgetRange: budgetRange.trim() || 'To be confirmed',
      preferredTech: preferredTech.trim() || 'Open / Recommended',
      complexity,
      originalRequest: combinedRequest.slice(0, 16000),
      referenceLinks,
      documents,
    });

    // Reset state cleanly for next open
    setName('');
    setClientName('');
    setCategory('Auto-detect with AI');
    setDescription('');
    setProblemStatement('');
    setTargetCustomers('');
    setExpectedOutcomes('');
    setExpectedDeadline('');
    setBudgetRange('');
    setPreferredTech('');
    setComplexity('Medium');
    setOriginalRequest('');
    setReferenceLinks([]);
    setDocuments([]);
    setUploadError(null);
    setFormError(null);
    setStep(1);
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5">
      <div className="fixed inset-0 bg-[#0F0E0D]/45 backdrop-blur-sm" onClick={onClose} />
      <div className="relative w-full max-w-2xl max-h-[90vh] flex flex-col bg-[#FFFFFF] border border-[#E6E2DA] rounded-2xl shadow-2xl overflow-hidden check-pop">
        {/* Header */}
        <div className="px-6 py-4 bg-gradient-to-r from-[#F2F0EB] via-[#F7F6F3] to-[#FDF2E4] border-b border-[#E6E2DA] flex items-center justify-between gap-3 shrink-0">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wide text-[#0F0E0D]">
              Real Customer Project · Any Industry
            </p>
            <h2 className="text-lg font-bold text-[#0F0E0D]">New Universal Project Intake</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="btn-spring p-1.5 rounded-lg text-[#4F4B45] hover:bg-[#FFFFFF] hover:text-[#0F0E0D]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Step Toggle */}
        <div className="px-6 pt-3 pb-2 bg-[#F7F6F3] border-b border-[#E6E2DA] flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setStep(1)}
            className={`btn-spring px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors ${
              step === 1
                ? 'bg-[#0F0E0D] text-white'
                : 'bg-[#FFFFFF] text-[#4F4B45] border border-[#E6E2DA] hover:border-[#0F0E0D]/40'
            }`}
          >
            1. Idea & Upload Docs
          </button>
          <button
            type="button"
            onClick={() => setStep(2)}
            className={`btn-spring px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors ${
              step === 2
                ? 'bg-[#0F0E0D] text-white'
                : 'bg-[#FFFFFF] text-[#4F4B45] border border-[#E6E2DA] hover:border-[#0F0E0D]/40'
            }`}
          >
            2. Context, Goals & Links
          </button>
          {documents.length > 0 && (
            <span className="ml-auto text-[11px] font-mono font-medium text-[#0F0E0D] bg-[#F2F0EB] border border-[#D4CEC4] px-2 py-0.5 rounded-md tabular-nums">
              {documents.length} doc{documents.length === 1 ? '' : 's'} parsed
            </span>
          )}
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto px-6 py-5 space-y-4">
          {step === 1 && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-semibold text-[#0F0E0D] mb-1">
                    Project Title *
                  </label>
                  <input
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g., Cold-Chain Crop Logistics App"
                    className="w-full px-3 py-2 text-sm bg-[#F7F6F3] border border-[#E6E2DA] rounded-lg text-[#0F0E0D] placeholder:text-[#767169]/70 focus:border-[#0F0E0D] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#0F0E0D] mb-1">
                    Client / Organization
                  </label>
                  <input
                    value={clientName}
                    onChange={(e) => setClientName(e.target.value)}
                    placeholder="e.g., GreenHarvest Co-op"
                    className="w-full px-3 py-2 text-sm bg-[#F7F6F3] border border-[#E6E2DA] rounded-lg text-[#0F0E0D] placeholder:text-[#767169]/70 focus:border-[#0F0E0D] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#0F0E0D] mb-1">
                  Client Request / Specification Text *
                </label>
                <textarea
                  rows={5}
                  value={originalRequest}
                  onChange={(e) => setOriginalRequest(e.target.value)}
                  placeholder="Paste any raw email, WhatsApp chat, RFP excerpt, or project idea from ANY industry. BuildSignal keeps the exact wording for quote verification..."
                  className="w-full px-3 py-2.5 text-sm bg-[#F7F6F3] border border-[#E6E2DA] rounded-lg text-[#0F0E0D] placeholder:text-[#767169]/70 focus:border-[#0F0E0D] focus:outline-none leading-relaxed"
                />
              </div>

              {/* Real Multi-File Upload Dropzone */}
              <div>
                <label className="block text-xs font-semibold text-[#0F0E0D] mb-1.5">
                  Upload Existing Documentation (TXT, MD, CSV, PDF, DOCX · max 5 MB each)
                </label>
                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setIsDragging(true);
                  }}
                  onDragLeave={() => setIsDragging(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setIsDragging(false);
                    processFiles(e.dataTransfer.files);
                  }}
                  onClick={() => fileRef.current?.click()}
                  className={`cursor-pointer border-2 border-dashed rounded-xl p-5 text-center transition-all ${
                    isDragging
                      ? 'border-[#0F0E0D] bg-[#F2F0EB] scale-[1.01]'
                      : 'border-[#D4CEC4] bg-[#F7F6F3] hover:border-[#0F0E0D] hover:bg-[#F2F0EB]/60'
                  }`}
                >
                  <input
                    ref={fileRef}
                    type="file"
                    multiple
                    accept=".txt,.md,.csv,.pdf,.docx"
                    className="hidden"
                    onChange={(e) => processFiles(e.target.files)}
                  />
                  {uploadingName ? (
                    <div className="flex flex-col items-center gap-2 text-[#0F0E0D]">
                      <Loader2 className="w-6 h-6 animate-spin" />
                      <p className="text-xs font-semibold">Parsing {uploadingName} on server...</p>
                    </div>
                  ) : (
                    <div className="flex flex-col items-center gap-1.5">
                      <div className="w-10 h-10 rounded-full bg-[#FDF2E4] border border-[#F0CAA1] flex items-center justify-center wiggle-hover">
                        <Upload className="w-5 h-5 text-[#9A3F0B]" />
                      </div>
                      <p className="text-xs font-semibold text-[#0F0E0D]">
                        Drop PDF, DOCX, CSV, MD, or TXT files here — or click to browse
                      </p>
                      <p className="text-[11px] text-[#767169]">
                        Real server-side extraction splits docs into traceable chunks for Gemini context retrieval.
                      </p>
                    </div>
                  )}
                </div>

                {uploadError && (
                  <div className="mt-2 flex items-start gap-2 text-xs text-[#991B1B] bg-[#FEF2F2] border border-[#FECACA] rounded-lg px-3 py-2">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{uploadError}</span>
                  </div>
                )}

                {documents.length > 0 && (
                  <div className="mt-2.5 space-y-2">
                    {documents.map((doc) => (
                      <div
                        key={doc.id}
                        className="flex items-center justify-between gap-3 px-3 py-2 bg-[#F2F0EB] border border-[#D4CEC4] rounded-lg check-pop"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <CheckCircle2 className="w-4 h-4 text-[#0F0E0D] shrink-0" />
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-[#0F0E0D] truncate">{doc.name}</p>
                            <p className="text-[11px] font-mono text-[#4F4B45] tabular-nums">
                              {doc.kind.toUpperCase()} · {doc.charCount.toLocaleString()} chars · {doc.chunks.length} chunk{doc.chunks.length === 1 ? '' : 's'}
                              {doc.pageCount ? ` · ${doc.pageCount} page${doc.pageCount === 1 ? '' : 's'}` : ''}
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => setDocuments((prev) => prev.filter((d) => d.id !== doc.id))}
                          className="p-1 text-[#767169] hover:text-[#B91C1C]"
                          aria-label={`Remove ${doc.name}`}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}

          {step === 2 && (
            <>
              <div>
                <label className="block text-xs font-semibold text-[#0F0E0D] mb-1">
                  Problem You Want to Solve
                </label>
                <textarea
                  rows={2}
                  value={problemStatement}
                  onChange={(e) => setProblemStatement(e.target.value)}
                  placeholder="What real pain or operational bottleneck exists today?"
                  className="w-full px-3 py-2 text-sm bg-[#F7F6F3] border border-[#E6E2DA] rounded-lg text-[#0F0E0D] focus:border-[#0F0E0D] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-semibold text-[#0F0E0D] mb-1">Target Customers / Users</label>
                  <input
                    value={targetCustomers}
                    onChange={(e) => setTargetCustomers(e.target.value)}
                    placeholder="e.g., Farmers, dispatchers, clinic nurses"
                    className="w-full px-3 py-2 text-sm bg-[#F7F6F3] border border-[#E6E2DA] rounded-lg text-[#0F0E0D] focus:border-[#0F0E0D] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#0F0E0D] mb-1">Expected Outcomes</label>
                  <input
                    value={expectedOutcomes}
                    onChange={(e) => setExpectedOutcomes(e.target.value)}
                    placeholder="e.g., Cut scheduling errors by half"
                    className="w-full px-3 py-2 text-sm bg-[#F7F6F3] border border-[#E6E2DA] rounded-lg text-[#0F0E0D] focus:border-[#0F0E0D] focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                <div>
                  <label className="block text-xs font-semibold text-[#0F0E0D] mb-1">Budget Range</label>
                  <input
                    value={budgetRange}
                    onChange={(e) => setBudgetRange(e.target.value)}
                    placeholder="e.g., $15k–$30k or TBD"
                    className="w-full px-3 py-2 text-sm bg-[#F7F6F3] border border-[#E6E2DA] rounded-lg text-[#0F0E0D] focus:border-[#0F0E0D] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#0F0E0D] mb-1">Timeline / Deadline</label>
                  <input
                    value={expectedDeadline}
                    onChange={(e) => setExpectedDeadline(e.target.value)}
                    placeholder="e.g., 10 weeks"
                    className="w-full px-3 py-2 text-sm bg-[#F7F6F3] border border-[#E6E2DA] rounded-lg text-[#0F0E0D] focus:border-[#0F0E0D] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#0F0E0D] mb-1">Complexity</label>
                  <select
                    value={complexity}
                    onChange={(e) => setComplexity(e.target.value as Project['complexity'])}
                    className="w-full px-3 py-2 text-sm bg-[#F7F6F3] border border-[#E6E2DA] rounded-lg text-[#0F0E0D] focus:border-[#0F0E0D] focus:outline-none"
                  >
                    <option value="Low">Low</option>
                    <option value="Medium">Medium</option>
                    <option value="High">High</option>
                    <option value="Enterprise">Enterprise</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-semibold text-[#0F0E0D] mb-1">Preferred Tech Stack</label>
                  <input
                    value={preferredTech}
                    onChange={(e) => setPreferredTech(e.target.value)}
                    placeholder="e.g., React, Node, PostgreSQL, Flutter"
                    className="w-full px-3 py-2 text-sm bg-[#F7F6F3] border border-[#E6E2DA] rounded-lg text-[#0F0E0D] focus:border-[#0F0E0D] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#0F0E0D] mb-1">Industry / Category (optional)</label>
                  <input
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    placeholder="Auto-detect with AI"
                    className="w-full px-3 py-2 text-sm bg-[#F7F6F3] border border-[#E6E2DA] rounded-lg text-[#0F0E0D] focus:border-[#0F0E0D] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#0F0E0D] mb-1">Short Summary</label>
                <input
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="One-line project goal"
                  className="w-full px-3 py-2 text-sm bg-[#F7F6F3] border border-[#E6E2DA] rounded-lg text-[#0F0E0D] focus:border-[#0F0E0D] focus:outline-none"
                />
              </div>

              {/* Optional Reference Links */}
              <div>
                <label className="block text-xs font-semibold text-[#0F0E0D] mb-1">
                  Reference Links (optional, https:// only)
                </label>
                <div className="flex gap-2">
                  <input
                    value={linkInput}
                    onChange={(e) => setLinkInput(e.target.value)}
                    placeholder="https://example.com/spec"
                    className="flex-1 px-3 py-2 text-sm bg-[#F7F6F3] border border-[#E6E2DA] rounded-lg text-[#0F0E0D] focus:border-[#0F0E0D] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={handleAddLink}
                    className="btn-spring inline-flex items-center gap-1 px-3 py-2 text-xs font-semibold bg-[#F2F0EB] border border-[#D4CEC4] text-[#0F0E0D] rounded-lg hover:bg-[#E8E4DC]"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add
                  </button>
                </div>
                {referenceLinks.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {referenceLinks.map((lnk) => (
                      <span
                        key={lnk}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] bg-[#FDF2E4] border border-[#F0CAA1] text-[#9A3F0B] rounded-lg"
                      >
                        <LinkIcon className="w-3 h-3" />
                        <span className="max-w-[200px] truncate">{lnk}</span>
                        <button
                          type="button"
                          onClick={() => setReferenceLinks((prev) => prev.filter((x) => x !== lnk))}
                          aria-label="Remove link"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}

          {formError && (
            <div className="flex items-start gap-2 text-xs text-[#991B1B] bg-[#FEF2F2] border border-[#FECACA] rounded-lg px-3 py-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{formError}</span>
            </div>
          )}

          {/* Footer */}
          <div className="pt-3 border-t border-[#E6E2DA] flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={step === 1 ? onClose : () => setStep(1)}
              className="btn-spring px-4 py-2 text-xs font-semibold text-[#4F4B45] bg-[#F7F6F3] border border-[#E6E2DA] rounded-lg hover:bg-[#F2F0EB]"
            >
              {step === 1 ? 'Cancel' : '← Back'}
            </button>
            <div className="flex items-center gap-2">
              {step === 1 && (
                <button
                  type="button"
                  onClick={() => setStep(2)}
                  className="btn-spring px-4 py-2 text-xs font-semibold text-[#9A3F0B] bg-[#FDF2E4] border border-[#F0CAA1] rounded-lg hover:bg-[#FEF08A]"
                >
                  Add Context →
                </button>
              )}
              <button
                type="submit"
                disabled={Boolean(uploadingName)}
                className="btn-spring inline-flex items-center gap-1.5 px-5 py-2 text-xs font-bold bg-[#0F0E0D] text-white rounded-lg hover:bg-[#232220] disabled:opacity-60"
              >
                <FileText className="w-3.5 h-3.5" />
                Create & Scan Project
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
