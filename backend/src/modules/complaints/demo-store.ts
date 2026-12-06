import crypto from 'crypto';

export interface DemoComplaintRecord {
  id: string;
  complaintNumber: string;
  citizenId: string;
  citizenName: string;
  categoryId: string;
  categoryName: string;
  departmentName: string;
  title: string;
  description: string;
  status: string;
  priority: string;
  latitude: number;
  longitude: number;
  addressText: string | null;
  createdAt: Date;
  updatedAt: Date;
  beforeMedia: Array<{ id: string; secureUrl: string; publicId: string }>;
  resolutionEvidence: Array<{
    id: string;
    secureUrl: string;
    publicId: string;
    note: string;
    submittedAt: Date;
  }>;
  history: Array<{
    id: string;
    fromStatus: string | null;
    toStatus: string;
    note: string | null;
    createdAt: Date;
  }>;
  assignment?: {
    assignmentId: string;
    workerId: string;
    workerName: string;
    assignmentStatus: string;
    assignedAt: Date;
    acceptedAt: Date | null;
    reason?: string;
  };
}

export const FALLBACK_CAT_MAP: Record<string, { name: string; dept: string }> = {
  '00000000-0000-4000-8000-000000000001': {
    name: 'Pothole & Broken Asphalt',
    dept: 'Roads & Infrastructure',
  },
  '00000000-0000-4000-8000-000000000002': {
    name: 'Garbage Dump Overflow',
    dept: 'Public Health & Sanitation',
  },
  '00000000-0000-4000-8000-000000000003': {
    name: 'Water Pipe Leakage / Burst',
    dept: 'Water Supply & Sewerage',
  },
  '00000000-0000-4000-8000-000000000004': {
    name: 'Streetlight Failure / Blackout',
    dept: 'Electrical & Lighting',
  },
  '00000000-0000-4000-8000-000000000005': {
    name: 'Traffic Signal Non-Functional',
    dept: 'Traffic & Road Safety',
  },
};

export const DEMO_WORKERS = [
  { id: 'w1', fullName: 'Anil Kumar (Field Engineer)', email: 'anil@civicpulse.local' },
  { id: 'w2', fullName: 'Vikram Singh (Road Crew Lead)', email: 'vikram@civicpulse.local' },
  { id: 'w3', fullName: 'Suresh Raina (Sanitation Lead)', email: 'suresh@civicpulse.local' },
];

// Single shared in-memory store for all roles when Neon DB is unreachable
export const sharedDemoComplaints: DemoComplaintRecord[] = [];

export function createDemoComplaint(input: {
  citizenId: string;
  citizenName: string;
  categoryId: string;
  title: string;
  description: string;
  priority: string;
  latitude: number;
  longitude: number;
  addressText?: string;
  media?: Array<{ secureUrl: string; publicId: string }>;
}): DemoComplaintRecord {
  const catInfo = FALLBACK_CAT_MAP[input.categoryId] || {
    name: 'General Civic Issue',
    dept: 'Municipal Operations',
  };
  const num = `CP-${new Date().getFullYear()}-${String(sharedDemoComplaints.length + 1).padStart(5, '0')}`;
  const now = new Date();

  const record: DemoComplaintRecord = {
    id: crypto.randomUUID(),
    complaintNumber: num,
    citizenId: input.citizenId,
    citizenName: input.citizenName,
    categoryId: input.categoryId,
    categoryName: catInfo.name,
    departmentName: catInfo.dept,
    title: input.title,
    description: input.description,
    status: 'SUBMITTED',
    priority: input.priority,
    latitude: input.latitude,
    longitude: input.longitude,
    addressText: input.addressText || null,
    createdAt: now,
    updatedAt: now,
    beforeMedia: (input.media || []).map((m) => ({
      id: crypto.randomUUID(),
      secureUrl: m.secureUrl,
      publicId: m.publicId,
    })),
    resolutionEvidence: [],
    history: [
      {
        id: crypto.randomUUID(),
        fromStatus: null,
        toStatus: 'SUBMITTED',
        note: 'Complaint submitted by citizen.',
        createdAt: now,
      },
    ],
  };

  sharedDemoComplaints.unshift(record);
  return record;
}
