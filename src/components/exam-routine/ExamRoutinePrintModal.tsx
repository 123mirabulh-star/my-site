import React, { useState } from 'react';
import {
  X,
  Printer,
  Download,
  Scissors,
  Check,
  Calendar,
  Layers,
  Building,
  Sparkles,
  FileText,
  Clock,
  Maximize2
} from 'lucide-react';
import { ExamRoutine, SchoolSettings } from '../../types';
import { useLanguage } from '../../context/LanguageContext';
import { formatNumber } from '../../services/i18n';

interface ExamRoutinePrintModalProps {
  routine: ExamRoutine;
  schoolSettings: SchoolSettings;
  onClose: () => void;
}

export const ExamRoutinePrintModal: React.FC<ExamRoutinePrintModalProps> = ({
  routine,
  schoolSettings,
  onClose
}) => {
  const { language } = useLanguage();
  // Layout mode: 'landscape-dual' (2-in-1 with cutting line) or 'portrait-single' (1 copy per page)
  const [layoutMode, setLayoutMode] = useState<'landscape-dual' | 'portrait-single'>('landscape-dual');
  const [includeInstructions, setIncludeInstructions] = useState(true);

  // Sorting items by sort_order or date
  const sortedItems = [...(routine.items || [])].sort((a, b) => {
    const orderA = a.sort_order ?? a.sortOrder ?? 0;
    const orderB = b.sort_order ?? b.sortOrder ?? 0;
    if (orderA !== orderB) return orderA - orderB;
    return (a.exam_date || a.examDate || '').localeCompare(b.exam_date || b.examDate || '');
  });

  const formatDateDisplay = (dateStr?: string) => {
    if (!dateStr) return 'TBA';
    try {
      const parts = dateStr.split('-');
      if (parts.length === 3) {
        const d = new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10));
        return d.toLocaleDateString(language === 'bn' ? 'bn-BD' : 'en-GB', {
          day: '2-digit',
          month: 'short',
          year: 'numeric'
        });
      }
      return dateStr;
    } catch {
      return dateStr;
    }
  };

  const examName = routine.exam_name || routine.examName || 'Examination';
  const className = routine.class_name || routine.className || 'General';
  const section = routine.section || 'All Sections';
  const session = routine.session || '2026';

  /**
   * Generates printable document with exact @page styles and triggers print
   */
  const handlePrint = () => {
    const isLandscape = layoutMode === 'landscape-dual';
    const printDoc = document.getElementById('printable-routine-content');
    if (!printDoc) {
      window.print();
      return;
    }

    const headElements = document.head.querySelectorAll('style, link[rel="stylesheet"]');
    let clonedStyles = '';
    headElements.forEach(el => {
      clonedStyles += el.outerHTML + '\n';
    });

    const printStyles = `
      <style>
        @page {
          size: ${isLandscape ? 'A4 landscape' : 'A4 portrait'};
          margin: ${isLandscape ? '8mm' : '10mm'};
        }
        *, *::before, *::after {
          -webkit-print-color-adjust: exact !important;
          print-color-adjust: exact !important;
          color-adjust: exact !important;
          box-sizing: border-box;
        }
        html, body {
          margin: 0 !important;
          padding: 0 !important;
          background: #ffffff !important;
          color: #0f172a !important;
          font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
        }
        .no-print, button, [role="button"], input, select {
          display: none !important;
        }
        .print-canvas {
          width: 100% !important;
          max-width: 100% !important;
          margin: 0 auto !important;
          background: #ffffff !important;
        }
        .dual-container {
          display: flex !important;
          flex-direction: row !important;
          width: 100% !important;
          min-height: 100% !important;
          page-break-inside: avoid !important;
        }
        .dual-column {
          width: 50% !important;
          flex: 0 0 50% !important;
          padding: 8px 14px !important;
          box-sizing: border-box !important;
        }
        .cut-line-divider {
          position: relative !important;
          border-right: 1.5px dashed #9ca3af !important;
        }
        .cut-badge {
          display: flex !important;
          align-items: center !important;
          justify-content: center !important;
        }
        table {
          width: 100% !important;
          border-collapse: collapse !important;
        }
        th, td {
          border: 1px solid #cbd5e1 !important;
          padding: 4px 6px !important;
          font-size: 11px !important;
        }
        th {
          background-color: #f1f5f9 !important;
          color: #0f172a !important;
          font-weight: 700 !important;
        }
        .single-column {
          width: 100% !important;
          padding: 16px 20px !important;
        }
        .single-column th, .single-column td {
          padding: 8px 10px !important;
          font-size: 13px !important;
        }
      </style>
    `;

    const fullHtml = `<!DOCTYPE html>
<html lang="${language}">
<head>
  <meta charset="utf-8">
  <title>${examName} - ${className} Exam Routine (${session})</title>
  ${clonedStyles}
  ${printStyles}
</head>
<body class="bg-white text-slate-900 p-0 m-0">
  <div class="print-canvas">
    ${printDoc.outerHTML}
  </div>
</body>
</html>`;

    // Attempt isolated popup print
    try {
      const pWin = window.open('', '_blank', 'width=1100,height=850,menubar=no,toolbar=no,scrollbars=yes');
      if (pWin && !pWin.closed) {
        pWin.document.open();
        pWin.document.write(fullHtml);
        pWin.document.close();

        const trigger = () => {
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
          setTimeout(trigger, 400);
        } else {
          pWin.onload = () => setTimeout(trigger, 400);
          setTimeout(trigger, 900);
        }
        return;
      }
    } catch (e) {
      console.warn('Popup open failed, fallback to iframe:', e);
    }

    // Hidden iframe print fallback
    try {
      const iframe = document.createElement('iframe');
      iframe.style.position = 'fixed';
      iframe.style.right = '0';
      iframe.style.bottom = '0';
      iframe.style.width = '0';
      iframe.style.height = '0';
      iframe.style.border = '0';
      document.body.appendChild(iframe);

      const iDoc = iframe.contentWindow?.document;
      if (iDoc) {
        iDoc.open();
        iDoc.write(fullHtml);
        iDoc.close();
        setTimeout(() => {
          try {
            iframe.contentWindow?.focus();
            iframe.contentWindow?.print();
          } catch {
            window.print();
          } finally {
            setTimeout(() => {
              try { document.body.removeChild(iframe); } catch {}
            }, 3000);
          }
        }, 500);
        return;
      }
    } catch {}

    window.print();
  };

  /**
   * Download HTML/PDF printable file
   */
  const handleDownload = () => {
    const isLandscape = layoutMode === 'landscape-dual';
    const printDoc = document.getElementById('printable-routine-content');
    if (!printDoc) return;

    const fullHtml = `<!DOCTYPE html>
<html lang="${language}">
<head>
  <meta charset="utf-8">
  <title>${examName} - ${className} Exam Routine (${session})</title>
  <style>
    @page { size: ${isLandscape ? 'A4 landscape' : 'A4 portrait'}; margin: 8mm; }
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif; margin: 0; padding: 12px; color: #1e293b; }
    table { width: 100%; border-collapse: collapse; margin-top: 10px; }
    th, td { border: 1px solid #94a3b8; padding: 6px 8px; text-align: left; font-size: 12px; }
    th { background: #f1f5f9; font-weight: bold; }
    .header { text-align: center; border-bottom: 2px solid #0f172a; padding-bottom: 8px; margin-bottom: 12px; }
    .cut-line { border-right: 1.5px dashed #9ca3af; }
  </style>
</head>
<body>
  ${printDoc.outerHTML}
</body>
</html>`;

    const blob = new Blob([fullHtml], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Exam_Routine_${className.replace(/\s+/g, '_')}_${session}_${layoutMode}.html`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  /**
   * Helper component rendering a single official routine sheet
   */
  const renderRoutineSheet = (isCompact: boolean = false, copyLabel?: string) => (
    <div className={`flex flex-col h-full bg-white ${isCompact ? 'text-[11px]' : 'text-xs'}`}>
      {/* Top Banner / Copy Label */}
      <div className="flex items-center justify-between text-[10px] text-gray-500 font-medium mb-1 border-b border-gray-100 pb-1">
        <span>Session: <strong className="text-gray-800">{formatNumber(session, language)}</strong></span>
        {copyLabel && (
          <span className="px-2 py-0.5 bg-gray-100 text-gray-700 rounded font-semibold uppercase tracking-wider text-[9px]">
            {copyLabel}
          </span>
        )}
        <span>EIIN: <strong className="text-gray-800">{schoolSettings.eiin || 'N/A'}</strong></span>
      </div>

      {/* Institutional Header */}
      <div className="text-center py-1.5 border-b-2 border-slate-900 mb-2">
        <div className="flex items-center justify-center gap-2 mb-1">
          {schoolSettings.logoUrl ? (
            <img
              src={schoolSettings.logoUrl}
              alt="Logo"
              className="w-10 h-10 object-contain shrink-0"
              onError={(e) => { (e.target as HTMLElement).style.display = 'none'; }}
            />
          ) : (
            <div className="w-8 h-8 rounded-full bg-slate-800 text-white flex items-center justify-center font-bold text-xs shrink-0">
              <Building className="w-4 h-4" />
            </div>
          )}
          <div>
            <h1 className="font-extrabold text-slate-900 tracking-tight leading-tight text-sm sm:text-base uppercase">
              {schoolSettings.nameEn || 'Institution Name'}
            </h1>
            {schoolSettings.nameBn && (
              <p className="text-[11px] font-medium text-slate-700 -mt-0.5">
                {schoolSettings.nameBn}
              </p>
            )}
          </div>
        </div>

        <p className="text-[10px] text-gray-600">
          {schoolSettings.address ? `${schoolSettings.address} | ` : ''}
          {schoolSettings.boardName || 'Dhaka Education Board'}
        </p>

        {/* Title badge */}
        <div className="mt-1.5 inline-block bg-slate-900 text-white px-3 py-0.5 rounded-sm font-bold text-xs uppercase tracking-wide">
          {examName} - {formatNumber(session, language)}
        </div>

        <div className="mt-1 flex items-center justify-center gap-4 text-[11px] font-semibold text-slate-800">
          <span>Class: <strong className="text-blue-900">{className}</strong></span>
          {section && section !== 'All Sections' && (
            <span>Section: <strong className="text-blue-900">{section}</strong></span>
          )}
          <span>Total Subjects: <strong>{formatNumber(sortedItems.length, language)}</strong></span>
        </div>
      </div>

      {/* Routine Schedule Table */}
      <div className="flex-1 overflow-hidden">
        <table className="w-full border-collapse border border-slate-300 text-left">
          <thead>
            <tr className="bg-slate-100 text-slate-900 border-b border-slate-300 text-[10px] uppercase font-bold">
              <th className="border border-slate-300 py-1.5 px-2 text-center w-8">#</th>
              <th className="border border-slate-300 py-1.5 px-2 w-24">Date</th>
              <th className="border border-slate-300 py-1.5 px-2 w-20">Day</th>
              <th className="border border-slate-300 py-1.5 px-2">Subject Name</th>
              <th className="border border-slate-300 py-1.5 px-2 w-28 text-center">Time Slot</th>
              <th className="border border-slate-300 py-1.5 px-2 w-20 text-center">Room/Hall</th>
            </tr>
          </thead>
          <tbody>
            {sortedItems.length === 0 ? (
              <tr>
                <td colSpan={6} className="text-center py-4 text-gray-500 italic">
                  No examination schedule items recorded yet.
                </td>
              </tr>
            ) : (
              sortedItems.map((item, idx) => (
                <tr
                  key={item.id || idx}
                  className={idx % 2 === 0 ? 'bg-white' : 'bg-slate-50/60'}
                >
                  <td className="border border-slate-300 py-1 px-1.5 text-center font-mono font-medium text-slate-500">
                    {formatNumber(idx + 1, language)}
                  </td>
                  <td className="border border-slate-300 py-1 px-2 font-semibold text-slate-800 whitespace-nowrap">
                    {formatDateDisplay(item.exam_date || item.examDate)}
                  </td>
                  <td className="border border-slate-300 py-1 px-2 text-slate-700 whitespace-nowrap">
                    {item.exam_day || item.examDay || '—'}
                  </td>
                  <td className="border border-slate-300 py-1 px-2 font-bold text-slate-900">
                    {item.subject_name || item.subjectName}
                  </td>
                  <td className="border border-slate-300 py-1 px-2 text-center text-slate-700 font-medium whitespace-nowrap font-mono text-[10px]">
                    {item.start_time || item.startTime || '10:00 AM'} - {item.end_time || item.endTime || '01:00 PM'}
                  </td>
                  <td className="border border-slate-300 py-1 px-2 text-center font-medium text-slate-600 whitespace-nowrap">
                    {item.room_number || item.roomNumber || 'Assigned Hall'}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Instructions if toggled */}
      {includeInstructions && (
        <div className="mt-2 p-1.5 bg-gray-50 border border-gray-200 rounded text-[9.5px] text-gray-600 leading-tight">
          <p className="font-bold text-gray-800 mb-0.5">Special Instructions for Candidates:</p>
          <ul className="list-disc pl-3.5 space-y-0.5">
            <li>Examinees must enter the exam hall at least 15 minutes before the scheduled time.</li>
            <li>Admit card and student identity card must be displayed on the exam desk at all times.</li>
            <li>Mobile phones, smart watches, and unauthorized electronic devices are strictly prohibited.</li>
          </ul>
        </div>
      )}

      {/* Official Signatures Footer */}
      <div className="mt-3 pt-2 flex items-end justify-between border-t border-slate-200 text-[10px] text-slate-700 shrink-0">
        <div
          className="text-center flex flex-col justify-end items-center"
          style={{ height: '45px', maxHeight: '45px', boxSizing: 'border-box', overflow: 'hidden' }}
        >
          <div className="w-28 sm:w-32 border-t border-slate-400 pt-1">
            <p className="font-semibold text-slate-800 text-[10px] leading-tight">Exam Controller</p>
            <p className="text-[9px] text-gray-500 leading-tight">Academic Committee</p>
          </div>
        </div>

        <div
          className="text-center text-[9px] text-gray-400 flex flex-col justify-end pb-0.5"
          style={{ height: '45px', maxHeight: '45px', boxSizing: 'border-box', overflow: 'hidden' }}
        >
          <p>Official Institutional Seal</p>
          <p>Date: {new Date().toLocaleDateString('en-GB')}</p>
        </div>

        <div
          className="text-center flex flex-col justify-end items-center"
          style={{ height: '45px', maxHeight: '45px', boxSizing: 'border-box', overflow: 'hidden' }}
        >
          <div className="w-36 sm:w-40 border-t border-slate-500 pt-1">
            <p className="font-semibold text-slate-800 text-[10px] leading-tight">
              Institution Head / Headmaster
            </p>
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/80 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-6xl max-h-[96vh] flex flex-col border border-slate-200 overflow-hidden">
        {/* Modal Top Control Bar */}
        <div className="px-5 py-3.5 bg-slate-900 text-white flex flex-wrap items-center justify-between gap-3 border-b border-slate-800">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-blue-600 flex items-center justify-center text-white shadow-md">
              <Printer className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-white flex items-center gap-2">
                Print Examination Routine
                <span className="text-xs px-2 py-0.5 rounded-full bg-blue-500/20 text-blue-300 border border-blue-500/30 font-medium">
                  {session}
                </span>
              </h2>
              <p className="text-xs text-slate-400">
                {examName} &bull; {className} ({section})
              </p>
            </div>
          </div>

          {/* Action buttons */}
          <div className="flex items-center gap-2 flex-wrap">
            {/* Layout Mode Selector */}
            <div className="bg-slate-800 p-1 rounded-lg border border-slate-700 flex items-center gap-1 text-xs">
              <button
                type="button"
                onClick={() => setLayoutMode('landscape-dual')}
                className={`px-3 py-1.5 rounded-md font-medium transition flex items-center gap-1.5 ${
                  layoutMode === 'landscape-dual'
                    ? 'bg-blue-600 text-white shadow-xs font-semibold'
                    : 'text-slate-300 hover:text-white hover:bg-slate-700'
                }`}
                title="Print 2 exact institutional copies side-by-side on 1 A4 Landscape sheet with cutting line"
              >
                <Scissors className="w-3.5 h-3.5 text-amber-400" />
                Dual 2-in-1 Landscape (Cut Line)
              </button>
              <button
                type="button"
                onClick={() => setLayoutMode('portrait-single')}
                className={`px-3 py-1.5 rounded-md font-medium transition flex items-center gap-1.5 ${
                  layoutMode === 'portrait-single'
                    ? 'bg-blue-600 text-white shadow-xs font-semibold'
                    : 'text-slate-300 hover:text-white hover:bg-slate-700'
                }`}
                title="Standard full-page portrait copy"
              >
                <FileText className="w-3.5 h-3.5 text-blue-400" />
                Standard Portrait (1 Copy)
              </button>
            </div>

            {/* Print Trigger */}
            <button
              onClick={handlePrint}
              className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold rounded-lg shadow flex items-center gap-2 transition hover:scale-[1.02] active:scale-95"
            >
              <Printer className="w-4 h-4" />
              Print Routine
            </button>

            {/* Download PDF/HTML */}
            <button
              onClick={handleDownload}
              className="px-3.5 py-2 bg-slate-800 hover:bg-slate-700 text-white text-xs font-semibold rounded-lg border border-slate-700 flex items-center gap-1.5 transition"
              title="Download print-ready offline schedule document"
            >
              <Download className="w-3.5 h-3.5 text-amber-400" />
              Download PDF / HTML
            </button>

            {/* Close */}
            <button
              onClick={onClose}
              className="p-2 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Modal Sub-bar: Options & Visual Notice */}
        <div className="px-5 py-2 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between text-xs text-gray-600">
          <div className="flex items-center gap-4">
            <span className="font-semibold text-gray-700">Preview Mode:</span>
            <span className="px-2 py-0.5 rounded bg-blue-100 text-blue-800 font-medium">
              {layoutMode === 'landscape-dual' ? 'A4 Landscape (2 Identical Copies / Sheet)' : 'A4 Portrait (Full Page)'}
            </span>
            <label className="flex items-center gap-1.5 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={includeInstructions}
                onChange={(e) => setIncludeInstructions(e.target.checked)}
                className="rounded border-gray-300 text-blue-600 focus:ring-blue-500 w-3.5 h-3.5"
              />
              <span>Include Student Exam Instructions</span>
            </label>
          </div>

          {layoutMode === 'landscape-dual' && (
            <div className="text-amber-800 bg-amber-50 border border-amber-200 px-2.5 py-0.5 rounded flex items-center gap-1 text-[11px] font-medium">
              <Scissors className="w-3 h-3 text-amber-600" />
              <span>Center Dashed Line with Scissor Markers Guides Post-Print Cutting</span>
            </div>
          )}
        </div>

        {/* Scrollable Document Preview Body */}
        <div className="flex-1 overflow-auto p-4 sm:p-6 bg-slate-200/70 flex justify-center items-start">
          <div
            id="printable-routine-content"
            className={`bg-white shadow-xl rounded-sm transition-all duration-200 overflow-hidden ${
              layoutMode === 'landscape-dual'
                ? 'w-full max-w-[1050px] min-h-[580px] p-2.5 sm:p-4'
                : 'w-full max-w-[760px] min-h-[750px] p-6 sm:p-8'
            }`}
          >
            {layoutMode === 'landscape-dual' ? (
              /* DUAL COPY LANDSCAPE LAYOUT WITH CUTTING GUIDES */
              <div className="dual-container flex flex-row w-full divide-x divide-transparent relative">
                {/* Left Copy (Student / Guardian Copy) */}
                <div className="dual-column w-1/2 pr-3 sm:pr-4 relative cut-line-divider border-r-[1.5px] border-dashed border-gray-400">
                  {/* Scissors cut badges along the center line */}
                  <div className="cut-badge absolute -right-3 top-2 bg-white text-gray-500 rounded-full p-0.5 shadow-xs border border-gray-300 z-10 flex items-center justify-center">
                    <Scissors className="w-3.5 h-3.5 text-gray-600 rotate-90" />
                  </div>
                  <div className="cut-badge absolute -right-3 top-1/2 -translate-y-1/2 bg-white text-gray-500 rounded-full p-0.5 shadow-xs border border-gray-300 z-10 flex items-center justify-center">
                    <span className="text-[10px] font-mono text-gray-600 font-bold">✂</span>
                  </div>
                  <div className="cut-badge absolute -right-3 bottom-2 bg-white text-gray-500 rounded-full p-0.5 shadow-xs border border-gray-300 z-10 flex items-center justify-center">
                    <Scissors className="w-3.5 h-3.5 text-gray-600 rotate-90" />
                  </div>

                  {renderRoutineSheet(true, 'Student Copy')}
                </div>

                {/* Right Copy (Office / Guardian Copy) */}
                <div className="dual-column w-1/2 pl-3 sm:pl-4">
                  {renderRoutineSheet(true, 'Office / Guardian Copy')}
                </div>
              </div>
            ) : (
              /* STANDARD PORTRAIT LAYOUT */
              <div className="single-column w-full">
                {renderRoutineSheet(false, 'Official Routine')}
              </div>
            )}
          </div>
        </div>

        {/* Modal Bottom Bar */}
        <div className="px-5 py-3 bg-white border-t border-slate-200 flex items-center justify-between text-xs text-gray-500">
          <div>
            <span>Format: <strong>{layoutMode === 'landscape-dual' ? '2-in-1 Eco Landscape' : 'Full Page Portrait'}</strong></span>
            <span className="mx-2">&bull;</span>
            <span>Target Paper: <strong>A4 Standard Sheet (80 GSM)</strong></span>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={onClose}
              className="px-4 py-1.5 rounded-lg border border-gray-300 text-gray-700 hover:bg-gray-50 transition"
            >
              Close Preview
            </button>
            <button
              onClick={handlePrint}
              className="px-4 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold shadow-xs transition flex items-center gap-1.5"
            >
              <Printer className="w-3.5 h-3.5" />
              Print Now
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
