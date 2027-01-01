import 'dotenv/config';
import express, { type Request, type Response, type NextFunction } from 'express';
import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI } from '@google/genai';
import multer from 'multer';
import { z } from 'zod';
import {
  AIAnalysisResponseSchema,
  AIArchitectureResponseSchema,
  AIAssistantResponseSchema,
  AIBlueprintResponseSchema,
  AIBlueprintSectionResponseSchema,
  AICriteriaResponseSchema,
  AIDomainIntelResponseSchema,
  AIImpactResponseSchema,
  AIScenariosResponseSchema,
  type AiUsageSnapshot,
} from './src/types/buildsignal.ts';
import {
  MAX_UPLOAD_BYTES,
  parseUploadedDocumentBuffer,
} from './server/contextEngine.ts';
import {
  addPublicReviewComment,
  authenticateUser,
  deleteProjectForOwner,
  getPublicReviewProject,
  getUserBySessionToken,
  listProjectsForOwner,
  recordPublicReviewDecision,
  registerUser,
  revokeSessionToken,
  upsertProjectForOwner,
  type PublicUser,
} from './server/authStore.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const ALLOWED_MODELS = ['gemini-helium', 'gemini-3.5-flash-lite'] as const;
type AllowedModel = (typeof ALLOWED_MODELS)[number];
const MAX_REQUEST_CHARS = 16000;

/* ── Server-side AI Usage & Config Tracker (in-memory, zero secrets) ── */
const aiConfig: {
  activeModel: AllowedModel;
  usageLimitPerHour: number;
} = {
  activeModel: 'gemini-3.5-flash-lite',
  usageLimitPerHour: 120,
};

const aiUsage = {
  requestTimestamps: [] as number[],
  totalRequests: 0,
  estimatedInputChars: 0,
  estimatedOutputChars: 0,
  recentErrors: [] as AiUsageSnapshot['recentErrors'],
};

function getUsageSnapshot(): AiUsageSnapshot {
  const now = Date.now();
  const oneHourAgo = now - 3_600_000;
  aiUsage.requestTimestamps = aiUsage.requestTimestamps.filter((t) => t > oneHourAgo);
  const estimatedTotalTokens = Math.round((aiUsage.estimatedInputChars + aiUsage.estimatedOutputChars) / 4);
  return {
    geminiConfigured: Boolean(getAiClient()),
    activeModel: aiConfig.activeModel,
    allowedModels: [...ALLOWED_MODELS],
    usageLimitPerHour: aiConfig.usageLimitPerHour,
    requestsLastHour: aiUsage.requestTimestamps.length,
    totalRequests: aiUsage.totalRequests,
    estimatedInputChars: aiUsage.estimatedInputChars,
    estimatedOutputChars: aiUsage.estimatedOutputChars,
    estimatedTotalTokens,
    recentErrors: aiUsage.recentErrors.slice(0, 12),
  };
}

function recordAiError(endpoint: string, code: string, message: string): void {
  const safeMsg = message.replace(/AIza[0-9A-Za-z_-]{10,}/g, '[redacted]').slice(0, 220);
  aiUsage.recentErrors.unshift({
    timestamp: new Date().toISOString(),
    endpoint,
    code,
    message: safeMsg,
  });
  if (aiUsage.recentErrors.length > 20) {
    aiUsage.recentErrors.length = 20;
  }
}

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_UPLOAD_BYTES, files: 1 },
});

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
  endpoint: string;
  systemInstruction: string;
  input: string;
  jsonSchema: Record<string, unknown>;
  zodSchema: z.ZodType<T>;
}): Promise<{ data: T; model: AllowedModel }> {
  const ai = getAiClient();
  if (!ai) {
    recordAiError(opts.endpoint, 'KEY_MISSING', 'GEMINI_API_KEY is not configured on the server.');
    const err = new Error(
      'GEMINI_API_KEY is not configured on the server. Use Deterministic Demo Mode or configure your key in Settings > Secrets.'
    ) as Error & { status?: number; code?: string };
    err.status = 503;
    err.code = 'KEY_MISSING';
    throw err;
  }

  const now = Date.now();
  aiUsage.requestTimestamps = aiUsage.requestTimestamps.filter((t) => t > now - 3_600_000);
  if (aiUsage.requestTimestamps.length >= aiConfig.usageLimitPerHour) {
    recordAiError(opts.endpoint, 'HOURLY_CAP_REACHED', `Hourly cap (${aiConfig.usageLimitPerHour}) reached.`);
    const err = new Error(
      `Configured hourly AI cap (${aiConfig.usageLimitPerHour} requests/hr) reached. Adjust the cap in Settings or wait.`
    ) as Error & { status?: number; code?: string };
    err.status = 429;
    err.code = 'HOURLY_CAP_REACHED';
    throw err;
  }

  const selectedModel = aiConfig.activeModel;
  let lastError: unknown = null;
  for (let attempt = 0; attempt < 2; attempt++) {
    const promptInput =
      attempt === 0
        ? opts.input
        : `${opts.input}\n\nCORRECTIVE NOTE: Your previous output failed schema validation (${String(
            lastError instanceof Error ? lastError.message : lastError
          )}). Return strictly valid JSON matching the requested schema with zero extra prose.`;

    aiUsage.requestTimestamps.push(Date.now());
    aiUsage.totalRequests += 1;
    aiUsage.estimatedInputChars += opts.systemInstruction.length + promptInput.length;

    const AI_ATTEMPT_TIMEOUT_MS = 90_000;
    let timeoutHandle: ReturnType<typeof setTimeout> | undefined;
    let interaction;
    try {
      interaction = await Promise.race([
        ai.interactions.create({
          model: selectedModel,
          system_instruction: opts.systemInstruction,
          input: promptInput,
          store: false,
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: opts.jsonSchema,
          },
        }),
        new Promise<never>((_, reject) => {
          timeoutHandle = setTimeout(() => {
            const timeoutErr = new Error(
              `Gemini (${selectedModel}) took longer than ${AI_ATTEMPT_TIMEOUT_MS / 1000}s to respond. Retry or switch to gemini-3.5-flash-lite.`
            ) as Error & { status?: number; code?: string };
            timeoutErr.status = 504;
            timeoutErr.code = 'TIMEOUT';
            reject(timeoutErr);
          }, AI_ATTEMPT_TIMEOUT_MS);
        }),
      ]);
    } catch (callErr) {
      const anyCallErr = callErr as { code?: string };
      if (anyCallErr?.code === 'TIMEOUT') {
        recordAiError(opts.endpoint, 'TIMEOUT', `Timed out after ${AI_ATTEMPT_TIMEOUT_MS / 1000}s on ${selectedModel}.`);
      }
      throw callErr;
    } finally {
      if (timeoutHandle) clearTimeout(timeoutHandle);
    }

    const rawText = interaction.output_text?.trim() || '';
    aiUsage.estimatedOutputChars += rawText.length;
    if (!rawText) {
      lastError = new Error('Model returned an empty response.');
      continue;
    }

    try {
      const parsedJson = safeParseJson(rawText);
      const validated = opts.zodSchema.safeParse(parsedJson);
      if (validated.success) {
        return { data: validated.data, model: selectedModel };
      }
      lastError = new Error(validated.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).slice(0, 3).join('; '));
    } catch (parseErr) {
      lastError = parseErr;
    }
  }

  recordAiError(
    opts.endpoint,
    'SCHEMA_INVALID',
    lastError instanceof Error ? lastError.message : 'Invalid JSON'
  );
  const err = new Error(
    `Gemini response failed strict schema validation after retry: ${
      lastError instanceof Error ? lastError.message : 'Invalid JSON'
    }`
  ) as Error & { status?: number; code?: string };
  err.status = 502;
  err.code = 'SCHEMA_INVALID';
  throw err;
}

function handleAiError(res: Response, err: unknown, endpoint = '/api/ai'): void {
  const anyErr = err as { status?: number; code?: string; message?: string };
  const rawMessage = anyErr?.message || 'Unexpected Gemini API error.';

  if (anyErr?.status === 503 && anyErr?.code === 'KEY_MISSING') {
    res.status(503).json({ error: rawMessage, code: 'KEY_MISSING' });
    return;
  }
  if (/API_KEY_INVALID|PERMISSION_DENIED|401|403/i.test(rawMessage)) {
    recordAiError(endpoint, 'KEY_INVALID', 'Gemini rejected the configured API key.');
    res.status(401).json({
      error: 'Gemini rejected the configured API key. Please check Settings > Secrets.',
      code: 'KEY_INVALID',
    });
    return;
  }
  if (/RESOURCE_EXHAUSTED|429/i.test(rawMessage)) {
    recordAiError(endpoint, 'RATE_LIMITED', rawMessage);
    res.status(429).json({
      error: 'Gemini quota or rate limit exceeded. Wait briefly or switch to Deterministic Demo Mode.',
      code: 'RATE_LIMITED',
    });
    return;
  }
  if (anyErr?.code !== 'SCHEMA_INVALID' && anyErr?.code !== 'HOURLY_CAP_REACHED' && anyErr?.code !== 'TIMEOUT') {
    recordAiError(endpoint, anyErr?.code || 'AI_ERROR', rawMessage);
  }
  const status = anyErr?.status && anyErr.status >= 400 && anyErr.status < 600 ? anyErr.status : 500;
  res.status(status).json({
    error: rawMessage.slice(0, 400),
    code: anyErr?.code || 'AI_ERROR',
  });
}

const authRateBucket = new Map<string, number[]>();
const AUTH_RATE_MAX_REQ = 30;

function authRateLimit(req: Request, res: Response, next: NextFunction): void {
  const ip = req.ip || 'local';
  const now = Date.now();
  const recent = (authRateBucket.get(ip) || []).filter((t) => now - t < RATE_WINDOW_MS);
  if (recent.length >= AUTH_RATE_MAX_REQ) {
    res.status(429).json({
      error: 'Too many authentication attempts. Please wait a minute and try again.',
      code: 'RATE_LIMITED',
    });
    return;
  }
  recent.push(now);
  authRateBucket.set(ip, recent);
  next();
}

interface AuthedRequest extends Request {
  authUser?: PublicUser;
  authToken?: string;
}

function parseCookies(req: Request): Record<string, string> {
  const header = req.headers.cookie;
  if (!header) return {};
  const out: Record<string, string> = {};
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    out[k] = decodeURIComponent(v);
  }
  return out;
}

function setSessionCookie(req: Request, res: Response, token: string): void {
  const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
  const attrs = [
    `bs_session=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    `Max-Age=${12 * 3600}`,
    ...(isHttps ? ['Secure', 'SameSite=None', 'Partitioned'] : ['SameSite=Lax']),
  ];
  res.setHeader('Set-Cookie', attrs.join('; '));
}

function clearSessionCookie(req: Request, res: Response): void {
  const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
  const attrs = [
    'bs_session=',
    'Path=/',
    'HttpOnly',
    'Max-Age=0',
    ...(isHttps ? ['Secure', 'SameSite=None', 'Partitioned'] : ['SameSite=Lax']),
  ];
  res.setHeader('Set-Cookie', attrs.join('; '));
}

function isSameOriginForCookieMutation(req: Request): boolean {
  const origin = req.headers.origin;
  if (!origin) return true;
  const host = (req.headers['x-forwarded-host'] || req.headers.host || '').toString().split(',')[0].trim();
  if (!host) return false;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

function extractSessionToken(req: Request): { token?: string; viaCookie: boolean } {
  const header = req.headers.authorization;
  if (header && header.startsWith('Bearer ')) {
    const token = header.slice('Bearer '.length).trim();
    if (token.length >= 16) return { token, viaCookie: false };
  }
  const cookieToken = parseCookies(req).bs_session;
  if (cookieToken && cookieToken.length >= 16) {
    return { token: cookieToken, viaCookie: true };
  }
  return { viaCookie: false };
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  const { token, viaCookie } = extractSessionToken(req);
  if (viaCookie && ['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method) && !isSameOriginForCookieMutation(req)) {
    res.status(403).json({ error: 'Cross-origin request rejected.', code: 'CSRF_REJECTED' });
    return;
  }
  const user = getUserBySessionToken(token);
  if (!user || !token) {
    res.status(401).json({ error: 'Authentication required. Please sign in.', code: 'UNAUTHORIZED' });
    return;
  }
  req.authUser = user;
  req.authToken = token;
  next();
}

async function createServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '4mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({
      ok: true,
      geminiConfigured: Boolean(getAiClient()),
      model: aiConfig.activeModel,
      persistenceMode: 'server-json-store',
    });
  });

  /* ── AI Usage & Config Routes (no API key exposure or key input!) ── */
  app.get('/api/ai/usage', (_req: Request, res: Response) => {
    res.json(getUsageSnapshot());
  });

  app.patch('/api/ai/config', requireAuth, (req: Request, res: Response) => {
    const schema = z.object({
      activeModel: z.enum(ALLOWED_MODELS).optional(),
      usageLimitPerHour: z.number().int().min(10).max(500).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid AI configuration values.', code: 'BAD_INPUT' });
      return;
    }
    if (parsed.data.activeModel) {
      aiConfig.activeModel = parsed.data.activeModel;
    }
    if (parsed.data.usageLimitPerHour !== undefined) {
      aiConfig.usageLimitPerHour = parsed.data.usageLimitPerHour;
    }
    res.json(getUsageSnapshot());
  });

  /* ── Real Document Parsing Route (TXT, MD, CSV, PDF, DOCX) ── */
  app.post('/api/documents/parse', aiRateLimit, (req: Request, res: Response) => {
    upload.single('file')(req, res, async (uploadErr: unknown) => {
      if (uploadErr) {
        const msg = uploadErr instanceof Error ? uploadErr.message : 'Upload failed.';
        res.status(400).json({ error: msg, code: 'UPLOAD_ERROR' });
        return;
      }
      if (!req.file) {
        res.status(400).json({ error: 'Attach a TXT, MD, CSV, PDF, or DOCX file under the "file" field.', code: 'MISSING_FILE' });
        return;
      }
      const parsed = await parseUploadedDocumentBuffer({
        originalname: req.file.originalname,
        mimetype: req.file.mimetype,
        buffer: req.file.buffer,
      });
      if ('error' in parsed) {
        res.status(parsed.status).json({ error: parsed.error, code: parsed.code });
        return;
      }
      res.status(201).json({ document: parsed.document });
    });
  });

  /* ── Account Auth Routes (scrypt + random salt + persisted hashed sessions + HttpOnly cookie) ── */

  app.post('/api/auth/register', authRateLimit, (req: Request, res: Response) => {
    const schema = z.object({
      email: z.string().trim().email().max(180),
      displayName: z.string().trim().min(2).max(80),
      password: z.string().min(8).max(128),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'Provide a valid email, display name (2+ chars), and password (8+ chars).',
        code: 'BAD_INPUT',
      });
      return;
    }
    const result = registerUser(parsed.data);
    if ('error' in result) {
      res.status(result.status).json({ error: result.error, code: 'AUTH_ERROR' });
      return;
    }
    setSessionCookie(req, res, result.token);
    res.status(201).json(result);
  });

  app.post('/api/auth/login', authRateLimit, (req: Request, res: Response) => {
    const schema = z.object({
      email: z.string().trim().email().max(180),
      password: z.string().min(1).max(128),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Provide a valid email and password.', code: 'BAD_INPUT' });
      return;
    }
    const result = authenticateUser(parsed.data);
    if ('error' in result) {
      res.status(result.status).json({ error: result.error, code: 'AUTH_ERROR' });
      return;
    }
    setSessionCookie(req, res, result.token);
    res.json(result);
  });

  app.get('/api/auth/me', requireAuth, (req: AuthedRequest, res: Response) => {
    res.json({ user: req.authUser });
  });

  app.post('/api/auth/logout', requireAuth, (req: AuthedRequest, res: Response) => {
    if (req.authToken) {
      revokeSessionToken(req.authToken);
    }
    clearSessionCookie(req, res);
    res.json({ ok: true });
  });

  /* ── Owner-Scoped Project Persistence Routes ── */

  const projectIdSchema = z.string().trim().min(3).max(100).regex(/^[a-zA-Z0-9_-]+$/);

  app.get('/api/projects', requireAuth, (req: AuthedRequest, res: Response) => {
    const projects = listProjectsForOwner(req.authUser!.id);
    res.json({ projects });
  });

  app.put('/api/projects/:id', requireAuth, (req: AuthedRequest, res: Response) => {
    const idCheck = projectIdSchema.safeParse(req.params.id);
    if (!idCheck.success) {
      res.status(400).json({ error: 'Invalid project identifier.', code: 'BAD_INPUT' });
      return;
    }
    const payload = req.body?.project;
    const envelopeSchema = z.object({
      id: z.string().min(3).max(100),
      name: z.string().min(1).max(160),
      originalRequest: z.string().max(MAX_REQUEST_CHARS),
      reviewToken: z.string().min(4).max(120),
      requirements: z.array(z.any()),
      scenarioGroups: z.array(z.any()),
      acceptanceCriteria: z.array(z.any()),
      risks: z.array(z.any()),
      dependencies: z.array(z.any()),
      changeProposals: z.array(z.any()),
      decisions: z.array(z.any()),
      comments: z.array(z.any()),
      versions: z.array(z.any()),
    });
    const parsed = envelopeSchema.safeParse(payload);
    if (!parsed.success || parsed.data.id !== idCheck.data) {
      res.status(400).json({ error: 'Project payload is invalid or ID does not match route.', code: 'BAD_INPUT' });
      return;
    }
    const result = upsertProjectForOwner(req.authUser!.id, payload);
    if ('error' in result) {
      res.status(result.status).json({ error: result.error, code: 'FORBIDDEN' });
      return;
    }
    res.json({ project: result.project });
  });

  app.delete('/api/projects/:id', requireAuth, (req: AuthedRequest, res: Response) => {
    const idCheck = projectIdSchema.safeParse(req.params.id);
    if (!idCheck.success) {
      res.status(400).json({ error: 'Invalid project identifier.', code: 'BAD_INPUT' });
      return;
    }
    const result = deleteProjectForOwner(req.authUser!.id, idCheck.data);
    if ('error' in result) {
      res.status(result.status).json({ error: result.error, code: 'PROJECT_ERROR' });
      return;
    }
    res.json({ ok: true });
  });

  /* ── Sanitized Public Client Review Routes (opaque review token only) ── */

  const tokenSchema = z.string().trim().min(6).max(120).regex(/^[a-zA-Z0-9_-]+$/);

  app.get('/api/public/review/:token', (req: Request, res: Response) => {
    const tok = tokenSchema.safeParse(req.params.token);
    if (!tok.success) {
      res.status(400).json({ error: 'Invalid review token format.', code: 'BAD_INPUT' });
      return;
    }
    const project = getPublicReviewProject(tok.data);
    if (!project) {
      res.status(404).json({ error: 'Review link not found on server.', code: 'NOT_FOUND' });
      return;
    }
    res.json({ project });
  });

  app.post('/api/public/review/:token/comment', authRateLimit, (req: Request, res: Response) => {
    const tok = tokenSchema.safeParse(req.params.token);
    const bodySchema = z.object({
      authorName: z.string().trim().min(1).max(80),
      message: z.string().trim().min(2).max(1000),
      relatedRequirementId: z.string().trim().max(40).optional(),
    });
    const parsed = bodySchema.safeParse(req.body);
    if (!tok.success || !parsed.success) {
      res.status(400).json({ error: 'Provide your name and comment message.', code: 'BAD_INPUT' });
      return;
    }
    const comment = addPublicReviewComment(tok.data, parsed.data);
    if (!comment) {
      res.status(404).json({ error: 'Review link not found on server.', code: 'NOT_FOUND' });
      return;
    }
    res.status(201).json({ comment });
  });

  app.post('/api/public/review/:token/decision', authRateLimit, (req: Request, res: Response) => {
    const tok = tokenSchema.safeParse(req.params.token);
    const bodySchema = z.object({
      reqId: z.string().trim().min(2).max(40),
      approval: z.enum(['Pending', 'Approved', 'Rejected', 'Clarification Requested']),
    });
    const parsed = bodySchema.safeParse(req.body);
    if (!tok.success || !parsed.success) {
      res.status(400).json({ error: 'Invalid approval decision payload.', code: 'BAD_INPUT' });
      return;
    }
    const requirement = recordPublicReviewDecision(tok.data, parsed.data.reqId, parsed.data.approval);
    if (!requirement) {
      res.status(404).json({ error: 'Review link or requirement not found.', code: 'NOT_FOUND' });
      return;
    }
    res.json({ requirement });
  });

  app.post('/api/ai/analyze', aiRateLimit, async (req: Request, res: Response) => {
    const bodySchema = z.object({
      projectName: z.string().min(1).max(160),
      originalRequest: z.string().min(10).max(MAX_REQUEST_CHARS),
      projectContext: z.string().max(12000).optional(),
    });
    const parsed = bodySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Provide a project name and request text (10–16,000 characters).', code: 'BAD_INPUT' });
      return;
    }

    try {
      const { data: result, model } = await runStructuredGemini({
        endpoint: '/api/ai/analyze',
        systemInstruction: [
          'You are BuildSignal, a strict universal software requirement analyst for ANY industry.',
          'NEVER convert missing information or assumptions into Confirmed requirements.',
          'For evidenceQuote, copy an EXACT verbatim substring from the provided originalRequest (or uploaded document context) or return empty string "". NEVER paraphrase or invent quotes.',
          'Extract functional, non-functional, business, role, constraint, dependency, deliverable, deadline, exclusion, assumption, and missing items.',
          'Flag vague terms like modern, simple, fast, quickly, ASAP, scalable, many users, secure, limited, approximately.',
          'Explicitly classify contradictions as Conflicting and undecided items as Missing.',
        ].join(' '),
        input: [
          `Project: ${parsed.data.projectName}`,
          parsed.data.projectContext ? `\nProject Context & Uploaded Excerpts:\n${parsed.data.projectContext}` : '',
          `\nOriginal Client Request (VERBATIM):\n"""\n${parsed.data.originalRequest}\n"""`,
        ]
          .filter(Boolean)
          .join('\n'),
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
      res.json({ ...result, model });
    } catch (err) {
      handleAiError(res, err, '/api/ai/analyze');
    }
  });

  app.post('/api/ai/domain', aiRateLimit, async (req: Request, res: Response) => {
    const bodySchema = z.object({
      projectName: z.string().min(1).max(160),
      description: z.string().max(1500),
      originalRequest: z.string().min(5).max(MAX_REQUEST_CHARS),
      projectContext: z.string().max(10000).optional(),
      userCorrectedDomain: z.string().max(180).optional(),
    });
    const parsed = bodySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Provide project details to infer domain intelligence.', code: 'BAD_INPUT' });
      return;
    }

    try {
      const { data: result, model } = await runStructuredGemini({
        endpoint: '/api/ai/domain',
        systemInstruction:
          'You are BuildSignal Dynamic Domain Intelligence. Classify ANY customer project dynamically across any industry (never restrict to predefined templates). If userCorrectedDomain is provided, respect it as authoritative and tailor stakeholders, roles, workflows, risks, and technical recommendations to that domain.',
        input: [
          `Project: ${parsed.data.projectName}`,
          `Summary: ${parsed.data.description}`,
          parsed.data.userCorrectedDomain ? `USER-CORRECTED DOMAIN (AUTHORITATIVE): ${parsed.data.userCorrectedDomain}` : '',
          parsed.data.projectContext ? `Context:\n${parsed.data.projectContext}` : '',
          `Original Request:\n${parsed.data.originalRequest}`,
        ]
          .filter(Boolean)
          .join('\n\n'),
        zodSchema: AIDomainIntelResponseSchema,
        jsonSchema: {
          type: 'object',
          properties: {
            industry: { type: 'string' },
            domain: { type: 'string' },
            projectCategory: { type: 'string' },
            stakeholders: { type: 'array', items: { type: 'string' } },
            userRoles: { type: 'array', items: { type: 'string' } },
            businessObjectives: { type: 'array', items: { type: 'string' } },
            operationalConstraints: { type: 'array', items: { type: 'string' } },
            likelyWorkflows: { type: 'array', items: { type: 'string' } },
            domainRisks: { type: 'array', items: { type: 'string' } },
            technicalRecommendations: { type: 'array', items: { type: 'string' } },
            confidence: { type: 'string', enum: ['High', 'Medium', 'Low'] },
          },
          required: ['industry', 'domain', 'projectCategory', 'stakeholders', 'userRoles', 'businessObjectives', 'operationalConstraints', 'likelyWorkflows', 'domainRisks', 'technicalRecommendations', 'confidence'],
        },
      });
      res.json({ ...result, model });
    } catch (err) {
      handleAiError(res, err, '/api/ai/domain');
    }
  });

  app.post('/api/ai/architecture', aiRateLimit, async (req: Request, res: Response) => {
    const bodySchema = z.object({
      projectName: z.string().min(1).max(160),
      projectContext: z.string().min(10).max(12000),
      preferredTech: z.string().max(300).optional(),
    });
    const parsed = bodySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Provide project context to generate architecture recommendations.', code: 'BAD_INPUT' });
      return;
    }

    try {
      const { data: result, model } = await runStructuredGemini({
        endpoint: '/api/ai/architecture',
        systemInstruction:
          'You are a Principal Software Architect. Based strictly on the supplied project context, propose 2-3 realistic architecture options with trade-offs, core database entities, API boundaries, scalability considerations, and security safeguards. Never invent compliance certifications or fabricate benchmarks.',
        input: `Project: ${parsed.data.projectName}\nPreferred Tech: ${parsed.data.preferredTech || 'Not specified'}\n\nContext:\n${parsed.data.projectContext}`,
        zodSchema: AIArchitectureResponseSchema,
        jsonSchema: {
          type: 'object',
          properties: {
            overview: { type: 'string' },
            recommendedStack: { type: 'array', items: { type: 'string' } },
            options: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  name: { type: 'string' },
                  summary: { type: 'string' },
                  pros: { type: 'array', items: { type: 'string' } },
                  tradeoffs: { type: 'array', items: { type: 'string' } },
                  bestFor: { type: 'string' },
                },
                required: ['name', 'summary', 'pros', 'tradeoffs', 'bestFor'],
              },
            },
            databaseEntities: { type: 'array', items: { type: 'string' } },
            apiBoundaries: { type: 'array', items: { type: 'string' } },
            scalabilityNotes: { type: 'array', items: { type: 'string' } },
            securityNotes: { type: 'array', items: { type: 'string' } },
          },
          required: ['overview', 'recommendedStack', 'options', 'databaseEntities', 'apiBoundaries', 'scalabilityNotes', 'securityNotes'],
        },
      });
      res.json({ ...result, model });
    } catch (err) {
      handleAiError(res, err, '/api/ai/architecture');
    }
  });

  app.post('/api/ai/assistant', aiRateLimit, async (req: Request, res: Response) => {
    const bodySchema = z.object({
      projectName: z.string().min(1).max(160),
      question: z.string().min(2).max(1000),
      projectContext: z.string().min(10).max(14000),
    });
    const parsed = bodySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Provide a question and project context.', code: 'BAD_INPUT' });
      return;
    }

    try {
      const { data: result, model } = await runStructuredGemini({
        endpoint: '/api/ai/assistant',
        systemInstruction:
          'You are BuildSignal Project Copilot. Answer strictly using the provided project context. Cite exact record IDs (like REQ-001, AC-002, TSK-001, RSK-001, EVD-001) in citedIds whenever referenced. Never fabricate missing facts or pretend unapproved drafts are approved. Clearly state when the project context lacks the answer.',
        input: `Project: ${parsed.data.projectName}\n\nProject Context:\n${parsed.data.projectContext}\n\nCustomer Question:\n${parsed.data.question}`,
        zodSchema: AIAssistantResponseSchema,
        jsonSchema: {
          type: 'object',
          properties: {
            answer: { type: 'string' },
            citedIds: { type: 'array', items: { type: 'string' } },
            suggestedNextActions: { type: 'array', items: { type: 'string' } },
          },
          required: ['answer', 'citedIds', 'suggestedNextActions'],
        },
      });
      res.json({ ...result, model });
    } catch (err) {
      handleAiError(res, err, '/api/ai/assistant');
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
      const { data: result, model } = await runStructuredGemini({
        endpoint: '/api/ai/scenarios',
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
      res.json({ ...result, model });
    } catch (err) {
      handleAiError(res, err, '/api/ai/scenarios');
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
      const { data: result, model } = await runStructuredGemini({
        endpoint: '/api/ai/criteria',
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
      res.json({ ...result, model });
    } catch (err) {
      handleAiError(res, err, '/api/ai/criteria');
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
      const { data: result, model } = await runStructuredGemini({
        endpoint: '/api/ai/impact',
        systemInstruction:
          'Classify a proposed software requirement change relative to the baseline and explain realistic downstream technical impact, invalidated tests, architecture implications, and unresolved decisions. Do not exaggerate or invent financial losses.',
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
      res.json({ ...result, model });
    } catch (err) {
      handleAiError(res, err, '/api/ai/impact');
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
      const { data: result, model } = await runStructuredGemini({
        endpoint: '/api/ai/blueprint',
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
      res.json({ ...result, model });
    } catch (err) {
      handleAiError(res, err, '/api/ai/blueprint');
    }
  });

  app.post('/api/ai/blueprint-section', aiRateLimit, async (req: Request, res: Response) => {
    const bodySchema = z.object({
      projectName: z.string().min(1).max(160),
      section: z.enum([
        'overview',
        'businessObjective',
        'userPersonas',
        'userStories',
        'confirmedScope',
        'technicalConstraints',
        'proposedDecisions',
        'milestones',
        'outOfScope',
        'outstandingQuestions',
      ]),
      projectContext: z.string().min(10).max(12000),
    });
    const parsed = bodySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid blueprint section regeneration payload.', code: 'BAD_INPUT' });
      return;
    }
    const isTextSection = parsed.data.section === 'overview' || parsed.data.section === 'businessObjective';

    try {
      const { data: result, model } = await runStructuredGemini({
        endpoint: '/api/ai/blueprint-section',
        systemInstruction: `Regenerate ONLY the "${parsed.data.section}" section of a software project blueprint based strictly on the provided context. ${
          isTextSection ? 'Return textValue (string).' : 'Return listValue (array of crisp bullet strings).'
        }`,
        input: `Project: ${parsed.data.projectName}\nTarget Section: ${parsed.data.section}\n\nContext:\n${parsed.data.projectContext}`,
        zodSchema: AIBlueprintSectionResponseSchema,
        jsonSchema: {
          type: 'object',
          properties: {
            section: { type: 'string' },
            textValue: { type: 'string' },
            listValue: { type: 'array', items: { type: 'string' } },
          },
          required: ['section'],
        },
      });
      res.json({ ...result, model });
    } catch (err) {
      handleAiError(res, err, '/api/ai/blueprint-section');
    }
  });

  const httpServer = http.createServer(app);

  // Mount Vite dev server or production static bundle
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const hmrDisabled = process.env.DISABLE_HMR === 'true';
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: hmrDisabled ? false : { server: httpServer },
        watch: hmrDisabled ? null : {},
      },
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

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`BuildSignal server listening on http://localhost:${PORT} (Gemini configured: ${Boolean(getAiClient())})`);
  });
}

createServer().catch((err) => {
  console.error('Failed to start BuildSignal server:', err);
  process.exit(1);
});
