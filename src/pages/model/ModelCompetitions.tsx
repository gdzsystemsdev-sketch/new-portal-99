import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  ArrowLeft,
  BarChart3,
  CalendarDays,
  ChevronRight,
  ClipboardList,
  Clock,
  FileText,
  Gift,
  ScrollText,
  Target,
  Trophy,
  Wallet,
  X,
  type LucideIcon,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { useModelPortal } from '@/components/ModelPortalProvider';
import { SANDBOX_CREATOR_ID } from '@/lib/creatorStore';
import { loadNotes, saveNotes, type CompetitionNote } from '@/lib/modelCompetitions';
import {
  cashBonusSummary,
  fmtAwardDate,
  fmtDdMmYyyyDate,
  finalRankFor,
  loadMyAwards,
  loadMyCompetitions,
  milestoneOutcomeFor,
  myProgressValue,
  type MilestoneOutcome,
} from '@/lib/modelCompetitionsData';
import type { CompetitionAward, ExtendedCompetition } from '@/lib/competitionsAwards';
import { subscribe } from '@/lib/snapshotStore';

type Panel = 'challenges' | 'history' | 'rewards' | 'notes' | null;

const QUICK_LINKS: Array<{ key: Exclude<Panel, null>; title: string; subtitle: string; icon: LucideIcon }> = [
  { key: 'challenges', title: 'My Challenges', subtitle: 'You are automatically entered in every competition that includes you', icon: Trophy },
  { key: 'history', title: 'Competition History', subtitle: 'Past results, settled awards & receipts', icon: ClipboardList },
  { key: 'rewards', title: 'Rewards', subtitle: 'What each open competition pays out', icon: Gift },
  { key: 'notes', title: 'Rules & Strategy Notes', subtitle: 'How scoring works & your personal competition notes', icon: ScrollText },
];

const METRIC_LABEL: Record<ExtendedCompetition['metricType'], string> = {
  tokens: 'Total Tokens',
  revenue_usd: 'Gross Revenue (USD)',
  stream_hours: 'Streaming Hours',
  consistent_shifts: 'Consistent Shifts',
};

const CADENCE_LABEL: Record<ExtendedCompetition['cadence'], string> = {
  daily: 'Daily',
  weekly: 'Weekly',
  monthly: 'Monthly',
  custom: 'Custom',
};

const STATUS_LABEL: Record<ExtendedCompetition['status'], string> = {
  upcoming: 'Upcoming',
  active: 'Active',
  completed: 'Completed',
};

const AWARD_STATUS_LABEL: Record<CompetitionAward['status'], string> = {
  pending: 'Pending',
  paid: 'Paid',
  fulfilled: 'Fulfilled',
};

function awardPillClass(status: CompetitionAward['status']): string {
  if (status === 'pending') return 'border-amber-400/40 bg-amber-400/10 text-amber-300';
  if (status === 'paid') return 'border-emerald-400/40 bg-emerald-400/10 text-emerald-300';
  return 'border-[#FF1493]/40 bg-[#FF1493]/10 text-[#FF1493]';
}

function money(value: number): string {
  if (!Number.isFinite(value)) return '—';
  return value.toLocaleString('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  });
}

/* ---------- page chrome (matches the portal shell) ---------- */

function SubViewShell({ title, subtitle, onBack, children, action }: { title: string; subtitle: string; onBack: () => void; children: ReactNode; action?: ReactNode }) {
  return (
    <div className="w-full space-y-6">
      <button
        onClick={onBack}
        className="flex min-h-[48px] items-center gap-2 rounded-xl px-1 text-base font-semibold text-[#FF1493] transition-colors hover:text-white"
      >
        <ArrowLeft size={20} /> Back to Competitions
      </button>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-[25px] font-bold leading-tight text-white">{title}</h1>
          <p className="mt-2 max-w-2xl text-base leading-relaxed text-[#888888]">{subtitle}</p>
        </div>
        {action}
      </div>
      {children}
    </div>
  );
}

function Tabs({ items, active, onChange }: { items: string[]; active: string; onChange: (value: string) => void }) {
  return (
    <div className="flex gap-2 overflow-x-auto pb-1">
      {items.map((item) => (
        <button
          key={item}
          onClick={() => onChange(item)}
          className={`min-h-[48px] shrink-0 rounded-full border px-4 text-sm font-semibold transition-colors ${
            active === item
              ? 'border-[#FF1493]/60 bg-[#FF1493]/15 text-[#FF1493]'
              : 'border-white/10 bg-[#0A0A0A] text-[#888888] hover:text-white'
          }`}
        >
          {item}
        </button>
      ))}
    </div>
  );
}

function EmptyState({ icon: Icon, text }: { icon: LucideIcon; text: string }) {
  return (
    <div className="flex min-h-[150px] flex-col items-center justify-center rounded-2xl border border-dashed border-white/10 bg-[#0A0A0A] p-8 text-center">
      <Icon size={25} className="text-[#FF1493]" />
      <p className="mt-3 text-base leading-relaxed text-[#888888]">{text}</p>
    </div>
  );
}

function StatusPill({ status }: { status: ExtendedCompetition['status'] }) {
  const isActive = status === 'active';
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold ${
        isActive
          ? 'border-[#FF1493]/40 bg-[#FF1493]/10 text-[#FF1493]'
          : 'border-white/15 bg-white/5 text-[#888888]'
      }`}
    >
      {isActive ? <Clock size={12} /> : <CalendarDays size={12} />}
      {STATUS_LABEL[status]}
    </span>
  );
}

/* ---------- shared data hook ---------- */

function useCompetitionData(creatorId: string) {
  const [tick, setTick] = useState(0);
  const reload = useCallback(() => setTick((t) => t + 1), []);

  useEffect(() => {
    const unsubscribe = subscribe(reload);
    const onStorage = (event: StorageEvent) => {
      if (event.key && event.key.startsWith('minicookies_')) reload();
    };
    window.addEventListener('storage', onStorage);
    return () => {
      unsubscribe();
      window.removeEventListener('storage', onStorage);
    };
  }, [reload]);

  return useMemo(() => {
    void tick;
    return {
      competitions: loadMyCompetitions(creatorId),
      awards: loadMyAwards(creatorId),
    };
  }, [creatorId, tick]);
}

/* ---------- hub ---------- */

export default function ModelCompetitions() {
  const { creatorId } = useModelPortal();
  const effectiveCreatorId = creatorId ?? SANDBOX_CREATOR_ID;
  const [panel, setPanel] = useState<Panel>(null);
  const [notes, setNotes] = useState<CompetitionNote[]>([]);
  const { competitions, awards } = useCompetitionData(effectiveCreatorId);

  useEffect(() => {
    setNotes(loadNotes(effectiveCreatorId));
  }, [effectiveCreatorId]);

  const saveNoteList = (next: CompetitionNote[]) => {
    if (!saveNotes(effectiveCreatorId, next)) setStorageErrorNote();
    setNotes(next);
  };
  const setStorageErrorNote = () => {
    /* Storage-full: notes are the only model-side write on this page. */
    setSaveError('Storage may be full. This note could not be saved.');
  };
  const [saveError, setSaveError] = useState('');

  if (panel === 'challenges') {
    return <ChallengesView creatorId={effectiveCreatorId} competitions={competitions} onBack={() => setPanel(null)} />;
  }
  if (panel === 'history') {
    return <HistoryView creatorId={effectiveCreatorId} competitions={competitions} awards={awards} onBack={() => setPanel(null)} />;
  }
  if (panel === 'rewards') {
    return <RewardsView competitions={competitions} awards={awards} onBack={() => setPanel(null)} />;
  }
  if (panel === 'notes') {
    return (
      <NotesView
        notes={notes}
        saveError={saveError}
        onBack={() => setPanel(null)}
        onSave={saveNoteList}
        onDismissError={() => setSaveError('')}
      />
    );
  }

  const activeCount = competitions.filter((c) => c.status === 'active').length;
  const pendingAwards = awards.filter((a) => a.status === 'pending').length;

  return (
    <div className="w-full space-y-8">
      {saveError && (
        <button onClick={() => setSaveError('')} className="flex w-full items-center justify-between rounded-2xl border border-amber-400/30 bg-amber-400/10 px-4 py-3 text-left text-sm text-amber-200">
          <span>{saveError}</span>
          <X size={17} />
        </button>
      )}
      <section className="rounded-3xl border border-white/10 bg-[#0A0A0A] p-6 sm:p-8">
        <div className="flex items-start gap-4">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#FF1493] text-black">
            <Trophy size={23} />
          </span>
          <div className="min-w-0">
            <h1 className="text-[25px] font-bold leading-tight text-white">Competitions</h1>
            <p className="mt-2 text-base leading-relaxed text-[#888888]">
              You are auto-enrolled in every competition that includes you — hit the milestone and claim your reward.
            </p>
          </div>
        </div>
        <p className="mt-5 text-sm text-[#666666]">
          {effectiveCreatorId === SANDBOX_CREATOR_ID ? 'Sandbox preview' : 'Your private creator workspace'}
        </p>
      </section>

      <section className="grid grid-cols-2 gap-3">
        <SummaryTile label="Active Competitions" value={String(activeCount)} accent />
        <SummaryTile label="Awards Pending Settlement" value={String(pendingAwards)} />
      </section>

      <section>
        <p className="mb-4 text-xs font-bold uppercase tracking-[0.24em] text-[#888888]">Quick Links</p>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
          {QUICK_LINKS.map((link) => {
            const Icon = link.icon;
            return (
              <button
                key={link.key}
                onClick={() => setPanel(link.key)}
                className="group flex min-h-[142px] flex-col items-start justify-between rounded-2xl border border-white/10 bg-[#0A0A0A] p-4 text-left transition-all hover:-translate-y-0.5 hover:border-[#FF1493]/60 hover:bg-[#111111] sm:min-h-[154px] sm:p-5"
              >
                <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#FF1493] text-black transition-transform group-hover:scale-105">
                  <Icon size={20} />
                </span>
                <span className="mt-5 block">
                  <span className="block text-base font-bold leading-tight text-white sm:text-[17px]">{link.title}</span>
                  <span className="mt-1 block line-clamp-2 text-sm leading-snug text-[#888888]">{link.subtitle}</span>
                </span>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
}

function SummaryTile({ label, value, accent = false }: { label: string; value: string; accent?: boolean }) {
  return (
    <div className={`rounded-2xl border p-4 ${accent ? 'border-[#FF1493]/40 bg-[#FF1493]/5' : 'border-white/10 bg-[#0A0A0A]'}`}>
      <p className="text-xs text-[#888888]">{label}</p>
      <p className={`mt-1 text-xl font-bold ${accent ? 'text-[#FF1493]' : 'text-white'}`}>{value}</p>
    </div>
  );
}

/* ---------- 1. My Challenges (auto-enrolled, no join flow) ---------- */

const CHALLENGE_FILTERS = ['All', 'Active', 'Upcoming', 'Completed'] as const;
const STATUS_BY_FILTER: Partial<Record<string, ExtendedCompetition['status']>> = {
  Active: 'active',
  Upcoming: 'upcoming',
  Completed: 'completed',
};

function ChallengesView({
  creatorId,
  competitions,
  onBack,
}: {
  creatorId: string;
  competitions: ExtendedCompetition[];
  onBack: () => void;
}) {
  const [tab, setTab] = useState<string>('All');
  const sorted = useMemo(() => {
    const order: Record<ExtendedCompetition['status'], number> = { active: 0, upcoming: 1, completed: 2 };
    return [...competitions].sort((a, b) => order[a.status] - order[b.status] || a.startDateIso.localeCompare(b.startDateIso));
  }, [competitions]);
  const statusFilter = STATUS_BY_FILTER[tab] ?? null;
  const visible = sorted.filter((c) => statusFilter === null || c.status === statusFilter);

  return (
    <SubViewShell title="My Challenges" subtitle="Hit the milestone and claim your reward" onBack={onBack}>
      <Tabs items={[...CHALLENGE_FILTERS]} active={tab} onChange={setTab} />
      {visible.length === 0 ? (
        <EmptyState
          icon={Trophy}
          text={
            competitions.length === 0
              ? 'No competitions include you yet — when the agency opens one for you, it appears here automatically.'
              : 'Nothing under this filter right now.'
          }
        />
      ) : (
        <div className="space-y-4">
          {visible.map((competition) => (
            <ChallengeCard key={competition.id} creatorId={creatorId} competition={competition} />
          ))}
        </div>
      )}
    </SubViewShell>
  );
}

function ChallengeCard({ creatorId, competition }: { creatorId: string; competition: ExtendedCompetition }) {
  const value = myProgressValue(creatorId, competition.id);
  const target = competition.ruleMode === 'milestone_target' ? competition.targetValue : null;
  const hasMilestone = value !== null && target !== null;
  const pct = hasMilestone && target !== null && target > 0 ? Math.min(100, Math.round((value / target) * 100)) : null;
  const remaining = hasMilestone && target !== null ? Math.max(target - value, 0) : null;
  const isCash = competition.rewardKind === 'cash_bonus';

  return (
    <article className="rounded-2xl border border-white/10 bg-[#0A0A0A] p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <h2 className="text-lg font-bold text-white">{competition.title}</h2>
        <div className="flex flex-wrap gap-2">
          <span className="rounded-full border border-white/15 bg-white/5 px-3 py-1 text-xs font-semibold text-[#888888]">
            {CADENCE_LABEL[competition.cadence]}
          </span>
          <StatusPill status={competition.status} />
        </div>
      </div>
      <p className="mt-2 text-sm text-[#888888]">
        {fmtDdMmYyyyDate(competition.startDateIso)} – {fmtDdMmYyyyDate(competition.endDateIso)}
      </p>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <span className="rounded-full border border-sky-400/30 bg-sky-400/10 px-3 py-1 text-xs font-semibold text-sky-300">
          {METRIC_LABEL[competition.metricType]}
        </span>
        <span className="rounded-full border border-white/15 bg-white/5 px-3 py-1 text-xs font-semibold text-[#888888]">
          {competition.ruleMode === 'highest_rank'
            ? 'Highest Rank'
            : `Milestone Target · ${fmtTarget(competition.targetValue)}`}
        </span>
      </div>

      {competition.status === 'active' && (
        <div className="mt-5">
          {value === null || target === null ? (
            <p className="flex min-h-[52px] items-center justify-center rounded-xl border border-white/10 bg-[#111111] text-center text-sm font-semibold text-[#888888]">
              {target !== null
                ? `Target ${fmtTarget(target)} — no metrics logged yet`
                : 'Ranked on the live leaderboard — no metrics logged yet'}
            </p>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                <span className="text-[#888888]">
                  <span className="font-semibold text-white">{fmtValue(value, competition.metricType)}</span> of{' '}
                  {fmtTarget(target, competition.metricType)}
                </span>
                <span className="font-bold text-[#FF1493]">
                  {remaining !== null && remaining > 0
                    ? `${fmtValue(remaining, competition.metricType)} to go`
                    : 'Target hit'}
                </span>
              </div>
              <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-white/10">
                <div className="h-full rounded-full bg-[#FF1493] transition-all duration-500" style={{ width: `${pct ?? 0}%` }} />
              </div>
            </>
          )}
        </div>
      )}

      <div className="mt-5 flex flex-wrap items-center gap-2">
        <span
          className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold ${
            isCash ? 'border-[#FF1493]/40 bg-[#FF1493]/10 text-[#FF1493]' : 'border-white/15 bg-white/5 text-[#888888]'
          }`}
        >
          {isCash ? <Wallet size={12} /> : <Gift size={12} />}
          {competition.rewardLabel}
        </span>
        {isCash && competition.rewardCashUsd > 0 && (
          <span className="rounded-full border border-[#FF1493]/40 bg-[#FF1493]/10 px-3 py-1 text-xs font-bold text-[#FF1493]">
            +{money(competition.rewardCashUsd)}
          </span>
        )}
      </div>
    </article>
  );
}

function fmtTarget(target: number | null, metricType?: ExtendedCompetition['metricType']): string {
  if (target === null || !Number.isFinite(target)) return '—';
  if (!metricType) return target.toLocaleString('en-US');
  if (metricType === 'revenue_usd') return money(target);
  if (metricType === 'stream_hours') return `${target.toLocaleString('en-US')} hrs`;
  if (metricType === 'consistent_shifts') return `${target.toLocaleString('en-US')} shifts`;
  return target.toLocaleString('en-US');
}

function fmtValue(value: number, metricType: ExtendedCompetition['metricType']): string {
  if (metricType === 'revenue_usd') return money(value);
  if (metricType === 'stream_hours') return `${value.toLocaleString('en-US', { maximumFractionDigits: 1 })} hrs`;
  if (metricType === 'consistent_shifts') return `${Math.round(value).toLocaleString('en-US')} shifts`;
  return Math.round(value).toLocaleString('en-US');
}

/* ---------- 2. Competition History (settled awards ledger) ---------- */

const HISTORY_FILTERS = ['All', 'Cash', 'Non-Cash', 'Pending', 'Paid', 'Fulfilled'] as const;
type HistoryFilter = (typeof HISTORY_FILTERS)[number];

function HistoryView({
  creatorId,
  competitions,
  awards,
  onBack,
}: {
  creatorId: string;
  competitions: ExtendedCompetition[];
  awards: CompetitionAward[];
  onBack: () => void;
}) {
  const [tab, setTab] = useState<HistoryFilter>('All');
  const totals = cashBonusSummary(awards);

  const visible = awards.filter((award) => {
    if (tab === 'All') return true;
    if (tab === 'Cash') return award.payoutKind === 'cash_payout';
    if (tab === 'Non-Cash') return award.payoutKind === 'non_cash_prize';
    return award.status === tab.toLowerCase();
  });

  return (
    <SubViewShell
      title="Competition History"
      subtitle="Past competitions, your final outcome, and how each reward was settled by the agency"
      onBack={onBack}
    >
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <SummaryTile label="Cash Bonuses Paid" value={money(totals.paidCash)} />
        <SummaryTile label="Cash Bonuses Pending" value={money(totals.pendingCash)} />
        <SummaryTile label="Awards Received" value={String(awards.length)} />
      </div>

      <Tabs items={[...HISTORY_FILTERS]} active={tab} onChange={(value) => setTab(value as HistoryFilter)} />

      {visible.length === 0 ? (
        <EmptyState
          icon={ClipboardList}
          text="No settled competition rewards here yet — winners are recorded once the agency issues each award."
        />
      ) : (
        <div className="space-y-4">
          {visible.map((award) => {
            const isCash = award.payoutKind === 'cash_payout';
            const competition = competitions.find((c) => c.id === award.competitionId);
            return (
              <article key={award.id} className="rounded-2xl border border-white/10 bg-[#0A0A0A] p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 className="text-lg font-bold text-white">{award.competitionTitle}</h2>
                    <p className="mt-1 text-sm text-[#888888]">Awarded {fmtAwardDate(award.awardedAtIso)}</p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold ${
                        isCash ? 'border-[#FF1493]/40 bg-[#FF1493]/10 text-[#FF1493]' : 'border-white/15 bg-white/5 text-[#888888]'
                      }`}
                    >
                      {isCash ? <Wallet size={12} /> : <Gift size={12} />}
                      {isCash ? 'Cash Bonus' : 'Non-Cash Prize'}
                    </span>
                    <span className={`rounded-full border px-3 py-1 text-xs font-semibold ${awardPillClass(award.status)}`}>
                      {AWARD_STATUS_LABEL[award.status]}
                    </span>
                  </div>
                </div>

                <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="rounded-xl border border-white/10 bg-[#111111] p-3">
                    <p className="text-xs text-[#888888]">Outcome</p>
                    <p className="mt-1 text-sm font-semibold text-white">{outcomeText(creatorId, competition)}</p>
                  </div>
                  <div className="rounded-xl border border-white/10 bg-[#111111] p-3">
                    <p className="text-xs text-[#888888]">Reward</p>
                    <p className="mt-1 text-sm font-semibold text-white">
                      {isCash ? `+${money(award.cashPayoutUsd)}` : award.rewardLabel}
                    </p>
                  </div>
                </div>

                {isCash && (
                  <Link
                    to="/model/statistics"
                    className="mt-3 inline-flex min-h-[48px] items-center gap-2 rounded-xl border border-[#FF1493]/40 bg-[#FF1493]/10 px-4 text-sm font-semibold text-[#FF1493] transition-colors hover:bg-[#FF1493]/20"
                  >
                    <BarChart3 size={16} />
                    View in Earnings
                    <ChevronRight size={14} />
                  </Link>
                )}

                <div className="mt-3 flex items-center gap-2 border-t border-white/10 pt-3">
                  <FileText size={12} className="shrink-0 text-[#666666]" />
                  <span className="shrink-0 text-xs text-[#666666]">Reference</span>
                  <code className="truncate font-mono text-xs text-[#888888]">{award.id}</code>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </SubViewShell>
  );
}

function outcomeText(creatorId: string, competition: ExtendedCompetition | undefined): string {
  if (!competition) return '—';
  if (competition.ruleMode === 'highest_rank') {
    const { rank, of } = finalRankFor(creatorId, competition);
    if (rank === null || of === 0) return '—';
    return `Final Rank ${rank} of ${of}`;
  }
  const outcome: MilestoneOutcome = milestoneOutcomeFor(creatorId, competition);
  if (outcome === 'hit') return 'Milestone Hit';
  if (outcome === 'missed') return 'Milestone Missed';
  return '—';
}

/* ---------- 3. Rewards (read-only; agency settles every award) ---------- */

function RewardsView({
  competitions,
  awards,
  onBack,
}: {
  competitions: ExtendedCompetition[];
  awards: CompetitionAward[];
  onBack: () => void;
}) {
  const open = competitions.filter((c) => c.status !== 'completed');
  const totals = cashBonusSummary(awards);

  return (
    <SubViewShell
      title="Rewards"
      subtitle="Hit the milestone and claim your reward — every award is arranged and settled by the agency"
      onBack={onBack}
    >
      {open.length === 0 ? (
        <EmptyState icon={Trophy} text="No open competitions right now" />
      ) : (
        <div className="space-y-4">
          {open.map((competition) => {
            const isCash = competition.rewardKind === 'cash_bonus';
            return (
              <article key={competition.id} className="rounded-2xl border border-white/10 bg-[#0A0A0A] p-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h2 className="text-lg font-bold text-white">{competition.title}</h2>
                  <StatusPill status={competition.status} />
                </div>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold ${
                      isCash ? 'border-[#FF1493]/40 bg-[#FF1493]/10 text-[#FF1493]' : 'border-white/15 bg-white/5 text-[#888888]'
                    }`}
                  >
                    {isCash ? <Wallet size={12} /> : <Gift size={12} />}
                    {competition.rewardLabel}
                  </span>
                  {isCash && competition.rewardCashUsd > 0 && (
                    <span className="rounded-full border border-[#FF1493]/40 bg-[#FF1493]/10 px-3 py-1 text-xs font-bold text-[#FF1493]">
                      +{money(competition.rewardCashUsd)}
                    </span>
                  )}
                </div>
                <p className="mt-3 text-sm leading-relaxed text-[#888888]">
                  {isCash
                    ? 'Won cash bonuses appear in your Earnings under Competition Bonuses and follow your normal payout cycle.'
                    : 'Non-cash prizes are arranged and fulfilled by the agency — they do not count toward your cash balance.'}
                </p>
              </article>
            );
          })}
        </div>
      )}

      {awards.length > 0 && (
        <div className="rounded-2xl border border-white/10 bg-[#0A0A0A] p-5">
          <h2 className="text-base font-bold text-white">Your settled awards</h2>
          <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
            <SummaryTile label="Cash Paid" value={money(totals.paidCash)} />
            <SummaryTile label="Cash Pending" value={money(totals.pendingCash)} />
            <SummaryTile label="Awards" value={String(awards.length)} />
          </div>
        </div>
      )}
    </SubViewShell>
  );
}

/* ---------- 4. Rules & Strategy Notes ---------- */

const FAIR_PLAY_RULES = [
  {
    title: 'Auto-enrolled in every competition',
    body: 'You never have to join. Every competition the agency opens for your roster includes you automatically, and your logged metrics are your entry.',
  },
  {
    title: 'Uniform split for everyone',
    body: 'Every creator in a challenge competes on the same agency split. Nothing about your rate changes mid-competition, and results are read from the same ledger for all entrants.',
  },
  {
    title: 'One metric per challenge',
    body: 'Each challenge tracks exactly one metric — tokens, gross revenue, streaming hours, or consistent shifts. Only that metric counts toward the milestone.',
  },
  {
    title: 'Fair play only',
    body: 'Self-purchasing, bot traffic, or coordinating fake activity is not allowed. Standings built on manipulated numbers are removed, and rewards are cancelled.',
  },
];

function NotesView({
  notes,
  saveError,
  onBack,
  onSave,
  onDismissError,
}: {
  notes: CompetitionNote[];
  saveError: string;
  onBack: () => void;
  onSave: (notes: CompetitionNote[]) => void;
  onDismissError: () => void;
}) {
  const [tab, setTab] = useState('Fair Play & Split Rules');
  const [adding, setAdding] = useState(false);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const add = () => {
    if (!title.trim() || !body.trim()) return;
    onSave([{ id: `note-${Date.now()}`, title: title.trim(), body: body.trim(), created_at: new Date().toISOString() }, ...notes]);
    setTitle('');
    setBody('');
    setAdding(false);
  };

  return (
    <SubViewShell
      title="Rules & Strategy Notes"
      subtitle="How scoring and splits work, plus your own private strategy notes for the next challenge."
      onBack={onBack}
      action={
        tab === 'My Competition Strategy' ? (
          <button
            onClick={() => setAdding((value) => !value)}
            className="flex min-h-[50px] items-center gap-2 rounded-xl bg-[#FF1493] px-4 text-sm font-bold text-black"
          >
            <Target size={17} /> Add Note
          </button>
        ) : undefined
      }
    >
      {saveError && (
        <button onClick={onDismissError} className="flex w-full items-center justify-between rounded-2xl border border-amber-400/30 bg-amber-400/10 px-4 py-3 text-left text-sm text-amber-200">
          <span>{saveError}</span>
          <X size={17} />
        </button>
      )}
      <Tabs items={['Fair Play & Split Rules', 'My Competition Strategy']} active={tab} onChange={setTab} />

      {tab === 'Fair Play & Split Rules' ? (
        <div className="space-y-3">
          {FAIR_PLAY_RULES.map((rule) => (
            <article key={rule.title} className="rounded-2xl border border-white/10 bg-[#0A0A0A] p-5">
              <div className="flex items-start gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FF1493]/15 text-[#FF1493]">
                  <ScrollText size={18} />
                </span>
                <div>
                  <h2 className="text-base font-bold text-white">{rule.title}</h2>
                  <p className="mt-2 text-base leading-relaxed text-[#888888]">{rule.body}</p>
                </div>
              </div>
            </article>
          ))}
        </div>
      ) : (
        <>
          {adding && (
            <div className="rounded-2xl border border-white/10 bg-[#0A0A0A] p-5">
              <label className="block text-sm font-semibold text-white">
                Note title
                <input
                  value={title}
                  onChange={(event) => setTitle(event.target.value)}
                  placeholder="A strategy to remember"
                  className="mt-2 min-h-[50px] w-full rounded-xl border border-white/10 bg-[#111111] px-3 text-base font-normal text-white outline-none placeholder:text-[#555555] focus:border-[#FF1493]"
                />
              </label>
              <label className="mt-4 block text-sm font-semibold text-white">
                Details
                <textarea
                  value={body}
                  onChange={(event) => setBody(event.target.value)}
                  rows={4}
                  placeholder="Write your competition plan here"
                  className="mt-2 w-full resize-none rounded-xl border border-white/10 bg-[#111111] p-3 text-base font-normal text-white outline-none placeholder:text-[#555555] focus:border-[#FF1493]"
                />
              </label>
              <button
                onClick={add}
                disabled={!title.trim() || !body.trim()}
                className="mt-4 min-h-[50px] rounded-xl bg-[#FF1493] px-5 text-sm font-bold text-black disabled:opacity-40"
              >
                Save Note
              </button>
            </div>
          )}
          {notes.length === 0 ? (
            <EmptyState icon={FileText} text="No competition notes added yet" />
          ) : (
            <div className="space-y-3">
              {notes.map((note) => (
                <article key={note.id} className="rounded-2xl border border-white/10 bg-[#0A0A0A] p-5">
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <h2 className="text-base font-bold text-white">{note.title}</h2>
                      <p className="mt-2 whitespace-pre-wrap text-base leading-relaxed text-[#888888]">{note.body}</p>
                      <p className="mt-3 text-xs text-[#666666]">{fmtDdMmYyyyDate(note.created_at.slice(0, 10))}</p>
                    </div>
                    <button
                      onClick={() => onSave(notes.filter((entry) => entry.id !== note.id))}
                      className="rounded-xl p-2 text-[#888888] hover:text-red-300"
                      aria-label="Delete note"
                    >
                      <X size={17} />
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </>
      )}
    </SubViewShell>
  );
}
