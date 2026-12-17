import { ImageResponse } from 'next/og';
import { unavailableHallTicket } from '../../../../lib/server/hall-ticket-portal.mjs';
import { liveHallTicketPortal } from '../../../../lib/server/hall-ticket-runtime';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function renderCaptcha(answer: string) {
  return new ImageResponse(
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-around', width: '100%', height: '100%',
      color: '#15234b', background: '#f0f2f8', fontSize: 30, fontWeight: 700 }}>
      {[...answer].map((character, index) => (
        <span key={index} style={{ transform: `rotate(${index % 2 ? 6 : -7}deg)` }}>{character}</span>
      ))}
    </div>,
    { width: 224, height: 64 },
  );
}

export function GET(request: Request) {
  return liveHallTicketPortal()?.challenge(request, renderCaptcha) ?? unavailableHallTicket();
}
