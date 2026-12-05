import React, { useState } from 'react';
import {
  Search,
  Award,
  CheckCircle2,
  XCircle,
  Download,
  FileText,
  AlertCircle,
  RefreshCw,
  Printer,
  Calendar,
  Layers,
  GraduationCap,
  ShieldCheck,
  Check
} from 'lucide-react';
import { AppDatabase, getGroupsForClass, getSectionsForClass, getSectionName, isClassMatch } from '../../services/storage';
import {
  CalculatedResult,
  Student,
  Examination,
  ClassLevel,
  Section,
  WebsiteDownloadItem,
  SubjectResultDetail,
} from '../../types';
import { useLanguage } from '../../context/LanguageContext';
import { t, formatNumber, getLocalizedField } from '../../services/i18n';
import { printElement } from '../../utils/printHelper';

interface PublicResultsProps {
  db: AppDatabase;
  onNavigate: (page: string) => void;
}

export const PublicResults: React.FC<PublicResultsProps> = ({ db, onNavigate }) => {
  const { language } = useLanguage();
  const website = db.website;
  const cmsMarksheetSettings = website?.settings?.marksheetPageSettings || {};
  const globalMarksheetSettings = db.schoolSettings?.marksheetSettings;

  // Filter ONLY published examinations for public portal
  const publishedExams = (db.examinations || []).filter(
    (e: Examination) => e.isPublished !== false && e.status !== 'draft'
  );

  // Available academic sessions from DB
  const availableSessions = Array.from(
    new Set([
      ...(db.academicYears?.map((s) => s.year) || []),
      db.schoolSettings?.currentAcademicYear || '2026',
      '2026',
      '2025',
      '2024',
      ...(db.students || []).map((s) => s.academicYear).filter(Boolean) as string[],
      ...publishedExams.map((e) => e.academicYear).filter(Boolean) as string[],
    ])
  )
    .filter(Boolean)
    .sort()
    .reverse();

  // 7 Search Fields State
  const [examId, setExamId] = useState<string>(publishedExams[0]?.id || '');
  const [classId, setClassId] = useState<string>(db.classes[0]?.id || '');
  const [rollOrId, setRollOrId] = useState<string>('');
  const [sectionId, setSectionId] = useState<string>('');
  const [shift, setShift] = useState<string>('');
  const [group, setGroup] = useState<string>('');
  const [sessionId, setSessionId] = useState<string>(
    website?.settings?.academicSession || db.schoolSettings?.currentAcademicYear || '2026'
  );

  const [hasSearched, setHasSearched] = useState(false);
  const [searchResult, setSearchResult] = useState<{
    result: CalculatedResult;
    student: Student;
    exam?: Examination;
    cls?: ClassLevel;
  } | null>(null);

  // Get active class details & dynamic options (handles numeric, alphabetic words, or mixed strings)
  const selectedClass = db.classes.find((c: ClassLevel) => isClassMatch(c, classId));
  const supportedGroups = getGroupsForClass(selectedClass, db.groups || []);
  const availableSections = getSectionsForClass(selectedClass || classId, db);

  const handleClassChange = (newClassId: string) => {
    setClassId(newClassId);
    setSectionId('');
    setGroup('');
  };

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (!rollOrId.trim()) return;

    setHasSearched(true);
    const query = rollOrId.trim().toLowerCase();

    // 1. Strict student match based on all populated criteria
    const matchedStudent = db.students.find((s: Student) => {
      // Roll / Student ID / Admission No matching
      const matchRoll = s.rollNo !== undefined && String(s.rollNo).toLowerCase() === query;
      const matchId = s.studentId && s.studentId.toLowerCase() === query;
      const matchAdm = s.admissionNo && s.admissionNo.toLowerCase() === query;
      const matchesIdentifier = matchRoll || matchId || matchAdm;

      if (!matchesIdentifier) return false;

      // Class matching (handles numeric, alphabetic words, or mixed strings)
      if (classId && !isClassMatch(s.classId, classId)) return false;

      // Session matching (Strict)
      if (sessionId && s.academicYear && s.academicYear !== sessionId) return false;

      // Section matching (Dynamic & Flexible)
      if (sectionId && sectionId !== 'all' && sectionId !== 'default' && sectionId !== 'n/a') {
        const selectedSecObj = availableSections.find(sec => sec.id === sectionId);
        const selectedSecName = (selectedSecObj?.name || sectionId).toLowerCase();

        const studentSecId = (s.sectionId || '').toLowerCase();
        const studentSecName = (s.section || '').toLowerCase();
        const studentSecObj = db.sections.find(sec => sec.id === s.sectionId);
        const studentResolvedName = (studentSecObj?.name || '').toLowerCase();

        const isSecMatch =
          studentSecId === sectionId.toLowerCase() ||
          studentSecName === selectedSecName ||
          studentResolvedName === selectedSecName ||
          selectedSecName.includes(studentSecName && studentSecName.length > 1 ? studentSecName : '___never___') ||
          (studentSecName && selectedSecName.endsWith(studentSecName));

        if (!isSecMatch) return false;
      }

      // Shift matching
      if (shift && s.shift && s.shift.toLowerCase() !== shift.toLowerCase()) return false;

      // Group matching (only if class supports groups and user filtered by group)
      if (group && supportedGroups.length > 0 && s.group && s.group.toLowerCase() !== group.toLowerCase()) {
        return false;
      }

      return true;
    });

    if (!matchedStudent) {
      setSearchResult(null);
      return;
    }

    // 2. Find result record for student & exam
    const matchedResult = db.results.find((r: CalculatedResult) => {
      const matchStudent = r.studentId === matchedStudent.id;
      const matchExam = !examId || r.examId === examId;
      const matchYear = !sessionId || !r.academicYear || r.academicYear === sessionId;
      return matchStudent && matchExam && matchYear;
    });

    const exam = publishedExams.find(
      (ex: Examination) => ex.id === (matchedResult?.examId || examId)
    );
    const cls = db.classes.find((c: ClassLevel) => c.id === matchedStudent.classId);

    if (matchedResult) {
      setSearchResult({
        result: matchedResult,
        student: matchedStudent,
        exam,
        cls,
      });
    } else {
      setSearchResult(null);
    }
  };

  const handleReset = () => {
    setRollOrId('');
    setSectionId('');
    setShift('');
    setGroup('');
    setHasSearched(false);
    setSearchResult(null);
  };

  const handlePrint = (e?: React.MouseEvent) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    printElement('marksheet-print-area', 'Student Marksheet');
  };

  // Styling and visibility controls from CMS Marksheet Settings & Global School Settings
  const themeColor = cmsMarksheetSettings.themeColor || globalMarksheetSettings?.themeColor || '#1e3a8a';
  const showRank = (globalMarksheetSettings?.showMeritPosition !== undefined
    ? globalMarksheetSettings.showMeritPosition
    : cmsMarksheetSettings.showRank) !== false;
  const showGradePoint = cmsMarksheetSettings.showGradePoint !== false;
  const showTotalMarks = cmsMarksheetSettings.showTotalMarks !== false;
  const showSection = cmsMarksheetSettings.showSection !== false;
  const showShift = cmsMarksheetSettings.showShift !== false;
  const showGroup = cmsMarksheetSettings.showGroup !== false;
  const showSession = cmsMarksheetSettings.showSession !== false;
  const showSignatures = cmsMarksheetSettings.showSignatures !== false;

  return (
    <div className="bg-slate-50 min-h-screen print:bg-white print:min-h-0 print:p-0">
      {/* Hero Header */}
      <div className="bg-slate-900 text-white py-12 px-4 border-b border-slate-800 print:hidden">
        <div className="max-w-7xl mx-auto text-center">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded bg-amber-500/10 text-amber-400 border border-amber-500/20 text-xs font-semibold uppercase tracking-wider mb-3">
            {t('results.badge', language)}
          </div>
          <h1 className="text-3xl md:text-4xl font-extrabold tracking-tight">
            {cmsMarksheetSettings.pageTitle || t('results.heading', language)}
          </h1>
          <p className="mt-3 text-slate-400 max-w-2xl mx-auto text-sm md:text-base">
            {cmsMarksheetSettings.pageSubtitle || t('results.subheading', language)}
          </p>
        </div>
      </div>

      <div className="max-w-6xl mx-auto px-4 py-8 space-y-8 print:max-w-full print:p-0 print:m-0 print:space-y-0">
        {/* Instructions Banner if set in CMS */}
        {cmsMarksheetSettings.instructions && (
          <div className="bg-blue-50 border border-blue-200 rounded-xl p-4 flex items-start gap-3 print:hidden">
            <AlertCircle className="w-5 h-5 text-blue-600 shrink-0 mt-0.5" />
            <div className="text-xs text-blue-900 leading-relaxed font-medium">
              {cmsMarksheetSettings.instructions}
            </div>
          </div>
        )}

        {/* 7-Field Search Panel Card */}
        <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden print:hidden">
          <div className="bg-slate-800 text-white px-6 py-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Search className="w-5 h-5 text-amber-400" />
              <h2 className="font-bold text-base md:text-lg">
                {t('results.portal_title', language)}
              </h2>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-xs bg-slate-700 text-amber-400 px-3 py-1 rounded-full font-bold">
                {publishedExams.length} {language === 'bn' ? 'টি প্রকাশিত পরীক্ষা' : 'Published Exams'}
              </span>
            </div>
          </div>

          {publishedExams.length === 0 ? (
            <div className="p-8 text-center text-slate-500">
              <AlertCircle className="w-10 h-10 text-amber-500 mx-auto mb-2" />
              <p className="text-sm font-semibold">
                {language === 'bn'
                  ? 'বর্তমানে কোনো ফলাফল বা পরীক্ষা সাধারণ দর্শকদের জন্য প্রকাশিত নয়।'
                  : 'No examinations are currently published for public result lookup.'}
              </p>
            </div>
          ) : (
            <form onSubmit={handleSearch} className="p-6 md:p-8">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {/* 1. Examination Select */}
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1.5">
                    1. {t('results.exam_label', language)} *
                  </label>
                  <select
                    value={examId}
                    onChange={(e) => setExamId(e.target.value)}
                    required
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-lg text-xs text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-amber-500 font-medium"
                  >
                    {publishedExams.map((exam: Examination) => (
                      <option key={exam.id} value={exam.id}>
                        {getLocalizedField(exam, 'name', language)} ({formatNumber(exam.academicYear || 'Current', language)})
                      </option>
                    ))}
                  </select>
                </div>

                {/* 2. Class Select */}
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1.5">
                    2. {t('results.class_label', language)} *
                  </label>
                  <select
                    value={classId}
                    onChange={(e) => handleClassChange(e.target.value)}
                    required
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-lg text-xs text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-amber-500 font-medium"
                  >
                    <option value="">{language === 'bn' ? '-- শ্রেণি নির্বাচন করুন --' : '-- Select Class --'}</option>
                    {db.classes.map((c: ClassLevel) => (
                      <option key={c.id} value={c.id}>
                        {language === 'bn' ? `শ্রেণি ${c.nameBn || c.nameEn}` : `Class ${c.nameEn}`}
                      </option>
                    ))}
                  </select>
                </div>

                {/* 3. Student Roll / Student ID */}
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1.5">
                    3. {t('results.roll_label', language)} *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder={language === 'bn' ? 'যেমন: ১০১ বা STU-001' : 'e.g. 101 or STU-001'}
                    value={rollOrId}
                    onChange={(e) => setRollOrId(e.target.value)}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-lg text-xs text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-amber-500 font-medium font-mono"
                  />
                </div>

                {/* 7. Session Select */}
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1.5">
                    4. {language === 'bn' ? 'শিক্ষাবর্ষ (Session) *' : 'Academic Session *'}
                  </label>
                  <select
                    value={sessionId}
                    onChange={(e) => setSessionId(e.target.value)}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-lg text-xs text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-amber-500 font-medium"
                  >
                    {availableSessions.map((yr) => (
                      <option key={yr} value={yr}>
                        {formatNumber(yr, language)}
                      </option>
                    ))}
                  </select>
                </div>

                {/* 5. Section Select (Dynamic & Active across all classes) */}
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1.5">
                    5. {language === 'bn' ? 'শাখা (Section)' : 'Section'}
                  </label>
                  <select
                    value={sectionId}
                    onChange={(e) => setSectionId(e.target.value)}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-lg text-xs text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-amber-500 font-medium cursor-pointer"
                  >
                    <option value="">{language === 'bn' ? 'সকল শাখা (All / Any)' : 'All Sections (Any)'}</option>
                    {availableSections.map((sec: Section) => (
                      <option key={sec.id} value={sec.id}>
                        {sec.name}
                      </option>
                    ))}
                  </select>
                </div>

                {/* 5. Shift Select */}
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1.5">
                    6. {language === 'bn' ? 'শিফট (Shift)' : 'Shift'}
                  </label>
                  <select
                    value={shift}
                    onChange={(e) => setShift(e.target.value)}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-lg text-xs text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-amber-500 font-medium"
                  >
                    <option value="">{language === 'bn' ? 'সকল শিফট (All)' : 'All Shifts'}</option>
                    <option value="morning">{language === 'bn' ? 'প্রভাতী (Morning)' : 'Morning'}</option>
                    <option value="day">{language === 'bn' ? 'দিবা (Day)' : 'Day'}</option>
                  </select>
                </div>

                {/* 6. Group Select (Only if class supports groups) */}
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1.5">
                    7. {language === 'bn' ? 'বিভাগ / গ্রুপ (Group)' : 'Group'}
                  </label>
                  {supportedGroups.length > 0 ? (
                    <select
                      value={group}
                      onChange={(e) => setGroup(e.target.value)}
                      className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-lg text-xs text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-amber-500 font-medium"
                    >
                      <option value="">{language === 'bn' ? 'সকল গ্রুপ (All)' : 'All Groups'}</option>
                      {supportedGroups.map((g) => {
                        const groupLabel = g.nameEn || g.name;
                        return (
                          <option key={g.id} value={groupLabel}>
                            {language === 'bn' ? g.nameBn || groupLabel : groupLabel}
                          </option>
                        );
                      })}
                    </select>
                  ) : (
                    <input
                      type="text"
                      disabled
                      value={language === 'bn' ? 'প্রযোজ্য নয় (N/A)' : 'Not Applicable'}
                      className="w-full px-3.5 py-2.5 bg-slate-100 border border-slate-200 rounded-lg text-xs text-slate-400 font-medium cursor-not-allowed italic"
                    />
                  )}
                </div>

                {/* Action Buttons */}
                <div className="flex items-end gap-2">
                  <button
                    type="submit"
                    className="flex-1 py-2.5 bg-amber-500 hover:bg-amber-600 text-slate-900 font-bold text-xs rounded-lg shadow-sm transition flex items-center justify-center gap-1.5 cursor-pointer h-[42px]"
                  >
                    <Search className="w-4 h-4" />
                    {t('results.search_btn', language)}
                  </button>
                  {hasSearched && (
                    <button
                      type="button"
                      onClick={handleReset}
                      className="px-3 py-2.5 border border-slate-300 rounded-lg text-xs font-semibold text-slate-700 hover:bg-slate-100 transition flex items-center justify-center h-[42px] cursor-pointer"
                      title={t('results.reset_btn', language)}
                    >
                      <RefreshCw className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>

              <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
                <span className="flex items-center gap-1">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                  {language === 'bn'
                    ? 'সরকারি ও বোর্ড কারিকুলাম মানদণ্ডে ফলাফল প্রস্তুত ও সুরক্ষিত।'
                    : 'Results verified and secured per academic board curriculum.'}
                </span>
                <span className="text-[11px] text-slate-400">
                  {language === 'bn' ? 'শিক্ষাবর্ষ:' : 'Session:'} {formatNumber(sessionId, language)}
                </span>
              </div>
            </form>
          )}
        </div>

        {/* Search Results Display / Marksheet */}
        {hasSearched && (
          <div>
            {searchResult ? (
              <div className="bg-white rounded-2xl shadow-md border-2 border-slate-200 overflow-hidden relative print:border-none print:shadow-none">
                {/* Print & Action Bar (Hidden in Print & Isolated Popup) */}
                <div className="bg-slate-900 text-white px-6 py-4 flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 print:hidden no-print">
                  <div className="flex items-center gap-2">
                    <Award className="w-5 h-5 text-amber-400" />
                    <span className="font-bold text-sm">
                      {language === 'bn' ? 'অফিশিয়াল একাডেমিক ট্রান্সক্রিপ্ট ও গ্রেড শিট' : 'Official Academic Marksheet & Transcript'}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => printElement('marksheet-print-area', 'Student Marksheet')}
                      title={language === 'bn' ? 'মার্কশিট প্রিন্ট অথবা পিডিএফ হিসেবে সংরক্ষণ করুন' : 'Print marksheet or save as PDF'}
                      className="inline-flex items-center gap-2 px-5 py-2.5 bg-gradient-to-r from-amber-400 via-amber-500 to-amber-600 hover:from-amber-300 hover:via-amber-400 hover:to-amber-500 active:scale-95 text-slate-950 font-extrabold text-xs tracking-wide rounded-xl transition-all duration-150 shadow-md hover:shadow-lg hover:shadow-amber-500/25 border border-amber-300/40 cursor-pointer focus:outline-none focus:ring-2 focus:ring-amber-400 focus:ring-offset-2 focus:ring-offset-slate-900"
                    >
                      <Printer className="w-4 h-4 shrink-0 text-slate-950" />
                      <span>{language === 'bn' ? 'প্রিন্ট / ডাউনলোড মার্কশিট' : 'Print / Download Marksheet'}</span>
                    </button>
                  </div>
                </div>

                {/* Printable Marksheet Container - Strictly excludes action bar and outer layout */}
                <div id="marksheet-print-area" className="bg-white">
                  {/* Marksheet Official Header */}
                <div className="p-6 md:p-8 border-b-2 border-slate-200 bg-linear-to-b from-slate-50 to-white text-center relative">
                  {cmsMarksheetSettings.watermarkText && (
                    <div className="absolute inset-0 flex items-center justify-center opacity-5 pointer-events-none select-none text-6xl font-black rotate-[-20deg]">
                      {cmsMarksheetSettings.watermarkText}
                    </div>
                  )}

                  <div className="max-w-2xl mx-auto flex flex-col items-center">
                    {website?.settings?.logoUrl && (
                      <img
                        src={website.settings.logoUrl}
                        alt="School Logo"
                        className="w-16 h-16 object-contain mb-2"
                      />
                    )}
                    <h2
                      className="text-2xl md:text-3xl font-black uppercase tracking-tight"
                      style={{ color: themeColor }}
                    >
                      {website?.settings?.schoolName || db.schoolSettings?.nameEn}
                    </h2>
                    {website?.settings?.address && (
                      <p className="text-xs text-slate-600 mt-1">
                        {website.settings.address}
                        {website.settings.eiin && ` • EIIN: ${website.settings.eiin}`}
                      </p>
                    )}
                    <div className="mt-3 inline-block px-4 py-1 rounded-full bg-slate-900 text-amber-400 font-bold text-xs uppercase tracking-wider">
                      {getLocalizedField(searchResult.exam, 'name', language)} — {formatNumber(searchResult.exam?.academicYear || sessionId, language)}
                    </div>
                  </div>
                </div>

                {/* Student Demographic Card */}
                <div className="p-6 md:p-8 bg-slate-50 border-b border-slate-200">
                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 text-xs">
                    <div className="bg-white p-3 rounded-lg border border-slate-200">
                      <span className="text-[10px] uppercase font-bold text-slate-400 block">
                        {language === 'bn' ? 'শিক্ষার্থীর নাম' : 'Student Name'}
                      </span>
                      <span className="font-extrabold text-slate-900 mt-0.5 block truncate">
                        {language === 'bn'
                          ? searchResult.student.nameBn || searchResult.student.nameEn
                          : searchResult.student.nameEn}
                      </span>
                    </div>

                    <div className="bg-white p-3 rounded-lg border border-slate-200">
                      <span className="text-[10px] uppercase font-bold text-slate-400 block">
                        {language === 'bn' ? 'শ্রেণি রোল' : 'Class Roll'}
                      </span>
                      <span className="font-extrabold text-slate-900 mt-0.5 block font-mono">
                        {formatNumber(searchResult.student.rollNo ?? 'N/A', language)}
                      </span>
                    </div>

                    <div className="bg-white p-3 rounded-lg border border-slate-200">
                      <span className="text-[10px] uppercase font-bold text-slate-400 block">
                        {language === 'bn' ? 'শ্রেণি' : 'Class'}
                      </span>
                      <span className="font-extrabold text-slate-900 mt-0.5 block">
                        {language === 'bn'
                          ? searchResult.cls?.nameBn || searchResult.cls?.nameEn || 'N/A'
                          : searchResult.cls?.nameEn || 'N/A'}
                      </span>
                    </div>

                    {showSession && (
                      <div className="bg-white p-3 rounded-lg border border-slate-200">
                        <span className="text-[10px] uppercase font-bold text-slate-400 block">
                          {language === 'bn' ? 'শিক্ষাবর্ষ' : 'Academic Session'}
                        </span>
                        <span className="font-extrabold text-slate-900 mt-0.5 block font-mono">
                          {formatNumber(searchResult.student.academicYear || sessionId, language)}
                        </span>
                      </div>
                    )}

                    {showSection && (
                      <div className="bg-white p-3 rounded-lg border border-slate-200">
                        <span className="text-[10px] uppercase font-bold text-slate-400 block">
                          {language === 'bn' ? 'শাখা' : 'Section'}
                        </span>
                        <span className="font-extrabold text-slate-900 mt-0.5 block">
                          {getSectionName(searchResult.student.sectionId || searchResult.student.section, searchResult.student.classId, db)}
                        </span>
                      </div>
                    )}

                    {showShift && (
                      <div className="bg-white p-3 rounded-lg border border-slate-200">
                        <span className="text-[10px] uppercase font-bold text-slate-400 block">
                          {language === 'bn' ? 'শিফট' : 'Shift'}
                        </span>
                        <span className="font-extrabold text-slate-900 mt-0.5 block capitalize">
                          {getLocalizedField(searchResult.student, 'shift', language) || 'Morning'}
                        </span>
                      </div>
                    )}

                    {showGroup && (
                      <div className="bg-white p-3 rounded-lg border border-slate-200">
                        <span className="text-[10px] uppercase font-bold text-slate-400 block">
                          {language === 'bn' ? 'বিভাগ / গ্রুপ' : 'Group'}
                        </span>
                        <span className="font-extrabold text-slate-900 mt-0.5 block">
                          {getLocalizedField(searchResult.student, 'group', language) || 'General'}
                        </span>
                      </div>
                    )}

                    <div className="bg-white p-3 rounded-lg border border-slate-200">
                      <span className="text-[10px] uppercase font-bold text-slate-400 block">
                        {language === 'bn' ? 'স্টুডেন্ট আইডি' : 'Student ID'}
                      </span>
                      <span className="font-extrabold text-slate-900 mt-0.5 block font-mono truncate">
                        {searchResult.student.studentId || searchResult.student.id}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Subject-Wise Detailed Score Breakdown Table */}
                <div className="p-6 md:p-8">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs border border-slate-300">
                      <thead>
                        <tr className="bg-slate-800 text-white uppercase text-[11px] font-bold">
                          <th className="py-2.5 px-3 border border-slate-600 text-center w-12">#</th>
                          <th className="py-2.5 px-3 border border-slate-600">
                            {language === 'bn' ? 'বিষয়' : 'Subject'}
                          </th>
                          <th className="py-2.5 px-3 border border-slate-600 text-center w-24">
                            {language === 'bn' ? 'পূর্ণমান' : 'Full Marks'}
                          </th>
                          <th className="py-2.5 px-3 border border-slate-600 text-center w-24">
                            {language === 'bn' ? 'প্রাপ্ত নম্বর' : 'Obtained'}
                          </th>
                          <th className="py-2.5 px-3 border border-slate-600 text-center w-24">
                            {language === 'bn' ? 'লেটার গ্রেড' : 'Letter Grade'}
                          </th>
                          {showGradePoint && (
                            <th className="py-2.5 px-3 border border-slate-600 text-center w-24">
                              {language === 'bn' ? 'গ্রেড পয়েন্ট' : 'Grade Point'}
                            </th>
                          )}
                          <th className="py-2.5 px-3 border border-slate-600 text-center w-24">
                            {language === 'bn' ? 'অবস্থা' : 'Status'}
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {searchResult.result.subjectResults && searchResult.result.subjectResults.length > 0 ? (
                          searchResult.result.subjectResults.map((sub: SubjectResultDetail, idx: number) => (
                            <tr
                              key={sub.subjectId || idx}
                              className={idx % 2 === 0 ? 'bg-white' : 'bg-slate-50'}
                            >
                              <td className="py-2 px-3 border border-slate-200 text-center font-mono text-slate-500">
                                {formatNumber(idx + 1, language)}
                              </td>
                              <td className="py-2 px-3 border border-slate-200 font-semibold text-slate-900">
                                {sub.subjectNameEn}
                                {sub.subjectCode && (
                                  <span className="text-slate-400 font-mono text-[10px] ml-1.5">
                                    ({sub.subjectCode})
                                  </span>
                                )}
                                {sub.isOptional && (
                                  <span className="ml-2 px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px] font-bold">
                                    4th Subject
                                  </span>
                                )}
                              </td>
                              <td className="py-2 px-3 border border-slate-200 text-center font-mono">
                                {formatNumber(sub.fullMarks, language)}
                              </td>
                              <td className="py-2 px-3 border border-slate-200 text-center font-bold font-mono text-slate-900">
                                {formatNumber(sub.totalObtained, language)}
                              </td>
                              <td className="py-2 px-3 border border-slate-200 text-center font-bold">
                                <span
                                  className={`px-2 py-0.5 rounded font-bold ${
                                    sub.letterGrade === 'F'
                                      ? 'bg-rose-100 text-rose-700'
                                      : 'bg-slate-100 text-slate-800'
                                  }`}
                                >
                                  {sub.letterGrade || 'A'}
                                </span>
                              </td>
                              {showGradePoint && (
                                <td className="py-2 px-3 border border-slate-200 text-center font-mono font-bold">
                                  {formatNumber(sub.gradePoint.toFixed(2), language)}
                                </td>
                              )}
                              <td className="py-2 px-3 border border-slate-200 text-center">
                                {sub.isPassed ? (
                                  <span className="text-emerald-600 font-bold flex items-center justify-center gap-1">
                                    <Check className="w-3.5 h-3.5" />
                                    {language === 'bn' ? 'পাস' : 'Pass'}
                                  </span>
                                ) : (
                                  <span className="text-rose-600 font-bold">
                                    {language === 'bn' ? 'ফেল' : 'Fail'}
                                  </span>
                                )}
                              </td>
                            </tr>
                          ))
                        ) : (
                          <tr>
                            <td colSpan={7} className="py-4 text-center text-slate-400 italic">
                              {language === 'bn' ? 'বিষয়ভিত্তিক নম্বর সংরক্ষিত নেই।' : 'No subject details recorded.'}
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Score Summary Metrics */}
                <div className={`p-6 md:p-8 bg-slate-50 border-t border-b border-slate-200 grid grid-cols-1 sm:grid-cols-2 ${showRank ? 'md:grid-cols-4' : 'md:grid-cols-3'} gap-4`}>
                  <div className="bg-slate-900 text-white rounded-xl p-4 text-center">
                    <span className="text-[10px] uppercase tracking-wider text-slate-400 font-bold">
                      {language === 'bn' ? 'প্রাপ্ত জিপিএ (GPA)' : 'Grade Point Average (GPA)'}
                    </span>
                    <div className="text-3xl font-black text-amber-400 mt-1 font-mono">
                      {formatNumber(
                        typeof searchResult.result.gpa === 'number'
                          ? searchResult.result.gpa.toFixed(2)
                          : searchResult.result.gpa,
                        language
                      )}
                    </div>
                    <span className="text-[10px] text-slate-400">Scale: 5.00</span>
                  </div>

                  <div className="bg-white rounded-xl p-4 text-center border border-slate-200">
                    <span className="text-[10px] uppercase tracking-wider text-slate-500 font-bold">
                      {language === 'bn' ? 'ফলাফল অবস্থা' : 'Result Status'}
                    </span>
                    <div className="text-2xl font-black mt-1">
                      {searchResult.result.resultStatus === 'PASSED' ? (
                        <span className="text-emerald-600">PASSED</span>
                      ) : (
                        <span className="text-rose-600">FAILED</span>
                      )}
                    </div>
                    <span className="text-[10px] text-slate-400">Overall Qualification</span>
                  </div>

                  <div className="bg-white rounded-xl p-4 text-center border border-slate-200">
                    <span className="text-[10px] uppercase tracking-wider text-slate-500 font-bold">
                      {language === 'bn' ? 'লেটার গ্রেড' : 'Final Grade'}
                    </span>
                    <div className="text-3xl font-black text-slate-900 mt-1">
                      {searchResult.result.letterGrade || 'A'}
                    </div>
                    <span className="text-[10px] text-slate-400">Letter Evaluation</span>
                  </div>

                  {showRank && (
                    <div className="bg-white rounded-xl p-4 text-center border border-slate-200">
                      <span className="text-[10px] uppercase tracking-wider text-slate-500 font-bold">
                        {language === 'bn' ? 'মেধাক্রম' : 'Merit Position'}
                      </span>
                      <div className="text-3xl font-black text-slate-800 mt-1 font-mono">
                        {searchResult.result.meritRank
                          ? `#${formatNumber(searchResult.result.meritRank, language)}`
                          : (language === 'bn' ? 'প্রকাশিত' : 'Published')}
                      </div>
                      <span className="text-[10px] text-slate-400">Class Standing</span>
                    </div>
                  )}
                </div>

                {/* Signatures Area (Respects Marksheet CMS Setting) */}
                {showSignatures && (
                  <div className="p-8 bg-white grid grid-cols-3 gap-6 pt-16">
                    <div className="text-center">
                      <div className="border-t-2 border-slate-400 pt-2 font-bold text-xs text-slate-800">
                        {globalMarksheetSettings?.signature1Title || (globalMarksheetSettings as any)?.classTeacherTitle || 'Class Teacher'}
                      </div>
                      <span className="text-[10px] text-slate-400">Signature & Date</span>
                    </div>

                    <div className="text-center">
                      <div className="border-t-2 border-slate-400 pt-2 font-bold text-xs text-slate-800">
                        {globalMarksheetSettings?.signature2Title || (globalMarksheetSettings as any)?.examControllerTitle || 'Controller of Examinations'}
                      </div>
                      <span className="text-[10px] text-slate-400">Signature & Seal</span>
                    </div>

                    <div className="text-center">
                      <div className="border-t-2 border-slate-400 pt-2 font-bold text-xs text-slate-800">
                        {globalMarksheetSettings?.signature3Title || (globalMarksheetSettings as any)?.headmasterTitle || 'Principal / Headmaster'}
                      </div>
                      <span className="text-[10px] text-slate-400">Signature & Seal</span>
                    </div>
                  </div>
                )}

                {/* Disclaimer Footer */}
                <div className="bg-slate-100 px-6 py-4 text-xs text-slate-600 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2">
                  <span>
                    {cmsMarksheetSettings.footerNote ||
                      (language === 'bn'
                        ? 'অফিশিয়াল ফলাফল প্রকাশিত ও যাচাইকৃত।'
                        : `Official transcript verified on ${new Date().toLocaleDateString('en-US', {
                            month: 'short',
                            day: 'numeric',
                            year: 'numeric',
                          })}.`)}
                  </span>
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md bg-amber-50/80 border border-amber-200/80 text-[11px] font-medium text-amber-900 italic tracking-normal print:bg-transparent print:border-none print:p-0 print:text-slate-600 print:text-[10px]">
                    <ShieldCheck className="w-3.5 h-3.5 text-amber-600 print:hidden shrink-0 not-italic" />
                    <span>
                      {language === 'bn'
                        ? 'হলোগ্রামযুক্ত মূল ট্রান্সক্রিপ্ট স্কুল ও কলেজ কার্যালয় থেকে সংগ্রহযোগ্য।'
                        : 'Printed Marksheets with security hologram are issued from the School and College Office.'}
                    </span>
                  </span>
                </div>
              </div>
            </div>
          ) : (
              <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-10 text-center">
                <div className="w-16 h-16 rounded-full bg-rose-50 text-rose-500 mx-auto flex items-center justify-center mb-4">
                  <XCircle className="w-8 h-8" />
                </div>
                <h3 className="text-lg font-bold text-slate-900">
                  {language === 'bn' ? 'কোনো ফলাফল পাওয়া যায়নি' : 'No Result Found'}
                </h3>
                <p className="mt-2 text-xs text-slate-500 max-w-md mx-auto leading-relaxed">
                  {language === 'bn'
                    ? 'প্রদত্ত তথ্য অনুযায়ী কোনো শিক্ষার্থীর ফলাফল খুঁজে পাওয়া যায়নি। অনুগ্রহ করে পরীক্ষা, শ্রেণি, শিক্ষাবর্ষ, শিফট বা রোল নম্বর সঠিক কিনা যাচাই করে পুনরায় অনুসন্ধান করুন।'
                    : 'No matching academic result was found for the criteria provided. Please ensure the Examination, Class, Session, Shift, Section, and Roll / Student ID are accurate.'}
                </p>
                <div className="mt-6 flex justify-center gap-3">
                  <button
                    onClick={handleReset}
                    className="px-5 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold rounded-lg transition cursor-pointer"
                  >
                    {language === 'bn' ? 'পুনরায় খুঁজুন' : 'Try Another Search'}
                  </button>
                  <button
                    onClick={() => onNavigate('contact')}
                    className="px-5 py-2 border border-slate-300 hover:bg-slate-100 text-slate-700 text-xs font-bold rounded-lg transition cursor-pointer"
                  >
                    {language === 'bn' ? 'যোগাযোগ শাখা' : 'Contact Registrar'}
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Official Downloads & Forms Section */}
        <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-6 md:p-8 print:hidden">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6 pb-4 border-b border-slate-100">
            <div>
              <div className="inline-flex items-center gap-2 px-2.5 py-0.5 rounded bg-slate-100 text-slate-700 text-xs font-bold uppercase tracking-wider mb-1">
                {language === 'bn' ? 'অফিশিয়াল ডকুমেন্টস' : 'Official Documents'}
              </div>
              <h3 className="text-xl font-bold text-slate-900">
                {t('results.downloads_title', language)}
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                {t('results.downloads_desc', language)}
              </p>
            </div>
            <span className="text-xs font-semibold text-slate-500">
              {formatNumber(
                (website?.downloads || []).filter((item) => item.isPublished !== false).length,
                language
              )}{' '}
              {language === 'bn' ? 'টি ফাইল সংযুক্ত' : 'Files Available'}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {website?.downloads &&
            website.downloads.filter((item) => item.isPublished !== false).length > 0 ? (
              website.downloads
                .filter((item) => item.isPublished !== false)
                .map((item: WebsiteDownloadItem) => {
                  const title = getLocalizedField(item, 'title', language);
                  const description = getLocalizedField(item, 'description', language);
                  return (
                    <div
                      key={item.id}
                      className="p-4 rounded-lg border border-slate-200 hover:border-amber-400 hover:shadow-sm transition bg-slate-50/50 flex flex-col justify-between"
                    >
                      <div className="flex items-start gap-3">
                        <div className="p-2.5 rounded-lg bg-amber-500/10 text-amber-600 shrink-0">
                          <FileText className="w-5 h-5" />
                        </div>
                        <div>
                          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                            {item.category} • {item.fileType || 'PDF'}
                          </span>
                          <h4 className="text-sm font-bold text-slate-900 mt-0.5 leading-snug">
                            {title}
                          </h4>
                          {description && (
                            <p className="text-xs text-slate-500 mt-1 line-clamp-2">{description}</p>
                          )}
                        </div>
                      </div>

                      <div className="mt-4 pt-3 border-t border-slate-200 flex items-center justify-between text-xs">
                        <span className="text-slate-400 font-medium">
                          {language === 'bn' ? 'সাইজ:' : 'Size:'} {item.fileSize || 'PDF'}
                        </span>
                        <a
                          href={item.fileUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          download
                          className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-600 hover:text-amber-700 transition"
                        >
                          <Download className="w-3.5 h-3.5" />
                          {t('results.download_action', language)}
                        </a>
                      </div>
                    </div>
                  );
                })
            ) : (
              <p className="text-sm text-slate-500 col-span-3">
                {language === 'bn'
                  ? 'বর্তমানে কোনো ডাউনলোড ফাইল নেই।'
                  : 'No downloads available at the moment.'}
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
