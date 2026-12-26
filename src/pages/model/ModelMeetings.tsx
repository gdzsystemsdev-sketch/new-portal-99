import { useEffect, useState } from 'react';
import { CalendarCheck, CalendarRange, Check, Clock, Trash2, Video, X } from 'lucide-react';
import { useModelPortal } from '@/components/ModelPortalProvider';
import { SANDBOX_CREATOR_ID } from '@/lib/creatorStore';
import {
  deleteMeeting,
  fmtMeetingDate,
  fmtMeetingTime,
  loadMeetings,
  updateMeeting,
  type ModelMeeting,
} from '@/lib/modelMeetings';

type Tab = 'upcoming' | 'past';

/* Meetings are agency-scheduled only: models can view, mark completed and
   cancel, but cannot create or reschedule meetings themselves. */
export default function ModelMeetings() {
  const { creatorId } = useModelPortal();
  const activeCreatorId = creatorId ?? SANDBOX_CREATOR_ID;
  const [meetings, setMeetings] = useState<ModelMeeting[]>([]);
  const [tab, setTab] = useState<Tab>('upcoming');
  const [storageError, setStorageError] = useState(false);

  useEffect(() => {
    setMeetings(loadMeetings(activeCreatorId));
  }, [activeCreatorId]);

  const refresh = (next: ModelMeeting[] | null) => {
    if (next) {
      setMeetings(next);
      setStorageError(false);
    } else {
      setStorageError(true);
    }
  };

  const upcoming = meetings.filter((m) => m.status === 'Upcoming');
  const past = meetings.filter((m) => m.status !== 'Upcoming');
  const visible = tab === 'upcoming' ? upcoming : past;

  return (
    <div className="w-full space-y-6">
      {storageError && (
        <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm text-amber-300">
          Your device storage is full — your change may not have saved. Free up space and try again.
        </div>
      )}

      <section className="rounded-3xl border border-white/10 bg-[#0A0A0A] p-6 sm:p-8">
        <div className="flex items-start gap-4">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#FF1493] text-black">
            <CalendarRange size={23} />
          </span>
          <div className="min-w-0">
            <h1 className="text-[25px] font-bold leading-tight text-white">
              Agency Meetings &amp; Check-Ins
            </h1>
            <p className="mt-2 text-base leading-relaxed text-[#888888]">
              Coaching sessions, strategy calls and check-ins scheduled by the Mini Cookies team. Need a session? Ask
              your team in the chat or on your next call.
            </p>
          </div>
        </div>
      </section>

      <div className="grid grid-cols-2 gap-2 rounded-2xl border border-white/10 bg-[#0A0A0A] p-1.5">
        {(
          [
            { key: 'upcoming' as Tab, label: 'Upcoming Meetings', count: upcoming.length },
            { key: 'past' as Tab, label: 'Past / Completed', count: past.length },
          ]
        ).map((t) => (
          <button
            key={t.key}
            onClick={() => setTab(t.key)}
            className={
              'flex min-h-[48px] items-center justify-center rounded-xl px-3 text-sm font-semibold transition-colors ' +
              (tab === t.key ? 'bg-[#FF1493] text-white' : 'text-[#888888] hover:text-white')
            }
          >
            {t.label}
            {t.count > 0 && (
              <span className="ml-2 rounded-full bg-black/30 px-2 py-0.5 text-xs">{t.count}</span>
            )}
          </button>
        ))}
      </div>

      {visible.length === 0 ? (
        <div className="flex min-h-[260px] flex-col items-center justify-center gap-3 rounded-2xl border border-white/10 bg-[#0A0A0A] p-10 text-center">
          <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-white/5 text-[#666666]">
            <CalendarCheck size={22} />
          </span>
          <p className="max-w-sm text-base leading-relaxed text-[#888888]">
            {tab === 'upcoming'
              ? 'No meetings scheduled yet — your agency-scheduled sessions will appear here'
              : 'No past or completed meetings yet — completed and cancelled sessions will appear here'}
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {visible.map((meeting) => (
            <MeetingCard
              key={meeting.id}
              meeting={meeting}
              onComplete={() =>
                refresh(
                  updateMeeting(activeCreatorId, meeting.id, {
                    status: meeting.status === 'Completed' ? 'Upcoming' : 'Completed',
                  })
                )
              }
              onCancel={() => refresh(updateMeeting(activeCreatorId, meeting.id, { status: 'Cancelled' }))}
              onDelete={() => refresh(deleteMeeting(activeCreatorId, meeting.id))}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function MeetingCard({
  meeting,
  onComplete,
  onCancel,
  onDelete,
}: {
  meeting: ModelMeeting;
  onComplete: () => void;
  onCancel: () => void;
  onDelete: () => void;
}) {
  const cancelled = meeting.status === 'Cancelled';
  const completed = meeting.status === 'Completed';
  return (
    <article
      className={
        'rounded-2xl border border-white/10 bg-[#0A0A0A] p-5 ' + (cancelled ? 'opacity-55' : '')
      }
    >
      <div className="flex flex-wrap items-center gap-2">
        <span className="rounded-full bg-[#FF1493]/15 px-3 py-1 text-xs font-bold text-[#FF1493]">
          {meeting.type}
        </span>
        <span className="flex items-center gap-1.5 rounded-full bg-white/5 px-3 py-1 text-xs font-semibold text-[#cccccc]">
          <Video size={12} /> {meeting.platform}
        </span>
        {(completed || cancelled) && (
          <span
            className={
              'ml-auto rounded-full px-3 py-1 text-xs font-bold ' +
              (completed ? 'bg-emerald-500/15 text-emerald-400' : 'bg-white/5 text-[#888888]')
            }
          >
            {meeting.status}
          </span>
        )}
      </div>
      <div className="mt-3 flex items-center gap-2 text-base font-semibold text-white">
        <Clock size={16} className="shrink-0 text-[#888888]" />
        {fmtMeetingDate(meeting.date)} · {fmtMeetingTime(meeting.time)}
      </div>
      {meeting.topic && (
        <p className="mt-2 text-base leading-relaxed text-[#888888]">{meeting.topic}</p>
      )}
      <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2">
        <button
          onClick={onComplete}
          className={
            'flex min-h-[48px] items-center justify-center gap-2 rounded-xl border px-4 text-sm font-semibold transition-colors ' +
            (completed
              ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-400'
              : 'border-white/10 bg-[#111111] text-white hover:border-emerald-500/40 hover:text-emerald-400')
          }
        >
          <Check size={16} /> {completed ? 'Reopen' : 'Mark Completed'}
        </button>
        {cancelled ? (
          <button
            onClick={onDelete}
            className="flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-white/10 bg-[#111111] px-4 text-sm font-semibold text-white transition-colors hover:border-red-500/40 hover:text-red-400"
          >
            <Trash2 size={16} /> Delete
          </button>
        ) : (
          <button
            onClick={onCancel}
            className="flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-white/10 bg-[#111111] px-4 text-sm font-semibold text-white transition-colors hover:border-red-500/40 hover:text-red-400"
          >
            <X size={16} /> Cancel
          </button>
        )}
      </div>
    </article>
  );
}
