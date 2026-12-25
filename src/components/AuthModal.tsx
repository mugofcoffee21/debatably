import { useEffect, useRef, useState } from 'react';
import { X, Loader2, AlertCircle, MailCheck, RefreshCw } from 'lucide-react';
import {
  signInWithGoogle,
  signInWithEmail,
  signUpWithEmail,
  resendVerificationEmail,
  refreshCurrentUser,
  signOutUser,
} from '../firebase';
import { isEmailVerificationRequired } from '../utils/munLogic';
import { LogoMark } from './LogoMark';

interface AuthModalProps {
  isOpen: boolean;
  initialMode: 'login' | 'signup';
  onClose: () => void;
  onSuccess: () => void;
  onOpenLegal: () => void;
}

function mapFirebaseAuthError(err: unknown): string {
  const code = (err as { code?: string })?.code || '';
  if (code === 'auth/popup-closed-by-user') return 'Sign-in popup closed before finishing. Try again when ready.';
  if (code === 'auth/popup-blocked') return 'Your browser blocked the sign-in popup. Allow popups for this site in Chrome and try again.';
  if (code === 'auth/unauthorized-domain') return 'This domain is not yet authorized in Firebase Authentication. Add it under Authorized Domains in Firebase Console, or sign in on the published link.';
  if (code === 'auth/invalid-credential' || code === 'auth/wrong-password') return 'Email or password did not match. Double-check and try again.';
  if (code === 'auth/user-not-found') return 'No account found with that email yet. Switch to Sign up to create one.';
  if (code === 'auth/email-already-in-use') return 'An account already exists with this email. Switch to Log in instead.';
  if (code === 'auth/weak-password') return 'Use at least 6 characters for your password.';
  if (code === 'auth/too-many-requests') return 'Too many requests right now. Wait a minute and try again.';
  if (code === 'auth/operation-not-allowed') {
    return 'Email sign-in is not enabled yet. Continue with Google for instant verified access.';
  }
  return err instanceof Error ? err.message : 'Something went wrong while signing in.';
}

export function AuthModal({ isOpen, initialMode, onClose, onSuccess, onOpenLegal }: AuthModalProps) {
  const [mode, setMode] = useState<'login' | 'signup' | 'verify'>(initialMode);
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [agreedTerms, setAgreedTerms] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  const dialogRef = useRef<HTMLDivElement>(null);
  const previousActiveRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    setMode(initialMode);
    setError(null);
    setInfo(null);
  }, [initialMode, isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    previousActiveRef.current = document.activeElement as HTMLElement | null;

    const container = dialogRef.current;
    const focusableSelector =
      'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

    const timer = window.setTimeout(() => {
      const first = container?.querySelector<HTMLElement>(focusableSelector);
      first?.focus();
    }, 10);

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
        return;
      }
      if (e.key === 'Tab' && container) {
        const focusables = Array.from(container.querySelectorAll<HTMLElement>(focusableSelector));
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      window.clearTimeout(timer);
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', handleKeyDown);
      previousActiveRef.current?.focus();
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleGoogle = async () => {
    setError(null);
    setInfo(null);
    setLoading(true);
    try {
      await signInWithGoogle();
      onSuccess();
    } catch (err) {
      setError(mapFirebaseAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);

    if (!email.trim() || !email.includes('@')) {
      setError('Enter a valid email address.');
      return;
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }
    if (mode === 'signup' && !displayName.trim()) {
      setError('Add your name so teammates recognize you in the committee room.');
      return;
    }
    if (mode === 'signup' && !agreedTerms) {
      setError('Please accept the Terms of Service & Privacy Policy to create an account.');
      return;
    }

    setLoading(true);
    try {
      if (mode === 'signup') {
        const cred = await signUpWithEmail(email.trim(), password, displayName.trim());
        const providerIds = cred.user.providerData.map((p) => p.providerId);
        if (isEmailVerificationRequired({ emailVerified: cred.user.emailVerified, providerIds })) {
          setInfo(`We sent a verification link to ${email.trim()}. Click it, then check below.`);
          setMode('verify');
          return;
        }
        onSuccess();
      } else {
        const cred = await signInWithEmail(email.trim(), password);
        const providerIds = cred.user.providerData.map((p) => p.providerId);
        if (isEmailVerificationRequired({ emailVerified: cred.user.emailVerified, providerIds })) {
          setInfo('Your email is not verified yet. Open your inbox link or resend below.');
          setMode('verify');
          return;
        }
        onSuccess();
      }
    } catch (err) {
      setError(mapFirebaseAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleCheckVerification = async () => {
    setError(null);
    setInfo(null);
    setLoading(true);
    try {
      const updated = await refreshCurrentUser();
      if (updated?.emailVerified) {
        onSuccess();
      } else {
        setError('Still waiting for verification. Click the link in your inbox (check spam too), then try again.');
      }
    } catch (err) {
      setError(mapFirebaseAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleResend = async () => {
    setError(null);
    setInfo(null);
    setLoading(true);
    try {
      await resendVerificationEmail();
      setInfo('Fresh verification link sent! Check your inbox and spam folder.');
    } catch (err) {
      setError(mapFirebaseAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#231F35]/40 backdrop-blur-sm p-3 sm:p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        className="w-full max-w-md max-h-[calc(100dvh-1.5rem)] sm:max-h-[calc(100dvh-2rem)] overflow-y-auto rounded-[22px] bg-[#FCF8FD]/95 border border-[#231F35]/14 p-5 sm:p-6 shadow-[0_24px_60px_rgba(35,31,53,0.18)] my-auto backdrop-blur-xl"
      >
        <div className="flex items-start justify-between gap-3 mb-4">
          <div className="flex items-center gap-3 min-w-0">
            <LogoMark size={34} />
            <div className="min-w-0">
              <h2 id="auth-modal-title" className="text-xl sm:text-2xl font-bold text-[#231F35] leading-tight">
                {mode === 'verify'
                  ? 'Verify your email'
                  : mode === 'signup'
                    ? 'Join Debatably'
                    : 'Welcome back'}
              </h2>
              <p className="text-sm text-[#514B6B] leading-snug mt-0.5">
                {mode === 'verify'
                  ? 'One quick step to confirm your login.'
                  : mode === 'signup'
                    ? 'Verified student access for your MUN workspaces.'
                    : 'Pick up right where your committee left off.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close sign-in dialog"
            className="w-9 h-9 rounded-full flex items-center justify-center text-[#514B6B] hover:bg-[#EFE9F6] hover:text-[#231F35] transition-colors shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {mode === 'verify' ? (
          <div className="space-y-3.5">
            <div className="rounded-[16px] bg-[#E6F0FA] border border-[#2D72D2]/30 p-4 flex items-start gap-3 text-[#184488]">
              <MailCheck className="w-5 h-5 shrink-0 mt-0.5 text-[#2D72D2]" />
              <p className="text-sm leading-relaxed">
                {info || 'Check your inbox for a verification link from Debatably before entering your conference workspace.'}
              </p>
            </div>

            {error && (
              <div
                role="alert"
                className="rounded-[14px] bg-[#FCEBF2] border border-[#D8729D]/45 p-3 flex items-start gap-2.5 text-[#882D54]"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <p className="text-xs sm:text-sm leading-relaxed">{error}</p>
              </div>
            )}

            <button
              type="button"
              onClick={handleCheckVerification}
              disabled={loading}
              className="cta-lift w-full rounded-full bg-[#2D72D2] text-white font-semibold py-2.5 px-5 text-[15px] hover:bg-[#1E5BB8] disabled:opacity-60 flex items-center justify-center gap-2"
            >
              {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
              <span>I’ve verified — continue</span>
            </button>

            <div className="flex items-center justify-between gap-2 pt-1 text-sm">
              <button
                type="button"
                onClick={handleResend}
                disabled={loading}
                className="font-semibold text-[#2D72D2] hover:underline disabled:opacity-50"
              >
                Resend email
              </button>
              <button
                type="button"
                onClick={async () => {
                  try {
                    await signOutUser();
                    setMode('login');
                    setError(null);
                    setInfo(null);
                  } catch (err) {
                    setError(mapFirebaseAuthError(err));
                  }
                }}
                className="font-semibold text-[#514B6B] hover:text-[#231F35] hover:underline"
              >
                Use another account
              </button>
            </div>
          </div>
        ) : (
          <>
            <button
              type="button"
              onClick={handleGoogle}
              disabled={loading}
              className="cta-lift w-full flex items-center justify-center gap-3 rounded-full bg-[#231F35] text-white font-semibold py-2.5 px-5 text-[15px] hover:bg-[#36304F] disabled:opacity-60 whitespace-nowrap"
            >
              {loading ? (
                <Loader2 className="w-5 h-5 animate-spin" />
              ) : (
                <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#EA4335"
                    d="M12 10.2v3.9h5.5c-.2 1.3-1.5 3.9-5.5 3.9-3.3 0-6-2.7-6-6s2.7-6 6-6c1.9 0 3.1.8 3.9 1.5l2.7-2.6C16.9 3.3 14.7 2.4 12 2.4 6.7 2.4 2.4 6.7 2.4 12s4.3 9.6 9.6 9.6c5.5 0 9.2-3.9 9.2-9.4 0-.6-.1-1.1-.2-1.6H12z"
                  />
                </svg>
              )}
              <span>Continue with Google (Verified)</span>
            </button>

            <div className="my-3 flex items-center gap-3">
              <div className="h-px flex-1 bg-[#231F35]/12" />
              <span className="text-xs sm:text-sm text-[#6B6585]">or with verified email</span>
              <div className="h-px flex-1 bg-[#231F35]/12" />
            </div>

            {error && (
              <div
                role="alert"
                className="mb-3 rounded-[14px] bg-[#FCEBF2] border border-[#D8729D]/45 p-3 flex items-start gap-2.5 text-[#882D54]"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <p className="text-xs sm:text-sm leading-relaxed">{error}</p>
              </div>
            )}

            <form onSubmit={handleEmailSubmit} className="space-y-2.5">
              {mode === 'signup' && (
                <div>
                  <label htmlFor="auth-name" className="block text-sm font-medium text-[#231F35] mb-1">
                    Full name
                  </label>
                  <input
                    id="auth-name"
                    type="text"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="Maya Lin"
                    className="w-full rounded-[14px] border border-[#231F35]/15 bg-white/85 px-3.5 py-2 text-[15px] text-[#231F35]"
                  />
                </div>
              )}

              <div>
                <label htmlFor="auth-email" className="block text-sm font-medium text-[#231F35] mb-1">
                  Email address
                </label>
                <input
                  id="auth-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@school.edu"
                  required
                  className="w-full rounded-[14px] border border-[#231F35]/15 bg-white/85 px-3.5 py-2 text-[15px] text-[#231F35]"
                />
              </div>

              <div>
                <label htmlFor="auth-password" className="block text-sm font-medium text-[#231F35] mb-1">
                  Password
                </label>
                <input
                  id="auth-password"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="At least 6 characters"
                  required
                  className="w-full rounded-[14px] border border-[#231F35]/15 bg-white/85 px-3.5 py-2 text-[15px] text-[#231F35]"
                />
              </div>

              {mode === 'signup' && (
                <label className="flex items-start gap-2.5 pt-1 text-xs sm:text-[13px] text-[#514B6B] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={agreedTerms}
                    onChange={(e) => setAgreedTerms(e.target.checked)}
                    className="mt-0.5 rounded accent-[#2D72D2]"
                  />
                  <span>
                    I agree to Debatably’s{' '}
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenLegal();
                      }}
                      className="font-semibold text-[#2D72D2] hover:underline"
                    >
                      Terms &amp; Privacy Policy
                    </button>{' '}
                    and will verify my email.
                  </span>
                </label>
              )}

              <button
                type="submit"
                disabled={loading}
                className="cta-lift w-full rounded-full bg-[#2D72D2] text-white font-semibold py-2.5 px-5 text-[15px] hover:bg-[#1E5BB8] disabled:opacity-60 flex items-center justify-center gap-2 whitespace-nowrap mt-1"
              >
                {loading && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>{mode === 'signup' ? 'Create verified account' : 'Log in with email'}</span>
              </button>
            </form>

            <div className="mt-3.5 text-center text-sm text-[#514B6B]">
              {mode === 'signup' ? (
                <>
                  Already have an account?{' '}
                  <button
                    type="button"
                    onClick={() => {
                      setMode('login');
                      setError(null);
                    }}
                    className="font-semibold text-[#2D72D2] hover:underline"
                  >
                    Log in
                  </button>
                </>
              ) : (
                <>
                  New to Debatably?{' '}
                  <button
                    type="button"
                    onClick={() => {
                      setMode('signup');
                      setError(null);
                    }}
                    className="font-semibold text-[#2D72D2] hover:underline"
                  >
                    Get started
                  </button>
                </>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
