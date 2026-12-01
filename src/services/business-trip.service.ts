import 'server-only';
import { insertRow, paginate, query, queryOne, transaction, updateRow, WhereBuilder } from '@/lib/db';
import { AppError, ConflictError, ForbiddenError, NotFoundError } from '@/lib/errors';
import { todayString } from '@/lib/format';
import { notifyEmployee } from '@/lib/notify';
import { can } from '@/lib/permissions';
import { getAccessScope, inScope, scopeCondition, type AccessScope } from '@/lib/scope';
import type { ApprovalDecisionInput } from '@/lib/validation';
import type { Paginated, SessionUser } from '@/types';
import type { ApprovalDecisionResult } from '@/types/approval';
import type { BusinessTripWithNames } from '@/types/business-trip';
import type { BusinessTripInput } from '@/validations/business-trip';
import { cancelApproval, decideApproval, startApproval } from './approval-engine.service';
import { calculateLeaveDays } from './leave-request.service';

/**
 * Don cong tac. Duyet qua bo may luong duyet (loai 'business_trip').
 * Ngay cong tac da duyet duoc tinh la ngay di lam (payroll / bang cong - xem bao cao tich hop).
 */

const SELECT_TRIP = `
  SELECT t.*, e.employee_code, e.full_name AS employee_name, d.name AS department_name, u.full_name AS approver_name
  FROM business_trips t
  JOIN employees e ON e.id = t.employee_id
  LEFT JOIN departments d ON d.id = e.department_id
  LEFT JOIN users u ON u.id = t.approver_id`;

export interface BusinessTripFilter {
  status?: string;
  department_id?: string;
  search?: string;
  from?: string;
  to?: string;
  page: number;
  pageSize: number;
}

function buildWhere(scope: AccessScope, filter: Omit<BusinessTripFilter, 'page' | 'pageSize'>): WhereBuilder {
  const w = new WhereBuilder();
  const sc = scopeCondition(scope, 't.employee_id');
  if (sc.clause) w.raw(sc.clause, ...sc.params);
  w.add('t.status = ?', filter.status);
  w.add('e.department_id = ?', filter.department_id ? Number(filter.department_id) : undefined);
  w.add('t.end_date >= ?', filter.from);
  w.add('t.start_date <= ?', filter.to);
  w.like(['e.full_name', 'e.employee_code', 't.destination', 't.purpose'], filter.search);
  return w;
}

export async function listBusinessTrips(scope: AccessScope, filter: BusinessTripFilter): Promise<Paginated<BusinessTripWithNames>> {
  const w = buildWhere(scope, filter);
  return paginate<BusinessTripWithNames>(
    `${SELECT_TRIP} ${w.sql()} ORDER BY t.status = 'pending' DESC, t.start_date DESC`,
    `SELECT COUNT(*) FROM business_trips t JOIN employees e ON e.id = t.employee_id ${w.sql()}`,
    w.params,
    filter.page,
    filter.pageSize,
  );
}

/** Toan bo don theo bo loc (dung cho xuat file) */
export async function listBusinessTripsForExport(scope: AccessScope, filter: Omit<BusinessTripFilter, 'page' | 'pageSize'>): Promise<BusinessTripWithNames[]> {
  const w = buildWhere(scope, filter);
  return query<BusinessTripWithNames>(`${SELECT_TRIP} ${w.sql()} ORDER BY t.start_date DESC LIMIT 5000`, w.params);
}

export async function getBusinessTrip(id: number): Promise<BusinessTripWithNames> {
  const row = await queryOne<BusinessTripWithNames>(`${SELECT_TRIP} WHERE t.id = ?`, [id]);
  if (!row) throw new NotFoundError('Đơn công tác');
  return row;
}

/** Lay don va kiem tra nguoi dung duoc xem (trong pham vi, hoac la nguoi duyet theo luong) */
export async function getBusinessTripForUser(id: number, user: SessionUser, canDecide: boolean): Promise<BusinessTripWithNames> {
  const trip = await getBusinessTrip(id);
  const scope = await getAccessScope(user, 'business_trips');
  if (!inScope(scope, trip.employee_id) && !canDecide) throw new ForbiddenError();
  return trip;
}

export async function createBusinessTrip(user: SessionUser, input: BusinessTripInput): Promise<number> {
  const employeeId = input.employee_id && can(user.role, 'business_trips', 'manage') ? input.employee_id : user.employee_id;
  if (!employeeId) throw new AppError('Tài khoản của bạn chưa được liên kết với hồ sơ nhân viên', 422);
  const totalDays = await calculateLeaveDays(input.start_date, input.end_date, input.start_session, input.end_session);
  if (totalDays <= 0) {
    throw new AppError('Khoảng thời gian công tác không có ngày làm việc nào', 422, { end_date: ['Không có ngày làm việc trong khoảng đã chọn'] });
  }
  const overlap = await queryOne<{ id: number }>(
    `SELECT id FROM business_trips WHERE employee_id = ? AND status IN ('pending','approved')
     AND start_date <= ? AND end_date >= ? LIMIT 1`,
    [employeeId, input.end_date, input.start_date],
  );
  if (overlap) throw new ConflictError('Khoảng thời gian này trùng với một chuyến công tác khác');
  const leaveOverlap = await queryOne<{ id: number }>(
    `SELECT id FROM leave_requests WHERE employee_id = ? AND status IN ('pending','approved')
     AND start_date <= ? AND end_date >= ? LIMIT 1`,
    [employeeId, input.end_date, input.start_date],
  );
  if (leaveOverlap) throw new ConflictError('Khoảng thời gian này trùng với một đơn nghỉ phép');

  return transaction(async (conn) => {
    const id = await insertRow(
      'business_trips',
      {
        employee_id: employeeId,
        destination: input.destination,
        purpose: input.purpose,
        start_date: input.start_date,
        end_date: input.end_date,
        start_session: input.start_session,
        end_session: input.end_session,
        total_days: totalDays,
        transport: input.transport,
        estimated_cost: input.estimated_cost,
        advance_amount: input.advance_amount,
        accommodation: input.accommodation,
        note: input.note,
      },
      conn,
    );
    await startApproval('business_trip', id, employeeId, { days: totalDays, amount: input.estimated_cost }, conn);
    return id;
  });
}

export async function decideBusinessTrip(id: number, user: SessionUser, decision: ApprovalDecisionInput): Promise<ApprovalDecisionResult> {
  const trip = await getBusinessTrip(id);
  if (trip.status !== 'pending') throw new ConflictError('Đơn đã được xử lý');
  const result = await transaction(async (conn) => {
    const r = await decideApproval('business_trip', id, user, decision.decision, decision.reject_reason, conn);
    if (!r.final) return r;
    await updateRow(
      'business_trips',
      id,
      {
        status: r.status,
        approver_id: user.id,
        approved_at: new Date(),
        reject_reason: r.status === 'rejected' ? decision.reject_reason : null,
      },
      conn,
    );
    return r;
  });
  if (result.final) {
    await notifyEmployee(trip.employee_id, {
      title: result.status === 'approved' ? 'Đơn công tác đã được duyệt' : 'Đơn công tác bị từ chối',
      message:
        result.status === 'approved'
          ? `${trip.destination}: ${trip.start_date} → ${trip.end_date}`
          : `Lý do: ${decision.reject_reason ?? ''}`,
      link: `/business-trips/${id}`,
      type: result.status === 'approved' ? 'success' : 'warning',
    });
  }
  return result;
}

/** Nguoi gui huy don dang cho / da duyet chua di; quan ly huy bat ky don chua ket thuc */
export async function cancelBusinessTrip(id: number, user: SessionUser): Promise<void> {
  const trip = await getBusinessTrip(id);
  if (trip.status !== 'pending' && trip.status !== 'approved') throw new ConflictError('Đơn không ở trạng thái có thể hủy');
  const isOwner = trip.employee_id === user.employee_id;
  const isManager = can(user.role, 'business_trips', 'manage');
  if (!isOwner && !isManager) throw new ForbiddenError();
  if (trip.status === 'approved' && !isManager && trip.start_date <= todayString()) {
    throw new AppError('Chuyến công tác đã bắt đầu, vui lòng liên hệ bộ phận nhân sự để hủy', 409);
  }
  await transaction(async (conn) => {
    await updateRow('business_trips', id, { status: 'cancelled' }, conn);
    await cancelApproval('business_trip', id, conn);
  });
}

/** Danh dau hoan thanh chuyen cong tac (sau ngay ket thuc) */
export async function completeBusinessTrip(id: number, user: SessionUser): Promise<void> {
  const trip = await getBusinessTrip(id);
  if (trip.status !== 'approved') throw new ConflictError('Chỉ hoàn thành được chuyến công tác đã duyệt');
  if (trip.employee_id !== user.employee_id && !can(user.role, 'business_trips', 'manage')) throw new ForbiddenError();
  await updateRow('business_trips', id, { status: 'completed' });
}

/**
 * Ngay cong tac da duyet cua nhan vien trong khoang (de payroll / bang cong tinh la ngay di lam).
 * Tra ve danh sach { employee_id, start_date, end_date, start_session, end_session }.
 */
export async function approvedTripsInRange(
  from: string,
  to: string,
): Promise<{ employee_id: number; start_date: string; end_date: string; start_session: string; end_session: string }[]> {
  return query(
    `SELECT employee_id, start_date, end_date, start_session, end_session FROM business_trips
     WHERE status IN ('approved','completed') AND start_date <= ? AND end_date >= ?`,
    [to, from],
  );
}
