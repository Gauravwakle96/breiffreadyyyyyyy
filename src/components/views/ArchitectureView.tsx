import React, { useState } from 'react';
import {
  Check,
  Compass,
  Cpu,
  Database,
  Edit3,
  Layers,
  Loader2,
  RefreshCw,
  Shield,
  Users,
  Zap,
} from 'lucide-react';
import type { Project } from '../../types/buildsignal';

export function ArchitectureView({
  project,
  isBusyDomain,
  isBusyArch,
  geminiConfigured,
  onInferDomain,
  onGenerateArchitecture,
}: {
  project: Project;
  isBusyDomain: boolean;
  isBusyArch: boolean;
  geminiConfigured: boolean;
  onInferDomain: (userCorrectedDomain?: string) => void;
  onGenerateArchitecture: () => void;
}) {
  const [editingDomain, setEditingDomain] = useState(false);
  const [domainDraft, setDomainDraft] = useState(project.domainIntel?.domain || project.category || '');

  const intel = project.domainIntel;
  const arch = project.architecture;

  function handleSaveDomain(e: React.FormEvent) {
    e.preventDefault();
    const cleaned = domainDraft.trim();
    if (!cleaned) return;
    setEditingDomain(false);
    onInferDomain(cleaned);
  }

  return (
    <div className="space-y-6 view-enter">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-[#0F0E0D]">
            BuildSignal 2.0 · Dynamic Intelligence
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold text-[#0F0E0D] mt-1">
            Domain &amp; Architecture Intelligence
          </h1>
          <p className="text-sm text-[#4F4B45] mt-1">
            Works for any industry — override the detected domain anytime and subsequent analyses adapt to your correction.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={isBusyDomain || !geminiConfigured}
            onClick={() => onInferDomain()}
            className="btn-spring inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-[#FDF2E4] border border-[#F0CAA1] text-[#9A3F0B] rounded-xl hover:bg-[#FEF08A] disabled:opacity-50"
          >
            {isBusyDomain ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Compass className="w-3.5 h-3.5" />}
            {intel ? 'Re-Infer Domain' : 'Infer Domain with Gemini'}
          </button>
          <button
            type="button"
            disabled={isBusyArch || !geminiConfigured}
            onClick={onGenerateArchitecture}
            className="btn-spring inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[#0F0E0D] text-white rounded-xl hover:bg-[#232220] disabled:opacity-50"
          >
            {isBusyArch ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Cpu className="w-3.5 h-3.5" />}
            {arch ? 'Regenerate Architecture' : 'Generate Architecture'}
          </button>
        </div>
      </div>

      {!geminiConfigured && (
        <div className="bg-[#FDF2E4] border border-[#F0CAA1] text-[#9A3F0B] rounded-xl px-4 py-3 text-xs">
          <strong>Gemini is not configured on the server.</strong> Add <code>GEMINI_API_KEY</code> in Settings &gt; Secrets to run live dynamic domain and architecture reasoning.
        </div>
      )}

      {/* Domain Intelligence Card */}
      <section className="bg-[#FFFFFF] border border-[#E6E2DA] rounded-2xl p-6 space-y-5 card-lift">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#E6E2DA] pb-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#F2F0EB] border border-[#D4CEC4] flex items-center justify-center">
              <Compass className="w-5 h-5 text-[#0F0E0D]" />
            </div>
            <div>
              <h2 className="text-base font-bold text-[#0F0E0D]">Dynamic Industry &amp; Domain Profile</h2>
              <p className="text-xs text-[#767169]">
                {intel
                  ? `${intel.source === 'gemini' ? 'Live Gemini inference' : 'Manual/Local'} · Confidence: ${intel.confidence}${
                      intel.userCorrected ? ' · User Corrected' : ''
                    }`
                  : `Current category: ${project.category} (not yet inferred dynamically)`}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              setDomainDraft(intel?.domain || project.category || '');
              setEditingDomain((v) => !v);
            }}
            className="btn-spring inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold border border-[#D4CEC4] bg-[#F7F6F3] text-[#0F0E0D] rounded-lg hover:bg-[#F2F0EB]"
          >
            <Edit3 className="w-3.5 h-3.5 text-[#0F0E0D]" />
            Correct Domain
          </button>
        </div>

        {editingDomain && (
          <form onSubmit={handleSaveDomain} className="bg-[#F2F0EB] border border-[#D4CEC4] rounded-xl p-4 flex flex-col sm:flex-row gap-2.5">
            <input
              value={domainDraft}
              onChange={(e) => setDomainDraft(e.target.value)}
              placeholder="e.g., Veterinary Telehealth & Vaccination Scheduling"
              className="flex-1 px-3 py-2 text-sm bg-[#FFFFFF] border border-[#E6E2DA] rounded-lg text-[#0F0E0D] focus:border-[#0F0E0D] focus:outline-none"
            />
            <button
              type="submit"
              disabled={isBusyDomain}
              className="btn-spring inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-bold bg-[#0F0E0D] text-white rounded-lg hover:bg-[#232220]"
            >
              <Check className="w-3.5 h-3.5" /> Apply &amp; Re-Analyze
            </button>
          </form>
        )}

        {intel ? (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="bg-[#F7F6F3] border border-[#E6E2DA] rounded-xl p-3.5">
                <p className="text-[11px] font-semibold text-[#767169]">Industry</p>
                <p className="text-sm font-bold text-[#0F0E0D] mt-0.5">{intel.industry}</p>
              </div>
              <div className="bg-[#F7F6F3] border border-[#E6E2DA] rounded-xl p-3.5">
                <p className="text-[11px] font-semibold text-[#767169]">Domain</p>
                <p className="text-sm font-bold text-[#0F0E0D] mt-0.5">{intel.domain}</p>
              </div>
              <div className="bg-[#F7F6F3] border border-[#E6E2DA] rounded-xl p-3.5">
                <p className="text-[11px] font-semibold text-[#767169]">Category</p>
                <p className="text-sm font-bold text-[#0F0E0D] mt-0.5">{intel.projectCategory}</p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              <InfoList title="Stakeholders" icon={Users} items={intel.stakeholders} tone="green" />
              <InfoList title="User Roles" icon={Users} items={intel.userRoles} tone="green" />
              <InfoList title="Business Objectives" icon={Zap} items={intel.businessObjectives} tone="yellow" />
              <InfoList title="Likely Workflows" icon={Layers} items={intel.likelyWorkflows} tone="neutral" />
              <InfoList title="Operational Constraints" icon={Shield} items={intel.operationalConstraints} tone="yellow" />
              <InfoList title="Domain-Specific Risks" icon={Shield} items={intel.domainRisks} tone="neutral" />
            </div>

            {intel.technicalRecommendations.length > 0 && (
              <InfoList title="Recommended Technical Capabilities" icon={Cpu} items={intel.technicalRecommendations} tone="green" />
            )}
          </div>
        ) : (
          <div className="text-center py-8 bg-[#F7F6F3] border border-dashed border-[#D4CEC4] rounded-xl">
            <Compass className="w-8 h-8 text-[#0F0E0D] mx-auto mb-2 float-gentle" />
            <p className="text-sm font-semibold text-[#0F0E0D]">No dynamic domain profile yet</p>
            <p className="text-xs text-[#767169] mt-1 max-w-md mx-auto">
              Click <strong>Infer Domain with Gemini</strong> to automatically classify stakeholders, roles, workflows, constraints, and risks for <strong>{project.name}</strong>.
            </p>
          </div>
        )}
      </section>

      {/* Architecture Intelligence Card */}
      <section className="bg-[#FFFFFF] border border-[#E6E2DA] rounded-2xl p-6 space-y-5 card-lift">
        <div className="flex items-center justify-between gap-3 border-b border-[#E6E2DA] pb-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#FDF2E4] border border-[#F0CAA1] flex items-center justify-center">
              <Layers className="w-5 h-5 text-[#9A3F0B]" />
            </div>
            <div>
              <h2 className="text-base font-bold text-[#0F0E0D]">Architecture Options &amp; System Boundaries</h2>
              <p className="text-xs text-[#767169]">
                {arch
                  ? `Generated via ${arch.modelLabel || arch.source} · Planning guidance (not load-test benchmarks)`
                  : 'Compare realistic architecture options grounded in your project context.'}
              </p>
            </div>
          </div>
          {arch && (
            <button
              type="button"
              disabled={isBusyArch || !geminiConfigured}
              onClick={onGenerateArchitecture}
              className="btn-spring inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#0F0E0D] bg-[#F2F0EB] border border-[#D4CEC4] rounded-lg hover:bg-[#E8E4DC] disabled:opacity-50"
            >
              <RefreshCw className="w-3.5 h-3.5" /> Refresh
            </button>
          )}
        </div>

        {arch ? (
          <div className="space-y-5">
            <p className="text-sm text-[#0F0E0D] leading-relaxed bg-[#F7F6F3] border border-[#E6E2DA] rounded-xl p-4">
              {arch.overview}
            </p>

            <div>
              <p className="text-xs font-semibold text-[#4F4B45] mb-2">Suggested Stack Components</p>
              <div className="flex flex-wrap gap-2">
                {arch.recommendedStack.map((item) => (
                  <span
                    key={item}
                    className="px-2.5 py-1 text-xs font-medium bg-[#F2F0EB] border border-[#D4CEC4] text-[#0F0E0D] rounded-lg"
                  >
                    {item}
                  </span>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              {arch.options.map((opt) => (
                <div
                  key={opt.name}
                  className="bg-[#F7F6F3] border border-[#E6E2DA] rounded-xl p-4 flex flex-col gap-2.5 card-lift"
                >
                  <h3 className="text-sm font-bold text-[#0F0E0D]">{opt.name}</h3>
                  <p className="text-xs text-[#4F4B45] leading-relaxed">{opt.summary}</p>
                  <div className="space-y-1">
                    <p className="text-[11px] font-bold text-[#0F0E0D]">Strengths</p>
                    <ul className="space-y-0.5 text-xs text-[#0F0E0D] list-disc list-inside">
                      {opt.pros.map((p) => (
                        <li key={p}>{p}</li>
                      ))}
                    </ul>
                  </div>
                  <div className="space-y-1">
                    <p className="text-[11px] font-bold text-[#9A3F0B]">Trade-offs</p>
                    <ul className="space-y-0.5 text-xs text-[#4F4B45] list-disc list-inside">
                      {opt.tradeoffs.map((t) => (
                        <li key={t}>{t}</li>
                      ))}
                    </ul>
                  </div>
                  <p className="mt-auto pt-2 border-t border-[#E6E2DA] text-[11px] text-[#4F4B45]">
                    <strong className="text-[#0F0E0D]">Best for:</strong> {opt.bestFor}
                  </p>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              <InfoList title="Core Database Entities" icon={Database} items={arch.databaseEntities} tone="green" />
              <InfoList title="API Boundaries" icon={Cpu} items={arch.apiBoundaries} tone="neutral" />
              <InfoList title="Scalability Considerations" icon={Zap} items={arch.scalabilityNotes} tone="yellow" />
              <InfoList title="Security Safeguards" icon={Shield} items={arch.securityNotes} tone="green" />
            </div>
          </div>
        ) : (
          <div className="text-center py-8 bg-[#F7F6F3] border border-dashed border-[#D4CEC4] rounded-xl">
            <Cpu className="w-8 h-8 text-[#CA8A04] mx-auto mb-2 float-gentle" />
            <p className="text-sm font-semibold text-[#0F0E0D]">Architecture plan not generated yet</p>
            <p className="text-xs text-[#767169] mt-1 max-w-md mx-auto">
              Generate tailored architecture options, trade-offs, entities, API boundaries, and security notes grounded in your uploaded docs &amp; requirements.
            </p>
          </div>
        )}
      </section>
    </div>
  );
}

function InfoList({
  title,
  icon: Icon,
  items,
  tone,
}: {
  title: string;
  icon: React.ComponentType<{ className?: string }>;
  items: string[];
  tone: 'green' | 'yellow' | 'neutral';
}) {
  const styles =
    tone === 'green'
      ? 'bg-[#F2F0EB] border-[#D4CEC4]'
      : tone === 'yellow'
      ? 'bg-[#FDF2E4]/70 border-[#F0CAA1]'
      : 'bg-[#F7F6F3] border-[#E6E2DA]';
  return (
    <div className={`rounded-xl border p-3.5 ${styles}`}>
      <div className="flex items-center gap-1.5 font-semibold text-[#0F0E0D] mb-2">
        <Icon className="w-3.5 h-3.5 text-[#0F0E0D]" />
        <span>{title}</span>
      </div>
      {items.length > 0 ? (
        <ul className="space-y-1 text-[#4F4B45] leading-relaxed list-disc list-inside">
          {items.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      ) : (
        <p className="text-[#767169] italic">None listed yet.</p>
      )}
    </div>
  );
}
