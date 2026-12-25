export interface CursorState {
  x: number;
  y: number;
  visible: boolean;
}

type CursorListener = (state: CursorState) => void;

const listeners = new Set<CursorListener>();
let currentState: CursorState = { x: -9999, y: -9999, visible: false };
let rafId: number | null = null;
let teardownListeners: (() => void) | null = null;

function flush() {
  rafId = null;
  listeners.forEach((listener) => listener(currentState));
}

function scheduleFlush() {
  if (rafId !== null) return;
  rafId = window.requestAnimationFrame(flush);
}

function ensureInitialized() {
  if (teardownListeners || typeof window === 'undefined') return;

  const handleMove = (e: PointerEvent | MouseEvent) => {
    if ('pointerType' in e && e.pointerType === 'touch') return;
    currentState = { x: e.clientX, y: e.clientY, visible: true };
    scheduleFlush();
  };

  const handleLeave = () => {
    currentState = { ...currentState, visible: false };
    scheduleFlush();
  };

  const handleScroll = () => {
    if (!currentState.visible) return;
    scheduleFlush();
  };

  window.addEventListener('pointermove', handleMove, { passive: true });
  window.addEventListener('mousemove', handleMove, { passive: true });
  document.addEventListener('mouseleave', handleLeave);
  window.addEventListener('scroll', handleScroll, { passive: true });

  teardownListeners = () => {
    window.removeEventListener('pointermove', handleMove);
    window.removeEventListener('mousemove', handleMove);
    document.removeEventListener('mouseleave', handleLeave);
    window.removeEventListener('scroll', handleScroll);
    if (rafId !== null) {
      window.cancelAnimationFrame(rafId);
      rafId = null;
    }
    teardownListeners = null;
  };
}

export function subscribeCursor(listener: CursorListener): () => void {
  ensureInitialized();
  listeners.add(listener);
  listener(currentState);
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0 && teardownListeners) {
      teardownListeners();
    }
  };
}
