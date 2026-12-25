import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';

function formatErrorReason(reason: unknown): string {
  if (reason instanceof Error) {
    const code = (reason as { code?: unknown }).code;
    const prefix = typeof code === 'string' && code ? `[${code}] ` : '';
    return `${prefix}${reason.message || reason.name || 'Unknown Error'}`;
  }
  if (reason && typeof reason === 'object') {
    const rec = reason as { code?: unknown; message?: unknown };
    if (typeof rec.message === 'string' && rec.message) {
      const code = typeof rec.code === 'string' && rec.code ? `[${rec.code}] ` : '';
      return `${code}${rec.message}`;
    }
    try {
      const serialized = JSON.stringify(reason);
      if (serialized && serialized !== '{}') return serialized;
    } catch {
      // Fall through to String()
    }
  }
  if (reason === undefined || reason === null || reason === '') {
    return 'Empty rejection reason (no Error object supplied)';
  }
  return String(reason);
}

window.addEventListener('unhandledrejection', (event) => {
  const detail = formatErrorReason(event.reason);
  if (event.reason instanceof Error && event.reason.name === 'AbortError') {
    event.preventDefault();
    return;
  }
  console.error(`[Debatably] Unhandled promise rejection: ${detail}`);
});

window.addEventListener('error', (event) => {
  const msg = event.message || formatErrorReason(event.error);
  console.error(`[Debatably] Uncaught error: ${msg}`);
});

createRoot(document.getElementById('root')!).render(<App />);
