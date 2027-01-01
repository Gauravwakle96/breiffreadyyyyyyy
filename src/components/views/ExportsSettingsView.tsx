import React, { useEffect, useState } from 'react';
import {
  Activity,
  Download,
  FileJson,
  FileSpreadsheet,
  FileText,
  Printer,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Trash2,
  Upload,
} from 'lucide-react';
import type { AiUsageSnapshot, Project } from '../../types/buildsignal';
import {
  calculateProofChainCoverage,
  calculateReadiness,
  computeReleaseReadiness,
} from '../../engine/deterministic';
import {
  buildBlueprintMarkdown,
  buildProjectJson,
  buildRequirementsCsv,
  triggerFileDownload,
} from '../../engine/exports';
import {
  apiExportWorkbook,
  apiFetchAiUsage,
  apiImportWorkbook,
  apiUpdateAiConfig,
  type ExcelImportedUpdate,
  type ServerHealth,
} from '../../services/api';
import type { AppSettings } from '../../services/storage';
import { ConfirmDialog } from '../shared/UiPrimitives';

export function ExportsView({
  project,
  onImportExcelUpdates,
  onNotify,
}: {
  project: Project;
  onImportExcelUpdates?: (updates: ExcelImportedUpdate[]) => void;
  onNotify: (text: string, tone?: 'info' | 'success' | 'error') => void;
}) {
  const [busyExcel, setBusyExcel] = useState<'export' | 'import' | null>(null);
  const excelRef = React.useRef<HTMLInputElement | null>(null);
  const readiness = calculateReadiness(project);
  const proofCoverage = calculateProofChainCoverage(project);
  const releaseReport = computeReleaseReadiness(project);
  const safeSlug = project.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40) || 'project';

  async function handleDownloadExcel() {
    setBusyExcel('export');
    try {
      const blob = await apiExportWorkbook(project);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${safeSlug}-signoff.xlsx`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      onNotify('Exported 5-sheet protected Excel workbook (.xlsx).', 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Excel export failed.', 'error');
    } finally {
      setBusyExcel(null);
    }
  }

  async function handleImportExcel(file: File | null) {
    if (!file) return;
    setBusyExcel('import');
    try {
      const res = await apiImportWorkbook(file, project);
      if (res.updates.length > 0 && onImportExcelUpdates) {
        onImportExcelUpdates(res.updates);
      } else {
        onNotify(res.warnings[0] || 'No changed client decisions found in workbook.', 'info');
      }
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Excel import rejected.', 'error');
    } finally {
      setBusyExcel(null);
      if (excelRef.current) excelRef.current.value = '';
    }
  }

  return (
    <div className="space-y-6 view-enter">
      <div className="no-print">
        <p className="text-xs font-semibold uppercase tracking-wide text-[#0F0E0D]">Export &amp; Hand-Off</p>
        <h1 className="text-2xl sm:text-3xl font-bold text-[#0F0E0D] mt-1">Exports &amp; Release Proof</h1>
        <p className="text-sm text-[#4F4B45] mt-1">
          Generate live downloads directly from your project’s verified requirements, criteria, ProofChain status, and versions.
        </p>
      </div>

      {/* Export Action Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 no-print">
        <button
          type="button"
          disabled={busyExcel !== null}
          onClick={handleDownloadExcel}
          className="card-lift bg-[#FFFFFF] border border-[#0F0E0D]/30 rounded-2xl p-5 text-left"
        >
          <FileSpreadsheet className="w-5 h-5 text-[#166534]" />
          <p className="mt-3 text-sm font-bold text-[#0F0E0D]">5-Sheet Excel (.xlsx)</p>
          <p className="mt-1 text-xs text-[#4F4B45]">
            Protected sign-off workbook with unlocked yellow Client Decision &amp; Reply columns.
          </p>
          <span className="mt-4 inline-flex items-center gap-1 text-xs font-bold text-[#166534]">
            <Download className="w-3.5 h-3.5" />
            {busyExcel === 'export' ? 'Building...' : 'Download .xlsx'}
          </span>
        </button>
        <button
          type="button"
          onClick={() => {
            triggerFileDownload(buildRequirementsCsv(project), `${safeSlug}-requirements.csv`, 'text/csv;charset=utf-8');
            onNotify('Exported CSV with spreadsheet formula-injection protection.', 'success');
          }}
          className="card-lift bg-[#FFFFFF] border border-[#E6E2DA] rounded-2xl p-5 text-left"
        >
          <FileSpreadsheet className="w-5 h-5 text-[#0F0E0D]" />
          <p className="mt-3 text-sm font-bold text-[#0F0E0D]">CSV Spreadsheet</p>
          <p className="mt-1 text-xs text-[#4F4B45]">Requirements table with quotes, status &amp; verification offsets.</p>
          <span className="mt-4 inline-flex items-center gap-1 text-xs font-bold text-[#0F0E0D]">
            <Download className="w-3.5 h-3.5" /> Download CSV
          </span>
        </button>

        <button
          type="button"
          onClick={() => {
            triggerFileDownload(buildBlueprintMarkdown(project), `${safeSlug}-blueprint.md`, 'text/markdown;charset=utf-8');
            onNotify('Exported Markdown project specification.', 'success');
          }}
          className="card-lift bg-[#FFFFFF] border border-[#E6E2DA] rounded-2xl p-5 text-left"
        >
          <FileText className="w-5 h-5 text-[#CA8A04]" />
          <p className="mt-3 text-sm font-bold text-[#0F0E0D]">Markdown Spec</p>
          <p className="mt-1 text-xs text-[#4F4B45]">Portable brief, criteria, risks, ProofChain &amp; blueprint.</p>
          <span className="mt-4 inline-flex items-center gap-1 text-xs font-bold text-[#9A3F0B]">
            <Download className="w-3.5 h-3.5" /> Download .md
          </span>
        </button>

        <button
          type="button"
          onClick={() => {
            triggerFileDownload(buildProjectJson(project), `${safeSlug}-buildsignal.json`, 'application/json;charset=utf-8');
            onNotify('Exported complete JSON project archive.', 'success');
          }}
          className="card-lift bg-[#FFFFFF] border border-[#E6E2DA] rounded-2xl p-5 text-left"
        >
          <FileJson className="w-5 h-5 text-[#0F0E0D]" />
          <p className="mt-3 text-sm font-bold text-[#0F0E0D]">JSON Archive</p>
          <p className="mt-1 text-xs text-[#4F4B45]">Full lossless snapshot including versions &amp; uploaded doc metadata.</p>
          <span className="mt-4 inline-flex items-center gap-1 text-xs font-bold text-[#0F0E0D]">
            <Download className="w-3.5 h-3.5" /> Download .json
          </span>
        </button>

        <button
          type="button"
          onClick={() => window.print()}
          className="card-lift bg-[#FDF2E4]/85 border border-[#F0CAA1] rounded-2xl p-5 text-left"
        >
          <Printer className="w-5 h-5 text-[#9A3F0B]" />
          <p className="mt-3 text-sm font-bold text-[#0F0E0D]">Printable PDF</p>
          <p className="mt-1 text-xs text-[#4F4B45]">Opens clean print layout formatted for A4 Save-as-PDF.</p>
          <span className="mt-4 inline-flex items-center gap-1 text-xs font-bold text-[#9A3F0B]">
            <Printer className="w-3.5 h-3.5" /> Print / Save PDF
          </span>
        </button>
      </div>

      {/* Validated Excel Round-Trip Import Banner */}
      {onImportExcelUpdates && (
        <div className="no-print rounded-2xl border border-[#E6E2DA] bg-[#FFFFFF] p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs text-[#4F4B45] max-w-2xl">
            <p className="font-bold text-[#0F0E0D]">Round-Trip Client Excel Reply Import (.xlsx)</p>
            <p className="mt-0.5">
              Upload a returned workbook to update Client Approvals, record new review comments, and snapshot a new baseline version. Note: Excel sheet protection prevents accidental edits — it is not encryption.
            </p>
          </div>
          <div className="shrink-0">
            <input
              ref={excelRef}
              type="file"
              accept=".xlsx"
              className="hidden"
              onChange={(e) => handleImportExcel(e.target.files?.[0] || null)}
            />
            <button
              type="button"
              disabled={busyExcel !== null}
              onClick={() => excelRef.current?.click()}
              className="btn-spring inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold bg-[#0F0E0D] text-white rounded-xl hover:bg-[#232220] disabled:opacity-50"
            >
              <Upload className="w-3.5 h-3.5" />
              {busyExcel === 'import' ? 'Validating .xlsx...' : 'Import Client .xlsx Replies'}
            </button>
          </div>
        </div>
      )}

      {/* Live Print Preview Report */}
      <section className="bg-[#FFFFFF] border border-[#E6E2DA] rounded-2xl p-6 space-y-6 print-surface">
        <div className="border-b border-[#E6E2DA] pb-4 flex flex-col sm:flex-row sm:items-end justify-between gap-2">
          <div>
            <p className="font-mono text-xs font-bold text-[#0F0E0D]">BuildSignal Specification &amp; Proof Report</p>
            <h2 className="text-xl font-bold text-[#0F0E0D] mt-1">{project.name}</h2>
            <p className="text-xs text-[#767169] mt-0.5">
              Client: {project.clientName} · {project.domainIntel?.domain || project.category} · Version v{project.currentVersion}
            </p>
          </div>
          <div className="text-left sm:text-right font-mono text-xs tabular-nums">
            <p className="font-bold text-[#0F0E0D]">Readiness {readiness.overallScore}/100</p>
            <p className="text-[#4F4B45]">{releaseReport.label} · {releaseReport.score}/100</p>
          </div>
        </div>

        <div>
          <h3 className="text-xs font-bold text-[#0F0E0D] uppercase tracking-wide mb-2">
            Requirements Summary ({project.requirements.length})
          </h3>
          <div className="space-y-1.5 text-xs">
            {project.requirements.map((r) => (
              <div key={r.id} className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-1 border-b border-[#E6E2DA]/80 pb-1.5">
                <span className="text-[#0F0E0D]">
                  <span className="font-mono text-[#767169] mr-2">{r.id}</span>
                  {r.title}
                </span>
                <span className="font-mono text-[11px] text-[#4F4B45] whitespace-nowrap">
                  {r.status} · {r.verificationState}
                </span>
              </div>
            ))}
          </div>
        </div>

        <div>
          <h3 className="text-xs font-bold text-[#0F0E0D] uppercase tracking-wide mb-2">
            Release Proof Report ({releaseReport.label} · {releaseReport.score}/100)
          </h3>
          <div className="grid grid-cols-2 sm:grid-cols-6 gap-3 text-xs bg-[#F7F6F3] border border-[#E6E2DA] rounded-xl p-4">
            <MetricBox label="Active Reqs" value={proofCoverage.totalRequirements} />
            <MetricBox label="With Criteria" value={proofCoverage.withCriteria} />
            <MetricBox label="With Tasks" value={proofCoverage.withTasks} />
            <MetricBox label="Fully Verified" value={proofCoverage.fullyVerified} accent="text-[#0F0E0D]" />
            <MetricBox label="Failed Tests" value={releaseReport.failedTestsCount} accent="text-[#B91C1C]" />
            <MetricBox label="Outdated" value={releaseReport.outdatedItemsCount} accent="text-[#9A3F0B]" />
          </div>
        </div>

        <div>
          <h3 className="text-xs font-bold text-[#0F0E0D] uppercase tracking-wide mb-2">
            Acceptance Criteria ({project.acceptanceCriteria.length})
          </h3>
          <div className="space-y-1.5 text-xs">
            {project.acceptanceCriteria.map((c) => (
              <div key={c.id} className="border-b border-[#E6E2DA]/80 pb-1.5">
                <span className="font-mono text-[#767169] mr-2">{c.id} → {c.requirementId}</span>
                <span className="text-[#0F0E0D]">{c.then}</span>
                <span className="text-[#767169] ml-2">[{c.testability.status} · {c.executionStatus}]</span>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}

function MetricBox({ label, value, accent = 'text-[#0F0E0D]' }: { label: string; value: number; accent?: string }) {
  return (
    <div>
      <p className="text-[#767169] text-[11px]">{label}</p>
      <p className={`font-mono text-base font-bold tabular-nums mt-0.5 ${accent}`}>{value}</p>
    </div>
  );
}

export function SettingsView({
  settings,
  health,
  isSignedIn,
  onUpdateSettings,
  onResetDemos,
  onClearData,
  onNotify,
}: {
  settings: AppSettings;
  health: ServerHealth;
  isSignedIn: boolean;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onResetDemos: () => void;
  onClearData: () => void;
  onNotify: (text: string, tone?: 'info' | 'success' | 'error') => void;
}) {
  const [confirmReset, setConfirmReset] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const [usage, setUsage] = useState<AiUsageSnapshot | null>(null);
  const [capDraft, setCapDraft] = useState(120);
  const [loadingUsage, setLoadingUsage] = useState(false);

  const loadUsage = async () => {
    setLoadingUsage(true);
    try {
      const snap = await apiFetchAiUsage();
      setUsage(snap);
      setCapDraft(snap.usageLimitPerHour);
    } catch {
      // Offline / unreachable
    } finally {
      setLoadingUsage(false);
    }
  };

  useEffect(() => {
    loadUsage();
  }, [isSignedIn]);

  const handleUpdateModel = async (activeModel: 'gemini-helium' | 'gemini-3.5-flash-lite') => {
    try {
      const next = await apiUpdateAiConfig({ activeModel });
      setUsage(next);
      onNotify(`Switched your active Gemini model to ${activeModel}.`, 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Sign in to change your server AI config.', 'error');
    }
  };

  const handleSaveCap = async () => {
    try {
      const next = await apiUpdateAiConfig({ usageLimitPerHour: Math.max(10, Math.min(500, capDraft)) });
      setUsage(next);
      onNotify(`Updated your hourly AI cap to ${next.usageLimitPerHour} req/hr.`, 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Sign in to change your server AI config.', 'error');
    }
  };

  return (
    <div className="space-y-6 view-enter max-w-4xl">
      <div>
        <p className="text-xs font-semibold uppercase tracking-wide text-[#0F0E0D]">Operations &amp; Governance</p>
        <h1 className="text-2xl sm:text-3xl font-bold text-[#0F0E0D] mt-1">Settings &amp; Gemini Usage</h1>
        <p className="text-sm text-[#4F4B45] mt-1">
          Inspect live server AI usage, switch allowed models, manage privacy consent, and control demo vs customer data.
        </p>
      </div>

      {/* Live Gemini Status & Usage Management (NO API key inputs!) */}
      <section className="bg-[#FFFFFF] border border-[#E6E2DA] rounded-2xl p-6 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Activity className="w-4 h-4 text-[#0F0E0D]" />
            <h2 className="text-sm font-bold text-[#0F0E0D]">Server-Side Gemini Status &amp; Usage</h2>
          </div>
          <button
            type="button"
            onClick={loadUsage}
            className="btn-spring inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold bg-[#F7F6F3] border border-[#E6E2DA] text-[#4F4B45] rounded-lg hover:bg-[#F2F0EB]"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loadingUsage ? 'animate-spin' : ''}`} /> Refresh
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
          <div className="bg-[#F2F0EB] border border-[#D4CEC4] rounded-xl p-3">
            <p className="text-[#4F4B45]">Server Proxy</p>
            <p className="font-bold text-[#0F0E0D] mt-0.5">{health.ok ? 'Online' : 'Offline'}</p>
          </div>
          <div className="bg-[#F2F0EB] border border-[#D4CEC4] rounded-xl p-3">
            <p className="text-[#4F4B45]">API Key</p>
            <p className="font-bold text-[#0F0E0D] mt-0.5">{health.geminiConfigured ? 'Configured (Server)' : 'Not Configured'}</p>
          </div>
          <div className="bg-[#F7F6F3] border border-[#E6E2DA] rounded-xl p-3">
            <p className="text-[#767169]">Requests (1h / Total)</p>
            <p className="font-mono font-bold text-[#0F0E0D] mt-0.5 tabular-nums">
              {usage ? `${usage.requestsLastHour} / ${usage.totalRequests}` : '—'}
            </p>
          </div>
          <div className="bg-[#FDF2E4]/80 border border-[#F0CAA1] rounded-xl p-3">
            <p className="text-[#9A3F0B]">Est. Tokens (Live)</p>
            <p className="font-mono font-bold text-[#9A3F0B] mt-0.5 tabular-nums">
              {usage ? usage.estimatedTotalTokens.toLocaleString() : '—'}
            </p>
          </div>
        </div>

        {/* Model Selector & Hourly Cap (Protected by auth!) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-[#E6E2DA]">
          <div>
            <label className="block text-xs font-semibold text-[#0F0E0D] mb-1.5">Active Gemini Model</label>
            <div className="flex gap-2">
              {(['gemini-3.5-flash-lite', 'gemini-helium'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  disabled={!isSignedIn}
                  onClick={() => handleUpdateModel(m)}
                  className={`btn-spring flex-1 px-3 py-2 text-xs font-mono font-semibold rounded-xl border disabled:opacity-55 ${
                    (usage?.activeModel || health.model) === m
                      ? 'bg-[#0F0E0D] text-white border-[#0F0E0D]'
                      : 'bg-[#F7F6F3] text-[#0F0E0D] border-[#E6E2DA] hover:bg-[#F2F0EB]'
                  }`}
                >
                  {m === 'gemini-3.5-flash-lite' ? 'flash-lite (Fast)' : 'helium (Deep)'}
                </button>
              ))}
            </div>
            {!isSignedIn && (
              <p className="text-[11px] text-[#767169] mt-1">Sign in via Account to change server model settings.</p>
            )}
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#0F0E0D] mb-1.5">Hourly Request Cap (10–500)</label>
            <div className="flex gap-2">
              <input
                type="number"
                min={10}
                max={500}
                value={capDraft}
                disabled={!isSignedIn}
                onChange={(e) => setCapDraft(Number(e.target.value))}
                className="flex-1 px-3 py-2 text-xs font-mono bg-[#F7F6F3] border border-[#E6E2DA] rounded-xl text-[#0F0E0D] disabled:opacity-60"
              />
              <button
                type="button"
                disabled={!isSignedIn}
                onClick={handleSaveCap}
                className="btn-spring px-4 py-2 text-xs font-bold bg-[#FDF2E4] border border-[#F0CAA1] text-[#9A3F0B] rounded-xl hover:bg-[#FEF08A] disabled:opacity-50"
              >
                Save
              </button>
            </div>
          </div>
        </div>

        {usage && usage.recentErrors.length > 0 && (
          <div className="pt-3 border-t border-[#E6E2DA] space-y-1.5">
            <p className="text-xs font-bold text-[#0F0E0D]">Recent Safe AI Error Log (secrets redacted)</p>
            <div className="space-y-1 max-h-36 overflow-y-auto">
              {usage.recentErrors.map((err, i) => (
                <div key={i} className="text-[11px] font-mono bg-[#FEF2F2] border border-[#FECACA] text-[#991B1B] rounded-lg px-2.5 py-1.5">
                  [{err.code}] {err.endpoint}: {err.message}
                </div>
              ))}
            </div>
          </div>
        )}

        <p className="text-xs text-[#767169]">
          API calls execute strictly on the server with <span className="font-mono">store: false</span> and Zod validation. Keys are never shown or requested in the UI.
        </p>
      </section>

      {/* Privacy & Mode Controls */}
      <section className="bg-[#FFFFFF] border border-[#E6E2DA] rounded-2xl p-6 space-y-4">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-[#0F0E0D]" />
          <h2 className="text-sm font-bold text-[#0F0E0D]">Privacy &amp; Execution Preferences</h2>
        </div>
        <label className="flex items-start justify-between gap-4 cursor-pointer">
          <div>
            <p className="text-xs font-semibold text-[#0F0E0D]">Consent to Send Project Context to Server Gemini API</p>
            <p className="text-xs text-[#767169] mt-0.5">
              When turned off, BuildSignal blocks external AI calls and runs deterministic local rules only.
            </p>
          </div>
          <input
            type="checkbox"
            checked={settings.aiConsentGranted}
            onChange={(e) => onUpdateSettings({ aiConsentGranted: e.target.checked })}
            className="mt-1 h-4 w-4 accent-[#0F0E0D]"
          />
        </label>
        <label className="flex items-start justify-between gap-4 cursor-pointer pt-3 border-t border-[#E6E2DA]">
          <div>
            <p className="text-xs font-semibold text-[#0F0E0D]">Prefer Offline Deterministic Demo Mode</p>
            <p className="text-xs text-[#767169] mt-0.5">
              Great for offline demos or comparing deterministic rules side-by-side with live Gemini.
            </p>
          </div>
          <input
            type="checkbox"
            checked={settings.preferDemoMode}
            onChange={(e) => onUpdateSettings({ preferDemoMode: e.target.checked })}
            className="mt-1 h-4 w-4 accent-[#0F0E0D]"
          />
        </label>
      </section>

      {/* Data Management */}
      <section className="bg-[#FFFFFF] border border-[#E6E2DA] rounded-2xl p-6 space-y-4">
        <h2 className="text-sm font-bold text-[#0F0E0D]">Demo vs. Local Persistence Management</h2>
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => setConfirmReset(true)}
            className="btn-spring inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-[#0F0E0D] bg-[#F2F0EB] border border-[#D4CEC4] rounded-xl hover:bg-[#E8E4DC]"
          >
            <RotateCcw className="w-3.5 h-3.5 text-[#0F0E0D]" />
            Reset to 4 Demo Projects
          </button>
          <button
            type="button"
            onClick={() => setConfirmClear(true)}
            className="btn-spring inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-[#B91C1C] bg-[#FEF2F2] border border-[#FECACA] rounded-xl hover:bg-[#FEE2E2]"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Clear All Browser Data
          </button>
        </div>
      </section>

      {/* Honesty Notes */}
      <section className="bg-[#F7F6F3] border border-[#E6E2DA] rounded-2xl p-5 space-y-1.5 text-xs text-[#4F4B45] leading-relaxed">
        <h2 className="text-sm font-bold text-[#0F0E0D]">Architecture &amp; Honesty Disclosure</h2>
        <p>• Guest Demo Mode persists locally in your browser. Signed-in accounts persist exclusively on the server in an ACID SQLite WAL database (`.buildsignal-data/buildsignal.db`) with async `scrypt` password hashing, hashed `HttpOnly` cookies, and owner-scoped queries (never written into shared browser `localStorage`).</p>
        <p>• `PATCH /api/ai/config` scopes model and quota preferences per authenticated user; public client review links use server-issued expiring tokens that can be rotated anytime by the owner.</p>
        <p>• Uploaded PDF and DOCX files undergo magic-byte verification, archive size checks, and worker-thread timeout sandboxing.</p>
      </section>

      <ConfirmDialog
        open={confirmReset}
        title="Reset Demo Projects"
        message="Restore the curated judge demo projects (Neighborhood Delivery, ChaiConnect, Transit ProofChain, E-Commerce, Medical, Education) and reset demo modifications?"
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
