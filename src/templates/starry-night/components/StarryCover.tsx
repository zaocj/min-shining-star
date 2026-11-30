import { useEffect, useRef, useState } from 'react';
import { openInvitation, useReducedMotion } from '@/hooks/useMotionPreferences';
import type { InvitationData } from '@/lib/content/invitation-schema';

interface StarryCoverProps {
  people: InvitationData['people'];
}

const POINTS: ReadonlyArray<readonly [number, number]> = [
  [54, 42], [74, 88], [108, 128], [150, 92], [192, 128], [226, 88], [246, 42],
  [150, 32], [122, 66], [178, 66],
];
const SEGMENTS: ReadonlyArray<readonly [number, number]> = [
  [0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [7, 8], [8, 3], [3, 9], [9, 7],
];

export default function StarryCover({ people }: StarryCoverProps) {
  const coverRef = useRef<HTMLDivElement>(null);
  const [phase, setPhase] = useState<'idle' | 'lit' | 'out'>('idle');
  const reducedMotion = useReducedMotion();

  useEffect(() => {
    if (phase === 'idle') return;
    if (phase === 'lit') {
      const t = window.setTimeout(() => setPhase('out'), reducedMotion ? 80 : 1200);
      return () => window.clearTimeout(t);
    }
    const t = window.setTimeout(() => openInvitation(coverRef.current), reducedMotion ? 80 : 850);
    return () => window.clearTimeout(t);
  }, [phase, reducedMotion]);

  function handleOpen() {
    if (phase !== 'idle') return;
    if (reducedMotion) {
      openInvitation(coverRef.current);
      return;
    }
    setPhase('lit');
  }

  return (
    <div
      ref={coverRef}
      role="button"
      tabIndex={0}
      aria-label="轻触点亮星空开启请柬"
      onClick={handleOpen}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          handleOpen();
        }
      }}
      className={`invitation-cover sn-cover${phase !== 'idle' ? ' is-lit' : ''}${phase === 'out' ? ' is-out' : ''}`}
    >
      <svg className="sn-cs" viewBox="0 0 300 170" aria-hidden="true">
        <defs>
          <radialGradient id="sn-gg">
            <stop offset="0%" stopColor="#f6e3a6" stopOpacity="0.85" />
            <stop offset="100%" stopColor="#f6e3a6" stopOpacity="0" />
          </radialGradient>
        </defs>
        <g>
          {SEGMENTS.map(([a, b], idx) => (
            <path
              key={idx}
              className="sn-ln"
              pathLength={1}
              style={{ '--i': idx } as React.CSSProperties}
              d={`M${POINTS[a][0]} ${POINTS[a][1]}L${POINTS[b][0]} ${POINTS[b][1]}`}
            />
          ))}
        </g>
        <g>
          {POINTS.map(([x, y], idx) => (
            <g key={idx} className="sn-pn" style={{ '--i': idx } as React.CSSProperties}>
              <circle cx={x} cy={y} r={11} fill="url(#sn-gg)" />
              <circle cx={x} cy={y} r={idx === 3 ? 3.5 : 2.4} fill="#f6e3a6" />
            </g>
          ))}
        </g>
      </svg>
      <div className="sn-cn sn-gt">
        {people[0].name}
        <i>&amp;</i>
        {people[1].name}
      </div>
      <div className="sn-hint">
        {phase === 'idle' ? '轻触，点亮星空' : '星光已启…'}
        <small>TAP TO LIGHT THE STARS</small>
      </div>
    </div>
  );
}
