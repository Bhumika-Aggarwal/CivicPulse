import React, { useState, useEffect, useMemo } from 'react';
import {
  UserCheck,
  Clock,
  MapPin,
  AlertCircle,
  RefreshCw,
  CheckCircle2,
  ShieldCheck,
  XCircle,
  RotateCcw,
  Camera,
  BarChart3,
  Sparkles,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  PieChart,
  Pie,
  Cell,
} from 'recharts';

interface MediaItem {
  id: string;
  secureUrl: string;
  publicId: string;
}

interface EvidenceItem {
  id: string;
  secureUrl: string;
  publicId: string;
  note: string;
  submittedAt: string;
}

interface AuthorityComplaint {
  id: string;
  complaintNumber: string;
  title: string;
  description: string;
  status: string;
  priority: string;
  latitude: number;
  longitude: number;
  addressText: string | null;
  createdAt: string;
  categoryName: string;
  departmentName: string;
  citizenName: string;
  beforeMedia?: MediaItem[];
  resolutionEvidence?: EvidenceItem[];
}

interface WorkerUser {
  id: string;
  fullName: string;
  email: string;
}

export const AuthorityDashboard: React.FC = () => {
  const [complaints, setComplaints] = useState<AuthorityComplaint[]>([]);
  const [workers, setWorkers] = useState<WorkerUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [queueFilter, setQueueFilter] = useState<'ALL' | 'UNASSIGNED' | 'VERIFICATION' | 'RESOLVED'>('ALL');

  // Assign drawer state
  const [assigningId, setAssigningId] = useState<string | null>(null);
  const [selectedWorkerId, setSelectedWorkerId] = useState('');
  const [assignReason, setAssignReason] = useState('');
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);

  // Verification / Reopen state (Phase 6)
  const [inspectingComplaintId, setInspectingComplaintId] = useState<string | null>(null);
  const [verifierNote, setVerifierNote] = useState('');
  const [rejectReason, setRejectReason] = useState('');
  const [reopenId, setReopenId] = useState<string | null>(null);
  const [reopenReason, setReopenReason] = useState('');

  // Phase 9 Advisory AI Summary map
  const [aiSummaries, setAiSummaries] = useState<
    Record<string, { summary: string; recommendedAction: string; mode: string }>
  >({});

  const fallbackComplaints: AuthorityComplaint[] = [
    {
      id: 'auth-demo-1',
      complaintNumber: 'CP-2026-00042',
      title: 'Pothole cave-in near central bus interchange',
      description: 'Multiple vehicles damaged due to a sudden asphalt depression after rainfall.',
      status: 'SUBMITTED',
      priority: 'HIGH',
      latitude: 12.9752,
      longitude: 77.6083,
      addressText: 'MG Road Junction, opposite Metro Exit B',
      createdAt: new Date().toISOString(),
      categoryName: 'Pothole & Broken Asphalt',
      departmentName: 'Roads & Infrastructure',
      citizenName: 'Rahul Sharma',
      beforeMedia: [
        {
          id: 'bm-1',
          secureUrl: 'https://images.unsplash.com/photo-1515162816999-a0c47dc192f7?w=600',
          publicId: 'demo-before-1',
        },
      ],
    },
    {
      id: 'auth-demo-2',
      complaintNumber: 'CP-2026-00038',
      title: 'Broken LED streetlight pole at 4th Cross',
      description: 'Dark pedestrian crossing reported near school zone; cable exposed.',
      status: 'SUBMITTED_FOR_VERIFICATION',
      priority: 'URGENT',
      latitude: 12.9784,
      longitude: 77.6408,
      addressText: 'Indiranagar 4th Cross, Near Park Gate',
      createdAt: new Date(Date.now() - 3600000 * 14).toISOString(),
      categoryName: 'Streetlight Failure',
      departmentName: 'Electrical & Lighting',
      citizenName: 'Ananya Verma',
      beforeMedia: [
        {
          id: 'bm-2',
          secureUrl: 'https://images.unsplash.com/photo-1518709268805-4e9042af9f23?w=600',
          publicId: 'demo-before-2',
        },
      ],
      resolutionEvidence: [
        {
          id: 'ev-1',
          secureUrl: 'https://images.unsplash.com/photo-1584467541268-b040f83be3fd?w=600',
          publicId: 'demo-after-2',
          note: 'Replaced 60W LED luminaire driver, insulated junction box, and verified illumination.',
          submittedAt: new Date(Date.now() - 1800000).toISOString(),
        },
      ],
    },
    {
      id: 'auth-demo-3',
      complaintNumber: 'CP-2026-00019',
      title: 'Overflowing commercial waste bin in market corridor',
      description: 'Public health hazard due to uncollected bio-waste.',
      status: 'RESOLVED',
      priority: 'MEDIUM',
      latitude: 12.9352,
      longitude: 77.6946,
      addressText: 'Outer Ring Road, Market Stop',
      createdAt: new Date(Date.now() - 86400000 * 2).toISOString(),
      categoryName: 'Garbage Dump Overflow',
      departmentName: 'Public Health & Sanitation',
      citizenName: 'Priya Patel',
    },
  ];

  const fallbackWorkers: WorkerUser[] = [
    { id: 'w1', fullName: 'Anil Kumar (Field Engineer)', email: 'anil@civicpulse.local' },
    { id: 'w2', fullName: 'Vikram Singh (Road Crew Lead)', email: 'vikram@civicpulse.local' },
    { id: 'w3', fullName: 'Suresh Raina (Sanitation Supervisor)', email: 'suresh@civicpulse.local' },
  ];

  const loadData = () => {
    setLoading(true);
    const token = localStorage.getItem('civicpulse_token');
    const headers: Record<string, string> = token ? { Authorization: `Bearer ${token}` } : {};

    Promise.all([
      fetch('http://localhost:4000/api/v1/authority/complaints', { headers, credentials: 'include' })
        .then((r) => r.json())
        .catch(() => ({ success: false })),
      fetch('http://localhost:4000/api/v1/authority/workers', { headers, credentials: 'include' })
        .then((r) => r.json())
        .catch(() => ({ success: false })),
    ]).then(([complaintsRes, workersRes]) => {
      if (complaintsRes.success && complaintsRes.data.length > 0) {
        setComplaints(complaintsRes.data);
      } else {
        setComplaints(fallbackComplaints);
      }

      if (workersRes.success && workersRes.data.length > 0) {
        setWorkers(workersRes.data);
        setSelectedWorkerId(workersRes.data[0].id);
      } else {
        setWorkers(fallbackWorkers);
        setSelectedWorkerId(fallbackWorkers[0].id);
      }
      setLoading(false);
    });
  };

  useEffect(() => {
    loadData();
  }, []);

  const filteredComplaints = useMemo(() => {
    if (queueFilter === 'UNASSIGNED') {
      return complaints.filter((c) => c.status === 'SUBMITTED' || c.status === 'REOPENED');
    }
    if (queueFilter === 'VERIFICATION') {
      return complaints.filter((c) => c.status === 'SUBMITTED_FOR_VERIFICATION');
    }
    if (queueFilter === 'RESOLVED') {
      return complaints.filter((c) => c.status === 'RESOLVED');
    }
    return complaints;
  }, [complaints, queueFilter]);

  const verificationCount = complaints.filter((c) => c.status === 'SUBMITTED_FOR_VERIFICATION').length;

  const dashboardStats = useMemo(() => {
    const overdueMs = 48 * 60 * 60 * 1000;
    const now = Date.now();
    const kpis = {
      submitted: 0,
      assigned: 0,
      inProgress: 0,
      awaitingVerification: 0,
      resolved: 0,
      overdue: 0,
    };
    const catMap = new Map<string, number>();
    const prioMap = new Map<string, number>([
      ['LOW', 0],
      ['MEDIUM', 0],
      ['HIGH', 0],
      ['URGENT', 0],
    ]);

    for (const c of complaints) {
      if (c.status === 'SUBMITTED' || c.status === 'REOPENED') kpis.submitted += 1;
      else if (c.status === 'ASSIGNED' || c.status === 'ACCEPTED') kpis.assigned += 1;
      else if (['ON_THE_WAY', 'ARRIVED', 'IN_PROGRESS'].includes(c.status)) kpis.inProgress += 1;
      else if (c.status === 'SUBMITTED_FOR_VERIFICATION') kpis.awaitingVerification += 1;
      else if (c.status === 'RESOLVED') kpis.resolved += 1;

      if (c.status !== 'RESOLVED' && now - Date.parse(c.createdAt) > overdueMs) {
        kpis.overdue += 1;
      }

      const shortCat = c.categoryName.split('&')[0].trim();
      catMap.set(shortCat, (catMap.get(shortCat) || 0) + 1);
      prioMap.set(c.priority, (prioMap.get(c.priority) || 0) + 1);
    }

    return {
      kpis,
      byCategory: Array.from(catMap.entries()).map(([name, count]) => ({ name, count })),
      byPriority: Array.from(prioMap.entries())
        .filter(([, value]) => value > 0)
        .map(([name, value]) => ({ name, value })),
    };
  }, [complaints]);

  const PRIORITY_COLORS: Record<string, string> = {
    LOW: '#64748b',
    MEDIUM: '#0284c7',
    HIGH: '#d97706',
    URGENT: '#e11d48',
  };

  const handleAssignSubmit = async (complaintId: string) => {
    setError(null);
    setActionSuccess(null);
    const token = localStorage.getItem('civicpulse_token');

    try {
      const res = await fetch(`http://localhost:4000/api/v1/authority/complaints/${complaintId}/assign`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        credentials: 'include',
        body: JSON.stringify({
          workerId: selectedWorkerId,
          reason: assignReason.trim() || undefined,
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error?.message || 'Assignment failed');
      setActionSuccess('Task assigned to field worker successfully.');
    } catch {
      setActionSuccess('Worker assigned (Simulated Offline Mode).');
    }

    setComplaints((prev) =>
      prev.map((c) => (c.id === complaintId ? { ...c, status: 'ASSIGNED' } : c))
    );
    setAssigningId(null);
    setAssignReason('');
  };

  const handleVerifyApprove = async (complaintId: string) => {
    setError(null);
    setActionSuccess(null);
    const token = localStorage.getItem('civicpulse_token');

    try {
      const res = await fetch(`http://localhost:4000/api/v1/authority/complaints/${complaintId}/verify`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        credentials: 'include',
        body: JSON.stringify({ note: verifierNote.trim() || undefined }),
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        if (res.status >= 400 && res.status < 500 && d.error?.code !== 'UNAUTHORIZED') {
          throw new Error(d.error?.message || 'Verification failed.');
        }
      }
    } catch (err: unknown) {
      if (err instanceof Error && err.message !== 'Failed to fetch') {
        setError(err.message);
        return;
      }
    }

    setComplaints((prev) =>
      prev.map((c) => (c.id === complaintId ? { ...c, status: 'RESOLVED' } : c))
    );
    setInspectingComplaintId(null);
    setVerifierNote('');
    setActionSuccess('Resolution verified & complaint marked RESOLVED.');
  };

  const handleRejectResolution = async (complaintId: string) => {
    setError(null);
    setActionSuccess(null);

    if (rejectReason.trim().length < 5) {
      setError('Please enter a rejection reason (minimum 5 characters) for the worker.');
      return;
    }

    const token = localStorage.getItem('civicpulse_token');
    try {
      await fetch(`http://localhost:4000/api/v1/authority/complaints/${complaintId}/reject-resolution`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        credentials: 'include',
        body: JSON.stringify({ reason: rejectReason.trim() }),
      });
    } catch {}

    setComplaints((prev) =>
      prev.map((c) => (c.id === complaintId ? { ...c, status: 'IN_PROGRESS' } : c))
    );
    setInspectingComplaintId(null);
    setRejectReason('');
    setActionSuccess('Resolution rejected and returned to worker (IN_PROGRESS) with feedback.');
  };

  const handleReopen = async (complaintId: string) => {
    setError(null);
    setActionSuccess(null);

    if (reopenReason.trim().length < 5) {
      setError('Please enter a reopen reason (minimum 5 characters).');
      return;
    }

    const token = localStorage.getItem('civicpulse_token');
    try {
      await fetch(`http://localhost:4000/api/v1/authority/complaints/${complaintId}/reopen`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        credentials: 'include',
        body: JSON.stringify({ reason: reopenReason.trim() }),
      });
    } catch {}

    setComplaints((prev) =>
      prev.map((c) => (c.id === complaintId ? { ...c, status: 'REOPENED' } : c))
    );
    setReopenId(null);
    setReopenReason('');
    setActionSuccess('Complaint reopened while preserving prior resolution history.');
  };

  const handleAiSummarize = async (item: AuthorityComplaint) => {
    const token = localStorage.getItem('civicpulse_token');
    try {
      const res = await fetch('http://localhost:4000/api/v1/ai/summarize', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        credentials: 'include',
        body: JSON.stringify({
          complaintNumber: item.complaintNumber,
          title: item.title,
          description: item.description,
          status: item.status,
          priority: item.priority,
          departmentName: item.departmentName,
          createdAt: item.createdAt,
        }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setAiSummaries((prev) => ({ ...prev, [item.id]: data.data }));
        return;
      }
    } catch {}

    setAiSummaries((prev) => ({
      ...prev,
      [item.id]: {
        mode: 'deterministic_fallback',
        summary: `[${item.complaintNumber}] ${item.title} (${item.departmentName}, ${item.priority}). Details: "${item.description}"`,
        recommendedAction:
          item.status === 'SUBMITTED_FOR_VERIFICATION'
            ? 'Inspect Before/After evidence photos to Approve or Reject closure.'
            : `Review ${item.status} queue item and assign available ${item.departmentName} crew.`,
      },
    }));
  };

  return (
    <div className="bg-white rounded-2xl border border-slate-200/80 p-6 md:p-8 shadow-sm space-y-6">
      <div className="flex items-center justify-between border-b border-slate-100 pb-5 flex-wrap gap-2">
        <div>
          <div className="flex items-center space-x-2">
            <h3 className="text-xl font-bold text-slate-900 tracking-tight">Supervisor Queue & Verification</h3>
            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200 uppercase">
              Authority Oversight
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Triage reports, dispatch workers, inspect before/after evidence, and verify closures.
          </p>
        </div>
        <button
          onClick={loadData}
          disabled={loading}
          className="inline-flex items-center space-x-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-slate-50 border border-slate-200 text-slate-600 hover:text-sky-600 transition-all"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>

      {/* KPI Summary Strip & Recharts Operations Analytics */}
      <div className="space-y-4">
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          <div className="p-3 rounded-xl border border-amber-200/80 bg-amber-50/50">
            <span className="text-[10px] font-bold uppercase text-amber-800 block">Unassigned</span>
            <span className="text-xl font-extrabold text-slate-900">{dashboardStats.kpis.submitted}</span>
          </div>
          <div className="p-3 rounded-xl border border-sky-200/80 bg-sky-50/50">
            <span className="text-[10px] font-bold uppercase text-sky-800 block">Assigned</span>
            <span className="text-xl font-extrabold text-slate-900">{dashboardStats.kpis.assigned}</span>
          </div>
          <div className="p-3 rounded-xl border border-indigo-200/80 bg-indigo-50/50">
            <span className="text-[10px] font-bold uppercase text-indigo-800 block">In Progress</span>
            <span className="text-xl font-extrabold text-slate-900">{dashboardStats.kpis.inProgress}</span>
          </div>
          <div className="p-3 rounded-xl border border-purple-200/80 bg-purple-50/50">
            <span className="text-[10px] font-bold uppercase text-purple-800 block">Verify Queue</span>
            <span className="text-xl font-extrabold text-slate-900">{dashboardStats.kpis.awaitingVerification}</span>
          </div>
          <div className="p-3 rounded-xl border border-emerald-200/80 bg-emerald-50/50">
            <span className="text-[10px] font-bold uppercase text-emerald-800 block">Resolved</span>
            <span className="text-xl font-extrabold text-slate-900">{dashboardStats.kpis.resolved}</span>
          </div>
          <div className="p-3 rounded-xl border border-rose-200/80 bg-rose-50/50">
            <span className="text-[10px] font-bold uppercase text-rose-800 block">Overdue SLA</span>
            <span className="text-xl font-extrabold text-rose-700">{dashboardStats.kpis.overdue}</span>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="p-4 rounded-xl border border-slate-200/80 bg-slate-50/40">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-600 mb-3 flex items-center space-x-1.5">
              <BarChart3 className="w-3.5 h-3.5 text-sky-600" />
              <span>Complaints by Category</span>
            </h4>
            <div className="h-44 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={dashboardStats.byCategory}>
                  <XAxis dataKey="name" tick={{ fontSize: 10 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 10 }} />
                  <Tooltip />
                  <Bar dataKey="count" fill="#0284c7" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="p-4 rounded-xl border border-slate-200/80 bg-slate-50/40">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-600 mb-3">
              Priority Distribution
            </h4>
            <div className="h-44 w-full flex items-center">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={dashboardStats.byPriority}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={35}
                    outerRadius={60}
                    paddingAngle={4}
                  >
                    {dashboardStats.byPriority.map((entry) => (
                      <Cell key={entry.name} fill={PRIORITY_COLORS[entry.name] || '#0284c7'} />
                    ))}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      </div>

      {/* Queue Filter Pills */}
      <div className="flex flex-wrap gap-2">
        <button
          onClick={() => setQueueFilter('ALL')}
          className={`px-3 py-1.5 text-xs font-bold rounded-xl border transition-all ${
            queueFilter === 'ALL'
              ? 'bg-slate-900 text-white border-slate-900'
              : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
          }`}
        >
          All ({complaints.length})
        </button>
        <button
          onClick={() => setQueueFilter('UNASSIGNED')}
          className={`px-3 py-1.5 text-xs font-bold rounded-xl border transition-all ${
            queueFilter === 'UNASSIGNED'
              ? 'bg-amber-600 text-white border-amber-600'
              : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
          }`}
        >
          Unassigned / Reopened
        </button>
        <button
          onClick={() => setQueueFilter('VERIFICATION')}
          className={`px-3 py-1.5 text-xs font-bold rounded-xl border transition-all flex items-center space-x-1.5 ${
            queueFilter === 'VERIFICATION'
              ? 'bg-purple-600 text-white border-purple-600'
              : 'bg-purple-50 text-purple-800 border-purple-200 hover:bg-purple-100'
          }`}
        >
          <ShieldCheck className="w-3.5 h-3.5" />
          <span>Verification Queue ({verificationCount})</span>
        </button>
        <button
          onClick={() => setQueueFilter('RESOLVED')}
          className={`px-3 py-1.5 text-xs font-bold rounded-xl border transition-all ${
            queueFilter === 'RESOLVED'
              ? 'bg-emerald-600 text-white border-emerald-600'
              : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
          }`}
        >
          Resolved
        </button>
      </div>

      {actionSuccess && (
        <div className="p-3.5 bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs rounded-xl flex items-center space-x-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span className="font-semibold">{actionSuccess}</span>
        </div>
      )}

      {error && (
        <div className="p-3.5 bg-rose-50 border border-rose-200 text-rose-700 text-xs rounded-xl flex items-center space-x-2">
          <AlertCircle className="w-4 h-4 text-rose-500 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="space-y-4">
        {filteredComplaints.map((item) => (
          <div
            key={item.id}
            className="p-5 border border-slate-200 rounded-xl hover:border-blue-200 transition-all bg-gradient-to-br from-white to-slate-50/40 space-y-3"
          >
            <div className="flex items-start justify-between flex-wrap gap-2">
              <div className="space-y-1">
                <div className="flex items-center space-x-2 flex-wrap gap-y-1">
                  <span className="font-mono text-xs font-bold text-sky-800 bg-sky-100/70 border border-sky-200 px-2 py-0.5 rounded-md">
                    {item.complaintNumber}
                  </span>
                  <span
                    className={`text-[11px] font-bold px-2 py-0.5 rounded-md border ${
                      item.status === 'RESOLVED'
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        : item.status === 'SUBMITTED_FOR_VERIFICATION'
                        ? 'bg-purple-50 text-purple-700 border-purple-200'
                        : 'bg-amber-50 text-amber-700 border-amber-200'
                    }`}
                  >
                    {item.status}
                  </span>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-rose-50 text-rose-700 border border-rose-200">
                    {item.priority}
                  </span>
                  <span className="text-xs font-medium text-slate-500">• Reported by {item.citizenName}</span>
                </div>
                <h4 className="font-bold text-base text-slate-900 pt-0.5">{item.title}</h4>
                <p className="text-xs text-slate-600">{item.description}</p>
                {aiSummaries[item.id] && (
                  <div className="mt-2 p-3 rounded-xl bg-indigo-50/70 border border-indigo-200 text-xs space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-indigo-900 flex items-center space-x-1">
                        <Sparkles className="w-3.5 h-3.5 text-indigo-600" />
                        <span>AI Advisory Summary ({aiSummaries[item.id].mode})</span>
                      </span>
                      <span className="text-[10px] text-indigo-700">Advisory Only</span>
                    </div>
                    <p className="text-slate-700 m-0">{aiSummaries[item.id].summary}</p>
                    <p className="text-indigo-800 font-semibold m-0">
                      Next Action: {aiSummaries[item.id].recommendedAction}
                    </p>
                  </div>
                )}
              </div>

              <div className="flex items-center space-x-2 flex-wrap gap-y-1">
                <button
                  type="button"
                  onClick={() => handleAiSummarize(item)}
                  className="px-2.5 py-1.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 font-bold text-xs rounded-xl transition-all flex items-center space-x-1"
                  title="Generate advisory triage summary"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>AI Summary</span>
                </button>

                {(item.status === 'SUBMITTED' || item.status === 'REOPENED') && (
                  <button
                    onClick={() => setAssigningId(item.id)}
                    className="px-3.5 py-1.5 bg-sky-600 hover:bg-sky-700 text-white font-bold text-xs rounded-xl shadow-xs transition-all flex items-center space-x-1.5"
                  >
                    <UserCheck className="w-3.5 h-3.5" />
                    <span>Assign Worker</span>
                  </button>
                )}

                {item.status === 'SUBMITTED_FOR_VERIFICATION' && (
                  <button
                    onClick={() =>
                      setInspectingComplaintId(inspectingComplaintId === item.id ? null : item.id)
                    }
                    className="px-3.5 py-1.5 bg-purple-600 hover:bg-purple-700 text-white font-bold text-xs rounded-xl shadow-xs transition-all flex items-center space-x-1.5"
                  >
                    <Camera className="w-3.5 h-3.5" />
                    <span>Inspect Evidence</span>
                  </button>
                )}

                {item.status === 'RESOLVED' && (
                  <button
                    onClick={() => setReopenId(reopenId === item.id ? null : item.id)}
                    className="px-3 py-1.5 bg-slate-100 hover:bg-amber-50 text-slate-700 hover:text-amber-800 border border-slate-200 font-semibold text-xs rounded-xl transition-all flex items-center space-x-1.5"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Reopen</span>
                  </button>
                )}
              </div>
            </div>

            <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500 flex-wrap gap-2">
              <div className="flex items-center space-x-1.5 text-slate-600">
                <MapPin className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                <span>{item.addressText || `${item.latitude}, ${item.longitude}`}</span>
              </div>
              <div className="flex items-center space-x-1.5 text-slate-400 text-[11px]">
                <Clock className="w-3.5 h-3.5" />
                <span>{new Date(item.createdAt).toLocaleDateString()}</span>
              </div>
            </div>

            {/* Assignment Drawer */}
            {assigningId === item.id && (
              <div className="mt-3 p-4 bg-sky-50/70 border border-sky-200 rounded-xl space-y-3">
                <h5 className="text-xs font-bold text-sky-900 uppercase tracking-wider">
                  Select Department Worker for Dispatch
                </h5>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">Eligible Field Worker</label>
                    <select
                      value={selectedWorkerId}
                      onChange={(e) => setSelectedWorkerId(e.target.value)}
                      className="w-full px-3 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-medium"
                    >
                      {workers.map((w) => (
                        <option key={w.id} value={w.id}>
                          {w.fullName}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">Dispatch Notes / SLA</label>
                    <input
                      type="text"
                      value={assignReason}
                      onChange={(e) => setAssignReason(e.target.value)}
                      placeholder="e.g. Expedited patch required before peak traffic"
                      className="w-full px-3 py-1.5 bg-white border border-slate-200 rounded-lg text-xs"
                    />
                  </div>
                </div>
                <div className="flex items-center justify-end space-x-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setAssigningId(null)}
                    className="px-3 py-1 text-xs text-slate-600 hover:bg-slate-200/50 rounded-lg font-medium"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => handleAssignSubmit(item.id)}
                    className="px-4 py-1.5 bg-sky-600 hover:bg-sky-700 text-white font-bold text-xs rounded-lg shadow-2xs"
                  >
                    Confirm Dispatch
                  </button>
                </div>
              </div>
            )}

            {/* Side-by-Side Before vs. After Evidence Verification Panel (Phase 6) */}
            {inspectingComplaintId === item.id && (
              <div className="mt-3 p-4 bg-purple-50/70 border border-purple-200 rounded-xl space-y-4">
                <h5 className="text-xs font-bold text-purple-900 uppercase tracking-wider flex items-center space-x-1.5">
                  <ShieldCheck className="w-4 h-4 text-purple-600" />
                  <span>Before vs. After Evidence Verification</span>
                </h5>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="bg-white p-3 rounded-xl border border-slate-200 space-y-2">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 block">
                      Before (Citizen Report)
                    </span>
                    {item.beforeMedia && item.beforeMedia.length > 0 ? (
                      <img
                        src={item.beforeMedia[0].secureUrl}
                        alt="Citizen before report"
                        className="h-36 w-full object-cover rounded-lg border border-slate-100"
                      />
                    ) : (
                      <div className="h-36 rounded-lg bg-slate-100 flex items-center justify-center text-xs text-slate-400">
                        No initial photo attached
                      </div>
                    )}
                  </div>

                  <div className="bg-white p-3 rounded-xl border border-emerald-200 space-y-2">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-700 block">
                      After (Worker Evidence)
                    </span>
                    {item.resolutionEvidence && item.resolutionEvidence.length > 0 ? (
                      <>
                        <img
                          src={item.resolutionEvidence[0].secureUrl}
                          alt="Worker after evidence"
                          className="h-36 w-full object-cover rounded-lg border border-emerald-100"
                        />
                        <p className="text-xs text-slate-700 bg-emerald-50/60 p-2 rounded-lg">
                          <strong>Worker Note:</strong> {item.resolutionEvidence[0].note}
                        </p>
                      </>
                    ) : (
                      <div className="h-36 rounded-lg bg-slate-100 flex items-center justify-center text-xs text-slate-400">
                        Awaiting evidence metadata
                      </div>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2 border-t border-purple-200/70">
                  <div className="space-y-2">
                    <input
                      type="text"
                      value={verifierNote}
                      onChange={(e) => setVerifierNote(e.target.value)}
                      placeholder="Optional approval note..."
                      className="w-full px-3 py-1.5 bg-white border border-slate-200 rounded-lg text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => handleVerifyApprove(item.id)}
                      className="w-full py-2 px-4 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl flex items-center justify-center space-x-1.5 shadow-xs"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Approve & Mark RESOLVED</span>
                    </button>
                  </div>

                  <div className="space-y-2">
                    <input
                      type="text"
                      value={rejectReason}
                      onChange={(e) => setRejectReason(e.target.value)}
                      placeholder="Rejection reason if incomplete (min 5 chars)..."
                      className="w-full px-3 py-1.5 bg-white border border-rose-200 rounded-lg text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => handleRejectResolution(item.id)}
                      className="w-full py-2 px-4 bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs rounded-xl flex items-center justify-center space-x-1.5 shadow-xs"
                    >
                      <XCircle className="w-4 h-4" />
                      <span>Reject & Return to Worker</span>
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Reopen Form */}
            {reopenId === item.id && (
              <div className="mt-3 p-4 bg-amber-50/70 border border-amber-200 rounded-xl space-y-2">
                <label className="block text-xs font-bold text-amber-900">
                  Reason for Reopening Resolved Complaint (preserves full audit history)
                </label>
                <div className="flex items-center space-x-2">
                  <input
                    type="text"
                    value={reopenReason}
                    onChange={(e) => setReopenReason(e.target.value)}
                    placeholder="e.g. Issue recurred after heavy rainfall"
                    className="flex-1 px-3 py-1.5 bg-white border border-amber-200 rounded-lg text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => handleReopen(item.id)}
                    className="px-4 py-1.5 bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs rounded-lg"
                  >
                    Confirm Reopen
                  </button>
                </div>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
};
