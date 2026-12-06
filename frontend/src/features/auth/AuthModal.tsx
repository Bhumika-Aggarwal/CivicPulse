import React, { useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { AlertCircle } from 'lucide-react';

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const AuthModal: React.FC<AuthModalProps> = ({ isOpen, onClose }) => {
  const { login } = useAuth();
  const [isRegister, setIsRegister] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    const normalizedEmail = email.trim().toLowerCase();
    const endpoint = isRegister
      ? 'http://localhost:4000/api/v1/auth/register'
      : 'http://localhost:4000/api/v1/auth/login';

    const payload = isRegister
      ? { fullName: fullName.trim(), email: normalizedEmail, password }
      : { email: normalizedEmail, password };

    const getLocalAccounts = (): Array<{ id: string; fullName: string; email: string; password: string; role: 'CITIZEN' }> => {
      try {
        const raw = localStorage.getItem('civicpulse_local_accounts');
        return raw ? JSON.parse(raw) : [];
      } catch {
        return [];
      }
    };

    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        credentials: 'include',
      });

      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        if (!isRegister) {
          const localMatch = getLocalAccounts().find(
            (a) => a.email === normalizedEmail && a.password === password
          );
          if (localMatch) {
            login({ id: localMatch.id, fullName: localMatch.fullName, email: localMatch.email, role: 'CITIZEN' });
            onClose();
            return;
          }
        }
        throw new Error(data.error?.message || 'Authentication failed');
      }

      if (isRegister) {
        const accounts = getLocalAccounts().filter((a) => a.email !== normalizedEmail);
        accounts.push({
          id: data.data.user.id,
          fullName: data.data.user.fullName,
          email: normalizedEmail,
          password,
          role: 'CITIZEN',
        });
        localStorage.setItem('civicpulse_local_accounts', JSON.stringify(accounts));
      }

      login(data.data.user, data.data.accessToken);
      onClose();
    } catch (err: unknown) {
      if (err instanceof Error && err.message === 'Failed to fetch') {
        if (isRegister) {
          if (fullName.trim().length < 2 || password.length < 8) {
            setError('Enter your full name and a password (at least 8 characters).');
            setSubmitting(false);
            return;
          }
          const newAcc = {
            id: `citizen-${Date.now()}`,
            fullName: fullName.trim(),
            email: normalizedEmail,
            password,
            role: 'CITIZEN' as const,
          };
          const accounts = getLocalAccounts().filter((a) => a.email !== normalizedEmail);
          accounts.push(newAcc);
          localStorage.setItem('civicpulse_local_accounts', JSON.stringify(accounts));
          login({ id: newAcc.id, fullName: newAcc.fullName, email: newAcc.email, role: 'CITIZEN' });
          onClose();
          return;
        } else {
          const localMatch = getLocalAccounts().find(
            (a) => a.email === normalizedEmail && a.password === password
          );
          if (localMatch) {
            login({ id: localMatch.id, fullName: localMatch.fullName, email: localMatch.email, role: 'CITIZEN' });
            onClose();
            return;
          }
          setError('Invalid email or password.');
          setSubmitting(false);
          return;
        }
      }
      setError(err instanceof Error ? err.message : 'An unexpected error occurred');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-white flex flex-col md:flex-row overflow-y-auto">
      {/* Left Editorial Dark Panel (#2D2D3A) */}
      <div className="hidden md:flex md:w-1/2 bg-[#2D2D3A] text-white p-12 flex-col justify-between relative overflow-hidden">
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-2.5">
            <div className="w-9 h-9 rounded bg-[#F05A28] text-white flex items-center justify-center font-bold text-sm">
              CP
            </div>
            <div>
              <span className="font-display font-semibold text-white block leading-none text-lg">CivicPulse</span>
              <span className="text-[11px] text-white/60">Citizen Grievance Platform</span>
            </div>
          </div>
        </div>

        <div className="my-auto py-10 text-left max-w-md mx-auto space-y-4">
          <h2 className="font-display text-4xl font-semibold tracking-tight text-white leading-[1.15]">
            Your City,<br />
            <span className="text-[#F05A28]">Your Voice.</span>
          </h2>
          <p className="text-sm text-white/75 leading-relaxed">
            Empowering citizens to report local infrastructure issues, track field repairs in real time, and hold authorities accountable — transparently.
          </p>
          <div className="pt-4 flex flex-wrap items-center gap-2.5">
            <span className="px-3 py-1.5 bg-white/10 rounded text-xs font-medium text-white border border-white/15">
              Live Map Tracking
            </span>
            <span className="px-3 py-1.5 bg-white/10 rounded text-xs font-medium text-white border border-white/15">
              Photo Evidence
            </span>
            <span className="px-3 py-1.5 bg-white/10 rounded text-xs font-medium text-white border border-white/15">
              Verified Resolution
            </span>
          </div>
        </div>

        <div className="flex items-center justify-between text-xs text-white/50">
          <span>CivicPulse Municipal Portal</span>
          <span>24/7 Transparent SLA Tracking</span>
        </div>
      </div>

      {/* Right Form Card on #F5F5F5 Canvas */}
      <div className="flex-1 flex items-center justify-center p-6 sm:p-10 bg-[#F5F5F5]">
        <div className="w-full max-w-md bg-white border border-[#E0E0E0] rounded-lg p-6 sm:p-8 shadow-float">
          <button
            type="button"
            onClick={onClose}
            className="text-xs font-medium text-[#6B6B6B] hover:text-[#1A1A1A] mb-6 inline-flex items-center gap-1 cursor-pointer"
          >
            ← Back to Home
          </button>

          <div className="mb-6">
            <h2 className="font-display text-2xl font-semibold text-[#1A1A1A]">
              {isRegister ? 'Create Account' : 'Welcome Back'}
            </h2>
            <p className="text-xs text-[#6B6B6B] mt-1">
              {isRegister
                ? 'Join CivicPulse and start making a difference in your neighborhood.'
                : 'Sign in to report issues, dispatch crews, or track field repairs.'}
            </p>
          </div>

        {error && (
          <div className="mt-4 p-3 bg-red-50 border border-red-200 text-red-700 text-sm rounded-lg flex items-center space-x-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          {isRegister && (
            <div>
              <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1">
                Full Name
              </label>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Jane Doe"
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-sky-500"
              />
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1">
              Email Address
            </label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@example.com"
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-sky-500"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1">
              Password
            </label>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-sky-500"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-3 px-6 bg-[#F05A28] hover:bg-[#D94E1F] text-white font-medium rounded text-base transition-colors disabled:opacity-50"
          >
            {submitting
              ? 'Processing...'
              : isRegister
              ? 'Create Account'
              : 'Sign In'}
          </button>
        </form>

        <div className="mt-5 text-center text-xs text-slate-500">
          {isRegister ? (
            <p>
              Already have an account?{' '}
              <button
                type="button"
                onClick={() => setIsRegister(false)}
                className="text-sky-600 font-semibold hover:underline"
              >
                Sign in
              </button>
            </p>
          ) : (
            <p>
              Don't have an account?{' '}
              <button
                type="button"
                onClick={() => setIsRegister(true)}
                className="text-sky-600 font-semibold hover:underline"
              >
                Register as Citizen
              </button>
            </p>
          )}
        </div>

        <div className="mt-5 pt-4 border-t border-slate-100">
          <p className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider text-center mb-2.5">
            Quick Demo Role Login
          </p>
          <div className="grid grid-cols-2 gap-2">
            {(
              [
                { role: 'CITIZEN', name: 'Bhumika (Citizen)', email: 'citizen@civicpulse.local' },
                { role: 'SUPERVISOR', name: 'R. Verma (Supervisor)', email: 'supervisor@civicpulse.local' },
                { role: 'WORKER', name: 'Vikram Singh (Worker)', email: 'worker@civicpulse.local' },
                { role: 'ADMIN', name: 'System Admin', email: 'admin@civicpulse.local' },
              ] as const
            ).map((demo) => (
              <button
                key={demo.role}
                type="button"
                onClick={() => {
                  login({
                    id: `demo-${demo.role.toLowerCase()}`,
                    fullName: demo.name,
                    email: demo.email,
                    role: demo.role,
                  });
                  onClose();
                }}
                className="px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 bg-slate-50 hover:bg-sky-50 hover:border-sky-300 hover:text-sky-700 text-slate-700 transition-colors"
              >
                {demo.role}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
    </div>
  );
};
