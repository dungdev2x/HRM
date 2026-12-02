import type { NextConfig } from 'next';

/**
 * Cac host duoc phep truy cap tai nguyen dev (HMR) khi mo qua IP mang LAN.
 * Them IP khac qua bien moi truong, cach nhau dau phay:
 *   DEV_ALLOWED_ORIGINS=192.168.1.181,192.168.1.182
 */
const allowedDevOrigins = ['192.168.1.180', ...(process.env.DEV_ALLOWED_ORIGINS ?? '').split(',')]
  .map((h) => h.trim())
  .filter(Boolean);

const nextConfig: NextConfig = {
  serverExternalPackages: ['mysql2', 'bcryptjs', 'pdfmake', 'exceljs', 'nodemailer', 'docx', 'qrcode'],
  allowedDevOrigins,
  // pdfmake / pdfkit doc font & du lieu bang duong dan luc chay -> khai bao de Vercel dong goi kem
  outputFileTracingIncludes: {
    '/**': [
      './node_modules/pdfmake/build/fonts/Roboto/**/*',
      './node_modules/pdfmake/js/**/*',
      './node_modules/pdfkit/js/**/*',
      './node_modules/fontkit/dist/**/*',
      './node_modules/linebreak/dist/**/*',
      './node_modules/unicode-properties/dist/**/*',
    ],
  },
};

export default nextConfig;
