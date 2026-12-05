import React, { useState, useEffect, useMemo } from 'react';
import {
  Calendar,
  Search,
  Filter,
  Printer,
  Scissors,
  Clock,
  Download,
  BookOpen,
  Building,
  CheckCircle2,
  FileText,
  ChevronRight,
  Sparkles
} from 'lucide-react';
import { ExamRoutine, SchoolSettings } from '../../types';
import { AppDatabase } from '../../services/storage';
import { useLanguage } from '../../context/LanguageContext';
import { formatNumber } from '../../services/i18n';
import { ExamRoutinePrintModal } from '../exam-routine/ExamRoutinePrintModal';

interface PublicExamRoutineSectionProps {
  db: AppDatabase;
  title?: string;
  subtitle?: string;
  embedded?: boolean;
}

export const PublicExamRoutineSection: React.FC<PublicExamRoutineSectionProps> = ({
  db,
  title,
  subtitle,
  embedded = false
}) => {
  const { language } = useLanguage();
  const [selectedClass, setSelectedClass] = useState<string>('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [activePrintRoutine, setActivePrintRoutine] = useState<ExamRoutine | null>(null);
  const [routines, setRoutines] = useState<ExamRoutine[]>(() => {
    return Array.isArray(db.examRoutines) ? db.examRoutines : [];
  });

  // Fetch published routines from backend API to get real-time database state
  useEffect(() => {
    fetch('/api/exam-routines?published_only=true')
      .then(res => res.json())
      .then(data => {
        if (data && data.success && Array.isArray(data.routines)) {
          setRoutines(data.routines);
        }
      })
      .catch(() => {});
  }, [db.examRoutines]);

  // Strictly filter only published routines
  const publishedRoutines = useMemo(() => {
    return routines.filter(r => (r.is_published ?? r.isPublished ?? true));
  }, [routines]);

  // Available classes among published routines
  const availableClasses = useMemo(() => {
    const set = new Set<string>();
    publishedRoutines.forEach(r => {
      const c = r.class_name || r.className;
      if (c) set.add(c);
    });
    return Array.from(set).sort();
  }, [publishedRoutines]);

  // Filtered routines based on user selection
  const filteredRoutines = useMemo(() => {
    return publishedRoutines.filter(r => {
      const cName = r.class_name || r.className || '';
      if (selectedClass !== 'all' && cName !== selectedClass) {
        return false;
      }
      if (searchTerm.trim()) {
        const query = searchTerm.toLowerCase();
        const eName = (r.exam_name || r.examName || '').toLowerCase();
        const hasSub = (r.items || []).some(it =>
          (it.subject_name || it.subjectName || '').toLowerCase().includes(query)
        );
        if (!eName.includes(query) && !cName.toLowerCase().includes(query) && !hasSub) {
          return false;
        }
      }
      return true;
    });
  }, [publishedRoutines, selectedClass, searchTerm]);

  return (
    <div className={`space-y-6 ${embedded ? '' : 'py-8'}`}>
      {/* Header if not embedded */}
      {!embedded && (
        <div className="text-center max-w-2xl mx-auto space-y-2">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-blue-100 text-blue-800 text-xs font-bold uppercase tracking-wider">
            <Calendar className="w-3.5 h-3.5" />
            <span>{language === 'bn' ? 'পরীক্ষার সময়সূচি' : 'Examination Schedule'}</span>
          </div>
          <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
            {title || (language === 'bn' ? 'প্রাতিষ্ঠানিক পরীক্ষার রুটিন' : 'Official Examination Routines')}
          </h2>
          <p className="text-sm text-slate-600">
            {subtitle || (language === 'bn'
              ? 'শিক্ষার্থী ও অভিভাবকদের জন্য সকল শ্রেণির প্রকাশিত পরীক্ষার পূর্ণাঙ্গ রুটিন ও ২-ইন-১ প্রিন্ট সুবিধা।'
              : 'Students and guardians can view scheduled exam dates, subjects, timings, and download print-ready 2-in-1 timetables.')}
          </p>
        </div>
      )}

      {/* Filter & Search Bar */}
      <div className="bg-white p-4 rounded-2xl shadow-xs border border-slate-200 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[260px]">
          {/* Class Filter Tabs */}
          <button
            type="button"
            onClick={() => setSelectedClass('all')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
              selectedClass === 'all'
                ? 'bg-blue-600 text-white shadow-xs'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            {language === 'bn' ? 'সকল শ্রেণি' : 'All Classes'}
          </button>

          {availableClasses.map(clsName => (
            <button
              key={clsName}
              type="button"
              onClick={() => setSelectedClass(clsName)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                selectedClass === clsName
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {clsName}
            </button>
          ))}
        </div>

        {/* Search */}
        <div className="relative min-w-[200px]">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder={language === 'bn' ? 'বিষয় বা পরীক্ষা অনুসন্ধান...' : 'Search exam, subject...'}
            className="w-full pl-9 pr-3 py-1.5 border border-slate-300 rounded-lg text-xs bg-slate-50 focus:bg-white focus:ring-2 focus:ring-blue-500"
          />
        </div>
      </div>

      {/* Routine Cards Grid */}
      {filteredRoutines.length === 0 ? (
        <div className="bg-white rounded-2xl p-8 text-center border border-slate-200 shadow-xs">
          <Calendar className="w-10 h-10 text-slate-400 mx-auto mb-2" />
          <h4 className="text-sm font-bold text-slate-800">
            {language === 'bn' ? 'কোনো প্রকাশিত পরীক্ষার রুটিন পাওয়া যায়নি' : 'No Published Examination Routines Found'}
          </h4>
          <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
            {language === 'bn'
              ? 'এই মুহূর্তে নির্বাচিত শ্রেণির কোনো রুটিন প্রকাশিত নেই। অনুগ্রহ করে পরবর্তীতে আবার দেখুন।'
              : 'There are currently no active published examination schedules for this class filter.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {filteredRoutines.map(routine => {
            const sortedItems = [...(routine.items || [])].sort((a, b) => {
              const orderA = a.sort_order ?? a.sortOrder ?? 0;
              const orderB = b.sort_order ?? b.sortOrder ?? 0;
              if (orderA !== orderB) return orderA - orderB;
              return (a.exam_date || a.examDate || '').localeCompare(b.exam_date || b.examDate || '');
            });

            const firstDate = sortedItems[0]?.exam_date || sortedItems[0]?.examDate;
            const lastDate = sortedItems[sortedItems.length - 1]?.exam_date || sortedItems[sortedItems.length - 1]?.examDate;

            return (
              <div
                key={routine.id}
                className="bg-white rounded-2xl border border-slate-200 shadow-xs hover:shadow-md transition flex flex-col overflow-hidden"
              >
                {/* Header */}
                <div className="p-4 sm:p-5 bg-gradient-to-r from-slate-50 to-white border-b border-slate-100 flex items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-1.5 flex-wrap mb-1">
                      <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-blue-100 text-blue-800 border border-blue-200">
                        {routine.class_name || routine.className}
                      </span>
                      {routine.section && routine.section !== 'All Sections' && (
                        <span className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-slate-100 text-slate-700">
                          {routine.section}
                        </span>
                      )}
                      <span className="px-2 py-0.5 rounded-full text-[11px] font-mono bg-emerald-50 text-emerald-800 border border-emerald-200 font-semibold">
                        Session: {formatNumber(routine.session, language)}
                      </span>
                    </div>

                    <h3 className="text-base font-extrabold text-slate-900 tracking-tight">
                      {routine.exam_name || routine.examName}
                    </h3>

                    {firstDate && (
                      <p className="text-xs text-slate-500 flex items-center gap-1.5 mt-1">
                        <Clock className="w-3.5 h-3.5 text-blue-500" />
                        <span>
                          {language === 'bn' ? 'তারিখ:' : 'Dates:'} <strong>{firstDate}</strong> {lastDate && lastDate !== firstDate ? `to ${lastDate}` : ''}
                        </span>
                      </p>
                    )}
                  </div>

                  <div className="shrink-0">
                    <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 flex items-center gap-1">
                      <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                      <span>{language === 'bn' ? 'প্রকাশিত' : 'Official'}</span>
                    </span>
                  </div>
                </div>

                {/* Subject List */}
                <div className="p-4 flex-1">
                  <p className="text-[11px] font-semibold text-slate-600 mb-2 uppercase tracking-wide">
                    {language === 'bn' ? 'পরীক্ষার বিষয় ও সময়সূচি:' : 'Scheduled Exam Papers:'} ({sortedItems.length} subjects)
                  </p>

                  <div className="bg-slate-50 rounded-xl border border-slate-200 overflow-hidden divide-y divide-slate-100 text-xs max-h-44 overflow-y-auto">
                    {sortedItems.map((item, idx) => (
                      <div key={item.id || idx} className="p-2 flex items-center justify-between gap-2 hover:bg-white transition">
                        <div className="flex items-center gap-2 truncate">
                          <span className="w-4 h-4 rounded-full bg-slate-200 text-slate-700 flex items-center justify-center font-bold text-[9px] font-mono shrink-0">
                            {idx + 1}
                          </span>
                          <span className="font-bold text-slate-900 truncate">
                            {item.subject_name || item.subjectName}
                          </span>
                        </div>
                        <div className="text-right text-[11px] shrink-0 font-medium text-slate-600">
                          <span>{item.exam_date || item.examDate}</span>
                          <span className="mx-1 text-slate-300">|</span>
                          <span className="font-mono text-slate-800">{item.start_time || item.startTime}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Footer Action */}
                <div className="p-4 bg-slate-50 border-t border-slate-200 flex items-center justify-between gap-3">
                  <span className="text-[11px] text-slate-500 font-medium">
                    {language === 'bn' ? 'প্রিন্ট ও পিডিএফ কপি সংগ্রহ করুন' : 'Official A4 print copy ready'}
                  </span>
                  <button
                    type="button"
                    onClick={() => setActivePrintRoutine(routine)}
                    className="px-4 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-bold shadow-xs transition flex items-center gap-1.5 hover:scale-[1.02] active:scale-95"
                  >
                    <Scissors className="w-3.5 h-3.5 text-amber-300" />
                    <span>{language === 'bn' ? '২-ইন-১ প্রিন্ট ও ডাউনলোড' : 'Print & Download (2-in-1)'}</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Print Modal */}
      {activePrintRoutine && (
        <ExamRoutinePrintModal
          routine={activePrintRoutine}
          schoolSettings={db.schoolSettings}
          onClose={() => setActivePrintRoutine(null)}
        />
      )}
    </div>
  );
};
