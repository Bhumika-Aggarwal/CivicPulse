import { RAIL_STAGES, railIndex, type ComplaintStatus } from '../../design/status';
import { Check } from 'lucide-react';

export function StatusRail({
  status,
  dates = {},
}: {
  status: ComplaintStatus;
  dates?: Record<string, string>;
}) {
  const current = railIndex(status);
  return (
    <ol aria-label="Complaint progress" className="grid grid-cols-6 gap-2 max-md:grid-cols-1 max-md:gap-3">
      {RAIL_STAGES.map((stage, i) => {
        const state = current === -1 ? 'upcoming' : i < current ? 'done' : i === current ? 'current' : 'upcoming';
        return (
          <li
            key={stage.key}
            aria-current={state === 'current' ? 'step' : undefined}
            className="relative flex flex-col items-start gap-1"
          >
            <span className="sr-only">{state}</span>
            <div className="flex items-center gap-2 w-full">
              <span
                className={`w-4 h-4 rounded-full flex items-center justify-center shrink-0 ${
                  state === 'done'
                    ? 'bg-ink-70 text-white'
                    : state === 'current'
                    ? 'bg-civic-600 ring-2 ring-civic-600 ring-offset-2'
                    : 'border-2 border-ink-30 bg-surface'
                }`}
              >
                {state === 'done' && <Check className="h-2.5 w-2.5 text-white" aria-hidden />}
              </span>
              {i < RAIL_STAGES.length - 1 && (
                <span
                  className={`hidden md:block h-0.5 flex-1 ${
                    state === 'done' ? 'bg-ink-70' : 'border-t-2 border-dashed border-ink-30'
                  }`}
                />
              )}
            </div>
            <span className={`text-xs ${state === 'current' ? 'font-semibold text-primary' : 'text-helper'}`}>
              {stage.label}
            </span>
            {dates[stage.key] && <span className="text-[11px] text-helper">{dates[stage.key]}</span>}
          </li>
        );
      })}
    </ol>
  );
}
