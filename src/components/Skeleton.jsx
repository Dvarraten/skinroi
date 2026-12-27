// Loading placeholders shown on Home while the portfolio loads, so the page
// doesn't flash "No active items" or warnings before the real data arrives.
// Bones use the theme's subtext colour at low opacity, so they fit every theme;
// the pulse sits on the wrapper because it animates opacity itself.

import { CARD_COLUMNS } from './itemCardParts';

export function Bone({ className = '', theme }) {
  return (
    <span
      aria-hidden="true"
      className={`block rounded-md bg-current opacity-[0.12] ${theme.subtext} ${className}`}
    />
  );
}

function CardSkeleton({ theme }) {
  return (
    <div
      className={`item-card flex flex-col p-1.5 ${theme.card} rounded-xl overflow-hidden`}
    >
      <div className={`item-media h-28 flex items-center justify-center rounded-lg ${theme.media}`}>
        <Bone theme={theme} className="h-14 w-24 rounded-lg" />
      </div>
      <div className="item-spacer h-[3px] mt-1" />
      <div className="item-facts px-2 pt-2.5 pb-2 flex flex-col gap-2.5">
        <Bone theme={theme} className="h-3 w-4/5" />
        <Bone theme={theme} className="h-2.5 w-2/5" />
        <Bone theme={theme} className="h-3 w-1/2 mt-1" />
      </div>
    </div>
  );
}

export function ItemGridSkeleton({ theme, viewMode = 'grid', count = 8 }) {
  const slots = Array.from({ length: count }, (_, i) => i);
  return (
    <div role="status" aria-label="Loading items" className="motion-safe:animate-pulse">
      {viewMode === 'list' ? (
        <div className={`border-t ${theme.cardBorder}`}>
          {slots.map(i => (
            <div key={i} className={`flex items-center gap-3 px-2 sm:px-3 py-2 border-b ${theme.cardBorder}`}>
              <div className={`h-[42px] w-[54px] sm:h-[52px] sm:w-[72px] rounded-lg shrink-0 ${theme.inset}`} />
              <div className="flex-1 min-w-0 space-y-2">
                <Bone theme={theme} className="h-3 w-1/3" />
                <Bone theme={theme} className="h-2.5 w-1/5" />
              </div>
              <Bone theme={theme} className="h-3 w-16 shrink-0" />
            </div>
          ))}
        </div>
      ) : (
        <div className="card-grid grid gap-x-3 gap-y-4" style={{ gridTemplateColumns: CARD_COLUMNS }}>
          {slots.map(i => <CardSkeleton key={i} theme={theme} />)}
        </div>
      )}
    </div>
  );
}
