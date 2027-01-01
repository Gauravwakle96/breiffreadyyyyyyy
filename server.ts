import 'dotenv/config';
import express, { type Request, type Response, type NextFunction } from 'express';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI } from '@google/genai';
import { z } from 'zod';
import {
  AIAnalysisResponseSchema,
  AIBlueprintResponseSchema,
  AICriteriaResponseSchema,
  AIImpactResponseSchema,
  AIScenariosResponseSchema,
} from './src/types/buildsignal.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const MODEL = 'gemini-helium';
const MAX_REQUEST_CHARS = 16000;

function getAiClient(): GoogleGenAI | null {
  const key = process.env.GEMINI_API_KEY?.trim();
  if (!key || key === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey: key,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

/* ── Lightweight in-memory rate limiter for AI endpoints ── */
const rateBucket = new Map<string, number[]>();
const RATE_WINDOW_MS = 60_000;
const RATE_MAX_REQ = 25;

function aiRateLimit(req: Request, res: Response, next: NextFunction): void {
  const ip = req.ip || 'local';
  const now = Date.now();
  const recent = (rateBucket.get(ip) || []).filter((t) => now - t < RATE_WINDOW_MS);
  if (recent.length >= RATE_MAX_REQ) {
    res.status(429).json({
      error: 'Rate limit reached for AI requests. Please wait a minute and retry.',
      code: 'RATE_LIMITED',
    });
    return;
  }
  recent.push(now);
  rateBucket.set(ip, recent);
  next();
}

function safeParseJson(text: string): unknown {
  const trimmed = text.trim();
  try {
    return JSON.parse(trimmed);
  } catch {
    const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
    if (fenced?.[1]) {
      return JSON.parse(fenced[1].trim());
    }
    const startObj = trimmed.indexOf('{');
    const endObj = trimmed.lastIndexOf('}');
    if (startObj !== -1 && endObj > startObj) {
      return JSON.parse(trimmed.slice(startObj, endObj + 1));
    }
    throw new Error('Response did not contain valid JSON.');
  }
}

async function runStructuredGemini<T>(opts: {
  systemInstruction: string;
  input: string;
  jsonSchema: Record<string, unknown>;
  zodSchema: z.ZodType<T>;
}): Promise<T> {
  const ai = getAiClient();
  if (!ai) {
    const err = new Error(
      'GEMINI_API_KEY is not configured on the server. Use Deterministic Demo Mode or configure your key in Settings > Secrets.'
    ) as Error & { status?: number; code?: string };
    err.status = 503;
    err.code = 'KEY_MISSING';
    throw err;
  }

  let lastError: unknown = null;
  for (let attempt = 0; attempt < 2; attempt++) {
    const promptInput =
      attempt === 0
        ? opts.input
        : `${opts.input}\n\nCORRECTIVE NOTE: Your previous output failed schema validation (${String(
            lastError instanceof Error ? lastError.message : lastError
          )}). Return strictly valid JSON matching the requested schema with zero extra prose.`;

    const interaction = await ai.interactions.create({
      model: MODEL,
      system_instruction: opts.systemInstruction,
      input: promptInput,
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: opts.jsonSchema,
      },
    });

    const rawText = interaction.output_text?.trim() || '';
    if (!rawText) {
      lastError = new Error('Model returned an empty response.');
      continue;
    }

    try {
      const parsedJson = safeParseJson(rawText);
      const validated = opts.zodSchema.safeParse(parsedJson);
      if (validated.success) {
        return validated.data;
      }
      lastError = new Error(validated.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).slice(0, 3).join('; '));
    } catch (parseErr) {
      lastError = parseErr;
    }
  }

  const err = new Error(
    `Gemini response failed strict schema validation after retry: ${
      lastError instanceof Error ? lastError.message : 'Invalid JSON'
    }`
  ) as Error & { status?: number; code?: string };
  err.status = 502;
  err.code = 'SCHEMA_INVALID';
  throw err;
}

function handleAiError(res: Response, err: unknown): void {
  const anyErr = err as { status?: number; code?: string; message?: string };
  const rawMessage = anyErr?.message || 'Unexpected Gemini API error.';

  if (anyErr?.status === 503 && anyErr?.code === 'KEY_MISSING') {
    res.status(503).json({ error: rawMessage, code: 'KEY_MISSING' });
    return;
  }
  if (/API_KEY_INVALID|PERMISSION_DENIED|401|403/i.test(rawMessage)) {
    res.status(401).json({
      error: 'Gemini rejected the configured API key. Please check Settings > Secrets.',
      code: 'KEY_INVALID',
    });
    return;
  }
  if (/RESOURCE_EXHAUSTED|429/i.test(rawMessage)) {
    res.status(429).json({
      error: 'Gemini quota or rate limit exceeded. Wait briefly or switch to Deterministic Demo Mode.',
      code: 'RATE_LIMITED',
    });
    return;
  }
  const status = anyErr?.status && anyErr.status >= 400 && anyErr.status < 600 ? anyErr.status : 500;
  res.status(status).json({
    error: rawMessage.slice(0, 400),
    code: anyErr?.code || 'AI_ERROR',
  });
}

async function createServer() {
  const app = express();
  app.use(express.json({ limit: '512kb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({
      ok: true,
      geminiConfigured: Boolean(getAiClient()),
      model: MODEL,
    });
  });

  app.post('/api/ai/analyze', aiRateLimit, async (req: Request, res: Response) => {
    const bodySchema = z.object({
      projectName: z.string().min(1).max(160),
      originalRequest: z.string().min(10).max(MAX_REQUEST_CHARS),
    });
    const parsed = bodySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Provide a project name and request text (10–16,000 characters).', code: 'BAD_INPUT' });
      return;
    }

    try {
      const result = await runStructuredGemini({
        systemInstruction: [
          'You are BuildSignal, a strict software requirement analyst.',
          'NEVER convert missing information or assumptions into Confirmed requirements.',
          'For evidenceQuote, copy an EXACT verbatim substring from the provided originalRequest or return empty string "". NEVER paraphrase or invent quotes.',
          'Extract functional, non-functional, business, role, constraint, dependency, deliverable, deadline, exclusion, assumption, and missing items.',
          'Flag vague terms like modern, simple, fast, quickly, ASAP, scalable, many users, secure, limited, approximately.',
          'Explicitly classify contradictions as Conflicting and undecided items as Missing.',
        ].join(' '),
        input: `Project: ${parsed.data.projectName}\n\nOriginal Client Request (VERBATIM):\n"""\n${parsed.data.originalRequest}\n"""`,
        zodSchema: AIAnalysisResponseSchema,
        jsonSchema: {
          type: 'object',
          properties: {
            summary: { type: 'string' },
            requirements: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  title: { type: 'string' },
                  description: { type: 'string' },
                  category: {
                    type: 'string',
                    enum: ['functional', 'non-functional', 'business', 'role', 'constraint', 'dependency', 'deliverable', 'deadline', 'exclusion', 'assumption', 'missing'],
                  },
                  status: {
                    type: 'string',
                    enum: ['Confirmed', 'Needs Clarification', 'Missing', 'Conflicting', 'Assumed', 'Proposed'],
                  },
                  evidenceQuote: { type: 'string' },
                  confidence: { type: 'string', enum: ['High', 'Medium', 'Low'] },
                  ambiguityLevel: { type: 'string', enum: ['None', 'Low', 'Medium', 'High'] },
                  statusReason: { type: 'string' },
                  vagueTerms: { type: 'array', items: { type: 'string' } },
                },
                required: ['title', 'description', 'category', 'status', 'evidenceQuote', 'confidence', 'ambiguityLevel', 'statusReason', 'vagueTerms'],
              },
            },
            conflicts: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  title: { type: 'string' },
                  explanation: { type: 'string' },
                  quotes: { type: 'array', items: { type: 'string' } },
                },
                required: ['title', 'explanation', 'quotes'],
              },
            },
            clarificationQuestions: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  priority: { type: 'string', enum: ['Critical', 'High', 'Medium'] },
                  question: { type: 'string' },
                  reason: { type: 'string' },
                },
                required: ['priority', 'question', 'reason'],
              },
            },
          },
          required: ['summary', 'requirements', 'conflicts', 'clarificationQuestions'],
        },
      });
      res.json({ ...result, model: MODEL });
    } catch (err) {
      handleAiError(res, err);
    }
  });

  app.post('/api/ai/scenarios', aiRateLimit, async (req: Request, res: Response) => {
    const bodySchema = z.object({
      originalRequest: z.string().min(5).max(MAX_REQUEST_CHARS),
      requirement: z.object({
        id: z.string().max(40),
        title: z.string().max(200),
        description: z.string().max(800),
        evidenceQuote: z.string().max(500).optional(),
      }),
    });
    const parsed = bodySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid requirement payload for scenario generation.', code: 'BAD_INPUT' });
      return;
    }

    try {
      const result = await runStructuredGemini({
        systemInstruction:
          'Generate 2 to 3 distinct, concrete interpretations for an ambiguous requirement. Label technical implications carefully as planning estimates (never claim load tests were run). Each option must provide a measurable rewrittenRequirement.',
        input: `Original request:\n${parsed.data.originalRequest}\n\nTarget requirement (${parsed.data.requirement.id}):\nTitle: ${parsed.data.requirement.title}\nDescription: ${parsed.data.requirement.description}`,
        zodSchema: AIScenariosResponseSchema,
        jsonSchema: {
          type: 'object',
          properties: {
            domain: {
              type: 'string',
              enum: ['Performance', 'Authentication', 'Security', 'User Roles', 'Payments', 'Notifications', 'File Uploads', 'Data Retention', 'Scalability', 'Availability'],
            },
            ambiguousPhrase: { type: 'string' },
            whyAmbiguous: { type: 'string' },
            options: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  label: { type: 'string' },
                  summary: { type: 'string' },
                  technicalChanges: { type: 'array', items: { type: 'string' } },
                  infrastructure: { type: 'string' },
                  performanceTarget: { type: 'string' },
                  testingRequired: { type: 'string' },
                  complexityImpact: { type: 'string', enum: ['Low', 'Medium', 'High', 'Very High'] },
                  unverifiedAssumptions: { type: 'array', items: { type: 'string' } },
                  rewrittenRequirement: { type: 'string' },
                },
                required: ['label', 'summary', 'technicalChanges', 'infrastructure', 'performanceTarget', 'testingRequired', 'complexityImpact', 'unverifiedAssumptions', 'rewrittenRequirement'],
              },
            },
          },
          required: ['domain', 'ambiguousPhrase', 'whyAmbiguous', 'options'],
        },
      });
      res.json({ ...result, model: MODEL });
    } catch (err) {
      handleAiError(res, err);
    }
  });

  app.post('/api/ai/criteria', aiRateLimit, async (req: Request, res: Response) => {
    const bodySchema = z.object({
      originalRequest: z.string().min(5).max(MAX_REQUEST_CHARS),
      requirement: z.object({
        id: z.string().max(40),
        title: z.string().max(200),
        description: z.string().max(800),
        category: z.string().max(50),
        status: z.string().max(50),
      }),
    });
    const parsed = bodySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid requirement payload for acceptance criteria.', code: 'BAD_INPUT' });
      return;
    }

    try {
      const result = await runStructuredGemini({
        systemInstruction:
          'Generate measurable Given/When/Then acceptance criteria (include at least 1 Happy Path and 1 Negative or Edge Case). Use concrete observable verbs and numeric thresholds/HTTP status codes where appropriate. Never claim tests already passed.',
        input: `Requirement ${parsed.data.requirement.id} (${parsed.data.requirement.status}): ${parsed.data.requirement.title}\nDescription: ${parsed.data.requirement.description}`,
        zodSchema: AICriteriaResponseSchema,
        jsonSchema: {
          type: 'object',
          properties: {
            criteria: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  given: { type: 'string' },
                  when: { type: 'string' },
                  then: { type: 'string' },
                  expectedOutcome: { type: 'string' },
                  verificationMethod: { type: 'string' },
                  priority: { type: 'string', enum: ['Critical', 'High', 'Medium', 'Low'] },
                  caseType: { type: 'string', enum: ['Happy Path', 'Negative', 'Edge Case'] },
                },
                required: ['given', 'when', 'then', 'expectedOutcome', 'verificationMethod', 'priority', 'caseType'],
              },
            },
          },
          required: ['criteria'],
        },
      });
      res.json({ ...result, model: MODEL });
    } catch (err) {
      handleAiError(res, err);
    }
  });

  app.post('/api/ai/impact', aiRateLimit, async (req: Request, res: Response) => {
    const bodySchema = z.object({
      beforeText: z.string().max(1000),
      afterText: z.string().min(5).max(1000),
      targetTitle: z.string().max(200),
      relatedTitles: z.array(z.string().max(200)).max(25),
    });
    const parsed = bodySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid change proposal payload.', code: 'BAD_INPUT' });
      return;
    }

    try {
      const result = await runStructuredGemini({
        systemInstruction:
          'Classify a proposed software requirement change relative to the baseline and explain realistic downstream technical impact and unresolved decisions. Do not exaggerate or invent financial losses.',
        input: `Target: ${parsed.data.targetTitle}\nBefore: ${parsed.data.beforeText}\nAfter: ${parsed.data.afterText}\nRelated Requirements: ${parsed.data.relatedTitles.join(', ')}`,
        zodSchema: AIImpactResponseSchema,
        jsonSchema: {
          type: 'object',
          properties: {
            changeType: {
              type: 'string',
              enum: ['New Requirement', 'Modification', 'Removal', 'Contradiction', 'Clarification', 'Out of Scope'],
            },
            impactSummary: { type: 'string' },
            affectedAreas: { type: 'array', items: { type: 'string' } },
            unresolvedDecisions: { type: 'array', items: { type: 'string' } },
          },
          required: ['changeType', 'impactSummary', 'affectedAreas', 'unresolvedDecisions'],
        },
      });
      res.json({ ...result, model: MODEL });
    } catch (err) {
      handleAiError(res, err);
    }
  });

  app.post('/api/ai/blueprint', aiRateLimit, async (req: Request, res: Response) => {
    const bodySchema = z.object({
      name: z.string().min(1).max(160),
      category: z.string().max(80),
      description: z.string().max(1000),
      requirements: z
        .array(
          z.object({
            id: z.string().max(40),
            title: z.string().max(200),
            status: z.string().max(50),
            category: z.string().max(50),
            description: z.string().max(600),
          })
        )
        .min(1)
        .max(40),
    });
    const parsed = bodySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid blueprint generation request.', code: 'BAD_INPUT' });
      return;
    }

    try {
      const result = await runStructuredGemini({
        systemInstruction:
          'Generate a concise, structured project blueprint strictly separating confirmed requirements from proposed/unresolved decisions. Do NOT fabricate firm budgets or deadlines; prefix any suggested phase timelines with "Estimate:".',
        input: `Project: ${parsed.data.name} (${parsed.data.category})\nDescription: ${parsed.data.description}\n\nRequirements:\n${parsed.data.requirements
          .map((r) => `- ${r.id} [${r.status}/${r.category}] ${r.title}: ${r.description}`)
          .join('\n')}`,
        zodSchema: AIBlueprintResponseSchema,
        jsonSchema: {
          type: 'object',
          properties: {
            overview: { type: 'string' },
            businessObjective: { type: 'string' },
            userPersonas: { type: 'array', items: { type: 'string' } },
            userStories: { type: 'array', items: { type: 'string' } },
            confirmedScope: { type: 'array', items: { type: 'string' } },
            technicalConstraints: { type: 'array', items: { type: 'string' } },
            proposedDecisions: { type: 'array', items: { type: 'string' } },
            phases: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  phase: { type: 'string' },
                  title: { type: 'string' },
                  objective: { type: 'string' },
                  deliverables: { type: 'array', items: { type: 'string' } },
                  estimatedDurationLabel: { type: 'string' },
                },
                required: ['phase', 'title', 'objective', 'deliverables', 'estimatedDurationLabel'],
              },
            },
            milestones: { type: 'array', items: { type: 'string' } },
            outOfScope: { type: 'array', items: { type: 'string' } },
            outstandingQuestions: { type: 'array', items: { type: 'string' } },
          },
          required: ['overview', 'businessObjective', 'userPersonas', 'userStories', 'confirmedScope', 'technicalConstraints', 'proposedDecisions', 'phases', 'milestones', 'outOfScope', 'outstandingQuestions'],
        },
      });
      res.json({ ...result, model: MODEL });
    } catch (err) {
      handleAiError(res, err);
    }
  });

  // Mount Vite dev server or production static bundle
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`BuildSignal server listening on http://localhost:${PORT} (Gemini configured: ${Boolean(getAiClient())})`);
  });
}

createServer().catch((err) => {
  console.error('Failed to start BuildSignal server:', err);
  process.exit(1);
});
