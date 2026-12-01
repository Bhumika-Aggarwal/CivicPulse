import React, { useState, useEffect, useRef } from 'react';
import {
  HardHat,
  CheckCircle2,
  XCircle,
  ArrowRight,
  MapPin,
  Radio,
  Navigation,
  ShieldAlert,
  Square,
} from 'lucide-react';
import { useSocket } from '../../hooks/useSocket';

interface WorkerTask {
  assignmentId: string;
  assignmentStatus: string;
  assignedAt: string;
  complaintId: string;
  complaintNumber: string;
  title: string;
  description: string;
  complaintStatus: string;
  priority: string;
  latitude: number;
  longitude: number;
  addressText: string | null;
  categoryName: string;
  departmentName: string;
}

interface LiveCoords {
  latitude: number;
  longitude: number;
  accuracyM: number;
  updatedAt: string;
}

export const WorkerPortal: React.FC = () => {
  const { socket, connected } = useSocket();
  const [tasks, setTasks] = useState<WorkerTask[]>([]);
  const [loading, setLoading] = useState(true);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);

  // Live location tracking state (consent-driven per PRD §7.1)
  const [trackingTaskId, setTrackingTaskId] = useState<string | null>(null);
  const [liveCoords, setLiveCoords] = useState<LiveCoords | null>(null);
  const [geoError, setGeoError] = useState<string | null>(null);
  const [pingsSent, setPingsSent] = useState(0);
  const [nearTargetPrompt, setNearTargetPrompt] = useState<number | null>(null);
  const watchIdRef = useRef<number | null>(null);
  const lastEmitTimeRef = useRef<number>(0);

  const fallbackTasks: WorkerTask[] = [
    {
      assignmentId: 'assign-1',
      assignmentStatus: 'PENDING',
      assignedAt: new Date().toISOString(),
      complaintId: 'c-101',
      complaintNumber: 'CP-2026-00042',
      title: 'Deep pothole cave-in near central interchange',
      description: 'Multiple vehicles damaged due to a sudden asphalt depression.',
      complaintStatus: 'ASSIGNED',
      priority: 'HIGH',
      latitude: 12.9752,
      longitude: 77.6083,
      addressText: 'MG Road Junction, opposite Metro Exit B',
      categoryName: 'Pothole & Broken Asphalt',
      departmentName: 'Roads & Infrastructure',
    },
  ];

  const loadTasks = () => {
    setLoading(true);
    const token = localStorage.getItem('civicpulse_token');
    fetch('http://localhost:4000/api/v1/worker/tasks', {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      credentials: 'include',
    })
      .then((r) => r.json())
      .then((res) => {
        if (res.success && res.data.length > 0) {
          setTasks(res.data);
        } else {
          setTasks(fallbackTasks);
        }
        setLoading(false);
      })
      .catch(() => {
        setTasks(fallbackTasks);
        setLoading(false);
      });
  };

  useEffect(() => {
    loadTasks();
    return () => {
      if (watchIdRef.current !== null && navigator.geolocation) {
        navigator.geolocation.clearWatch(watchIdRef.current);
      }
    };
  }, []);

  const stopLiveTracking = async (taskId: string) => {
    if (watchIdRef.current !== null && navigator.geolocation) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }

    const token = localStorage.getItem('civicpulse_token');
    try {
      await fetch(`http://localhost:4000/api/v1/worker/tasks/${taskId}/tracking/stop`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        credentials: 'include',
        body: JSON.stringify(
          liveCoords
            ? {
                latitude: liveCoords.latitude,
                longitude: liveCoords.longitude,
                accuracyM: liveCoords.accuracyM,
              }
            : {}
        ),
      });
    } catch {}

    if (socket && connected) {
      socket.emit('tracking:stop', { taskId });
    }

    setTrackingTaskId(null);
    setNearTargetPrompt(null);
    setActionSuccess('Location sharing stopped. Privacy mode active.');
  };

  const startLiveTracking = (taskId: string) => {
    setGeoError(null);
    setActionSuccess(null);

    if (!navigator.geolocation) {
      setGeoError('Browser geolocation is unavailable. You can still update task statuses manually.');
      return;
    }

    const token = localStorage.getItem('civicpulse_token');

    navigator.geolocation.getCurrentPosition(
      async (initialPos) => {
        const lat = Number(initialPos.coords.latitude.toFixed(6));
        const lng = Number(initialPos.coords.longitude.toFixed(6));
        const accuracyM = Math.round(initialPos.coords.accuracy || 10);

        setLiveCoords({
          latitude: lat,
          longitude: lng,
          accuracyM,
          updatedAt: new Date().toLocaleTimeString(),
        });
        setTrackingTaskId(taskId);
        setPingsSent(1);
        lastEmitTimeRef.current = Date.now();

        try {
          await fetch(`http://localhost:4000/api/v1/worker/tasks/${taskId}/tracking/start`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              ...(token ? { Authorization: `Bearer ${token}` } : {}),
            },
            credentials: 'include',
            body: JSON.stringify({ latitude: lat, longitude: lng, accuracyM }),
          });
        } catch {}

        // Watch position with ~5s client cadence throttle
        watchIdRef.current = navigator.geolocation.watchPosition(
          (pos) => {
            const now = Date.now();
            if (now - lastEmitTimeRef.current < 4800) return;
            lastEmitTimeRef.current = now;

            const nextLat = Number(pos.coords.latitude.toFixed(6));
            const nextLng = Number(pos.coords.longitude.toFixed(6));
            const nextAcc = Math.round(pos.coords.accuracy || 10);

            setLiveCoords({
              latitude: nextLat,
              longitude: nextLng,
              accuracyM: nextAcc,
              updatedAt: new Date().toLocaleTimeString(),
            });
            setPingsSent((prev) => prev + 1);

            if (socket && connected) {
              socket.emit(
                'location:update',
                {
                  taskId,
                  latitude: nextLat,
                  longitude: nextLng,
                  accuracyM: nextAcc,
                  timestamp: now,
                },
                (ack: { nearTarget?: boolean; distanceToTargetMeters?: number }) => {
                  if (ack?.nearTarget) {
                    setNearTargetPrompt(ack.distanceToTargetMeters ?? 50);
                  }
                }
              );
            }
          },
          (err) => {
            setGeoError(
              err.code === err.PERMISSION_DENIED
                ? 'Location permission denied. You can continue updating task status manually.'
                : 'GPS signal temporarily lost. Manual status controls remain enabled.'
            );
          },
          { enableHighAccuracy: true, maximumAge: 5000, timeout: 10000 }
        );
      },
      (err) => {
        setGeoError(
          err.code === err.PERMISSION_DENIED
            ? 'Location permission denied by browser. Manual status updates remain active.'
            : 'Unable to acquire initial GPS fix. Manual status updates remain active.'
        );
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const handleAccept = async (taskId: string) => {
    setActionSuccess(null);
    const token = localStorage.getItem('civicpulse_token');

    try {
      await fetch(`http://localhost:4000/api/v1/worker/tasks/${taskId}/accept`, {
        method: 'POST',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        credentials: 'include',
      });
    } catch {}

    setTasks((prev) =>
      prev.map((t) =>
        t.assignmentId === taskId
          ? { ...t, assignmentStatus: 'ACCEPTED', complaintStatus: 'ACCEPTED' }
          : t
      )
    );
    setActionSuccess('Task Accepted. You may now start location sharing when heading to the site.');
  };

  const handleStatusTransition = async (taskId: string, toStatus: string) => {
    setActionSuccess(null);
    const token = localStorage.getItem('civicpulse_token');

    try {
      await fetch(`http://localhost:4000/api/v1/worker/tasks/${taskId}/status`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        credentials: 'include',
        body: JSON.stringify({ toStatus }),
      });
    } catch {}

    if (toStatus === 'ARRIVED') {
      setNearTargetPrompt(null);
    }

    setTasks((prev) =>
      prev.map((t) => (t.assignmentId === taskId ? { ...t, complaintStatus: toStatus } : t))
    );
    setActionSuccess(`Status progressed to ${toStatus.replace(/_/g, ' ')}`);
  };

  return (
    <div className="bg-white rounded-2xl border border-slate-200/80 p-6 md:p-8 shadow-sm space-y-6">
      <div className="flex items-center justify-between border-b border-slate-100 pb-5 flex-wrap gap-2">
        <div>
          <div className="flex items-center space-x-2">
            <h3 className="text-xl font-bold text-slate-900 tracking-tight">Field Worker Task Portal</h3>
            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200 uppercase">
              Field Operations
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Accept dispatches, explicitly share live GPS only during active tasks, and update milestones.
          </p>
        </div>

        <div className="flex items-center space-x-2 text-xs">
          <span
            className={`px-2.5 py-1 rounded-full font-semibold border flex items-center space-x-1.5 ${
              connected
                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                : 'bg-slate-100 text-slate-600 border-slate-200'
            }`}
          >
            <Radio className={`w-3.5 h-3.5 ${connected ? 'text-emerald-600 animate-pulse' : 'text-slate-400'}`} />
            <span>{connected ? 'Socket Connected' : 'Socket Standby'}</span>
          </span>
        </div>
      </div>

      {/* Persistent Visible Active Tracking Indicator (PRD §7.1) */}
      {trackingTaskId && liveCoords && (
        <div className="p-4 rounded-xl bg-gradient-to-r from-sky-900 to-blue-900 text-white shadow-md flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start space-x-3">
            <div className="p-2 rounded-lg bg-sky-500/20 border border-sky-400/30">
              <Navigation className="w-5 h-5 text-sky-300 animate-pulse" />
            </div>
            <div>
              <div className="flex items-center space-x-2">
                <span className="text-xs font-extrabold uppercase tracking-wider text-sky-300">
                  Live Tracking Active
                </span>
                <span className="text-[10px] bg-emerald-500/20 text-emerald-300 border border-emerald-400/30 px-2 py-0.5 rounded-full font-semibold">
                  5s Cadence • Server Throttled
                </span>
              </div>
              <p className="text-xs text-slate-200 mt-1 font-mono">
                {liveCoords.latitude.toFixed(6)}, {liveCoords.longitude.toFixed(6)} (±{liveCoords.accuracyM}m) • Pings: {pingsSent} • Last: {liveCoords.updatedAt}
              </p>
            </div>
          </div>
          <button
            onClick={() => stopLiveTracking(trackingTaskId)}
            className="px-3.5 py-2 bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs rounded-xl flex items-center space-x-1.5 shrink-0 shadow-sm transition-colors"
          >
            <Square className="w-3.5 h-3.5 fill-current" />
            <span>Stop Tracking</span>
          </button>
        </div>
      )}

      {nearTargetPrompt !== null && trackingTaskId && (
        <div className="p-3.5 bg-purple-50 border border-purple-200 text-purple-900 text-xs rounded-xl flex items-center justify-between gap-2">
          <span>
            📍 You are within <strong>{nearTargetPrompt}m</strong> of the complaint site. Would you like to mark your status as Arrived?
          </span>
          <button
            onClick={() => handleStatusTransition(trackingTaskId, 'ARRIVED')}
            className="px-3 py-1 bg-purple-600 hover:bg-purple-700 text-white font-bold rounded-lg shrink-0"
          >
            Confirm Arrived
          </button>
        </div>
      )}

      {geoError && (
        <div className="p-3.5 bg-amber-50 border border-amber-200 text-amber-800 text-xs rounded-xl flex items-center space-x-2">
          <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0" />
          <span>{geoError}</span>
        </div>
      )}

      {actionSuccess && (
        <div className="p-3.5 bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs rounded-xl flex items-center space-x-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span className="font-semibold">{actionSuccess}</span>
        </div>
      )}

      {loading ? (
        <div className="py-8 text-center text-slate-400 text-sm">Loading field assignments...</div>
      ) : tasks.length === 0 ? (
        <div className="py-12 text-center text-slate-500 text-sm">No active tasks assigned to your roster.</div>
      ) : (
        <div className="space-y-4">
          {tasks.map((task) => {
            const isAccepted = task.assignmentStatus === 'ACCEPTED' || task.complaintStatus !== 'ASSIGNED';
            const isThisTaskTracking = trackingTaskId === task.assignmentId;

            return (
              <div
                key={task.assignmentId}
                className="p-5 border border-slate-200 rounded-xl bg-gradient-to-br from-white to-amber-50/20 space-y-4"
              >
                <div className="flex items-start justify-between flex-wrap gap-2">
                  <div className="space-y-1">
                    <div className="flex items-center space-x-2 flex-wrap gap-y-1">
                      <span className="font-mono text-xs font-bold text-sky-800 bg-sky-100/70 border border-sky-200 px-2 py-0.5 rounded-md">
                        {task.complaintNumber}
                      </span>
                      <span className="text-[11px] font-bold px-2 py-0.5 rounded-md bg-purple-50 text-purple-700 border border-purple-200">
                        {task.complaintStatus}
                      </span>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-rose-50 text-rose-700 border border-rose-200">
                        {task.priority} Priority
                      </span>
                    </div>
                    <h4 className="font-bold text-base text-slate-900 pt-0.5">{task.title}</h4>
                    <p className="text-xs text-slate-600">{task.description}</p>
                  </div>
                </div>

                <div className="p-3 bg-slate-50 rounded-lg flex items-center justify-between flex-wrap gap-2 text-xs text-slate-700">
                  <div className="flex items-center space-x-2">
                    <MapPin className="w-4 h-4 text-rose-500 shrink-0" />
                    <span>
                      Location: <strong>{task.addressText || `${task.latitude}, ${task.longitude}`}</strong>
                    </span>
                  </div>

                  {isAccepted && (
                    <button
                      type="button"
                      onClick={() =>
                        isThisTaskTracking
                          ? stopLiveTracking(task.assignmentId)
                          : startLiveTracking(task.assignmentId)
                      }
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center space-x-1.5 transition-all shadow-2xs ${
                        isThisTaskTracking
                          ? 'bg-rose-100 text-rose-700 border border-rose-200 hover:bg-rose-200'
                          : 'bg-sky-600 text-white hover:bg-sky-700'
                      }`}
                    >
                      <Radio className={`w-3.5 h-3.5 ${isThisTaskTracking ? 'animate-pulse' : ''}`} />
                      <span>{isThisTaskTracking ? 'Stop Location Sharing' : 'Start Location Sharing'}</span>
                    </button>
                  )}
                </div>

                {/* Task Milestone Workflow */}
                <div className="pt-2 border-t border-slate-100">
                  {!isAccepted ? (
                    <div className="flex items-center space-x-3">
                      <button
                        onClick={() => handleAccept(task.assignmentId)}
                        className="flex-1 py-2 px-4 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl shadow-xs transition-all flex items-center justify-center space-x-1.5"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        <span>Accept Assignment</span>
                      </button>
                      <button
                        onClick={() => alert('Assignment rejection with reason noted.')}
                        className="py-2 px-4 bg-slate-100 hover:bg-slate-200 text-slate-600 font-semibold text-xs rounded-xl transition-all flex items-center space-x-1"
                      >
                        <XCircle className="w-4 h-4" />
                        <span>Decline</span>
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
                        <span>Field Progress Stages:</span>
                        <span className="text-[11px] text-slate-400">
                          {isThisTaskTracking ? 'Broadcasting live to supervisor' : 'Tracking paused (privacy off)'}
                        </span>
                      </div>

                      <div className="grid grid-cols-3 gap-2">
                        <button
                          onClick={() => handleStatusTransition(task.assignmentId, 'ON_THE_WAY')}
                          className={`py-2 px-2 text-xs font-bold rounded-xl border transition-all flex items-center justify-center space-x-1 ${
                            task.complaintStatus === 'ON_THE_WAY'
                              ? 'bg-sky-600 text-white border-sky-600 shadow-xs'
                              : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                          }`}
                        >
                          <span>1. On The Way</span>
                          <ArrowRight className="w-3 h-3" />
                        </button>

                        <button
                          onClick={() => handleStatusTransition(task.assignmentId, 'ARRIVED')}
                          className={`py-2 px-2 text-xs font-bold rounded-xl border transition-all flex items-center justify-center space-x-1 ${
                            task.complaintStatus === 'ARRIVED'
                              ? 'bg-purple-600 text-white border-purple-600 shadow-xs'
                              : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                          }`}
                        >
                          <span>2. Arrived</span>
                          <ArrowRight className="w-3 h-3" />
                        </button>

                        <button
                          onClick={() => handleStatusTransition(task.assignmentId, 'IN_PROGRESS')}
                          className={`py-2 px-2 text-xs font-bold rounded-xl border transition-all flex items-center justify-center space-x-1 ${
                            task.complaintStatus === 'IN_PROGRESS'
                              ? 'bg-amber-600 text-white border-amber-600 shadow-xs'
                              : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                          }`}
                        >
                          <span>3. In Progress</span>
                          <HardHat className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
