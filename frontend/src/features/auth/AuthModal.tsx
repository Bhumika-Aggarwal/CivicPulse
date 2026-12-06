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

    const endpoint = isRegister
      ? 'http://localhost:4000/api/v1/auth/register'
      : 'http://localhost:4000/api/v1/auth/login';

    const payload = isRegister ? { fullName, email, password } : { email, password };

    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        credentials: 'include',
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error?.message || 'Authentication failed');
      }

      login(data.data.user, data.data.accessToken);
      onClose();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'An unexpected error occurred');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-white flex flex-col md:flex-row overflow-y-auto">
      {/* Left Visual Showcase Panel */}
      <div className="hidden md:flex md:w-1/2 bg-gradient-to-br from-[#F0F5FF] via-[#E8F0FE] to-[#F8FAFC] p-12 flex-col justify-between relative overflow-hidden border-r border-slate-200/70">
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#16336D] text-white flex items-center justify-center font-extrabold text-sm shadow-sm">
              CP
            </div>
            <div>
              <span className="font-bold text-slate-900 block leading-none">CivicPulse</span>
              <span className="text-[11px] text-slate-500">Citizen Grievance Platform</span>
            </div>
          </div>
          <div className="bg-white rounded-xl px-3.5 py-2 shadow-sm border border-slate-200/70 text-right">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 block">
              Active Citizens
            </span>
            <span className="text-sm font-extrabold text-[#16336D]">95+</span>
          </div>
        </div>

        <div className="my-auto py-10 text-center max-w-md mx-auto space-y-4">
          <h2 className="text-4xl font-extrabold tracking-tight text-slate-900 leading-tight">
            Your City,<br />
            <span className="text-[#1E40AF]">Your</span>{' '}
            <span className="text-[#F97316]">Voice.</span>
          </h2>
          <p className="text-sm text-slate-600 leading-relaxed">
            Empowering citizens to report local infrastructure issues, track field repairs in real time, and hold authorities accountable — transparently.
          </p>
          <div className="pt-4 flex flex-wrap items-center justify-center gap-2.5">
            <span className="px-3 py-1.5 bg-white rounded-full text-xs font-semibold text-slate-700 border border-slate-200 shadow-xs">
              Live Map Tracking
            </span>
            <span className="px-3 py-1.5 bg-white rounded-full text-xs font-semibold text-slate-700 border border-slate-200 shadow-xs">
              Photo Evidence
            </span>
            <span className="px-3 py-1.5 bg-white rounded-full text-xs font-semibold text-slate-700 border border-slate-200 shadow-xs">
              Verified Resolution
            </span>
          </div>
        </div>

        <div className="flex items-center justify-between text-xs text-slate-400">
          <span>CivicPulse Smart City Operations</span>
          <span>24/7 Transparent SLA Tracking</span>
        </div>
      </div>

      {/* Right Form Panel */}
      <div className="flex-1 flex items-center justify-center p-6 sm:p-10 bg-white">
        <div className="w-full max-w-md">
          <button
            type="button"
            onClick={onClose}
            className="text-xs font-semibold text-slate-500 hover:text-slate-800 mb-6 inline-flex items-center gap-1 cursor-pointer"
          >
            ← Back to Home
          </button>

          <div className="mb-6">
            <h2 className="text-2xl font-extrabold text-slate-900">
              {isRegister ? 'Create Account' : 'Welcome Back'}
            </h2>
            <p className="text-xs text-slate-500 mt-1">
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
            className="w-full py-2.5 px-4 bg-sky-600 hover:bg-sky-700 text-white font-medium rounded-lg text-sm transition-colors shadow-sm disabled:opacity-50"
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
