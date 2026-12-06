import React, { useState } from 'react';
import {
  Clock,
  MapPin,
  ChevronRight,
  FileText,
  X,
  CheckCircle2,
  Camera,
  Trash2,
} from 'lucide-react';
import { useComplaints, UnifiedComplaint } from '../../context/ComplaintContext';
import { useAuth } from '../../context/AuthContext';

export const ComplaintList: React.FC<{ refreshTrigger: number; onSwitchToSubmit: () => void }> = ({
  onSwitchToSubmit,
}) => {
  const { user } = useAuth();
  const { complaints: allComplaints, deleteComplaint } = useComplaints();
  const complaints = allComplaints.filter((c) => {
    if (!user) return false;
    if (c.citizenId && user.id) return c.citizenId === user.id;
    if (c.citizenEmail && user.email) return c.citizenEmail === user.email;
    return c.citizenName === user.fullName;
  });
  const [selectedDetail, setSelectedDetail] = useState<UnifiedComplaint | null>(null);

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'SUBMITTED':
        return (
          <span className="px-2.5 py-1 rounded-md text-[11px] font-bold bg-amber-50 text-amber-700 border border-amber-200">
            ⏳ SUBMITTED
          </span>
        );
      case 'ASSIGNED':
      case 'ACCEPTED':
        return (
          <span className="px-2.5 py-1 rounded-md text-[11px] font-bold bg-sky-50 text-sky-700 border border-sky-200">
            👷 {status}
          </span>
        );
      case 'IN_PROGRESS':
      case 'ON_THE_WAY':
      case 'ARRIVED':
        return (
          <span className="px-2.5 py-1 rounded-md text-[11px] font-bold bg-purple-50 text-purple-700 border border-purple-200">
            ⚡ {status.replace(/_/g, ' ')}
          </span>
        );
      case 'SUBMITTED_FOR_VERIFICATION':
        return (
          <span className="px-2.5 py-1 rounded-md text-[11px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">
            🔍 VERIFYING
          </span>
        );
      case 'RESOLVED':
        return (
          <span className="px-2.5 py-1 rounded-md text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
            ✓ RESOLVED
          </span>
        );
      default:
        return (
          <span className="px-2.5 py-1 rounded-md text-[11px] font-bold bg-slate-100 text-slate-700 border border-slate-200">
            {status}
          </span>
        );
    }
  };

  const getPriorityBadge = (priority: string) => {
    switch (priority) {
      case 'URGENT':
        return <span className="text-[10px] font-bold text-rose-700 bg-rose-50 px-2 py-0.5 rounded border border-rose-200">URGENT</span>;
      case 'HIGH':
        return <span className="text-[10px] font-bold text-amber-700 bg-amber-50 px-2 py-0.5 rounded border border-amber-200">HIGH</span>;
      default:
        return <span className="text-[10px] font-medium text-slate-600 bg-slate-100 px-2 py-0.5 rounded">{priority}</span>;
    }
  };

  return (
    <div className="bg-white rounded-2xl border border-slate-200/80 p-6 md:p-8 shadow-sm space-y-6">
      <div className="flex items-center justify-between border-b border-slate-100 pb-5">
        <div>
          <h3 className="text-xl font-bold text-slate-900 tracking-tight">My Filed Complaints</h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Click any complaint to inspect its live timestamped timeline and verified resolution evidence.
          </p>
        </div>
        <span className="text-xs font-bold px-2.5 py-1 rounded-lg bg-slate-100 text-slate-600">
          {complaints.length} Total
        </span>
      </div>

      {complaints.length === 0 ? (
        <div className="py-16 text-center border-2 border-dashed border-slate-200 rounded-2xl p-6 bg-slate-50/50 space-y-3">
          <div className="w-12 h-12 bg-sky-100 text-sky-600 rounded-full flex items-center justify-center mx-auto">
            <FileText className="w-6 h-6" />
          </div>
          <div>
            <p className="font-semibold text-slate-800 text-base">No complaints reported yet</p>
            <p className="text-xs text-slate-500 max-w-sm mx-auto mt-1">
              Submit a complaint in the Report Issue tab — it will immediately appear here, in Supervisor Dispatch, and on the Live Map.
            </p>
          </div>
          <button
            onClick={onSwitchToSubmit}
            className="px-4 py-2 bg-sky-600 hover:bg-sky-700 text-white font-semibold text-xs rounded-xl shadow-sm transition-colors"
          >
            File First Complaint
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {complaints.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setSelectedDetail(item)}
              className="w-full text-left p-5 border border-slate-200 rounded-xl hover:border-sky-300 hover:shadow-md transition-all bg-gradient-to-br from-white to-slate-50/50 space-y-3"
            >
              <div className="flex items-start justify-between">
                <div className="space-y-1">
                  <div className="flex items-center space-x-2 flex-wrap gap-y-1">
                    <span className="font-mono text-xs font-bold text-sky-800 bg-sky-100/70 border border-sky-200 px-2 py-0.5 rounded-md">
                      {item.complaintNumber}
                    </span>
                    {getStatusBadge(item.status)}
                    {getPriorityBadge(item.priority)}
                    <span className="text-xs font-semibold text-slate-600 bg-slate-100 px-2 py-0.5 rounded">
                      {item.departmentName}
                    </span>
                  </div>
                  <h4 className="font-bold text-base text-slate-900 pt-1">{item.title}</h4>
                  <p className="text-xs text-slate-600 line-clamp-2 leading-relaxed">{item.description}</p>
                </div>
                <ChevronRight className="w-5 h-5 text-slate-400 shrink-0 mt-1" />
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500 flex-wrap gap-2">
                <div className="flex items-center space-x-1.5 text-slate-600 font-medium">
                  <MapPin className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                  <span>{item.addressText || `${item.latitude}, ${item.longitude}`}</span>
                </div>
                <div className="flex items-center space-x-3 text-slate-400 text-[11px]">
                  <span className="flex items-center space-x-1">
                    <Clock className="w-3.5 h-3.5" />
                    <span>Reported {new Date(item.createdAt).toLocaleDateString()}</span>
                  </span>
                  <span
                    role="button"
                    tabIndex={0}
                    onClick={(e) => {
                      e.stopPropagation();
                      deleteComplaint(item.id);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.stopPropagation();
                        deleteComplaint(item.id);
                      }
                    }}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded text-rose-600 hover:bg-rose-50 font-semibold cursor-pointer"
                    title="Delete complaint"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Delete</span>
                  </span>
                </div>
              </div>
            </button>
          ))}
        </div>
      )}

      {/* Citizen Resolution Timeline & Evidence Modal */}
      {selectedDetail && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl max-w-2xl w-full max-h-[85vh] overflow-y-auto p-6 space-y-5 border border-slate-200">
            <div className="flex items-start justify-between border-b border-slate-100 pb-4">
              <div>
                <span className="font-mono text-xs font-bold text-sky-700 bg-sky-50 px-2 py-0.5 rounded">
                  {selectedDetail.complaintNumber}
                </span>
                <h4 className="text-lg font-bold text-slate-900 mt-1">{selectedDetail.title}</h4>
                <p className="text-xs text-slate-500">{selectedDetail.departmentName}</p>
              </div>
              <button
                onClick={() => setSelectedDetail(null)}
                className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {selectedDetail.beforeMedia.length > 0 && (
              <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-600 block">
                  Initial Citizen Photo
                </span>
                <img
                  src={selectedDetail.beforeMedia[0].secureUrl}
                  alt="Citizen report"
                  className="w-full max-h-[420px] min-h-[200px] object-contain bg-slate-50 rounded-xl border border-slate-200"
                />
              </div>
            )}

            {selectedDetail.resolutionEvidence.length > 0 && (
              <div className="p-4 bg-emerald-50/70 border border-emerald-200 rounded-xl space-y-3">
                <div className="flex items-center space-x-2 text-emerald-900 font-bold text-xs uppercase tracking-wider">
                  <Camera className="w-4 h-4 text-emerald-600" />
                  <span>After-Work Resolution Evidence</span>
                </div>
                <img
                  src={selectedDetail.resolutionEvidence[0].secureUrl}
                  alt="Resolution proof"
                  className="w-full max-h-[420px] min-h-[200px] object-contain bg-white rounded-xl border border-emerald-200"
                />
                <p className="text-xs text-emerald-950">{selectedDetail.resolutionEvidence[0].note}</p>
              </div>
            )}

            <div className="space-y-3">
              <h5 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Timestamped Status Timeline
              </h5>
              <div className="space-y-2.5 border-l-2 border-sky-200 pl-4 ml-1">
                {selectedDetail.history.map((h) => (
                  <div key={h.id} className="relative">
                    <div className="w-2.5 h-2.5 rounded-full bg-sky-600 absolute -left-[21px] top-1.5 ring-4 ring-white" />
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-slate-800 flex items-center space-x-1">
                        <CheckCircle2 className="w-3.5 h-3.5 text-sky-600" />
                        <span>{h.toStatus.replace(/_/g, ' ')}</span>
                      </span>
                      <span className="text-[11px] text-slate-400">
                        {new Date(h.createdAt).toLocaleString()}
                      </span>
                    </div>
                    {h.note && <p className="text-xs text-slate-600 mt-0.5">{h.note}</p>}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
