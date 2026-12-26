/* Local-only Team Onboarding ID Verification documents.
   Persisted in the shared snapshot store (team_id_docs table in
   minicookies_snapshot, baselined by src/data/projectSnapshot.json) so they
   export/import with the rest of the project data. Files at or below
   MAX_PERSIST_BYTES persist as data URLs; larger files stay previewable for
   the current session only. Zero Supabase, zero network. */

import { readTable, writeTable } from '@/lib/snapshotStore';
import { safeObj, safeTrim } from '@/lib/strings';

export const ID_TYPES = ['passport', 'national_id', 'drivers_license'] as const;
export type IdType = (typeof ID_TYPES)[number];

export const ID_TYPE_LABELS: Record<IdType, string> = {
  passport: 'Passport',
  national_id: 'National ID',
  drivers_license: "Driver's License",
};

export type IdVerificationStatus = 'pending' | 'approved' | 'rejected';

export interface TeamIdDoc {
  id: string;
  teamMemberId: string;
  fullName: string;
  role: string;
  idType: IdType;
  idNumber: string;
  fileName: string;
  mimeType: string;
  fileSize: number;
  fileDataUrl: string;
  uploadedAtIso: string;
  verificationStatus: IdVerificationStatus;
  reviewedAtIso: string;
  reviewNote: string;
}

/** Files up to this size persist inside the snapshot as data URLs. */
export const MAX_PERSIST_BYTES = 2.5 * 1024 * 1024;
/** Hard upload cap — anything bigger is rejected before reading. */
export const MAX_FILE_BYTES = 10 * 1024 * 1024;

const TABLE = 'team_id_docs';

/* Oversized files live only as session blob URLs — kept here (never in the
   snapshot) so previews and downloads work within the same session. */
const sessionUrls = new Map<string, string>();

export function registerIdSessionUrl(docId: string, url: string): void {
  const id = safeTrim(docId);
  const value = safeTrim(url);
  if (id && value) sessionUrls.set(id, value);
}

function newId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'iddoc-' + Math.random().toString(36).slice(2) + Date.now().toString(36);
}

function normalizeDoc(raw: unknown): TeamIdDoc | null {
  const source = safeObj(raw);
  const id = safeTrim(source.id);
  const teamMemberId = safeTrim(source.teamMemberId);
  if (!id || !teamMemberId) return null;
  const idType = ID_TYPES.find((entry) => entry === source.idType) ?? 'passport';
  const status = (['pending', 'approved', 'rejected'] as const).find(
    (entry) => entry === source.verificationStatus
  ) ?? 'pending';
  return {
    id,
    teamMemberId,
    fullName: safeTrim(source.fullName),
    role: safeTrim(source.role),
    idType,
    idNumber: safeTrim(source.idNumber),
    fileName: safeTrim(source.fileName) || 'document',
    mimeType: safeTrim(source.mimeType) || 'application/octet-stream',
    fileSize: Number(source.fileSize) || 0,
    fileDataUrl: safeTrim(source.fileDataUrl),
    uploadedAtIso: safeTrim(source.uploadedAtIso),
    verificationStatus: status,
    reviewedAtIso: safeTrim(source.reviewedAtIso),
    reviewNote: safeTrim(source.reviewNote),
  };
}

export function allIdDocs(): TeamIdDoc[] {
  return readTable<Record<string, unknown>>(TABLE)
    .map(normalizeDoc)
    .filter((doc): doc is TeamIdDoc => doc !== null)
    .sort((a, b) => b.uploadedAtIso.localeCompare(a.uploadedAtIso));
}

export function loadIdDocs(memberId: string): TeamIdDoc[] {
  const id = safeTrim(memberId);
  if (!id) return [];
  return allIdDocs().filter((doc) => doc.teamMemberId === id);
}

export function latestIdDocFor(memberId: string): TeamIdDoc | null {
  return loadIdDocs(memberId)[0] ?? null;
}

export type IdStatus = 'missing' | 'pending' | 'approved' | 'rejected';

export function idStatusFor(memberId: string): IdStatus {
  const latest = latestIdDocFor(memberId);
  return latest ? latest.verificationStatus : 'missing';
}

export const ID_STATUS_LABEL: Record<IdStatus, string> = {
  missing: 'Missing',
  pending: 'Pending',
  approved: 'Approved',
  rejected: 'Rejected',
};

export interface NewIdDocInput {
  teamMemberId: string;
  fullName: string;
  role: string;
  idType: IdType;
  idNumber: string;
  fileName: string;
  mimeType: string;
  fileSize: number;
  fileDataUrl: string;
  sessionUrl: string;
}

export function addIdDoc(input: NewIdDocInput): TeamIdDoc | null {
  const memberId = safeTrim(input.teamMemberId);
  const fileName = safeTrim(input.fileName);
  if (!memberId || !fileName) return null;
  const doc: TeamIdDoc = {
    id: newId(),
    teamMemberId: memberId,
    fullName: safeTrim(input.fullName),
    role: safeTrim(input.role),
    idType: input.idType,
    idNumber: safeTrim(input.idNumber),
    fileName,
    mimeType: safeTrim(input.mimeType) || 'application/octet-stream',
    fileSize: Number(input.fileSize) || 0,
    fileDataUrl: safeTrim(input.fileDataUrl),
    uploadedAtIso: new Date().toISOString(),
    verificationStatus: 'pending',
    reviewedAtIso: '',
    reviewNote: '',
  };
  const sessionUrl = safeTrim(input.sessionUrl);
  if (sessionUrl) registerIdSessionUrl(doc.id, sessionUrl);
  writeTable(TABLE, [doc as unknown as Record<string, unknown>, ...allIdDocs()]);
  return doc;
}

export function setIdDocStatus(
  docId: string,
  status: Exclude<IdVerificationStatus, 'pending'>,
  note = ''
): TeamIdDoc | null {
  const target = safeTrim(docId);
  if (!target) return null;
  const rows = allIdDocs();
  const index = rows.findIndex((doc) => doc.id === target);
  if (index < 0) return null;
  const next: TeamIdDoc = {
    ...rows[index],
    verificationStatus: status,
    reviewedAtIso: new Date().toISOString(),
    reviewNote: safeTrim(note),
  };
  const stored = rows.map((doc) => (doc.id === target ? next : doc));
  writeTable(TABLE, stored as unknown as Record<string, unknown>[]);
  return next;
}

export function removeIdDoc(docId: string): boolean {
  const target = safeTrim(docId);
  if (!target) return false;
  const rows = allIdDocs();
  const kept = rows.filter((doc) => doc.id !== target);
  if (kept.length === rows.length) return false;
  sessionUrls.delete(target);
  writeTable(TABLE, kept as unknown as Record<string, unknown>[]);
  return true;
}

/* Re-stamps name/role on the member's docs after the application is saved,
   so Admin always sees the submitted identity alongside the document. */
export function stampIdDocs(memberId: string, fullName: string, role: string): void {
  const id = safeTrim(memberId);
  if (!id) return;
  const rows = allIdDocs();
  const next = rows.map((doc) =>
    doc.teamMemberId === id
      ? {
          ...doc,
          fullName: safeTrim(fullName) || doc.fullName,
          role: safeTrim(role) || doc.role,
        }
      : doc
  );
  writeTable(TABLE, next as unknown as Record<string, unknown>[]);
}

/* ---------- File reading ---------- */

export interface ReadIdFileResult {
  fileName: string;
  mimeType: string;
  fileSize: number;
  dataUrl: string;
  sessionUrl: string;
  persisted: boolean;
}

function guessMime(name: string): string {
  const lower = name.toLowerCase();
  if (lower.endsWith('.pdf')) return 'application/pdf';
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
  return 'application/octet-stream';
}

export function readIdFile(file: File): Promise<ReadIdFileResult> {
  return new Promise((resolve, reject) => {
    if (file.size > MAX_FILE_BYTES) {
      reject(new Error('size'));
      return;
    }
    const base = {
      fileName: file.name,
      mimeType: file.type || guessMime(file.name),
      fileSize: file.size,
    };
    if (file.size > MAX_PERSIST_BYTES) {
      resolve({ ...base, dataUrl: '', sessionUrl: URL.createObjectURL(file), persisted: false });
      return;
    }
    const reader = new FileReader();
    reader.onload = () =>
      resolve({ ...base, dataUrl: String(reader.result ?? ''), sessionUrl: '', persisted: true });
    reader.onerror = () => reject(new Error('read'));
    reader.readAsDataURL(file);
  });
}

/* ---------- Preview & download ---------- */

export function isPdfDoc(doc: Pick<TeamIdDoc, 'mimeType' | 'fileName'>): boolean {
  return (
    safeTrim(doc.mimeType).includes('pdf') ||
    safeTrim(doc.fileName).toLowerCase().endsWith('.pdf')
  );
}

export function idDocPreviewUrl(doc: TeamIdDoc): string {
  const dataUrl = safeTrim(doc.fileDataUrl);
  if (dataUrl) return dataUrl;
  return sessionUrls.get(safeTrim(doc.id)) ?? '';
}

export function hasPreviewUrl(doc: TeamIdDoc): boolean {
  return idDocPreviewUrl(doc) !== '';
}

export function downloadIdDoc(doc: TeamIdDoc): 'started' | 'failed' {
  try {
    const url = idDocPreviewUrl(doc);
    if (!url) return 'failed';
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = safeTrim(doc.fileName) || 'identity-document';
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    return 'started';
  } catch {
    return 'failed';
  }
}

export function openPdfDoc(doc: TeamIdDoc): boolean {
  const url = idDocPreviewUrl(doc);
  if (!url || !url.includes(',')) return false;
  try {
    const byteString = atob(url.split(',')[1] ?? '');
    const bytes = new Uint8Array(byteString.length);
    for (let i = 0; i < byteString.length; i++) bytes[i] = byteString.charCodeAt(i);
    const blobUrl = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }));
    window.open(blobUrl, '_blank');
    window.setTimeout(() => URL.revokeObjectURL(blobUrl), 60_000);
    return true;
  } catch {
    return false;
  }
}

/* ---------- Formatting (strict dd/mm/yyyy) ---------- */

export function fmtDdMmYyyy(iso: string): string {
  const value = safeTrim(iso);
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value.slice(0, 10);
  const pad = (n: number) => String(n).padStart(2, '0');
  return pad(date.getDate()) + '/' + pad(date.getMonth() + 1) + '/' + date.getFullYear();
}

export function fmtBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return bytes + ' B';
  if (bytes < 1024 * 1024) return Math.max(1, Math.round(bytes / 1024)) + ' KB';
  return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
}

export function maskIdNumber(value: string): string {
  const trimmed = safeTrim(value);
  if (!trimmed) return '';
  if (trimmed.length <= 3) return '\u2022'.repeat(trimmed.length);
  return '\u2022'.repeat(trimmed.length - 3) + trimmed.slice(-3);
}
