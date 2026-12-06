import {
  Inbox, UserPlus, ThumbsUp, Navigation, MapPin, Wrench, ShieldQuestion,
  CheckCircle2, XCircle, Ban, RotateCcw, ArrowDown, Minus, ArrowUp, AlertTriangle,
  type LucideIcon,
} from 'lucide-react';

export type ComplaintStatus =
  | 'SUBMITTED' | 'ASSIGNED' | 'ACCEPTED' | 'ON_THE_WAY' | 'ARRIVED' | 'IN_PROGRESS'
  | 'SUBMITTED_FOR_VERIFICATION' | 'RESOLVED' | 'REJECTED' | 'REOPENED' | 'CANCELLED';

export type Priority = 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT';

type TagStyle = { label: string; icon: LucideIcon; className: string; markerHex: string };

export const STATUS: Record<ComplaintStatus, TagStyle> = {
  SUBMITTED:  { label: 'Submitted', icon: Inbox, className: 'bg-tag-gray-bg text-tag-gray-fg', markerHex: '#6f6f6f' },
  ASSIGNED:   { label: 'Assigned', icon: UserPlus, className: 'bg-tag-blue-bg text-tag-blue-fg', markerHex: '#0f62fe' },
  ACCEPTED:   { label: 'Accepted', icon: ThumbsUp, className: 'bg-tag-teal-bg text-tag-teal-fg', markerHex: '#007d79' },
  ON_THE_WAY: { label: 'On the way', icon: Navigation, className: 'bg-tag-amber-bg text-tag-amber-fg', markerHex: '#b28600' },
  ARRIVED:    { label: 'Arrived', icon: MapPin, className: 'bg-tag-amber-bg text-tag-amber-fg', markerHex: '#b28600' },
  IN_PROGRESS:{ label: 'Work in progress', icon: Wrench, className: 'bg-tag-amber-bg text-tag-amber-fg', markerHex: '#b28600' },
  SUBMITTED_FOR_VERIFICATION: { label: 'Awaiting verification', icon: ShieldQuestion, className: 'bg-tag-purple-bg text-tag-purple-fg', markerHex: '#8a3ffc' },
  RESOLVED:   { label: 'Resolved', icon: CheckCircle2, className: 'bg-tag-green-bg text-tag-green-fg', markerHex: '#198038' },
  REJECTED:   { label: 'Rejected', icon: XCircle, className: 'bg-tag-red-bg text-tag-red-fg', markerHex: '#da1e28' },
  CANCELLED:  { label: 'Cancelled', icon: Ban, className: 'bg-transparent text-tag-gray-fg ring-1 ring-inset ring-ink-50', markerHex: '#8d8d8d' },
  REOPENED:   { label: 'Reopened', icon: RotateCcw, className: 'bg-tag-orange-bg text-tag-orange-fg', markerHex: '#ba4e00' },
};

export const PRIORITY: Record<Priority, TagStyle> = {
  LOW:    { label: 'Low', icon: ArrowDown, className: 'bg-tag-gray-bg text-tag-gray-fg', markerHex: '#6f6f6f' },
  MEDIUM: { label: 'Medium', icon: Minus, className: 'bg-tag-blue-bg text-tag-blue-fg', markerHex: '#0f62fe' },
  HIGH:   { label: 'High', icon: ArrowUp, className: 'bg-tag-orange-bg text-tag-orange-fg', markerHex: '#ba4e00' },
  URGENT: { label: 'Urgent', icon: AlertTriangle, className: 'bg-support-error text-on-accent', markerHex: '#da1e28' },
};

export const RAIL_STAGES = [
  { key: 'submitted',    label: 'Submitted',      statuses: ['SUBMITTED'] },
  { key: 'assigned',     label: 'Assigned',       statuses: ['ASSIGNED', 'REOPENED'] },
  { key: 'accepted',     label: 'Accepted',       statuses: ['ACCEPTED'] },
  { key: 'field',        label: 'In the field',   statuses: ['ON_THE_WAY', 'ARRIVED', 'IN_PROGRESS'] },
  { key: 'verification', label: 'Verification',   statuses: ['SUBMITTED_FOR_VERIFICATION'] },
  { key: 'resolved',     label: 'Resolved',       statuses: ['RESOLVED'] },
] as const;

export function railIndex(status: ComplaintStatus): number {
  return RAIL_STAGES.findIndex((s) => (s.statuses as readonly string[]).includes(status));
}
