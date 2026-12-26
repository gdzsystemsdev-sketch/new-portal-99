import { useEffect, useMemo, useState } from 'react';
import { CalendarPlus, Check, ClipboardList } from 'lucide-react';
import TeamGate from '@/pages/team/TeamGate';
import { loadActiveTeamMember } from '@/lib/teamViewing';
import { loadAssignedModelSummaries } from '@/lib/teamModels';
import { subscribe } from '@/lib/snapshotStore';
import { safeTrim } from '@/lib/strings';
import { sharedReportsForModels, type ShiftReport } from '@/lib/shiftReports';
import ShiftReportModal from '@/components/shiftReports/ShiftReportModal';
import ShiftReportsFeed from '@/components/shiftReports/ShiftReportsFeed';

function TeamShiftReportsInner() {
  const [member, setMember] = useState(() => loadActiveTeamMember());
  const [assigned, setAssigned] = useState<{ id: string; name: string }[]>([]);
  const [reports, setReports] = useState<ShiftReport[]>([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [saved, setSaved] = useState(false);

  const memberId = member?.id ?? '';
  const memberName = safeTrim(member?.fullName) || 'Team Member';

  const reload = () => setReports(sharedReportsForModels(assigned.map((a) => a.id)));

  /* Assigned models drive which shared handoff notes the member can read —
     never admin_only rows, enforced by sharedReportsForModels. */
  useEffect(() => {
    const rows = loadAssignedModelSummaries(member).map((row) => ({
      id: row.id,
      name: safeTrim(row.stageName) || 'Unknown model',
    }));
    setAssigned(rows);
    setReports(sharedReportsForModels(rows.map((row) => row.id)));
  }, [member]);

  useEffect(() => subscribe(reload), [assigned]);

  /* Follow the header "VIEWING AS" selector (including cross-tab changes). */
  useEffect(() => {
    const sync = () => setMember(loadActiveTeamMember());
    window.addEventListener('focus', sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener('focus', sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  const needsAttention = useMemo(
    () => reports.filter((report) => report.status !== 'Smooth').length,
    [reports]
  );

  if (!member) return null;

  return (
    <div>
      <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight text-white">Shift Reports &amp; Handoffs</h1>
          <p className="mt-2 text-sm text-[#888888]">
            Log your end-of-shift report with handoff notes for the next shift — and read the notes shared for your
            assigned models.
          </p>
        </div>
        <button
          onClick={() => setModalOpen(true)}
          className="flex items-center gap-2 rounded-lg bg-[#FF1493] px-4 py-2.5 text-sm font-bold text-white transition-opacity hover:opacity-90"
        >
          <CalendarPlus size={15} />
          End-of-Shift Report
        </button>
      </div>

      {saved && (
        <div className="mb-6 flex items-center gap-2 rounded-xl border border-emerald-400/30 bg-emerald-400/10 px-4 py-3 text-sm font-semibold text-emerald-300">
          <Check size={16} /> Report submitted — handoff notes are visible to Admin and the model.
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-white/10 bg-[#0A0A0A] p-6">
          <p className="text-[11px] tracking-wide text-[#888888]">SHARED REPORTS FOR YOUR MODELS</p>
          <p className="mt-3 text-3xl font-semibold text-white">{reports.length}</p>
          <p className="mt-2 text-xs text-[#666666]">
            {assigned.length} assigned model{assigned.length === 1 ? '' : 's'}
          </p>
        </div>
        <div className="rounded-2xl border border-white/10 bg-[#0A0A0A] p-6">
          <p className="text-[11px] tracking-wide text-[#888888]">NEEDS ATTENTION</p>
          <p className={'mt-3 text-3xl font-semibold ' + (needsAttention > 0 ? 'text-amber-300' : 'text-white')}>
            {needsAttention}
          </p>
          <p className="mt-2 text-xs text-[#666666]">Reports marked Flags or Incident</p>
        </div>
        <div className="rounded-2xl border border-white/10 bg-[#0A0A0A] p-6">
          <p className="text-[11px] tracking-wide text-[#888888]">VIEWING AS</p>
          <p className="mt-3 text-2xl font-semibold text-white">{memberName}</p>
        </div>
      </div>

      <div className="mt-10 rounded-2xl border border-white/10 bg-[#0A0A0A]">
        <div className="border-b border-white/10 px-6 py-4">
          <h2 className="text-lg font-semibold tracking-tight text-white">TEAM REPORT FEED</h2>
          <p className="mt-1 text-xs text-[#888888]">
            Shared handoff notes for the models you support · admin-only notes are never shown here
          </p>
        </div>
        <div className="p-6">
          <ShiftReportsFeed
            reports={reports}
            emptyText={
              assigned.length === 0
                ? 'No assigned models yet — shared handoff notes will appear here once models are assigned to you.'
                : 'Nothing shared yet — end-of-shift reports and handoff notes for your models will appear here.'
            }
            modelName={(id) => assigned.find((a) => a.id === id)?.name ?? 'Unknown model'}
          />
        </div>
      </div>

      {modalOpen && (
        <ShiftReportModal
          models={assigned}
          authorRole="team"
          authorLabel={memberName}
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

export default function TeamShiftReports() {
  return (
    <TeamGate path="/team/shift-reports">
      <TeamShiftReportsInner />
    </TeamGate>
  );
}
