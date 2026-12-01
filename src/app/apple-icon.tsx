import { renderAppIcon } from '@/lib/pwa-icon';

export const size = { width: 180, height: 180 };
export const contentType = 'image/png';

/** Icon khi "Thêm vào màn hình chính" tren iOS (iOS tu bo goc) */
export default function AppleIcon() {
  return renderAppIcon(180, true);
}
