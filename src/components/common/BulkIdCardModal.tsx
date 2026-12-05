import React, { useState, useEffect, useMemo } from 'react';
import {
  X,
  Printer,
  Download,
  Search,
  CheckSquare,
  Square,
  IdCard,
  Scissors,
  ChevronLeft,
  ChevronRight
} from 'lucide-react';
import { AppDatabase, isClassMatch, isShiftMatch, getSectionName } from '../../services/storage';
import { useLanguage } from '../../context/LanguageContext';
import { generateQrDataUrl, buildStudentQrPayload } from '../../utils/qrCodeHelper';

export type BulkIdCardType = 'student' | 'teacher';

interface BulkIdCardModalProps {
  type: BulkIdCardType;
  db: AppDatabase;
  initialClassId?: string;
  initialSectionId?: string;
  onClose: () => void;
}

interface CardEntity {
  id: string;
  displayId: string;
  name: string;
  nameBn?: string;
  className?: string;
  sectionName?: string;
  subtitle: string;
  rollNo?: number;
  roleOrDesignation: string;
  departmentOrGroup?: string;
  phone?: string;
  guardianPhone?: string;
  guardianName?: string;
  fatherName?: string;
  motherName?: string;
  photoUrl?: string;
  qrPayload: string;
  entityType: 'student' | 'teacher' | 'staff';
  shift?: string;
  session?: string;
}

export const BulkIdCardModal: React.FC<BulkIdCardModalProps> = ({
  type,
  db,
  initialClassId,
  initialSectionId,
  onClose
}) => {
  const { language } = useLanguage();
  const currentSession = String(db.schoolSettings?.currentAcademicYear || '2026');

  // Filter States for Students
  const [selectedClassId, setSelectedClassId] = useState<string>(initialClassId || 'all');
  const [selectedSectionId, setSelectedSectionId] = useState<string>(initialSectionId || 'all');
  const [selectedShift, setSelectedShift] = useState<string>('all');
  const [selectedGroup] = useState<string>('all');

  // Filter States for Teachers / Staff
  const [facultyMemberType, setFacultyMemberType] = useState<'all' | 'teacher' | 'staff'>('all');
  const [selectedDepartment, setSelectedDepartment] = useState<string>('all');

  // Common Search & Selection State
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [qrCodeMap, setQrCodeMap] = useState<Record<string, string>>({});
  const [isGeneratingQr, setIsGeneratingQr] = useState<boolean>(false);
  const [viewSheetIndex, setViewSheetIndex] = useState<number>(0);
  const [showCuttingGuides, setShowCuttingGuides] = useState<boolean>(true);

  // 1. Gather all raw items based on type
  const allEntities: CardEntity[] = useMemo(() => {
    if (type === 'student') {
      const studentsList = Array.isArray(db.students) ? db.students : [];
      return studentsList.map(st => {
        const cls = (db.classes || []).find(c => isClassMatch(c, st.classId));
        const className = cls?.nameEn || 'General';
        const rawSecName = getSectionName(st.sectionId || st.section, st.classId, db);
        const cleanSection = rawSecName.replace(/^Section\s+/i, '').trim() || 'A';

        const qrPayload = buildStudentQrPayload(st, {
          className,
          sectionName: rawSecName
        });

        const safeStudentId = st.id ? String(st.id) : `stu-${Math.random().toString(36).slice(2, 6)}`;
        return {
          id: safeStudentId,
          displayId: st.studentId || (st.rollNo ? `STU-${st.rollNo}` : `STU-${safeStudentId.slice(-4)}`),
          name: st.nameEn || 'Student Name',
          nameBn: st.nameBn,
          className,
          sectionName: cleanSection,
          subtitle: `Class: ${className}, Section: ${cleanSection}`,
          rollNo: st.rollNo,
          roleOrDesignation: 'STUDENT',
          departmentOrGroup: st.group || undefined,
          phone: st.guardianPhone || (st as any).phone || '',
          guardianPhone: st.guardianPhone || (st as any).phone || '',
          guardianName: st.guardianName,
          fatherName: (st as any).fatherName || st.guardianName || 'N/A',
          motherName: (st as any).motherName || 'N/A',
          photoUrl: st.photoUrl,
          qrPayload,
          entityType: 'student' as const,
          shift: st.shift,
          session: st.academicYear || currentSession
        };
      });
    } else {
      // Teachers and Staff
      const teachersList = Array.isArray(db.teachers) ? db.teachers : [];
      const staffList = Array.isArray(db.staff) ? db.staff : [];

      const teacherEntities: CardEntity[] = teachersList.map(t => {
        const safeTeacherId = t.id ? String(t.id) : `tch-${Math.random().toString(36).slice(2, 6)}`;
        const qrPayload = JSON.stringify({
          app: 'EBIDDALAY',
          type: 'TEACHER',
          id: safeTeacherId,
          teacherId: t.teacherId || safeTeacherId,
          name: t.nameEn || 'Teacher',
          designation: t.designation || 'Teacher',
          department: t.department || 'General',
          phone: t.phone || ''
        });

        return {
          id: safeTeacherId,
          displayId: t.teacherId || `TCH-${safeTeacherId.slice(-4)}`,
          name: t.nameEn || 'Faculty Member',
          nameBn: t.nameBn,
          subtitle: `${t.designation || 'Teacher'}${t.department ? ` • ${t.department}` : ''}`,
          roleOrDesignation: t.designation || 'Assistant Teacher',
          departmentOrGroup: t.department || 'General',
          phone: t.phone || '',
          guardianPhone: t.phone || '',
          photoUrl: t.photoUrl,
          qrPayload,
          entityType: 'teacher' as const,
          session: currentSession
        };
      });

      const staffEntities: CardEntity[] = staffList.map(s => {
        const safeStaffId = s.id ? String(s.id) : `stf-${Math.random().toString(36).slice(2, 6)}`;
        const qrPayload = JSON.stringify({
          app: 'EBIDDALAY',
          type: 'STAFF',
          id: safeStaffId,
          staffId: s.staffId || safeStaffId,
          name: s.nameEn || 'Staff Member',
          role: s.role || 'Office Staff',
          phone: s.phone || ''
        });

        return {
          id: safeStaffId,
          displayId: s.staffId || `STF-${safeStaffId.slice(-4)}`,
          name: s.nameEn || 'Staff Member',
          subtitle: s.role || 'Office Staff',
          roleOrDesignation: s.role || 'Office Staff',
          departmentOrGroup: 'Administration',
          phone: s.phone || '',
          guardianPhone: s.phone || '',
          qrPayload,
          entityType: 'staff' as const,
          session: currentSession
        };
      });

      return [...teacherEntities, ...staffEntities];
    }
  }, [type, db, currentSession]);

  // 2. Filter entities based on user selections
  const filteredEntities = useMemo(() => {
    return allEntities.filter(ent => {
      if (type === 'student') {
        const st = (db.students || []).find(s => s.id === ent.id);
        if (!st) return false;

        if (selectedClassId !== 'all') {
          if (!isClassMatch(st.classId, selectedClassId)) return false;
        }

        if (selectedSectionId !== 'all') {
          if (st.sectionId !== selectedSectionId && st.section !== selectedSectionId) {
            return false;
          }
        }

        if (selectedShift !== 'all') {
          if (!isShiftMatch(st, selectedShift)) return false;
        }

        if (selectedGroup !== 'all') {
          if (st.group !== selectedGroup) return false;
        }
      } else {
        if (facultyMemberType === 'teacher' && ent.entityType !== 'teacher') return false;
        if (facultyMemberType === 'staff' && ent.entityType !== 'staff') return false;

        if (selectedDepartment !== 'all') {
          if (ent.departmentOrGroup !== selectedDepartment) return false;
        }
      }

      if (searchTerm.trim()) {
        const q = searchTerm.toLowerCase();
        const m1 = ent.name.toLowerCase().includes(q);
        const m2 = ent.displayId.toLowerCase().includes(q);
        const m3 = (ent.phone || '').includes(q);
        const m4 = (ent.subtitle || '').toLowerCase().includes(q);
        if (!m1 && !m2 && !m3 && !m4) return false;
      }

      return true;
    });
  }, [allEntities, type, db.students, selectedClassId, selectedSectionId, selectedShift, selectedGroup, facultyMemberType, selectedDepartment, searchTerm]);

  // Available unique departments for teachers
  const availableDepartments = useMemo(() => {
    const set = new Set<string>();
    (db.teachers || []).forEach(t => {
      if (t.department && t.department.trim()) set.add(t.department.trim());
    });
    return Array.from(set).sort();
  }, [db.teachers]);

  // Pre-select all matching entities by default when filter changes
  useEffect(() => {
    const newSelected = new Set<string>(filteredEntities.map(e => e.id));
    setSelectedIds(newSelected);
  }, [filteredEntities]);

  // Final selected entities to be rendered on sheets
  const selectedEntities = useMemo(() => {
    return filteredEntities.filter(e => selectedIds.has(e.id));
  }, [filteredEntities, selectedIds]);

  // Pre-generate High-Resolution QR codes for selected entities
  useEffect(() => {
    let isMounted = true;
    const generateAllQrs = async () => {
      setIsGeneratingQr(true);
      const newMap: Record<string, string> = {};

      for (const ent of selectedEntities) {
        if (!qrCodeMap[ent.id]) {
          try {
            const url = await generateQrDataUrl(ent.qrPayload, 360);
            newMap[ent.id] = url;
          } catch {
            newMap[ent.id] = '';
          }
        }
      }

      if (isMounted) {
        setQrCodeMap(prev => ({ ...prev, ...newMap }));
        setIsGeneratingQr(false);
      }
    };

    if (selectedEntities.length > 0) {
      generateAllQrs();
    }
  }, [selectedEntities]);

  // 3. Chunk cards into exact 9 cards per A4 page (3 columns x 3 rows grid)
  const CARDS_PER_PAGE = 9;
  const sheets: CardEntity[][] = useMemo(() => {
    const pages: CardEntity[][] = [];
    for (let i = 0; i < selectedEntities.length; i += CARDS_PER_PAGE) {
      pages.push(selectedEntities.slice(i, i + CARDS_PER_PAGE));
    }
    return pages;
  }, [selectedEntities]);

  // Toggle selection
  const handleToggleSelectAll = () => {
    if (selectedIds.size === filteredEntities.length) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(filteredEntities.map(e => e.id)));
    }
  };

  const renderSingleIdCard = (entity: CardEntity) => {
    const isStudent = entity.entityType === 'student';
    const qrDataUrl = qrCodeMap[entity.id];
    const badgeLabel = isStudent
      ? 'STUDENT IDENTITY CARD'
      : entity.entityType === 'staff'
      ? 'STAFF IDENTITY CARD'
      : 'FACULTY IDENTITY CARD';
    const schoolAddress = (db.schoolSettings?.address || '').trim();

    return (
      <div
        key={entity.id}
        className={`id-card-cr80 relative flex flex-col justify-between overflow-hidden bg-white text-center rounded-[4px] border-[1.5px] border-[#101B35] ${
          showCuttingGuides ? 'outline-1 outline-dashed outline-slate-400 outline-offset-[1px]' : ''
        }`}
        style={{
          width: '54mm',
          height: '85.6mm',
          minWidth: '54mm',
          maxWidth: '54mm',
          minHeight: '85.6mm',
          maxHeight: '85.6mm',
          boxSizing: 'border-box',
          pageBreakInside: 'avoid',
          breakInside: 'avoid'
        }}
      >
        {/* 1. Top Centered Dark Navy Institutional Header */}
        <div className="bg-[#101B35] text-white px-2 pt-1.5 pb-1 border-b-[1.5px] border-amber-400 shrink-0 text-center">
          <h2 className="text-[7.3px] font-black uppercase tracking-tight text-white truncate leading-tight">
            {db.schoolSettings?.nameEn || 'SHAHID KALAM SMRITY BIDDANICKETON'}
          </h2>
          {schoolAddress && (
            <p className="text-[5px] text-blue-200 font-medium truncate leading-tight mt-0.5">
              {schoolAddress}
            </p>
          )}
          <div className="mt-0.5 flex justify-center">
            <span className="inline-block bg-amber-400 text-slate-950 text-[5px] font-black uppercase px-2 py-0.2 rounded-full tracking-wider">
              {badgeLabel}
            </span>
          </div>
        </div>

        {/* 2. Card Body: Safe fixed spacing so top photo/name stays perfectly untouched */}
        <div className="flex-1 px-2 pt-2 pb-1.5 flex flex-col justify-start items-center overflow-hidden bg-white space-y-2">
          {/* Top Centered Photo Circle & Name */}
          <div className="flex flex-col items-center shrink-0">
            <div
              className="rounded-full border-[1.5px] border-[#101B35] bg-slate-100 overflow-hidden flex items-center justify-center shadow-2xs"
              style={{ width: '13mm', height: '13mm' }}
            >
              {entity.photoUrl ? (
                <img
                  src={entity.photoUrl}
                  alt={entity.name}
                  className="w-full h-full object-cover"
                  onError={(e) => {
                    (e.target as HTMLElement).style.display = 'none';
                  }}
                />
              ) : (
                <span className="text-[12px] font-black text-slate-800 uppercase">
                  {(entity.name || 'S').charAt(0)}
                </span>
              )}
            </div>

            <h3 className="mt-1 text-[8px] font-black text-slate-950 uppercase tracking-tight truncate max-w-full leading-tight">
              {entity.name}
            </h3>

            {!isStudent && (
              <div className="leading-tight">
                <p className="text-[6px] font-bold text-indigo-700 truncate">
                  {entity.roleOrDesignation}
                </p>
                {entity.departmentOrGroup && (
                  <p className="text-[5px] font-semibold text-slate-500 truncate">
                    {entity.departmentOrGroup}
                  </p>
                )}
              </div>
            )}
          </div>

          {/* Middle Info Box: ID, Section, Father's Name, Mother's Name, Phone */}
          <div className="w-full bg-slate-50 border border-slate-300 rounded-md px-1.5 py-1 text-[5.8px] font-bold text-slate-950 shrink-0 space-y-0.8 text-left">
            {isStudent ? (
              <>
                <div className="flex items-center justify-between gap-1 leading-tight font-bold">
                  <span className="truncate font-bold text-slate-900">
                    ID: <span className="font-mono font-extrabold text-slate-950">{entity.displayId}</span>
                  </span>
                  <span className="shrink-0 font-bold text-slate-900">
                    Sec: <span className="font-extrabold text-slate-950">{entity.sectionName}</span>
                  </span>
                </div>

                <div className="flex items-center gap-1 leading-tight font-bold truncate">
                  <span className="text-slate-900 font-bold shrink-0">Father&apos;s Name:</span>
                  <span className="font-extrabold text-slate-950 truncate">{entity.fatherName || 'N/A'}</span>
                </div>

                <div className="flex items-center gap-1 leading-tight font-bold truncate">
                  <span className="text-slate-900 font-bold shrink-0">Mother&apos;s Name:</span>
                  <span className="font-extrabold text-slate-950 truncate">{entity.motherName || 'N/A'}</span>
                </div>

                <div className="flex items-center gap-1 leading-tight font-bold truncate">
                  <span className="text-slate-900 font-bold shrink-0">Phone:</span>
                  <span className="font-mono font-extrabold text-slate-950 truncate">{entity.phone || 'N/A'}</span>
                </div>
              </>
            ) : (
              <>
                <div className="flex items-center justify-between gap-1 leading-tight font-bold">
                  <span className="text-slate-900 font-bold">ID:</span>
                  <span className="font-mono font-extrabold text-slate-950">{entity.displayId}</span>
                </div>
                <div className="flex items-center justify-between gap-1 leading-tight font-bold">
                  <span className="text-slate-900 font-bold">Phone:</span>
                  <span className="font-mono font-extrabold text-slate-950">{entity.phone || 'N/A'}</span>
                </div>
              </>
            )}
          </div>

          {/* Bottom Section: Full 32mm QR code shifted upward from the bottom */}
          <div className="flex flex-col items-center justify-center shrink-0 mt-1">
            <div
              className="bg-white p-0.5 rounded-md border-[1.5px] border-[#101B35] shadow-2xs flex items-center justify-center"
              style={{
                width: '32mm',
                height: '32mm',
                maxWidth: '32mm',
                maxHeight: '32mm'
              }}
            >
              {qrDataUrl ? (
                <img
                  src={qrDataUrl}
                  alt="QR Code"
                  className="w-full h-full object-contain"
                  style={{ imageRendering: 'pixelated' }}
                />
              ) : (
                <div className="w-full h-full bg-slate-100 flex items-center justify-center text-slate-400">
                  <span className="text-[7px] font-mono font-bold">QR...</span>
                </div>
              )}
            </div>
            <span className="text-[5.5px] font-mono font-extrabold text-slate-900 mt-0.5 tracking-wider leading-none">
              {entity.displayId}
            </span>
          </div>
        </div>

        {/* 3. Card Bottom Strip */}
        <div className="bg-[#101B35] text-white px-2 py-0.5 flex items-center justify-between text-[4.8px] font-mono shrink-0">
          <span>SESSION: {entity.session || currentSession}</span>
          <span>NON-TRANSFERABLE</span>
        </div>
      </div>
    );
  };

  const handlePrint = () => {
    const printContainer = document.getElementById('bulk-id-card-print-container');
    if (!printContainer) {
      window.print();
      return;
    }

    const headElements = document.head.querySelectorAll('style, link[rel="stylesheet"]');
    let clonedStyles = '';
    headElements.forEach(el => {
      clonedStyles += el.outerHTML + '\n';
    });

    const printSpecificStyles = `
      <style>
        @page {
          size: A4 portrait;
          margin: 12mm 15mm !important;
        }
        *, *::before, *::after {
          -webkit-print-color-adjust: exact !important;
          print-color-adjust: exact !important;
          color-adjust: exact !important;
          box-sizing: border-box !important;
        }
        html, body {
          margin: 0 !important;
          padding: 0 !important;
          background: #ffffff !important;
          color: #0f172a !important;
          font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif !important;
        }
        .no-print, button, [role="button"], input, select, .no-print-element {
          display: none !important;
        }
        .id-sheet {
          width: 167mm !important;
          max-width: 167mm !important;
          margin: 0 auto !important;
          page-break-after: always !important;
          break-after: page !important;
          display: grid !important;
          grid-template-columns: repeat(3, 54mm) !important;
          grid-template-rows: repeat(3, 85.6mm) !important;
          gap: 2.5mm !important;
          justify-content: center !important;
          align-content: start !important;
          padding: 0 !important;
          box-sizing: border-box !important;
          height: auto !important;
        }
        .id-sheet:last-of-type {
          page-break-after: auto !important;
          break-after: auto !important;
        }
        .id-card-cr80 {
          width: 54mm !important;
          height: 85.6mm !important;
          min-width: 54mm !important;
          max-width: 54mm !important;
          min-height: 85.6mm !important;
          max-height: 85.6mm !important;
          box-sizing: border-box !important;
          break-inside: avoid !important;
          page-break-inside: avoid !important;
          overflow: hidden !important;
          position: relative !important;
        }
      </style>
    `;

    const fullDocumentHtml = `<!DOCTYPE html>
<html lang="${language}">
<head>
  <meta charset="utf-8">
  <title>${type === 'student' ? 'Student Bulk ID Cards' : 'Teacher & Staff Bulk ID Cards'}</title>
  ${clonedStyles}
  ${printSpecificStyles}
</head>
<body class="bg-white text-slate-900 p-0 m-0">
  <div style="width: 100%; margin: 0 auto; background: #ffffff;">
    ${printContainer.innerHTML}
  </div>
</body>
</html>`;

    try {
      const pWin = window.open('', '_blank', 'width=1050,height=900,menubar=no,toolbar=no,scrollbars=yes');
      if (pWin && !pWin.closed) {
        pWin.document.open();
        pWin.document.write(fullDocumentHtml);
        pWin.document.close();

        const execute = () => {
          try {
            pWin.focus();
            pWin.print();
          } catch (e) {
            console.warn('Popup print error:', e);
          } finally {
            setTimeout(() => {
              try { pWin.close(); } catch {}
            }, 600);
          }
        };

        if (pWin.document.readyState === 'complete') {
          setTimeout(execute, 350);
        } else {
          pWin.onload = () => setTimeout(execute, 350);
          setTimeout(execute, 800);
        }
        return;
      }
    } catch (e) {
      console.warn('Popup window open failed:', e);
    }
    window.print();
  };

  const handleDownloadHtml = () => {
    const printContainer = document.getElementById('bulk-id-card-print-container');
    if (!printContainer) return;

    const fullHtml = `<!DOCTYPE html>
<html lang="${language}">
<head>
  <meta charset="utf-8">
  <title>ID_Cards</title>
  <style>
    @page { size: A4 portrait; margin: 12mm 15mm; }
    *, *::before, *::after { -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; box-sizing: border-box; }
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif; margin: 0; padding: 0; background: #fff; }
    .id-sheet { width: 167mm; margin: 0 auto; page-break-after: always; break-after: page; display: grid; grid-template-columns: repeat(3, 54mm); grid-template-rows: repeat(3, 85.6mm); gap: 2.5mm; justify-content: center; }
    .id-sheet:last-of-type { page-break-after: auto; break-after: auto; }
    .id-card-cr80 { width: 54mm; height: 85.6mm; box-sizing: border-box; page-break-inside: avoid; break-inside: avoid; overflow: hidden; position: relative; }
  </style>
</head>
<body>
  ${printContainer.innerHTML}
</body>
</html>`;

    const blob = new Blob([fullHtml], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ID_Cards_Portrait_A4.html`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/85 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-6xl max-h-[96vh] flex flex-col border border-slate-200 overflow-hidden">
        {/* Top Control Bar */}
        <div className="px-5 py-3.5 bg-slate-900 text-white flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 shrink-0">
          <div className="flex items-center gap-3">
            <div className={`w-9 h-9 rounded-xl flex items-center justify-center text-white shadow-md ${
              type === 'student' ? 'bg-blue-600' : 'bg-indigo-600'
            }`}>
              <IdCard className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-white flex items-center gap-2">
                {type === 'student' ? 'Bulk Student ID Card Generator' : 'Bulk Faculty & Staff ID Card Generator'}
                <span className="text-xs px-2 py-0.5 rounded-full bg-blue-500/20 text-blue-300 border border-blue-500/30 font-medium">
                  CR80 Portrait (54 × 85.6 mm)
                </span>
              </h2>
              <p className="text-xs text-slate-400">
                Safe portrait layout with untouched header and lifted QR code
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              onClick={handlePrint}
              disabled={selectedEntities.length === 0 || isGeneratingQr}
              className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-bold rounded-lg shadow-md flex items-center gap-2 transition"
            >
              <Printer className="w-4 h-4" />
              Print / Save PDF ({selectedEntities.length} Cards • {sheets.length} Pages)
            </button>

            <button
              onClick={handleDownloadHtml}
              disabled={selectedEntities.length === 0}
              className="px-3.5 py-2 bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-white text-xs font-semibold rounded-lg border border-slate-700 flex items-center gap-1.5 transition"
            >
              <Download className="w-3.5 h-3.5 text-amber-400" />
              Download HTML
            </button>

            <button
              onClick={onClose}
              className="p-2 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Filter Bar */}
        <div className="px-5 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 text-xs shrink-0">
          <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-[280px]">
            {type === 'student' ? (
              <>
                <div className="flex items-center gap-1.5">
                  <span className="font-bold text-slate-700">Class:</span>
                  <select
                    value={selectedClassId}
                    onChange={(e) => setSelectedClassId(e.target.value)}
                    className="px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white text-slate-800 font-semibold"
                  >
                    <option value="all">All Classes ({db.students?.length || 0})</option>
                    {(db.classes || []).map(c => {
                      const count = (db.students || []).filter(s => isClassMatch(s.classId, c.id)).length;
                      return (
                        <option key={c.id} value={c.id}>
                          {c.nameEn} ({count})
                        </option>
                      );
                    })}
                  </select>
                </div>

                <div className="flex items-center gap-1.5">
                  <span className="font-bold text-slate-700">Section:</span>
                  <select
                    value={selectedSectionId}
                    onChange={(e) => setSelectedSectionId(e.target.value)}
                    className="px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white text-slate-800"
                  >
                    <option value="all">All Sections</option>
                    {(db.sections || [])
                      .filter(s => selectedClassId === 'all' || isClassMatch(s.classId, selectedClassId))
                      .map(s => (
                        <option key={s.id} value={s.id}>{s.name}</option>
                      ))}
                  </select>
                </div>

                <div className="flex items-center gap-1.5">
                  <span className="font-bold text-slate-700">Shift:</span>
                  <select
                    value={selectedShift}
                    onChange={(e) => setSelectedShift(e.target.value)}
                    className="px-2 py-1.5 border border-slate-300 rounded-lg bg-white text-slate-800"
                  >
                    <option value="all">All Shifts</option>
                    <option value="Morning">Morning</option>
                    <option value="Day">Day</option>
                  </select>
                </div>
              </>
            ) : (
              <>
                <div className="flex items-center gap-1.5">
                  <span className="font-bold text-slate-700">Category:</span>
                  <select
                    value={facultyMemberType}
                    onChange={(e) => setFacultyMemberType(e.target.value as any)}
                    className="px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white text-slate-800 font-semibold"
                  >
                    <option value="all">All Faculty & Staff</option>
                    <option value="teacher">Teaching Faculty</option>
                    <option value="staff">Office Staff</option>
                  </select>
                </div>
              </>
            )}

            <div className="relative min-w-[180px]">
              <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search name, ID, phone..."
                className="w-full pl-8 pr-2.5 py-1.5 border border-slate-300 rounded-lg text-xs bg-white"
              />
            </div>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={handleToggleSelectAll}
              className="flex items-center gap-1.5 text-blue-700 font-bold hover:underline"
            >
              {selectedIds.size === filteredEntities.length ? (
                <CheckSquare className="w-4 h-4 text-blue-600" />
              ) : (
                <Square className="w-4 h-4 text-slate-400" />
              )}
              <span>
                {selectedIds.size === filteredEntities.length ? 'Deselect All' : 'Select All'} ({filteredEntities.length})
              </span>
            </button>

            <label className="flex items-center gap-1.5 cursor-pointer text-slate-600 font-medium select-none">
              <input
                type="checkbox"
                checked={showCuttingGuides}
                onChange={(e) => setShowCuttingGuides(e.target.checked)}
                className="rounded border-slate-300 text-blue-600 focus:ring-blue-500 w-3.5 h-3.5"
              />
              <Scissors className="w-3 h-3 text-slate-400" />
              <span>Dashed Cutting Lines</span>
            </label>
          </div>
        </div>

        {/* Sheet Pagination Navigation Bar */}
        {sheets.length > 1 && (
          <div className="px-5 py-2 bg-blue-50/70 border-b border-blue-100 flex items-center justify-between text-xs text-blue-900 shrink-0">
            <div className="flex items-center gap-2">
              <span className="font-bold">Page Navigation:</span>
              <span>
                Sheet <strong>{viewSheetIndex + 1}</strong> of <strong>{sheets.length}</strong>
              </span>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setViewSheetIndex(prev => Math.max(0, prev - 1))}
                disabled={viewSheetIndex === 0}
                className="p-1 rounded bg-white border border-blue-200 text-blue-800 disabled:opacity-30 hover:bg-blue-100 transition"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <div className="flex items-center gap-1 px-1">
                {sheets.map((_, sIdx) => (
                  <button
                    key={sIdx}
                    type="button"
                    onClick={() => setViewSheetIndex(sIdx)}
                    className={`w-6 h-6 rounded text-[11px] font-bold font-mono transition ${
                      viewSheetIndex === sIdx
                        ? 'bg-blue-600 text-white shadow-2xs'
                        : 'bg-white border border-blue-200 text-blue-800 hover:bg-blue-100'
                    }`}
                  >
                    {sIdx + 1}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => setViewSheetIndex(prev => Math.min(sheets.length - 1, prev + 1))}
                disabled={viewSheetIndex === sheets.length - 1}
                className="p-1 rounded bg-white border border-blue-200 text-blue-800 disabled:opacity-30 hover:bg-blue-100 transition"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* Printable Sheets Preview Body */}
        <div className="flex-1 overflow-auto p-4 sm:p-6 bg-slate-200/70 flex justify-center items-start">
          {selectedEntities.length === 0 ? (
            <div className="bg-white rounded-2xl p-12 text-center max-w-md w-full shadow-md border border-slate-200 my-auto">
              <IdCard className="w-12 h-12 text-slate-300 mx-auto mb-3" />
              <h3 className="text-base font-bold text-slate-800">No ID Cards Selected</h3>
              <p className="text-xs text-slate-500 mt-1 mb-4">
                Please select students or adjust filters to preview.
              </p>
            </div>
          ) : (
            <div className="flex flex-col items-center gap-8 w-full">
              <div id="bulk-id-card-print-container" className="w-full flex flex-col items-center gap-8">
                {sheets.map((sheetCards, sheetIdx) => (
                  <div
                    key={`sheet-${sheetIdx}`}
                    className={`id-sheet bg-white shadow-xl transition-all duration-200 relative ${
                      sheets.length > 1 && viewSheetIndex !== sheetIdx ? 'opacity-90' : 'ring-2 ring-blue-500/30'
                    }`}
                    style={{
                      width: '167mm',
                      boxSizing: 'border-box',
                      display: 'grid',
                      gridTemplateColumns: 'repeat(3, 54mm)',
                      gridTemplateRows: 'repeat(3, 85.6mm)',
                      gap: '2.5mm',
                      justifyContent: 'center',
                      alignContent: 'start',
                      padding: '0',
                      background: '#ffffff'
                    }}
                  >
                    <div className="no-print absolute -top-5 left-0 text-[10px] font-bold text-slate-500 tracking-wider uppercase flex items-center gap-2">
                      <span>A4 Sheet {sheetIdx + 1} of {sheets.length} ({sheetCards.length} Cards)</span>
                    </div>

                    {sheetCards.map(entity => renderSingleIdCard(entity))}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Modal Bottom Status Bar */}
        <div className="px-5 py-3 bg-white border-t border-slate-200 flex flex-wrap items-center justify-between text-xs text-slate-600 shrink-0">
          <div className="flex items-center gap-4">
            <span>Selected: <strong className="text-slate-900">{selectedEntities.length}</strong></span>
            <span>Card Standard: <strong className="text-blue-900">CR80 Portrait (54 × 85.6 mm)</strong></span>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={onClose}
              className="px-4 py-1.5 rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-50 transition font-semibold"
            >
              Close
            </button>
            <button
              onClick={handlePrint}
              disabled={selectedEntities.length === 0 || isGeneratingQr}
              className="px-5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-bold shadow-xs transition flex items-center gap-1.5"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print {selectedEntities.length} Cards</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
