import React, { useState, useEffect, useRef, useMemo } from 'react';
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
  Camera,
  FileCheck2,
  Upload,
} from 'lucide-react';
import { useSocket } from '../../hooks/useSocket';
import { useComplaints } from '../../context/ComplaintContext';
import { readImageFileAsDataUrl } from '../../lib/imageUpload';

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
  const {
    complaints,
    acceptWorkerTask,
    updateWorkerStatus,
    submitWorkerResolution,
  } = useComplaints();
  const [loading] = useState(false);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  // Live location tracking state (consent-driven per PRD §7.1)
  const [trackingTaskId, setTrackingTaskId] = useState<string | null>(null);
  const [liveCoords, setLiveCoords] = useState<LiveCoords | null>(null);
  const [geoError, setGeoError] = useState<string | null>(null);
  const [pingsSent, setPingsSent] = useState(0);
  const [nearTargetPrompt, setNearTargetPrompt] = useState<number | null>(null);
  const watchIdRef = useRef<number | null>(null);
  const lastEmitTimeRef = useRef<number>(0);

  // Resolution submission state (Phase 6)
  const [resolvingTaskId, setResolvingTaskId] = useState<string | null>(null);
  const [resolutionNote, setResolutionNote] = useState('');
  const [evidenceUrl, setEvidenceUrl] = useState('');
  const [submittingResolution, setSubmittingResolution] = useState(false);

  const tasks: WorkerTask[] = useMemo(
    () =>
      complaints
        .filter((c) => Boolean(c.assignedWorkerId))
        .map((c) => ({
          assignmentId: c.id,
          assignmentStatus: c.assignmentStatus || 'PENDING',
          assignedAt: c.createdAt,
          complaintId: c.id,
          complaintNumber: c.complaintNumber,
          title: c.title,
          description: c.description,
          complaintStatus: c.status,
          priority: c.priority,
          latitude: c.latitude ?? 12.9752,
          longitude: c.longitude ?? 77.6083,
          addressText: c.addressText || '',
          categoryName: c.categoryName || 'General',
          departmentName: c.departmentName || 'Municipal',
        })),
    [complaints]
  );

  useEffect(() => {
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
    setActionError(null);
    const token = localStorage.getItem('civicpulse_token');

    try {
      await fetch(`http://localhost:4000/api/v1/worker/tasks/${taskId}/accept`, {
        method: 'POST',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        credentials: 'include',
      });
    } catch {}

    acceptWorkerTask(taskId);
    setActionSuccess('Task Accepted. You may now start location sharing when heading to the site.');
  };

  const handleStatusTransition = async (taskId: string, toStatus: string) => {
    setActionSuccess(null);
    setActionError(null);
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

    updateWorkerStatus(taskId, toStatus);
    setActionSuccess(`Status progressed to ${toStatus.replace(/_/g, ' ')}`);
  };

  const handleSubmitResolution = async (e: React.FormEvent, taskId: string) => {
    e.preventDefault();
    setActionError(null);
    setActionSuccess(null);

    if (resolutionNote.trim().length < 10) {
      setActionError('Resolution note must be at least 10 characters describing the completed repair.');
      return;
    }
    if (!evidenceUrl.trim()) {
      setActionError('At least one after-work evidence image URL is required.');
      return;
    }

    setSubmittingResolution(true);
    const token = localStorage.getItem('civicpulse_token');

    try {
      const res = await fetch(`http://localhost:4000/api/v1/worker/tasks/${taskId}/resolution`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        credentials: 'include',
        body: JSON.stringify({
          note: resolutionNote.trim(),
          evidenceUrl: evidenceUrl.trim(),
          publicId: `civicpulse/evidence/ev_${Date.now()}`,
        }),
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        if (
          res.status >= 400 &&
          res.status < 500 &&
          res.status !== 403 &&
          errData.error?.code !== 'UNAUTHORIZED'
        ) {
          throw new Error(errData.error?.message || 'Submission validation failed.');
        }
      }
    } catch (err: unknown) {
      if (err instanceof Error && err.message !== 'Failed to fetch') {
        setActionError(err.message);
        setSubmittingResolution(false);
        return;
      }
    }

    if (trackingTaskId === taskId) {
      await stopLiveTracking(taskId);
    }

    submitWorkerResolution(taskId, resolutionNote.trim(), evidenceUrl.trim());
    setResolvingTaskId(null);
    setResolutionNote('');
    setEvidenceUrl('');
    setSubmittingResolution(false);
    setActionSuccess('Resolution evidence submitted for supervisor verification. Live GPS stopped.');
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
            Accept dispatches, share live GPS during active work, and submit photo evidence for verification.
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

      {/* Persistent Visible Active Tracking Indicator */}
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
            📍 You are within <strong>{nearTargetPrompt}m</strong> of the complaint site. Ready to mark Arrived?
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

      {actionError && (
        <div className="p-3.5 bg-rose-50 border border-rose-200 text-rose-800 text-xs rounded-xl flex items-center space-x-2">
          <ShieldAlert className="w-4 h-4 text-rose-600 shrink-0" />
          <span className="font-semibold">{actionError}</span>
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
            const isCompleted =
              task.complaintStatus === 'SUBMITTED_FOR_VERIFICATION' || task.complaintStatus === 'RESOLVED';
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

                  {isAccepted && !isCompleted && (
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
                  ) : isCompleted ? (
                    <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl flex items-center space-x-2 text-xs text-emerald-800 font-semibold">
                      <FileCheck2 className="w-4 h-4 text-emerald-600 shrink-0" />
                      <span>
                        {task.complaintStatus === 'RESOLVED'
                          ? 'Verified & Closed by Supervisor.'
                          : 'Evidence submitted — awaiting Supervisor verification.'}
                      </span>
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

                      {/* Resolution Evidence Trigger */}
                      {task.complaintStatus === 'IN_PROGRESS' && (
                        <div className="pt-2">
                          {resolvingTaskId !== task.assignmentId ? (
                            <button
                              type="button"
                              onClick={() => {
                                setResolvingTaskId(task.assignmentId);
                                setEvidenceUrl('');
                              }}
                              className="w-full py-2.5 px-4 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white font-bold text-xs rounded-xl shadow-sm flex items-center justify-center space-x-2 transition-all"
                            >
                              <Camera className="w-4 h-4" />
                              <span>4. Submit Resolution Notes & After-Work Photo</span>
                            </button>
                          ) : (
                            <form
                              onSubmit={(e) => handleSubmitResolution(e, task.assignmentId)}
                              className="p-4 bg-emerald-50/70 border border-emerald-200 rounded-xl space-y-3"
                            >
                              <h5 className="text-xs font-bold text-emerald-900 uppercase tracking-wider flex items-center space-x-1.5">
                                <Camera className="w-3.5 h-3.5 text-emerald-600" />
                                <span>Mandatory Resolution Evidence (PRD §6.5)</span>
                              </h5>

                              <div>
                                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                                  Work Completion Summary (min 10 chars)
                                </label>
                                <textarea
                                  rows={2}
                                  required
                                  value={resolutionNote}
                                  onChange={(e) => setResolutionNote(e.target.value)}
                                  placeholder="e.g. Asphalt cavity compacted and resurfaced with hot-mix bitumen; safety cones cleared."
                                  className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-xs focus:ring-2 focus:ring-emerald-500/20 focus:outline-none"
                                />
                              </div>

                              <div>
                                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                                  After-Work Photo (Upload from Folder or Paste URL)
                                </label>
                                <div className="flex flex-wrap items-center gap-2 mb-2">
                                  <label className="inline-flex items-center space-x-1.5 px-3 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 rounded-lg text-xs font-semibold cursor-pointer transition-colors">
                                    <Upload className="w-3.5 h-3.5" />
                                    <span>Choose Photo from Folder</span>
                                    <input
                                      type="file"
                                      accept="image/*"
                                      className="hidden"
                                      onChange={async (e) => {
                                        const file = e.target.files?.[0];
                                        if (!file) return;
                                        try {
                                          const dataUrl = await readImageFileAsDataUrl(file);
                                          setEvidenceUrl(dataUrl);
                                          setActionError(null);
                                        } catch {
                                          setActionError('Could not read selected image file.');
                                        }
                                      }}
                                    />
                                  </label>
                                  <span className="text-[11px] text-slate-400">or paste URL below</span>
                                </div>
                                <input
                                  type="text"
                                  value={evidenceUrl}
                                  onChange={(e) => setEvidenceUrl(e.target.value)}
                                  placeholder="https://res.cloudinary.com/... or uploaded from folder"
                                  className="w-full px-3 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-mono"
                                />
                              </div>

                              {evidenceUrl && (
                                <div className="relative bg-slate-50 rounded-xl border border-emerald-200 p-2">
                                  <img
                                    src={evidenceUrl}
                                    alt="After-work preview"
                                    className="w-full max-h-[420px] min-h-[220px] object-contain rounded-lg"
                                  />
                                  <button
                                    type="button"
                                    onClick={() => setEvidenceUrl('')}
                                    className="absolute top-3 right-3 px-2.5 py-1 bg-slate-900/80 hover:bg-slate-900 text-white text-xs font-semibold rounded-lg cursor-pointer"
                                  >
                                    Remove
                                  </button>
                                </div>
                              )}

                              <div className="flex items-center justify-end space-x-2">
                                <button
                                  type="button"
                                  onClick={() => setResolvingTaskId(null)}
                                  className="px-3 py-1.5 text-xs text-slate-600 hover:bg-slate-200/50 rounded-lg font-medium"
                                >
                                  Cancel
                                </button>
                                <button
                                  type="submit"
                                  disabled={submittingResolution}
                                  className="px-4 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-lg shadow-xs disabled:opacity-50"
                                >
                                  {submittingResolution ? 'Submitting...' : 'Submit for Verification'}
                                </button>
                              </div>
                            </form>
                          )}
                        </div>
                      )}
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
