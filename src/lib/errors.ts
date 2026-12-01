/** Loi nghiep vu co ma HTTP, duoc route handler chuyen thanh phan hoi JSON */
export class AppError extends Error {
  constructor(
    message: string,
    public readonly status: number = 400,
    public readonly details?: Record<string, string[]>,
  ) {
    super(message);
    this.name = 'AppError';
  }
}

export class NotFoundError extends AppError {
  constructor(entity = 'Ban ghi') {
    super(`${entity} không tồn tại`, 404);
  }
}

export class ForbiddenError extends AppError {
  constructor(message = 'Bạn không có quyền thực hiện thao tác này') {
    super(message, 403);
  }
}

export class UnauthorizedError extends AppError {
  constructor(message = 'Vui lòng đăng nhập') {
    super(message, 401);
  }
}

export class ConflictError extends AppError {
  constructor(message: string) {
    super(message, 409);
  }
}

/** Kiem tra loi trung khoa UNIQUE cua MySQL */
export function isDuplicateKeyError(err: unknown): boolean {
  return typeof err === 'object' && err !== null && 'code' in err && (err as { code: string }).code === 'ER_DUP_ENTRY';
}

/** Kiem tra loi rang buoc khoa ngoai (xoa ban ghi dang duoc tham chieu) */
export function isForeignKeyError(err: unknown): boolean {
  return (
    typeof err === 'object' &&
    err !== null &&
    'code' in err &&
    ['ER_ROW_IS_REFERENCED_2', 'ER_NO_REFERENCED_ROW_2'].includes((err as { code: string }).code)
  );
}
