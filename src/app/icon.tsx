import { renderAppIcon } from '@/lib/pwa-icon';

export const size = { width: 512, height: 512 };
export const contentType = 'image/png';

/** Favicon / icon chung cua ung dung */
export default function Icon() {
  return renderAppIcon(512);
}
