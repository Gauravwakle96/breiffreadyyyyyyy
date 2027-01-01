import React, { useState } from 'react';
import { Download, Printer, RotateCcw, Trash2 } from 'lucide-react';
import type { Project } from '../../types/buildsignal';
import type { AppSettings } from '../../services/storage';
import type { ServerHealth } from '../../services/api';
import {
  buildBlueprintMarkdown,
  buildCriteriaCsv,
  buildProjectJson,
  buildRequirementsCsv,
  slugifyFilename,
  triggerFileDownload,
} from '../../engine/exports';
import { calculateProofChainCoverage, calculateReadiness, computeReleaseReadiness } from '../../engine/deterministic';
import { ConfirmDialog } from '../shared/UiPrimitives';

export function ExportsView({
  project,
  onNotify,
}: {
  project: Project;
  onNotify: (text: string, tone?: 'info' | 'success' | 'error') => void;
}) {
  const readiness = calculateReadiness(project);
  const proofCoverage = calculateProofChainCoverage(project);
  const releaseReport = computeReleaseReadiness(project);
  const slug = slugifyFilename(project.name);

  function handlePdfPrint() {
    onNotify('Opening printable PDF specification view.', 'info');
    setTimeout(() => window.print(), 120);
  }

  return (
    <div className="space-y-6 view-enter">
      <div>
        <h1 className="text-2xl font-bold text-slate-100">Export Center</h1>
        <p className="text-sm text-slate-400 mt-1">
          Every export is generated live from <span className="text-slate-200">{project.name}</span> (v{project.currentVersion}). No placeholder downloads.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 no-print">
        <div className="bg-[#0E131F] border border-[#1F293D] rounded-lg p-5 flex flex-col justify-between">
          <div>
            <h2 className="text-sm font-semibold text-slate-100">Printable Specification (PDF)</h2>
            <p className="mt-1.5 text-xs text-slate-400 leading-relaxed">
              Clean A4 print layout containing metadata, original client quote, verified requirements, criteria, and readiness score.
            </p>
          </div>
          <button
            type="button"
            onClick={handlePdfPrint}
            className="mt-5 inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-medium bg-[#22D3EE] text-[#07090F] rounded-md hover:bg-cyan-300"
          >
            <Printer className="w-3.5 h-3.5" />
            Save / Print PDF
          </button>
        </div>

        <div className="bg-[#0E131F] border border-[#1F293D] rounded-lg p-5 flex flex-col justify-between">
          <div>
            <h2 className="text-sm font-semibold text-slate-100">Requirements List (CSV)</h2>
            <p className="mt-1.5 text-xs text-slate-400 leading-relaxed">
              Includes IDs, classification, quote verification status, character offsets, vague terms, and client approval state.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              triggerFileDownload(buildRequirementsCsv(project), `${slug}-requirements.csv`, 'text/csv;charset=utf-8');
              onNotify(`Downloaded ${slug}-requirements.csv`, 'success');
            }}
            className="mt-5 inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-medium text-slate-100 border border-[#1F293D] rounded-md hover:bg-[#141B2B]"
          >
            <Download className="w-3.5 h-3.5" />
            Download CSV
          </button>
        </div>

        <div className="bg-[#0E131F] border border-[#1F293D] rounded-lg p-5 flex flex-col justify-between">
          <div>
            <h2 className="text-sm font-semibold text-slate-100">Acceptance Criteria (CSV)</h2>
            <p className="mt-1.5 text-xs text-slate-400 leading-relaxed">
              Given/When/Then rows paired with deterministic testability scores, missing threshold reasons, and execution status.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              triggerFileDownload(buildCriteriaCsv(project), `${slug}-criteria.csv`, 'text/csv;charset=utf-8');
              onNotify(`Downloaded ${slug}-criteria.csv`, 'success');
            }}
            className="mt-5 inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-medium text-slate-100 border border-[#1F293D] rounded-md hover:bg-[#141B2B]"
          >
            <Download className="w-3.5 h-3.5" />
            Download CSV
          </button>
        </div>

        <div className="bg-[#0E131F] border border-[#1F293D] rounded-lg p-5 flex flex-col justify-between">
          <div>
            <h2 className="text-sm font-semibold text-slate-100">Project Blueprint (Markdown)</h2>
            <p className="mt-1.5 text-xs text-slate-400 leading-relaxed">
              GitHub-ready specification document with verbatim request quote block, scope breakdown, and open questions.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              triggerFileDownload(buildBlueprintMarkdown(project), `${slug}-blueprint.md`, 'text/markdown;charset=utf-8');
              onNotify(`Downloaded ${slug}-blueprint.md`, 'success');
            }}
            className="mt-5 inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-medium text-slate-100 border border-[#1F293D] rounded-md hover:bg-[#141B2B]"
          >
            <Download className="w-3.5 h-3.5" />
            Download Markdown
          </button>
        </div>

        <div className="bg-[#0E131F] border border-[#1F293D] rounded-lg p-5 flex flex-col justify-between">
          <div>
            <h2 className="text-sm font-semibold text-slate-100">Full Project Snapshot (JSON)</h2>
            <p className="mt-1.5 text-xs text-slate-400 leading-relaxed">
              Complete portable export including all requirements, scenarios, criteria, risks, dependencies, and version history.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              triggerFileDownload(buildProjectJson(project), `${slug}-v${project.currentVersion}.json`, 'application/json');
              onNotify(`Downloaded ${slug}-v${project.currentVersion}.json`, 'success');
            }}
            className="mt-5 inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-medium text-slate-100 border border-[#1F293D] rounded-md hover:bg-[#141B2B]"
          >
            <Download className="w-3.5 h-3.5" />
            Download JSON
          </button>
        </div>
      </div>

      {/* Live Printable Report Preview (always prints cleanly on window.print()) */}
      <section className="bg-[#0E131F] border border-[#1F293D] rounded-lg p-6 print-surface space-y-4">
        <div className="border-b border-[#1F293D] pb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-bold text-slate-100">{project.name} — Delivery Specification</h2>
            <p className="text-xs text-slate-400">
              {project.category} · Version v{project.currentVersion} · Source: {project.analysisSource} · Readiness {readiness.overallScore}/100
            </p>
          </div>
          <span className="text-xs font-mono text-slate-400">{project.isDemo ? 'Demo Project' : 'User Project'}</span>
        </div>

        <div>
          <h3 className="text-xs font-semibold text-slate-300 uppercase tracking-wide mb-1">Original Client Request</h3>
          <p className="text-xs text-slate-200 leading-relaxed whitespace-pre-wrap">{project.originalRequest}</p>
        </div>

        <div>
          <h3 className="text-xs font-semibold text-slate-300 uppercase tracking-wide mb-2">
            Requirements ({project.requirements.length})
          </h3>
          <div className="space-y-1.5 text-xs">
            {project.requirements.map((r) => (
              <div key={r.id} className="border-b border-[#1F293D]/60 pb-1.5">
                <span className="font-mono text-slate-400 mr-2">{r.id}</span>
                <strong className="text-slate-100">{r.title}</strong>
                <span className="text-slate-400 ml-2">[{r.status} · {r.verificationState}]</span>
              </div>
            ))}
          </div>
        </div>

        <div>
          <h3 className="text-xs font-semibold text-slate-300 uppercase tracking-wide mb-2">
            Release Proof Report ({releaseReport.label} · {releaseReport.score}/100)
          </h3>
          <div className="grid grid-cols-2 sm:grid-cols-6 gap-3 text-xs border-b border-[#1F293D]/60 pb-3">
            <div>
              <p className="text-slate-400">Active Reqs</p>
              <p className="font-mono font-semibold text-slate-100 tabular-nums">{proofCoverage.totalRequirements}</p>
            </div>
            <div>
              <p className="text-slate-400">With Criteria</p>
              <p className="font-mono font-semibold text-slate-100 tabular-nums">{proofCoverage.withCriteria}</p>
            </div>
            <div>
              <p className="text-slate-400">With Tasks</p>
              <p className="font-mono font-semibold text-slate-100 tabular-nums">{proofCoverage.withTasks}</p>
            </div>
            <div>
              <p className="text-slate-400">Fully Verified</p>
              <p className="font-mono font-semibold text-emerald-300 tabular-nums">{proofCoverage.fullyVerified}</p>
            </div>
            <div>
              <p className="text-slate-400">Failed Tests</p>
              <p className="font-mono font-semibold text-rose-300 tabular-nums">{releaseReport.failedTestsCount}</p>
            </div>
            <div>
              <p className="text-slate-400">Outdated Nodes</p>
              <p className="font-mono font-semibold text-amber-300 tabular-nums">{releaseReport.outdatedItemsCount}</p>
            </div>
          </div>
        </div>

        <div>
          <h3 className="text-xs font-semibold text-slate-300 uppercase tracking-wide mb-2">
            Acceptance Criteria ({project.acceptanceCriteria.length})
          </h3>
          <div className="space-y-1.5 text-xs">
            {project.acceptanceCriteria.map((c) => (
              <div key={c.id} className="border-b border-[#1F293D]/60 pb-1.5">
                <span className="font-mono text-slate-400 mr-2">{c.id} → {c.requirementId}</span>
                <span className="text-slate-200">{c.then}</span>
                <span className="text-slate-400 ml-2">[{c.testability.status} · {c.executionStatus}]</span>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}

export function SettingsView({
  settings,
  health,
  onUpdateSettings,
  onResetDemos,
  onClearData,
}: {
  settings: AppSettings;
  health: ServerHealth;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onResetDemos: () => void;
  onClearData: () => void;
}) {
  const [confirmReset, setConfirmReset] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);

  return (
    <div className="space-y-6 view-enter max-w-4xl">
      <div>
        <h1 className="text-2xl font-bold text-slate-100">Settings & Disclosures</h1>
        <p className="text-sm text-slate-400 mt-1">
          Inspect server AI status, manage privacy consent, and reset local browser persistence.
        </p>
      </div>

      {/* Server AI Status (no API key input UI) */}
      <section className="bg-[#0E131F] border border-[#1F293D] rounded-lg p-5 space-y-3">
        <h2 className="text-sm font-semibold text-slate-100">AI Integration Status</h2>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs pt-2 border-t border-[#1F293D]">
          <div>
            <p className="text-slate-400">Express Proxy Server</p>
            <p className={`mt-1 font-medium ${health.ok ? 'text-emerald-400' : 'text-amber-400'}`}>
              {health.ok ? 'Reachable' : 'Offline / unreachable'}
            </p>
          </div>
          <div>
            <p className="text-slate-400">Server-Side Gemini Key</p>
            <p className={`mt-1 font-medium ${health.geminiConfigured ? 'text-emerald-400' : 'text-amber-400'}`}>
              {health.geminiConfigured ? 'Configured in server environment' : 'Not configured (Demo Mode ready)'}
            </p>
          </div>
          <div>
            <p className="text-slate-400">Active Model</p>
            <p className="mt-1 font-mono text-slate-200">{health.model}</p>
          </div>
        </div>
        <p className="text-xs text-slate-400 pt-2">
          Gemini API calls execute exclusively on the Express backend with <span className="font-mono">store: false</span> and strict Zod schema validation. Credentials are never exposed to browser JavaScript or shared review links.
        </p>
      </section>

      {/* Privacy & Mode Controls */}
      <section className="bg-[#0E131F] border border-[#1F293D] rounded-lg p-5 space-y-4">
        <h2 className="text-sm font-semibold text-slate-100">Privacy & Execution Preferences</h2>
        <label className="flex items-start justify-between gap-4 cursor-pointer">
          <div>
            <p className="text-xs font-medium text-slate-100">Consent to Send Request Text to Server Gemini API</p>
            <p className="text-xs text-slate-400 mt-0.5">
              When disabled, BuildSignal blocks external AI calls and uses deterministic local rules only.
            </p>
          </div>
          <input
            type="checkbox"
            checked={settings.aiConsentGranted}
            onChange={(e) => onUpdateSettings({ aiConsentGranted: e.target.checked })}
            className="mt-1 h-4 w-4 accent-[#22D3EE]"
          />
        </label>
        <label className="flex items-start justify-between gap-4 cursor-pointer pt-3 border-t border-[#1F293D]">
          <div>
            <p className="text-xs font-medium text-slate-100">Prefer Deterministic Demo Mode</p>
            <p className="text-xs text-slate-400 mt-0.5">
              Useful for offline presentations or comparing deterministic rules against live Gemini reasoning.
            </p>
          </div>
          <input
            type="checkbox"
            checked={settings.preferDemoMode}
            onChange={(e) => onUpdateSettings({ preferDemoMode: e.target.checked })}
            className="mt-1 h-4 w-4 accent-[#22D3EE]"
          />
        </label>
      </section>

      {/* Data Management */}
      <section className="bg-[#0E131F] border border-[#1F293D] rounded-lg p-5 space-y-4">
        <h2 className="text-sm font-semibold text-slate-100">Local Persistence Management</h2>
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => setConfirmReset(true)}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-slate-200 border border-[#1F293D] rounded-md hover:bg-[#141B2B]"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset to 4 Judge Demo Projects
          </button>
          <button
            type="button"
            onClick={() => setConfirmClear(true)}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-red-300 border border-red-500/40 rounded-md hover:bg-red-500/10"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Clear All Browser Data
          </button>
        </div>
      </section>

      {/* Known Limitations & Honesty Note */}
      <section className="bg-[#0E131F] border border-[#1F293D] rounded-lg p-5 space-y-2 text-xs text-slate-400 leading-relaxed">
        <h2 className="text-sm font-semibold text-slate-100">Known Limitations & Architecture Notes</h2>
        <p>• Guest Demo Mode persists in browser localStorage. Signed-in accounts persist to a local server-side JSON store (.buildsignal-data/store.json) with scrypt password hashing, per-user salt, in-memory Bearer sessions, and owner-scoped access checks (no hosted cloud SQL or email password reset configured).</p>
        <p>• Public client review links strip owner metadata and email addresses, exposing only the token-scoped review payload.</p>
        <p>• Scenario infrastructure estimates and risk scores are qualitative planning aids — no live load testing, security penetration testing, or regulatory certification is performed.</p>
      </section>

      <ConfirmDialog
        open={confirmReset}
        title="Reset Demo Projects"
        message="Restore the four curated sample projects (Transit ProofChain, E-Commerce, Medical, Education) and reset demo modifications?"
        confirmLabel="Reset Demos"
        onCancel={() => setConfirmReset(false)}
        onConfirm={() => {
          onResetDemos();
          setConfirmReset(false);
        }}
      />
      <ConfirmDialog
        open={confirmClear}
        title="Clear All Local Data"
        message="Delete all stored projects and settings from this browser and re-seed fresh demo defaults?"
        confirmLabel="Clear Everything"
        destructive
        onCancel={() => setConfirmClear(false)}
        onConfirm={() => {
          onClearData();
          setConfirmClear(false);
        }}
      />
    </div>
  );
}
