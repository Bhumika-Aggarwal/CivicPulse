import React, { useState, useEffect, useMemo } from 'react';
import { MapContainer, TileLayer, Marker, Popup, useMap } from 'react-leaflet';
import {
  Map as MapIcon,
  Radio,
  Users,
  AlertTriangle,
  Crosshair,
  ListFilter,
  Clock,
  ShieldCheck,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useSocket } from '../../hooks/useSocket';
import { createComplaintPinIcon, createWorkerPinIcon } from './mapIcons';

interface MapComplaint {
  id: string;
  complaintNumber: string;
  title: string;
  status: string;
  priority: string;
  latitude: number;
  longitude: number;
  addressText: string | null;
  categoryName: string;
  departmentName: string;
}

interface LiveWorker {
  workerId: string;
  workerName: string;
  departmentId: string;
  taskId: string;
  complaintNumber: string;
  latitude: number;
  longitude: number;
  accuracyM: number | null;
  complaintStatus: string;
  updatedAt: number;
}

const DEFAULT_CENTER: [number, number] = [12.9716, 77.5946];

const RecenterController: React.FC<{ center: [number, number]; trigger: number }> = ({
  center,
  trigger,
}) => {
  const map = useMap();
  useEffect(() => {
    if (trigger > 0) {
      map.setView(center, 13, { animate: true });
    }
  }, [center, trigger, map]);
  return null;
};

export const LiveOperationsMap: React.FC = () => {
  const { user } = useAuth();
  const { socket, connected } = useSocket();

  const [complaints, setComplaints] = useState<MapComplaint[]>([]);
  const [workers, setWorkers] = useState<LiveWorker[]>([]);
  const [isDemoMode, setIsDemoMode] = useState(false);
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [priorityFilter, setPriorityFilter] = useState<string>('ALL');
  const [showWorkers, setShowWorkers] = useState(true);
  const [recenterTrigger, setRecenterTrigger] = useState(0);
  const [nowMs, setNowMs] = useState(Date.now());

  const isAuthority = user?.role === 'SUPERVISOR' || user?.role === 'ADMIN';

  const demoComplaints: MapComplaint[] = [
    {
      id: 'map-demo-1',
      complaintNumber: 'CP-2026-00042',
      title: 'Pothole cave-in near central bus interchange',
      status: 'IN_PROGRESS',
      priority: 'HIGH',
      latitude: 12.9752,
      longitude: 77.6083,
      addressText: 'MG Road Junction, Metro Exit B',
      categoryName: 'Pothole & Broken Asphalt',
      departmentName: 'Roads & Infrastructure',
    },
    {
      id: 'map-demo-2',
      complaintNumber: 'CP-2026-00055',
      title: 'Water main leak flooding service lane',
      status: 'SUBMITTED',
      priority: 'URGENT',
      latitude: 12.9612,
      longitude: 77.5892,
      addressText: 'Lalbagh West Gate Road',
      categoryName: 'Water Pipe Leakage',
      departmentName: 'Water Supply & Sewerage',
    },
    {
      id: 'map-demo-3',
      complaintNumber: 'CP-2026-00019',
      title: 'Overflowing market waste bin cleared',
      status: 'RESOLVED',
      priority: 'MEDIUM',
      latitude: 12.9784,
      longitude: 77.6408,
      addressText: 'Indiranagar 100ft Road',
      categoryName: 'Garbage Dump Overflow',
      departmentName: 'Public Health & Sanitation',
    },
  ];

  // Refresh clock every 5s to accurately compute stale worker indicators (>20s)
  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 5000);
    return () => clearInterval(timer);
  }, []);

  // Load bounded complaints and scoped active workers
  useEffect(() => {
    const token = localStorage.getItem('civicpulse_token');
    const headers: Record<string, string> = token ? { Authorization: `Bearer ${token}` } : {};

    fetch('http://localhost:4000/api/v1/map/complaints?limit=100', {
      headers,
      credentials: 'include',
    })
      .then((r) => r.json())
      .then((res) => {
        if (res.success && Array.isArray(res.data) && res.data.length > 0) {
          setComplaints(res.data);
          setIsDemoMode(false);
        } else {
          setComplaints(demoComplaints);
          setIsDemoMode(true);
        }
      })
      .catch(() => {
        setComplaints(demoComplaints);
        setIsDemoMode(true);
      });

    if (isAuthority) {
      fetch('http://localhost:4000/api/v1/map/workers', {
        headers,
        credentials: 'include',
      })
        .then((r) => r.json())
        .then((res) => {
          if (res.success && Array.isArray(res.data)) {
            setWorkers(res.data);
          }
        })
        .catch(() => {});
    } else {
      setWorkers([]);
    }
  }, [user, isAuthority]);

  // Real-time Socket.IO subscription for Supervisor / Admin live worker beacons
  useEffect(() => {
    if (!socket || !connected || !isAuthority) return;

    socket.emit('join:department', { departmentId: user?.departmentId || null });

    const onWorkerLocation = (payload: LiveWorker) => {
      setWorkers((prev) => {
        const idx = prev.findIndex((w) => w.workerId === payload.workerId);
        if (idx >= 0) {
          const updated = [...prev];
          updated[idx] = payload;
          return updated;
        }
        return [...prev, payload];
      });
    };

    const onTrackingStopped = (payload: { workerId: string }) => {
      setWorkers((prev) => prev.filter((w) => w.workerId !== payload.workerId));
    };

    socket.on('worker:location', onWorkerLocation);
    socket.on('worker:tracking_stopped', onTrackingStopped);

    return () => {
      socket.off('worker:location', onWorkerLocation);
      socket.off('worker:tracking_stopped', onTrackingStopped);
    };
  }, [socket, connected, isAuthority, user?.departmentId]);

  const filteredComplaints = useMemo(() => {
    return complaints.filter((c) => {
      if (statusFilter !== 'ALL' && c.status !== statusFilter) return false;
      if (priorityFilter !== 'ALL' && c.priority !== priorityFilter) return false;
      return true;
    });
  }, [complaints, statusFilter, priorityFilter]);

  return (
    <div className="bg-white rounded-2xl border border-slate-200/80 p-6 md:p-8 shadow-sm space-y-6">
      {/* Header & Controls */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-100 pb-5">
        <div>
          <div className="flex items-center space-x-2 flex-wrap gap-y-1">
            <h3 className="text-xl font-bold text-slate-900 tracking-tight flex items-center space-x-2">
              <MapIcon className="w-5 h-5 text-sky-600" />
              <span>City Operations Live Map</span>
            </h3>
            {isDemoMode && (
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200 uppercase">
                Demo Data
              </span>
            )}
            <span
              className={`text-[10px] font-bold px-2 py-0.5 rounded-full border uppercase flex items-center space-x-1 ${
                connected
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  : 'bg-slate-100 text-slate-600 border-slate-200'
              }`}
            >
              <Radio className={`w-3 h-3 ${connected ? 'animate-pulse text-emerald-600' : ''}`} />
              <span>{connected ? 'Live Stream Ready' : 'Polling / Standby'}</span>
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            {isAuthority
              ? 'Authorized operational map showing scoped civic incidents and live active field workers.'
              : 'Bounded incident map showing your reported civic issues. Live worker coordinates remain private to supervisors.'}
          </p>
        </div>

        <button
          type="button"
          onClick={() => setRecenterTrigger((p) => p + 1)}
          className="inline-flex items-center space-x-1.5 px-3.5 py-2 text-xs font-semibold rounded-xl bg-slate-50 border border-slate-200 text-slate-700 hover:bg-sky-50 hover:text-sky-700 hover:border-sky-200 transition-all self-start"
        >
          <Crosshair className="w-3.5 h-3.5" />
          <span>Recenter City</span>
        </button>
      </div>

      {/* Filter Bar & Legend */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-50/70 border border-slate-200/70 rounded-xl p-3.5">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="text-xs font-bold text-slate-600 flex items-center space-x-1">
            <ListFilter className="w-3.5 h-3.5" />
            <span>Filters:</span>
          </span>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            aria-label="Filter map by status"
            className="px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-medium text-slate-700"
          >
            <option value="ALL">All Statuses</option>
            <option value="SUBMITTED">Submitted</option>
            <option value="ASSIGNED">Assigned</option>
            <option value="ON_THE_WAY">On The Way</option>
            <option value="IN_PROGRESS">In Progress</option>
            <option value="RESOLVED">Resolved</option>
          </select>

          <select
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value)}
            aria-label="Filter map by priority"
            className="px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-medium text-slate-700"
          >
            <option value="ALL">All Priorities</option>
            <option value="URGENT">Urgent</option>
            <option value="HIGH">High</option>
            <option value="MEDIUM">Medium</option>
            <option value="LOW">Low</option>
          </select>

          {isAuthority && (
            <label className="inline-flex items-center space-x-1.5 text-xs font-semibold text-slate-700 bg-white px-2.5 py-1.5 rounded-lg border border-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={showWorkers}
                onChange={(e) => setShowWorkers(e.target.checked)}
                className="rounded text-sky-600"
              />
              <Users className="w-3.5 h-3.5 text-sky-600" />
              <span>Active Workers ({workers.length})</span>
            </label>
          )}
        </div>

        {/* Distinct Marker Legend (PRD §9) */}
        <div className="flex flex-wrap items-center gap-3 text-[11px] font-medium text-slate-600">
          <span className="inline-flex items-center space-x-1">
            <span className="w-2.5 h-2.5 rounded-full bg-rose-600 inline-block" />
            <span>Urgent</span>
          </span>
          <span className="inline-flex items-center space-x-1">
            <span className="w-2.5 h-2.5 rounded-full bg-amber-600 inline-block" />
            <span>High</span>
          </span>
          <span className="inline-flex items-center space-x-1">
            <span className="w-2.5 h-2.5 rounded-full bg-violet-600 inline-block" />
            <span>Active</span>
          </span>
          <span className="inline-flex items-center space-x-1">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 inline-block" />
            <span>Resolved</span>
          </span>
          {isAuthority && (
            <span className="inline-flex items-center space-x-1">
              <span className="w-2.5 h-2.5 rounded-full bg-sky-500 ring-2 ring-sky-200 inline-block" />
              <span>Worker Beacon</span>
            </span>
          )}
        </div>
      </div>

      {/* Main Leaflet Map */}
      <div className="h-[420px] w-full rounded-2xl overflow-hidden border border-slate-200 shadow-sm relative z-0">
        <MapContainer
          center={DEFAULT_CENTER}
          zoom={13}
          scrollWheelZoom={true}
          className="h-full w-full"
        >
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />
          <RecenterController center={DEFAULT_CENTER} trigger={recenterTrigger} />

          {/* Complaint Markers */}
          {filteredComplaints.map((c) => (
            <Marker
              key={c.id}
              position={[c.latitude, c.longitude]}
              icon={createComplaintPinIcon(c.priority, c.status)}
            >
              <Popup>
                <div className="space-y-1 min-w-[200px]">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[11px] font-bold text-sky-700">{c.complaintNumber}</span>
                    <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-100 text-slate-700">
                      {c.status}
                    </span>
                  </div>
                  <p className="font-bold text-xs text-slate-900 m-0">{c.title}</p>
                  <p className="text-[11px] text-slate-600 m-0">{c.departmentName}</p>
                  {c.addressText && <p className="text-[11px] text-slate-500 m-0">📍 {c.addressText}</p>}
                </div>
              </Popup>
            </Marker>
          ))}

          {/* Scoped Active Worker Markers (Authority Only) */}
          {isAuthority &&
            showWorkers &&
            workers.map((w) => {
              const ageSec = Math.max(0, Math.round((nowMs - w.updatedAt) / 1000));
              const isStale = ageSec > 20;

              return (
                <Marker
                  key={w.workerId}
                  position={[w.latitude, w.longitude]}
                  icon={createWorkerPinIcon(isStale)}
                >
                  <Popup>
                    <div className="space-y-1 min-w-[190px]">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-xs text-slate-900">{w.workerName}</span>
                        <span
                          className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                            isStale ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-emerald-800'
                          }`}
                        >
                          {isStale ? 'STALE' : 'LIVE'}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-600 m-0">Task: {w.complaintNumber}</p>
                      <p className="text-[11px] text-slate-500 m-0">Status: {w.complaintStatus}</p>
                      <p className="text-[11px] text-slate-500 m-0">Updated {ageSec}s ago</p>
                    </div>
                  </Popup>
                </Marker>
              );
            })}
        </MapContainer>
      </div>

      {/* Privacy Notice for Citizens */}
      {!isAuthority && (
        <div className="p-3 bg-sky-50/70 border border-sky-100 rounded-xl flex items-center space-x-2 text-xs text-sky-900">
          <ShieldCheck className="w-4 h-4 text-sky-600 shrink-0" />
          <span>
            Privacy protection active: Live worker GPS beacons are restricted to authorized department supervisors.
          </span>
        </div>
      )}

      {/* Accessible List/Table Alternative (PRD §9) */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
            Accessible Incident & Field List ({filteredComplaints.length} visible)
          </h4>
        </div>

        <div className="overflow-x-auto border border-slate-200 rounded-xl">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold uppercase text-[10px] tracking-wider">
                <th className="py-2.5 px-3">Ref ID</th>
                <th className="py-2.5 px-3">Issue & Location</th>
                <th className="py-2.5 px-3">Department</th>
                <th className="py-2.5 px-3">Priority</th>
                <th className="py-2.5 px-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredComplaints.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-6 text-center text-slate-400">
                    No complaints match your selected filters.
                  </td>
                </tr>
              ) : (
                filteredComplaints.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50/60">
                    <td className="py-2.5 px-3 font-mono font-bold text-sky-700 whitespace-nowrap">
                      {c.complaintNumber}
                    </td>
                    <td className="py-2.5 px-3">
                      <div className="font-semibold text-slate-800">{c.title}</div>
                      <div className="text-[11px] text-slate-500">
                        {c.addressText || `${c.latitude.toFixed(4)}, ${c.longitude.toFixed(4)}`}
                      </div>
                    </td>
                    <td className="py-2.5 px-3 text-slate-600">{c.departmentName}</td>
                    <td className="py-2.5 px-3">
                      <span className="font-bold text-[10px] px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                        {c.priority}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 font-semibold text-slate-700">{c.status}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Active Workers Table for Supervisors/Admins */}
        {isAuthority && workers.length > 0 && (
          <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
            <h5 className="text-xs font-bold text-slate-700 flex items-center space-x-1.5">
              <Users className="w-3.5 h-3.5 text-sky-600" />
              <span>Active Tracked Field Workers</span>
            </h5>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {workers.map((w) => {
                const ageSec = Math.max(0, Math.round((nowMs - w.updatedAt) / 1000));
                const isStale = ageSec > 20;
                return (
                  <div
                    key={w.workerId}
                    className="p-2.5 bg-white border border-slate-200 rounded-lg flex items-center justify-between text-xs"
                  >
                    <div>
                      <span className="font-bold text-slate-800 block">{w.workerName}</span>
                      <span className="text-[11px] text-slate-500">
                        Task {w.complaintNumber} • {w.complaintStatus}
                      </span>
                    </div>
                    <div className="text-right">
                      <span
                        className={`inline-flex items-center space-x-1 text-[10px] font-bold px-2 py-0.5 rounded-full ${
                          isStale ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-emerald-700'
                        }`}
                      >
                        {isStale && <AlertTriangle className="w-3 h-3" />}
                        <Clock className="w-3 h-3" />
                        <span>{ageSec}s ago</span>
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
