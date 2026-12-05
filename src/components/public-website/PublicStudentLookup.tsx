import React, { useState, useEffect, useMemo } from 'react';
import {
  Search,
  UserCheck,
  CalendarCheck,
  CheckCircle2,
  XCircle,
  Clock,
  AlertCircle,
  Award,
  Layers,
  Hash,
  Sparkles,
  Boxes
} from 'lucide-react';
import { Student, AttendanceRecord } from '../../types';
import {
  AppDatabase,
  getSectionName,
  classSupportsGroups,
  getGroupsForClass
} from '../../services/storage';
import { getLocalDateString } from '../../utils/attendanceSync';
import { useLanguage } from '../../context/LanguageContext';

interface PublicStudentLookupProps {
  db: AppDatabase;
}

export const PublicStudentLookup: React.FC<PublicStudentLookupProps> = ({ db }) => {
  const { language } = useLanguage();
  const [selectedClassId, setSelectedClassId] = useState<string>(db.classes?.[0]?.id || '');
  const [selectedGroup, setSelectedGroup] = useState<string>('');
  const [searchInput, setSearchInput] = useState<string>('');
  const [searchedStudent, setSearchedStudent] = useState<Student | null>(null);
  const [searchError, setSearchError] = useState<string>('');
  const [liveBackendAttendance, setLiveBackendAttendance] = useState<any[]>([]);
  const [isLoadingAttendance, setIsLoadingAttendance] = useState<boolean>(false);

  const todayDate = getLocalDateString();

  // Check if the selected class supports Groups (e.g., Class 9 / Nine, Class 10 / Ten)
  const selectedClassObj = useMemo(() => {
    return (db.classes || []).find(c => c.id === selectedClassId) || null;
  }, [selectedClassId, db.classes]);

  const availableGroups = useMemo(() => {
    if (!selectedClassObj || !classSupportsGroups(selectedClassObj)) return [];
    return getGroupsForClass(selectedClassObj, db.groups || []);
  }, [selectedClassObj, db.groups]);

  // Keep selectedGroup synced when class changes
  useEffect(() => {
    if (availableGroups.length > 0) {
      if (!selectedGroup || !availableGroups.some(g => g.name === selectedGroup)) {
        setSelectedGroup(availableGroups[0].name);
      }
    } else {
      setSelectedGroup('');
    }
  }, [selectedClassId, availableGroups]);

  // Fetch live attendance from backend API so QR/Biometric scans show immediately
  const fetchLiveAttendance = async () => {
    try {
      setIsLoadingAttendance(true);
      const res = await fetch(`/api/attendance/today?date=${encodeURIComponent(todayDate)}`);
      if (!res.ok) return;
      const data = await res.json();
      if (data && Array.isArray(data.attendance)) {
        setLiveBackendAttendance(data.attendance);
      }
    } catch {
      // Fallback to db.attendance smoothly
    } finally {
      setIsLoadingAttendance(false);
    }
  };

  useEffect(() => {
    fetchLiveAttendance();
  }, [todayDate]);

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    setSearchError('');

    if (!selectedClassId) {
      setSearchError(language === 'bn' ? 'অনুগ্রহ করে শ্রেণি নির্বাচন করুন।' : 'Please select a class.');
      setSearchedStudent(null);
      return;
    }

    if (availableGroups.length > 0 && !selectedGroup) {
      setSearchError(
        language === 'bn'
          ? 'অনুগ্রহ করে বিভাগ/গ্রুপ (Science/Humanities) নির্বাচন করুন।'
          : 'Please select an Academic Group.'
      );
      setSearchedStudent(null);
      return;
    }

    const query = searchInput.trim();
    if (!query) {
      setSearchError(
        language === 'bn'
          ? 'অনুগ্রহ করে শিক্ষার্থীর রোল নম্বর অথবা স্টুডেন্ট আইডি লিখুন।'
          : 'Please enter Class Roll Number or Student ID.'
      );
      setSearchedStudent(null);
      return;
    }

    const normalizedQuery = query.toLowerCase();
    const numericRoll = /^\d+$/.test(query) ? Number(query) : null;

    // 1. First check direct Student ID / Admission No match within the selected class
    let matched = (db.students || []).find(st => {
      if (st.status && st.status !== 'active') return false;
      if (st.classId !== selectedClassId) return false;

      return (
        (st.studentId || '').toLowerCase() === normalizedQuery ||
        (st.id || '').toLowerCase() === normalizedQuery ||
        (st.admissionNo || '').toLowerCase() === normalizedQuery
      );
    });

    // 2. If not matched by Student ID, match by Class Roll + Group (for Nine/Ten)
    if (!matched && numericRoll !== null) {
      matched = (db.students || []).find(st => {
        if (st.status && st.status !== 'active') return false;
        if (st.classId !== selectedClassId) return false;
        if (Number(st.rollNo) !== numericRoll) return false;

        if (availableGroups.length > 0 && selectedGroup) {
          return (st.group || '').toLowerCase() === selectedGroup.toLowerCase();
        }
        return true;
      });
    }

    if (!matched) {
      setSearchedStudent(null);
      setSearchError(
        language === 'bn'
          ? `নির্বাচিত শ্রেণি${availableGroups.length > 0 && selectedGroup ? ` (${selectedGroup} বিভাগ)` : ''}-এ এই রোল নম্বর বা আইডির কোনো শিক্ষার্থী পাওয়া যায়নি।`
          : `No active student found in the selected class${availableGroups.length > 0 && selectedGroup ? ` (${selectedGroup} group)` : ''} with this Roll Number or Student ID.`
      );
      return;
    }

    setSearchedStudent(matched);
    await fetchLiveAttendance();
  };

  // Resolve Today's Attendance Status & Time (checks both live backend API & db.attendance)
  const getTodayAttendanceInfo = (student: Student) => {
    const sId = (student.id || '').toLowerCase().trim();
    const stdId = (student.studentId || '').toLowerCase().trim();
    const adm = (student.admissionNo || '').toLowerCase().trim();

    const matchesStudent = (recStudentId?: string) => {
      const rId = (recStudentId || '').toLowerCase().trim();
      return rId === sId || (stdId && rId === stdId) || (adm && rId === adm);
    };

    // 1. Check live backend records for today
    const liveRec = liveBackendAttendance.find(r => matchesStudent(r.studentId));
    if (liveRec) {
      return {
        status: liveRec.status as 'present' | 'absent' | 'late' | 'leave',
        time: liveRec.time || '',
        remarks: liveRec.remarks || ''
      };
    }

    // 2. Check db.attendance records for today
    const dbRec = (db.attendance || []).find(
      (a: AttendanceRecord) => (a.date || '').trim() === todayDate && matchesStudent(a.studentId)
    );

    if (dbRec) {
      const timeMatch = (dbRec.remarks || '').match(/at\s+([0-9:]+\s*(?:AM|PM)?)/i);
      return {
        status: dbRec.status,
        time: timeMatch ? timeMatch[1] : '',
        remarks: dbRec.remarks || ''
      };
    }

    return {
      status: 'unmarked' as const,
      time: '',
      remarks: ''
    };
  };

  // Calculate overall attendance summary from db.attendance
  const getAttendanceSummary = (student: Student) => {
    const sId = (student.id || '').toLowerCase().trim();
    const stdId = (student.studentId || '').toLowerCase().trim();
    const adm = (student.admissionNo || '').toLowerCase().trim();

    const studentRecords = (db.attendance || []).filter((a: AttendanceRecord) => {
      const rId = (a.studentId || '').toLowerCase().trim();
      return rId === sId || (stdId && rId === stdId) || (adm && rId === adm);
    });

    const totalPresent = studentRecords.filter(r => r.status === 'present').length;
    const totalLate = studentRecords.filter(r => r.status === 'late').length;
    const totalAbsent = studentRecords.filter(r => r.status === 'absent').length;

    return { totalPresent, totalLate, totalAbsent, totalDays: studentRecords.length };
  };

  const todayInfo = searchedStudent ? getTodayAttendanceInfo(searchedStudent) : null;
  const summaryInfo = searchedStudent ? getAttendanceSummary(searchedStudent) : null;
  const studentClassName = searchedStudent
    ? db.classes.find(c => c.id === searchedStudent.classId)?.nameEn || ''
    : '';
  const studentSectionName = searchedStudent
    ? getSectionName(searchedStudent.sectionId, searchedStudent.classId, db)
    : '';

  return (
    <div className="min-h-[75vh] bg-gradient-to-b from-slate-50 via-white to-blue-50/30 py-10 px-4 sm:px-6 lg:px-8">
      <div className="max-w-3xl mx-auto space-y-6">
        {/* Top Banner */}
        <div className="bg-gradient-to-r from-blue-950 via-blue-900 to-indigo-900 text-white rounded-2xl p-6 sm:p-8 shadow-lg border border-blue-800 relative overflow-hidden">
          <div className="relative z-10 space-y-2">
            <span className="inline-flex items-center gap-1.5 bg-amber-400/20 text-amber-300 border border-amber-400/30 px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider">
              <UserCheck className="w-3.5 h-3.5" />
              {language === 'bn' ? 'অভিভাবক পোর্টাল • লাইভ তথ্য' : 'Guardian Portal • Live Student Info'}
            </span>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
              {language === 'bn'
                ? 'শিক্ষার্থীর তথ্য ও আজকের লাইভ হাজিরা'
                : 'Student Information & Live Attendance'}
            </h1>
            <p className="text-xs sm:text-sm text-blue-200 max-w-2xl">
              {language === 'bn'
                ? 'আপনার সন্তানের শ্রেণি (এবং নবম/দশম শ্রেণির ক্ষেত্রে বিভাগ) নির্বাচন করে রোল নম্বর অথবা স্টুডেন্ট আইডি দিয়ে সার্চ করুন।'
                : 'Select your child’s class (and group for Class 9/10) and enter their Class Roll Number or Student ID to view profile details and today’s attendance status.'}
            </p>
          </div>
        </div>

        {/* Search Card */}
        <form
          onSubmit={handleSearch}
          className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-sm space-y-4"
        >
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-end">
            {/* 1. Class Select */}
            <div className={availableGroups.length > 0 ? 'sm:col-span-4' : 'sm:col-span-5'}>
              <label className="block text-xs font-bold text-slate-700 mb-1.5 flex items-center gap-1.5">
                <Layers className="w-3.5 h-3.5 text-blue-600" />
                <span>{language === 'bn' ? 'শ্রেণি (Class) *' : 'Select Class *'}</span>
              </label>
              <select
                value={selectedClassId}
                onChange={e => setSelectedClassId(e.target.value)}
                className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3.5 py-2.5 text-sm font-bold text-slate-900 focus:bg-white focus:ring-2 focus:ring-blue-500 focus:outline-none"
              >
                <option value="">
                  {language === 'bn' ? '-- শ্রেণি নির্বাচন করুন --' : '-- Select Class --'}
                </option>
                {(db.classes || []).map(cls => (
                  <option key={cls.id} value={cls.id}>
                    {cls.nameEn}
                  </option>
                ))}
              </select>
            </div>

            {/* 2. Dynamic Group Select (Shown automatically for Class 9 / 10) */}
            {availableGroups.length > 0 && (
              <div className="sm:col-span-3">
                <label className="block text-xs font-bold text-indigo-900 mb-1.5 flex items-center gap-1.5">
                  <Boxes className="w-3.5 h-3.5 text-indigo-600" />
                  <span>{language === 'bn' ? 'বিভাগ (Group) *' : 'Group *'}</span>
                </label>
                <select
                  value={selectedGroup}
                  onChange={e => setSelectedGroup(e.target.value)}
                  className="w-full bg-indigo-50/60 border border-indigo-300 rounded-xl px-3 py-2.5 text-sm font-bold text-indigo-950 focus:bg-white focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                >
                  {availableGroups.map(grp => (
                    <option key={grp.id} value={grp.name}>
                      {grp.name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {/* 3. Roll Number OR Student ID Input */}
            <div className={availableGroups.length > 0 ? 'sm:col-span-3' : 'sm:col-span-5'}>
              <label className="block text-xs font-bold text-slate-700 mb-1.5 flex items-center gap-1.5">
                <Hash className="w-3.5 h-3.5 text-indigo-600" />
                <span>
                  {language === 'bn'
                    ? 'রোল অথবা আইডি *'
                    : 'Roll or Student ID *'}
                </span>
              </label>
              <input
                type="text"
                value={searchInput}
                onChange={e => setSearchInput(e.target.value)}
                placeholder={
                  language === 'bn' ? 'যেমন: 1 বা STD-2026-...' : 'e.g. 1 or STD-2026-...'
                }
                className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3.5 py-2.5 text-sm font-bold text-slate-900 focus:bg-white focus:ring-2 focus:ring-blue-500 focus:outline-none"
              />
            </div>

            {/* 4. Search Button */}
            <div className="sm:col-span-2">
              <button
                type="submit"
                className="w-full bg-blue-600 hover:bg-blue-700 text-white font-bold text-sm py-2.5 px-4 rounded-xl shadow-sm flex items-center justify-center gap-1.5 transition cursor-pointer"
              >
                <Search className="w-4 h-4" />
                <span>{language === 'bn' ? 'খুঁজুন' : 'Search'}</span>
              </button>
            </div>
          </div>

          {searchError && (
            <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{searchError}</span>
            </div>
          )}
        </form>

        {/* Search Result Profile & Live Attendance Card */}
        {searchedStudent && todayInfo && summaryInfo && (
          <div className="bg-white rounded-2xl border border-slate-200 shadow-md overflow-hidden animate-in fade-in duration-200">
            {/* Student Identity Header */}
            <div className="bg-gradient-to-r from-slate-900 to-blue-950 text-white p-6 flex flex-col sm:flex-row items-center gap-5">
              <div className="w-24 h-28 rounded-2xl bg-white/10 border-2 border-amber-400 overflow-hidden shrink-0 flex items-center justify-center shadow-md">
                {searchedStudent.photoUrl ? (
                  <img
                    src={searchedStudent.photoUrl}
                    alt={searchedStudent.nameEn}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <span className="text-3xl font-black text-amber-300">
                    {searchedStudent.nameEn.charAt(0)}
                  </span>
                )}
              </div>

              <div className="text-center sm:text-left flex-1 space-y-1.5">
                <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
                  <span className="bg-amber-400 text-slate-950 text-[11px] font-black px-2.5 py-0.5 rounded-full font-mono">
                    ROLL #{searchedStudent.rollNo}
                  </span>
                  <span className="bg-blue-800/80 text-blue-200 border border-blue-700 text-[11px] font-mono font-bold px-2.5 py-0.5 rounded-full">
                    {searchedStudent.studentId}
                  </span>
                  {searchedStudent.group && (
                    <span className="bg-indigo-500/30 text-indigo-200 border border-indigo-400/40 text-[11px] font-bold px-2.5 py-0.5 rounded-full">
                      {searchedStudent.group}
                    </span>
                  )}
                </div>

                <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight text-white">
                  {searchedStudent.nameEn}
                </h2>
                {searchedStudent.nameBn && (
                  <p className="text-sm text-blue-200 font-medium">{searchedStudent.nameBn}</p>
                )}

                <div className="flex flex-wrap items-center justify-center sm:justify-start gap-3 text-xs text-slate-300 pt-1">
                  <span>
                    <strong className="text-white">Class:</strong> {studentClassName} ({studentSectionName})
                  </span>
                  {searchedStudent.shift && (
                    <span>
                      • <strong className="text-white">Shift:</strong> {searchedStudent.shift}
                    </span>
                  )}
                  {searchedStudent.group && (
                    <span>
                      • <strong className="text-white">Group:</strong> {searchedStudent.group}
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* Parents Information & Today's Live Attendance */}
            <div className="p-6 space-y-6">
              {/* Parents Info */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-4">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 block">
                    {language === 'bn' ? 'পিতার নাম (Father’s Name)' : "Father's Name"}
                  </span>
                  <p className="text-base font-bold text-slate-900 mt-1">
                    {searchedStudent.fatherName || searchedStudent.guardianName || 'N/A'}
                  </p>
                </div>

                <div className="bg-slate-50 border border-slate-200 rounded-xl p-4">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 block">
                    {language === 'bn' ? 'মাতার নাম (Mother’s Name)' : "Mother's Name"}
                  </span>
                  <p className="text-base font-bold text-slate-900 mt-1">
                    {searchedStudent.motherName || 'N/A'}
                  </p>
                </div>
              </div>

              {/* Today's Live Attendance Banner */}
              <div
                className={`rounded-2xl border-2 p-5 flex flex-col sm:flex-row items-center justify-between gap-4 ${
                  todayInfo.status === 'present'
                    ? 'bg-emerald-50/80 border-emerald-400 text-emerald-950'
                    : todayInfo.status === 'late'
                    ? 'bg-amber-50/80 border-amber-400 text-amber-950'
                    : todayInfo.status === 'absent'
                    ? 'bg-rose-50/80 border-rose-300 text-rose-950'
                    : 'bg-slate-50 border-slate-300 text-slate-800'
                }`}
              >
                <div className="flex items-center gap-3.5">
                  {todayInfo.status === 'present' ? (
                    <div className="w-12 h-12 rounded-2xl bg-emerald-600 text-white flex items-center justify-center shrink-0 shadow-sm">
                      <CheckCircle2 className="w-7 h-7" />
                    </div>
                  ) : todayInfo.status === 'late' ? (
                    <div className="w-12 h-12 rounded-2xl bg-amber-500 text-white flex items-center justify-center shrink-0 shadow-sm">
                      <Clock className="w-7 h-7" />
                    </div>
                  ) : todayInfo.status === 'absent' ? (
                    <div className="w-12 h-12 rounded-2xl bg-rose-600 text-white flex items-center justify-center shrink-0 shadow-sm">
                      <XCircle className="w-7 h-7" />
                    </div>
                  ) : (
                    <div className="w-12 h-12 rounded-2xl bg-slate-500 text-white flex items-center justify-center shrink-0 shadow-sm">
                      <CalendarCheck className="w-7 h-7" />
                    </div>
                  )}

                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold uppercase tracking-wider opacity-80">
                        {language === 'bn'
                          ? `আজকের হাজিরা (${todayDate})`
                          : `Today's Attendance (${todayDate})`}
                      </span>
                      {isLoadingAttendance && (
                        <span className="text-[10px] font-mono opacity-70">Syncing...</span>
                      )}
                    </div>

                    <h3 className="text-lg sm:text-xl font-black mt-0.5">
                      {todayInfo.status === 'present'
                        ? language === 'bn'
                          ? 'উপস্থিত (Present)'
                          : 'PRESENT'
                        : todayInfo.status === 'late'
                        ? language === 'bn'
                          ? 'বিলম্বে উপস্থিত (Late)'
                          : 'LATE PRESENT'
                        : todayInfo.status === 'absent'
                        ? language === 'bn'
                          ? 'অনুপস্থিত (Absent)'
                          : 'ABSENT'
                        : language === 'bn'
                        ? 'এখনো হাজিরা এন্ট্রি হয়নি (Not Marked Yet)'
                        : 'NOT MARKED YET'}
                    </h3>

                    {todayInfo.time && (
                      <p className="text-xs font-mono font-bold mt-1 flex items-center gap-1">
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>
                          {language === 'bn'
                            ? `স্কুলে প্রবেশ / স্ক্যান সময়: ${todayInfo.time}`
                            : `Card Scan / Check-in Time: ${todayInfo.time}`}
                        </span>
                      </p>
                    )}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={fetchLiveAttendance}
                  className="px-3.5 py-2 bg-white hover:bg-slate-100 text-slate-800 border border-slate-300 rounded-xl text-xs font-bold shadow-2xs cursor-pointer transition shrink-0"
                >
                  {language === 'bn' ? 'রিফ্রেশ করুন' : 'Refresh Status'}
                </button>
              </div>

              {/* Overall Session Attendance Summary */}
              {summaryInfo.totalDays > 0 && (
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-4">
                  <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wider mb-3 flex items-center gap-1.5">
                    <Award className="w-4 h-4 text-blue-600" />
                    <span>
                      {language === 'bn'
                        ? 'মোট উপস্থিতির সংক্ষিপ্ত হিসাব'
                        : 'Recorded Attendance Summary'}
                    </span>
                  </h4>
                  <div className="grid grid-cols-3 gap-3 text-center">
                    <div className="bg-white border border-emerald-200 rounded-lg p-2.5">
                      <span className="text-[11px] text-emerald-700 font-semibold block">Present</span>
                      <strong className="text-lg font-black text-emerald-800">
                        {summaryInfo.totalPresent}
                      </strong>
                    </div>
                    <div className="bg-white border border-amber-200 rounded-lg p-2.5">
                      <span className="text-[11px] text-amber-700 font-semibold block">Late</span>
                      <strong className="text-lg font-black text-amber-800">
                        {summaryInfo.totalLate}
                      </strong>
                    </div>
                    <div className="bg-white border border-rose-200 rounded-lg p-2.5">
                      <span className="text-[11px] text-rose-700 font-semibold block">Absent</span>
                      <strong className="text-lg font-black text-rose-800">
                        {summaryInfo.totalAbsent}
                      </strong>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
