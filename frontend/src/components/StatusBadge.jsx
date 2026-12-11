import React from 'react';
import {
  CheckCircle2,
  Clock,
  AlertTriangle,
  XCircle,
  Info,
  Wrench,
  ShieldAlert,
} from 'lucide-react';

const STATUS_MAP = {
  // Admission & Student statuses
  Active: { variant: 'success', icon: CheckCircle2 },
  Approved: { variant: 'success', icon: CheckCircle2 },
  Verified: { variant: 'success', icon: CheckCircle2 },
  Submitted: { variant: 'info', icon: Clock },
  Draft: { variant: 'neutral', icon: Info },
  'Correction Requested': { variant: 'warning', icon: AlertTriangle },
  Rejected: { variant: 'danger', icon: XCircle },
  'Checked Out': { variant: 'neutral', icon: Info },
  Inactive: { variant: 'neutral', icon: XCircle },

  // Bed & Room statuses
  Available: { variant: 'success', icon: CheckCircle2 },
  Vacant: { variant: 'success', icon: CheckCircle2 },
  Reserved: { variant: 'info', icon: Clock },
  Occupied: { variant: 'info', icon: Info },
  'Partially Occupied': { variant: 'warning', icon: Info },
  Full: { variant: 'neutral', icon: CheckCircle2 },
  'Under Maintenance': { variant: 'warning', icon: Wrench },

  // Invoice & Payment statuses
  Paid: { variant: 'success', icon: CheckCircle2 },
  Successful: { variant: 'success', icon: CheckCircle2 },
  Issued: { variant: 'info', icon: Info },
  'Partially Paid': { variant: 'warning', icon: Clock },
  'Under Verification': { variant: 'warning', icon: Clock },
  Overdue: { variant: 'danger', icon: AlertTriangle },
  Failed: { variant: 'danger', icon: XCircle },
  Reversed: { variant: 'danger', icon: XCircle },
  Cancelled: { variant: 'neutral', icon: XCircle },
  Processed: { variant: 'success', icon: CheckCircle2 },
  Requested: { variant: 'info', icon: Clock },

  // Complaint statuses & priorities
  'Under Review': { variant: 'info', icon: Clock },
  Assigned: { variant: 'info', icon: Info },
  'In Progress': { variant: 'warning', icon: Wrench },
  'Waiting for Student': { variant: 'warning', icon: Clock },
  Resolved: { variant: 'success', icon: CheckCircle2 },
  Closed: { variant: 'neutral', icon: CheckCircle2 },
  Reopened: { variant: 'danger', icon: AlertTriangle },

  Emergency: { variant: 'danger', icon: ShieldAlert },
  High: { variant: 'danger', icon: AlertTriangle },
  Medium: { variant: 'warning', icon: Info },
  Low: { variant: 'success', icon: Info },

  // Leave statuses
  'Guardian Pending': { variant: 'warning', icon: Clock },
  'Warden Pending': { variant: 'warning', icon: Clock },
  'More Information Needed': { variant: 'warning', icon: AlertTriangle },
  Exited: { variant: 'info', icon: Info },
  Returned: { variant: 'success', icon: CheckCircle2 },
  Expired: { variant: 'neutral', icon: XCircle },

  // ID Card statuses
  Blocked: { variant: 'danger', icon: XCircle },
  Lost: { variant: 'danger', icon: AlertTriangle },
  Replaced: { variant: 'neutral', icon: Info },
};

export function StatusBadge({ status, label }) {
  const text = label || status || 'Unknown';
  const config = STATUS_MAP[status] || { variant: 'neutral', icon: Info };
  const Icon = config.icon;
  return (
    <span className={`badge badge-${config.variant}`}>
      <Icon size={12} aria-hidden="true" />
      <span>{text}</span>
    </span>
  );
}
