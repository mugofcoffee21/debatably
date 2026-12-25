import { useEffect, useRef } from 'react';
import { subscribeCursor } from '../utils/cursorTracker';

export function GlobalCursorSpotlight() {
  const beamRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    return subscribeCursor(({ x, y, visible }) => {
      const beam = beamRef.current;
      if (!beam) return;
      if (visible) {
        beam.style.opacity = '1';
        beam.style.backgroundImage = `radial-gradient(280px circle at ${x}px ${y}px, rgba(123, 102, 181, 0.11), rgba(216, 114, 157, 0.06) 42%, transparent 72%)`;
      } else {
        beam.style.opacity = '0';
      }
    });
  }, []);

  return (
    <div
      ref={beamRef}
      aria-hidden="true"
      className="global-cursor-layer pointer-events-none fixed inset-0 z-20 opacity-0 transition-opacity duration-200"
    />
  );
}
