/* Shift & Stream Reports — post-shift / post-stream reporting for Admin,
   Models and Team. 100% local-first: one `shiftReports` array persisted in
   the shared snapshot store (minicookies_shift_reports KV) so it round-trips
   through projectSnapshot.json export/import and defaults to empty on first
   load. Zero Supabase, zero network. */

import { readKV, writeKV } from '@/lib/snapshotStore';
import { safeObj, safeTrim } from '@/lib/strings';
import {
  platformNamesForCategory,
  platformRosterForModel,
  type PlatformCategoryKey,
} from '@/lib/platformStore';

export const REPORT_CHANNELS = ['stream', 'off_platform', 'subscription'] as const;
export type ReportChannel = (typeof REPORT_CHANNELS)[number];

export const REPORT_STATUSES = ['Smooth', 'Flags', 'Incident'] as const;
export type ReportStatus = (typeof REPORT_STATUSES)[number];

export const REPORT_VISIBILITIES = ['shared_all', 'admin_only'] as const;
export type ReportVisibility = (typeof REPORT_VISIBILITIES)[number];

export type ReportAuthorRole = 'admin' | 'model' | 'team';

export interface ShiftReport {
  id: string;
  modelId: string;
  /** ISO yyyy-mm-dd — displayed dd/mm/yyyy. */
  date: string;
  channelType: ReportChannel;
  platform: string;
  shiftSlot: string;
  authorRole: ReportAuthorRole;
  authorLabel: string;
  status: ReportStatus;
  summaryNotes: string;
  handoffNotes: string;
  visibility: ReportVisibility;
  createdAt: string;
  updatedAt: string;
}

export interface NewShiftReportInput {
  modelId: string;
  date: string;
  channelType: ReportChannel;
  platform: string;
  shiftSlot: string;
  authorRole: ReportAuthorRole;
  authorLabel: string;
  status: ReportStatus;
  summaryNotes: string;
  handoffNotes: string;
  visibility: ReportVisibility;
}

const STORAGE_KEY = 'minicookies_shift_reports';

export const CHANNEL_LABEL: Record<ReportChannel, string> = {
  stream: 'Stream',
  off_platform: 'Off-Platform',
  subscription: 'Subscription',
};

export const CHANNEL_PILL_CLASS: Record<ReportChannel, string> = {
  stream: 'border-[#FF1493]/30 bg-[#FF1493]/10 text-[#FF1493]',
  off_platform: 'border-sky-400/30 bg-sky-400/10 text-sky-300',
  subscription: 'border-emerald-400/30 bg-emerald-400/10 text-emerald-300',
};

export const STATUS_PILL_CLASS: Record<ReportStatus, string> = {
  Smooth: 'border-emerald-400/30 bg-emerald-400/10 text-emerald-300',
  Flags: 'border-amber-400/30 bg-amber-400/10 text-amber-300',
  Incident: 'border-red-400/30 bg-red-400/10 text-red-300',
};

export const VISIBILITY_LABEL: Record<ReportVisibility, string> = {
  shared_all: 'Shared with All',
  admin_only: 'Admin Only',
};

export const VISIBILITY_PILL_CLASS: Record<ReportVisibility, string> = {
  shared_all: 'border-white/15 bg-white/5 text-[#BBBBBB]',
  admin_only: 'border-amber-400/30 bg-amber-400/10 text-amber-300',
};

export const ROLE_LABEL: Record<ReportAuthorRole, string> = {
  admin: 'Admin',
  model: 'Model',
  team: 'Team',
};

const CHANNEL_CATEGORY: Record<ReportChannel, PlatformCategoryKey> = {
  stream: 'streaming',
  off_platform: 'off_platform',
  subscription: 'subscription',
};

/* Platform choices for a report: the model's own roster when a model is
   given, otherwise the agency-wide platform list for that channel. */
export function platformOptionsFor(channel: ReportChannel, modelId: string | null): string[] {
  const category = CHANNEL_CATEGORY[channel];
  const id = safeTrim(modelId);
  return id ? platformRosterForModel(id, category) : platformNamesForCategory(category);
}

export function fmtReportDate(dateIso: string): string {
  const [y, m, d] = safeTrim(dateIso).split('-').map(Number);
  if (!y || !m || !d) return safeTrim(dateIso);
  return String(d).padStart(2, '0') + '/' + String(m).padStart(2, '0') + '/' + y;
}

function normalizeReport(raw: unknown): ShiftReport | null {
  const row = safeObj(raw);
  const id = safeTrim(row.id);
  const modelId = safeTrim(row.modelId);
  const date = safeTrim(row.date);
  if (!id || !modelId || !date) return null;
  const now = new Date().toISOString();
  const channel = REPORT_CHANNELS.find((c) => c === row.channelType) ?? 'stream';
  const status = REPORT_STATUSES.find((s) => s === row.status) ?? 'Smooth';
  const role: ReportAuthorRole =
    row.authorRole === 'admin' ? 'admin' : row.authorRole === 'team' ? 'team' : 'model';
  return {
    id,
    modelId,
    date,
    channelType: channel,
    platform: safeTrim(row.platform),
    shiftSlot: safeTrim(row.shiftSlot),
    authorRole: role,
    authorLabel: safeTrim(row.authorLabel) || ROLE_LABEL[role],
    status,
    summaryNotes: safeTrim(row.summaryNotes),
    handoffNotes: safeTrim(row.handoffNotes),
    visibility: row.visibility === 'admin_only' ? 'admin_only' : 'shared_all',
    createdAt: safeTrim(row.createdAt) || now,
    updatedAt: safeTrim(row.updatedAt) || safeTrim(row.createdAt) || now,
  };
}

/* Defaults to an empty array on first load; every read is newest-first. */
export function loadShiftReports(): ShiftReport[] {
  const parsed = readKV<unknown>(STORAGE_KEY, []);
  if (!Array.isArray(parsed)) return [];
  return parsed
    .map(normalizeReport)
    .filter((report): report is ShiftReport => report !== null)
    .sort((a, b) => (b.updatedAt || b.createdAt).localeCompare(a.updatedAt || a.createdAt));
}

function newReportId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'report-' + Math.random().toString(36).slice(2) + Date.now().toString(36);
}

export function addShiftReport(input: NewShiftReportInput): ShiftReport | null {
  const modelId = safeTrim(input.modelId);
  const date = safeTrim(input.date);
  if (!modelId || !date) return null;
  const now = new Date().toISOString();
  const report: ShiftReport = {
    id: newReportId(),
    modelId,
    date,
    channelType: input.channelType,
    platform: safeTrim(input.platform),
    shiftSlot: safeTrim(input.shiftSlot),
    authorRole: input.authorRole,
    authorLabel: safeTrim(input.authorLabel) || ROLE_LABEL[input.authorRole],
    status: input.status,
    summaryNotes: safeTrim(input.summaryNotes),
    handoffNotes: safeTrim(input.handoffNotes),
    visibility: input.visibility,
    createdAt: now,
    updatedAt: now,
  };
  return writeKV(STORAGE_KEY, [report, ...loadShiftReports()]) ? report : null;
}

export function updateShiftReport(id: string, patch: Partial<NewShiftReportInput>): boolean {
  const target = safeTrim(id);
  if (!target) return false;
  const next = loadShiftReports().map((report) =>
    report.id === target ? { ...report, ...patch, updatedAt: new Date().toISOString() } : report
  );
  if (!next.some((report) => report.id === target)) return false;
  return writeKV(STORAGE_KEY, next);
}

export function deleteShiftReport(id: string): boolean {
  const target = safeTrim(id);
  if (!target) return false;
  const kept = loadShiftReports().filter((report) => report.id !== target);
  if (kept.length === loadShiftReports().length) return false;
  return writeKV(STORAGE_KEY, kept);
}

export function reportsForModel(modelId: string): ShiftReport[] {
  const id = safeTrim(modelId);
  if (!id) return [];
  return loadShiftReports().filter((report) => report.modelId === id);
}

/* Model / team feeds: shared_all reports only — admin_only notes are never
   exposed outside the admin portal. */
export function sharedReportsForModels(modelIds: string[]): ShiftReport[] {
  const ids = new Set(modelIds.map((id) => safeTrim(id)).filter(Boolean));
  return loadShiftReports().filter(
    (report) => ids.has(report.modelId) && report.visibility === 'shared_all'
  );
}
