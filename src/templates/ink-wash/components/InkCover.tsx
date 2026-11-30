import { useEffect, useRef, useState } from 'react';
import { openInvitation, useReducedMotion } from '@/hooks/useMotionPreferences';
import type { InvitationData } from '@/lib/content/invitation-schema';

interface InkCoverProps {
  people: InvitationData['people'];
  dateText: string;
}

export default function InkCover({ people, dateText }: InkCoverProps) {
  const coverRef = useRef<HTMLDivElement>(null);
  const [opening, setOpening] = useState(false);
  const reducedMotion = useReducedMotion();

  useEffect(() => {
    if (!opening) return;
    const timer = window.setTimeout(() => openInvitation(coverRef.current), reducedMotion ? 80 : 950);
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
      aria-label="轻触展卷开启水墨请柬"
      onClick={handleOpen}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          handleOpen();
        }
      }}
      className={`invitation-cover iw-cover${opening ? ' is-open' : ''}`}
    >
      <div className="iw-scroll-box">
        <div className="iw-rod iw-rod-top" aria-hidden="true" />
        <div className="iw-sheet">
          <p className="iw-cover-tag">水墨画卷 · 婚书敬启</p>
          <p className="iw-cover-names">
            {people[0].name}
            <i>·</i>
            {people[1].name}
          </p>
          <p className="iw-cover-date">{dateText}</p>
          <div className="iw-cover-seal" aria-hidden="true">囍</div>
        </div>
        <div className="iw-rod iw-rod-bot" aria-hidden="true" />
      </div>
      <div className="iw-tap">{opening ? '画卷展开中…' : '轻触展卷 · 敬启嘉礼'}</div>
    </div>
  );
}
