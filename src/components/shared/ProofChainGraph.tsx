import React from 'react';
import type { Project } from '../../types/buildsignal';
import { computeReleaseReadiness } from '../../engine/deterministic';

export function ProofChainGraph({
  project,
  selectedReqId,
  onSelectReq,
}: {
  project: Project;
  selectedReqId: string | null;
  onSelectReq: (reqId: string) => void;
}) {
  const reqs = project.requirements.slice(0, 6);
  const activeReq =
    reqs.find((r) => r.id === selectedReqId) || reqs[0] || null;
  const release = computeReleaseReadiness(project);

  if (!activeReq) {
    return null;
  }

  const linkedCriteria = project.acceptanceCriteria.filter((c) => c.requirementId === activeReq.id);
  const linkedTasks = (project.tasks || []).filter((t) => t.requirementId === activeReq.id);
  const linkedEvidence = (project.implementationEvidence || []).filter((e) => e.requirementId === activeReq.id);
  const passedTests = linkedCriteria.filter((c) => c.executionStatus === 'Passed').length;
  const verifiedEv = linkedEvidence.filter((e) => e.status === 'Verified').length;
  const hasOutdated =
    linkedTasks.some((t) => t.status === 'Outdated') ||
    linkedEvidence.some((e) => e.status === 'Outdated');

  const nodes = [
    {
      id: 'request',
      x: 20,
      label: 'Client Request',
      sub: project.documents?.length ? `${project.documents.length} doc(s) + brief` : 'Verbatim brief',
      tone: 'green' as const,
    },
    {
      id: 'evidence',
      x: 150,
      label: 'Source Quote',
      sub: activeReq.verificationState.startsWith('verified') ? 'Verified' : 'Needs quote',
      tone: activeReq.verificationState.startsWith('verified') ? ('green' as const) : ('yellow' as const),
    },
    {
      id: 'req',
      x: 280,
      label: activeReq.id,
      sub: activeReq.status,
      tone:
        activeReq.status === 'Confirmed'
          ? ('green' as const)
          : activeReq.status === 'Conflicting' || activeReq.status === 'Missing'
          ? ('coral' as const)
          : ('yellow' as const),
    },
    {
      id: 'criteria',
      x: 410,
      label: 'Criteria',
      sub: `${linkedCriteria.length} linked`,
      tone: linkedCriteria.length > 0 ? ('green' as const) : ('yellow' as const),
    },
    {
      id: 'tasks',
      x: 540,
      label: 'Tasks',
      sub: hasOutdated ? 'Outdated!' : `${linkedTasks.length} linked`,
      tone: hasOutdated ? ('coral' as const) : linkedTasks.length > 0 ? ('green' as const) : ('yellow' as const),
    },
    {
      id: 'proof',
      x: 670,
      label: 'Impl. Proof',
      sub: `${verifiedEv}/${linkedEvidence.length} verified`,
      tone: hasOutdated ? ('coral' as const) : verifiedEv > 0 ? ('green' as const) : ('yellow' as const),
    },
    {
      id: 'tests',
      x: 800,
      label: 'Tests',
      sub: `${passedTests}/${linkedCriteria.length} passed`,
      tone:
        linkedCriteria.length > 0 && passedTests === linkedCriteria.length
          ? ('green' as const)
          : linkedCriteria.some((c) => c.executionStatus === 'Failed')
          ? ('coral' as const)
          : ('yellow' as const),
    },
    {
      id: 'gate',
      x: 930,
      label: 'Release Gate',
      sub: release.label,
      tone: release.isReleaseReady ? ('green' as const) : ('coral' as const),
    },
  ];

  const palette = {
    green: { fill: '#F2F0EB', stroke: '#0F0E0D', title: '#0F0E0D', sub: '#0F0E0D' },
    yellow: { fill: '#FDF2E4', stroke: '#CA8A04', title: '#0F0E0D', sub: '#9A3F0B' },
    coral: { fill: '#FEF2F2', stroke: '#DC2626', title: '#7F1D1D', sub: '#B91C1C' },
  };

  return (
    <div className="bg-[#FFFFFF] border border-[#E6E2DA] rounded-2xl p-5 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-bold text-[#0F0E0D]">Interactive ProofChain Trace Map</h2>
          <p className="text-xs text-[#767169]">
            Click a requirement below to trace its complete Request-to-Release proof chain live.
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {reqs.map((r) => (
            <button
              key={r.id}
              type="button"
              onClick={() => onSelectReq(r.id)}
              className={`btn-spring font-mono text-[11px] font-semibold px-2.5 py-1 rounded-lg border ${
                r.id === activeReq.id
                  ? 'bg-[#0F0E0D] text-white border-[#0F0E0D]'
                  : 'bg-[#F7F6F3] text-[#4F4B45] border-[#E6E2DA] hover:border-[#0F0E0D]/50'
              }`}
            >
              {r.id}
            </button>
          ))}
        </div>
      </div>

      <div className="overflow-x-auto pb-1">
        <svg
          viewBox="0 0 1065 106"
          className="w-full min-w-[760px] h-auto"
          role="img"
          aria-label={`ProofChain traceability map for ${activeReq.id}`}
        >
          {/* Animated connecting edges */}
          {nodes.slice(0, -1).map((node, i) => {
            const next = nodes[i + 1];
            const isBroken = node.tone === 'coral' || next.tone === 'coral';
            return (
              <line
                key={`${node.id}-${next.id}`}
                x1={node.x + 110}
                y1={52}
                x2={next.x}
                y2={52}
                stroke={isBroken ? '#DC2626' : '#0F0E0D'}
                strokeWidth={2}
                className={isBroken ? '' : 'flow-edge'}
                opacity={0.75}
              />
            );
          })}

          {nodes.map((n) => {
            const p = palette[n.tone];
            return (
              <g key={n.id} transform={`translate(${n.x}, 18)`}>
                <rect
                  width={110}
                  height={68}
                  rx={12}
                  fill={p.fill}
                  stroke={p.stroke}
                  strokeWidth={1.75}
                />
                <text
                  x={55}
                  y={30}
                  textAnchor="middle"
                  fill={p.title}
                  fontSize="11.5"
                  fontWeight="700"
                  fontFamily="Plus Jakarta Sans, sans-serif"
                >
                  {n.label}
                </text>
                <text
                  x={55}
                  y={49}
                  textAnchor="middle"
                  fill={p.sub}
                  fontSize="10"
                  fontWeight="600"
                  fontFamily="JetBrains Mono, monospace"
                >
                  {n.sub}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}
