import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BadgeCheck,
  ChevronDown,
  Clock,
  FileText,
  Loader as Loader2,
  PartyPopper,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  TEAM_ROLES,
  fmtDMY,
  loadTeamMember,
  reopenTeamApplication,
  saveTeamMember,
  type TeamRole,
} from '@/lib/teamOnboarding';
import {
  ID_TYPES,
  ID_TYPE_LABELS,
  MAX_FILE_BYTES,
  addIdDoc,
  fmtBytes,
  fmtDdMmYyyy,
  isPdfDoc,
  latestIdDocFor,
  readIdFile,
  stampIdDocs,
  type IdType,
  type ReadIdFileResult,
  type TeamIdDoc,
} from '@/lib/teamIdDocs';
import { safeTrim } from '@/lib/strings';

const ACCENT = '#FF1493';

const FIELD_CLASS =
  'min-h-[52px] w-full rounded-xl border border-white/10 bg-black/50 px-4 py-3.5 text-base text-white placeholder:text-[#555555] outline-none transition-colors focus:border-[#FF1493]/60';

const LABEL_CLASS = 'mb-2 block text-base font-semibold text-[#888888]';

function ErrorNote({ message }: { message: string | null }) {
  if (!message) return null;
  return <p className="mt-3 text-sm text-red-400">{message}</p>;
}

/* ---------- ID verification helpers ---------- */

const ID_ACCEPT = '.jpg,.jpeg,.png,.pdf';

function idStatusBadgeClass(status: 'missing' | 'pending' | 'approved' | 'rejected'): string {
  if (status === 'approved') return 'border-emerald-400/40 bg-emerald-400/10 text-emerald-300';
  if (status === 'rejected') return 'border-red-400/40 bg-red-400/10 text-red-300';
  if (status === 'pending') return 'border-amber-400/40 bg-amber-400/10 text-amber-300';
  return 'border-white/15 bg-white/5 text-[#888888]';
}

function idStatusLabel(status: 'missing' | 'pending' | 'approved' | 'rejected'): string {
  if (status === 'approved') return 'Approved';
  if (status === 'rejected') return 'Rejected';
  if (status === 'pending') return 'Pending Review';
  return 'Not Submitted';
}

function IdStatusCard({ doc }: { doc: TeamIdDoc | null }) {
  const status = doc ? doc.verificationStatus : 'missing';
  return (
    <section className="rounded-3xl border border-white/10 bg-[#0A0A0A] p-6 sm:p-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="flex items-center gap-2 text-base font-bold text-white">
          <ShieldCheck size={18} style={{ color: ACCENT }} />
          Identity Verification
        </p>
        <span
          className={'rounded-full border px-3 py-1 text-[11px] font-bold ' + idStatusBadgeClass(status)}
        >
          {idStatusLabel(status)}
        </span>
      </div>
      {doc && (
        <div className="mt-4 grid gap-2 text-sm sm:grid-cols-3">
          <div className="rounded-xl border border-white/10 bg-[#111111] px-4 py-3">
            <p className="text-[10px] font-bold uppercase tracking-wide text-[#666666]">Document</p>
            <p className="mt-1 truncate font-semibold text-white">{ID_TYPE_LABELS[doc.idType]}</p>
          </div>
          <div className="rounded-xl border border-white/10 bg-[#111111] px-4 py-3">
            <p className="text-[10px] font-bold uppercase tracking-wide text-[#666666]">Submitted</p>
            <p className="mt-1 font-semibold text-white">{fmtDdMmYyyy(doc.uploadedAtIso) || '—'}</p>
          </div>
          <div className="rounded-xl border border-white/10 bg-[#111111] px-4 py-3">
            <p className="text-[10px] font-bold uppercase tracking-wide text-[#666666]">File</p>
            <p className="mt-1 truncate font-semibold text-white">{doc.fileName}</p>
          </div>
        </div>
      )}
      {doc?.verificationStatus === 'rejected' && (
        <div className="mt-4 rounded-2xl border border-red-400/30 bg-red-400/10 p-4">
          <p className="text-sm font-semibold text-red-300">Your ID document was rejected.</p>
          {doc.reviewNote && (
            <p className="mt-1.5 text-xs leading-relaxed text-white/80">Admin note: {doc.reviewNote}</p>
          )}
          <p className="mt-1.5 text-xs leading-relaxed text-white/80">
            Please upload a new document below and resubmit your application.
          </p>
        </div>
      )}
      {doc?.verificationStatus === 'pending' && (
        <p className="mt-4 text-sm leading-relaxed text-[#888888]">
          Your document is with an administrator for review. You can replace it below before your
          application is approved.
        </p>
      )}
    </section>
  );
}

interface IdUploadSectionProps {
  file: ReadIdFileResult | null;
  idType: IdType;
  idNumber: string;
  error: string | null;
  onPickFile: (file: File) => void;
  onRemoveFile: () => void;
  onTypeChange: (type: IdType) => void;
  onNumberChange: (value: string) => void;
  onError: (message: string | null) => void;
}

function IdUploadSection({
  file,
  idType,
  idNumber,
  error,
  onPickFile,
  onRemoveFile,
  onTypeChange,
  onNumberChange,
  onError,
}: IdUploadSectionProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [dragOver, setDragOver] = useState(false);

  const handleFile = (picked: File | null | undefined) => {
    if (!picked) return;
    const lower = picked.name.toLowerCase();
    const okType = /^image\/(jpeg|png)$/.test(picked.type) || lower.endsWith('.pdf') ||
      lower.endsWith('.jpg') || lower.endsWith('.jpeg') || lower.endsWith('.png');
    if (!okType) {
      onError('Only JPG, PNG, or PDF files are accepted.');
      return;
    }
    if (picked.size > MAX_FILE_BYTES) {
      onError('That file is too large — the maximum size is 10 MB.');
      return;
    }
    onError(null);
    onPickFile(picked);
  };

  return (
    <div className="rounded-2xl border border-white/10 bg-[#0A0A0A] p-5">
      <p className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wide" style={{ color: ACCENT }}>
        <ShieldCheck size={15} />
        Identity Verification (ID Upload)
      </p>
      <p className="mt-2 text-xs leading-relaxed text-[#666666]">
        Upload a government-issued ID (JPG, PNG, or PDF, up to 10 MB). Required — an administrator
        reviews it before your application is approved.
      </p>

      <input
        ref={inputRef}
        type="file"
        accept={ID_ACCEPT}
        className="hidden"
        onChange={(event) => {
          handleFile(event.target.files?.[0]);
          event.target.value = '';
        }}
      />

      {!file ? (
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          onDragOver={(event) => {
            event.preventDefault();
            setDragOver(true);
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={(event) => {
            event.preventDefault();
            setDragOver(false);
            handleFile(event.dataTransfer.files?.[0]);
          }}
          className={
            'mt-4 flex min-h-[120px] w-full flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed px-4 py-6 text-center transition-colors ' +
            (dragOver
              ? 'border-[#FF1493] bg-[#FF1493]/10'
              : 'border-white/15 bg-black/40 hover:border-[#FF1493]/50')
          }
        >
          <Upload size={22} style={{ color: ACCENT }} />
          <span className="text-sm font-semibold text-white">Drag &amp; drop your ID here</span>
          <span className="text-xs text-[#666666]">or tap to browse — JPG, PNG, or PDF</span>
        </button>
      ) : (
        <div className="mt-4 rounded-2xl border border-white/10 bg-[#111111] p-4">
          <div className="flex items-start gap-4">
            {isPdfDoc({ mimeType: file.mimeType, fileName: file.fileName }) ? (
              <span className="flex h-20 w-20 shrink-0 items-center justify-center rounded-xl bg-black/50 text-[#FF1493]">
                <FileText size={30} />
              </span>
            ) : (
              <img
                src={file.dataUrl || file.sessionUrl}
                alt="ID preview"
                className="h-20 w-20 shrink-0 rounded-xl border border-white/10 object-cover"
              />
            )}
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-white">{file.fileName}</p>
              <p className="mt-1 text-xs text-[#888888]">
                {fmtBytes(file.fileSize)}
                {!file.persisted && ' · large file — preview available this session only'}
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => inputRef.current?.click()}
                  className="flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[#FF1493]/40 bg-[#FF1493]/10 px-3 text-xs font-semibold transition-colors hover:bg-[#FF1493]/20"
                  style={{ color: ACCENT }}
                >
                  <RefreshCw size={13} /> Replace
                </button>
                <button
                  type="button"
                  data-skip-delete-confirm
                  onClick={onRemoveFile}
                  className="flex min-h-[40px] items-center gap-1.5 rounded-lg border border-white/10 bg-black/40 px-3 text-xs font-semibold text-[#888888] transition-colors hover:text-red-300"
                >
                  <Trash2 size={13} /> Remove
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      <div className="mt-4">
        <p className={LABEL_CLASS}>ID Type</p>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          {ID_TYPES.map((type) => (
            <button
              key={type}
              type="button"
              onClick={() => onTypeChange(type)}
              className={
                'min-h-[48px] rounded-xl border px-3 text-sm font-semibold transition-colors ' +
                (idType === type
                  ? 'border-[#FF1493] bg-[#FF1493]/15 text-[#FF1493]'
                  : 'border-white/10 bg-[#111111] text-[#888888] hover:border-white/25 hover:text-white')
              }
            >
              {ID_TYPE_LABELS[type]}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-4">
        <label className={LABEL_CLASS} htmlFor="team-id-number">
          ID Number (optional)
        </label>
        <input
          id="team-id-number"
          className={FIELD_CLASS}
          placeholder="e.g. L8X9T2K1P"
          value={idNumber}
          onChange={(event) => onNumberChange(event.target.value)}
        />
        <p className="mt-2 text-xs leading-relaxed text-[#666666]">
          Shown to administrators in masked form — only the last 3 characters are visible.
        </p>
      </div>

      {error && <p className="mt-3 text-sm text-red-400">{error}</p>}
    </div>
  );
}

/* ---------- Pending gate screen ---------- */

function PendingScreen({
  fullName,
  requestedRole,
  submittedAt,
  idDoc,
}: {
  fullName: string;
  requestedRole: string;
  submittedAt: string;
  idDoc: TeamIdDoc | null;
}) {
  return (
    <div className="w-full">
      <section className="rounded-3xl border border-white/10 bg-[#0A0A0A] p-6 text-center sm:p-10">
        <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-[#FF1493]/15">
          <Clock size={28} style={{ color: ACCENT }} />
        </span>
        <h1 className="mt-5 text-2xl font-bold leading-tight text-white sm:text-[28px]">
          Application Submitted — Waiting for Admin Approval
        </h1>
        <p className="mx-auto mt-3 max-w-md text-base leading-relaxed text-[#888888]">
          Thanks{fullName ? ', ' + fullName : ''}! Your application is in. An administrator needs to
          approve your profile before the full Team portal opens up.
        </p>

        <dl className="mx-auto mt-8 max-w-sm space-y-3 text-left">
          {[
            { label: 'Requested Role', value: requestedRole || '—' },
            { label: 'Submitted On', value: submittedAt || '—' },
            {
              label: 'ID Verification',
              value: idDoc ? idStatusLabel(idDoc.verificationStatus) : 'Not Submitted',
            },
            { label: 'Status', value: 'Pending Admin Approval' },
          ].map((row) => (
            <div
              key={row.label}
              className="flex items-center justify-between gap-4 rounded-xl border border-white/10 bg-[#111111] px-4 py-3"
            >
              <dt className="text-sm text-[#888888]">{row.label}</dt>
              <dd className="text-sm font-semibold text-white">{row.value}</dd>
            </div>
          ))}
        </dl>

        <div className="mt-8 rounded-2xl border border-[#FF1493]/30 bg-[#FF1493]/10 p-4 text-left">
          <p className="flex items-center gap-2 text-sm font-semibold" style={{ color: ACCENT }}>
            <BadgeCheck size={15} />
            What happens next
          </p>
          <p className="mt-1.5 text-xs leading-relaxed text-white/80">
            Once an administrator approves your requested role, your Team dashboard, shifts, and
            assigned models unlock automatically. Check back here after you hear from us.
          </p>
        </div>
      </section>
    </div>
  );
}

/* ---------- The page ---------- */

export default function TeamOnboarding() {
  const [record, setRecord] = useState(() => loadTeamMember());
  const [ready, setReady] = useState(false);

  // Draft fields (hydrated once so re-opening a pending/rejected application
  // keeps the previously submitted values).
  const [fullName, setFullName] = useState('');
  const [requestedRole, setRequestedRole] = useState<TeamRole | ''>('');
  const [location, setLocation] = useState('');
  const [timezone, setTimezone] = useState('');
  const [telegram, setTelegram] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [discord, setDiscord] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [idFile, setIdFile] = useState<ReadIdFileResult | null>(null);
  const [idType, setIdType] = useState<IdType>('passport');
  const [idNumber, setIdNumber] = useState('');
  const [idError, setIdError] = useState<string | null>(null);
  const [docVersion, setDocVersion] = useState(0);

  useEffect(() => {
    setFullName(record?.fullName ?? '');
    setRequestedRole(record?.requestedRole ?? '');
    setLocation(record?.location ?? '');
    setTimezone(record?.timezone ?? '');
    setTelegram(record?.telegram ?? '');
    setWhatsapp(record?.whatsapp ?? '');
    setDiscord(record?.discord ?? '');
    const existing = latestIdDocFor(record?.id ?? 'team-applicant');
    if (existing) {
      setIdType(existing.idType);
      setIdNumber(existing.idNumber);
    }
    setReady(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const isApproved = record?.status === 'approved';
  const isPending = record?.status === 'pending';

  const memberId = safeTrim(record?.id) || 'team-applicant';
  const existingDoc = useMemo(
    () => latestIdDocFor(memberId),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [memberId, docVersion]
  );

  const handleSubmit = () => {
    const name = safeTrim(fullName);
    const tg = safeTrim(telegram);
    const wa = safeTrim(whatsapp);
    const dc = safeTrim(discord);
    if (!name) {
      setError('Please enter your full name.');
      return;
    }
    if (!requestedRole) {
      setError('Please choose the role you are applying for.');
      return;
    }
    if (!safeTrim(location)) {
      setError('Please enter your country / city.');
      return;
    }
    if (!timezone) {
      setError('Please enter your timezone.');
      return;
    }
    if (!tg || !wa || !dc) {
      setError('All three contact handles (Telegram, WhatsApp, Discord) are required.');
      return;
    }
    if (!idFile && (!existingDoc || existingDoc.verificationStatus === 'rejected')) {
      setError('Please upload an ID document to complete your application.');
      return;
    }
    setError(null);
    setSubmitting(true);
    const next = saveTeamMember({
      fullName: name,
      requestedRole,
      location: safeTrim(location),
      timezone,
      telegram: tg.startsWith('@') ? tg : '@' + tg.replace(/^@+/, ''),
      whatsapp: wa,
      discord: dc,
      status: 'pending',
      roles: [],
      submittedAt: fmtDMY(new Date().toISOString()),
    });
    if (idFile) {
      addIdDoc({
        teamMemberId: memberId,
        fullName: name,
        role: requestedRole,
        idType,
        idNumber: safeTrim(idNumber),
        fileName: idFile.fileName,
        mimeType: idFile.mimeType,
        fileSize: idFile.fileSize,
        fileDataUrl: idFile.dataUrl,
        sessionUrl: idFile.sessionUrl,
      });
      stampIdDocs(memberId, name, requestedRole);
      setIdFile(null);
    } else {
      stampIdDocs(memberId, name, requestedRole);
    }
    setDocVersion((v) => v + 1);
    setRecord(next);
    setSubmitting(false);
  };

  if (!ready) {
    return (
      <div className="flex min-h-[420px] items-center justify-center rounded-3xl border border-white/10 bg-[#0A0A0A]">
        <Loader2 size={22} className="animate-spin text-[#888888]" />
      </div>
    );
  }

  if (isPending) {
    return (
      <PendingScreen
        fullName={record?.fullName ?? ''}
        requestedRole={record?.requestedRole ?? ''}
        submittedAt={record?.submittedAt ?? ''}
        idDoc={existingDoc}
      />
    );
  }

  const rolesOptions: Array<TeamRole | ''> = ['', ...TEAM_ROLES];

  return (
    <div className="w-full space-y-8">
      {/* Welcome & progress */}
      <section className="rounded-3xl border border-white/10 bg-[#0A0A0A] p-6 sm:p-8">
        <div className="flex items-start gap-3">
          {!isApproved && (
            <PartyPopper size={26} className="mt-1 shrink-0" style={{ color: ACCENT }} />
          )}
          <div>
            <h1 className="text-[26px] font-bold leading-tight text-white sm:text-[28px]">
              {isApproved ? 'Welcome to the Team!' : 'Welcome to Mini Cookies!'}
            </h1>
            <p className="mt-3 text-base leading-relaxed text-[#888888]">
              {isApproved
                ? 'Your profile has been approved. You can update your details below at any time.'
                : 'Tell us who you are and how to reach you — quick setup, then the agency takes it from there.'}
            </p>
          </div>
        </div>
      </section>

      {/* Application form */}
      <section className="rounded-3xl border border-white/10 bg-[#0A0A0A] p-6 sm:p-8">
        <h2 className="text-xl font-bold text-white">Your Application</h2>
        <p className="mt-2 text-sm text-[#888888]">All fields are required.</p>

        <div className="mt-6 space-y-5">
          <div>
            <label className={LABEL_CLASS} htmlFor="team-full-name">
              Full Name
            </label>
            <input
              id="team-full-name"
              className={FIELD_CLASS}
              placeholder="e.g. Jamie Rivera"
              value={fullName}
              onChange={(event) => setFullName(event.target.value)}
            />
          </div>

          <div>
            <label className={LABEL_CLASS} htmlFor="team-role">
              Requested Role
            </label>
            <div className="relative">
              <select
                id="team-role"
                className={FIELD_CLASS + ' appearance-none pr-10'}
                value={requestedRole}
                onChange={(event) => setRequestedRole(event.target.value as TeamRole | '')}
              >
                {rolesOptions.map((role) => (
                  <option key={role || 'none'} value={role} className="bg-[#111111]">
                    {role || 'Select a role'}
                  </option>
                ))}
              </select>
              <ChevronDown
                size={16}
                className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-[#888888]"
              />
            </div>
            <p className="mt-2 text-xs leading-relaxed text-[#666666]">
              Roles are granted when an administrator approves your application.
            </p>
          </div>

          <div>
            <label className={LABEL_CLASS} htmlFor="team-location">
              Location (Country / City)
            </label>
            <input
              id="team-location"
              className={FIELD_CLASS}
              placeholder="e.g. Germany, Berlin"
              value={location}
              onChange={(event) => setLocation(event.target.value)}
            />
          </div>

          <div>
            <label className={LABEL_CLASS} htmlFor="team-timezone">
              Timezone
            </label>
            <input
              id="team-timezone"
              className={FIELD_CLASS}
              placeholder="e.g., CET, UTC+1, EST, America/New_York"
              value={timezone}
              onChange={(event) => setTimezone(event.target.value)}
            />
          </div>

          <div className="rounded-2xl border border-white/10 bg-[#0A0A0A] p-5">
            <p className="text-sm font-semibold uppercase tracking-wide" style={{ color: ACCENT }}>
              Contact Handles
            </p>
            <div className="mt-4 space-y-4">
              <div>
                <label className="mb-1.5 block text-xs text-[#888888]" htmlFor="team-telegram">
                  Telegram
                </label>
                <input
                  id="team-telegram"
                  className={FIELD_CLASS}
                  placeholder="@username"
                  value={telegram}
                  onChange={(event) => setTelegram(event.target.value)}
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs text-[#888888]" htmlFor="team-whatsapp">
                  WhatsApp (with country code)
                </label>
                <input
                  id="team-whatsapp"
                  type="tel"
                  className={FIELD_CLASS}
                  placeholder="+49 151 23456789"
                  value={whatsapp}
                  onChange={(event) => setWhatsapp(event.target.value)}
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs text-[#888888]" htmlFor="team-discord">
                  Discord
                </label>
                <input
                  id="team-discord"
                  className={FIELD_CLASS}
                  placeholder="username"
                  value={discord}
                  onChange={(event) => setDiscord(event.target.value)}
                />
              </div>
            </div>
          </div>

          <IdUploadSection
            file={idFile}
            idType={idType}
            idNumber={idNumber}
            error={idError}
            onPickFile={(picked) => {
              readIdFile(picked)
                .then((result) => {
                  setIdFile(result);
                  setIdError(null);
                })
                .catch(() => setIdError('Could not read that file — please try a different one.'));
            }}
            onRemoveFile={() => setIdFile(null)}
            onTypeChange={setIdType}
            onNumberChange={setIdNumber}
            onError={setIdError}
          />

          <ErrorNote message={error} />

          <button
            onClick={handleSubmit}
            disabled={submitting}
            className="flex min-h-[56px] w-full items-center justify-center gap-2 rounded-xl px-6 text-lg font-bold text-white transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
            style={{ backgroundColor: ACCENT }}
          >
            {submitting && <Loader2 size={18} className="animate-spin" />}
            Submit Application
          </button>
          <p className="text-center text-xs leading-relaxed text-[#666666]">
            Saves your profile with a Pending status — the Team portal unlocks once an administrator
            approves your requested role.
          </p>
        </div>
      </section>

      {/* ID verification status */}
      <IdStatusCard doc={existingDoc} />

      {/* Rejected: let them fix and resubmit */}
      {record?.status === 'rejected' && (
        <section className="rounded-3xl border border-white/10 bg-[#0A0A0A] p-6 sm:p-8">
          <p className="text-sm font-semibold text-red-400">
            Your previous application was rejected by an administrator.
          </p>
          {record.adminNote && (
            <p className="mt-2 text-sm leading-relaxed text-[#888888]">
              Admin note: {record.adminNote}
            </p>
          )}
          <button
            onClick={() => {
              const next = reopenTeamApplication();
              setRecord(next);
            }}
            className="mt-4 flex min-h-[52px] w-full items-center justify-center rounded-xl border border-[#FF1493]/40 bg-[#FF1493]/10 px-6 text-base font-semibold transition-colors hover:bg-[#FF1493]/20"
            style={{ color: ACCENT }}
          >
            Edit &amp; Resubmit Application
          </button>
        </section>
      )}
    </div>
  );
}
