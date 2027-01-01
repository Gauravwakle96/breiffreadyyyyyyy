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
          <h1 className="text-2xl font-bold text-[#0F0E0D]">Command Dashboard</h1>
          <p className="text-sm text-[#767169] mt-1">
            Live metrics computed directly from persisted project state. Demo datasets are explicitly labeled.
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenNewProject}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium bg-[#0F0E0D] text-white rounded-md hover:bg-[#232220] transition-colors whitespace-nowrap shrink-0 self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          New Project
        </button>
      </div>

      {/* Real KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-6 gap-3">
        {[
          { label: 'Total Projects', value: projects.length, accent: 'text-[#0F0E0D]' },
          { label: 'Avg Readiness', value: `${metrics.avgReadiness}/100`, accent: 'text-[#0F0E0D]' },
          { label: 'Pending Decisions', value: metrics.totalPendingDecisions, accent: 'text-[#854D0E]' },
          { label: 'Critical Risks', value: metrics.totalCriticalRisks, accent: 'text-[#B91C1C]' },
          { label: 'Pending Changes', value: metrics.totalPendingChanges, accent: 'text-[#9A3F0B]' },
          { label: 'Testable Criteria', value: metrics.totalTestableCriteria, accent: 'text-[#0F0E0D]' },
        ].map((kpi) => (
          <div key={kpi.label} className="bg-[#FFFFFF] border border-[#E6E2DA] rounded-lg p-4">
            <p className="text-xs text-[#767169]">{kpi.label}</p>
            <p className={`mt-1.5 font-mono text-xl font-semibold tabular-nums ${kpi.accent}`}>
              {kpi.value}
            </p>
          </div>
        ))}
      </div>

      {/* Charts + Health Overview */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 bg-[#FFFFFF] border border-[#E6E2DA] rounded-lg p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-semibold text-[#0F0E0D]">Readiness Score by Project</h2>
            <span className="text-xs text-[#767169]">Deterministic 0–100 formula</span>
          </div>
          <div className="h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 8, right: 12, left: -16, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E6E2DA" vertical={false} />
                <XAxis dataKey="name" tick={{ fill: '#4F4B45', fontSize: 11 }} axisLine={{ stroke: '#E6E2DA' }} tickLine={false} />
                <YAxis domain={[0, 100]} tick={{ fill: '#4F4B45', fontSize: 11 }} axisLine={false} tickLine={false} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#FFFFFF',
                    borderColor: '#2E3D59',
                    borderRadius: '6px',
                    fontSize: '12px',
                    color: '#F1F5F9',
                  }}
                />
                <Bar dataKey="readiness" name="Readiness Score" fill="#0F0E0D" radius={[4, 4, 0, 0]} maxBarSize={48} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-5 bg-[#FFFFFF] border border-[#E6E2DA] rounded-lg p-5">
          <h2 className="text-sm font-semibold text-[#0F0E0D] mb-4">Confirmed vs. Unresolved Scope</h2>
          <div className="h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 8, right: 12, left: -16, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E6E2DA" vertical={false} />
                <XAxis dataKey="name" tick={{ fill: '#4F4B45', fontSize: 11 }} axisLine={{ stroke: '#E6E2DA' }} tickLine={false} />
                <YAxis tick={{ fill: '#4F4B45', fontSize: 11 }} axisLine={false} tickLine={false} allowDecimals={false} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#FFFFFF',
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
      <div className="bg-[#FFFFFF] border border-[#E6E2DA] rounded-lg overflow-hidden">
        <div className="p-4 border-b border-[#E6E2DA] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-sm">
            <Search className="w-4 h-4 text-[#767169] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search projects, category, or client..."
              className="w-full pl-9 pr-3 py-1.5 text-sm bg-[#F7F6F3] border border-[#E6E2DA] rounded-md text-[#0F0E0D] placeholder:text-[#767169] focus:border-[#0F0E0D]"
            />
          </div>
          <div className="flex items-center gap-1 p-1 bg-[#F7F6F3] border border-[#E6E2DA] rounded-md self-start sm:self-auto">
            {(['all', 'demo', 'user'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setSourceFilter(tab)}
                className={`px-3 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                  sourceFilter === tab
                    ? 'bg-[#F2F0EB] text-[#0F0E0D]'
                    : 'text-[#767169] hover:text-[#0F0E0D]'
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
              <tr className="border-b border-[#E6E2DA] text-xs font-medium text-[#767169] bg-[#F7F6F3]">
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
            <tbody className="divide-y divide-[#E6E2DA] text-sm">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-sm text-[#767169]">
                    No matching projects found. Create a new project or reset filters.
                  </td>
                </tr>
              ) : (
                filtered.map(({ project, readiness }) => (
                  <tr
                    key={project.id}
                    className={`hover:bg-[#F2F0EB] transition-colors ${
                      project.id === activeProjectId ? 'bg-[#F2F0EB]' : ''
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
                        <div className="font-medium text-[#0F0E0D] group-hover:text-[#0F0E0D] transition-colors">
                          {project.name}
                        </div>
                        <div className="text-xs text-[#767169]">
                          {project.category} · {project.clientName || 'Client TBC'}
                        </div>
                      </button>
                    </td>
                    <td className="py-3 px-4 text-xs text-[#767169] whitespace-nowrap">
                      {project.isDemo ? 'Demo sample' : 'User project'} · {project.analysisSource}
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-xs text-[#0F0E0D] tabular-nums">
                      {readiness.totalRequirements}
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-xs text-[#B91C1C] tabular-nums">
                      {readiness.conflictingCount}
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-xs text-[#B91C1C] tabular-nums">
                      {readiness.openCriticalRisks}
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-xs font-semibold text-[#0F0E0D] tabular-nums">
                      {readiness.overallScore}/100
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-xs text-[#767169] tabular-nums">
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
                          className="px-2.5 py-1 text-xs font-medium text-[#0F0E0D] hover:bg-[#F2F0EB] rounded whitespace-nowrap"
                        >
                          Open
                        </button>
                        <button
                          type="button"
                          onClick={() => onDuplicateProject(project.id)}
                          className="p-1.5 text-[#767169] hover:text-[#0F0E0D] rounded"
                          title="Duplicate project"
                          aria-label={`Duplicate ${project.name}`}
                        >
                          <Copy className="w-3.5 h-3.5" />
                        </button>
                        {projects.length > 1 && (
                          <button
                            type="button"
                            onClick={() => setPendingDelete(project)}
                            className="p-1.5 text-[#767169] hover:text-[#B91C1C] rounded"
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
