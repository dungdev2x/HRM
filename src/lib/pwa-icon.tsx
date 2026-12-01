import { ImageResponse } from 'next/og';

/**
 * Ve bieu tuong ung dung: o vuong bo tron mau xanh voi chu "HR".
 * @param maskable vung an toan cho icon "maskable" (Android cat theo hinh tron/giot nuoc): nen phu kin, chu nho lai
 */
export function renderAppIcon(size: number, maskable = false): ImageResponse {
  const radius = maskable ? 0 : Math.round(size * 0.22);
  const fontSize = Math.round(size * (maskable ? 0.32 : 0.42));
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          background: 'linear-gradient(135deg, #6366f1 0%, #4338ca 100%)',
          borderRadius: radius,
          color: '#ffffff',
          fontSize,
          fontWeight: 800,
          letterSpacing: -Math.round(size * 0.01),
          fontFamily: 'sans-serif',
        }}
      >
        HR
      </div>
    ),
    { width: size, height: size },
  );
}
