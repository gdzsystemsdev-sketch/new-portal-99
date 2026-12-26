/* Model-side competition data layer — 100% local-only.
   Reads the same shared snapshot tables the Admin Competitions page writes
   (competitions, competition_progress, competition_awards) and scopes
   everything to one model. Auto-enrollment: a model competes in every
   competition whose audience includes models and whose eligible list is
   empty or contains her — there is no join/opt-in/accept flow anywhere.
   Zero Supabase, zero network. */

import {
  loadCompetitionAwards,
  loadExtendedCompetitions,
  type CompetitionAward,
  type ExtendedCompetition,
} from '@/lib/competitionsAwards';
import { readTable } from '@/lib/snapshotStore';
import { safeObj, safeTrim } from '@/lib/strings';

/* ---------- Date formatting (strict dd/mm/yyyy UI) ---------- */

export function fmtDdMmYyyyDate(dateIso: string): string {
  const [y, m, d] = safeTrim(dateIso).split('-').map(Number);
  if (!y || !m || !d) return safeTrim(dateIso) || '—';
  return (
    String(d).padStart(2, '0') +
    '/' +
    String(m).padStart(2, '0') +
    '/' +
    y
  );
}

/* Awarded stamps are full ISO timestamps — take the date part only. */
export function fmtAwardDate(value: string): string {
  const raw = safeTrim(value);
  return raw ? fmtDdMmYyyyDate(raw.slice(0, 10)) : '—';
}

/* ---------- Auto-enrolled competitions for one model ---------- */

export function isEligible(competition: ExtendedCompetition, modelId: string): boolean {
  const id = safeTrim(modelId);
  if (!id) return false;
  if (competition.audience !== 'models' && competition.audience !== 'both') return false;
  return competition.eligibleIds.length === 0 || competition.eligibleIds.includes(id);
}

export function loadMyCompetitions(modelId: string): ExtendedCompetition[] {
  const id = safeTrim(modelId);
  if (!id) return [];
  return loadExtendedCompetitions().filter((competition) => isEligible(competition, id));
}

/* ---------- Live progress (— fallback when no metrics exist) ---------- */

export function myProgressValue(modelId: string, competitionId: string): number | null {
  const row = readTable<Record<string, unknown>>('competition_progress')
    .map((entry) => safeObj(entry))
    .find(
      (entry) =>
        safeTrim(entry.competition_id) === safeTrim(competitionId) &&
        safeTrim(entry.creator_id) === safeTrim(modelId)
    );
  if (!row) return null;
  const value = Number(row.progress_value);
  return Number.isFinite(value) && value >= 0 ? value : null;
}

/* Participants who count toward the ranking: the competition's eligible list
   when set, otherwise everyone with a logged progress row for it. */
export function participantIdsFor(competition: ExtendedCompetition): string[] {
  if (competition.eligibleIds.length > 0) return competition.eligibleIds;
  const ids = new Set<string>();
  for (const raw of readTable<Record<string, unknown>>('competition_progress')) {
    const row = safeObj(raw);
    if (safeTrim(row.competition_id) !== competition.id) continue;
    const creatorId = safeTrim(row.creator_id);
    if (creatorId) ids.add(creatorId);
  }
  return [...ids];
}

export interface RankOutcome {
  rank: number | null;
  of: number;
}

/* Final rank among participants — 1 plus the number of participants strictly
   ahead, so ties share the same rank. */
export function finalRankFor(modelId: string, competition: ExtendedCompetition): RankOutcome {
  const id = safeTrim(modelId);
  const values = participantIdsFor(competition)
    .map((participantId) => ({
      id: participantId,
      value: myProgressValue(participantId, competition.id) ?? 0,
    }))
    .sort((a, b) => b.value - a.value);
  const mine = values.find((entry) => entry.id === id);
  if (!mine) return { rank: null, of: values.length };
  return { rank: values.filter((entry) => entry.value > mine.value).length + 1, of: values.length };
}

export type MilestoneOutcome = 'hit' | 'missed' | null;

export function milestoneOutcomeFor(
  modelId: string,
  competition: ExtendedCompetition
): MilestoneOutcome {
  if (competition.ruleMode !== 'milestone_target' || competition.targetValue === null) return null;
  const value = myProgressValue(modelId, competition.id);
  if (value === null) return null;
  return value >= competition.targetValue ? 'hit' : 'missed';
}

/* ---------- Awards ledger scoped to one model ---------- */

export function loadMyAwards(modelId: string): CompetitionAward[] {
  const id = safeTrim(modelId);
  if (!id) return [];
  return loadCompetitionAwards().filter((award) => safeTrim(award.recipientId) === id);
}

export interface CashBonusSummary {
  pendingCash: number;
  paidCash: number;
}

/* Only cash_payout awards count toward cash totals — non-cash prizes are
   tracked by fulfillment status and never enter any wallet figure. */
export function cashBonusSummary(awards: CompetitionAward[]): CashBonusSummary {
  let pendingCash = 0;
  let paidCash = 0;
  for (const award of awards) {
    if (award.payoutKind !== 'cash_payout') continue;
    if (award.status === 'pending') pendingCash += award.cashPayoutUsd;
    else paidCash += award.cashPayoutUsd;
  }
  return { pendingCash, paidCash };
}
