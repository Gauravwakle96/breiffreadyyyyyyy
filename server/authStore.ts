import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
import { DatabaseSync } from 'node:sqlite';
import type { AiUsageSnapshot, Project } from '../src/types/buildsignal.ts';

const scryptAsync = promisify(crypto.scrypt);

export interface StoredUser {
  id: string;
  email: string;
  displayName: string;
  role: 'member' | 'admin';
  passwordSalt: string;
  passwordHash: string;
  createdAt: string;
}

export interface PublicUser {
  id: string;
  email: string;
  displayName: string;
  role: 'member' | 'admin';
  createdAt: string;
}

export type SanitizedReviewProject = Pick<
  Project,
  | 'id'
  | 'name'
  | 'category'
  | 'clientName'
  | 'description'
  | 'originalRequest'
  | 'currentVersion'
  | 'reviewToken'
  | 'requirements'
  | 'scenarioGroups'
  | 'comments'
  | 'updatedAt'
>;

export type AllowedModel = 'gemini-helium' | 'gemini-3.5-flash-lite';
export const ALLOWED_MODELS: readonly AllowedModel[] = ['gemini-helium', 'gemini-3.5-flash-lite'] as const;
export const DEFAULT_MODEL: AllowedModel = 'gemini-3.5-flash-lite';
export const SERVER_MAX_HOURLY_CAP = 500;
export const DEFAULT_USER_HOURLY_CAP = 120;
export const GUEST_HOURLY_CAP = 25;

const SESSION_TTL_MS = 1000 * 60 * 60 * 12; // 12 hours
const MAX_SESSIONS_PER_USER = 15;
const REVIEW_TOKEN_TTL_MS = 1000 * 60 * 60 * 24 * 30; // 30 days

interface LegacyJsonDatabase {
  users?: Array<{
    id: string;
    email: string;
    displayName: string;
    passwordSalt: string;
    passwordHash: string;
    createdAt: string;
  }>;
  projects?: Array<{
    id: string;
    ownerId: string;
    reviewToken: string;
    project: Project;
    updatedAt: string;
  }>;
  sessions?: Array<{
    tokenHash: string;
    userId: string;
    expiresAt: number;
  }>;
}

function ensureSafePath(baseDir: string, targetPath: string): string {
  const resolvedBase = path.resolve(baseDir);
  const resolvedTarget = path.resolve(targetPath);
  if (!resolvedTarget.startsWith(resolvedBase + path.sep)) {
    throw new Error('Invalid storage path outside permitted directory.');
  }
  return resolvedTarget;
}

export function generateReviewToken(): string {
  return `bs_${crypto.randomBytes(18).toString('base64url')}`;
}

function hashSessionToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export async function hashPassword(password: string, saltHex?: string): Promise<{ salt: string; hash: string }> {
  const salt = saltHex || crypto.randomBytes(16).toString('hex');
  const derived = (await scryptAsync(password, salt, 64)) as Buffer;
  return { salt, hash: derived.toString('hex') };
}

export async function verifyPassword(password: string, salt: string, storedHashHex: string): Promise<boolean> {
  const candidate = (await scryptAsync(password, salt, 64)) as Buffer;
  const stored = Buffer.from(storedHashHex, 'hex');
  if (candidate.length !== stored.length) return false;
  return crypto.timingSafeEqual(candidate, stored);
}

export class BuildSignalStore {
  private readonly dataDir: string;
  private readonly dbPath: string;
  private db: DatabaseSync;

  constructor(customDataDir?: string) {
    this.dataDir = path.resolve(customDataDir || path.resolve(process.cwd(), '.buildsignal-data'));
    fs.mkdirSync(this.dataDir, { recursive: true, mode: 0o700 });
    this.dbPath = ensureSafePath(this.dataDir, path.resolve(this.dataDir, 'buildsignal.db'));
    this.db = new DatabaseSync(this.dbPath);
    try {
      fs.chmodSync(this.dbPath, 0o600);
    } catch {
      // Ignore if platform chmod is unsupported
    }
    this.initSchema();
    this.migrateLegacyJsonIfNeeded();
  }

  private initSchema(): void {
    this.db.exec(`
      PRAGMA journal_mode = WAL;
      PRAGMA synchronous = NORMAL;
      PRAGMA foreign_keys = ON;
      PRAGMA busy_timeout = 5000;

      CREATE TABLE IF NOT EXISTS users (
        id TEXT PRIMARY KEY,
        email TEXT NOT NULL UNIQUE,
        display_name TEXT NOT NULL,
        role TEXT NOT NULL DEFAULT 'member',
        password_salt TEXT NOT NULL,
        password_hash TEXT NOT NULL,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS sessions (
        token_hash TEXT PRIMARY KEY,
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        expires_at INTEGER NOT NULL,
        created_at INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_sessions_user_exp ON sessions(user_id, expires_at);

      CREATE TABLE IF NOT EXISTS projects (
        id TEXT PRIMARY KEY,
        owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        review_token TEXT NOT NULL UNIQUE,
        review_expires_at INTEGER NOT NULL,
        review_revoked INTEGER NOT NULL DEFAULT 0,
        project_json TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_projects_owner_updated ON projects(owner_id, updated_at DESC);

      CREATE TABLE IF NOT EXISTS user_ai_config (
        user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
        active_model TEXT NOT NULL DEFAULT '${DEFAULT_MODEL}',
        usage_limit_per_hour INTEGER NOT NULL DEFAULT ${DEFAULT_USER_HOURLY_CAP},
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS ai_usage_events (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        actor_key TEXT NOT NULL,
        endpoint TEXT NOT NULL,
        input_chars INTEGER NOT NULL DEFAULT 0,
        output_chars INTEGER NOT NULL DEFAULT 0,
        status_code INTEGER NOT NULL DEFAULT 200,
        created_at INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_ai_usage_actor_time ON ai_usage_events(actor_key, created_at);
      CREATE INDEX IF NOT EXISTS idx_ai_usage_time ON ai_usage_events(created_at);

      CREATE TABLE IF NOT EXISTS ai_error_logs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        actor_key TEXT NOT NULL,
        endpoint TEXT NOT NULL,
        code TEXT NOT NULL,
        message TEXT NOT NULL,
        created_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_ai_errors_actor_id ON ai_error_logs(actor_key, id DESC);
    `);
  }

  private migrateLegacyJsonIfNeeded(): void {
    const legacyPath = ensureSafePath(this.dataDir, path.resolve(this.dataDir, 'store.json'));
    if (!fs.existsSync(legacyPath)) return;

    const userCountRow = this.db.prepare('SELECT COUNT(*) AS cnt FROM users').get() as { cnt: number };
    if (userCountRow && userCountRow.cnt > 0) return;

    const raw = fs.readFileSync(legacyPath, 'utf-8');
    const parsed = JSON.parse(raw) as LegacyJsonDatabase;
    const now = Date.now();

    this.db.exec('BEGIN IMMEDIATE');
    try {
      const insertUser = this.db.prepare(`
        INSERT OR IGNORE INTO users (id, email, display_name, role, password_salt, password_hash, created_at)
        VALUES (?, ?, ?, 'member', ?, ?, ?)
      `);
      for (const u of parsed.users || []) {
        if (!u?.id || !u?.email) continue;
        insertUser.run(
          u.id,
          u.email.trim().toLowerCase(),
          u.displayName || 'User',
          u.passwordSalt,
          u.passwordHash,
          u.createdAt || new Date().toISOString()
        );
      }

      const insertSession = this.db.prepare(`
        INSERT OR IGNORE INTO sessions (token_hash, user_id, expires_at, created_at)
        VALUES (?, ?, ?, ?)
      `);
      for (const s of parsed.sessions || []) {
        if (!s?.tokenHash || !s?.userId || typeof s.expiresAt !== 'number' || s.expiresAt <= now) continue;
        insertSession.run(s.tokenHash, s.userId, s.expiresAt, now);
      }

      const seenTokens = new Set<string>();
      const insertProject = this.db.prepare(`
        INSERT OR IGNORE INTO projects (id, owner_id, review_token, review_expires_at, review_revoked, project_json, updated_at)
        VALUES (?, ?, ?, ?, 0, ?, ?)
      `);
      for (const p of parsed.projects || []) {
        if (!p?.id || !p?.ownerId || !p?.project) continue;
        let tok = typeof p.reviewToken === 'string' && p.reviewToken.length >= 12 ? p.reviewToken : generateReviewToken();
        while (seenTokens.has(tok)) {
          tok = generateReviewToken();
        }
        seenTokens.add(tok);
        const safeProj: Project = { ...p.project, reviewToken: tok, isDemo: false };
        insertProject.run(
          p.id,
          p.ownerId,
          tok,
          now + REVIEW_TOKEN_TTL_MS,
          JSON.stringify(safeProj),
          p.updatedAt || safeProj.updatedAt || new Date().toISOString()
        );
      }

      this.db.exec('COMMIT');
      const migratedPath = ensureSafePath(this.dataDir, path.resolve(this.dataDir, 'store.json.migrated'));
      fs.renameSync(legacyPath, migratedPath);
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }
  }

  close(): void {
    try {
      this.db.close();
    } catch {
      // Ignore double-close
    }
  }

  /* ── Session Management (per-user bounds, SHA-256 hashed, 12h TTL) ── */

  private createSessionForUser(userId: string): string {
    const now = Date.now();
    this.db.prepare('DELETE FROM sessions WHERE expires_at <= ?').run(now);

    const token = crypto.randomBytes(32).toString('hex');
    const tokenHash = hashSessionToken(token);
    this.db
      .prepare('INSERT INTO sessions (token_hash, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)')
      .run(tokenHash, userId, now + SESSION_TTL_MS, now);

    // Enforce per-user session cap cleanly without evicting other users
    this.db
      .prepare(`
        DELETE FROM sessions
        WHERE user_id = ?
          AND token_hash NOT IN (
            SELECT token_hash FROM sessions
            WHERE user_id = ? AND expires_at > ?
            ORDER BY created_at DESC
            LIMIT ?
          )
      `)
      .run(userId, userId, now, MAX_SESSIONS_PER_USER);

    return token;
  }

  issueSessionToken(userId: string): string {
    return this.createSessionForUser(userId);
  }

  revokeSessionToken(token: string): void {
    if (!token || token.length < 16) return;
    const tokenHash = hashSessionToken(token);
    this.db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(tokenHash);
  }

  getUserBySessionToken(token: string | undefined): PublicUser | null {
    if (!token || token.length < 16) return null;
    const tokenHash = hashSessionToken(token);
    const now = Date.now();
    const row = this.db
      .prepare(`
        SELECT s.token_hash, s.expires_at, u.id, u.email, u.display_name, u.role, u.created_at
        FROM sessions s
        JOIN users u ON u.id = s.user_id
        WHERE s.token_hash = ?
      `)
      .get(tokenHash) as
      | {
          token_hash: string;
          expires_at: number;
          id: string;
          email: string;
          display_name: string;
          role: 'member' | 'admin';
          created_at: string;
        }
      | undefined;

    if (!row) return null;
    const a = Buffer.from(row.token_hash, 'hex');
    const b = Buffer.from(tokenHash, 'hex');
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
    if (now > row.expires_at) {
      this.db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(tokenHash);
      return null;
    }

    return {
      id: row.id,
      email: row.email,
      displayName: row.display_name,
      role: row.role === 'admin' ? 'admin' : 'member',
      createdAt: row.created_at,
    };
  }

  /* ── User Registration & Async scrypt Authentication ── */

  async registerUser(input: {
    email: string;
    displayName: string;
    password: string;
  }): Promise<{ user: PublicUser; token: string } | { error: string; status: number }> {
    const normalizedEmail = input.email.trim().toLowerCase();
    const existing = this.db.prepare('SELECT id FROM users WHERE email = ?').get(normalizedEmail);
    if (existing) {
      return { error: 'An account with this email already exists.', status: 409 };
    }

    const { salt, hash } = await hashPassword(input.password);
    const userId = `usr_${crypto.randomBytes(8).toString('hex')}`;
    const createdAt = new Date().toISOString();
    const displayName = input.displayName.trim();

    this.db.exec('BEGIN IMMEDIATE');
    try {
      const checkAgain = this.db.prepare('SELECT id FROM users WHERE email = ?').get(normalizedEmail);
      if (checkAgain) {
        this.db.exec('ROLLBACK');
        return { error: 'An account with this email already exists.', status: 409 };
      }
      this.db
        .prepare(`
          INSERT INTO users (id, email, display_name, role, password_salt, password_hash, created_at)
          VALUES (?, ?, ?, 'member', ?, ?, ?)
        `)
        .run(userId, normalizedEmail, displayName, salt, hash, createdAt);

      this.db
        .prepare(`
          INSERT INTO user_ai_config (user_id, active_model, usage_limit_per_hour, updated_at)
          VALUES (?, ?, ?, ?)
        `)
        .run(userId, DEFAULT_MODEL, DEFAULT_USER_HOURLY_CAP, createdAt);

      const token = this.createSessionForUser(userId);
      this.db.exec('COMMIT');

      return {
        user: {
          id: userId,
          email: normalizedEmail,
          displayName,
          role: 'member',
          createdAt,
        },
        token,
      };
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }
  }

  async authenticateUser(input: {
    email: string;
    password: string;
  }): Promise<{ user: PublicUser; token: string } | { error: string; status: number }> {
    const normalizedEmail = input.email.trim().toLowerCase();
    const row = this.db
      .prepare('SELECT id, email, display_name, role, password_salt, password_hash, created_at FROM users WHERE email = ?')
      .get(normalizedEmail) as
      | {
          id: string;
          email: string;
          display_name: string;
          role: 'member' | 'admin';
          password_salt: string;
          password_hash: string;
          created_at: string;
        }
      | undefined;

    if (!row) {
      // Constant-work dummy verify to reduce user enumeration timing side-channel
      await scryptAsync(input.password, '00000000000000000000000000000000', 64);
      return { error: 'Invalid email or password.', status: 401 };
    }

    const ok = await verifyPassword(input.password, row.password_salt, row.password_hash);
    if (!ok) {
      return { error: 'Invalid email or password.', status: 401 };
    }

    const token = this.createSessionForUser(row.id);
    return {
      user: {
        id: row.id,
        email: row.email,
        displayName: row.display_name,
        role: row.role === 'admin' ? 'admin' : 'member',
        createdAt: row.created_at,
      },
      token,
    };
  }

  /* ── Owner-Scoped Project CRUD ── */

  listProjectsForOwner(ownerId: string): Project[] {
    const rows = this.db
      .prepare('SELECT project_json FROM projects WHERE owner_id = ? ORDER BY updated_at DESC')
      .all(ownerId) as Array<{ project_json: string }>;
    return rows
      .map((r) => {
        try {
          return JSON.parse(r.project_json) as Project;
        } catch {
          return null;
        }
      })
      .filter((p): p is Project => p !== null);
  }

  upsertProjectForOwner(
    ownerId: string,
    project: Project
  ): { ok: true; project: Project } | { error: string; status: number } {
    const updatedAt = new Date().toISOString();
    const now = Date.now();

    this.db.exec('BEGIN IMMEDIATE');
    try {
      const existing = this.db
        .prepare('SELECT id, owner_id, review_token, review_expires_at, review_revoked FROM projects WHERE id = ?')
        .get(project.id) as
        | {
            id: string;
            owner_id: string;
            review_token: string;
            review_expires_at: number;
            review_revoked: number;
          }
        | undefined;

      if (existing && existing.owner_id !== ownerId) {
        this.db.exec('ROLLBACK');
        return { error: 'You do not have permission to modify this project.', status: 403 };
      }

      // Server exclusively controls reviewToken on create & preserves it on update to block BOLA/token collisions
      let serverReviewToken = existing ? existing.review_token : generateReviewToken();
      if (!existing) {
        while (this.db.prepare('SELECT 1 FROM projects WHERE review_token = ?').get(serverReviewToken)) {
          serverReviewToken = generateReviewToken();
        }
      }

      const safeProject: Project = {
        ...project,
        isDemo: false,
        reviewToken: serverReviewToken,
        updatedAt,
      };
      const serialized = JSON.stringify(safeProject);

      if (!existing) {
        this.db
          .prepare(`
            INSERT INTO projects (id, owner_id, review_token, review_expires_at, review_revoked, project_json, updated_at)
            VALUES (?, ?, ?, ?, 0, ?, ?)
          `)
          .run(safeProject.id, ownerId, serverReviewToken, now + REVIEW_TOKEN_TTL_MS, serialized, updatedAt);
      } else {
        this.db
          .prepare(`
            UPDATE projects
            SET project_json = ?, updated_at = ?
            WHERE id = ? AND owner_id = ?
          `)
          .run(serialized, updatedAt, safeProject.id, ownerId);
      }

      this.db.exec('COMMIT');
      return { ok: true, project: safeProject };
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }
  }

  rotateReviewTokenForOwner(
    ownerId: string,
    projectId: string
  ): { ok: true; reviewToken: string; expiresAt: string } | { error: string; status: number } {
    const now = Date.now();
    const expiresAtMs = now + REVIEW_TOKEN_TTL_MS;
    const updatedAt = new Date(now).toISOString();

    this.db.exec('BEGIN IMMEDIATE');
    try {
      const row = this.db
        .prepare('SELECT owner_id, project_json FROM projects WHERE id = ?')
        .get(projectId) as { owner_id: string; project_json: string } | undefined;

      if (!row) {
        this.db.exec('ROLLBACK');
        return { error: 'Project not found.', status: 404 };
      }
      if (row.owner_id !== ownerId) {
        this.db.exec('ROLLBACK');
        return { error: 'You do not have permission to modify this project.', status: 403 };
      }

      let nextToken = generateReviewToken();
      while (this.db.prepare('SELECT 1 FROM projects WHERE review_token = ?').get(nextToken)) {
        nextToken = generateReviewToken();
      }

      const parsed = JSON.parse(row.project_json) as Project;
      parsed.reviewToken = nextToken;
      parsed.updatedAt = updatedAt;

      this.db
        .prepare(`
          UPDATE projects
          SET review_token = ?, review_expires_at = ?, review_revoked = 0, project_json = ?, updated_at = ?
          WHERE id = ? AND owner_id = ?
        `)
        .run(nextToken, expiresAtMs, JSON.stringify(parsed), updatedAt, projectId, ownerId);

      this.db.exec('COMMIT');
      return { ok: true, reviewToken: nextToken, expiresAt: new Date(expiresAtMs).toISOString() };
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }
  }

  setReviewRevokedForOwner(
    ownerId: string,
    projectId: string,
    revoked: boolean
  ): { ok: true; revoked: boolean } | { error: string; status: number } {
    const row = this.db.prepare('SELECT owner_id FROM projects WHERE id = ?').get(projectId) as
      | { owner_id: string }
      | undefined;
    if (!row) return { error: 'Project not found.', status: 404 };
    if (row.owner_id !== ownerId) return { error: 'You do not have permission to modify this project.', status: 403 };

    this.db
      .prepare('UPDATE projects SET review_revoked = ? WHERE id = ? AND owner_id = ?')
      .run(revoked ? 1 : 0, projectId, ownerId);
    return { ok: true, revoked };
  }

  deleteProjectForOwner(ownerId: string, projectId: string): { ok: true } | { error: string; status: number } {
    const row = this.db.prepare('SELECT owner_id FROM projects WHERE id = ?').get(projectId) as
      | { owner_id: string }
      | undefined;
    if (!row) return { error: 'Project not found.', status: 404 };
    if (row.owner_id !== ownerId) return { error: 'You do not have permission to delete this project.', status: 403 };

    this.db.prepare('DELETE FROM projects WHERE id = ? AND owner_id = ?').run(projectId, ownerId);
    return { ok: true };
  }

  /* ── Sanitized Public Client Review Access (token-scoped, revocable, expiring) ── */

  private loadActiveReviewRow(reviewToken: string):
    | { ok: true; id: string; project: Project }
    | { ok: false; status: number; error: string } {
    const row = this.db
      .prepare('SELECT id, review_expires_at, review_revoked, project_json FROM projects WHERE review_token = ?')
      .get(reviewToken) as
      | {
          id: string;
          review_expires_at: number;
          review_revoked: number;
          project_json: string;
        }
      | undefined;

    if (!row) {
      return { ok: false, status: 404, error: 'Review link not found on server.' };
    }
    if (row.review_revoked === 1 || Date.now() > row.review_expires_at) {
      return { ok: false, status: 410, error: 'This review link has expired or was revoked by the project owner.' };
    }
    return { ok: true, id: row.id, project: JSON.parse(row.project_json) as Project };
  }

  getPublicReviewProject(
    reviewToken: string
  ): { project: SanitizedReviewProject } | { error: string; status: number } {
    const res = this.loadActiveReviewRow(reviewToken);
    if (!res.ok) return { error: res.error, status: res.status };
    const p = res.project;
    return {
      project: {
        id: p.id,
        name: p.name,
        category: p.category,
        clientName: p.clientName,
        description: p.description,
        originalRequest: p.originalRequest,
        currentVersion: p.currentVersion,
        reviewToken: p.reviewToken,
        requirements: p.requirements,
        scenarioGroups: p.scenarioGroups,
        comments: p.comments,
        updatedAt: p.updatedAt,
      },
    };
  }

  addPublicReviewComment(
    reviewToken: string,
    input: { authorName: string; message: string; relatedRequirementId?: string }
  ): { comment: Project['comments'][number] } | { error: string; status: number } {
    this.db.exec('BEGIN IMMEDIATE');
    try {
      const res = this.loadActiveReviewRow(reviewToken);
      if (!res.ok) {
        this.db.exec('ROLLBACK');
        return { error: res.error, status: res.status };
      }

      const nowIso = new Date().toISOString();
      const comment = {
        id: `CMT-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
        relatedRequirementId: input.relatedRequirementId,
        authorName: input.authorName.trim(),
        role: 'Simulated Client' as const,
        message: input.message.trim(),
        createdAt: nowIso,
      };
      const updated = res.project;
      updated.comments = [comment, ...(updated.comments || [])].slice(0, 200);
      updated.updatedAt = nowIso;

      this.db
        .prepare('UPDATE projects SET project_json = ?, updated_at = ? WHERE id = ?')
        .run(JSON.stringify(updated), nowIso, res.id);

      this.db.exec('COMMIT');
      return { comment };
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }
  }

  recordPublicReviewDecision(
    reviewToken: string,
    reqId: string,
    approval: 'Pending' | 'Approved' | 'Rejected' | 'Clarification Requested'
  ): { requirement: Project['requirements'][number] } | { error: string; status: number } {
    this.db.exec('BEGIN IMMEDIATE');
    try {
      const res = this.loadActiveReviewRow(reviewToken);
      if (!res.ok) {
        this.db.exec('ROLLBACK');
        return { error: res.error, status: res.status };
      }
      const target = res.project.requirements.find((r) => r.id === reqId);
      if (!target) {
        this.db.exec('ROLLBACK');
        return { error: 'Requirement not found on this review project.', status: 404 };
      }
      const nowIso = new Date().toISOString();
      target.clientApproval = approval;
      res.project.updatedAt = nowIso;

      this.db
        .prepare('UPDATE projects SET project_json = ?, updated_at = ? WHERE id = ?')
        .run(JSON.stringify(res.project), nowIso, res.id);

      this.db.exec('COMMIT');
      return { requirement: target };
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }
  }

  /* ── Per-User AI Config & Scoped Persistent Quota/Telemetry ── */

  getUserAiConfig(userId: string | null): { activeModel: AllowedModel; usageLimitPerHour: number } {
    if (!userId) {
      return { activeModel: DEFAULT_MODEL, usageLimitPerHour: GUEST_HOURLY_CAP };
    }
    const row = this.db
      .prepare('SELECT active_model, usage_limit_per_hour FROM user_ai_config WHERE user_id = ?')
      .get(userId) as { active_model: string; usage_limit_per_hour: number } | undefined;

    if (!row) {
      return { activeModel: DEFAULT_MODEL, usageLimitPerHour: DEFAULT_USER_HOURLY_CAP };
    }
    const activeModel: AllowedModel = ALLOWED_MODELS.includes(row.active_model as AllowedModel)
      ? (row.active_model as AllowedModel)
      : DEFAULT_MODEL;
    const usageLimitPerHour = Math.max(10, Math.min(SERVER_MAX_HOURLY_CAP, Number(row.usage_limit_per_hour) || DEFAULT_USER_HOURLY_CAP));
    return { activeModel, usageLimitPerHour };
  }

  updateUserAiConfig(
    userId: string,
    patch: { activeModel?: AllowedModel; usageLimitPerHour?: number }
  ): { activeModel: AllowedModel; usageLimitPerHour: number } {
    const current = this.getUserAiConfig(userId);
    const nextModel = patch.activeModel ?? current.activeModel;
    const nextCap =
      patch.usageLimitPerHour !== undefined
        ? Math.max(10, Math.min(SERVER_MAX_HOURLY_CAP, patch.usageLimitPerHour))
        : current.usageLimitPerHour;

    this.db
      .prepare(`
        INSERT INTO user_ai_config (user_id, active_model, usage_limit_per_hour, updated_at)
        VALUES (?, ?, ?, ?)
        ON CONFLICT(user_id) DO UPDATE SET
          active_model = excluded.active_model,
          usage_limit_per_hour = excluded.usage_limit_per_hour,
          updated_at = excluded.updated_at
      `)
      .run(userId, nextModel, nextCap, new Date().toISOString());

    return { activeModel: nextModel, usageLimitPerHour: nextCap };
  }

  recordAiUsageEvent(input: {
    actorKey: string;
    endpoint: string;
    inputChars: number;
    outputChars: number;
    statusCode: number;
  }): void {
    const now = Date.now();
    this.db
      .prepare(`
        INSERT INTO ai_usage_events (actor_key, endpoint, input_chars, output_chars, status_code, created_at)
        VALUES (?, ?, ?, ?, ?, ?)
      `)
      .run(input.actorKey, input.endpoint, input.inputChars, input.outputChars, input.statusCode, now);

    // Opportunistic pruning of old usage logs (> 7 days)
    if (now % 20 === 0) {
      this.db.prepare('DELETE FROM ai_usage_events WHERE created_at < ?').run(now - 7 * 24 * 3_600_000);
    }
  }

  recordAiErrorEvent(actorKey: string, endpoint: string, code: string, message: string): void {
    const safeMsg = message.replace(/AIza[0-9A-Za-z_-]{10,}/g, '[redacted]').slice(0, 220);
    this.db
      .prepare(`
        INSERT INTO ai_error_logs (actor_key, endpoint, code, message, created_at)
        VALUES (?, ?, ?, ?, ?)
      `)
      .run(actorKey, endpoint, code, safeMsg, new Date().toISOString());

    // Keep latest 20 error entries per actor
    this.db
      .prepare(`
        DELETE FROM ai_error_logs
        WHERE actor_key = ?
          AND id NOT IN (
            SELECT id FROM ai_error_logs WHERE actor_key = ? ORDER BY id DESC LIMIT 20
          )
      `)
      .run(actorKey, actorKey);
  }

  countRecentAiRequests(actorKey: string, windowMs = 3_600_000): number {
    const since = Date.now() - windowMs;
    const row = this.db
      .prepare('SELECT COUNT(*) AS cnt FROM ai_usage_events WHERE actor_key = ? AND created_at > ?')
      .get(actorKey, since) as { cnt: number };
    return row?.cnt ?? 0;
  }

  countGlobalRecentAiRequests(windowMs = 3_600_000): number {
    const since = Date.now() - windowMs;
    const row = this.db
      .prepare('SELECT COUNT(*) AS cnt FROM ai_usage_events WHERE created_at > ?')
      .get(since) as { cnt: number };
    return row?.cnt ?? 0;
  }

  getUsageSnapshotForActor(opts: {
    userId: string | null;
    actorKey: string;
    geminiConfigured: boolean;
  }): AiUsageSnapshot {
    const cfg = this.getUserAiConfig(opts.userId);
    const oneHourAgo = Date.now() - 3_600_000;

    // Never leak error details or cross-tenant usage stats to unauthenticated requests
    if (!opts.userId) {
      const guestHourCount = this.countRecentAiRequests(opts.actorKey, 3_600_000);
      return {
        geminiConfigured: opts.geminiConfigured,
        activeModel: cfg.activeModel,
        allowedModels: [...ALLOWED_MODELS],
        usageLimitPerHour: GUEST_HOURLY_CAP,
        requestsLastHour: guestHourCount,
        totalRequests: guestHourCount,
        estimatedInputChars: 0,
        estimatedOutputChars: 0,
        estimatedTotalTokens: 0,
        recentErrors: [],
      };
    }

    const hourRow = this.db
      .prepare('SELECT COUNT(*) AS cnt FROM ai_usage_events WHERE actor_key = ? AND created_at > ?')
      .get(opts.actorKey, oneHourAgo) as { cnt: number };

    const totals = this.db
      .prepare(`
        SELECT
          COUNT(*) AS totalRequests,
          COALESCE(SUM(input_chars), 0) AS inChars,
          COALESCE(SUM(output_chars), 0) AS outChars
        FROM ai_usage_events
        WHERE actor_key = ?
      `)
      .get(opts.actorKey) as { totalRequests: number; inChars: number; outChars: number };

    const errors = this.db
      .prepare(`
        SELECT created_at AS timestamp, endpoint, code, message
        FROM ai_error_logs
        WHERE actor_key = ?
        ORDER BY id DESC
        LIMIT 12
      `)
      .all(opts.actorKey) as AiUsageSnapshot['recentErrors'];

    const estimatedInputChars = Number(totals?.inChars || 0);
    const estimatedOutputChars = Number(totals?.outChars || 0);

    return {
      geminiConfigured: opts.geminiConfigured,
      activeModel: cfg.activeModel,
      allowedModels: [...ALLOWED_MODELS],
      usageLimitPerHour: cfg.usageLimitPerHour,
      requestsLastHour: Number(hourRow?.cnt || 0),
      totalRequests: Number(totals?.totalRequests || 0),
      estimatedInputChars,
      estimatedOutputChars,
      estimatedTotalTokens: Math.round((estimatedInputChars + estimatedOutputChars) / 4),
      recentErrors: errors,
    };
  }
}

let defaultStore: BuildSignalStore | null = null;

export function getStore(): BuildSignalStore {
  if (!defaultStore) {
    defaultStore = new BuildSignalStore();
  }
  return defaultStore;
}

export function closeStore(): void {
  if (defaultStore) {
    defaultStore.close();
    defaultStore = null;
  }
}

export const registerUser = (input: { email: string; displayName: string; password: string }) =>
  getStore().registerUser(input);
export const authenticateUser = (input: { email: string; password: string }) =>
  getStore().authenticateUser(input);
export const issueSessionToken = (userId: string) => getStore().issueSessionToken(userId);
export const revokeSessionToken = (token: string) => getStore().revokeSessionToken(token);
export const getUserBySessionToken = (token: string | undefined) => getStore().getUserBySessionToken(token);
export const listProjectsForOwner = (ownerId: string) => getStore().listProjectsForOwner(ownerId);
export const upsertProjectForOwner = (ownerId: string, project: Project) =>
  getStore().upsertProjectForOwner(ownerId, project);
export const deleteProjectForOwner = (ownerId: string, projectId: string) =>
  getStore().deleteProjectForOwner(ownerId, projectId);
export const getPublicReviewProject = (reviewToken: string) => getStore().getPublicReviewProject(reviewToken);

