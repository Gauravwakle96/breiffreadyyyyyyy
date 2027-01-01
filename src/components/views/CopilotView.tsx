import React, { useState } from 'react';
import {
  Bot,
  Loader2,
  Send,
  Sparkles,
  Trash2,
  User,
} from 'lucide-react';
import type { CopilotMessage, Project } from '../../types/buildsignal';

const STARTER_PROMPTS = [
  'What requirements are still unclear?',
  'What should my team build first?',
  'Which requirements lack tests?',
  'What blocks release readiness?',
];

export function CopilotView({
  project,
  isBusy,
  geminiConfigured,
  onAsk,
  onClearHistory,
}: {
  project: Project;
  isBusy: boolean;
  geminiConfigured: boolean;
  onAsk: (question: string, mode: 'gemini' | 'local') => void;
  onClearHistory: () => void;
}) {
  const [input, setInput] = useState('');
  const [useLocalOnly, setUseLocalOnly] = useState(false);

  const history: CopilotMessage[] = project.copilotHistory || [];

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const q = input.trim();
    if (!q || isBusy) return;
    setInput('');
    onAsk(q, !geminiConfigured || useLocalOnly ? 'local' : 'gemini');
  }

  return (
    <div className="space-y-5 view-enter">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-[#0F0E0D]">
            Project-Scoped Assistant
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold text-[#0F0E0D] mt-1">
            Project Copilot
          </h1>
          <p className="text-sm text-[#4F4B45] mt-1">
            Answers strictly from <strong>{project.name}</strong>’s requirements, uploaded docs, tasks, evidence, and risks — citing exact IDs.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <label className="inline-flex items-center gap-2 text-xs text-[#4F4B45] bg-[#FFFFFF] border border-[#E6E2DA] rounded-xl px-3 py-2 cursor-pointer">
            <input
              type="checkbox"
              checked={!geminiConfigured || useLocalOnly}
              disabled={!geminiConfigured}
              onChange={(e) => setUseLocalOnly(e.target.checked)}
              className="accent-[#0F0E0D]"
            />
            Local Query Only
          </label>
          {history.length > 0 && (
            <button
              type="button"
              onClick={onClearHistory}
              className="btn-spring inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#4F4B45] bg-[#FFFFFF] border border-[#E6E2DA] rounded-xl hover:text-[#B91C1C]"
            >
              <Trash2 className="w-3.5 h-3.5" /> Clear
            </button>
          )}
        </div>
      </div>

      {/* Starter Prompt Chips */}
      <div className="flex flex-wrap gap-2">
        {STARTER_PROMPTS.map((prompt) => (
          <button
            key={prompt}
            type="button"
            disabled={isBusy}
            onClick={() => onAsk(prompt, !geminiConfigured || useLocalOnly ? 'local' : 'gemini')}
            className="btn-spring px-3 py-1.5 text-xs font-semibold bg-[#FDF2E4] border border-[#F0CAA1] text-[#9A3F0B] rounded-lg hover:bg-[#FEF08A] disabled:opacity-50"
          >
            {prompt}
          </button>
        ))}
      </div>

      {/* Conversation Surface */}
      <div className="bg-[#FFFFFF] border border-[#E6E2DA] rounded-2xl overflow-hidden flex flex-col min-h-[420px]">
        <div className="flex-1 p-5 space-y-4 overflow-y-auto max-h-[560px]">
          {history.length === 0 ? (
            <div className="text-center py-12">
              <div className="w-12 h-12 rounded-2xl bg-[#F2F0EB] border border-[#D4CEC4] flex items-center justify-center mx-auto mb-3 float-gentle">
                <Bot className="w-6 h-6 text-[#0F0E0D]" />
              </div>
              <p className="text-sm font-bold text-[#0F0E0D]">Ask anything about this project</p>
              <p className="text-xs text-[#767169] mt-1 max-w-md mx-auto">
                Copilot checks only your current project ({project.requirements.length} requirements, {project.documents?.length || 0} uploaded doc{project.documents?.length === 1 ? '' : 's'}).
              </p>
            </div>
          ) : (
            history.map((msg) => (
              <div
                key={msg.id}
                className={`flex gap-3 ${msg.role === 'user' ? 'justify-end' : 'justify-start'} check-pop`}
              >
                {msg.role === 'assistant' && (
                  <div className="w-8 h-8 rounded-xl bg-[#F2F0EB] border border-[#D4CEC4] flex items-center justify-center shrink-0">
                    {msg.source === 'gemini' ? (
                      <Sparkles className="w-4 h-4 text-[#0F0E0D]" />
                    ) : (
                      <Bot className="w-4 h-4 text-[#9A3F0B]" />
                    )}
                  </div>
                )}

                <div
                  className={`max-w-[82%] rounded-2xl px-4 py-3 text-sm leading-relaxed space-y-2 ${
                    msg.role === 'user'
                      ? 'bg-[#0F0E0D] text-white'
                      : 'bg-[#F7F6F3] border border-[#E6E2DA] text-[#0F0E0D]'
                  }`}
                >
                  {msg.role === 'assistant' && (
                    <div className="flex items-center gap-2 text-[10px] font-mono uppercase tracking-wide text-[#767169]">
                      <span
                        className={`px-1.5 py-0.5 rounded font-semibold ${
                          msg.source === 'gemini'
                            ? 'bg-[#F2F0EB] text-[#0F0E0D] border border-[#D4CEC4]'
                            : 'bg-[#FDF2E4] text-[#9A3F0B] border border-[#F0CAA1]'
                        }`}
                      >
                        {msg.source === 'gemini' ? 'Gemini Grounded' : 'Deterministic Local Query'}
                      </span>
                    </div>
                  )}

                  <p className="whitespace-pre-wrap">{msg.content}</p>

                  {msg.citedIds.length > 0 && (
                    <div className="pt-2 border-t border-[#E6E2DA] flex flex-wrap items-center gap-1.5">
                      <span className="text-[10px] font-semibold text-[#767169]">Cited:</span>
                      {msg.citedIds.map((id) => (
                        <span
                          key={id}
                          className="font-mono text-[10px] font-semibold px-1.5 py-0.5 rounded bg-[#FFFFFF] border border-[#D4CEC4] text-[#0F0E0D]"
                        >
                          {id}
                        </span>
                      ))}
                    </div>
                  )}

                  {msg.suggestedNextActions.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {msg.suggestedNextActions.map((act) => (
                        <button
                          key={act}
                          type="button"
                          onClick={() => setInput(act)}
                          className="text-[11px] px-2 py-0.5 rounded bg-[#FDF2E4]/80 border border-[#F0CAA1] text-[#9A3F0B] hover:bg-[#FEF08A]"
                        >
                          → {act}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {msg.role === 'user' && (
                  <div className="w-8 h-8 rounded-xl bg-[#FDF2E4] border border-[#F0CAA1] flex items-center justify-center shrink-0">
                    <User className="w-4 h-4 text-[#9A3F0B]" />
                  </div>
                )}
              </div>
            ))
          )}

          {isBusy && (
            <div className="flex items-center gap-2 text-xs text-[#0F0E0D] bg-[#F2F0EB] border border-[#D4CEC4] rounded-xl px-4 py-2.5 w-fit">
              <Loader2 className="w-4 h-4 animate-spin" />
              Checking project records...
            </div>
          )}
        </div>

        {/* Composer */}
        <form onSubmit={handleSubmit} className="p-3 bg-[#F7F6F3] border-t border-[#E6E2DA] flex gap-2">
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask about ambiguities, test gaps, tasks, risks, or release blockers..."
            className="flex-1 px-3.5 py-2.5 text-sm bg-[#FFFFFF] border border-[#E6E2DA] rounded-xl text-[#0F0E0D] placeholder:text-[#767169]/80 focus:border-[#0F0E0D] focus:outline-none"
          />
          <button
            type="submit"
            disabled={isBusy || !input.trim()}
            className="btn-spring inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-bold bg-[#0F0E0D] text-white rounded-xl hover:bg-[#232220] disabled:opacity-50"
          >
            <Send className="w-3.5 h-3.5" /> Ask
          </button>
        </form>
      </div>
    </div>
  );
}
