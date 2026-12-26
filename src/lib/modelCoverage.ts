/* My Team & Coverage — Step 1 data model (per model record).
   Two fields, both defaulted safely on load and persisted through the shared
   snapshot store (minicookies_snapshot in localStorage, baseline
   projectSnapshot.json) so they export/import with projectSnapshot.json:

   - realAssignments : Admin-only actual staff map per platform/account and
     shift. NEVER read by the Model portal.
   - coverageDisplay : the model-facing projection with a displayMode
     ('mirror_real' | 'universal_preset' | 'custom_override') and per-platform
     slots for Streams, Off-Platform Apps and OnlyFans & Subscription
     Platforms.

   Zero Supabase, zero network. */

import { readKV, writeKV } from '@/lib/snapshotStore';
import { safeArr, safeObj, safeTrim } from '@/lib/strings';
import { newId } from '@/lib/modelSettings';

/* ---------- Types ---------- */

export type CoverageDisplayMode = 'mirror_real' | 'universal_preset' | 'custom_override';

export const COVERAGE_DISPLAY_MODES: CoverageDisplayMode[] = [
  'mirror_real',
  'universal_preset',
  'custom_override',
];

export const COVERAGE_MODE_LABEL: Record<CoverageDisplayMode, string> = {
  mirror_real: 'Mirrored from agency',
  universal_preset: 'Universal preset',
  custom_override: 'Custom coverage',
};

export type CoverageArea = 'streams' | 'off_platform' | 'subscription';

export const COVERAGE_AREA_LABEL: Record<CoverageArea, string> = {
  streams: 'Streams',
  off_platform: 'Off-Platform Apps',
  subscription: 'OnlyFans & Subscription Platforms',
};

export type CoverageSlotStatus = 'covered' | 'needs_cover' | 'hidden';

export interface CoverageSlot {
  id: string;
  area: CoverageArea;
  platform: string;
  roleLabel: string;
  memberName: string;
  status: CoverageSlotStatus;
}

export interface CoverageDisplay {
  displayMode: CoverageDisplayMode;
  presetLabel: string;
  slots: CoverageSlot[];
  updatedAt: string;
}

export interface RealAssignmentEntry {
  id: string;
  area: CoverageArea;
  platform: string;
  /** ISO yyyy-mm-dd when tied to a shift; '' for always-on account coverage. */
  shiftDate: string;
  role: string;
  memberId: string;
  memberName: string;
  note: string;
}

export interface RealAssignments {
  entries: RealAssignmentEntry[];
  updatedAt: string;
}

/* ---------- Storage keys (per model) ---------- */

const coverageKey = (creatorId: string) => 'minicookies_coverage_display_' + safeTrim(creatorId);
const realKey = (creatorId: string) => 'minicookies_real_assignments_' + safeTrim(creatorId);

/* ---------- Normalizers (defaulted safely on load) ---------- */

function normalizeArea(value: unknown): CoverageArea {
  const raw = safeTrim(value);
  if (raw === 'off_platform' || raw === 'subscription') return raw;
  return 'streams';
}

function normalizeSlotStatus(value: unknown): CoverageSlotStatus {
  const raw = safeTrim(value);
  if (raw === 'needs_cover' || raw === 'hidden') return raw;
  return 'covered';
}

function normalizeSlot(raw: unknown): CoverageSlot | null {
  const source = safeObj(raw);
  const platform = safeTrim(source.platform);
  if (!platform) return null;
  return {
    id: safeTrim(source.id) || newId(),
    area: normalizeArea(source.area),
    platform,
    roleLabel: safeTrim(source.roleLabel) || 'Team',
    memberName: safeTrim(source.memberName),
    status: normalizeSlotStatus(source.status),
  };
}

export function normalizeCoverageDisplay(raw: unknown): CoverageDisplay {
  const source = safeObj(raw);
  const mode = COVERAGE_DISPLAY_MODES.find((entry) => entry === source.displayMode) ?? 'mirror_real';
  return {
    displayMode: mode,
    presetLabel: safeTrim(source.presetLabel),
    slots: safeArr(source.slots, normalizeSlot),
    updatedAt: safeTrim(source.updatedAt),
  };
}

function normalizeRealEntry(raw: unknown): RealAssignmentEntry | null {
  const source = safeObj(raw);
  const platform = safeTrim(source.platform);
  const role = safeTrim(source.role);
  if (!platform || !role) return null;
  return {
    id: safeTrim(source.id) || newId(),
    area: normalizeArea(source.area),
    platform,
    shiftDate: safeTrim(source.shiftDate),
    role,
    memberId: safeTrim(source.memberId),
    memberName: safeTrim(source.memberName),
    note: safeTrim(source.note),
  };
}

export function normalizeRealAssignments(raw: unknown): RealAssignments {
  const source = safeObj(raw);
  return {
    entries: safeArr(source.entries, normalizeRealEntry),
    updatedAt: safeTrim(source.updatedAt),
  };
}

/* ---------- Loaders ---------- */

export function loadCoverageDisplay(creatorId: string): CoverageDisplay {
  return normalizeCoverageDisplay(readKV<unknown>(coverageKey(creatorId), null));
}

export function saveCoverageDisplay(creatorId: string, display: CoverageDisplay): boolean {
  return writeKV(coverageKey(creatorId), {
    ...display,
    slots: display.slots.map((slot) => ({ ...slot, id: slot.id || newId() })),
    updatedAt: new Date().toISOString(),
  });
}

/* Admin-only — the Model portal never calls this. */
export function loadRealAssignments(creatorId: string): RealAssignments {
  return normalizeRealAssignments(readKV<unknown>(realKey(creatorId), null));
}

/* Admin-only — the Model portal never calls this. */
export function saveRealAssignments(creatorId: string, assignments: RealAssignments): boolean {
  return writeKV(realKey(creatorId), {
    ...assignments,
    entries: assignments.entries.map((entry) => ({ ...entry, id: entry.id || newId() })),
    updatedAt: new Date().toISOString(),
  });
}

/* Both fields for one model record, defaulted safely — used by any surface
   that needs the full pair without knowing whether it was saved before. */
export function coverageFieldsFor(creatorId: string): {
  realAssignments: RealAssignments;
  coverageDisplay: CoverageDisplay;
} {
  const id = safeTrim(creatorId);
  return {
    realAssignments: id ? loadRealAssignments(id) : { entries: [], updatedAt: '' },
    coverageDisplay: id
      ? loadCoverageDisplay(id)
      : { displayMode: 'mirror_real', presetLabel: '', slots: [], updatedAt: '' },
  };
}

/* Model-facing summary for the dashboard pill: a short status line. */
export function coverageSummaryLine(display: CoverageDisplay | null): string {
  if (!display) return COVERAGE_MODE_LABEL.mirror_real;
  return COVERAGE_MODE_LABEL[display.displayMode];
}
