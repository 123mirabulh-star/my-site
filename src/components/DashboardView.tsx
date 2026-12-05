import React, { useMemo, useState, useEffect } from 'react';
import {
  Users,
  GraduationCap,
  Briefcase,
  DollarSign,
  TrendingDown,
  CalendarCheck,
  UserPlus,
  AlertCircle,
  Award,
  BookOpen,
  Download,
  Bell,
  CheckCircle2,
  ChevronRight,
  Search,
  Edit3,
  Save,
  X,
  Camera,
  Upload,
  Layers,
  Hash,
  Boxes,
  UserCheck
} from 'lucide-react';
import { Student } from '../types';
import {
  AppDatabase,
  logAuditAction,
  classSupportsGroups,
  getGroupsForClass,
  getSectionsForClass,
  getSectionName
} from '../services/storage';
import { compressImage } from '../utils/imageCompressor';
import { NavItemKey } from './Sidebar';

import { useLanguage } from '../context/LanguageContext';

interface DashboardViewProps {
  db: AppDatabase;
  onUpdateDb?: (updated: AppDatabase) => void;
  onNavigate: (key: NavItemKey) => void;
  onOpenZipModal: () => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  db,
  onUpdateDb,
  onNavigate,
  onOpenZipModal
}) => {
  const { language, t, formatNumber } = useLanguage();

  // Safe Fallback Arrays to prevent undefined filter/reduce crashes
  const students = useMemo(() => Array.isArray(db?.students) ? db.students : [], [db?.students]);
  const teachers = useMemo(() => Array.isArray(db?.teachers) ? db.teachers : [], [db?.teachers]);
  const staff = useMemo(() => Array.isArray(db?.staff) ? db.staff : [], [db?.staff]);
  const feePayments = useMemo(() => Array.isArray(db?.feePayments) ? db.feePayments : [], [db?.feePayments]);
  const transactions = useMemo(() => Array.isArray(db?.transactions) ? db.transactions : [], [db?.transactions]);
  const classes = useMemo(() => Array.isArray(db?.classes) ? db.classes : [], [db?.classes]);
  const groups = useMemo(() => Array.isArray(db?.groups) ? db.groups : [], [db?.groups]);
  const shifts = useMemo(() => Array.isArray(db?.shifts) ? db.shifts : [], [db?.shifts]);
  const academicYears = useMemo(() => Array.isArray(db?.academicYears) ? db.academicYears : [], [db?.academicYears]);
  const notices = useMemo(() => Array.isArray(db?.notices) ? db.notices : [], [db?.notices]);

  // Quick Student Search & Edit State on Dashboard
  const [lookupClassId, setLookupClassId] = useState<string>(classes[0]?.id || '');
  const [lookupGroup, setLookupGroup] = useState<string>('');
  const [lookupQuery, setLookupQuery] = useState<string>('');
  const [foundStudent, setFoundStudent] = useState<Student | null>(null);
  const [isEditingFoundStudent, setIsEditingFoundStudent] = useState<boolean>(false);
  const [editDraft, setEditDraft] = useState<Student | null>(null);
  const [lookupError, setLookupError] = useState<string>('');
  const [lookupSuccess, setLookupSuccess] = useState<string>('');

  const lookupClassObj = useMemo(() => {
    return classes.find(c => c.id === lookupClassId) || null;
  }, [lookupClassId, classes]);

  const lookupAvailableGroups = useMemo(() => {
    if (!lookupClassObj || !classSupportsGroups(lookupClassObj)) return [];
    return getGroupsForClass(lookupClassObj, groups);
  }, [lookupClassObj, groups]);

  useEffect(() => {
    if (!lookupClassId && classes.length > 0) {
      setLookupClassId(classes[0].id);
    }
  }, [classes, lookupClassId]);

  useEffect(() => {
    if (lookupAvailableGroups.length > 0) {
      if (!lookupGroup || !lookupAvailableGroups.some(g => g.name === lookupGroup)) {
        setLookupGroup(lookupAvailableGroups[0].name);
      }
    } else {
      setLookupGroup('');
    }
  }, [lookupClassId, lookupAvailableGroups]);

  const handleDashboardStudentSearch = (e: React.FormEvent) => {
    e.preventDefault();
    setLookupError('');
    setLookupSuccess('');
    setIsEditingFoundStudent(false);
    setEditDraft(null);

    if (!lookupClassId) {
      setLookupError(language === 'bn' ? 'অনুগ্রহ করে শ্রেণি নির্বাচন করুন।' : 'Please select a class.');
      setFoundStudent(null);
      return;
    }

    const q = lookupQuery.trim();
    if (!q) {
      setLookupError(
        language === 'bn'
          ? 'ক্লাস রোল অথবা স্টুডেন্ট আইডি লিখুন।'
          : 'Please enter Class Roll Number or Student ID.'
      );
      setFoundStudent(null);
      return;
    }

    const normalized = q.toLowerCase();
    const numericRoll = /^\d+$/.test(q) ? Number(q) : null;

    // 1. Direct match by Student ID or Admission No within selected class
    let matched = students.find(st => {
      if (!st || st.status === 'archived') return false;
      if (st.classId !== lookupClassId) return false;
      return (
        (st.studentId || '').toLowerCase() === normalized ||
        (st.id || '').toLowerCase() === normalized ||
        (st.admissionNo || '').toLowerCase() === normalized
      );
    });

    // 2. Match by Class Roll + Group (for Nine / Ten)
    if (!matched && numericRoll !== null) {
      matched = students.find(st => {
        if (!st || st.status === 'archived') return false;
        if (st.classId !== lookupClassId) return false;
        if (Number(st.rollNo) !== numericRoll) return false;

        if (lookupAvailableGroups.length > 0 && lookupGroup) {
          return (st.group || '').toLowerCase() === lookupGroup.toLowerCase();
        }
        return true;
      });
    }

    if (!matched) {
      setFoundStudent(null);
      setLookupError(
        language === 'bn'
          ? 'নির্বাচিত শ্রেণিতে এই রোল নম্বর বা স্টুডেন্ট আইডির কোনো শিক্ষার্থী পাওয়া যায়নি।'
          : 'No active student found in selected class with this Roll or Student ID.'
      );
      return;
    }

    setFoundStudent(matched);
  };

  const handleStartDashboardEdit = () => {
    if (!foundStudent) return;
    const rawDob = (foundStudent as any).dateOfBirth || (foundStudent as any).dob || '';
    const formattedDob = rawDob.includes('T') ? rawDob.split('T')[0] : rawDob;

    setEditDraft({
      ...foundStudent,
      dateOfBirth: formattedDob,
      bloodGroup: foundStudent.bloodGroup || 'N/A',
      gender: foundStudent.gender || 'Male'
    });
    setIsEditingFoundStudent(true);
    setLookupError('');
    setLookupSuccess('');
  };

  const handleSaveDashboardStudent = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editDraft || !foundStudent) return;

    if (!onUpdateDb) {
      setLookupError('Database update handler is not connected.');
      return;
    }

    if (!editDraft.nameEn.trim()) {
      setLookupError('Student full name is required.');
      return;
    }

    const targetCls = classes.find(c => c.id === editDraft.classId);
    const supportsGrp = classSupportsGroups(targetCls);
    const validGrps = getGroupsForClass(targetCls, groups);

    const updatedRecord: Student = {
      ...editDraft,
      nameEn: editDraft.nameEn.trim(),
      rollNo: Number(editDraft.rollNo) || 1,
      admissionNo: editDraft.admissionNo.trim(),
      fatherName: editDraft.fatherName?.trim() || undefined,
      motherName: editDraft.motherName?.trim() || undefined,
      studentBirthRegNo: editDraft.studentBirthRegNo?.trim() || undefined,
      guardianName:
        editDraft.guardianName.trim() ||
        editDraft.fatherName?.trim() ||
        editDraft.motherName?.trim() ||
        'Guardian',
      guardianPhone: editDraft.guardianPhone.trim(),
      address: editDraft.address.trim(),
      biometricDeviceId: editDraft.biometricDeviceId ? String(editDraft.biometricDeviceId).trim() || undefined : undefined,
      biometric_device_id: editDraft.biometricDeviceId ? String(editDraft.biometricDeviceId).trim() || undefined : undefined,
      group:
        supportsGrp && validGrps.length > 0
          ? editDraft.group && validGrps.some(g => g.name === editDraft.group)
            ? editDraft.group
            : validGrps[0].name
          : undefined
    };

    const updatedStudents = students.map(s => (s.id === updatedRecord.id ? updatedRecord : s));

    let updatedDb: AppDatabase = {
      ...db,
      students: updatedStudents
    };

    updatedDb = logAuditAction(
      updatedDb,
      'UPDATE_STUDENT',
      `Updated full profile from Dashboard for ${updatedRecord.nameEn} (${updatedRecord.studentId})`
    );

    onUpdateDb(updatedDb);
    setFoundStudent(updatedRecord);
    setIsEditingFoundStudent(false);
    setEditDraft(null);
    setLookupSuccess(
      language === 'bn'
        ? `"${updatedRecord.nameEn}"-এর সকল তথ্য সফলভাবে আপডেট ও সেভ হয়েছে!`
        : `Student profile for "${updatedRecord.nameEn}" updated and saved to database!`
    );
  };

  // শুধুমাত্র বর্তমান সক্রিয় (Active / ডিলিট বা আর্কাইভ হয়নি এমন) শিক্ষার্থীদের রেজাল্ট ফিল্টার করা হচ্ছে
  const results = useMemo(() => {
    const rawResults = Array.isArray(db?.results) ? db.results : [];
    const activeStudents = students.filter(s => s && s.status !== 'archived');

    return rawResults.filter(res => {
      if (!res) return false;
      return activeStudents.some(
        st =>
          (res.studentId && (st.id === res.studentId || st.studentId === res.studentId)) ||
          (res.studentRoll && st.rollNo === res.studentRoll && (!res.classId || st.classId === res.classId))
      );
    });
  }, [db?.results, students]);

  const schoolSettings = db?.schoolSettings || {
    nameEn: 'Shahid Kalam Smrity Biddanicketon',
    nameBn: 'শহীদ কালাম স্মৃতি বিদ্যানিকেতন',
    currentAcademicYear: '2026',
    address: 'Gazipur, Bangladesh',
    eiin: '0'
  };

  const totalStudents = useMemo(() => {
    return students.filter(s => s && s.status !== 'archived').length;
  }, [students]);

  const totalTeachers = useMemo(() => {
    return teachers.filter(t => t && t.status !== 'archived').length;
  }, [teachers]);

  const totalStaff = useMemo(() => {
    return staff.filter(s => s && s.status !== 'archived').length;
  }, [staff]);

  const totalFeesCollected = useMemo(() => {
    return feePayments.reduce((acc, p) => acc + (p?.amountPaid || 0), 0);
  }, [feePayments]);

  const totalOutstandingFees = useMemo(() => {
    return students.reduce((acc, s) => acc + (s?.duesAmount || 0), 0);
  }, [students]);

  const totalExpenses = useMemo(() => {
    return transactions
      .filter(t => t?.type === 'expense')
      .reduce((acc, t) => acc + (t?.amount || 0), 0);
  }, [transactions]);

  const totalIncome = useMemo(() => {
    return transactions
      .filter(t => t?.type === 'income')
      .reduce((acc, t) => acc + (t?.amount || 0), 0);
  }, [transactions]);

  const netBalance = (totalIncome + totalFeesCollected) - totalExpenses;

  const defaulters = useMemo(() => {
    return students.filter(s => (s?.duesAmount || 0) > 0);
  }, [students]);

  const activeNotices = notices.slice(0, 4);

  return (
    <div className="space-y-6">
      {/* Welcome Banner */}
      <div className="bg-gradient-to-r from-[#101B35] via-[#1a2b54] to-blue-900 text-white rounded-2xl p-6 shadow-md relative overflow-hidden">
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="text-xs bg-blue-500/30 text-blue-200 px-2 py-0.5 rounded font-mono font-medium">
                {language === 'bn' ? 'শিক্ষা বর্ষ:' : 'Academic Session:'} {formatNumber(schoolSettings.currentAcademicYear || '2026', language)}
              </span>
              <span className="text-xs bg-emerald-500/30 text-emerald-300 px-2 py-0.5 rounded font-medium">
                {language === 'bn' ? 'জাতীয় শিক্ষাক্রম ও বোর্ড অনুমোদিত' : 'Standard Board Curriculum'}
              </span>
            </div>
            <h1 className="text-2xl font-bold tracking-tight">
              {language === 'bn' && schoolSettings.nameBn ? schoolSettings.nameBn : schoolSettings.nameEn}
            </h1>
            <p className="text-sm text-blue-200 mt-0.5">
              {language === 'bn' ? 'ক্যাম্পাস:' : 'Campus:'} {schoolSettings.address} • {t('nav.eiin')}: {formatNumber(schoolSettings.eiin || 0, language)}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              onClick={() => onNavigate('marks_entry')}
              className="bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold px-3.5 py-2 rounded-lg flex items-center gap-1.5 transition-colors shadow-xs cursor-pointer"
            >
              <Award className="w-4 h-4" />
              {language === 'bn' ? 'নম্বর এন্ট্রি' : 'Enter Marks'}
            </button>
            <button
              onClick={() => onNavigate('results')}
              className="bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold px-3.5 py-2 rounded-lg flex items-center gap-1.5 transition-colors shadow-xs cursor-pointer"
            >
              <Award className="w-4 h-4" />
              {language === 'bn' ? 'ফলাফল তৈরি' : 'Generate Results'}
            </button>
          </div>
        </div>
      </div>

      {/* Quick Student Search & Full Admission Profile Editor */}
      <div className="bg-white rounded-2xl border border-blue-200 shadow-2xs p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-gray-100 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-700 flex items-center justify-center font-bold">
              <UserCheck className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-gray-900">
                {language === 'bn'
                  ? 'দ্রুত শিক্ষার্থী অনুসন্ধান ও তথ্য সম্পাদনা (Quick Student Search & Edit)'
                  : 'Quick Student Lookup & Full Admission Profile Editor'}
              </h3>
              <p className="text-xs text-gray-500">
                {language === 'bn'
                  ? 'শ্রেণি এবং ক্লাস রোল বা স্টুডেন্ট আইডি দিয়ে সার্চ করে ভর্তির সকল তথ্য দেখুন ও প্রয়োজনে এডিট করে সেভ করুন।'
                  : 'Search by Class and Roll Number or Student ID to view complete admission records with photo and edit directly.'}
              </p>
            </div>
          </div>

          {foundStudent && (
            <button
              type="button"
              onClick={() => {
                setFoundStudent(null);
                setIsEditingFoundStudent(false);
                setEditDraft(null);
                setLookupQuery('');
                setLookupError('');
                setLookupSuccess('');
              }}
              className="text-xs font-bold text-gray-500 hover:text-rose-600 flex items-center gap-1 self-end sm:self-auto cursor-pointer"
            >
              <X className="w-4 h-4" />
              <span>{language === 'bn' ? 'বন্ধ করুন' : 'Clear'}</span>
            </button>
          )}
        </div>

        <form onSubmit={handleDashboardStudentSearch} className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end text-xs">
          <div className={lookupAvailableGroups.length > 0 ? 'sm:col-span-4' : 'sm:col-span-5'}>
            <label className="block font-bold text-gray-700 mb-1 flex items-center gap-1">
              <Layers className="w-3.5 h-3.5 text-blue-600" />
              <span>{language === 'bn' ? 'শ্রেণি (Class) *' : 'Select Class *'}</span>
            </label>
            <select
              value={lookupClassId}
              onChange={e => setLookupClassId(e.target.value)}
              className="w-full bg-gray-50 border border-gray-300 rounded-xl px-3 py-2.5 font-bold text-gray-900 focus:bg-white focus:ring-2 focus:ring-blue-500"
            >
              <option value="">-- Select Class --</option>
              {classes.map(cls => (
                <option key={cls.id} value={cls.id}>
                  {cls.nameEn}
                </option>
              ))}
            </select>
          </div>

          {lookupAvailableGroups.length > 0 && (
            <div className="sm:col-span-3">
              <label className="block font-bold text-indigo-900 mb-1 flex items-center gap-1">
                <Boxes className="w-3.5 h-3.5 text-indigo-600" />
                <span>{language === 'bn' ? 'বিভাগ (Group) *' : 'Group *'}</span>
              </label>
              <select
                value={lookupGroup}
                onChange={e => setLookupGroup(e.target.value)}
                className="w-full bg-indigo-50/70 border border-indigo-300 rounded-xl px-3 py-2.5 font-bold text-indigo-950 focus:bg-white focus:ring-2 focus:ring-indigo-500"
              >
                {lookupAvailableGroups.map(grp => (
                  <option key={grp.id} value={grp.name}>
                    {grp.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className={lookupAvailableGroups.length > 0 ? 'sm:col-span-3' : 'sm:col-span-5'}>
            <label className="block font-bold text-gray-700 mb-1 flex items-center gap-1">
              <Hash className="w-3.5 h-3.5 text-indigo-600" />
              <span>{language === 'bn' ? 'ক্লাস রোল অথবা স্টুডেন্ট আইডি *' : 'Class Roll or Student ID *'}</span>
            </label>
            <input
              type="text"
              value={lookupQuery}
              onChange={e => setLookupQuery(e.target.value)}
              placeholder={language === 'bn' ? 'যেমন: 1 বা STD-2026-...' : 'e.g. 1 or STD-2026-...'}
              className="w-full bg-gray-50 border border-gray-300 rounded-xl px-3 py-2.5 font-bold text-gray-900 focus:bg-white focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div className="sm:col-span-2">
            <button
              type="submit"
              className="w-full bg-blue-600 hover:bg-blue-700 text-white font-bold py-2.5 px-4 rounded-xl shadow-xs flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
            >
              <Search className="w-4 h-4" />
              <span>{language === 'bn' ? 'সার্চ' : 'Search'}</span>
            </button>
          </div>
        </form>

        {lookupError && (
          <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-bold flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{lookupError}</span>
          </div>
        )}

        {lookupSuccess && (
          <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-300 text-emerald-900 text-xs font-bold flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{lookupSuccess}</span>
          </div>
        )}

        {/* Found Student Complete Admission Profile View */}
        {foundStudent && !isEditingFoundStudent && (
          <div className="border border-blue-200 rounded-2xl overflow-hidden bg-slate-50/50">
            <div className="bg-gradient-to-r from-slate-900 to-blue-950 text-white p-4 sm:p-5 flex flex-col sm:flex-row items-center justify-between gap-4">
              <div className="flex flex-col sm:flex-row items-center gap-4 text-center sm:text-left">
                <div className="w-20 h-24 rounded-xl bg-white/10 border-2 border-amber-400 overflow-hidden shrink-0 flex items-center justify-center">
                  {foundStudent.photoUrl ? (
                    <img
                      src={foundStudent.photoUrl}
                      alt={foundStudent.nameEn}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <span className="text-2xl font-black text-amber-300">
                      {foundStudent.nameEn.charAt(0)}
                    </span>
                  )}
                </div>
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
                    <span className="bg-amber-400 text-slate-950 text-[11px] font-black px-2.5 py-0.5 rounded-full font-mono">
                      ROLL #{foundStudent.rollNo}
                    </span>
                    <span className="bg-blue-800 text-blue-100 text-[11px] font-mono font-bold px-2.5 py-0.5 rounded-full">
                      {foundStudent.studentId}
                    </span>
                    <span className="bg-slate-800 text-slate-200 text-[11px] font-mono px-2.5 py-0.5 rounded-full">
                      Adm: {foundStudent.admissionNo}
                    </span>
                  </div>
                  <h4 className="text-lg font-extrabold text-white">{foundStudent.nameEn}</h4>
                  <p className="text-xs text-blue-200">
                    Class: <strong>{classes.find(c => c.id === foundStudent.classId)?.nameEn}</strong> • Section:{' '}
                    <strong>{getSectionName(foundStudent.sectionId, foundStudent.classId, db)}</strong>
                    {foundStudent.shift ? ` • Shift: ${foundStudent.shift}` : ''}
                    {foundStudent.group ? ` • Group: ${foundStudent.group}` : ''}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={handleStartDashboardEdit}
                className="bg-amber-400 hover:bg-amber-300 text-slate-950 font-extrabold text-xs px-4 py-2.5 rounded-xl flex items-center gap-1.5 shadow-sm cursor-pointer shrink-0"
              >
                <Edit3 className="w-4 h-4" />
                <span>{language === 'bn' ? 'তথ্য এডিট করুন' : 'Edit All Info'}</span>
              </button>
            </div>

            <div className="p-4 sm:p-5 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 text-xs">
              <div className="bg-white p-3 rounded-xl border border-gray-200">
                <span className="text-[10px] font-bold uppercase text-gray-400 block">Academic Session</span>
                <strong className="text-gray-900 font-mono">{foundStudent.academicYear || '2026'}</strong>
              </div>
              <div className="bg-white p-3 rounded-xl border border-gray-200">
                <span className="text-[10px] font-bold uppercase text-gray-400 block">Date of Birth</span>
                <strong className="text-gray-900 font-mono">{foundStudent.dateOfBirth || 'N/A'}</strong>
              </div>
              <div className="bg-white p-3 rounded-xl border border-gray-200">
                <span className="text-[10px] font-bold uppercase text-gray-400 block">Gender & Blood Group</span>
                <strong className="text-gray-900">
                  {foundStudent.gender || 'N/A'} • {foundStudent.bloodGroup || 'N/A'}
                </strong>
              </div>
              <div className="bg-white p-3 rounded-xl border border-gray-200">
                <span className="text-[10px] font-bold uppercase text-gray-400 block">Birth Registration No</span>
                <strong className="text-gray-900 font-mono">{foundStudent.studentBirthRegNo || 'N/A'}</strong>
              </div>
              <div className="bg-white p-3 rounded-xl border border-gray-200">
                <span className="text-[10px] font-bold uppercase text-gray-400 block">Father's Name</span>
                <strong className="text-gray-900">{foundStudent.fatherName || 'N/A'}</strong>
              </div>
              <div className="bg-white p-3 rounded-xl border border-gray-200">
                <span className="text-[10px] font-bold uppercase text-gray-400 block">Mother's Name</span>
                <strong className="text-gray-900">{foundStudent.motherName || 'N/A'}</strong>
              </div>
              <div className="bg-white p-3 rounded-xl border border-gray-200">
                <span className="text-[10px] font-bold uppercase text-gray-400 block">Primary Guardian</span>
                <strong className="text-gray-900">
                  {foundStudent.guardianName} ({foundStudent.guardianRelation || 'Guardian'})
                </strong>
              </div>
              <div className="bg-white p-3 rounded-xl border border-gray-200">
                <span className="text-[10px] font-bold uppercase text-gray-400 block">Contact Phone</span>
                <strong className="text-gray-900 font-mono">{foundStudent.guardianPhone || 'N/A'}</strong>
              </div>
              <div className="bg-white p-3 rounded-xl border border-gray-200 sm:col-span-2 md:col-span-3">
                <span className="text-[10px] font-bold uppercase text-gray-400 block">Residential Address</span>
                <strong className="text-gray-900">{foundStudent.address || 'N/A'}</strong>
              </div>
              <div className="bg-white p-3 rounded-xl border border-gray-200">
                <span className="text-[10px] font-bold uppercase text-gray-400 block">Biometric Device ID</span>
                <strong className="text-gray-900 font-mono">{foundStudent.biometricDeviceId || 'Not Set'}</strong>
              </div>
            </div>
          </div>
        )}

        {/* Full Admission Profile Edit Form on Dashboard */}
        {foundStudent && isEditingFoundStudent && editDraft && (
          <form
            onSubmit={handleSaveDashboardStudent}
            className="border-2 border-blue-400 rounded-2xl p-5 bg-blue-50/30 space-y-4 text-xs"
          >
            <div className="flex items-center justify-between border-b border-blue-200 pb-3">
              <h4 className="font-bold text-blue-950 text-sm flex items-center gap-1.5">
                <Edit3 className="w-4 h-4 text-blue-600" />
                <span>Editing Complete Admission Record: {foundStudent.nameEn}</span>
              </h4>
              <button
                type="button"
                onClick={() => {
                  setIsEditingFoundStudent(false);
                  setEditDraft(null);
                }}
                className="text-gray-500 hover:text-gray-800 p-1 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Photo Upload / Change */}
            <div className="bg-white border border-blue-200 rounded-xl p-3.5 flex items-center gap-4">
              <div className="w-16 h-20 rounded-xl bg-gray-100 border border-gray-300 overflow-hidden shrink-0 flex items-center justify-center font-bold text-blue-700 text-lg">
                {editDraft.photoUrl ? (
                  <img src={editDraft.photoUrl} alt={editDraft.nameEn} className="w-full h-full object-cover" />
                ) : (
                  editDraft.nameEn.charAt(0)
                )}
              </div>
              <div className="space-y-1.5">
                <div className="font-bold text-gray-900 flex items-center gap-1">
                  <Camera className="w-3.5 h-3.5 text-blue-600" />
                  <span>Student Passport Photo</span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <label className="cursor-pointer bg-blue-600 hover:bg-blue-500 text-white font-bold px-3 py-1.5 rounded-lg inline-flex items-center gap-1.5">
                    <Upload className="w-3.5 h-3.5" />
                    <span>{editDraft.photoUrl ? 'Change Photo' : 'Upload Photo'}</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={async e => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        try {
                          const compressed = await compressImage(file, 300, 300, 0.8);
                          setEditDraft(prev => (prev ? { ...prev, photoUrl: compressed } : null));
                        } catch (err: any) {
                          setLookupError(err?.message || 'Failed to process photo.');
                        }
                      }}
                    />
                  </label>
                  {editDraft.photoUrl && (
                    <button
                      type="button"
                      onClick={() => setEditDraft(prev => (prev ? { ...prev, photoUrl: '' } : null))}
                      className="px-2.5 py-1.5 bg-white hover:bg-rose-50 text-rose-600 border border-rose-200 rounded-lg font-bold cursor-pointer"
                    >
                      Remove Photo
                    </button>
                  )}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
              <div>
                <label className="block font-bold text-gray-700 mb-1">Student Full Name *</label>
                <input
                  type="text"
                  required
                  value={editDraft.nameEn}
                  onChange={e => setEditDraft({ ...editDraft, nameEn: e.target.value })}
                  className="w-full bg-white border border-gray-300 rounded-lg p-2 font-bold"
                />
              </div>

              <div>
                <label className="block font-bold text-gray-700 mb-1">Roll Number *</label>
                <input
                  type="number"
                  min="1"
                  required
                  value={editDraft.rollNo}
                  onChange={e => setEditDraft({ ...editDraft, rollNo: parseInt(e.target.value) || 1 })}
                  className="w-full bg-white border border-gray-300 rounded-lg p-2 font-mono font-bold"
                />
              </div>

              <div>
                <label className="block font-bold text-gray-700 mb-1">Admission No *</label>
                <input
                  type="text"
                  required
                  value={editDraft.admissionNo}
                  onChange={e => setEditDraft({ ...editDraft, admissionNo: e.target.value })}
                  className="w-full bg-white border border-gray-300 rounded-lg p-2 font-mono font-bold"
                />
              </div>

              <div>
                <label className="block font-bold text-gray-700 mb-1">Academic Session *</label>
                <select
                  value={editDraft.academicYear}
                  onChange={e => setEditDraft({ ...editDraft, academicYear: e.target.value })}
                  className="w-full bg-white border border-gray-300 rounded-lg p-2 font-bold"
                >
                  {academicYears.map(ay => (
                    <option key={ay.id} value={ay.year}>
                      {ay.year}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-bold text-gray-700 mb-1">Class *</label>
                <select
                  value={editDraft.classId}
                  onChange={e => {
                    const newClsId = e.target.value;
                    const newCls = classes.find(c => c.id === newClsId);
                    const validGrps = getGroupsForClass(newCls, groups);
                    const clsSections = getSectionsForClass(newClsId, db);
                    setEditDraft({
                      ...editDraft,
                      classId: newClsId,
                      sectionId: clsSections[0]?.id || '',
                      group: validGrps.length > 0 ? validGrps[0].name : undefined
                    });
                  }}
                  className="w-full bg-white border border-gray-300 rounded-lg p-2 font-bold"
                >
                  {classes.map(c => (
                    <option key={c.id} value={c.id}>
                      {c.nameEn}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-bold text-gray-700 mb-1">Section *</label>
                <select
                  value={editDraft.sectionId}
                  onChange={e => setEditDraft({ ...editDraft, sectionId: e.target.value })}
                  className="w-full bg-white border border-gray-300 rounded-lg p-2 font-bold"
                >
                  {getSectionsForClass(editDraft.classId, db).map(s => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-bold text-gray-700 mb-1">Shift *</label>
                <select
                  value={editDraft.shift || 'Morning'}
                  onChange={e => setEditDraft({ ...editDraft, shift: e.target.value })}
                  className="w-full bg-white border border-gray-300 rounded-lg p-2 font-bold"
                >
                  <option value="Morning">Morning</option>
                  <option value="Day">Day</option>
                  {shifts
                    .filter(sh => !sh.name.toLowerCase().includes('morning') && !sh.name.toLowerCase().includes('day'))
                    .map(sh => (
                      <option key={sh.id} value={sh.name}>
                        {sh.name}
                      </option>
                    ))}
                </select>
              </div>

              {(() => {
                const editClsObj = classes.find(c => c.id === editDraft.classId);
                const validGrps = getGroupsForClass(editClsObj, groups);
                if (validGrps.length === 0) return null;
                return (
                  <div>
                    <label className="block font-bold text-indigo-900 mb-1">Academic Group *</label>
                    <select
                      value={editDraft.group || validGrps[0]?.name || ''}
                      onChange={e => setEditDraft({ ...editDraft, group: e.target.value })}
                      className="w-full bg-indigo-50 border border-indigo-300 rounded-lg p-2 font-bold text-indigo-950"
                    >
                      {validGrps.map(grp => (
                        <option key={grp.id} value={grp.name}>
                          {grp.name}
                        </option>
                      ))}
                    </select>
                  </div>
                );
              })()}

              <div>
                <label className="block font-bold text-gray-700 mb-1">Date of Birth</label>
                <input
                  type="date"
                  value={editDraft.dateOfBirth || ''}
                  onChange={e => setEditDraft({ ...editDraft, dateOfBirth: e.target.value })}
                  className="w-full bg-white border border-gray-300 rounded-lg p-2 font-mono"
                />
              </div>

              <div>
                <label className="block font-bold text-gray-700 mb-1">Gender</label>
                <select
                  value={editDraft.gender || 'Male'}
                  onChange={e => setEditDraft({ ...editDraft, gender: e.target.value as any })}
                  className="w-full bg-white border border-gray-300 rounded-lg p-2 font-bold"
                >
                  <option value="Male">Male</option>
                  <option value="Female">Female</option>
                  <option value="Other">Other</option>
                </select>
              </div>

              <div>
                <label className="block font-bold text-gray-700 mb-1">Blood Group</label>
                <select
                  value={editDraft.bloodGroup || 'N/A'}
                  onChange={e => setEditDraft({ ...editDraft, bloodGroup: e.target.value })}
                  className="w-full bg-white border border-gray-300 rounded-lg p-2 font-bold"
                >
                  <option value="N/A">N/A</option>
                  <option value="A+">A+</option>
                  <option value="A-">A-</option>
                  <option value="B+">B+</option>
                  <option value="B-">B-</option>
                  <option value="O+">O+</option>
                  <option value="O-">O-</option>
                  <option value="AB+">AB+</option>
                  <option value="AB-">AB-</option>
                </select>
              </div>

              <div>
                <label className="block font-bold text-gray-700 mb-1">Birth Registration No</label>
                <input
                  type="text"
                  value={editDraft.studentBirthRegNo || ''}
                  onChange={e => setEditDraft({ ...editDraft, studentBirthRegNo: e.target.value })}
                  className="w-full bg-white border border-gray-300 rounded-lg p-2 font-mono"
                />
              </div>

              <div>
                <label className="block font-bold text-gray-700 mb-1">Father's Name</label>
                <input
                  type="text"
                  value={editDraft.fatherName || ''}
                  onChange={e => setEditDraft({ ...editDraft, fatherName: e.target.value })}
                  className="w-full bg-white border border-gray-300 rounded-lg p-2 font-semibold"
                />
              </div>

              <div>
                <label className="block font-bold text-gray-700 mb-1">Mother's Name</label>
                <input
                  type="text"
                  value={editDraft.motherName || ''}
                  onChange={e => setEditDraft({ ...editDraft, motherName: e.target.value })}
                  className="w-full bg-white border border-gray-300 rounded-lg p-2 font-semibold"
                />
              </div>

              <div>
                <label className="block font-bold text-gray-700 mb-1">Primary Guardian Name</label>
                <input
                  type="text"
                  value={editDraft.guardianName || ''}
                  onChange={e => setEditDraft({ ...editDraft, guardianName: e.target.value })}
                  className="w-full bg-white border border-gray-300 rounded-lg p-2"
                />
              </div>

              <div>
                <label className="block font-bold text-gray-700 mb-1">Relationship</label>
                <input
                  type="text"
                  value={editDraft.guardianRelation || ''}
                  onChange={e => setEditDraft({ ...editDraft, guardianRelation: e.target.value })}
                  className="w-full bg-white border border-gray-300 rounded-lg p-2"
                />
              </div>

              <div>
                <label className="block font-bold text-gray-700 mb-1">Contact Phone</label>
                <input
                  type="text"
                  value={editDraft.guardianPhone || ''}
                  onChange={e => setEditDraft({ ...editDraft, guardianPhone: e.target.value })}
                  className="w-full bg-white border border-gray-300 rounded-lg p-2 font-mono"
                />
              </div>

              <div>
                <label className="block font-bold text-gray-700 mb-1">Biometric Device ID</label>
                <input
                  type="text"
                  value={editDraft.biometricDeviceId || ''}
                  onChange={e => setEditDraft({ ...editDraft, biometricDeviceId: e.target.value })}
                  className="w-full bg-white border border-gray-300 rounded-lg p-2 font-mono"
                />
              </div>

              <div className="sm:col-span-2 md:col-span-3 lg:col-span-4">
                <label className="block font-bold text-gray-700 mb-1">Residential Address</label>
                <input
                  type="text"
                  value={editDraft.address || ''}
                  onChange={e => setEditDraft({ ...editDraft, address: e.target.value })}
                  className="w-full bg-white border border-gray-300 rounded-lg p-2"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-blue-200">
              <button
                type="button"
                onClick={() => {
                  setIsEditingFoundStudent(false);
                  setEditDraft(null);
                }}
                className="px-4 py-2 bg-white border border-gray-300 rounded-xl text-gray-700 font-bold hover:bg-gray-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded-xl shadow-xs flex items-center gap-1.5 cursor-pointer"
              >
                <Save className="w-4 h-4" />
                <span>Save All Changes</span>
              </button>
            </div>
          </form>
        )}
      </div>

      {/* 8 Metric Statistics Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-xl p-4 border border-gray-200 shadow-2xs hover:shadow-md transition-shadow">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-gray-500 uppercase tracking-wider">
              {language === 'bn' ? 'অধ্যয়নরত শিক্ষার্থী' : 'Active Students'}
            </span>
            <div className="w-9 h-9 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
              <Users className="w-5 h-5" />
            </div>
          </div>
          <p className="text-2xl font-extrabold text-gray-900 mt-2">
            {formatNumber(totalStudents, language)}
          </p>
          <div className="flex items-center justify-between text-xs text-gray-500 mt-1">
            <span>{language === 'bn' ? `${formatNumber(classes.length, language)} টি শ্রেণিতে অন্তর্ভুক্ত` : `Enrolled in ${classes.length} classes`}</span>
            <button
              onClick={() => onNavigate('students')}
              className="text-blue-600 hover:underline font-medium text-[11px] cursor-pointer"
            >
              {language === 'bn' ? 'তালিকা দেখুন →' : 'View list →'}
            </button>
          </div>
        </div>

        <div className="bg-white rounded-xl p-4 border border-gray-200 shadow-2xs hover:shadow-md transition-shadow">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-gray-500 uppercase tracking-wider">
              {language === 'bn' ? 'আদায়কৃত ফি' : 'Fees Collected'}
            </span>
            <div className="w-9 h-9 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <DollarSign className="w-5 h-5" />
            </div>
          </div>
          <p className="text-2xl font-extrabold text-emerald-600 mt-2">
            {language === 'bn' ? `৳ ${formatNumber(totalFeesCollected.toLocaleString(), language)}` : `BDT ${totalFeesCollected.toLocaleString()}`}
          </p>
          <div className="flex items-center justify-between text-xs text-gray-500 mt-1">
            <span>{language === 'bn' ? `${formatNumber(feePayments.length, language)} টি লেনদেন` : `${feePayments.length} transactions`}</span>
            <button
              onClick={() => onNavigate('fee_collection')}
              className="text-emerald-700 hover:underline font-medium text-[11px] cursor-pointer"
            >
              {language === 'bn' ? 'ফি আদায় →' : 'Collect fee →'}
            </button>
          </div>
        </div>

        <div className="bg-white rounded-xl p-4 border border-gray-200 shadow-2xs hover:shadow-md transition-shadow">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-gray-500 uppercase tracking-wider">
              {language === 'bn' ? 'বকেয়া ফি' : 'Outstanding Dues'}
            </span>
            <div className="w-9 h-9 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center">
              <AlertCircle className="w-5 h-5" />
            </div>
          </div>
          <p className="text-2xl font-extrabold text-amber-600 mt-2">
            {language === 'bn' ? `৳ ${formatNumber(totalOutstandingFees.toLocaleString(), language)}` : `BDT ${totalOutstandingFees.toLocaleString()}`}
          </p>
          <div className="flex items-center justify-between text-xs text-gray-500 mt-1">
            <span>{language === 'bn' ? `${formatNumber(defaulters.length, language)} জন বকেয়াদার শিক্ষার্থী` : `${defaulters.length} student defaulters`}</span>
            <span className="text-amber-700 font-semibold text-[11px]">{language === 'bn' ? 'অনাদায়ী' : 'Pending'}</span>
          </div>
        </div>

        <div className="bg-white rounded-xl p-4 border border-gray-200 shadow-2xs hover:shadow-md transition-shadow">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-gray-500 uppercase tracking-wider">
              {language === 'bn' ? 'মোট ব্যয়' : 'Total Expenses'}
            </span>
            <div className="w-9 h-9 rounded-lg bg-red-50 text-red-600 flex items-center justify-center">
              <TrendingDown className="w-5 h-5" />
            </div>
          </div>
          <p className="text-2xl font-extrabold text-red-600 mt-2">
            {language === 'bn' ? `৳ ${formatNumber(totalExpenses.toLocaleString(), language)}` : `BDT ${totalExpenses.toLocaleString()}`}
          </p>
          <div className="flex items-center justify-between text-xs text-gray-500 mt-1">
            <span>{language === 'bn' ? 'বেতন, বিদ্যুৎ, ল্যাব ইত্যাদি' : 'Salaries, utilities, labs'}</span>
            <button
              onClick={() => onNavigate('income_expenses')}
              className="text-red-700 hover:underline font-medium text-[11px] cursor-pointer"
            >
              {language === 'bn' ? 'বিস্তারিত →' : 'Details →'}
            </button>
          </div>
        </div>

        <div className="bg-white rounded-xl p-4 border border-gray-200 shadow-2xs hover:shadow-md transition-shadow">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-gray-500 uppercase tracking-wider">
              {language === 'bn' ? 'শিক্ষকমণ্ডলী' : 'Faculty / Teachers'}
            </span>
            <div className="w-9 h-9 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center">
              <GraduationCap className="w-5 h-5" />
            </div>
          </div>
          <p className="text-2xl font-extrabold text-gray-900 mt-2">
            {formatNumber(totalTeachers, language)}
          </p>
          <p className="text-xs text-gray-500 mt-1">
            {language === 'bn' ? 'বিজ্ঞান, বাণিজ্য ও মানবিক শাখা' : 'Science, Commerce & Humanities'}
          </p>
        </div>

        <div className="bg-white rounded-xl p-4 border border-gray-200 shadow-2xs hover:shadow-md transition-shadow">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-gray-500 uppercase tracking-wider">
              {language === 'bn' ? 'কর্মচারীবৃন্দ' : 'Office Staff'}
            </span>
            <div className="w-9 h-9 rounded-lg bg-purple-50 text-purple-600 flex items-center justify-center">
              <Briefcase className="w-5 h-5" />
            </div>
          </div>
          <p className="text-2xl font-extrabold text-gray-900 mt-2">
            {formatNumber(totalStaff, language)}
          </p>
          <p className="text-xs text-gray-500 mt-1">
            {language === 'bn' ? 'হিসাব, প্রশাসন ও ল্যাব সহকারী' : 'Accounts, Admin & Lab assistants'}
          </p>
        </div>

        <div className="bg-white rounded-xl p-4 border border-gray-200 shadow-2xs hover:shadow-md transition-shadow">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-gray-500 uppercase tracking-wider">
              {language === 'bn' ? 'আজকের উপস্থিতি' : "Today's Attendance"}
            </span>
            <div className="w-9 h-9 rounded-lg bg-cyan-50 text-cyan-600 flex items-center justify-center">
              <CalendarCheck className="w-5 h-5" />
            </div>
          </div>
          <p className="text-2xl font-extrabold text-cyan-700 mt-2">
            {formatNumber('96.4%', language)}
          </p>
          <p className="text-xs text-emerald-600 font-medium mt-1">
            {language === 'bn' ? 'সন্তোষজনক নিয়মিত উপস্থিতি' : 'High regular attendance rate'}
          </p>
        </div>

        <div className="bg-white rounded-xl p-4 border border-gray-200 shadow-2xs hover:shadow-md transition-shadow">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-gray-500 uppercase tracking-wider">
              {language === 'bn' ? 'নীট স্থিতি' : 'Net Balance'}
            </span>
            <div className="w-9 h-9 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
              <DollarSign className="w-5 h-5" />
            </div>
          </div>
          <p className="text-2xl font-extrabold text-blue-700 mt-2">
            BDT {netBalance.toLocaleString()}
          </p>
          <p className="text-xs text-gray-500 mt-1">
            Verified institutional treasury
          </p>
        </div>
      </div>

      {/* Quick Action Hub */}
      <div className="bg-white rounded-xl p-5 border border-gray-200 shadow-2xs">
        <h3 className="text-sm font-bold text-gray-900 mb-3 flex items-center gap-2">
          <span>⚡ Quick Action Hub</span>
          <span className="text-xs font-normal text-gray-500">
            One-click access to critical workflows
          </span>
        </h3>
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-2.5">
          <button
            onClick={() => onNavigate('admissions')}
            className="p-3 bg-gray-50 hover:bg-blue-50 hover:border-blue-300 border border-gray-200 rounded-lg text-left transition-all cursor-pointer group"
          >
            <UserPlus className="w-4 h-4 text-blue-600 mb-1.5 group-hover:scale-110 transition-transform" />
            <div className="text-xs font-bold text-gray-800">Add Student</div>
            <div className="text-[10px] text-gray-500">New admission</div>
          </button>

          <button
            onClick={() => onNavigate('subjects')}
            className="p-3 bg-gray-50 hover:bg-blue-50 hover:border-blue-300 border border-gray-200 rounded-lg text-left transition-all cursor-pointer group"
          >
            <BookOpen className="w-4 h-4 text-purple-600 mb-1.5 group-hover:scale-110 transition-transform" />
            <div className="text-xs font-bold text-gray-800">Add Subject</div>
            <div className="text-[10px] text-gray-500">Configure full marks</div>
          </button>

          <button
            onClick={() => onNavigate('mark_distribution')}
            className="p-3 bg-gray-50 hover:bg-blue-50 hover:border-blue-300 border border-gray-200 rounded-lg text-left transition-all cursor-pointer group"
          >
            <BookOpen className="w-4 h-4 text-emerald-600 mb-1.5 group-hover:scale-110 transition-transform" />
            <div className="text-xs font-bold text-gray-800">Mark Distribution</div>
            <div className="text-[10px] text-gray-500">CQ/MCQ breakdown</div>
          </button>

          <button
            onClick={() => onNavigate('marks_entry')}
            className="p-3 bg-gray-50 hover:bg-blue-50 hover:border-blue-300 border border-gray-200 rounded-lg text-left transition-all cursor-pointer group"
          >
            <Award className="w-4 h-4 text-amber-600 mb-1.5 group-hover:scale-110 transition-transform" />
            <div className="text-xs font-bold text-gray-800">Enter Marks</div>
            <div className="text-[10px] text-gray-500">Roll-wise bulk entry</div>
          </button>

          <button
            onClick={() => onNavigate('results')}
            className="p-3 bg-gray-50 hover:bg-blue-50 hover:border-blue-300 border border-gray-200 rounded-lg text-left transition-all cursor-pointer group"
          >
            <Award className="w-4 h-4 text-blue-600 mb-1.5 group-hover:scale-110 transition-transform" />
            <div className="text-xs font-bold text-gray-800">Generate Results</div>
            <div className="text-[10px] text-gray-500">GPA 5.0 transcript</div>
          </button>

          <button
            onClick={() => onNavigate('fee_collection')}
            className="p-3 bg-gray-50 hover:bg-blue-50 hover:border-blue-300 border border-gray-200 rounded-lg text-left transition-all cursor-pointer group"
          >
            <DollarSign className="w-4 h-4 text-green-600 mb-1.5 group-hover:scale-110 transition-transform" />
            <div className="text-xs font-bold text-gray-800">Collect Fees</div>
            <div className="text-[10px] text-gray-500">Print BDT receipt</div>
          </button>
        </div>
      </div>

      {/* Main Charts & Tables Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          <div className="bg-white rounded-xl border border-gray-200 shadow-2xs overflow-hidden">
            <div className="p-4 border-b border-gray-200 flex items-center justify-between bg-gray-50">
              <div>
                <h3 className="text-sm font-bold text-gray-900">
                  Published Examination Results Summary
                </h3>
                <p className="text-xs text-gray-500">
                  Top performing students and GPA summary
                </p>
              </div>
              <button
                onClick={() => onNavigate('results')}
                className="text-xs font-semibold text-blue-600 hover:underline flex items-center gap-1 cursor-pointer"
              >
                Full Tabulation Sheet <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-gray-100 text-gray-600 uppercase font-semibold">
                  <tr>
                    <th className="py-2.5 px-3">Roll</th>
                    <th className="py-2.5 px-3">Student Name</th>
                    <th className="py-2.5 px-3 text-center">Total Marks</th>
                    <th className="py-2.5 px-3 text-center">GPA (5.00)</th>
                    <th className="py-2.5 px-3 text-center">Grade</th>
                    <th className="py-2.5 px-3 text-center">Status</th>
                    <th className="py-2.5 px-3 text-center">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {results.slice(0, 4).map(res => (
                    <tr key={res?.id || Math.random()} className="hover:bg-blue-50/50">
                      <td className="py-2.5 px-3 font-bold font-mono">
                        #{res?.studentRoll || '-'}
                      </td>
                      <td className="py-2.5 px-3 font-semibold text-gray-900">
                        {res?.studentNameEn || 'Student'}
                      </td>
                      <td className="py-2.5 px-3 text-center font-bold text-gray-800">
                        {res?.totalObtainedMarks || 0} / {res?.totalFullMarks || 100}
                      </td>
                      <td className="py-2.5 px-3 text-center">
                        <span className="font-extrabold text-blue-700 bg-blue-50 px-2 py-0.5 rounded">
                          {(res?.gpa || 0).toFixed(2)}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-center font-bold text-emerald-600">
                        {res?.letterGrade || 'A+'}
                      </td>
                      <td className="py-2.5 px-3 text-center">
                        <span className="inline-flex items-center gap-1 text-[10px] font-bold bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded">
                          <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                          PASSED
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-center">
                        <button
                          onClick={() => onNavigate('results')}
                          className="text-[11px] font-semibold text-blue-600 hover:text-blue-800 hover:underline cursor-pointer"
                        >
                          Mark Sheet
                        </button>
                      </td>
                    </tr>
                  ))}
                  {results.length === 0 && (
                    <tr>
                      <td colSpan={7} className="py-4 text-center text-gray-400">
                        No results published yet
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <div className="bg-white rounded-xl border border-gray-200 shadow-2xs overflow-hidden">
            <div className="p-4 border-b border-gray-200 flex items-center justify-between bg-gray-50">
              <div className="flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-amber-500" />
                <h3 className="text-sm font-bold text-gray-900">
                  Fee Defaulters & Arrears
                </h3>
              </div>
              <button
                onClick={() => onNavigate('fee_collection')}
                className="text-xs font-semibold text-blue-600 hover:underline cursor-pointer"
              >
                Go to Fee Collection →
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-gray-100 text-gray-600 uppercase font-semibold">
                  <tr>
                    <th className="py-2 px-3">Student ID</th>
                    <th className="py-2 px-3">Name</th>
                    <th className="py-2 px-3">Guardian Contact</th>
                    <th className="py-2 px-3 text-right">Dues Amount</th>
                    <th className="py-2 px-3 text-center">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {defaulters.map(st => (
                    <tr key={st?.id || Math.random()} className="hover:bg-amber-50/50">
                      <td className="py-2 px-3 font-mono font-bold text-gray-700">
                        {st?.studentId || '-'}
                      </td>
                      <td className="py-2 px-3 font-medium text-gray-900">
                        {st?.nameEn || 'Student'} (Roll {st?.rollNo || '-'})
                      </td>
                      <td className="py-2 px-3 text-gray-600 font-mono">
                        {st?.guardianPhone || '-'}
                      </td>
                      <td className="py-2 px-3 text-right font-bold text-red-600">
                        BDT {(st?.duesAmount || 0).toLocaleString()}
                      </td>
                      <td className="py-2 px-3 text-center">
                        <button
                          onClick={() => onNavigate('fee_collection')}
                          className="bg-emerald-600 hover:bg-emerald-700 text-white font-semibold px-2.5 py-1 rounded text-[11px] cursor-pointer"
                        >
                          Collect
                        </button>
                      </td>
                    </tr>
                  ))}
                  {defaulters.length === 0 && (
                    <tr>
                      <td colSpan={5} className="py-4 text-center text-gray-400">
                        No outstanding dues found
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        <div className="space-y-6">
          <div className="bg-white rounded-xl border border-gray-200 shadow-2xs p-4">
            <div className="flex items-center justify-between mb-3 border-b border-gray-100 pb-2">
              <h3 className="text-sm font-bold text-gray-900 flex items-center gap-2">
                <Bell className="w-4 h-4 text-blue-600" />
                Latest Announcements
              </h3>
              <button
                onClick={() => onNavigate('notices')}
                className="text-xs text-blue-600 hover:underline font-semibold cursor-pointer"
              >
                All notices
              </button>
            </div>

            <div className="space-y-3">
              {activeNotices.map(notice => (
                <div
                  key={notice?.id || Math.random()}
                  className="p-3 bg-gray-50 hover:bg-blue-50/60 rounded-lg border border-gray-100 transition-colors"
                >
                  <div className="flex items-center justify-between gap-1 mb-1">
                    <span
                      className={`text-[9px] font-bold uppercase px-1.5 py-0.2 rounded ${
                        notice?.priority === 'urgent'
                          ? 'bg-red-100 text-red-700'
                          : notice?.priority === 'important'
                          ? 'bg-amber-100 text-amber-800'
                          : 'bg-blue-100 text-blue-800'
                      }`}
                    >
                      {notice?.priority || 'Normal'}
                    </span>
                    <span className="text-[10px] text-gray-400 font-mono">
                      {notice?.publishDate || ''}
                    </span>
                  </div>
                  <h4 className="text-xs font-bold text-gray-900 leading-tight">
                    {notice?.title || 'Notice'}
                  </h4>
                  <p className="text-[11px] text-gray-600 mt-1 line-clamp-2">
                    {notice?.contentEn || ''}
                  </p>
                </div>
              ))}
              {activeNotices.length === 0 && (
                <div className="py-4 text-center text-xs text-gray-400">
                  No notices published yet
                </div>
              )}
            </div>
          </div>

          <div className="bg-gradient-to-br from-gray-900 to-[#101B35] text-white rounded-xl p-4 shadow-md">
            <h3 className="text-xs font-bold uppercase tracking-wider text-blue-300 mb-2">
              License & Deployment Specifications
            </h3>
            <ul className="text-xs space-y-1.5 text-gray-300">
              <li className="flex items-center justify-between">
                <span>Database:</span>
                <span className="font-mono text-emerald-400 font-bold">Supabase Cloud PostgreSQL</span>
              </li>
              <li className="flex items-center justify-between">
                <span>Backend Framework:</span>
                <span className="font-mono text-blue-300">Node / Express Serverless</span>
              </li>
              <li className="flex items-center justify-between">
                <span>Grading Standard:</span>
                <span className="font-bold text-yellow-300">Board GPA 5.0 Standard</span>
              </li>
              <li className="flex items-center justify-between">
                <span>Student Quota:</span>
                <span className="text-emerald-400 font-mono font-bold flex items-center gap-1">
                  ∞ Unlimited
                </span>
              </li>
              <li className="flex items-center justify-between">
                <span>Timezone:</span>
                <span className="font-mono text-gray-400">Asia/Dhaka</span>
              </li>
            </ul>

            <button
              onClick={onOpenZipModal}
              className="w-full mt-4 bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs py-2 rounded-lg flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Download Complete Code Package (.zip)
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
