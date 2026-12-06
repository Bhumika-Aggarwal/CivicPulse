import React, { createContext, useContext, useState, useEffect } from 'react';

const STORAGE_KEY = 'civicpulse_unified_complaints';

export interface UnifiedComplaint {
  id: string;
  complaintNumber: string;
  title: string;
  description: string;
  status: string;
  priority: 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT';
  latitude: number;
  longitude: number;
  addressText: string | null;
  createdAt: string;
  categoryName: string;
  departmentName: string;
  citizenName: string;
  citizenId?: string;
  citizenEmail?: string;
  assignedWorkerId?: string;
  assignedWorkerName?: string;
  assignmentStatus?: 'PENDING' | 'ACCEPTED' | 'COMPLETED';
  beforeMedia: Array<{ id: string; secureUrl: string }>;
  resolutionEvidence: Array<{
    id: string;
    secureUrl: string;
    note: string;
    submittedAt: string;
  }>;
  history: Array<{
    id: string;
    fromStatus: string | null;
    toStatus: string;
    note: string | null;
    createdAt: string;
  }>;
}

interface ComplaintContextType {
  complaints: UnifiedComplaint[];
  addComplaint: (c: UnifiedComplaint) => void;
  assignComplaint: (complaintId: string, workerId: string, workerName: string, reason?: string) => void;
  acceptWorkerTask: (complaintId: string) => void;
  updateWorkerStatus: (complaintId: string, toStatus: string) => void;
  submitWorkerResolution: (complaintId: string, note: string, evidenceUrl: string) => void;
  verifyComplaint: (complaintId: string, verifierNote?: string) => void;
  rejectComplaintResolution: (complaintId: string, reason: string) => void;
  reopenComplaint: (complaintId: string, reason: string) => void;
  deleteComplaint: (complaintId: string) => void;
}

const ComplaintContext = createContext<ComplaintContextType | undefined>(undefined);

export const ComplaintProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [complaints, setComplaints] = useState<UnifiedComplaint[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      return saved ? (JSON.parse(saved) as UnifiedComplaint[]) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(complaints));
    } catch {
      // Ignore storage quota errors
    }
  }, [complaints]);

  const addComplaint = (c: UnifiedComplaint) => {
    setComplaints((prev) => [c, ...prev]);
  };

  const assignComplaint = (
    complaintId: string,
    workerId: string,
    workerName: string,
    reason?: string
  ) => {
    const now = new Date().toISOString();
    setComplaints((prev) =>
      prev.map((c) =>
        c.id === complaintId
          ? {
              ...c,
              status: 'ASSIGNED',
              assignedWorkerId: workerId,
              assignedWorkerName: workerName,
              assignmentStatus: 'PENDING',
              history: [
                {
                  id: `h-${Date.now()}`,
                  fromStatus: c.status,
                  toStatus: 'ASSIGNED',
                  note: reason
                    ? `Assigned to ${workerName}: ${reason}`
                    : `Assigned to ${workerName} by supervisor.`,
                  createdAt: now,
                },
                ...c.history,
              ],
            }
          : c
      )
    );
  };

  const acceptWorkerTask = (complaintId: string) => {
    const now = new Date().toISOString();
    setComplaints((prev) =>
      prev.map((c) =>
        c.id === complaintId
          ? {
              ...c,
              status: 'ACCEPTED',
              assignmentStatus: 'ACCEPTED',
              history: [
                {
                  id: `h-${Date.now()}`,
                  fromStatus: c.status,
                  toStatus: 'ACCEPTED',
                  note: 'Field worker accepted assignment.',
                  createdAt: now,
                },
                ...c.history,
              ],
            }
          : c
      )
    );
  };

  const updateWorkerStatus = (complaintId: string, toStatus: string) => {
    const now = new Date().toISOString();
    setComplaints((prev) =>
      prev.map((c) =>
        c.id === complaintId
          ? {
              ...c,
              status: toStatus,
              history: [
                {
                  id: `h-${Date.now()}`,
                  fromStatus: c.status,
                  toStatus,
                  note: `Field worker updated status to ${toStatus.replace(/_/g, ' ')}.`,
                  createdAt: now,
                },
                ...c.history,
              ],
            }
          : c
      )
    );
  };

  const submitWorkerResolution = (complaintId: string, note: string, evidenceUrl: string) => {
    const now = new Date().toISOString();
    setComplaints((prev) =>
      prev.map((c) =>
        c.id === complaintId
          ? {
              ...c,
              status: 'SUBMITTED_FOR_VERIFICATION',
              assignmentStatus: 'COMPLETED',
              resolutionEvidence: [
                {
                  id: `ev-${Date.now()}`,
                  secureUrl: evidenceUrl,
                  note,
                  submittedAt: now,
                },
                ...c.resolutionEvidence,
              ],
              history: [
                {
                  id: `h-${Date.now()}`,
                  fromStatus: c.status,
                  toStatus: 'SUBMITTED_FOR_VERIFICATION',
                  note: `Work completed & evidence submitted: ${note}`,
                  createdAt: now,
                },
                ...c.history,
              ],
            }
          : c
      )
    );
  };

  const verifyComplaint = (complaintId: string, verifierNote?: string) => {
    const now = new Date().toISOString();
    setComplaints((prev) =>
      prev.map((c) =>
        c.id === complaintId
          ? {
              ...c,
              status: 'RESOLVED',
              history: [
                {
                  id: `h-${Date.now()}`,
                  fromStatus: c.status,
                  toStatus: 'RESOLVED',
                  note: verifierNote
                    ? `Verified & Resolved: ${verifierNote}`
                    : 'Resolution evidence verified and closed by supervisor.',
                  createdAt: now,
                },
                ...c.history,
              ],
            }
          : c
      )
    );
  };

  const rejectComplaintResolution = (complaintId: string, reason: string) => {
    const now = new Date().toISOString();
    setComplaints((prev) =>
      prev.map((c) =>
        c.id === complaintId
          ? {
              ...c,
              status: 'IN_PROGRESS',
              assignmentStatus: 'ACCEPTED',
              history: [
                {
                  id: `h-${Date.now()}`,
                  fromStatus: c.status,
                  toStatus: 'IN_PROGRESS',
                  note: `Verification rejected: ${reason}`,
                  createdAt: now,
                },
                ...c.history,
              ],
            }
          : c
      )
    );
  };

  const reopenComplaint = (complaintId: string, reason: string) => {
    const now = new Date().toISOString();
    setComplaints((prev) =>
      prev.map((c) =>
        c.id === complaintId
          ? {
              ...c,
              status: 'REOPENED',
              history: [
                {
                  id: `h-${Date.now()}`,
                  fromStatus: c.status,
                  toStatus: 'REOPENED',
                  note: `Reopened by authority: ${reason}`,
                  createdAt: now,
                },
                ...c.history,
              ],
            }
          : c
      )
    );
  };

  const deleteComplaint = (complaintId: string) => {
    setComplaints((prev) => prev.filter((c) => c.id !== complaintId));
  };

  return (
    <ComplaintContext.Provider
      value={{
        complaints,
        addComplaint,
        assignComplaint,
        acceptWorkerTask,
        updateWorkerStatus,
        submitWorkerResolution,
        verifyComplaint,
        rejectComplaintResolution,
        reopenComplaint,
        deleteComplaint,
      }}
    >
      {children}
    </ComplaintContext.Provider>
  );
};

export function useComplaints() {
  const ctx = useContext(ComplaintContext);
  if (!ctx) throw new Error('useComplaints must be used within ComplaintProvider');
  return ctx;
}
