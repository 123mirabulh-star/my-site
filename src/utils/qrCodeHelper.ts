import QRCode from 'qrcode';
import { Student } from '../types';

/**
 * Builds standard, compact student QR payload
 */
export function buildStudentQrPayload(
  student: Student,
  options?: {
    className?: string;
    sectionName?: string;
    examName?: string;
    examId?: string;
  }
): string {
  const payload = {
    app: 'EBIDDALAY',
    studentId: student.studentId,
    rollNo: student.rollNo,
    classId: student.classId,
    className: options?.className || '',
    sectionId: student.sectionId || '',
    sectionName: options?.sectionName || '',
    session: student.academicYear || '2026',
    name: student.nameEn,
    gender: student.gender || 'Male',
    ...(options?.examId ? { examId: options.examId, examName: options.examName } : {})
  };

  return JSON.stringify(payload);
}

// In-memory cache to prevent re-generating data URLs on every render
const qrCache = new Map<string, string>();

/**
 * Generates high-contrast Data URL QR code with CJS/ESM interop fallback
 */
export async function generateQrDataUrl(
  text: string,
  width: number = 200
): Promise<string> {
  if (!text) return '';
  const cacheKey = `${width}:${text}`;
  if (qrCache.has(cacheKey)) {
    return qrCache.get(cacheKey)!;
  }

  try {
    const qrLib: any = QRCode;
    const toDataURL = qrLib?.toDataURL || qrLib?.default?.toDataURL || qrLib;
    if (typeof toDataURL === 'function') {
      const url = await toDataURL(text, {
        width,
        margin: 1,
        errorCorrectionLevel: 'M',
        color: {
          dark: '#0f172a', // Deep slate for sharp printing
          light: '#ffffff'
        }
      });
      qrCache.set(cacheKey, url);
      return url;
    }
    return '';
  } catch (err) {
    console.warn('Failed to generate QR code', err);
    return '';
  }
}

