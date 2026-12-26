import { useMemo, useState } from 'react';
import { X } from 'lucide-react';
import { safeTrim } from '@/lib/strings';
import {
  REPORT_CHANNELS,
  REPORT_STATUSES,
  REPORT_VISIBILITIES,
  CHANNEL_LABEL,
  VISIBILITY_LABEL,
  addShiftReport,
  platformOptionsFor,
  updateShiftReport,
  type NewShiftReportInput,
  type ReportAuthorRole,
  type ReportChannel,
  type ReportStatus,
  type ReportVisibility,
  type ShiftReport,
} from '@/lib/shiftReports';

interface ShiftReportModalProps {
  models: { id: string; name: string }[];
  /** Locks the model picker (model portal logs for itself). */
  fixedModelId?: string;
  authorRole: ReportAuthorRole;
  authorLabel: string;
  /** Admin-only control of the visibility toggle. */
  showVisibility?: boolean;
  existing?: ShiftReport | null;
  onClose: () => void;
  onSaved: (ok: boolean) => void;
}

const FIELD_CLASS =
  'min-h-[50px] w-full rounded-xl border border-white/10 bg-[#111111] px-3 text-base font-normal text-white outline-none placeholder:text-[#555555] focus:border-[#FF1493] [color-scheme:dark]';

function todayIso(): string {
  const now = new Date();
  return (
    now.getFullYear() +
    '-' +
    String(now.getMonth() + 1).padStart(2, '0') +
    '-' +
    String(now.getDate()).padStart(2, '0')
  );
}

export default function ShiftReportModal({
  models,
  fixedModelId,
  authorRole,
  authorLabel,
  showVisibility = false,
  existing = null,
  onClose,
  onSaved,
}: ShiftReportModalProps) {
  const [modelId, setModelId] = useState(
    safeTrim(fixedModelId) || safeTrim(existing?.modelId) || safeTrim(models[0]?.id)
  );
  const [date, setDate] = useState(safeTrim(existing?.date) || todayIso());
  const [channel, setChannel] = useState<ReportChannel>(existing?.channelType ?? 'stream');
  const [platform, setPlatform] = useState(safeTrim(existing?.platform));
  const [shiftSlot, setShiftSlot] = useState(safeTrim(existing?.shiftSlot));
  const [status, setStatus] = useState<ReportStatus>(existing?.status ?? 'Smooth');
  const [summary, setSummary] = useState(safeTrim(existing?.summaryNotes));
  const [handoff, setHandoff] = useState(safeTrim(existing?.handoffNotes));
  const [visibility, setVisibility] = useState<ReportVisibility>(existing?.visibility ?? 'shared_all');
  const [error, setError] = useState('');

  const platformOptions = useMemo(() => {
    const options = platformOptionsFor(channel, modelId);
    const current = safeTrim(platform);
    if (current && !options.some((option) => option.toLowerCase() === current.toLowerCase())) {
      return [current, ...options];
    }
    return options;
  }, [channel, modelId, platform]);

  const pickChannel = (next: ReportChannel) => {
    setChannel(next);
    const options = platformOptionsFor(next, modelId);
    setPlatform((prev) =>
      options.some((option) => option.toLowerCase() === safeTrim(prev).toLowerCase())
        ? prev
        : safeTrim(options[0]) || ''
    );
  };

  const pickModel = (next: string) => {
    setModelId(next);
    const options = platformOptionsFor(channel, next);
    setPlatform(safeTrim(options[0]) || '');
  };

  const canSubmit = Boolean(modelId && date && safeTrim(summary));

  const save = () => {
    if (!canSubmit) {
      setError('Pick a model, a date, and write a short summary.');
      return;
    }
    const input: NewShiftReportInput = {
      modelId,
      date,
      channelType: channel,
      platform: safeTrim(platform),
      shiftSlot: safeTrim(shiftSlot),
      authorRole,
      authorLabel,
      status,
      summaryNotes: safeTrim(summary),
      handoffNotes: safeTrim(handoff),
      visibility,
    };
    const ok = existing ? updateShiftReport(existing.id, input) : addShiftReport(input) !== null;
    if (!ok) {
      setError('Could not save the report — your device storage may be full.');
      onSaved(false);
      return;
    }
    onSaved(true);
  };

  const pill = (active: boolean) =>
    'min-h-[44px] rounded-full border px-4 text-sm font-semibold transition-colors ' +
    (active
      ? 'border-[#FF1493]/60 bg-[#FF1493]/15 text-[#FF1493]'
      : 'border-white/10 bg-[#111111] text-[#888888] hover:border-white/25 hover:text-white');

  const fixedModel = models.find((model) => model.id === modelId);

  return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/80 backdrop-blur-sm" onClick={onClose} aria-hidden="true" />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={existing ? 'Edit shift report' : 'Log shift / stream report'}
        className="relative max-h-[92vh] w-full overflow-y-auto rounded-3xl border border-white/10 bg-[#0A0A0A] p-6 shadow-2xl sm:max-w-lg"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-[22px] font-bold text-white">
              {existing ? 'Edit Shift / Stream Report' : 'Log Shift / Stream Report'}
            </h2>
            <p className="mt-1.5 text-sm leading-relaxed text-[#888888]">
              How did the shift go? Leave a summary and handoff notes for the next shift.
            </p>
          </div>
          <button
            onClick={onClose}
            aria-label="Close"
            className="shrink-0 rounded-xl p-2.5 text-[#888888] transition-colors hover:bg-white/5 hover:text-white"
          >
            <X size={20} />
          </button>
        </div>

        <div className="mt-5 space-y-4">
          <div>
            <p className="mb-2 text-base font-semibold text-white">Model</p>
            {fixedModel ? (
              <p className="min-h-[50px] rounded-xl border border-white/10 bg-black/40 px-3 py-3 text-base font-semibold text-white">
                {fixedModel.name}
              </p>
            ) : (
              <select
                value={modelId}
                onChange={(event) => pickModel(event.target.value)}
                className={FIELD_CLASS}
              >
                {models.map((model) => (
                  <option key={model.id} value={model.id} className="bg-[#111111]">
                    {model.name}
                  </option>
                ))}
              </select>
            )}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="mb-2 block text-base font-semibold text-white">Date</span>
              <input type="date" value={date} onChange={(event) => setDate(event.target.value)} className={FIELD_CLASS} />
            </label>
            <label className="block">
              <span className="mb-2 block text-base font-semibold text-white">
                Shift Slot <span className="font-normal text-[#666666]">(optional)</span>
              </span>
              <input
                value={shiftSlot}
                onChange={(event) => setShiftSlot(event.target.value)}
                placeholder="e.g. 20:00 – 04:00"
                className={FIELD_CLASS}
              />
            </label>
          </div>

          <div>
            <p className="mb-2 text-base font-semibold text-white">Channel Type</p>
            <div className="flex flex-wrap gap-2">
              {REPORT_CHANNELS.map((option) => (
                <button key={option} type="button" onClick={() => pickChannel(option)} className={pill(channel === option)}>
                  {CHANNEL_LABEL[option]}
                </button>
              ))}
            </div>
          </div>

          <div>
            <p className="mb-2 text-base font-semibold text-white">Platform</p>
            <select value={platform} onChange={(event) => setPlatform(event.target.value)} className={FIELD_CLASS}>
              {platformOptions.map((option) => (
                <option key={option} value={option} className="bg-[#111111]">
                  {option}
                </option>
              ))}
            </select>
          </div>

          <div>
            <p className="mb-2 text-base font-semibold text-white">How did it go?</p>
            <div className="flex flex-wrap gap-2">
              {REPORT_STATUSES.map((option) => (
                <button key={option} type="button" onClick={() => setStatus(option)} className={pill(status === option)}>
                  {option}
                </button>
              ))}
            </div>
          </div>

          <label className="block">
            <span className="mb-2 block text-base font-semibold text-white">Summary Notes</span>
            <textarea
              value={summary}
              onChange={(event) => setSummary(event.target.value)}
              rows={3}
              placeholder="What happened on the shift or stream — earnings, mood, issues, wins…"
              className={FIELD_CLASS + ' min-h-[96px] resize-none py-3'}
            />
          </label>

          <label className="block">
            <span className="mb-2 block text-base font-semibold text-white">
              Handoff Notes <span className="font-normal text-[#666666]">(for the next shift)</span>
            </span>
            <textarea
              value={handoff}
              onChange={(event) => setHandoff(event.target.value)}
              rows={3}
              placeholder="Regulars, goals hit, technical issues, anything the next shift should know…"
              className={FIELD_CLASS + ' min-h-[96px] resize-none py-3'}
            />
          </label>

          {showVisibility && (
            <div>
              <p className="mb-2 text-base font-semibold text-white">Visibility</p>
              <div className="flex flex-wrap gap-2">
                {REPORT_VISIBILITIES.map((option) => (
                  <button key={option} type="button" onClick={() => setVisibility(option)} className={pill(visibility === option)}>
                    {VISIBILITY_LABEL[option]}
                  </button>
                ))}
              </div>
              <p className="mt-2 text-xs text-[#666666]">
                Admin Only reports are hidden from the model and team feeds.
              </p>
            </div>
          )}

          {error && <p className="text-sm text-red-400">{error}</p>}

          <button
            onClick={save}
            disabled={!canSubmit}
            className="flex min-h-[56px] w-full items-center justify-center rounded-xl bg-[#FF1493] px-6 text-base font-semibold text-white transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
          >
            {existing ? 'Save Changes' : 'Submit Report'}
          </button>
        </div>
      </div>
    </div>
  );
}
