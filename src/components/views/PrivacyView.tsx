import React, { useMemo, useState } from 'react';
import {
  Database,
  Eye,
  FileSpreadsheet,
  KeyRound,
  Lock,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { scrubPiiForAi } from '../../engine/piiShield';
import type { AppView } from '../../types/buildsignal';

export function PrivacyView({
  geminiConfigured,
  isSignedIn,
  onNavigate,
}: {
  geminiConfigured: boolean;
  isSignedIn: boolean;
  onNavigate: (view: AppView) => void;
}) {
  const [sampleText, setSampleText] = useState(
    'Client Name: Priya Sharma. Call +91 9876543210 or email priya@greenharvest.in, UPI priya@okaxis, GSTIN 27ABCDE1234F1Z5, Address: 42 MG Road, Pune PIN: 411001. Budget ₹50,000 for 50,000 users in 2000 ms.'
  );

  const scrubResult = useMemo(() => scrubPiiForAi(sampleText), [sampleText]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="rounded-2xl border border-[#E6E2DA] bg-[#FFFFFF] p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-2xl">
            <p className="font-mono text-[11px] font-bold uppercase tracking-widest text-[#767169]">
              Data Architecture & Safeguards
            </p>
            <h1 className="mt-1 font-display text-2xl font-bold text-[#0F0E0D]">
              Privacy, PII Shield & Data Handling
            </h1>
            <p className="mt-2 text-sm text-[#4F4B45] leading-relaxed">
              Every safeguard documented here matches BuildSignal’s actual runtime implementation — deterministic local masking, server-side Gemini proxying with <code className="font-mono text-xs bg-[#F7F6F3] px-1.5 py-0.5 rounded">store: false</code>, owner-isolated SQLite WAL storage, and explicit boundaries.
            </p>
          </div>
          <div className="flex flex-wrap gap-2 text-xs">
            <span className="inline-flex items-center gap-1.5 rounded-lg border border-[#BBF7D0] bg-[#F0FDF4] px-3 py-1.5 font-semibold text-[#166534]">
              <ShieldCheck className="w-4 h-4" />
              Local PII Map Only
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-lg border border-[#E6E2DA] bg-[#F7F6F3] px-3 py-1.5 font-semibold text-[#0F0E0D]">
              <Database className="w-4 h-4" />
              {isSignedIn ? 'SQLite WAL (Signed-In)' : 'Guest localStorage Mode'}
            </span>
          </div>
        </div>
      </div>

      {/* 4 Core Safeguard Cards */}
      <div className="grid gap-4 md:grid-cols-2">
        <div className="rounded-2xl border border-[#E6E2DA] bg-[#FFFFFF] p-5 space-y-2.5">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[#166534]" />
            <h2 className="text-sm font-bold text-[#0F0E0D]">1. Client-Side PII Shield Before Gemini</h2>
          </div>
          <p className="text-xs text-[#4F4B45] leading-relaxed">
            Before any <code className="font-mono">/api/ai/*</code> request leaves the browser, <code className="font-mono">scrubPiiForAi()</code> masks emails, phone numbers, UPI IDs, GSTIN, PAN, Aadhaar, contextual PINs, street addresses, and labeled person names into placeholders like <code className="font-mono">[PHONE_1]</code> and <code className="font-mono">[UPI_1]</code>.
          </p>
          <p className="text-xs text-[#4F4B45] leading-relaxed">
            The original-to-token lookup table lives strictly inside the caller’s local closure memory during that request and is <strong>never transmitted to the server or Gemini</strong>. False-positive guards preserve budgets (<code className="font-mono">₹50,000</code>), user metrics (<code className="font-mono">50,000 users</code>), and latency targets (<code className="font-mono">2000 ms</code>).
          </p>
        </div>

        <div className="rounded-2xl border border-[#E6E2DA] bg-[#FFFFFF] p-5 space-y-2.5">
          <div className="flex items-center gap-2">
            <KeyRound className="w-4 h-4 text-[#0F0E0D]" />
            <h2 className="text-sm font-bold text-[#0F0E0D]">2. Server-Side Gemini Proxy (store: false)</h2>
          </div>
          <p className="text-xs text-[#4F4B45] leading-relaxed">
            <code className="font-mono">GEMINI_API_KEY</code> is read exclusively on the Node/Express backend and is never bundled into frontend code or shown in UI inputs. Every <code className="font-mono">ai.interactions.create()</code> call passes <code className="font-mono">store: false</code>, wraps client text inside <code className="font-mono">&lt;UNTRUSTED_DATA&gt;</code> tags, and validates structured JSON via Zod.
          </p>
          <p className="text-xs text-[#767169]">
            Live Server Status: {geminiConfigured ? 'GEMINI_API_KEY configured (AI + Vision OCR active)' : 'GEMINI_API_KEY not set — Deterministic local engine active'}
          </p>
        </div>

        <div className="rounded-2xl border border-[#E6E2DA] bg-[#FFFFFF] p-5 space-y-2.5">
          <div className="flex items-center gap-2">
            <Lock className="w-4 h-4 text-[#0F0E0D]" />
            <h2 className="text-sm font-bold text-[#0F0E0D]">3. Storage, Accounts & Public Review Isolation</h2>
          </div>
          <p className="text-xs text-[#4F4B45] leading-relaxed">
            Guest mode keeps demo and local projects strictly in your browser’s <code className="font-mono">localStorage</code> (clearable anytime from Settings). Signed-in accounts persist projects in a single-instance <strong>SQLite WAL</strong> database (<code className="font-mono">.buildsignal-data/buildsignal.db</code>) using random salted <code className="font-mono">scrypt</code> passwords and SHA-256 hashed <code className="font-mono">HttpOnly</code> session cookies.
          </p>
          <p className="text-xs text-[#4F4B45] leading-relaxed">
            Public review links (<code className="font-mono">/?review=&lt;token&gt;</code>) expose only sanitized scope, requirements, scenarios, and comments — never <code className="font-mono">ownerId</code>, emails, or account credentials — and support 1-click token rotation or revocation.
          </p>
        </div>

        <div className="rounded-2xl border border-[#E6E2DA] bg-[#FFFFFF] p-5 space-y-2.5">
          <div className="flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-[#9A3F0B]" />
            <h2 className="text-sm font-bold text-[#0F0E0D]">4. Explicit Limits & Honest Disclosures</h2>
          </div>
          <ul className="text-xs text-[#4F4B45] space-y-1.5 list-disc pl-4 leading-relaxed">
            <li>
              <strong>Screenshot OCR pixels:</strong> Text PII Shield masks extracted text, <em>not</em> raw image pixels. Blur sensitive contact details before uploading PNG/JPG/WEBP screenshots.
            </li>
            <li>
              <strong>Excel (.xlsx) sheet protection:</strong> Locks requirement ID columns and provides decision dropdowns for workflow integrity, <em>not</em> cryptographic encryption. Server import rejects &gt;2 MB files, non-PKZIP payloads, formula injections, unknown IDs, and invalid decision enums.
            </li>
            <li>
              <strong>GitHub ProofChain checks:</strong> Only <code className="font-mono">https://github.com/&lt;owner&gt;/&lt;repo&gt;/commit|pull</code> URLs are queried server-side (SSRF allowlist).
            </li>
          </ul>
        </div>
      </div>

      {/* Live Transparent PII Shield Inspector */}
      <div className="rounded-2xl border border-[#E6E2DA] bg-[#FFFFFF] p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-widest text-[#767169]">
              Interactive Local Inspector
            </p>
            <h2 className="text-base font-bold text-[#0F0E0D]">
              Test PII Masking vs. Preserved Engineering Metrics
            </h2>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('settings')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#D4CEC4] bg-[#F7F6F3] px-3 py-1.5 text-xs font-semibold text-[#0F0E0D] hover:bg-[#F2F0EB]"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            Manage Consent & Local Data in Settings
          </button>
        </div>

        <div className="grid gap-4 lg:grid-cols-2">
          <div>
            <label className="block text-xs font-semibold text-[#0F0E0D] mb-1.5">
              Raw Browser Input (stays local)
            </label>
            <textarea
              rows={4}
              value={sampleText}
              onChange={(e) => setSampleText(e.target.value)}
              className="w-full rounded-xl border border-[#DCD6CC] bg-[#F7F6F3] p-3 text-xs text-[#0F0E0D] font-mono leading-relaxed focus:border-[#0F0E0D] focus:outline-none"
            />
          </div>
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#166534]">
                <Eye className="w-3.5 h-3.5" />
                Exact Payload Sent to Gemini ({scrubResult.redactions.length} masked)
              </label>
            </div>
            <pre className="h-[106px] overflow-y-auto rounded-xl border border-[#BBF7D0] bg-[#F0FDF4] p-3 text-xs text-[#0F0E0D] font-mono whitespace-pre-wrap break-words leading-relaxed">
              {scrubResult.maskedText}
            </pre>
          </div>
        </div>

        {scrubResult.redactions.length > 0 && (
          <div className="flex flex-wrap gap-2 pt-1">
            {scrubResult.redactions.map((item) => (
              <span
                key={item.token}
                className="rounded-md border border-[#E6E2DA] bg-[#F7F6F3] px-2.5 py-1 font-mono text-[11px] text-[#0F0E0D]"
              >
                {item.token} ({item.category})
              </span>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
