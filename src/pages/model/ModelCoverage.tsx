import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { UsersRound, ShieldCheck, Clock, ChevronRight } from 'lucide-react';

import { useModelPortal } from '@/components/ModelPortalProvider';
import { SANDBOX_CREATOR_ID } from '@/lib/creatorStore';
import {
  COVERAGE_AREA_LABEL,
  loadCoverageDisplay,
  type CoverageArea,
  type CoverageSlot,
} from '@/lib/modelCoverage';

const ACCENT = '#FF1493';

const AREAS: CoverageArea[] = ['streams', 'off_platform', 'subscription'];

export default function ModelCoverage() {
  const { creatorId: portalCreatorId } = useModelPortal();
  const creatorId = portalCreatorId ?? SANDBOX_CREATOR_ID;
  const isSandbox = creatorId === SANDBOX_CREATOR_ID;

  const display = useMemo(() => (isSandbox ? null : loadCoverageDisplay(creatorId)), [creatorId, isSandbox]);

  const slotsByArea = useMemo(() => {
    const map = new Map<CoverageArea, CoverageSlot[]>();
    AREAS.forEach((area) => map.set(area, []));
    (display?.slots ?? []).forEach((slot) => {
      map.get(slot.area)?.push(slot);
    });
    return map;
  }, [display]);

  return (
    <div className="min-h-screen bg-[#000000] px-4 pb-24 pt-6 sm:px-6">
      <div className="mx-auto w-full max-w-2xl">
        <div className="mb-6 flex items-center gap-3">
          <span
            className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl"
            style={{ backgroundColor: 'rgba(255, 20, 147, 0.15)', border: '1px solid rgba(255, 20, 147, 0.4)' }}
          >
            <UsersRound size={24} style={{ color: ACCENT }} />
          </span>
          <div>
            <h1 className="text-2xl font-bold text-white">My Team & Coverage</h1>
            <p className="text-sm text-white/60">Who covers your platforms and how your team shows up to fans.</p>
          </div>
        </div>

        <div className="rounded-2xl border border-white/10 bg-[#0A0A0A] p-6 text-center">
          <span
            className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full"
            style={{ backgroundColor: 'rgba(255, 20, 147, 0.12)' }}
          >
            <Clock size={26} style={{ color: ACCENT }} />
          </span>
          <h2 className="text-lg font-bold text-white">Coverage profiles are coming soon</h2>
          <p className="mx-auto mt-2 max-w-md text-base leading-relaxed text-white/60">
            Your agency is setting up team coverage for your platforms. Once live, this page shows who
            handles each account and how your team presents itself — no action needed from you yet.
          </p>
        </div>

        {AREAS.map((area) => {
          const slots = slotsByArea.get(area) ?? [];
          return (
            <div key={area} className="mt-4 rounded-2xl border border-white/10 bg-[#0A0A0A] p-5">
              <div className="mb-3 flex items-center justify-between gap-3">
                <h3 className="text-base font-bold text-white">{COVERAGE_AREA_LABEL[area]}</h3>
                <span className="rounded-full border border-white/10 bg-white/5 px-3 py-1 text-xs text-white/50">
                  {slots.length === 0 ? 'Nothing yet' : `${slots.length} slot${slots.length === 1 ? '' : 's'}`}
                </span>
              </div>
              {slots.length === 0 ? (
                <p className="text-sm text-white/40">Coverage slots for this area will appear here.</p>
              ) : (
                <ul className="space-y-2">
                  {slots.map((slot) => (
                    <li
                      key={slot.id}
                      className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#111111] px-4 py-3"
                    >
                      <div>
                        <p className="text-sm font-semibold text-white">{slot.platform}</p>
                        <p className="text-xs text-white/50">{slot.roleLabel}</p>
                      </div>
                      <span
                        className="rounded-full px-3 py-1 text-xs"
                        style={
                          slot.status === 'covered'
                            ? { backgroundColor: 'rgba(37, 211, 102, 0.15)', color: '#25D366' }
                            : { backgroundColor: 'rgba(255, 20, 147, 0.15)', color: ACCENT }
                        }
                      >
                        {slot.status === 'covered' ? 'Covered' : slot.status === 'needs_cover' ? 'Needs cover' : 'Hidden'}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          );
        })}

        <Link
          to="/model/onboarding"
          className="mt-6 flex min-h-[48px] items-center justify-center gap-2 rounded-2xl border px-5 py-3 text-sm font-semibold transition-colors"
          style={{ borderColor: 'rgba(255, 20, 147, 0.6)', backgroundColor: 'rgba(255, 20, 147, 0.15)', color: ACCENT }}
        >
          <ShieldCheck size={18} />
          Back to dashboard
          <ChevronRight size={18} />
        </Link>
      </div>
    </div>
  );
}
