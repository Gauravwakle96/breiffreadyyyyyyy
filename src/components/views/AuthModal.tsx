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
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 px-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Account access"
    >
      <div className="w-full max-w-md rounded-xl border border-slate-700/80 bg-[#0E131F] p-6 text-slate-100 shadow-2xl">
        <div className="flex items-start justify-between gap-4 border-b border-slate-800 pb-4">
          <div>
            <h2 className="font-display text-lg font-semibold text-white">
              {currentUser ? 'Account & Server Persistence' : mode === 'register' ? 'Create Account' : 'Sign In'}
            </h2>
            <p className="mt-1 text-xs text-slate-400">
              {currentUser
                ? 'Signed-in projects sync to the Express server store.'
                : 'Guest Demo Mode works without an account. Sign in to save private projects to the server.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
            aria-label="Close account modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {currentUser ? (
          <div className="mt-5 space-y-4">
            <div className="rounded-lg border border-slate-800 bg-[#141B2B] p-4">
              <div className="flex items-center gap-3">
                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-cyan-500/15 text-cyan-300">
                  <User className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-white">{currentUser.displayName}</p>
                  <p className="truncate text-xs text-slate-400">{currentUser.email}</p>
                </div>
              </div>
              <div className="mt-3 flex items-center gap-1.5 text-[11px] text-emerald-300">
                <ShieldCheck className="h-3.5 w-3.5" />
                <span>Session token held in memory only · passwords hashed with scrypt + random salt</span>
              </div>
            </div>

            {onImportLocalToAccount && (
              <button
                type="button"
                onClick={() => {
                  onImportLocalToAccount();
                  onClose();
                }}
                className="w-full rounded-lg border border-cyan-500/40 bg-cyan-500/10 px-4 py-2 text-sm font-medium text-cyan-200 hover:bg-cyan-500/20"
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
              className="flex w-full items-center justify-center gap-2 rounded-lg border border-rose-500/40 bg-rose-500/10 px-4 py-2 text-sm font-medium text-rose-200 hover:bg-rose-500/20"
            >
              <LogOut className="h-4 w-4" />
              Sign Out
            </button>

            <p className="text-[11px] leading-relaxed text-slate-500">
              Note: This deployment uses a local server-side JSON file store with owner-scoped access checks. Automated email password reset is not configured in this environment.
            </p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            <div className="grid grid-cols-2 rounded-lg bg-[#07090F] p-1 text-xs">
              <button
                type="button"
                onClick={() => {
                  setMode('register');
                  setError('');
                }}
                className={`rounded-md py-1.5 font-medium transition-colors ${
                  mode === 'register' ? 'bg-[#141B2B] text-white' : 'text-slate-400 hover:text-slate-200'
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
                className={`rounded-md py-1.5 font-medium transition-colors ${
                  mode === 'login' ? 'bg-[#141B2B] text-white' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Sign In
              </button>
            </div>

            {mode === 'register' && (
              <div>
                <label className="mb-1 block text-xs text-slate-300" htmlFor="auth-name">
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
                  className="w-full rounded-lg border border-slate-700 bg-[#07090F] px-3 py-2 text-sm text-white outline-none focus:border-cyan-400"
                  placeholder="Aarav Mehta"
                />
              </div>
            )}

            <div>
              <label className="mb-1 block text-xs text-slate-300" htmlFor="auth-email">
                Email address
              </label>
              <input
                id="auth-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-[#07090F] px-3 py-2 text-sm text-white outline-none focus:border-cyan-400"
                placeholder="you@studio.dev"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs text-slate-300" htmlFor="auth-password">
                Password {mode === 'register' && <span className="text-slate-500">(min 8 characters)</span>}
              </label>
              <input
                id="auth-password"
                type="password"
                required
                minLength={mode === 'register' ? 8 : 1}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-[#07090F] px-3 py-2 text-sm text-white outline-none focus:border-cyan-400"
                placeholder="••••••••"
              />
            </div>

            {error && (
              <p className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={busy}
              className="w-full rounded-lg bg-cyan-500 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-cyan-400 disabled:opacity-60"
            >
              {busy ? 'Authenticating…' : mode === 'register' ? 'Create Account' : 'Sign In'}
            </button>

            <p className="text-[11px] leading-relaxed text-slate-500">
              Refreshing the page signs you out for safety because session bearer tokens are held in memory only. Guest Demo Mode stays saved in your browser.
            </p>
          </form>
        )}
      </div>
    </div>
  );
}
