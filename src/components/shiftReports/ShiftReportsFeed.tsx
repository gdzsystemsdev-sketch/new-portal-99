import { PencilLine, StickyNote, Trash2 } from 'lucide-react';
import {
  CHANNEL_LABEL,
  CHANNEL_PILL_CLASS,
  ROLE_LABEL,
  STATUS_PILL_CLASS,
  VISIBILITY_LABEL,
  VISIBILITY_PILL_CLASS,
  fmtReportDate,
  type ShiftReport,
} from '@/lib/shiftReports';

interface ShiftReportsFeedProps {
  reports: ShiftReport[];
  emptyText: string;
  showModel?: boolean;
  modelName?: (id: string) => string;
  /** Admin controls: edit, visibility toggle and delete. */
  adminControls?: boolean;
  onEdit?: (report: ShiftReport) => void;
  onToggleVisibility?: (report: ShiftReport) => void;
  onDelete?: (id: string) => void;
}

export default function ShiftReportsFeed({
  reports,
  emptyText,
  showModel = true,
  modelName,
  adminControls = false,
  onEdit,
  onToggleVisibility,
  onDelete,
}: ShiftReportsFeedProps) {
  if (reports.length === 0) {
    return (
      <div className="flex min-h-[150px] flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-white/10 bg-[#0A0A0A] p-8 text-center">
        <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#FF1493]/15 text-[#FF1493]">
          <StickyNote size={20} />
        </span>
        <p className="max-w-sm text-sm leading-relaxed text-[#888888]">{emptyText}</p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {reports.map((report) => (
        <article key={report.id} className="rounded-2xl border border-white/10 bg-[#0A0A0A] p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex min-w-0 flex-wrap items-center gap-2">
              {showModel && (
                <span className="text-base font-bold text-white">
                  {modelName ? modelName(report.modelId) : report.modelId}
                </span>
              )}
              <span
                className={
                  'inline-block rounded-full border px-2.5 py-0.5 text-[10px] font-semibold ' +
                  CHANNEL_PILL_CLASS[report.channelType]
                }
              >
                {CHANNEL_LABEL[report.channelType]}
              </span>
              <span
                className={
                  'inline-block rounded-full border px-2.5 py-0.5 text-[10px] font-semibold ' +
                  STATUS_PILL_CLASS[report.status]
                }
              >
                {report.status}
              </span>
              <span
                className={
                  'inline-block rounded-full border px-2.5 py-0.5 text-[10px] font-semibold ' +
                  VISIBILITY_PILL_CLASS[report.visibility]
                }
              >
                {VISIBILITY_LABEL[report.visibility]}
              </span>
            </div>
            <span className="shrink-0 text-xs text-[#666666]">
              {fmtReportDate(report.date)}
              {safeShiftSlot(report) ? ' · ' + safeShiftSlot(report) : ''}
            </span>
          </div>

          <p className="mt-2 text-sm text-[#888888]">
            {report.platform ? (
              <>
                Platform: <span className="text-white">{report.platform}</span> ·{' '}
              </>
            ) : null}
            Logged by {report.authorLabel} ({ROLE_LABEL[report.authorRole]})
          </p>

          {report.summaryNotes && (
            <p className="mt-3 whitespace-pre-wrap text-sm leading-relaxed text-white">
              {report.summaryNotes}
            </p>
          )}

          {report.handoffNotes && (
            <div className="mt-3 rounded-xl border border-white/10 bg-[#111111] p-3">
              <p className="text-[10px] font-bold uppercase tracking-wide text-[#888888]">
                Handoff Notes for the Next Shift
              </p>
              <p className="mt-1.5 whitespace-pre-wrap text-sm leading-relaxed text-[#BBBBBB]">
                {report.handoffNotes}
              </p>
            </div>
          )}

          {adminControls && (
            <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-white/5 pt-3">
              <button
                type="button"
                onClick={() => onEdit?.(report)}
                className="flex min-h-[40px] items-center gap-1.5 rounded-lg border border-white/10 bg-[#111111] px-3 text-xs font-semibold text-[#888888] transition-colors hover:border-[#FF1493]/50 hover:text-white"
              >
                <PencilLine size={13} /> Edit / Add Notes
              </button>
              <button
                type="button"
                onClick={() => onToggleVisibility?.(report)}
                className="flex min-h-[40px] items-center gap-1.5 rounded-lg border border-white/10 bg-[#111111] px-3 text-xs font-semibold text-[#888888] transition-colors hover:border-amber-400/50 hover:text-amber-300"
              >
                {report.visibility === 'shared_all' ? 'Make Admin Only' : 'Share with All'}
              </button>
              <button
                type="button"
                onClick={() => onDelete?.(report.id)}
                aria-label={'Delete report from ' + fmtReportDate(report.date)}
                className="ml-auto flex min-h-[40px] items-center gap-1.5 rounded-lg border border-white/10 bg-[#111111] px-3 text-xs font-semibold text-[#888888] transition-colors hover:border-red-400/50 hover:text-red-300"
              >
                <Trash2 size={13} /> Delete
              </button>
            </div>
          )}
        </article>
      ))}
    </div>
  );
}

function safeShiftSlot(report: ShiftReport): string {
  return typeof report.shiftSlot === 'string' ? report.shiftSlot.trim() : '';
}
