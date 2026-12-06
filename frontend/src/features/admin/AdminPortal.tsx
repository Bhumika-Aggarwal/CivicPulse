import React, { useState, useMemo } from 'react';
import {
  ShieldCheck,
  Search,
  CheckCircle2,
  Clock,
  AlertTriangle,
  FileText,
  UserCheck,
  MapPin,
  Trash2,
} from 'lucide-react';
import { useComplaints } from '../../context/ComplaintContext';

export const AdminPortal: React.FC = () => {
  const { complaints, deleteComplaint } = useComplaints();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');

  const stats = useMemo(() => {
    const total = complaints.length;
    const resolved = complaints.filter((c) => c.status === 'RESOLVED').length;
    const inProgress = complaints.filter(
      (c) => c.status !== 'SUBMITTED' && c.status !== 'RESOLVED'
    ).length;
    const pending = complaints.filter((c) => c.status === 'SUBMITTED').length;
    return { total, resolved, inProgress, pending };
  }, [complaints]);

  const filtered = useMemo(() => {
    return complaints.filter((c) => {
      const matchesStatus = statusFilter === 'ALL' || c.status === statusFilter;
      const q = search.trim().toLowerCase();
      const matchesSearch =
        !q ||
        c.complaintNumber.toLowerCase().includes(q) ||
        c.title.toLowerCase().includes(q) ||
        (c.addressText || '').toLowerCase().includes(q) ||
        c.categoryName.toLowerCase().includes(q) ||
        (c.assignedWorkerName || '').toLowerCase().includes(q);
      return matchesStatus && matchesSearch;
    });
  }, [complaints, search, statusFilter]);

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-sm space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
          <div className="flex items-center space-x-3">
            <div className="p-2.5 bg-slate-900 text-white rounded-xl">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-900">
                Admin Console — Citywide Complaint Registry
              </h2>
              <p className="text-xs text-slate-500">
                Complete overview of all citizen grievances, assigned workers, and resolution evidence
              </p>
            </div>
          </div>
        </div>

        {/* Summary KPI Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/70">
            <div className="flex items-center justify-between text-slate-500 text-xs font-semibold mb-1">
              <span>Total Complaints</span>
              <FileText className="w-4 h-4 text-slate-400" />
            </div>
            <p className="text-2xl font-extrabold text-slate-900">{stats.total}</p>
          </div>
          <div className="p-4 rounded-xl bg-amber-50/60 border border-amber-200/70">
            <div className="flex items-center justify-between text-amber-700 text-xs font-semibold mb-1">
              <span>New / Unassigned</span>
              <AlertTriangle className="w-4 h-4 text-amber-500" />
            </div>
            <p className="text-2xl font-extrabold text-amber-800">{stats.pending}</p>
          </div>
          <div className="p-4 rounded-xl bg-sky-50/60 border border-sky-200/70">
            <div className="flex items-center justify-between text-sky-700 text-xs font-semibold mb-1">
              <span>In Progress</span>
              <Clock className="w-4 h-4 text-sky-500" />
            </div>
            <p className="text-2xl font-extrabold text-sky-800">{stats.inProgress}</p>
          </div>
          <div className="p-4 rounded-xl bg-emerald-50/60 border border-emerald-200/70">
            <div className="flex items-center justify-between text-emerald-700 text-xs font-semibold mb-1">
              <span>Resolved</span>
              <CheckCircle2 className="w-4 h-4 text-emerald-500" />
            </div>
            <p className="text-2xl font-extrabold text-emerald-800">{stats.resolved}</p>
          </div>
        </div>

        {/* Search & Filter */}
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by ID, title, location, category, or worker..."
              className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-sky-500/20"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 text-xs font-medium bg-slate-50 border border-slate-200 rounded-xl focus:outline-none"
          >
            <option value="ALL">All Statuses</option>
            <option value="SUBMITTED">Submitted</option>
            <option value="ASSIGNED">Assigned</option>
            <option value="ACCEPTED">Accepted</option>
            <option value="ON_THE_WAY">On The Way</option>
            <option value="ARRIVED">Arrived</option>
            <option value="IN_PROGRESS">In Progress</option>
            <option value="SUBMITTED_FOR_VERIFICATION">Verifying</option>
            <option value="RESOLVED">Resolved</option>
          </select>
        </div>

        {/* All Complaints Table */}
        {filtered.length === 0 ? (
          <div className="text-center py-12 text-xs text-slate-500 border border-dashed border-slate-200 rounded-xl">
            No complaints found. Submit a complaint in <strong>Report Issue</strong> to see it here.
          </div>
        ) : (
          <div className="overflow-x-auto border border-slate-200 rounded-xl">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                  <th className="py-3 px-4">Ref ID</th>
                  <th className="py-3 px-4">Issue & Location</th>
                  <th className="py-3 px-4">Department</th>
                  <th className="py-3 px-4">Citizen</th>
                  <th className="py-3 px-4">Assigned Worker</th>
                  <th className="py-3 px-4">Verified By</th>
                  <th className="py-3 px-4">Priority</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Photos</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-3 px-4 font-mono font-semibold text-slate-700 whitespace-nowrap">
                      {c.complaintNumber}
                    </td>
                    <td className="py-3 px-4">
                      <p className="font-semibold text-slate-900">{c.title}</p>
                      {c.addressText && (
                        <p className="text-[11px] text-slate-500 flex items-center gap-1 mt-0.5">
                          <MapPin className="w-3 h-3 shrink-0" />
                          <span>{c.addressText}</span>
                        </p>
                      )}
                    </td>
                    <td className="py-3 px-4 text-slate-600">
                      <p className="font-medium text-slate-800">{c.categoryName}</p>
                      <p className="text-[11px] text-slate-400">{c.departmentName}</p>
                    </td>
                    <td className="py-3 px-4 text-slate-700">{c.citizenName}</td>
                    <td className="py-3 px-4">
                      {c.assignedWorkerName ? (
                        <span className="inline-flex items-center gap-1 text-slate-700 font-medium">
                          <UserCheck className="w-3.5 h-3.5 text-sky-600" />
                          {c.assignedWorkerName}
                        </span>
                      ) : (
                        <span className="text-slate-400 italic">Unassigned</span>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      {c.status === 'RESOLVED' ? (
                        <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                          R. Verma (Supervisor)
                        </span>
                      ) : (
                        <span className="text-slate-400 italic">Pending</span>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          c.priority === 'URGENT'
                            ? 'bg-rose-100 text-rose-700'
                            : c.priority === 'HIGH'
                            ? 'bg-amber-100 text-amber-700'
                            : c.priority === 'MEDIUM'
                            ? 'bg-sky-100 text-sky-700'
                            : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {c.priority}
                      </span>
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold whitespace-nowrap ${
                          c.status === 'RESOLVED'
                            ? 'bg-emerald-100 text-emerald-700'
                            : c.status === 'SUBMITTED_FOR_VERIFICATION'
                            ? 'bg-purple-100 text-purple-700'
                            : c.status === 'SUBMITTED'
                            ? 'bg-amber-100 text-amber-700'
                            : 'bg-sky-100 text-sky-700'
                        }`}
                      >
                        {c.status.replace(/_/g, ' ')}
                      </span>
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-1.5">
                        {c.beforeMedia[0] && (
                          <img
                            src={c.beforeMedia[0].secureUrl}
                            alt="Before"
                            title="Before photo"
                            className="w-8 h-8 rounded object-cover border border-slate-200"
                          />
                        )}
                        {c.resolutionEvidence[0] && (
                          <img
                            src={c.resolutionEvidence[0].secureUrl}
                            alt="After"
                            title="After photo"
                            className="w-8 h-8 rounded object-cover border border-emerald-300"
                          />
                        )}
                        {!c.beforeMedia[0] && !c.resolutionEvidence[0] && (
                          <span className="text-[11px] text-slate-400">—</span>
                        )}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => deleteComplaint(c.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded text-xs font-semibold text-rose-600 hover:bg-rose-50 cursor-pointer"
                        title="Delete complaint"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Delete</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
