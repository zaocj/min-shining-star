import { useEffect, useMemo, useRef, useState } from 'react';
import { openInvitation, useReducedMotion } from '@/hooks/useMotionPreferences';
import type { InvitationData } from '@/lib/content/invitation-schema';

interface ForestCoverProps {
  people: InvitationData['people'];
  dateText: string;
}

export default function ForestCover({ people, dateText }: ForestCoverProps) {
  const coverRef = useRef<HTMLDivElement>(null);
  const [opening, setOpening] = useState(false);
  const reducedMotion = useReducedMotion();

  const wreath = useMemo(() => {
    const R = 105;
    const greens = ['#6b7a3a', '#7f8f47', '#8fa05a', '#5a6a30'];
    const flowerColors = ['#e0b9a5', '#d9a08a', '#f1e3c8', '#e8c4b0'];
    const leaves: Array<{ x: number; y: number; rot: number; scale: number; fill: string; idx: number }> = [];
    const flowers: Array<{ x: number; y: number; scale: number; fill: string; idx: number }> = [];
    let li = 0;
    let fi = 0;
    const pt = (deg: number) => [R * Math.cos((deg * Math.PI) / 180), R * Math.sin((deg * Math.PI) / 180)] as const;

    for (let k = 0; k <= 14; k++) {
      for (const sd of [1, -1] as const) {
        const a = 90 - sd * k * 12;
        const t = sd > 0 ? a : a + 180;
        const [x, y] = pt(a);
        leaves.push({ x, y, rot: t + sd * 40, scale: 1, fill: greens[li % 4], idx: li++ });
        leaves.push({ x, y, rot: t - sd * 40, scale: 0.75, fill: greens[li % 4], idx: li++ });
        if (k === 3 || k === 8 || k === 14) {
          flowers.push({ x, y, scale: k === 14 ? 0.7 : 1, fill: flowerColors[(k + (sd > 0 ? 0 : 1)) % 4], idx: fi++ });
        }
      }
    }
    const [bx, by] = pt(90);
    flowers.push({ x: bx, y: by, scale: 1.45, fill: flowerColors[0], idx: fi++ });
    return { leaves, flowers };
  }, []);

  useEffect(() => {
    if (!opening) return;
    const timer = window.setTimeout(() => openInvitation(coverRef.current), reducedMotion ? 80 : 1050);
    return () => window.clearTimeout(timer);
  }, [opening, reducedMotion]);

  function handleOpen() {
    if (opening) return;
    if (reducedMotion) {
      openInvitation(coverRef.current);
      return;
    }
    setOpening(true);
  }

  return (
    <div
      ref={coverRef}
      role="button"
      tabIndex={0}
      aria-label="轻触开启森系婚礼请柬"
      onClick={handleOpen}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          handleOpen();
        }
      }}
      className={`invitation-cover fg-cover${opening ? ' is-open' : ''}`}
    >
      <div className="fg-wreath">
        <svg viewBox="-150 -150 300 300" aria-hidden="true">
          <path className="fg-vine" pathLength={1} d="M0 105A105 105 0 0 0 21.8 -102.7" />
          <path className="fg-vine" pathLength={1} d="M0 105A105 105 0 0 1 -21.8 -102.7" />
          {wreath.leaves.map((l) => (
            <g key={`l-${l.idx}`} transform={`translate(${l.x.toFixed(1)} ${l.y.toFixed(1)}) rotate(${l.rot}) scale(${l.scale})`}>
              <path
                className="fg-lf"
                style={{ '--i': l.idx } as React.CSSProperties}
                fill={l.fill}
                d="M0 0C-8 -9 -8 -22 0 -32C8 -22 8 -9 0 0Z"
              />
            </g>
          ))}
          {wreath.flowers.map((f) => (
            <g key={`f-${f.idx}`} transform={`translate(${f.x.toFixed(1)} ${f.y.toFixed(1)}) scale(${f.scale})`}>
              <g className="fg-fl" style={{ '--i': f.idx } as React.CSSProperties}>
                <g fill={f.fill} stroke="#c98f7a" strokeWidth={1}>
                  {[0, 60, 120, 180, 240, 300].map((deg) => (
                    <ellipse key={deg} cx={0} cy={-9} rx={4.5} ry={9} transform={`rotate(${deg})`} />
                  ))}
                </g>
                <circle r={4.5} fill="#8a5a3a" />
              </g>
            </g>
          ))}
        </svg>
        <div className="fg-ct">
          <div className="fg-ct-sub">we&apos;re getting married</div>
          <div className="fg-ct-names">
            {people[0].name}
            <i>&amp;</i>
            {people[1].name}
          </div>
          <div className="fg-ct-date">{dateText}</div>
        </div>
      </div>
      <div className="fg-tap">{opening ? '正在开启…' : '轻触开启请柬'}</div>
    </div>
  );
}
