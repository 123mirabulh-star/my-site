import React, { useState, useEffect } from 'react';
import { Student } from '../../types';
import { buildStudentQrPayload, generateQrDataUrl } from '../../utils/qrCodeHelper';
import { QrCode } from 'lucide-react';

interface StudentQrCodeProps {
  student: Student;
  size?: number;
  className?: string;
  showLabel?: boolean;
  labelText?: string;
  extraContext?: {
    className?: string;
    sectionName?: string;
    examName?: string;
    examId?: string;
  };
  customPayload?: string;
}

export const StudentQrCode: React.FC<StudentQrCodeProps> = ({
  student,
  size = 64,
  className = '',
  showLabel = false,
  labelText = 'SCAN ID',
  extraContext,
  customPayload
}) => {
  const [dataUrl, setDataUrl] = useState<string>('');

  useEffect(() => {
    let isMounted = true;
    const payload = customPayload || buildStudentQrPayload(student, extraContext);

    generateQrDataUrl(payload, size * 2).then(url => {
      if (isMounted) {
        setDataUrl(url);
      }
    });

    return () => {
      isMounted = false;
    };
  }, [student.id, student.studentId, student.rollNo, student.classId, student.sectionId, student.academicYear, customPayload, size, extraContext?.examId]);

  return (
    <div
      className={`inline-flex flex-col items-center justify-center bg-white p-1 rounded border border-gray-300 shadow-2xs select-none ${className}`}
      style={{ minWidth: size + 8 }}
    >
      {dataUrl ? (
        <img
          src={dataUrl}
          alt={`QR Code for ${student.nameEn}`}
          width={size}
          height={size}
          className="block object-contain"
          style={{ imageRendering: 'pixelated' }}
        />
      ) : (
        <div
          className="flex items-center justify-center bg-gray-100 text-gray-400 rounded"
          style={{ width: size, height: size }}
        >
          <QrCode className="w-5 h-5 animate-pulse" />
        </div>
      )}

      {showLabel && (
        <span className="text-[7.5px] font-black tracking-tight text-slate-800 uppercase mt-0.5 leading-none">
          {labelText}
        </span>
      )}
    </div>
  );
};
