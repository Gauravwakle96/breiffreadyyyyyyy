import React, { useMemo, useState } from 'react';
import { Check, GitBranch, History, Loader2, Minus, Plus, RotateCcw, Sparkles, X } from 'lucide-react';
import type { ChangeProposal, Project } from '../../types/buildsignal';
import { computeDependencyImpact, detectCircularDependencies } from '../../engine/deterministic';

export function ImpactGraphView({
  project,
  isAnalyzingImpact,
  onCreateChangeProposal,
  onReviewChange,
  onApplyChange,
  onRestoreVersion,
}: {
  project: Project;
  isAnalyzingImpact: boolean;
  onCreateChangeProposal: (input: {
    targetRequirementId: string;
    title: string;
    afterText: string;
    rationale: string;
    useGemini: boolean;
  }) => void;
  onReviewChange: (changeId: string, status: ChangeProposal['status']) => void;
  onApplyChange: (changeId: string) => void;
  onRestoreVersion: (versionNumber: number) => void;
}) {
  const [selectedNodeId, setSelectedNodeId] = useState<string>(project.requirements[0]?.id || 'ORIGINAL-REQUEST');
  const [zoom, setZoom] = useState<number>(1);
  const [showNewProposal, setShowNewProposal] = useState(false);
  const [targetReqId, setTargetReqId] = useState<string>(project.requirements[0]?.id || '');
  const [proposalTitle, setProposalTitle] = useState('');
  const [afterText, setAfterText] = useState('');
  const [rationale, setRationale] = useState('');

  const cycles = useMemo(() => detectCircularDependencies(project.dependencies), [project.dependencies]);

  const impact = useMemo(() => {
    if (!selectedNodeId || selectedNodeId === 'ORIGINAL-REQUEST') {
      return { impactedRequirementIds: [], impactedCriterionIds: [], impactedRiskIds: [], traversalPath: [] };
    }
    return computeDependencyImpact(
      selectedNodeId,
      project.dependencies,
      project.requirements,
      project.acceptanceCriteria,
      project.risks
    );
  }, [selectedNodeId, project.dependencies, project.requirements, project.acceptanceCriteria, project.risks]);

  const impactedSet = useMemo(() => {
    return new Set([
      ...impact.impactedRequirementIds,
      ...impact.impactedCriterionIds,
      ...impact.impactedRiskIds,
    ]);
  }, [impact]);

  const reqsWithoutCriteria = useMemo(() => {
    const linked = new Set(project.acceptanceCriteria.map((c) => c.requirementId));
    return project.requirements.filter((r) => !linked.has(r.id)).map((r) => r.id);
  }, [project.requirements, project.acceptanceCriteria]);

  /* ── Compute clean 4-column layered graph coordinates ── */
  const layout = useMemo(() => {
    const colX = { orig: 40, req: 260, crit: 540, risk: 820 };
    const nodes: Array<{
      id: string;
      x: number;
      y: number;
      w: number;
      h: number;
      kind: 'orig' | 'req' | 'crit' | 'risk';
      label: string;
      sub: string;
    }> = [];

    const maxRows = Math.max(project.requirements.length, project.acceptanceCriteria.length, project.risks.length, 2);
    const totalH = Math.max(380, maxRows * 74 + 60);

    nodes.push({
      id: 'ORIGINAL-REQUEST',
      x: colX.orig,
      y: totalH / 2 - 28,
      w: 165,
      h: 56,
      kind: 'orig',
      label: 'Original Request',
      sub: `${project.originalRequest.length} chars verbatim`,
    });

    project.requirements.forEach((r, i) => {
      nodes.push({
        id: r.id,
        x: colX.req,
        y: 36 + i * 70,
        w: 215,
        h: 52,
        kind: 'req',
        label: `${r.id} · ${r.title.slice(0, 22)}${r.title.length > 22 ? '…' : ''}`,
        sub: r.status,
      });
    });

    project.acceptanceCriteria.forEach((c, i) => {
      nodes.push({
        id: c.id,
        x: colX.crit,
        y: 36 + i * 70,
        w: 215,
        h: 52,
        kind: 'crit',
        label: `${c.id} · ${c.caseType}`,
        sub: c.testability.status,
      });
    });

    project.risks.forEach((k, i) => {
      nodes.push({
        id: k.id,
        x: colX.risk,
        y: 52 + i * 82,
        w: 190,
        h: 54,
        kind: 'risk',
        label: `${k.id} · Score ${k.score}`,
        sub: k.status,
      });
    });

    const nodeMap = new Map(nodes.map((n) => [n.id, n]));
    return { nodes, nodeMap, totalH };
  }, [project]);

  function handleSubmitProposal(e: React.FormEvent, useGemini: boolean) {
    e.preventDefault();
    if (!targetReqId || !proposalTitle.trim() || !afterText.trim()) return;
    onCreateChangeProposal({
      targetRequirementId: targetReqId,
      title: proposalTitle.trim(),
      afterText: afterText.trim(),
      rationale: rationale.trim() || 'Proposed scope update submitted for baseline impact review.',
      useGemini,
    });
    setProposalTitle('');
    setAfterText('');
    setRationale('');
    setShowNewProposal(false);
  }

  return (
    <div className="space-y-6 view-enter">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-100">Requirement Map & Change Impact</h1>
          <p className="text-sm text-slate-400 mt-1">
            Click any node to trace upstream evidence and downstream criteria/risks. Changes never silently overwrite approved baselines.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowNewProposal((v) => !v)}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-[#22D3EE] text-[#07090F] rounded-md hover:bg-cyan-300 whitespace-nowrap self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          Propose Change
        </button>
      </div>

      {/* Coverage Warning Strip */}
      {reqsWithoutCriteria.length > 0 && (
        <div className="bg-[#0E131F] border border-amber-500/40 rounded-lg px-4 py-3 text-xs text-amber-200 flex flex-wrap items-center gap-2">
          <span className="font-medium">Coverage Gap Detected:</span>
          <span>
            {reqsWithoutCriteria.length} requirement(s) currently have no linked acceptance criteria ({reqsWithoutCriteria.join(', ')}).
          </span>
        </div>
      )}

      {cycles.length > 0 && (
        <div className="bg-[#0E131F] border border-red-500/40 rounded-lg px-4 py-3 text-xs text-red-200">
          <span className="font-medium">Circular Dependency Detected:</span>{' '}
          {cycles.map((c) => c.join(' → ')).join(' | ')}
        </div>
      )}

      {/* Interactive Layered SVG Dependency Graph */}
      <section className="bg-[#0E131F] border border-[#1F293D] rounded-lg overflow-hidden">
        <div className="px-5 py-3 border-b border-[#1F293D] flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2 text-slate-300 font-medium">
            <GitBranch className="w-4 h-4 text-[#22D3EE]" />
            Interactive Coverage & Blast-Radius Graph
          </div>
          <div className="flex flex-wrap items-center gap-4 text-slate-400">
            <span>Selected: <span className="font-mono text-[#22D3EE]">{selectedNodeId}</span></span>
            <span>Reqs: <span className="font-mono text-slate-200">{impact.impactedRequirementIds.length}</span></span>
            <span>Criteria: <span className="font-mono text-slate-200">{impact.impactedCriterionIds.length}</span></span>
            <span>Risks: <span className="font-mono text-slate-200">{impact.impactedRiskIds.length}</span></span>
            <div className="flex items-center gap-1 border border-[#1F293D] rounded px-1 py-0.5 bg-[#07090F]">
              <button
                type="button"
                onClick={() => setZoom((z) => Math.max(0.65, Number((z - 0.15).toFixed(2))))}
                className="p-1 text-slate-300 hover:text-white"
                aria-label="Zoom out graph"
              >
                <Minus className="w-3 h-3" />
              </button>
              <span className="font-mono text-[11px] w-10 text-center tabular-nums">{Math.round(zoom * 100)}%</span>
              <button
                type="button"
                onClick={() => setZoom((z) => Math.min(1.5, Number((z + 0.15).toFixed(2))))}
                className="p-1 text-slate-300 hover:text-white"
                aria-label="Zoom in graph"
              >
                <Plus className="w-3 h-3" />
              </button>
              <button
                type="button"
                onClick={() => setZoom(1)}
                className="p-1 text-slate-400 hover:text-white"
                aria-label="Reset zoom"
              >
                <RotateCcw className="w-3 h-3" />
              </button>
            </div>
          </div>
        </div>

        <div className="overflow-auto bg-[#07090F] max-h-[520px]">
          <div style={{ width: 1060 * zoom, height: layout.totalH * zoom }}>
          <svg
            width={1060 * zoom}
            height={layout.totalH * zoom}
            viewBox={`0 0 1060 ${layout.totalH}`}
            className="block"
            role="img"
            aria-label="Interactive requirement dependency and impact graph"
          >
            {/* Column headings */}
            <text x={40} y={20} fill="#64748B" fontSize={11} fontFamily="JetBrains Mono, monospace">SOURCE</text>
            <text x={260} y={20} fill="#64748B" fontSize={11} fontFamily="JetBrains Mono, monospace">REQUIREMENTS</text>
            <text x={540} y={20} fill="#64748B" fontSize={11} fontFamily="JetBrains Mono, monospace">ACCEPTANCE CRITERIA</text>
            <text x={820} y={20} fill="#64748B" fontSize={11} fontFamily="JetBrains Mono, monospace">RISKS</text>

            {/* Edges */}
            {project.dependencies.map((dep) => {
              const s = layout.nodeMap.get(dep.sourceId);
              const t = layout.nodeMap.get(dep.targetId);
              if (!s || !t) return null;
              const isHighlighted =
                (dep.sourceId === selectedNodeId || dep.targetId === selectedNodeId) ||
                (impactedSet.has(dep.sourceId) && impactedSet.has(dep.targetId));
              const x1 = s.x + s.w;
              const y1 = s.y + s.h / 2;
              const x2 = t.x;
              const y2 = t.y + t.h / 2;
              const mx = (x1 + x2) / 2;
              return (
                <path
                  key={dep.id}
                  d={`M ${x1} ${y1} C ${mx} ${y1}, ${mx} ${y2}, ${x2} ${y2}`}
                  fill="none"
                  stroke={isHighlighted ? '#22D3EE' : '#1F293D'}
                  strokeWidth={isHighlighted ? 2 : 1.2}
                  strokeDasharray={dep.isProposed ? '4 4' : undefined}
                  opacity={isHighlighted ? 0.95 : 0.7}
                />
              );
            })}

            {/* Nodes */}
            {layout.nodes.map((node) => {
              const isSelected = node.id === selectedNodeId;
              const isImpacted = !isSelected && impactedSet.has(node.id);
              const isUncovered = node.kind === 'req' && reqsWithoutCriteria.includes(node.id);
              const stroke = isSelected
                ? '#22D3EE'
                : isImpacted
                ? '#8B5CF6'
                : isUncovered
                ? '#F59E0B'
                : '#1F293D';
              return (
                <g
                  key={node.id}
                  transform={`translate(${node.x}, ${node.y})`}
                  onClick={() => setSelectedNodeId(node.id)}
                  className="cursor-pointer"
                >
                  <rect
                    width={node.w}
                    height={node.h}
                    rx={6}
                    fill={isSelected ? '#141B2B' : '#0E131F'}
                    stroke={stroke}
                    strokeWidth={isSelected || isImpacted ? 1.8 : 1}
                  />
                  <text
                    x={12}
                    y={22}
                    fill="#F1F5F9"
                    fontSize={11.5}
                    fontWeight={600}
                    fontFamily="DM Sans, sans-serif"
                  >
                    {node.label}
                  </text>
                  <text
                    x={12}
                    y={39}
                    fill={isSelected ? '#22D3EE' : isUncovered ? '#FBBF24' : '#94A3B8'}
                    fontSize={10.5}
                    fontFamily="JetBrains Mono, monospace"
                  >
                    {node.sub}
                  </text>
                </g>
              );
            })}
          </svg>
          </div>
        </div>
      </section>

      {/* New Change Proposal Form */}
      {showNewProposal && (
        <form
          onSubmit={(e) => handleSubmitProposal(e, false)}
          className="bg-[#0E131F] border border-[#2E3D59] rounded-lg p-5 space-y-3"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-100">Submit Change Proposal Against Baseline</h2>
            <button type="button" onClick={() => setShowNewProposal(false)} className="text-slate-400 hover:text-slate-200">
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <select
              value={targetReqId}
              onChange={(e) => setTargetReqId(e.target.value)}
              className="px-3 py-2 text-xs bg-[#07090F] border border-[#1F293D] rounded-md text-slate-100"
            >
              {project.requirements.map((r) => (
                <option key={r.id} value={r.id}>{r.id}: {r.title}</option>
              ))}
            </select>
            <input
              value={proposalTitle}
              onChange={(e) => setProposalTitle(e.target.value)}
              placeholder="Proposal title (e.g. Switch to Google OAuth)"
              className="px-3 py-2 text-xs bg-[#07090F] border border-[#1F293D] rounded-md text-slate-100"
            />
            <textarea
              value={afterText}
              onChange={(e) => setAfterText(e.target.value)}
              rows={2}
              placeholder="Proposed updated requirement wording..."
              className="md:col-span-2 px-3 py-2 text-xs bg-[#07090F] border border-[#1F293D] rounded-md text-slate-100"
            />
            <input
              value={rationale}
              onChange={(e) => setRationale(e.target.value)}
              placeholder="Rationale / client request note"
              className="md:col-span-2 px-3 py-2 text-xs bg-[#07090F] border border-[#1F293D] rounded-md text-slate-100"
            />
          </div>
          <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
            <button
              type="button"
              disabled={isAnalyzingImpact || !proposalTitle.trim() || !afterText.trim()}
              onClick={(e) => handleSubmitProposal(e, true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-violet-200 border border-violet-500/40 rounded-md hover:bg-violet-500/10 disabled:opacity-50"
            >
              {isAnalyzingImpact ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
              Analyze Impact with Gemini
            </button>
            <button
              type="submit"
              disabled={!proposalTitle.trim() || !afterText.trim()}
              className="px-4 py-2 text-xs font-medium bg-[#22D3EE] text-[#07090F] rounded-md hover:bg-cyan-300 disabled:opacity-50"
            >
              Create Proposal (Deterministic)
            </button>
          </div>
        </form>
      )}

      {/* Change Proposals & Version History Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 bg-[#0E131F] border border-[#1F293D] rounded-lg p-5 space-y-4">
          <h2 className="text-sm font-semibold text-slate-100">Change Proposals ({project.changeProposals.length})</h2>
          {project.changeProposals.length === 0 ? (
            <p className="text-xs text-slate-400">
              No change proposals submitted yet. Click "Propose Change" to inspect before/after diffs and blast radius.
            </p>
          ) : (
            project.changeProposals.map((chg) => (
              <div key={chg.id} className="border border-[#1F293D] bg-[#07090F] rounded-lg p-4 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="font-mono text-xs text-slate-400 tabular-nums">
                      {chg.id} · {chg.changeType} · {chg.targetRequirementId || 'Scope'}
                    </p>
                    <h3 className="text-sm font-semibold text-slate-100 mt-0.5">{chg.title}</h3>
                  </div>
                  <span className="text-xs font-medium text-[#22D3EE]">{chg.status}</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div className="p-2.5 rounded border border-[#1F293D] bg-[#0E131F]">
                    <p className="text-slate-400 font-medium mb-1">Before (Baseline)</p>
                    <p className="text-slate-300">{chg.beforeText}</p>
                  </div>
                  <div className="p-2.5 rounded border border-violet-500/30 bg-[#0E131F]">
                    <p className="text-violet-300 font-medium mb-1">After (Proposed)</p>
                    <p className="text-slate-100">{chg.afterText}</p>
                  </div>
                </div>

                <p className="text-xs text-slate-300">{chg.impactSummary}</p>
                <p className="text-xs text-slate-400 font-mono">
                  Impacted: {chg.impactedRequirementIds.join(', ') || 'none'} · Criteria: {chg.impactedCriterionIds.join(', ') || 'none'}
                </p>

                {chg.status !== 'Applied' && (
                  <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#1F293D]">
                    <button
                      type="button"
                      onClick={() => onApplyChange(chg.id)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 rounded hover:bg-emerald-500/30"
                    >
                      <Check className="w-3.5 h-3.5" /> Approve & Apply (New Version)
                    </button>
                    <button
                      type="button"
                      onClick={() => onReviewChange(chg.id, 'Clarification Requested')}
                      className="px-3 py-1.5 text-xs text-amber-300 border border-[#1F293D] rounded hover:bg-[#141B2B]"
                    >
                      Request Clarification
                    </button>
                    <button
                      type="button"
                      onClick={() => onReviewChange(chg.id, 'Rejected')}
                      className="px-3 py-1.5 text-xs text-red-300 border border-[#1F293D] rounded hover:bg-[#141B2B]"
                    >
                      Reject
                    </button>
                  </div>
                )}
              </div>
            ))
          )}
        </div>

        {/* Version History & Rollback */}
        <div className="lg:col-span-5 bg-[#0E131F] border border-[#1F293D] rounded-lg p-5 space-y-3 self-start">
          <div className="flex items-center gap-2">
            <History className="w-4 h-4 text-[#22D3EE]" />
            <h2 className="text-sm font-semibold text-slate-100">Version History & Restore</h2>
          </div>
          <p className="text-xs text-slate-400">
            Every applied change or scenario lock saves a restorable snapshot.
          </p>
          <div className="divide-y divide-[#1F293D]">
            {[...project.versions].reverse().map((ver) => (
              <div key={ver.id} className="py-3 flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold text-slate-100">
                    <span className="font-mono text-[#22D3EE] mr-1.5 tabular-nums">v{ver.versionNumber}</span>
                    {ver.label}
                  </p>
                  <p className="text-xs text-slate-400 mt-0.5">{ver.reason}</p>
                  <p className="font-mono text-[11px] text-slate-500 mt-1 tabular-nums">
                    {new Date(ver.createdAt).toLocaleString()} · {ver.snapshot.requirements.length} reqs
                  </p>
                </div>
                {ver.versionNumber !== project.currentVersion && (
                  <button
                    type="button"
                    onClick={() => onRestoreVersion(ver.versionNumber)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-200 border border-[#1F293D] rounded hover:bg-[#141B2B] whitespace-nowrap shrink-0"
                  >
                    <RotateCcw className="w-3 h-3" />
                    Restore
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
