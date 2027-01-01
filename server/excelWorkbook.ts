import ExcelJS from 'exceljs';
import { z } from 'zod';
import {
  auditProofChainIntegrity,
  calculateReadiness,
  computeReleaseReadiness,
} from '../src/engine/deterministic.ts';
import type { Project, Requirement } from '../src/types/buildsignal.ts';

export const MAX_XLSX_UPLOAD_BYTES = 2 * 1024 * 1024; // 2 MB strict cap

export function neutralizeFormulaCell(value: string): string {
  const clean = String(value ?? '').replace(/\u0000/g, '').trim();
  if (/^[=+\-@\t\r]/.test(clean)) {
    return `'${clean}`;
  }
  return clean;
}

function cellText(cell: ExcelJS.Cell): string {
  const v = cell.value;
  if (v === null || v === undefined) return '';
  if (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean') {
    return String(v).trim();
  }
  if (typeof v === 'object') {
    if ('formula' in v && v.formula) {
      throw new Error('Spreadsheet formula cells are blocked inside client reply inputs.');
    }
    if ('richText' in v && Array.isArray(v.richText)) {
      return v.richText.map((part) => part.text || '').join('').trim();
    }
    if ('text' in v && typeof v.text === 'string') {
      return v.text.trim();
    }
  }
  return '';
}

function mapDecisionToApproval(raw: string): NonNullable<Requirement['clientApproval']> | null {
  const norm = raw.trim().toLowerCase();
  if (!norm || norm === 'pending') return 'Pending';
  if (norm === 'approve' || norm === 'approved') return 'Approved';
  if (norm === 'clarify' || norm === 'clarification requested') return 'Clarification Requested';
  if (norm === 'reject' || norm === 'rejected') return 'Rejected';
  return null;
}

function toFriendlyDecision(approval?: Requirement['clientApproval']): string {
  switch (approval) {
    case 'Approved':
      return 'Approve';
    case 'Clarification Requested':
      return 'Clarify';
    case 'Rejected':
      return 'Reject';
    default:
      return 'Pending';
  }
}

export async function buildSignoffWorkbookBuffer(project: Project): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'BuildSignal';
  workbook.created = new Date();

  const integrity = auditProofChainIntegrity(project);
  const readiness = calculateReadiness(project);
  const release = computeReleaseReadiness(project);

  // Sheet 1: Client Clarifications (Editable yellow answer columns, locked requirement baselines)
  const s1 = workbook.addWorksheet('Client Clarifications');
  s1.columns = [
    { header: 'Req ID', key: 'id', width: 14 },
    { header: 'Requirement Title', key: 'title', width: 32 },
    { header: 'Current Status & Why', key: 'statusWhy', width: 42 },
    { header: 'Suggested Clarifying Question', key: 'question', width: 44 },
    { header: 'Client Decision', key: 'decision', width: 22 },
    { header: 'Client Reply / Notes', key: 'reply', width: 46 },
  ];

  // Insert top notice banner at row 1 & header styling
  s1.insertRow(1, [
    'NOTICE: Sheet protection prevents accidental edits to locked requirement rows — it is NOT encryption. Do not store passwords or sensitive secrets in spreadsheets.',
  ]);
  s1.mergeCells('A1:F1');
  const noticeCell = s1.getCell('A1');
  noticeCell.font = { bold: true, size: 10, color: { argb: 'FF9A3F0B' } };
  noticeCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFDF2E4' } };
  noticeCell.alignment = { wrapText: true, vertical: 'middle' };
  s1.getRow(1).height = 28;

  const s1Header = s1.getRow(2);
  s1Header.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  s1Header.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F0E0D' } };
  s1Header.height = 24;

  const rowStart = 3;
  project.requirements.forEach((req, index) => {
    const rowIdx = rowStart + index;
    const latestClientComment = (project.comments || []).find(
      (c) => c.relatedRequirementId === req.id
    );
    const questionText =
      req.status === 'Confirmed'
        ? 'Confirm requirement matches expected deliverable & sign off.'
        : req.vagueTerms.length > 0
        ? `Clarify numeric threshold / exact meaning of: ${req.vagueTerms.join(', ')}`
        : req.statusReason;

    const row = s1.getRow(rowIdx);
    row.values = [
      neutralizeFormulaCell(req.id),
      neutralizeFormulaCell(req.title),
      neutralizeFormulaCell(`${req.status}: ${req.statusReason}`),
      neutralizeFormulaCell(questionText),
      toFriendlyDecision(req.clientApproval),
      neutralizeFormulaCell(latestClientComment?.message || ''),
    ];
    row.alignment = { wrapText: true, vertical: 'top' };

    for (let col = 1; col <= 4; col++) {
      const cell = row.getCell(col);
      cell.protection = { locked: true };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF7F6F3' } };
    }
    for (const col of [5, 6]) {
      const cell = row.getCell(col);
      cell.protection = { locked: false };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFEF9C3' } };
    }
    row.getCell(5).dataValidation = {
      type: 'list',
      allowBlank: true,
      formulae: ['"Pending,Approve,Clarify,Reject"'],
      showErrorMessage: true,
      errorTitle: 'Invalid Decision',
      error: 'Select Pending, Approve, Clarify, or Reject.',
    };
  });

  await s1.protect('buildsignal-review', {
    selectLockedCells: true,
    selectUnlockedCells: true,
    formatCells: false,
    insertRows: false,
    deleteRows: false,
  });

  // Sheet 2: Overview & Integrity
  const s2 = workbook.addWorksheet('Overview & Integrity');
  s2.columns = [
    { header: 'Audit Field / Question', key: 'label', width: 42 },
    { header: 'Summary / Headline', key: 'headline', width: 28 },
    { header: 'Status', key: 'status', width: 16 },
    { header: 'Traceable Detail', key: 'detail', width: 65 },
  ];
  s2.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
  s2.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F0E0D' } };

  s2.addRow([neutralizeFormulaCell(project.name), `Version v${project.currentVersion}`, release.label, neutralizeFormulaCell(integrity.releaseVerdictReason)]);
  s2.addRow(['Spec Readiness Score', `${readiness.overallScore}/100`, readiness.overallScore >= 75 ? 'pass' : 'warn', `${readiness.confirmedCount}/${readiness.totalRequirements} confirmed; ${readiness.conflictingCount} conflicts; ${readiness.missingCount} missing`]);
  for (const q of integrity.questions) {
    s2.addRow([
      neutralizeFormulaCell(q.question),
      neutralizeFormulaCell(q.headline),
      q.status,
      neutralizeFormulaCell(q.detail),
    ]);
  }
  await s2.protect('buildsignal-review', { selectLockedCells: true });

  // Sheet 3: Confirmed & Scoped
  const s3 = workbook.addWorksheet('Confirmed & Scoped');
  s3.columns = [
    { header: 'ID', key: 'id', width: 14 },
    { header: 'Category', key: 'category', width: 16 },
    { header: 'Status', key: 'status', width: 18 },
    { header: 'Client Approval', key: 'approval', width: 22 },
    { header: 'Quote Verified', key: 'verified', width: 18 },
    { header: 'Title', key: 'title', width: 32 },
    { header: 'Description', key: 'description', width: 48 },
    { header: 'Source Quote', key: 'quote', width: 42 },
  ];
  s3.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
  s3.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F0E0D' } };
  for (const r of project.requirements) {
    s3.addRow([
      neutralizeFormulaCell(r.id),
      neutralizeFormulaCell(r.category),
      neutralizeFormulaCell(r.status),
      neutralizeFormulaCell(r.clientApproval || 'Pending'),
      neutralizeFormulaCell(r.verificationState),
      neutralizeFormulaCell(r.title),
      neutralizeFormulaCell(r.description),
      neutralizeFormulaCell(r.evidenceQuote),
    ]);
  }
  await s3.protect('buildsignal-review', { selectLockedCells: true });

  // Sheet 4: Tasks & Acceptance
  const s4 = workbook.addWorksheet('Tasks & Acceptance');
  s4.columns = [
    { header: 'Item Type', key: 'type', width: 14 },
    { header: 'ID', key: 'id', width: 14 },
    { header: 'Req ID', key: 'reqId', width: 14 },
    { header: 'Title / Condition', key: 'title', width: 46 },
    { header: 'Status', key: 'status', width: 18 },
    { header: 'Verification / Owner', key: 'meta', width: 34 },
  ];
  s4.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
  s4.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F0E0D' } };
  for (const ac of project.acceptanceCriteria) {
    s4.addRow([
      'Criterion',
      neutralizeFormulaCell(ac.id),
      neutralizeFormulaCell(ac.requirementId),
      neutralizeFormulaCell(`Then: ${ac.then}`),
      neutralizeFormulaCell(ac.executionStatus),
      neutralizeFormulaCell(`${ac.testability.status} · ${ac.verificationMethod}`),
    ]);
  }
  for (const t of project.tasks || []) {
    s4.addRow([
      'Dev Task',
      neutralizeFormulaCell(t.id),
      neutralizeFormulaCell(t.requirementId),
      neutralizeFormulaCell(t.title),
      neutralizeFormulaCell(t.status),
      neutralizeFormulaCell(t.owner),
    ]);
  }
  await s4.protect('buildsignal-review', { selectLockedCells: true });

  // Sheet 5: Quote & Proof Audit
  const s5 = workbook.addWorksheet('Quote & Proof Audit');
  s5.columns = [
    { header: 'Req ID', key: 'reqId', width: 14 },
    { header: 'Title', key: 'title', width: 30 },
    { header: 'Integrity Status', key: 'status', width: 16 },
    { header: 'Verified Ev', key: 'verified', width: 14 },
    { header: 'Unverified Ev', key: 'unverified', width: 14 },
    { header: 'Evidence Reason', key: 'evReason', width: 46 },
    { header: 'Passing Tests', key: 'tests', width: 16 },
    { header: 'Incomplete / Invalidated Reasons', key: 'reasons', width: 46 },
  ];
  s5.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
  s5.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F0E0D' } };
  for (const row of integrity.rows) {
    s5.addRow([
      neutralizeFormulaCell(row.requirementId),
      neutralizeFormulaCell(row.title),
      neutralizeFormulaCell(row.rowStatus),
      row.verifiedEvidenceCount,
      row.unverifiedEvidenceCount,
      neutralizeFormulaCell(row.evidenceReason),
      `${row.passedTestsCount}/${row.totalTestsCount}`,
      neutralizeFormulaCell(
        [...row.invalidatedByChanges, ...row.incompleteReasons].join('; ') || 'All proof links complete'
      ),
    ]);
  }
  await s5.protect('buildsignal-review', { selectLockedCells: true });

  const out = await workbook.xlsx.writeBuffer();
  return Buffer.from(out);
}

export interface ImportedExcelUpdate {
  requirementId: string;
  approval: NonNullable<Requirement['clientApproval']>;
  comment?: string;
}

const ImportedUpdateSchema = z.object({
  requirementId: z.string().trim().min(2).max(80),
  approval: z.enum(['Pending', 'Approved', 'Clarification Requested', 'Rejected']),
  comment: z.string().max(1000).optional(),
});

export async function parseSignoffWorkbookBuffer(
  buffer: Buffer,
  project: Project
): Promise<
  | { ok: true; updates: ImportedExcelUpdate[]; warnings: string[] }
  | { error: string; code: string; status: number }
> {
  if (!buffer || buffer.length === 0) {
    return { error: 'Uploaded workbook is empty.', code: 'EMPTY_FILE', status: 400 };
  }
  if (buffer.length > MAX_XLSX_UPLOAD_BYTES) {
    return { error: 'Excel workbook exceeds the 2 MB upload limit.', code: 'FILE_TOO_LARGE', status: 400 };
  }
  // Verify PKZIP magic header (XLSX is an OOXML zip container)
  if (buffer.length < 4 || buffer[0] !== 0x50 || buffer[1] !== 0x4b || buffer[2] !== 0x03 || buffer[3] !== 0x04) {
    return { error: 'Invalid .xlsx file signature. Only genuine Excel workbooks are accepted.', code: 'INVALID_MAGIC_BYTES', status: 400 };
  }

  const workbook = new ExcelJS.Workbook();
  try {
    await workbook.xlsx.load(buffer as unknown as ArrayBuffer);
  } catch {
    return { error: 'Could not read Excel workbook — file may be corrupted or encrypted.', code: 'PARSE_ERROR', status: 400 };
  }

  const sheet = workbook.getWorksheet('Client Clarifications');
  if (!sheet) {
    return {
      error: 'Missing required "Client Clarifications" worksheet. Export a fresh workbook from BuildSignal first.',
      code: 'MISSING_SHEET',
      status: 400,
    };
  }

  const reqIds = new Set(project.requirements.map((r) => r.id));
  const updates: ImportedExcelUpdate[] = [];
  const warnings: string[] = [];

  for (let rowNum = 1; rowNum <= sheet.rowCount; rowNum++) {
    const row = sheet.getRow(rowNum);
    let rawId = '';
    let rawDecision = '';
    let rawComment = '';
    try {
      rawId = cellText(row.getCell(1));
      rawDecision = cellText(row.getCell(5));
      rawComment = cellText(row.getCell(6));
    } catch (err) {
      return {
        error: err instanceof Error ? err.message : `Unsafe formula content at row ${rowNum}.`,
        code: 'UNSAFE_CELL_FORMULA',
        status: 400,
      };
    }

    // Skip notice row & header row
    if (!rawId || rawId.startsWith('NOTICE:') || rawId === 'Req ID') {
      continue;
    }

    // Reject spreadsheet formula-injection strings in replies/IDs
    if (/^[=+\-@\t\r]/.test(rawId) || /^[=+\-@\t\r]/.test(rawDecision) || /^[=+\-@\t\r]/.test(rawComment)) {
      return {
        error: `Rejected unsafe formula-prefixed text at row ${rowNum} (${rawId}). Plain text replies only.`,
        code: 'FORMULA_INJECTION_BLOCKED',
        status: 400,
      };
    }

    const cleanId = rawId.replace(/^'/, '');
    if (!reqIds.has(cleanId)) {
      return {
        error: `Unknown or tampered Requirement ID "${cleanId}" at row ${rowNum} does not exist on this project.`,
        code: 'UNKNOWN_REQUIREMENT_ID',
        status: 400,
      };
    }

    const approval = mapDecisionToApproval(rawDecision);
    if (!approval) {
      return {
        error: `Invalid Client Decision "${rawDecision}" for ${cleanId} at row ${rowNum}. Use Pending, Approve, Clarify, or Reject.`,
        code: 'INVALID_DECISION_ENUM',
        status: 400,
      };
    }

    const cleanComment = rawComment.replace(/^'/, '').trim();
    if (cleanComment.length > 1000) {
      return {
        error: `Client reply for ${cleanId} exceeds 1,000 characters.`,
        code: 'COMMENT_TOO_LONG',
        status: 400,
      };
    }

    const validated = ImportedUpdateSchema.safeParse({
      requirementId: cleanId,
      approval,
      comment: cleanComment || undefined,
    });
    if (!validated.success) {
      return {
        error: `Row ${rowNum} failed strict validation.`,
        code: 'INVALID_ROW',
        status: 400,
      };
    }

    const existingReq = project.requirements.find((r) => r.id === cleanId);
    const existingApproval = existingReq?.clientApproval ?? 'Pending';
    const existingLatestComment = (project.comments || []).find((c) => c.relatedRequirementId === cleanId)?.message || '';

    const approvalChanged = approval !== existingApproval;
    const commentIsNew = Boolean(cleanComment && cleanComment !== existingLatestComment);
    if (approvalChanged || commentIsNew) {
      updates.push({
        requirementId: cleanId,
        approval,
        comment: commentIsNew ? cleanComment : undefined,
      });
    }
  }

  if (updates.length === 0) {
    warnings.push('No changed approvals or new client replies detected compared to the current project state.');
  }

  return { ok: true, updates, warnings };
}
