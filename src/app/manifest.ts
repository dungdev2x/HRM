import type { MetadataRoute } from 'next';

/** Web App Manifest: cho phep cai HRM nhu ung dung tren dien thoai / may tinh */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: '/',
    name: 'HRM System',
    short_name: 'HRM',
    description: 'Hệ thống quản lý nhân sự: chấm công, nghỉ phép, phê duyệt, phiếu lương ngay trên điện thoại.',
    lang: 'vi',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    orientation: 'any',
    background_color: '#f5f6fa',
    theme_color: '#4f46e5',
    categories: ['business', 'productivity'],
    icons: [
      { src: '/pwa-icon/192', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/pwa-icon/512', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/pwa-icon/192?maskable=1', sizes: '192x192', type: 'image/png', purpose: 'maskable' },
      { src: '/pwa-icon/512?maskable=1', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
    shortcuts: [
      { name: 'Chấm công', short_name: 'Chấm công', url: '/attendance', icons: [{ src: '/pwa-icon/96', sizes: '96x96' }] },
      { name: 'Xin nghỉ phép', short_name: 'Nghỉ phép', url: '/leave/new', icons: [{ src: '/pwa-icon/96', sizes: '96x96' }] },
      { name: 'Hộp duyệt', short_name: 'Hộp duyệt', url: '/approvals', icons: [{ src: '/pwa-icon/96', sizes: '96x96' }] },
      { name: 'Phiếu lương', short_name: 'Phiếu lương', url: '/payroll/my-payslips', icons: [{ src: '/pwa-icon/96', sizes: '96x96' }] },
    ],
  };
}
