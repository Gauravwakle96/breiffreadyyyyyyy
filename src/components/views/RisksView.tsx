import React, { useState } from 'react';
import { Plus } from 'lucide-react';
import type { Project, RiskItem, RiskLikelihood, RiskSeverity } from '../../types/buildsignal';
import { calculateRiskScore } from '../../engine/deterministic';

export function RisksView({
  project,
  onUpdateRiskStatus,
  onAddRisk,
}: {
  project: Project;
  onUpdateRiskStatus: (riskId: string, status: RiskItem['status']) => void;
  onAddRisk: (risk: Omit<RiskItem, 'id' | 'score' | 'isEstimate'>) => void;
}) {
  const [selectedCell, setSelectedCell] = useState<{ sev: number; lik: number } | null>(null);
  const [showAdd, setShowAdd] = useState(false);
  const [title, setTitle] = useState('');
  const [desc, setDesc] = useState('');
  const [severity, setSeverity] = useState<RiskSeverity>(4);
  const [likelihood, setLikelihood] = useState<RiskLikelihood>(3);
  const [mitigation, setMitigation] = useState('');

  const filteredRisks = selectedCell
    ? project.risks.filter((r) => r.severity === selectedCell.sev && r.likelihood === selectedCell.lik)
    : project.risks;

  function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim()) return;
    const { band } = calculateRiskScore(severity, likelihood);
    onAddRisk({
      title: title.trim(),
      description: desc.trim() || title.trim(),
      severity,
      likelihood,
      impactLabel: `${band} · Manually recorded project risk.`,
      relatedRequirementIds: [],
      evidenceRef: 'Manual builder entry',
      mitigation: mitigation.trim() || 'Confirm mitigation owner before implementation.',
      status: 'Open',
    });
    setTitle('');
    setDesc('');
    setMitigation('');
    setShowAdd(false);
  }

  return (
    <div className="space-y-6 view-enter">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#0F0E0D]">Risk Matrix & Simulation</h1>
          <p className="text-sm text-[#767169] mt-1">
            Risk scores are calculated transparently as <span className="font-mono text-[#0F0E0D]">Severity × Likelihood (1–25)</span>. Qualitative planning estimates only — no fabricated dollar losses.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowAdd((v) => !v)}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-[#0F0E0D] text-white rounded-md hover:bg-[#232220] whitespace-nowrap self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          Log Risk
        </button>
      </div>

      {showAdd && (
        <form onSubmit={handleAdd} className="bg-[#FFFFFF] border border-[#E6E2DA] rounded-lg p-5 grid grid-cols-1 md:grid-cols-2 gap-3">
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Risk title *"
            className="px-3 py-2 text-xs bg-[#F7F6F3] border border-[#E6E2DA] rounded text-[#0F0E0D]"
          />
          <div className="grid grid-cols-2 gap-2">
            <select
              value={severity}
              onChange={(e) => setSeverity(Number(e.target.value) as RiskSeverity)}
              className="px-2 py-2 text-xs bg-[#F7F6F3] border border-[#E6E2DA] rounded text-[#0F0E0D]"
            >
              {[1, 2, 3, 4, 5].map((n) => (
                <option key={n} value={n}>Severity {n}</option>
              ))}
            </select>
            <select
              value={likelihood}
              onChange={(e) => setLikelihood(Number(e.target.value) as RiskLikelihood)}
              className="px-2 py-2 text-xs bg-[#F7F6F3] border border-[#E6E2DA] rounded text-[#0F0E0D]"
            >
              {[1, 2, 3, 4, 5].map((n) => (
                <option key={n} value={n}>Likelihood {n}</option>
              ))}
            </select>
          </div>
          <input
            value={desc}
            onChange={(e) => setDesc(e.target.value)}
            placeholder="Risk description & technical impact"
            className="md:col-span-2 px-3 py-2 text-xs bg-[#F7F6F3] border border-[#E6E2DA] rounded text-[#0F0E0D]"
          />
          <input
            value={mitigation}
            onChange={(e) => setMitigation(e.target.value)}
            placeholder="Recommended mitigation"
            className="px-3 py-2 text-xs bg-[#F7F6F3] border border-[#E6E2DA] rounded text-[#0F0E0D]"
          />
          <div className="flex items-center justify-end gap-2">
            <button type="button" onClick={() => setShowAdd(false)} className="px-3 py-2 text-xs text-[#767169]">Cancel</button>
            <button type="submit" className="px-4 py-2 text-xs font-medium bg-[#0F0E0D] text-white rounded">Add Risk</button>
          </div>
        </form>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Interactive 5x5 Matrix */}
        <div className="lg:col-span-5 bg-[#FFFFFF] border border-[#E6E2DA] rounded-lg p-5">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-semibold text-[#0F0E0D]">5×5 Risk Matrix</h2>
            {selectedCell && (
              <button
                type="button"
                onClick={() => setSelectedCell(null)}
                className="text-xs text-[#0F0E0D] hover:underline"
              >
                Clear cell filter
              </button>
            )}
          </div>
          <p className="text-[11px] text-[#767169] mb-3">Rows: Severity (5→1) · Columns: Likelihood (1→5)</p>
          <div className="grid grid-cols-5 gap-1.5">
            {[5, 4, 3, 2, 1].map((sev) =>
              [1, 2, 3, 4, 5].map((lik) => {
                const count = project.risks.filter((r) => r.severity === sev && r.likelihood === lik).length;
                const score = sev * lik;
                const isSelected = selectedCell?.sev === sev && selectedCell?.lik === lik;
                const tone =
                  score >= 16
                    ? 'bg-[#FEF2F2] border-[#FECACA] text-[#991B1B]'
                    : score >= 10
                    ? 'bg-[#FDF2E4] border-[#CA8A04]/50 text-[#9A3F0B]'
                    : score >= 5
                    ? 'bg-[#F2F0EB] border-[#D4CEC4] text-[#0F0E0D]'
                    : 'bg-[#F7F6F3] border-[#E6E2DA] text-[#767169]';
                return (
                  <button
                    key={`${sev}-${lik}`}
                    type="button"
                    onClick={() => setSelectedCell(isSelected ? null : { sev, lik })}
                    className={`h-14 rounded border flex flex-col items-center justify-center transition-colors ${tone} ${
                      isSelected ? 'ring-2 ring-[#0F0E0D]' : ''
                    }`}
                  >
                    <span className="font-mono text-xs tabular-nums">{score}</span>
                    {count > 0 && (
                      <span className="font-mono text-[10px] font-semibold mt-0.5 tabular-nums">
                        {count} risk{count > 1 ? 's' : ''}
                      </span>
                    )}
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Risk List */}
        <div className="lg:col-span-7 bg-[#FFFFFF] border border-[#E6E2DA] rounded-lg divide-y divide-[#E6E2DA]">
          {filteredRisks.length === 0 ? (
            <div className="p-8 text-center text-xs text-[#767169]">
              No risks recorded in the selected matrix filter.
            </div>
          ) : (
            filteredRisks.map((risk) => {
              const { band } = calculateRiskScore(risk.severity, risk.likelihood);
              return (
                <div key={risk.id} className="p-5 space-y-2">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="text-xs font-mono text-[#767169] tabular-nums">
                      {risk.id} · Score {risk.score}/25 ({band}) · S{risk.severity}×L{risk.likelihood}
                    </div>
                    <select
                      value={risk.status}
                      onChange={(e) => onUpdateRiskStatus(risk.id, e.target.value as RiskItem['status'])}
                      className="px-2.5 py-1 text-xs bg-[#F7F6F3] border border-[#E6E2DA] rounded text-[#0F0E0D] self-start sm:self-auto"
                    >
                      <option value="Open">Open</option>
                      <option value="Mitigating">Mitigating</option>
                      <option value="Resolved">Resolved</option>
                      <option value="Accepted">Accepted</option>
                    </select>
                  </div>
                  <h3 className="text-sm font-semibold text-[#0F0E0D]">{risk.title}</h3>
                  <p className="text-xs text-[#4F4B45] leading-relaxed">{risk.description}</p>
                  <p className="text-xs text-[#767169]">
                    <span className="text-[#4F4B45] font-medium">Mitigation:</span> {risk.mitigation}
                  </p>
                  <p className="text-[11px] font-mono text-[#767169]">
                    Links: {risk.relatedRequirementIds.join(', ') || 'None'} · Evidence: “{risk.evidenceRef}”
                  </p>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
