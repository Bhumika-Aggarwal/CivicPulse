import { useState, useEffect } from 'react';
import {
  Activity,
  LogIn,
  LogOut,
  PlusCircle,
  List,
  TrendingUp,
  UserCheck,
  HardHat,
  Map as MapIcon,
  Settings,
} from 'lucide-react';
import { useAuth } from './context/AuthContext';
import { useComplaints } from './context/ComplaintContext';
import { AuthModal } from './features/auth/AuthModal';
import { ComplaintForm } from './features/complaints/ComplaintForm';
import { ComplaintList } from './features/complaints/ComplaintList';
import { AuthorityDashboard } from './features/authority/AuthorityDashboard';
import { WorkerPortal } from './features/worker/WorkerPortal';
import { LiveOperationsMap } from './features/map/LiveOperationsMap';
import { NotificationBell } from './features/notifications/NotificationBell';
import { AdminPortal } from './features/admin/AdminPortal';

interface HealthData {
  status: string;
  service: string;
  timestamp: string;
  uptime: number;
  database: string;
}

export function App() {
  const { user, logout } = useAuth();
  const { complaints } = useComplaints();
  const [, setHealth] = useState<HealthData | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<'submit' | 'list' | 'authority' | 'worker' | 'map' | 'admin'>('submit');
  const [refreshTrigger, setRefreshTrigger] = useState(0);

  const role = user?.role || 'CITIZEN';
  const visibleComplaints =
    role === 'CITIZEN'
      ? complaints.filter((c) => {
          if (!user) return false;
          if (c.citizenId) return c.citizenId === user.id;
          if (c.citizenEmail) return c.citizenEmail === user.email;
          return c.citizenName === user.fullName;
        })
      : complaints;
  const canCitizen = role === 'CITIZEN';
  const canSupervisor = role === 'SUPERVISOR';
  const canWorker = role === 'WORKER';
  const canAdmin = role === 'ADMIN';

  useEffect(() => {
    if (role === 'SUPERVISOR') setActiveTab('authority');
    else if (role === 'WORKER') setActiveTab('worker');
    else if (role === 'ADMIN') setActiveTab('admin');
    else setActiveTab('submit');
  }, [role]);

  useEffect(() => {
    fetch('http://localhost:4000/api/v1/health')
      .then((res) => {
        if (!res.ok && res.status !== 503) throw new Error('API probe failed');
        return res.json();
      })
      .then((data) => {
        setHealth(data.data);
      })
      .catch(() => {});
  }, []);

  const surface =
    role === 'WORKER' ? 'field' : role === 'SUPERVISOR' || role === 'ADMIN' ? 'console' : 'civic';

  return (
    <div
      data-surface={surface}
      className="min-h-dvh bg-page text-primary flex flex-col font-sans selection:bg-civic-600 selection:text-white"
    >
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>
      {/* Milanote Clean White Header (#FFFFFF) */}
      <header className="bg-surface text-primary sticky top-0 z-header h-16 border-b border-subtle">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-full flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <div className="w-8 h-8 rounded bg-[#F05A28] text-white flex items-center justify-center">
              <Activity className="w-5 h-5" aria-hidden />
            </div>
            <div>
              <h1 className="font-display font-semibold text-xl tracking-tight text-primary leading-none">
                CivicPulse
              </h1>
            </div>
          </div>

          <div className="flex items-center space-x-3">
            <NotificationBell />
            {user ? (
              <div className="flex items-center space-x-3">
                <div className="flex items-center space-x-2 bg-page border border-subtle py-1.5 px-3 rounded text-xs">
                  <div className="w-5 h-5 rounded-full bg-[#F05A28] text-white flex items-center justify-center text-[10px] font-semibold">
                    {user.fullName.charAt(0)}
                  </div>
                  <span className="font-medium text-primary">{user.fullName}</span>
                  <span className="bg-action-tint text-[#B83E14] text-[11px] font-medium px-2 py-0.5 rounded-full">
                    {user.role.charAt(0) + user.role.slice(1).toLowerCase()}
                  </span>
                </div>
                <button
                  onClick={logout}
                  className="p-2 text-secondary hover:text-[#F05A28] hover:bg-page rounded transition-colors"
                  title="Sign out"
                  aria-label="Sign out"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <button
                onClick={() => setAuthModalOpen(true)}
                className="flex items-center space-x-2 text-sm font-medium px-5 py-2.5 rounded bg-[#F05A28] hover:bg-[#D94E1F] text-white transition-colors"
              >
                <LogIn className="w-4 h-4" />
                <span>Sign in</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Full-Bleed Dark Hero Section (#2D2D3A) */}
      <section className="bg-[#2D2D3A] text-white py-14 md:py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl space-y-5">
            <p className="text-sm font-medium text-[#F05A28]">
              CivicPulse — Citizen grievance platform
            </p>
            <h2 className="font-display text-4xl md:text-[3.25rem] font-semibold text-white leading-[1.1] tracking-[-0.02em]">
              Organize civic issues.<br />Track every fix.
            </h2>
            <p className="text-base text-white/80 leading-[1.6] max-w-xl">
              Report potholes, sanitation, water leaks, or streetlight outages with photo evidence — and follow every step from dispatch to verified resolution.
            </p>
            {canCitizen && (
              <div className="pt-2 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    if (!user) setAuthModalOpen(true);
                    else setActiveTab('submit');
                  }}
                  className="px-6 py-3 bg-[#F05A28] hover:bg-[#D94E1F] text-white text-base font-medium rounded transition-colors cursor-pointer"
                >
                  Submit complaint
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('list')}
                  className="px-6 py-3 bg-white hover:bg-[#F5F5F5] text-[#1A1A1A] text-base font-medium rounded transition-colors cursor-pointer"
                >
                  Track status
                </button>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Main Container on #F5F5F5 Warm Canvas */}
      <main id="main-content" className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
        {/* 4 Milanote Feature Cards (White + Colored Top Borders) */}
        <section className="grid grid-cols-2 md:grid-cols-4 gap-5">
          <div className="bg-surface border border-subtle border-t-4 border-t-[#F05A28] rounded-lg p-6">
            <p className="font-display text-3xl font-semibold text-primary tabular-nums">{visibleComplaints.length}</p>
            <p className="text-sm text-secondary mt-1">Complaints filed</p>
          </div>
          <div className="bg-surface border border-subtle border-t-4 border-t-[#198038] rounded-lg p-6">
            <p className="font-display text-3xl font-semibold text-[#198038] tabular-nums">
              {visibleComplaints.filter((c) => c.status === 'RESOLVED').length}
            </p>
            <p className="text-sm text-secondary mt-1">Complaints resolved</p>
          </div>
          <div className="bg-surface border border-subtle border-t-4 border-t-[#3B82F6] rounded-lg p-6">
            <p className="font-display text-3xl font-semibold text-[#1A1A1A] tabular-nums">
              {visibleComplaints.filter((c) => c.status !== 'SUBMITTED' && c.status !== 'RESOLVED').length}
            </p>
            <p className="text-sm text-secondary mt-1">In progress</p>
          </div>
          <div className="bg-surface border border-subtle border-t-4 border-t-[#2D2D3A] rounded-lg p-6">
            <p className="font-display text-3xl font-semibold text-[#1A1A1A] tabular-nums">
              {visibleComplaints.filter((c) => c.status === 'SUBMITTED').length}
            </p>
            <p className="text-sm text-secondary mt-1">Pending review</p>
          </div>
        </section>

        {/* View Switcher Tabs (Citizen / Supervisor / Worker) */}
        <div className="flex items-center justify-between border-b border-slate-200/80 pb-2 flex-wrap gap-2">
          <div className="flex space-x-2 flex-wrap gap-y-1">
            {canCitizen && (
              <>
                <button
                  onClick={() => setActiveTab('submit')}
                  className={`flex items-center space-x-2 px-4 py-2 text-xs font-bold rounded-xl transition-all ${
                    activeTab === 'submit'
                      ? 'bg-sky-600 text-white shadow-md shadow-sky-500/20'
                      : 'text-slate-600 hover:bg-white hover:text-slate-900 border border-transparent hover:border-slate-200'
                  }`}
                >
                  <PlusCircle className="w-4 h-4" />
                  <span>Report Issue</span>
                </button>
                <button
                  onClick={() => setActiveTab('list')}
                  className={`flex items-center space-x-2 px-4 py-2 text-xs font-bold rounded-xl transition-all ${
                    activeTab === 'list'
                      ? 'bg-sky-600 text-white shadow-md shadow-sky-500/20'
                      : 'text-slate-600 hover:bg-white hover:text-slate-900 border border-transparent hover:border-slate-200'
                  }`}
                >
                  <List className="w-4 h-4" />
                  <span>Citizen Tracker</span>
                </button>
              </>
            )}
            {canSupervisor && (
              <button
                onClick={() => setActiveTab('authority')}
                className={`flex items-center space-x-2 px-4 py-2 text-xs font-bold rounded-xl transition-all ${
                  activeTab === 'authority'
                    ? 'bg-blue-700 text-white shadow-md shadow-blue-600/20'
                    : 'text-slate-600 hover:bg-white hover:text-slate-900 border border-transparent hover:border-slate-200'
                }`}
              >
                <UserCheck className="w-4 h-4" />
                <span>Supervisor Dispatch</span>
              </button>
            )}
            {canWorker && (
              <button
                onClick={() => setActiveTab('worker')}
                className={`flex items-center space-x-2 px-4 py-2 text-xs font-bold rounded-xl transition-all ${
                  activeTab === 'worker'
                    ? 'bg-sky-600 text-white shadow-md shadow-sky-500/20'
                    : 'text-slate-600 hover:bg-white hover:text-slate-900 border border-transparent hover:border-slate-200'
                }`}
              >
                <HardHat className="w-4 h-4" />
                <span>Worker Tasks</span>
              </button>
            )}
            <button
              onClick={() => setActiveTab('map')}
              className={`flex items-center space-x-2 px-4 py-2 text-xs font-bold rounded-xl transition-all ${
                activeTab === 'map'
                  ? 'bg-indigo-600 text-white shadow-md shadow-indigo-500/20'
                  : 'text-slate-600 hover:bg-white hover:text-slate-900 border border-transparent hover:border-slate-200'
              }`}
            >
              <MapIcon className="w-4 h-4" />
              <span>Live Map</span>
            </button>
            {canAdmin && (
              <button
                onClick={() => setActiveTab('admin')}
              className={`flex items-center space-x-2 px-4 py-2 text-xs font-bold rounded-xl transition-all ${
                activeTab === 'admin'
                  ? 'bg-slate-900 text-white shadow-md shadow-slate-700/20'
                  : 'text-slate-600 hover:bg-white hover:text-slate-900 border border-transparent hover:border-slate-200'
              }`}
            >
              <Settings className="w-4 h-4" />
              <span>Admin Console</span>
            </button>
            )}
          </div>

          <div className="hidden sm:flex items-center space-x-2 text-xs font-medium text-slate-500">
            <TrendingUp className="w-3.5 h-3.5 text-emerald-500" />
            <span>Live Tracking Ready</span>
          </div>
        </div>

        {/* Tab Content Display */}
        {activeTab === 'submit' && (
          <ComplaintForm
            onSuccess={() => {
              setRefreshTrigger((prev) => prev + 1);
              setActiveTab('list');
            }}
            onRequireAuth={() => setAuthModalOpen(true)}
          />
        )}

        {activeTab === 'list' && (
          <ComplaintList
            refreshTrigger={refreshTrigger}
            onSwitchToSubmit={() => setActiveTab('submit')}
          />
        )}

        {activeTab === 'authority' && <AuthorityDashboard />}

        {activeTab === 'worker' && <WorkerPortal />}

        {activeTab === 'map' && <LiveOperationsMap />}

        {activeTab === 'admin' && <AdminPortal />}

      </main>

      {/* Milanote Dark Surface Footer (#2D2D3A) */}
      <footer className="bg-[#2D2D3A] text-white/75 mt-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8 text-sm">
          <div className="space-y-3">
            <span className="text-lg font-semibold text-white block">CivicPulse</span>
            <p className="text-xs text-ink-30 leading-relaxed">
              Empowering citizens to report civic issues, track resolutions, and collaborate with municipal departments.
            </p>
          </div>

          <div>
            <h4 className="font-semibold text-white mb-3 text-sm">Quick links</h4>
            <ul className="space-y-2 text-xs text-ink-30">
              <li>
                <button type="button" onClick={() => setActiveTab('submit')} className="hover:text-white cursor-pointer">
                  Submit complaint
                </button>
              </li>
              <li>
                <button type="button" onClick={() => setActiveTab('list')} className="hover:text-white cursor-pointer">
                  My complaints
                </button>
              </li>
              <li>
                <button type="button" onClick={() => setActiveTab('map')} className="hover:text-white cursor-pointer">
                  Live map
                </button>
              </li>
            </ul>
          </div>

          <div>
            <h4 className="font-semibold text-white mb-3 text-sm">Departments</h4>
            <ul className="space-y-2 text-xs text-ink-30">
              <li>Roads & Infrastructure</li>
              <li>Public Health & Sanitation</li>
              <li>Water Supply & Sewerage</li>
              <li>Electrical & Lighting</li>
            </ul>
          </div>

          <div>
            <h4 className="font-semibold text-white mb-3 text-sm">Contact</h4>
            <ul className="space-y-2 text-xs text-ink-30">
              <li>Helpline: 1800-CIVIC-01</li>
              <li>support@civicpulse.gov.in</li>
              <li>Municipal Civic Authority Office</li>
            </ul>
          </div>
        </div>
      </footer>

      <AuthModal isOpen={authModalOpen} onClose={() => setAuthModalOpen(false)} />
    </div>
  );
}

export default App;
