import { useEffect, useRef, useState } from 'react';
import { openInvitation, useReducedMotion } from '@/hooks/useMotionPreferences';
import type { InvitationData } from '@/lib/content/invitation-schema';

interface FrenchCoverProps {
  people: InvitationData['people'];
  dateText: string;
}

export default function FrenchCover({ people, dateText }: FrenchCoverProps) {
  const coverRef = useRef<HTMLDivElement>(null);
  const [opening, setOpening] = useState(false);
  const reducedMotion = useReducedMotion();

  useEffect(() => {
    if (!opening) return;
    const timer = window.setTimeout(() => openInvitation(coverRef.current), reducedMotion ? 80 : 900);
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
      aria-label="轻触启封法式复古婚礼请柬"
      onClick={handleOpen}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          handleOpen();
        }
      }}
      className={`invitation-cover fv-cover${opening ? ' is-open' : ''}`}
    >
      <div className="fv-env">
        <div className="fv-env-inner">
          <p className="fv-env-en">L&apos;Invitation de Mariage</p>
          <p className="fv-env-names">
            {people[0].name}
            <i>&amp;</i>
            {people[1].name}
          </p>
          <p className="fv-env-date">{dateText}</p>
          <div className="fv-wax" aria-hidden="true">♡</div>
        </div>
      </div>
      <div className="fv-tap">{opening ? '正在启封…' : '轻触火漆印章 · 启封请柬'}</div>
    </div>
  );
}
