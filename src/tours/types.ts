import type { Action, Module } from '@/lib/permissions';

/** Vi tri popover so voi phan tu duoc chi */
export type TourPlacement = 'top' | 'bottom' | 'left' | 'right' | 'center';

/** 1 buoc trong tour */
export interface TourStep {
  /** Chuyen toi trang nay truoc khi hien buoc (neu khac trang hien tai) */
  path?: string;
  /**
   * Phan tu can lam noi bat: gia tri data-tour (vd 'page-actions') hoac CSS selector bat dau bang '#', '.', '['.
   * Bo trong = popover giua man hinh.
   */
  target?: string;
  title: string;
  body: string;
  placement?: TourPlacement;
}

/** Dieu kien quyen de tour hien voi nguoi dung */
export interface TourRequirement {
  module: Module;
  action?: Action;
}

export interface TourDefinition {
  key: string;
  title: string;
  description: string;
  /** Doi tuong chinh, hien thi tren trang Trợ giúp */
  audience: string;
  /** Tat ca dieu kien phai thoa (AND); bo trong = moi nguoi */
  requires?: TourRequirement[];
  /** Can co ho so nhan vien (tu phuc vu) */
  requiresEmployee?: boolean;
  steps: TourStep[];
}

/** Tour kem trang thai cua nguoi dung hien tai (truyen xuong client) */
export interface TourWithStatus {
  key: string;
  title: string;
  description: string;
  audience: string;
  stepCount: number;
  status: 'new' | 'completed' | 'dismissed';
  steps: TourStep[];
}
