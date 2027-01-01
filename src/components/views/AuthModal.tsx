import { useState } from 'react';
import { LogOut, ShieldCheck, User, X } from 'lucide-react';
import { apiLogin, apiRegister, type AuthUser } from '../../services/api';

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentUser: AuthUser | null;
  onAuthenticated: (user: AuthUser, token: string) => void;
  onSignOut: () => void;
  onImportLocalToAccount?: () => void;
}

export function AuthModal({
  isOpen,
  onClose,
  currentUser,
  onAuthenticated,
  onSignOut,
  onImportLocalToAccount,
}: AuthModalProps) {
  const [mode, setMode] = useState<'login' | 'register'>('register');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  if (!isOpen) return null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const res =
        mode === 'register'
          ? await apiRegister({ email: email.trim(), displayName: displayName.trim(), password })
          : await apiLogin({ email: email.trim(), password });
      onAuthenticated(res.user, res.token);
      setPassword('');
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to complete authentication.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F0E0D]/40 backdrop-blur-md px-4"
      role="dialog"
      aria-modal="true"
      aria-label="Account access"
    >
      <div className="w-full max-w-md glass-modal rounded-3xl p-6 text-[#0F0E0D] check-pop">
        <div className="flex items-start justify-between gap-4 border-b border-[#E6E2DA]/80 pb-4">
          <div>
            <h2 className="font-display text-lg font-bold text-[#0F0E0D]">
              {currentUser ? 'Account & Server Persistence' : mode === 'register' ? 'Create Account' : 'Sign In'}
            </h2>
            <p className="mt-1 text-xs text-[#767169]">
              {currentUser
                ? 'Signed-in projects sync to the Express server store.'
                : 'Guest Demo Mode works without an account. Sign in to save private projects to the server.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-[#767169] hover:bg-[#ECE8E0] hover:text-[#0F0E0D]"
            aria-label="Close account modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {currentUser ? (
          <div className="mt-5 space-y-4">
            <div className="rounded-lg border border-[#E6E2DA] bg-[#F2F0EB] p-4">
              <div className="flex items-center gap-3">
                <div className="jewel-badge flex h-9 w-9 items-center justify-center rounded-xl text-white">
                  <User className="h-4 w-4 relative z-10" />
                </div>
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-[#0F0E0D]">{currentUser.displayName}</p>
                  <p className="truncate text-xs text-[#767169]">{currentUser.email}</p>
                </div>
              </div>
              <div className="mt-3 flex items-center gap-1.5 text-[11px] text-[#0F0E0D]">
                <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
                <span>Hashed HttpOnly session cookie (12h TTL) · scrypt + random salt</span>
              </div>
            </div>

            {onImportLocalToAccount && (
              <button
                type="button"
                onClick={() => {
                  onImportLocalToAccount();
                  onClose();
                }}
                className="w-full rounded-lg border border-[#0F0E0D]/40 bg-[#F2F0EB] px-4 py-2 text-sm font-medium text-[#0F0E0D] hover:bg-[#E8E4DC]"
              >
                Copy Current Project to My Server Account
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                onSignOut();
                onClose();
              }}
              className="flex w-full items-center justify-center gap-2 rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-4 py-2 text-sm font-medium text-[#991B1B] hover:bg-[#FEF2F2]"
            >
              <LogOut className="h-4 w-4" />
              Sign Out
            </button>

            <p className="text-[11px] leading-relaxed text-[#767169]">
              Note: This deployment uses a local server-side JSON file store with owner-scoped access checks. Automated email password reset is not configured in this environment.
            </p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            <div className="grid grid-cols-2 gap-1 rounded-2xl bg-[#EEF3EC]/85 p-1 text-xs border border-[#E6E2DA]/80">
              <button
                type="button"
                onClick={() => {
                  setMode('register');
                  setError('');
                }}
                className={`rounded-xl py-1.5 font-semibold transition-all ${
                  mode === 'register' ? 'nav-item-gloss text-[#FFFFFF]' : 'text-[#767169] hover:text-[#0F0E0D]'
                }`}
              >
                Register
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setError('');
                }}
                className={`rounded-xl py-1.5 font-semibold transition-all ${
                  mode === 'login' ? 'nav-item-gloss text-[#FFFFFF]' : 'text-[#767169] hover:text-[#0F0E0D]'
                }`}
              >
                Sign In
              </button>
            </div>

            {mode === 'register' && (
              <div>
                <label className="mb-1 block text-xs text-[#4F4B45]" htmlFor="auth-name">
                  Display name
                </label>
                <input
                  id="auth-name"
                  type="text"
                  required
                  minLength={2}
                  maxLength={80}
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  className="w-full rounded-xl border border-[#D4CEC4] bg-white/85 px-3 py-2 text-sm text-[#0F0E0D] outline-none"
                  placeholder="Aarav Mehta"
                />
              </div>
            )}

            <div>
              <label className="mb-1 block text-xs font-medium text-[#4F4B45]" htmlFor="auth-email">
                Email address
              </label>
              <input
                id="auth-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded-xl border border-[#D4CEC4] bg-white/85 px-3 py-2 text-sm text-[#0F0E0D] outline-none"
                placeholder="you@studio.dev"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-[#4F4B45]" htmlFor="auth-password">
                Password {mode === 'register' && <span className="text-[#767169]">(min 8 characters)</span>}
              </label>
              <input
                id="auth-password"
                type="password"
                required
                minLength={mode === 'register' ? 8 : 1}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full rounded-xl border border-[#D4CEC4] bg-white/85 px-3 py-2 text-sm text-[#0F0E0D] outline-none"
                placeholder="••••••••"
              />
            </div>

            {error && (
              <p className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-xs text-[#991B1B]">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={busy}
              className="btn-gloss-green w-full rounded-xl px-4 py-2.5 text-sm font-semibold disabled:opacity-60"
            >
              {busy ? 'Authenticating…' : mode === 'register' ? 'Create Account' : 'Sign In'}
            </button>

            <p className="text-[11px] leading-relaxed text-[#767169]">
              Signed-in sessions use secure hashed HttpOnly cookies (12h TTL) so your account stays signed in across refreshes. Guest Demo Mode stays saved in your browser.
            </p>
          </form>
        )}
      </div>
    </div>
  );
}
