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

  return (
    <div className="min-h-screen bg-slate-50/60 text-slate-900 flex flex-col font-sans selection:bg-sky-500 selection:text-white">
      {/* Top Navbar */}
      <header className="border-b border-slate-200/80 bg-white/90 backdrop-blur-md sticky top-0 z-40 shadow-xs">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-sky-600 via-sky-500 to-blue-600 text-white flex items-center justify-center shadow-md shadow-sky-500/20">
              <Activity className="w-6 h-6 animate-pulse" />
            </div>
            <div>
              <div className="flex items-center space-x-2">
                <h1 className="font-extrabold text-xl tracking-tight bg-gradient-to-r from-slate-900 via-slate-800 to-sky-900 bg-clip-text text-transparent">
                  CivicPulse
                </h1>
              </div>
              <p className="text-[11px] font-medium text-slate-500">Smart City Operations & Citizen Reporting</p>
            </div>
          </div>

          <div className="flex items-center space-x-3">
            <NotificationBell />
            {user ? (
              <div className="flex items-center space-x-3">
                <div className="flex items-center space-x-2.5 bg-slate-100/80 border border-slate-200/60 py-1.5 px-3 rounded-xl text-xs shadow-2xs">
                  <div className="w-5 h-5 rounded-full bg-sky-600 text-white flex items-center justify-center text-[10px] font-bold">
                    {user.fullName.charAt(0)}
                  </div>
                  <span className="font-semibold text-slate-700">{user.fullName}</span>
                  <span className="bg-sky-100 text-sky-800 text-[10px] font-bold px-2 py-0.5 rounded-md uppercase tracking-wider border border-sky-200">
                    {user.role}
                  </span>
                </div>
                <button
                  onClick={logout}
                  className="p-2 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-xl transition-all"
                  title="Logout"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <button
                onClick={() => setAuthModalOpen(true)}
                className="flex items-center space-x-2 text-xs font-bold px-4 py-2 rounded-xl bg-gradient-to-r from-sky-600 to-blue-600 hover:from-sky-700 hover:to-blue-700 text-white shadow-sm hover:shadow transition-all"
              >
                <LogIn className="w-4 h-4" />
                <span>Citizen Sign In / Register</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Container */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
        {/* City Operations Hero Bar */}
        {/* Civic Blue Hero Banner */}
        <div className="rounded-2xl bg-gradient-to-br from-[#16336D] via-[#1E40AF] to-[#1E3A8A] p-7 md:p-9 text-white shadow-lg relative overflow-hidden">
          <div className="absolute right-0 top-0 bottom-0 w-1/2 bg-[radial-gradient(circle_at_center,rgba(255,255,255,0.08),transparent_70%)] pointer-events-none" />
          <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="space-y-2.5 max-w-xl">
              <span className="text-[11px] font-semibold tracking-wide text-blue-100 bg-white/10 border border-white/20 px-3 py-1 rounded-full inline-block">
                CivicPulse — Citizen Grievance Tracking Platform
              </span>
              <h2 className="text-3xl md:text-4xl font-extrabold tracking-tight text-white leading-tight">
                Empowering Citizens.<br />Enabling Governance.
              </h2>
              <p className="text-xs md:text-sm text-blue-100/90 leading-relaxed">
                A transparent civic grievance platform — report local issues with photo evidence, track field repairs live, and verify resolutions.
              </p>
              {canCitizen && (
                <div className="pt-2 flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      if (!user) setAuthModalOpen(true);
                      else setActiveTab('submit');
                    }}
                    className="px-5 py-2.5 bg-[#F97316] hover:bg-[#EA580C] hover:-translate-y-0.5 text-white text-xs font-bold rounded-full shadow-md shadow-orange-950/20 transition-all cursor-pointer"
                  >
                    File a Complaint →
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('list')}
                    className="px-5 py-2.5 bg-white/10 hover:bg-white/20 border border-white/25 text-white text-xs font-semibold rounded-full transition-all cursor-pointer"
                  >
                    Track Status
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* 4 Live Stat Cards */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs hover:-translate-y-1 hover:shadow-md transition-all duration-200 text-center">
            <p className="text-2xl font-extrabold text-[#16336D]">{complaints.length}</p>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 mt-1">
              Complaints Filed
            </p>
          </div>
          <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs hover:-translate-y-1 hover:shadow-md transition-all duration-200 text-center">
            <p className="text-2xl font-extrabold text-emerald-600">
              {complaints.filter((c) => c.status === 'RESOLVED').length}
            </p>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 mt-1">
              Complaints Resolved
            </p>
          </div>
          <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs hover:-translate-y-1 hover:shadow-md transition-all duration-200 text-center">
            <p className="text-2xl font-extrabold text-[#F97316]">
              {complaints.filter((c) => c.status !== 'SUBMITTED' && c.status !== 'RESOLVED').length}
            </p>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 mt-1">
              In Progress
            </p>
          </div>
          <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs hover:-translate-y-1 hover:shadow-md transition-all duration-200 text-center">
            <p className="text-2xl font-extrabold text-rose-600">
              {complaints.filter((c) => c.status === 'SUBMITTED').length}
            </p>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 mt-1">
              Pending Review
            </p>
          </div>
        </div>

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

      {/* Dark Navy Civic Footer */}
      <footer className="bg-[#0F2347] text-white mt-12">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8 text-xs">
          <div className="space-y-2.5">
            <div className="flex items-center space-x-2">
              <div className="w-7 h-7 rounded-lg bg-white/10 flex items-center justify-center font-bold text-white">
                CP
              </div>
              <span className="text-base font-extrabold tracking-tight">CivicPulse</span>
            </div>
            <p className="text-blue-200/80 leading-relaxed">
              Empowering citizens to report civic issues, track resolutions, and collaborate with local municipal departments.
            </p>
          </div>

          <div>
            <h4 className="font-bold uppercase tracking-wider text-white mb-3">Quick Links</h4>
            <ul className="space-y-2 text-blue-200/80">
              <li>
                <button type="button" onClick={() => setActiveTab('submit')} className="hover:text-white cursor-pointer">
                  File Complaint
                </button>
              </li>
              <li>
                <button type="button" onClick={() => setActiveTab('list')} className="hover:text-white cursor-pointer">
                  Track Status
                </button>
              </li>
              <li>
                <button type="button" onClick={() => setActiveTab('map')} className="hover:text-white cursor-pointer">
                  Live Map
                </button>
              </li>
            </ul>
          </div>

          <div>
            <h4 className="font-bold uppercase tracking-wider text-white mb-3">Departments</h4>
            <ul className="space-y-2 text-blue-200/80">
              <li>Roads & Public Works</li>
              <li>Sanitation & Water Board</li>
              <li>Street Lighting & Traffic</li>
            </ul>
          </div>

          <div>
            <h4 className="font-bold uppercase tracking-wider text-white mb-3">Contact</h4>
            <ul className="space-y-2 text-blue-200/80">
              <li>Helpline: 1800-CIVIC-01</li>
              <li>support@civicpulse.gov.in</li>
              <li>Municipal Civic Authority Office</li>
            </ul>
          </div>
        </div>
      </footer>
      </main>

      <AuthModal isOpen={authModalOpen} onClose={() => setAuthModalOpen(false)} />
    </div>
  );
}

export default App;
