import type { DateString, DateTimeString, Timestamps } from './common';
import type { LeaveSession } from './leave';

export const BUSINESS_TRIP_STATUSES = ['pending', 'approved', 'rejected', 'cancelled', 'completed'] as const;
export type BusinessTripStatus = (typeof BUSINESS_TRIP_STATUSES)[number];
export const BUSINESS_TRIP_STATUS_LABELS: Record<BusinessTripStatus, string> = {
  pending: 'Chờ duyệt',
  approved: 'Đã duyệt',
  rejected: 'Từ chối',
  cancelled: 'Đã hủy',
  completed: 'Đã hoàn thành',
};

export const TRANSPORTS = ['plane', 'train', 'bus', 'car', 'company_car', 'motorbike', 'other'] as const;
export type Transport = (typeof TRANSPORTS)[number];
export const TRANSPORT_LABELS: Record<Transport, string> = {
  plane: 'Máy bay',
  train: 'Tàu hỏa',
  bus: 'Xe khách',
  car: 'Ô tô / taxi',
  company_car: 'Xe công ty',
  motorbike: 'Xe máy',
  other: 'Khác',
};

/** Ban ghi bang business_trips (don cong tac) */
export interface BusinessTrip extends Timestamps {
  id: number;
  employee_id: number;
  destination: string;
  purpose: string;
  start_date: DateString;
  end_date: DateString;
  start_session: LeaveSession;
  end_session: LeaveSession;
  /** So ngay lam viec cong tac */
  total_days: number;
  transport: Transport;
  estimated_cost: number;
  advance_amount: number;
  accommodation: string | null;
  note: string | null;
  status: BusinessTripStatus;
  approver_id: number | null;
  approved_at: DateTimeString | null;
  reject_reason: string | null;
}

export interface BusinessTripWithNames extends BusinessTrip {
  employee_code: string;
  employee_name: string;
  department_name: string | null;
  approver_name: string | null;
}
