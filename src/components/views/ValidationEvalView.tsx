import React, { useMemo, useState } from 'react';
import { CheckCircle2, Play, XCircle } from 'lucide-react';
import type { EvaluationResult, Project } from '../../types/buildsignal';
import { calculateReadiness, runProjectValidationChecks } from '../../engine/deterministic';
import { runEvaluationSuite } from '../../data/evaluation';

export function ValidationEvalView({ project }: { project: Project }) {
  const readiness = calculateReadiness(project);
  const validationChecks = useMemo(() => runProjectValidationChecks(project), [project]);
  const passedChecks = validationChecks.filter((c) => c.passed).length;
  const [evalResults, setEvalResults] = useState<EvaluationResult[] | null>(null);
  const [lastRunAt, setLastRunAt] = useState<string | null>(null);

  function handleRunSuite() {
    const res = runEvaluationSuite();
    setEvalResults(res);
    setLastRunAt(new Date().toLocaleTimeString());
  }

  const passedCount = evalResults ? evalResults.filter((r) => r.passed).length : 0;
  const falsePositivesTotal = evalResults
    ? evalResults.reduce((s, r) => s + r.falsePositives.length, 0)
    : 0;
  const falseNegativesTotal = evalResults
    ? evalResults.reduce((s, r) => s + r.falseNegatives.length, 0)
    : 0;

  return (
    <div className="space-y-6 view-enter">
      <div>
        <h1 className="text-2xl font-bold text-[#0F0E0D]">Validation & Evaluation Center</h1>
        <p className="text-sm text-[#767169] mt-1">
          Inspect the exact deterministic readiness formula for <span className="text-[#0F0E0D]">{project.name}</span>, automated 8-point project audit, and live 20-scenario regression dataset.
        </p>
      </div>

      {/* Transparent Formula Breakdown */}
      <section className="bg-[#FFFFFF] border border-[#E6E2DA] rounded-lg p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-[#0F0E0D]">Transparent Readiness Formula</h2>
            <p className="text-xs text-[#767169] mt-0.5">
              Calculated purely in code — AI never invents or inflates readiness scores.
            </p>
          </div>
          <span className="font-mono text-2xl font-bold text-[#0F0E0D] tabular-nums">
            {readiness.overallScore} / 100
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-5 gap-3">
          {readiness.formulaComponents.map((comp) => (
            <div key={comp.label} className="bg-[#F7F6F3] border border-[#E6E2DA] rounded-md p-3.5">
              <div className="flex items-center justify-between text-[11px] font-mono text-[#767169] tabular-nums">
                <span>Weight {comp.weight}%</span>
                <span className="text-[#0F0E0D]">+{comp.contribution}</span>
              </div>
              <p className="mt-1.5 text-xs font-semibold text-[#0F0E0D]">{comp.label}</p>
              <div className="mt-2 h-1.5 w-full bg-[#F2F0EB] rounded overflow-hidden">
                <div
                  className="h-full bg-[#0F0E0D] transition-all"
                  style={{ width: `${Math.min(100, comp.rawPct)}%` }}
                />
              </div>
              <p className="mt-1.5 text-[11px] text-[#767169]">{comp.detail}</p>
            </div>
          ))}
        </div>

        {/* Blockers preventing Build-Ready sign-off */}
        <div className="pt-3 border-t border-[#E6E2DA]">
          <h3 className="text-xs font-semibold text-[#0F0E0D] mb-2">
            Blockers Preventing “Build Ready” Sign-Off ({readiness.blockers.length})
          </h3>
          {readiness.blockers.length === 0 ? (
            <p className="text-xs text-[#0F0E0D]">
              No structural blockers remain. Execute tests in staging and record verified results before final delivery.
            </p>
          ) : (
            <ul className="space-y-1.5 text-xs text-[#854D0E] list-disc list-inside">
              {readiness.blockers.map((b, i) => (
                <li key={i}>{b}</li>
              ))}
            </ul>
          )}
        </div>
      </section>

      {/* Automated 8-Check Deterministic Project Validation Audit */}
      <section className="bg-[#FFFFFF] border border-[#E6E2DA] rounded-lg overflow-hidden">
        <div className="p-5 border-b border-[#E6E2DA] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-[#0F0E0D]">Automated Project Validation Checks</h2>
            <p className="text-xs text-[#767169] mt-0.5">
              Live checks including DFS circular dependency detection, unverified quotes, and testability gates.
            </p>
          </div>
          <span className="font-mono text-xs text-[#0F0E0D] tabular-nums">
            {passedChecks}/{validationChecks.length} checks passing
          </span>
        </div>
        <div className="divide-y divide-[#E6E2DA]">
          {validationChecks.map((chk) => (
            <div key={chk.id} className="p-4 flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs">
              <div className="space-y-1 flex-1">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-[#767169]">{chk.id}</span>
                  <span className="font-semibold text-[#0F0E0D]">{chk.label}</span>
                </div>
                <p className="text-[#4F4B45]">{chk.summary}</p>
                <p className="text-[#767169]">
                  Evidence: <span className="font-mono text-[#4F4B45]">{chk.evidence}</span>
                </p>
                {!chk.passed && <p className="text-[#854D0E]">Suggested fix: {chk.suggestedFix}</p>}
              </div>
              <div className="shrink-0">
                {chk.passed ? (
                  <span className="inline-flex items-center gap-1 text-[#0F0E0D] font-medium">
                    <CheckCircle2 className="w-4 h-4" /> Pass
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-[#B91C1C] font-medium">
                    <XCircle className="w-4 h-4" /> Fail
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Live 26-Scenario Regression Evaluation Runner */}
      <section className="bg-[#FFFFFF] border border-[#E6E2DA] rounded-lg overflow-hidden">
        <div className="p-5 border-b border-[#E6E2DA] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-sm font-semibold text-[#0F0E0D]">
              Deterministic Regression Evaluation Suite (26 Scenarios)
            </h2>
            <p className="text-xs text-[#767169] mt-0.5">
              Tests vagueness flagging, Hinglish phrasing, PII Shield boundaries, conflict detection, quote hallucination rejection, duplicate detection, and testability scoring live in your browser.
            </p>
          </div>
          <button
            type="button"
            onClick={handleRunSuite}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium bg-[#0F0E0D] text-white rounded-md hover:bg-[#232220] whitespace-nowrap shrink-0 self-start sm:self-auto"
          >
            <Play className="w-3.5 h-3.5" />
            {evalResults ? 'Re-Run All 26 Cases' : 'Run Evaluation Suite'}
          </button>
        </div>

        {!evalResults ? (
          <div className="p-10 text-center text-xs text-[#767169]">
            Click “Run Evaluation Suite” to execute all 26 deterministic regression scenarios and inspect live results.
          </div>
        ) : (
          <>
            <div className="px-5 py-3 bg-[#F7F6F3] border-b border-[#E6E2DA] flex flex-wrap items-center gap-5 text-xs font-mono tabular-nums">
              <span className="text-[#0F0E0D]">Passed: {passedCount}/{evalResults.length}</span>
              <span className="text-[#767169]">False Positives: {falsePositivesTotal}</span>
              <span className="text-[#767169]">False Negatives: {falseNegativesTotal}</span>
              <span className="text-[#767169]">Executed at {lastRunAt}</span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[#E6E2DA] text-[#767169] bg-[#F7F6F3]">
                    <th className="py-2.5 px-4">ID</th>
                    <th className="py-2.5 px-4">Category</th>
                    <th className="py-2.5 px-4">Scenario</th>
                    <th className="py-2.5 px-4">Expected</th>
                    <th className="py-2.5 px-4">Actual</th>
                    <th className="py-2.5 px-4 text-right">Result</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E6E2DA]">
                  {evalResults.map((res) => (
                    <tr key={res.caseId} className="hover:bg-[#F2F0EB]">
                      <td className="py-2.5 px-4 font-mono text-[#767169] tabular-nums whitespace-nowrap">{res.caseId}</td>
                      <td className="py-2.5 px-4 text-[#4F4B45] whitespace-nowrap">{res.category}</td>
                      <td className="py-2.5 px-4 text-[#0F0E0D]">{res.title}</td>
                      <td className="py-2.5 px-4 text-[#767169]">{res.expectedSummary}</td>
                      <td className="py-2.5 px-4 text-[#4F4B45]">{res.actualSummary}</td>
                      <td className="py-2.5 px-4 text-right whitespace-nowrap">
                        {res.passed ? (
                          <span className="inline-flex items-center gap-1 text-[#0F0E0D] font-medium">
                            <CheckCircle2 className="w-3.5 h-3.5" /> Pass
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[#B91C1C] font-medium">
                            <XCircle className="w-3.5 h-3.5" /> Fail
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
