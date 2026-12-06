import { STATUS, PRIORITY, type ComplaintStatus, type Priority } from '../../design/status';

export function StatusTag({ status, size = 'md' }: { status: ComplaintStatus; size?: 'md' | 'lg' }) {
  const s = STATUS[status] || STATUS.SUBMITTED;
  const Icon = s.icon;
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full font-medium ${
        size === 'lg' ? 'h-8 px-3 text-sm' : 'h-6 px-2 text-xs'
      } ${s.className}`}
    >
      <Icon className={size === 'lg' ? 'h-4 w-4' : 'h-3.5 w-3.5'} aria-hidden />
      {s.label}
    </span>
  );
}

export function PriorityTag({ priority }: { priority: Priority }) {
  const p = PRIORITY[priority] || PRIORITY.MEDIUM;
  const Icon = p.icon;
  return (
    <span className={`inline-flex h-6 items-center gap-1 rounded-full px-2 text-xs font-medium ${p.className}`}>
      <Icon className="h-3.5 w-3.5" aria-hidden />
      {p.label}
    </span>
  );
}
