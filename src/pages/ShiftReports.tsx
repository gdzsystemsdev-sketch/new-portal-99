import { useEffect, useMemo, useState } from 'react';
import { ClipboardList, Plus } from 'lucide-react';
import { loadCreators } from '@/lib/creatorStore';
import { subscribe } from '@/lib/snapshotStore';
import {
  REPORT_CHANNELS,
  REPORT_STATUSES,
  CHANNEL_LABEL,
  ROLE_LABEL,
  deleteShiftReport,
  loadShiftReports,
  updateShiftReport,
  type ReportAuthorRole,
  type ReportChannel,
  type ReportStatus,
  type ShiftReport,
} from '@/lib/shiftReports';
import ShiftReportModal from '@/components/shiftReports/ShiftReportModal';
import ShiftReportsFeed from '@/components/shiftReports/ShiftReportsFeed';

type ModelFilter = 'all' | string;
type RoleFilter = 'all' | ReportAuthorRole;
type ChannelFilter = 'all' | ReportChannel;
type StatusFilter = 'all' | ReportStatus;

export default function ShiftReports() {
  const [reports, setReports] = useState<ShiftReport[]>([]);
  const [creators, setCreators] = useState<{ id: string; name: string }[]>([]);
  const [loading, setLoading] = useState(true);

  const [modalOpen, setModalOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<ShiftReport | null>(null);

  const [modelFilter, setModelFilter] = useState<ModelFilter>('all');
  const [roleFilter, setRoleFilter] = useState<RoleFilter>('all');
  const [channelFilter, setChannelFilter] = useState<ChannelFilter>('all');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');

  const reload = () => setReports(loadShiftReports());

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const { creators: rows } = await loadCreators();
      if (cancelled) return;
      setCreators(rows.map((c) => ({ id: c.id, name: c.display_name || c.handle })));
      reload();
      setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => subscribe(reload), []);

  const modelName = (id: string) =>
    creators.find((c) => c.id === id)?.name ?? 'Unknown model';

  const filtered = useMemo(
    () =>
      reports.filter((report) => {
        if (modelFilter !== 'all' && report.modelId !== modelFilter) return false;
        if (roleFilter !== 'all' && report.authorRole !== roleFilter) return false;
        if (channelFilter !== 'all' && report.channelType !== channelFilter) return false;
        if (statusFilter !== 'all' && report.status !== statusFilter) return false;
        return true;
      }),
    [reports, modelFilter, roleFilter, channelFilter, statusFilter]
  );

  const kpis = useMemo(
    () => ({
      total: reports.length,
      incidents: reports.filter((r) => r.status === 'Incident').length,
      flags: reports.filter((r) => r.status === 'Flags').length,
      adminOnly: reports.filter((r) => r.visibility === 'admin_only').length,
    }),
    [reports]
  );

  const pill = (active: boolean) =>
    'rounded-full border px-4 py-1.5 text-xs transition-colors ' +
    (active
      ? 'border-[#FF1493]/60 bg-[#FF1493]/15 text-[#FF1493]'
      : 'border-white/10 bg-black/40 text-[#888888] hover:border-white/25 hover:text-white');

  if (loading) {
    return (
      <div className="flex min-h-[400px] items-center justify-center rounded-2xl border border-white/10 bg-[#0A0A0A]">
        <ClipboardList size={20} className="animate-pulse text-[#888888]" />
      </div>
    );
  }

  return (
    <div>
      <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight text-white">Shift &amp; Stream Reports</h1>
          <p className="mt-2 text-sm text-[#888888]">
            Post-shift and post-stream reports from models, team members and admins — with handoff notes.
          </p>
        </div>
        <button
          onClick={() => {
            setEditTarget(null);
            setModalOpen(true);
          }}
          className="flex items-center gap-2 rounded-lg bg-[#FF1493] px-4 py-2.5 text-sm font-medium text-white transition-opacity hover:opacity-90"
        >
          <Plus size={15} />
          Add Report / Note
        </button>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { label: 'TOTAL REPORTS', value: String(kpis.total), subtitle: 'Across every author' },
          { label: 'INCIDENTS', value: String(kpis.incidents), subtitle: 'Marked Incident' },
          { label: 'FLAGS', value: String(kpis.flags), subtitle: 'Marked Flags' },
          { label: 'ADMIN-ONLY NOTES', value: String(kpis.adminOnly), subtitle: 'Hidden from model & team feeds' },
        ].map((kpi) => (
          <div key={kpi.label} className="rounded-2xl border border-white/10 bg-[#0A0A0A] p-6">
            <p className="text-[11px] tracking-wide text-[#888888]">{kpi.label}</p>
            <p className="mt-3 text-3xl font-semibold text-white">{kpi.value}</p>
            <p className="mt-2 text-xs text-[#666666]">{kpi.subtitle}</p>
          </div>
        ))}
      </div>

      <div className="mt-8 rounded-2xl border border-white/10 bg-[#0A0A0A] p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="mr-1 text-xs font-medium uppercase tracking-wide text-[#888888]">Model</h3>
            <button onClick={() => setModelFilter('all')} className={pill(modelFilter === 'all')}>
              All Models
            </button>
            {creators.map((creator) => (
              <button
                key={creator.id}
                onClick={() => setModelFilter(creator.id)}
                className={pill(modelFilter === creator.id)}
              >
                {creator.name}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <h3 className="mr-1 text-xs font-medium uppercase tracking-wide text-[#888888]">Role</h3>
            {(['all', 'admin', 'model', 'team'] as RoleFilter[]).map((role) => (
              <button key={role} onClick={() => setRoleFilter(role)} className={pill(roleFilter === role)}>
                {role === 'all' ? 'All Roles' : ROLE_LABEL[role]}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-4 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="mr-1 text-xs font-medium uppercase tracking-wide text-[#888888]">Channel</h3>
            {(['all', ...REPORT_CHANNELS] as ChannelFilter[]).map((channel) => (
              <button
                key={channel}
                onClick={() => setChannelFilter(channel)}
                className={pill(channelFilter === channel)}
              >
                {channel === 'all' ? 'All Channels' : CHANNEL_LABEL[channel]}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <h3 className="mr-1 text-xs font-medium uppercase tracking-wide text-[#888888]">Status</h3>
            {(['all', ...REPORT_STATUSES] as StatusFilter[]).map((status) => (
              <button
                key={status}
                onClick={() => setStatusFilter(status)}
                className={pill(statusFilter === status)}
              >
                {status === 'all' ? 'All Statuses' : status}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="mt-10 rounded-2xl border border-white/10 bg-[#0A0A0A]">
        <div className="border-b border-white/10 px-6 py-4">
          <h2 className="text-lg font-semibold tracking-tight text-white">UNIFIED REPORT FEED</h2>
          <p className="mt-1 text-xs text-[#888888]">
            {filtered.length} of {reports.length} report{reports.length === 1 ? '' : 's'} shown · toggle visibility to
            keep sensitive notes admin-only
          </p>
        </div>

        <div className="p-6">
          <ShiftReportsFeed
            reports={filtered}
            emptyText="No shift or stream reports yet — log one with Add Report / Note."
            modelName={modelName}
            adminControls
            onEdit={(report) => {
              setEditTarget(report);
              setModalOpen(true);
            }}
            onToggleVisibility={(report) =>
              updateShiftReport(report.id, {
                visibility: report.visibility === 'shared_all' ? 'admin_only' : 'shared_all',
              })
            }
            onDelete={(id) => deleteShiftReport(id)}
          />
        </div>
      </div>

      {modalOpen && (
        <ShiftReportModal
          models={creators}
          authorRole="admin"
          authorLabel="Mini Cookies Admin"
          showVisibility
          existing={editTarget}
          onClose={() => setModalOpen(false)}
          onSaved={(ok) => {
            if (ok) {
              setModalOpen(false);
              setEditTarget(null);
            }
          }}
        />
      )}
    </div>
  );
}
