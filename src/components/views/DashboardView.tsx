import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Copy, Plus, Search, Trash2 } from 'lucide-react';
import type { AppView, Project } from '../../types/buildsignal';
import { calculateReadiness } from '../../engine/deterministic';
import { ConfirmDialog } from '../shared/UiPrimitives';

export function DashboardView({
  projects,
  activeProjectId,
  onSelectProject,
  onDuplicateProject,
  onDeleteProject,
  onOpenNewProject,
  onNavigate,
}: {
  projects: Project[];
  activeProjectId: string;
  onSelectProject: (id: string) => void;
  onDuplicateProject: (id: string) => void;
  onDeleteProject: (id: string) => void;
  onOpenNewProject: () => void;
  onNavigate: (view: AppView) => void;
}) {
  const [query, setQuery] = useState('');
  const [sourceFilter, setSourceFilter] = useState<'all' | 'demo' | 'user'>('all');
  const [pendingDelete, setPendingDelete] = useState<Project | null>(null);

  const metrics = useMemo(() => {
    const summaries = projects.map((p) => ({ project: p, readiness: calculateReadiness(p) }));
    const totalPendingChanges = projects.reduce(
      (sum, p) => sum + p.changeProposals.filter((c) => c.status === 'Pending Review').length,
      0
    );
    const totalCriticalRisks = summaries.reduce((sum, s) => sum + s.readiness.openCriticalRisks, 0);
    const totalPendingDecisions = summaries.reduce((sum, s) => sum + s.readiness.pendingDecisions, 0);
    const totalTestableCriteria = summaries.reduce((sum, s) => sum + s.readiness.testableCount, 0);
    const avgReadiness = summaries.length
      ? Math.round(summaries.reduce((sum, s) => sum + s.readiness.overallScore, 0) / summaries.length)
      : 0;
    return {
      summaries,
      totalPendingChanges,
      totalCriticalRisks,
      totalPendingDecisions,
      totalTestableCriteria,
      avgReadiness,
    };
  }, [projects]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return metrics.summaries.filter(({ project }) => {
      if (sourceFilter === 'demo' && !project.isDemo) return false;
      if (sourceFilter === 'user' && project.isDemo) return false;
      if (!q) return true;
      return (
        project.name.toLowerCase().includes(q) ||
        project.category.toLowerCase().includes(q) ||
        project.clientName.toLowerCase().includes(q)
      );
    });
  }, [metrics.summaries, query, sourceFilter]);

  const chartData = metrics.summaries.map(({ project, readiness }) => ({
    name: project.name.length > 18 ? `${project.name.slice(0, 16)}…` : project.name,
    readiness: readiness.overallScore,
    confirmed: readiness.confirmedCount,
    unresolved:
      readiness.needsClarificationCount + readiness.missingCount + readiness.conflictingCount,
  }));

  return (
    <div className="space-y-6 view-enter">
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-100">Command Dashboard</h1>
          <p className="text-sm text-slate-400 mt-1">
            Live metrics computed directly from persisted project state. Demo datasets are explicitly labeled.
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenNewProject}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium bg-[#22D3EE] text-[#07090F] rounded-md hover:bg-cyan-300 transition-colors whitespace-nowrap shrink-0 self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          New Project
        </button>
      </div>

      {/* Real KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-6 gap-3">
        {[
          { label: 'Total Projects', value: projects.length, accent: 'text-slate-100' },
          { label: 'Avg Readiness', value: `${metrics.avgReadiness}/100`, accent: 'text-[#22D3EE]' },
          { label: 'Pending Decisions', value: metrics.totalPendingDecisions, accent: 'text-amber-400' },
          { label: 'Critical Risks', value: metrics.totalCriticalRisks, accent: 'text-rose-400' },
          { label: 'Pending Changes', value: metrics.totalPendingChanges, accent: 'text-violet-400' },
          { label: 'Testable Criteria', value: metrics.totalTestableCriteria, accent: 'text-emerald-400' },
        ].map((kpi) => (
          <div key={kpi.label} className="bg-[#0E131F] border border-[#1F293D] rounded-lg p-4">
            <p className="text-xs text-slate-400">{kpi.label}</p>
            <p className={`mt-1.5 font-mono text-xl font-semibold tabular-nums ${kpi.accent}`}>
              {kpi.value}
            </p>
          </div>
        ))}
      </div>

      {/* Charts + Health Overview */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 bg-[#0E131F] border border-[#1F293D] rounded-lg p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-semibold text-slate-100">Readiness Score by Project</h2>
            <span className="text-xs text-slate-400">Deterministic 0–100 formula</span>
          </div>
          <div className="h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 8, right: 12, left: -16, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1F293D" vertical={false} />
                <XAxis dataKey="name" tick={{ fill: '#94A3B8', fontSize: 11 }} axisLine={{ stroke: '#1F293D' }} tickLine={false} />
                <YAxis domain={[0, 100]} tick={{ fill: '#94A3B8', fontSize: 11 }} axisLine={false} tickLine={false} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0E131F',
                    borderColor: '#2E3D59',
                    borderRadius: '6px',
                    fontSize: '12px',
                    color: '#F1F5F9',
                  }}
                />
                <Bar dataKey="readiness" name="Readiness Score" fill="#22D3EE" radius={[4, 4, 0, 0]} maxBarSize={48} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-5 bg-[#0E131F] border border-[#1F293D] rounded-lg p-5">
          <h2 className="text-sm font-semibold text-slate-100 mb-4">Confirmed vs. Unresolved Scope</h2>
          <div className="h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 8, right: 12, left: -16, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1F293D" vertical={false} />
                <XAxis dataKey="name" tick={{ fill: '#94A3B8', fontSize: 11 }} axisLine={{ stroke: '#1F293D' }} tickLine={false} />
                <YAxis tick={{ fill: '#94A3B8', fontSize: 11 }} axisLine={false} tickLine={false} allowDecimals={false} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0E131F',
                    borderColor: '#2E3D59',
                    borderRadius: '6px',
                    fontSize: '12px',
                    color: '#F1F5F9',
                  }}
                />
                <Bar dataKey="confirmed" name="Confirmed" fill="#10B981" stackId="a" maxBarSize={44} />
                <Bar dataKey="unresolved" name="Unresolved" fill="#F59E0B" stackId="a" radius={[4, 4, 0, 0]} maxBarSize={44} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Filterable Project Directory */}
      <div className="bg-[#0E131F] border border-[#1F293D] rounded-lg overflow-hidden">
        <div className="p-4 border-b border-[#1F293D] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-sm">
            <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search projects, category, or client..."
              className="w-full pl-9 pr-3 py-1.5 text-sm bg-[#07090F] border border-[#1F293D] rounded-md text-slate-100 placeholder:text-slate-500 focus:border-[#22D3EE]"
            />
          </div>
          <div className="flex items-center gap-1 p-1 bg-[#07090F] border border-[#1F293D] rounded-md self-start sm:self-auto">
            {(['all', 'demo', 'user'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setSourceFilter(tab)}
                className={`px-3 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                  sourceFilter === tab
                    ? 'bg-[#141B2B] text-slate-100'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {tab === 'all' ? 'All' : tab === 'demo' ? 'Demo Samples' : 'User Created'}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#1F293D] text-xs font-medium text-slate-400 bg-[#07090F]/60">
                <th className="py-3 px-4">Project</th>
                <th className="py-3 px-4">Origin</th>
                <th className="py-3 px-4 text-right">Reqs</th>
                <th className="py-3 px-4 text-right">Conflicts</th>
                <th className="py-3 px-4 text-right">Risks</th>
                <th className="py-3 px-4 text-right">Readiness</th>
                <th className="py-3 px-4 text-right">Version</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1F293D] text-sm">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-sm text-slate-400">
                    No matching projects found. Create a new project or reset filters.
                  </td>
                </tr>
              ) : (
                filtered.map(({ project, readiness }) => (
                  <tr
                    key={project.id}
                    className={`hover:bg-[#141B2B]/70 transition-colors ${
                      project.id === activeProjectId ? 'bg-[#141B2B]/40' : ''
                    }`}
                  >
                    <td className="py-3 px-4">
                      <button
                        type="button"
                        onClick={() => {
                          onSelectProject(project.id);
                          onNavigate('workspace');
                        }}
                        className="text-left group"
                      >
                        <div className="font-medium text-slate-100 group-hover:text-[#22D3EE] transition-colors">
                          {project.name}
                        </div>
                        <div className="text-xs text-slate-400">
                          {project.category} · {project.clientName || 'Client TBC'}
                        </div>
                      </button>
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-400 whitespace-nowrap">
                      {project.isDemo ? 'Demo sample' : 'User project'} · {project.analysisSource}
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-xs text-slate-200 tabular-nums">
                      {readiness.totalRequirements}
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-xs text-red-400 tabular-nums">
                      {readiness.conflictingCount}
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-xs text-rose-400 tabular-nums">
                      {readiness.openCriticalRisks}
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-xs font-semibold text-[#22D3EE] tabular-nums">
                      {readiness.overallScore}/100
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-xs text-slate-400 tabular-nums">
                      v{project.currentVersion}
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            onSelectProject(project.id);
                            onNavigate('workspace');
                          }}
                          className="px-2.5 py-1 text-xs font-medium text-[#22D3EE] hover:bg-[#22D3EE]/10 rounded whitespace-nowrap"
                        >
                          Open
                        </button>
                        <button
                          type="button"
                          onClick={() => onDuplicateProject(project.id)}
                          className="p-1.5 text-slate-400 hover:text-slate-200 rounded"
                          title="Duplicate project"
                          aria-label={`Duplicate ${project.name}`}
                        >
                          <Copy className="w-3.5 h-3.5" />
                        </button>
                        {projects.length > 1 && (
                          <button
                            type="button"
                            onClick={() => setPendingDelete(project)}
                            className="p-1.5 text-slate-400 hover:text-red-400 rounded"
                            title="Delete project"
                            aria-label={`Delete ${project.name}`}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        title="Delete Project"
        message={`Permanently remove "${pendingDelete?.name || ''}" and its version history from local browser storage?`}
        confirmLabel="Delete"
        destructive
        onCancel={() => setPendingDelete(null)}
        onConfirm={() => {
          if (pendingDelete) onDeleteProject(pendingDelete.id);
          setPendingDelete(null);
        }}
      />
    </div>
  );
}
