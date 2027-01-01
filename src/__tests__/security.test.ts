import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import ExcelJS from 'exceljs';
import { BuildSignalStore } from '../../server/authStore';
import { parseUploadedDocumentBuffer } from '../../server/contextEngine';
import {
  buildSignoffWorkbookBuffer,
  parseSignoffWorkbookBuffer,
} from '../../server/excelWorkbook';
import { ProjectEnvelopeSchema } from '../../server/projectSchema';
import { createSampleProjects } from '../data/samples';

describe('BuildSignal Security & Persistence Hardening', () => {
  let tmpDir: string;
  let store: BuildSignalStore;

  beforeAll(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'buildsignal-sec-'));
    store = new BuildSignalStore(tmpDir);
  });

  afterAll(() => {
    store.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('registers users with async scrypt and isolates sessions per user without cross-user eviction', async () => {
    const alice = await store.registerUser({
      email: 'alice@example.com',
      displayName: 'Alice',
      password: 'CorrectHorseBattery1!',
    });
    const bob = await store.registerUser({
      email: 'bob@example.com',
      displayName: 'Bob',
      password: 'CorrectHorseBattery2!',
    });

    expect('user' in alice && 'token' in alice).toBe(true);
    expect('user' in bob && 'token' in bob).toBe(true);
    if (!('token' in alice) || !('token' in bob)) return;

    // Issue 20 new sessions for Bob — Alice's session must remain active
    for (let i = 0; i < 20; i++) {
      const login = await store.authenticateUser({
        email: 'bob@example.com',
        password: 'CorrectHorseBattery2!',
      });
      expect('token' in login).toBe(true);
    }

    const aliceUser = store.getUserBySessionToken(alice.token);
    expect(aliceUser?.email).toBe('alice@example.com');

    // Wrong password rejected
    const badLogin = await store.authenticateUser({
      email: 'alice@example.com',
      password: 'WrongPassword123',
    });
    expect('error' in badLogin && badLogin.status === 401).toBe(true);
  });

  it('prevents cross-tenant reviewToken collisions, enforces owner checks, and supports rotation/revocation', async () => {
    const ownerA = await store.registerUser({
      email: 'ownera@example.com',
      displayName: 'Owner A',
      password: 'Password1234!',
    });
    const ownerB = await store.registerUser({
      email: 'ownerb@example.com',
      displayName: 'Owner B',
      password: 'Password1234!',
    });
    if (!('user' in ownerA) || !('user' in ownerB)) throw new Error('Registration failed');

    const baseProject = createSampleProjects()[0];
    const projA = { ...baseProject, id: 'proj-sec-a', isDemo: false, reviewToken: 'weak' };
    const savedA = store.upsertProjectForOwner(ownerA.user.id, projA);
    expect('ok' in savedA && savedA.ok).toBe(true);
    if (!('ok' in savedA)) return;

    // Server replaces weak client token with high-entropy server token
    expect(savedA.project.reviewToken).not.toBe('weak');
    expect(savedA.project.reviewToken.startsWith('bs_')).toBe(true);
    expect(savedA.project.reviewToken.length).toBeGreaterThanOrEqual(24);

    // Owner B cannot overwrite Owner A's project
    const hijackAttempt = store.upsertProjectForOwner(ownerB.user.id, {
      ...savedA.project,
      name: 'Hijacked',
    });
    expect('error' in hijackAttempt && hijackAttempt.status === 403).toBe(true);

    // Owner B supplying Owner A's reviewToken on a new project gets an isolated distinct token
    const projB = {
      ...baseProject,
      id: 'proj-sec-b',
      isDemo: false,
      reviewToken: savedA.project.reviewToken,
    };
    const savedB = store.upsertProjectForOwner(ownerB.user.id, projB);
    expect('ok' in savedB && savedB.ok).toBe(true);
    if (!('ok' in savedB)) return;
    expect(savedB.project.reviewToken).not.toBe(savedA.project.reviewToken);

    // Rotating invalidates the old link
    const oldToken = savedA.project.reviewToken;
    const rotated = store.rotateReviewTokenForOwner(ownerA.user.id, savedA.project.id);
    expect('ok' in rotated && rotated.ok).toBe(true);
    if (!('ok' in rotated)) return;

    const oldLookup = store.getPublicReviewProject(oldToken);
    expect('error' in oldLookup && oldLookup.status === 404).toBe(true);

    const newLookup = store.getPublicReviewProject(rotated.reviewToken);
    expect('project' in newLookup).toBe(true);

    // Revoking returns 410 Gone
    const revoked = store.setReviewRevokedForOwner(ownerA.user.id, savedA.project.id, true);
    expect('ok' in revoked && revoked.revoked).toBe(true);
    const revokedLookup = store.getPublicReviewProject(rotated.reviewToken);
    expect('error' in revokedLookup && revokedLookup.status === 410).toBe(true);
  });

  it('scopes AI config and usage telemetry strictly per user', async () => {
    const u1 = await store.registerUser({ email: 'u1@example.com', displayName: 'U1', password: 'Password1234!' });
    const u2 = await store.registerUser({ email: 'u2@example.com', displayName: 'U2', password: 'Password1234!' });
    if (!('user' in u1) || !('user' in u2)) throw new Error('Registration failed');

    store.updateUserAiConfig(u1.user.id, { activeModel: 'gemini-helium', usageLimitPerHour: 15 });
    store.recordAiErrorEvent(`user:${u1.user.id}`, '/api/ai/analyze', 'AI_ERROR', 'User 1 private error');

    const u2Config = store.getUserAiConfig(u2.user.id);
    expect(u2Config.activeModel).toBe('gemini-3.5-flash-lite');
    expect(u2Config.usageLimitPerHour).toBe(120);

    const guestSnap = store.getUsageSnapshotForActor({
      userId: null,
      actorKey: 'guest:127.0.0.1',
      geminiConfigured: false,
    });
    expect(guestSnap.recentErrors).toEqual([]);
  });

  it('validates project sync envelopes strictly against nested schemas', () => {
    const validSample = createSampleProjects()[0];
    expect(ProjectEnvelopeSchema.safeParse(validSample).success).toBe(true);

    const malformed = {
      ...validSample,
      requirements: [{ id: 'REQ-X', title: 'Bad', unexpectedPayload: true }],
    };
    expect(ProjectEnvelopeSchema.safeParse(malformed).success).toBe(false);
  });

  it('blocks spoofed PDF/DOCX signatures and null-byte text uploads', async () => {
    const fakePdf = await parseUploadedDocumentBuffer({
      originalname: 'payload.pdf',
      mimetype: 'application/pdf',
      buffer: Buffer.from('not really a pdf binary header at all'),
    });
    expect('error' in fakePdf && fakePdf.code === 'INVALID_MAGIC_BYTES').toBe(true);

    const fakeDocx = await parseUploadedDocumentBuffer({
      originalname: 'malicious.docx',
      mimetype: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      buffer: Buffer.from('<html>not a zip</html>'),
    });
    expect('error' in fakeDocx && fakeDocx.code === 'UNSAFE_ARCHIVE').toBe(true);

    const binaryTxt = await parseUploadedDocumentBuffer({
      originalname: 'notes.txt',
      mimetype: 'text/plain',
      buffer: Buffer.from('hello\u0000world'),
    });
    expect('error' in binaryTxt && binaryTxt.code === 'BINARY_CONTENT').toBe(true);

    const validMd = await parseUploadedDocumentBuffer({
      originalname: 'brief.md',
      mimetype: 'text/markdown',
      buffer: Buffer.from('# Customer Brief\nUsers must authenticate before exporting reports.'),
    });
    expect('document' in validMd && validMd.document.kind === 'md').toBe(true);
  });

  it('builds 5-sheet protected .xlsx workbooks, imports valid client replies, and blocks tampering/formula injection', async () => {
    const project = createSampleProjects()[0];
    const xlsxBuf = await buildSignoffWorkbookBuffer(project);
    expect(xlsxBuf.length).toBeGreaterThan(2000);
    // Verify PKZIP header
    expect(xlsxBuf[0]).toBe(0x50);
    expect(xlsxBuf[1]).toBe(0x4b);

    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(xlsxBuf as unknown as ArrayBuffer);
    expect(wb.worksheets.map((w) => w.name)).toEqual([
      'Client Clarifications',
      'Overview & Integrity',
      'Confirmed & Scoped',
      'Tasks & Acceptance',
      'Quote & Proof Audit',
    ]);

    // Simulate customer filling row 3 (first requirement) in Excel
    const s1 = wb.getWorksheet('Client Clarifications')!;
    const targetReqId = String(s1.getRow(3).getCell(1).value);
    s1.getRow(3).getCell(5).value = 'Approve';
    s1.getRow(3).getCell(6).value = 'Confirmed 500 concurrent users and Razorpay gateway.';
    const editedBuf = Buffer.from(await wb.xlsx.writeBuffer());

    const imported = await parseSignoffWorkbookBuffer(editedBuf, project);
    expect('ok' in imported && imported.ok).toBe(true);
    if ('ok' in imported) {
      expect(imported.updates.some((u) => u.requirementId === targetReqId && u.approval === 'Approved')).toBe(true);
      expect(imported.updates.some((u) => u.comment?.includes('Razorpay gateway'))).toBe(true);
    }

    // Tamper 1: Fake requirement ID rejected cleanly
    const wbBadId = new ExcelJS.Workbook();
    await wbBadId.xlsx.load(xlsxBuf as unknown as ArrayBuffer);
    wbBadId.getWorksheet('Client Clarifications')!.getRow(3).getCell(1).value = 'REQ-HIJACK';
    const badIdRes = await parseSignoffWorkbookBuffer(Buffer.from(await wbBadId.xlsx.writeBuffer()), project);
    expect('error' in badIdRes && badIdRes.code === 'UNKNOWN_REQUIREMENT_ID').toBe(true);

    // Tamper 2: Invalid decision enum rejected cleanly
    const wbBadEnum = new ExcelJS.Workbook();
    await wbBadEnum.xlsx.load(xlsxBuf as unknown as ArrayBuffer);
    wbBadEnum.getWorksheet('Client Clarifications')!.getRow(3).getCell(5).value = 'MaybeLater';
    const badEnumRes = await parseSignoffWorkbookBuffer(Buffer.from(await wbBadEnum.xlsx.writeBuffer()), project);
    expect('error' in badEnumRes && badEnumRes.code === 'INVALID_DECISION_ENUM').toBe(true);

    // Tamper 3: Formula injection blocked cleanly
    const wbFormula = new ExcelJS.Workbook();
    await wbFormula.xlsx.load(xlsxBuf as unknown as ArrayBuffer);
    wbFormula.getWorksheet('Client Clarifications')!.getRow(3).getCell(6).value = '=CMD("calc")';
    const formulaRes = await parseSignoffWorkbookBuffer(Buffer.from(await wbFormula.xlsx.writeBuffer()), project);
    expect('error' in formulaRes && formulaRes.code === 'FORMULA_INJECTION_BLOCKED').toBe(true);

    // Tamper 4: Non-XLSX file rejected cleanly
    const fakeRes = await parseSignoffWorkbookBuffer(Buffer.from('not an excel file'), project);
    expect('error' in fakeRes && fakeRes.code === 'INVALID_MAGIC_BYTES').toBe(true);
  });
});
