import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { Project } from '../src/types/buildsignal.ts';

export interface StoredUser {
  id: string;
  email: string;
  displayName: string;
  passwordSalt: string;
  passwordHash: string;
  createdAt: string;
}

export interface StoredProjectRecord {
  id: string;
  ownerId: string;
  reviewToken: string;
  project: Project;
  updatedAt: string;
}

interface PersistedDatabase {
  schemaVersion: number;
  users: StoredUser[];
  projects: StoredProjectRecord[];
}

export interface PublicUser {
  id: string;
  email: string;
  displayName: string;
  createdAt: string;
}

const DATA_DIR = path.resolve(process.cwd(), '.buildsignal-data');
const DB_FILE = path.resolve(DATA_DIR, 'store.json');

function ensureSafeDbPath(targetPath: string): string {
  const resolved = path.resolve(targetPath);
  if (!resolved.startsWith(DATA_DIR + path.sep)) {
    throw new Error('Invalid storage path outside permitted directory.');
  }
  return resolved;
}

function emptyDb(): PersistedDatabase {
  return {
    schemaVersion: 1,
    users: [],
    projects: [],
  };
}

function loadDb(): PersistedDatabase {
  try {
    const safePath = ensureSafeDbPath(DB_FILE);
    if (!fs.existsSync(safePath)) {
      return emptyDb();
    }
    const raw = fs.readFileSync(safePath, 'utf-8');
    const parsed = JSON.parse(raw) as Partial<PersistedDatabase>;
    if (!Array.isArray(parsed.users) || !Array.isArray(parsed.projects)) {
      return emptyDb();
    }
    return {
      schemaVersion: 1,
      users: parsed.users,
      projects: parsed.projects,
    };
  } catch {
    return emptyDb();
  }
}

function saveDb(db: PersistedDatabase): void {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const safePath = ensureSafeDbPath(DB_FILE);
  const tmpPath = ensureSafeDbPath(path.resolve(DATA_DIR, `store.${crypto.randomBytes(6).toString('hex')}.tmp`));
  fs.writeFileSync(tmpPath, JSON.stringify(db, null, 2), { encoding: 'utf-8', mode: 0o600 });
  fs.renameSync(tmpPath, safePath);
}

/* ── Password Hashing (scrypt + per-user random salt + timingSafeEqual) ── */

export function hashPassword(password: string, saltHex?: string): { salt: string; hash: string } {
  const salt = saltHex || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64);
  return { salt, hash: derived.toString('hex') };
}

export function verifyPassword(password: string, salt: string, storedHashHex: string): boolean {
  const candidate = crypto.scryptSync(password, salt, 64);
  const stored = Buffer.from(storedHashHex, 'hex');
  if (candidate.length !== stored.length) return false;
  return crypto.timingSafeEqual(candidate, stored);
}

export function toPublicUser(user: StoredUser): PublicUser {
  return {
    id: user.id,
    email: user.email,
    displayName: user.displayName,
    createdAt: user.createdAt,
  };
}

/* ── In-Memory Bearer Sessions (with TTL) ── */

interface ActiveSession {
  userId: string;
  expiresAt: number;
}

const SESSION_TTL_MS = 1000 * 60 * 60 * 12; // 12 hours
const sessions = new Map<string, ActiveSession>();

export function issueSessionToken(userId: string): string {
  const token = crypto.randomBytes(32).toString('hex');
  sessions.set(token, { userId, expiresAt: Date.now() + SESSION_TTL_MS });
  return token;
}

export function revokeSessionToken(token: string): void {
  sessions.delete(token);
}

export function getUserBySessionToken(token: string | undefined): PublicUser | null {
  if (!token) return null;
  const session = sessions.get(token);
  if (!session) return null;
  if (Date.now() > session.expiresAt) {
    sessions.delete(token);
    return null;
  }
  const db = loadDb();
  const found = db.users.find((u) => u.id === session.userId);
  return found ? toPublicUser(found) : null;
}

/* ── User CRUD ── */

export function registerUser(input: {
  email: string;
  displayName: string;
  password: string;
}): { user: PublicUser; token: string } | { error: string; status: number } {
  const normalizedEmail = input.email.trim().toLowerCase();
  const db = loadDb();
  if (db.users.some((u) => u.email === normalizedEmail)) {
    return { error: 'An account with this email already exists.', status: 409 };
  }
  const { salt, hash } = hashPassword(input.password);
  const newUser: StoredUser = {
    id: `usr_${crypto.randomBytes(8).toString('hex')}`,
    email: normalizedEmail,
    displayName: input.displayName.trim(),
    passwordSalt: salt,
    passwordHash: hash,
    createdAt: new Date().toISOString(),
  };
  db.users.push(newUser);
  saveDb(db);
  return { user: toPublicUser(newUser), token: issueSessionToken(newUser.id) };
}

export function authenticateUser(input: {
  email: string;
  password: string;
}): { user: PublicUser; token: string } | { error: string; status: number } {
  const normalizedEmail = input.email.trim().toLowerCase();
  const db = loadDb();
  const user = db.users.find((u) => u.email === normalizedEmail);
  if (!user || !verifyPassword(input.password, user.passwordSalt, user.passwordHash)) {
    return { error: 'Invalid email or password.', status: 401 };
  }
  return { user: toPublicUser(user), token: issueSessionToken(user.id) };
}

/* ── Owner-Scoped Project CRUD ── */

export function listProjectsForOwner(ownerId: string): Project[] {
  const db = loadDb();
  return db.projects
    .filter((r) => r.ownerId === ownerId)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .map((r) => r.project);
}

export function upsertProjectForOwner(ownerId: string, project: Project): { ok: true; project: Project } | { error: string; status: number } {
  const db = loadDb();
  const existingIdx = db.projects.findIndex((r) => r.id === project.id);
  if (existingIdx !== -1 && db.projects[existingIdx].ownerId !== ownerId) {
    return { error: 'You do not have permission to modify this project.', status: 403 };
  }
  const updatedAt = new Date().toISOString();
  const safeProject: Project = { ...project, isDemo: false, updatedAt };
  const record: StoredProjectRecord = {
    id: safeProject.id,
    ownerId,
    reviewToken: safeProject.reviewToken,
    project: safeProject,
    updatedAt,
  };
  if (existingIdx === -1) {
    db.projects.push(record);
  } else {
    db.projects[existingIdx] = record;
  }
  saveDb(db);
  return { ok: true, project: safeProject };
}

export function deleteProjectForOwner(ownerId: string, projectId: string): { ok: true } | { error: string; status: number } {
  const db = loadDb();
  const target = db.projects.find((r) => r.id === projectId);
  if (!target) {
    return { error: 'Project not found.', status: 404 };
  }
  if (target.ownerId !== ownerId) {
    return { error: 'You do not have permission to delete this project.', status: 403 };
  }
  db.projects = db.projects.filter((r) => r.id !== projectId);
  saveDb(db);
  return { ok: true };
}

/* ── Sanitized Public Client Review Access (by opaque token only) ── */

export function getPublicReviewProject(reviewToken: string) {
  const db = loadDb();
  const record = db.projects.find((r) => r.reviewToken === reviewToken);
  if (!record) return null;
  const p = record.project;
  // Strip private metadata (never expose ownerId, user email, or server paths)
  return {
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
  };
}

export function addPublicReviewComment(reviewToken: string, input: { authorName: string; message: string; relatedRequirementId?: string }) {
  const db = loadDb();
  const idx = db.projects.findIndex((r) => r.reviewToken === reviewToken);
  if (idx === -1) return null;
  const comment = {
    id: `CMT-${Date.now()}`,
    relatedRequirementId: input.relatedRequirementId,
    authorName: input.authorName.trim(),
    role: 'Simulated Client' as const,
    message: input.message.trim(),
    createdAt: new Date().toISOString(),
  };
  db.projects[idx].project.comments = [comment, ...db.projects[idx].project.comments];
  db.projects[idx].updatedAt = new Date().toISOString();
  saveDb(db);
  return comment;
}

export function recordPublicReviewDecision(
  reviewToken: string,
  reqId: string,
  approval: 'Pending' | 'Approved' | 'Rejected' | 'Clarification Requested'
) {
  const db = loadDb();
  const idx = db.projects.findIndex((r) => r.reviewToken === reviewToken);
  if (idx === -1) return null;
  const target = db.projects[idx].project.requirements.find((r) => r.id === reqId);
  if (!target) return null;
  target.clientApproval = approval;
  db.projects[idx].updatedAt = new Date().toISOString();
  saveDb(db);
  return target;
}
