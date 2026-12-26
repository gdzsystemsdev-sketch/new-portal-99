import { useEffect, useState } from 'react';
import { CalendarPlus, Check, ClipboardList } from 'lucide-react';
import { useModelPortal } from '@/components/ModelPortalProvider';
import { SANDBOX_CREATOR_ID } from '@/lib/creatorStore';
import { loadProfile } from '@/lib/modelSettings';
import { subscribe } from '@/lib/snapshotStore';
import { safeTrim } from '@/lib/strings';
import { sharedReportsForModels, type ShiftReport } from '@/lib/shiftReports';
import ShiftReportModal from '@/components/shiftReports/ShiftReportModal';
import ShiftReportsFeed from '@/components/shiftReports/ShiftReportsFeed';

export default function ModelShiftReports() {
  const { creatorId } = useModelPortal();
  const effectiveCreatorId = creatorId ?? SANDBOX_CREATOR_ID;

  const [reports, setReports] = useState<ShiftReport[]>([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [saved, setSaved] = useState(false);

  const reload = () => setReports(sharedReportsForModels([effectiveCreatorId]));

  useEffect(() => {
    reload();
    return subscribe(reload);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [effectiveCreatorId]);

  const authorLabel = safeTrim(loadProfile(effectiveCreatorId).stageName) || 'Model';

  const needsAttention = reports.filter((report) => report.status !== 'Smooth').length;

  return (
    <div className="w-full space-y-6">
      <section className="rounded-3xl border border-white/10 bg-[#0A0A0A] p-6 sm:p-8">
        <div className="flex items-start gap-4">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#FF1493] text-black">
            <ClipboardList size={23} />
          </span>
          <div className="min-w-0">
            <h1 className="text-[25px] font-bold leading-tight text-white">Shift &amp; Stream Reports</h1>
            <p className="mt-2 text-base leading-relaxed text-[#888888]">
              Log how your shifts and streams went, and read handoff notes shared with you by the team.
            </p>
          </div>
        </div>
        <button
          onClick={() => setModalOpen(true)}
          className="mt-6 flex min-h-[56px] w-full items-center justify-center gap-2 rounded-xl bg-[#FF1493] px-6 text-base font-semibold text-white transition-opacity hover:opacity-90"
        >
          <CalendarPlus size={19} />
          Log Shift / Stream Report
        </button>
        {saved && (
          <p className="mt-4 flex items-center justify-center gap-2 text-sm font-semibold text-emerald-300">
            <Check size={16} /> Report submitted
          </p>
        )}
      </section>

      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-2xl border border-white/10 bg-[#0A0A0A] p-5">
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#888888]">Shared With You</p>
          <p className="mt-2 text-2xl font-bold text-white">{reports.length}</p>
        </div>
        <div className="rounded-2xl border border-white/10 bg-[#0A0A0A] p-5">
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#888888]">Needs Attention</p>
          <p className={'mt-2 text-2xl font-bold ' + (needsAttention > 0 ? 'text-amber-300' : 'text-white')}>
            {needsAttention}
          </p>
        </div>
      </div>

      <section>
        <h2 className="mb-4 text-lg font-semibold tracking-tight text-white">REPORTS &amp; HANDOFF NOTES</h2>
        <ShiftReportsFeed
          reports={reports}
          emptyText="Nothing shared with you yet — your reports and team handoff notes will appear here."
          showModel={false}
        />
      </section>

      {modalOpen && (
        <ShiftReportModal
          models={[{ id: effectiveCreatorId, name: authorLabel }]}
          fixedModelId={effectiveCreatorId}
          authorRole="model"
          authorLabel={authorLabel}
          onClose={() => setModalOpen(false)}
          onSaved={(ok) => {
            if (ok) {
              setModalOpen(false);
              setSaved(true);
              window.setTimeout(() => setSaved(false), 2500);
            }
          }}
        />
      )}
    </div>
  );
}
