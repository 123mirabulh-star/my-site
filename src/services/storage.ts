import {
  SchoolSettings,
  AcademicYear,
  ClassLevel,
  Section,
  Subject,
  GradingPolicy,
  MarkConversionRule,
  Student,
  Teacher,
  Staff,
  Examination,
  StudentMark,
  FeeCategory,
  FeePayment,
  Transaction,
  Notice,
  AuditLog,
  User,
  CalculatedResult,
  AccessRequest,
  Shift,
  ClassRoutine,
  AcademicGroup,
  WebsiteData,
  SubjectAssignment,
  AttendanceRecord,
  TeacherAttendanceRecord,
  JobApplication,
  JobAdmitCard,
  JobCircular,
  RecruitmentSettings,
  ExamRoutine
} from '../types';
import {
  INITIAL_SCHOOL_SETTINGS,
  INITIAL_ACADEMIC_YEARS,
  INITIAL_CLASSES,
  INITIAL_SECTIONS,
  INITIAL_SUBJECTS,
  INITIAL_GRADING_POLICY,
  INITIAL_CONVERSION_RULES,
  INITIAL_STUDENTS,
  INITIAL_TEACHERS,
  INITIAL_STAFF,
  INITIAL_EXAMINATIONS,
  INITIAL_MARKS,
  INITIAL_FEE_CATEGORIES,
  INITIAL_FEE_PAYMENTS,
  INITIAL_TRANSACTIONS,
  INITIAL_NOTICES,
  INITIAL_AUDIT_LOGS,
  INITIAL_USERS,
  INITIAL_ACCESS_REQUESTS,
  DEFAULT_MARKSHEET_SETTINGS,
  INITIAL_SHIFTS,
  INITIAL_ROUTINES,
  INITIAL_GROUPS,
  INITIAL_SUBJECT_ASSIGNMENTS,
  DEFAULT_ATTENDANCE_INTEGRATIONS,
  INITIAL_EXAM_ROUTINES
} from '../data/initialData';
import { INITIAL_WEBSITE_DATA } from '../data/initialWebsiteData';
import { calculateAllResults } from './resultEngine';

// ==========================================
// TURSO CLOUD PERSISTENCE SYNC HELPERS (SERVERLESS SAFE)
// ==========================================

export async function fetchStudentsFromTurso(): Promise<Student[] | null> {
  // সার্ভারলেস নেটওয়ার্ক টাইমআউট এবং সকেট ফ্লাডিং ঠেকাতে সরাসরি লোকাল ডেটাবেস ব্যবহার
  return null;
}

export async function saveStudentToTurso(_student: Partial<Student>): Promise<void> {
  // সিঙ্গেল স্টুডেন্ট ফেচ লুপ নিষ্ক্রিয় রাখা হয়েছে যাতে ETIMEDOUT তৈরি না হয়
}

export async function fetchAttendanceFromTurso(date?: string): Promise<AttendanceRecord[] | null> {
  try {
    const url = date ? `/api/turso/attendance?date=${encodeURIComponent(date)}` : '/api/turso/attendance';
    const res = await fetch(url);
    if (!res.ok) return null;

    const contentType = res.headers.get('content-type');
    if (!contentType || !contentType.includes('application/json')) {
      return null;
    }

    const data = await res.json();
    if (data && data.success && Array.isArray(data.attendance)) {
      return data.attendance;
    }
  } catch {
    // Silently fall back
  }
  return null;
}

export async function saveAttendanceToTurso(attendanceData: Partial<AttendanceRecord>): Promise<void> {
  try {
    await fetch('/api/turso/attendance', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(attendanceData)
    });
  } catch {
    // Silently continue
  }
}

// ==========================================
// DATABASE SCHEMA & SESSION KEYS
// ==========================================

export interface AppDatabase {
  schoolSettings: SchoolSettings;
  academicYears: AcademicYear[];
  classes: ClassLevel[];
  sections: Section[];
  subjects: Subject[];
  subjectAssignments?: SubjectAssignment[];
  gradingPolicy: GradingPolicy;
  conversionRules: MarkConversionRule[];
  students: Student[];
  teachers: Teacher[];
  staff: Staff[];
  examinations: Examination[];
  marks: StudentMark[];
  results: CalculatedResult[];
  feeCategories: FeeCategory[];
  feePayments: FeePayment[];
  transactions: Transaction[];
  notices: Notice[];
  auditLogs: AuditLog[];
  users: User[];
  accessRequests: AccessRequest[];
  shifts: Shift[];
  routines: ClassRoutine[];
  groups: AcademicGroup[];
  website: WebsiteData;
  currentUser: User | null;
  isAuthenticated: boolean;
  attendance?: AttendanceRecord[];
  teacherAttendance?: TeacherAttendanceRecord[];
  jobApplications?: JobApplication[];
  jobAdmitCards?: JobAdmitCard[];
  jobCirculars?: JobCircular[];
  recruitmentSettings?: RecruitmentSettings;
  examRoutines?: ExamRoutine[];
}

const STORAGE_KEY = 'ebiddalay_school_db_v3_en';
const SESSION_KEY = 'ebiddalay_session_user_v3';
const TOKEN_KEY = 'ebiddalay_session_token_v3';

export function getSessionToken(): string {
  try {
    return sessionStorage.getItem(TOKEN_KEY) || localStorage.getItem(TOKEN_KEY) || '';
  } catch {
    return '';
  }
}

export function setSessionAuth(token: string, user: User | null): void {
  try {
    if (user && token) {
      sessionStorage.setItem(SESSION_KEY, user.id);
      sessionStorage.setItem(TOKEN_KEY, token);
      localStorage.setItem(SESSION_KEY, user.id);
      localStorage.setItem(TOKEN_KEY, token);
    } else {
      sessionStorage.removeItem(SESSION_KEY);
      sessionStorage.removeItem(TOKEN_KEY);
      localStorage.removeItem(SESSION_KEY);
      localStorage.removeItem(TOKEN_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}

export function clearSessionAuth(): void {
  try {
    sessionStorage.removeItem(SESSION_KEY);
    sessionStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(SESSION_KEY);
    localStorage.removeItem(TOKEN_KEY);
  } catch {
    // Ignore storage errors
  }
}

export const clearSession = clearSessionAuth;

export function setSessionUser(user: User | null): void {
  try {
    if (user) {
      sessionStorage.setItem(SESSION_KEY, user.id);
      localStorage.setItem(SESSION_KEY, user.id);
    } else {
      sessionStorage.removeItem(SESSION_KEY);
      sessionStorage.removeItem(TOKEN_KEY);
      localStorage.removeItem(SESSION_KEY);
      localStorage.removeItem(TOKEN_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}

export function getInitialDatabase(): AppDatabase {
  const initialResults = calculateAllResults(
    INITIAL_STUDENTS,
    'exam-hy-2026',
    '2026',
    INITIAL_SUBJECTS,
    INITIAL_MARKS,
    INITIAL_GRADING_POLICY,
    INITIAL_CONVERSION_RULES
  );

  return {
    schoolSettings: INITIAL_SCHOOL_SETTINGS,
    academicYears: INITIAL_ACADEMIC_YEARS,
    classes: INITIAL_CLASSES,
    sections: INITIAL_SECTIONS,
    subjects: INITIAL_SUBJECTS,
    subjectAssignments: INITIAL_SUBJECT_ASSIGNMENTS,
    gradingPolicy: INITIAL_GRADING_POLICY,
    conversionRules: INITIAL_CONVERSION_RULES,
    students: INITIAL_STUDENTS,
    teachers: INITIAL_TEACHERS,
    staff: INITIAL_STAFF,
    examinations: INITIAL_EXAMINATIONS,
    marks: INITIAL_MARKS,
    results: initialResults,
    feeCategories: INITIAL_FEE_CATEGORIES,
    feePayments: INITIAL_FEE_PAYMENTS,
    transactions: INITIAL_TRANSACTIONS,
    notices: INITIAL_NOTICES,
    auditLogs: INITIAL_AUDIT_LOGS,
    users: INITIAL_USERS,
    accessRequests: INITIAL_ACCESS_REQUESTS,
    shifts: INITIAL_SHIFTS,
    routines: INITIAL_ROUTINES,
    groups: INITIAL_GROUPS,
    website: INITIAL_WEBSITE_DATA,
    currentUser: null,
    isAuthenticated: false,
    attendance: [],
    teacherAttendance: [],
    jobApplications: [],
    jobAdmitCards: [],
    jobCirculars: [],
    recruitmentSettings: {
      isCircularActive: false,
      isAdmitCardPublished: false
    },
    examRoutines: INITIAL_EXAM_ROUTINES
  };
}

export function getBlankDatabase(currentUser?: User | null): AppDatabase {
  const currentYear = new Date().getFullYear().toString();
  return {
    schoolSettings: {
      nameEn: 'Shahid Kalam Smriti Vidyaniketan',
      eiin: '',
      instituteCode: '',
      establishedYear: currentYear,
      address: '',
      phone: '',
      email: '',
      website: '',
      logoUrl: '',
      principalName: '',
      principalSignatureUrl: '',
      currency: 'BDT (Tk)',
      timezone: 'Asia/Dhaka',
      currentAcademicYear: currentYear,
      boardName: 'Board of Intermediate & Secondary Education, Dhaka',
      studentLimit: 1000,
      marksheetSettings: DEFAULT_MARKSHEET_SETTINGS
    },
    academicYears: [
      { id: `ay-${currentYear}`, year: currentYear, isCurrent: true }
    ],
    classes: INITIAL_CLASSES,
    sections: INITIAL_SECTIONS,
    subjects: [],
    subjectAssignments: [],
    gradingPolicy: INITIAL_GRADING_POLICY,
    conversionRules: INITIAL_CONVERSION_RULES,
    students: [],
    teachers: [],
    staff: [],
    examinations: [],
    marks: [],
    results: [],
    feeCategories: INITIAL_FEE_CATEGORIES,
    feePayments: [],
    transactions: [],
    notices: [],
    auditLogs: [],
    users: INITIAL_USERS,
    accessRequests: [],
    shifts: INITIAL_SHIFTS,
    routines: [],
    groups: INITIAL_GROUPS,
    website: INITIAL_WEBSITE_DATA,
    currentUser: currentUser || null,
    isAuthenticated: !!currentUser,
    attendance: [],
    teacherAttendance: [],
    jobApplications: [],
    jobAdmitCards: [],
    jobCirculars: [],
    recruitmentSettings: {
      isCircularActive: false,
      isAdmitCardPublished: false
    },
    examRoutines: []
  };
}

export function ensureDatabaseIntegrity(rawDb: any): AppDatabase {
  const initial = getInitialDatabase();
  const db = (rawDb && typeof rawDb === 'object') ? rawDb : initial;

  const safeSchoolSettings = { ...initial.schoolSettings, ...(db.schoolSettings || {}) };
  if (!safeSchoolSettings.marksheetSettings) {
    safeSchoolSettings.marksheetSettings = DEFAULT_MARKSHEET_SETTINGS;
  }
  if (!safeSchoolSettings.operatorPin) {
    safeSchoolSettings.operatorPin = '1234';
  }
  if (!safeSchoolSettings.attendanceIntegrations) {
    safeSchoolSettings.attendanceIntegrations = DEFAULT_ATTENDANCE_INTEGRATIONS;
  }

  const rawWebsite = (db.website && typeof db.website === 'object') ? db.website : {};
  const hasExistingWebsite = Object.keys(rawWebsite).length > 0;
  const safeWebsite = hasExistingWebsite
    ? {
        ...initial.website,
        ...rawWebsite,
        settings: { ...initial.website.settings, ...(rawWebsite.settings || {}) },
        principalMessage: { ...initial.website.principalMessage, ...(rawWebsite.principalMessage || {}) },
        about: { ...initial.website.about, ...(rawWebsite.about || {}) },
        banners: Array.isArray(rawWebsite.banners) ? rawWebsite.banners : initial.website.banners,
        gallery: Array.isArray(rawWebsite.gallery) ? rawWebsite.gallery : initial.website.gallery,
        faculty: Array.isArray(rawWebsite.faculty) ? rawWebsite.faculty : initial.website.faculty,
        committee: Array.isArray(rawWebsite.committee) ? rawWebsite.committee : initial.website.committee,
        notices: Array.isArray(rawWebsite.notices) ? rawWebsite.notices : initial.website.notices,
        news: Array.isArray(rawWebsite.news) ? rawWebsite.news : initial.website.news,
        awards: Array.isArray(rawWebsite.awards) ? rawWebsite.awards : initial.website.awards,
        downloads: Array.isArray(rawWebsite.downloads) ? rawWebsite.downloads : initial.website.downloads,
      }
    : initial.website;

  // ডিলিট করলে খালি অ্যারে []-ই রাখা হবে; ডিফল্ট ডেটা দিয়ে আবার ভরা হবে না
  return {
    ...initial,
    ...db,
    schoolSettings: safeSchoolSettings,
    academicYears: Array.isArray(db.academicYears) && db.academicYears.length > 0 ? db.academicYears : initial.academicYears,
    classes: (Array.isArray(db.classes) ? db.classes : initial.classes).map((c: any) => ({
      ...c,
      nameEn: c.nameEn || c.name || 'Class',
      name: c.name || c.nameEn || 'Class'
    })),
    sections: (Array.isArray(db.sections) ? db.sections : initial.sections).map((s: any) => ({
      ...s,
      name: s.name || s.nameEn || 'Section',
      nameEn: s.nameEn || s.name || 'Section'
    })),
    subjects: Array.isArray(db.subjects) ? db.subjects : [],
    subjectAssignments: Array.isArray(db.subjectAssignments) ? db.subjectAssignments : [],
    gradingPolicy: db.gradingPolicy || initial.gradingPolicy,
    conversionRules: Array.isArray(db.conversionRules) ? db.conversionRules : initial.conversionRules,
    students: Array.isArray(db.students) ? db.students : [],
    teachers: Array.isArray(db.teachers) ? db.teachers : [],
    staff: Array.isArray(db.staff) ? db.staff : [],
    examinations: Array.isArray(db.examinations) ? db.examinations : [],
    marks: Array.isArray(db.marks) ? db.marks : [],
    results: Array.isArray(db.results) ? db.results : [],
    feeCategories: Array.isArray(db.feeCategories) ? db.feeCategories : initial.feeCategories,
    feePayments: Array.isArray(db.feePayments) ? db.feePayments : [],
    transactions: Array.isArray(db.transactions) ? db.transactions : [],
    notices: Array.isArray(db.notices) ? db.notices : [],
    auditLogs: Array.isArray(db.auditLogs) ? db.auditLogs : [],
    users: enforceSingleSuperAdmin(Array.isArray(db.users) && db.users.length > 0 ? db.users : initial.users),
    accessRequests: Array.isArray(db.accessRequests) ? db.accessRequests : [],
    shifts: Array.isArray(db.shifts) ? db.shifts : initial.shifts,
    routines: Array.isArray(db.routines) ? db.routines : [],
    groups: Array.isArray(db.groups) ? db.groups : initial.groups,
    website: safeWebsite,
    attendance: Array.isArray(db.attendance) ? db.attendance : [],
    teacherAttendance: Array.isArray(db.teacherAttendance) ? db.teacherAttendance : [],
    jobApplications: Array.isArray(db.jobApplications) ? db.jobApplications : [],
    jobAdmitCards: Array.isArray(db.jobAdmitCards) ? db.jobAdmitCards : [],
    jobCirculars: Array.isArray(db.jobCirculars) ? db.jobCirculars : [],
    recruitmentSettings: db.recruitmentSettings || initial.recruitmentSettings,
    examRoutines: Array.isArray(db.examRoutines) ? db.examRoutines : [],
    currentUser: db.currentUser || null,
    isAuthenticated: Boolean(db.isAuthenticated)
  };
}

export function classSupportsGroups(cls?: ClassLevel | null): boolean {
  if (!cls) return false;
  if (cls.hasGroups !== undefined) return cls.hasGroups;
  const name = (cls.nameEn || '').toLowerCase().trim();
  const num = cls.numericValue;
  if (num !== undefined && num >= 9) return true;
  if (
    name.includes('9') ||
    name.includes('10') ||
    name.includes('11') ||
    name.includes('12') ||
    name.includes('nine') ||
    name.includes('ten') ||
    name.includes('eleven') ||
    name.includes('twelve') ||
    name.includes('college') ||
    name.includes('hsc') ||
    name.includes('intermediate') ||
    name.includes('degree') ||
    name.includes('xi') ||
    name.includes('xii')
  ) {
    return true;
  }
  return false;
}

export function getGroupsForClass(cls?: ClassLevel | null, groups?: AcademicGroup[]): AcademicGroup[] {
  if (!cls || !classSupportsGroups(cls)) return [];
  const allGroups = (groups || []).filter(g => g && g.active);
  return allGroups.filter(g => {
    if (Array.isArray(g.assignedClassIds) && g.assignedClassIds.length > 0) {
      return g.assignedClassIds.includes(cls.id);
    }
    return true;
  });
}

export function normalizeClassKey(val?: string | number | null): string {
  if (val === undefined || val === null) return '';
  const str = String(val).toLowerCase().trim();
  if (!str) return '';

  const wordMap: Record<string, string> = {
    'one': '1', 'two': '2', 'three': '3', 'four': '4', 'five': '5',
    'six': '6', 'seven': '7', 'eight': '8', 'nine': '9', 'ten': '10',
    'eleven': '11', 'twelve': '12',
    '১': '1', '২': '2', '৩': '3', '৪': '4', '৫': '5',
    '৬': '6', '৭': '7', '৮': '8', '৯': '9', '১০': '10',
    'প্রথম': '1', 'দ্বিতীয়': '2', 'তৃতীয়': '3', 'চতুর্থ': '4', 'পঞ্চম': '5',
    'ষষ্ঠ': '6', 'সপ্তম': '7', 'অষ্টম': '8', 'নবম': '9', 'দশম': '10',
    'একাদশ': '11', 'দ্বাদশ': '12',
    'i': '1', 'ii': '2', 'iii': '3', 'iv': '4', 'v': '5',
    'vi': '6', 'vii': '7', 'viii': '8', 'ix': '9', 'x': '10',
    'xi': '11', 'xii': '12'
  };

  for (const [word, num] of Object.entries(wordMap)) {
    const wordRegex = new RegExp(`\\b${word}\\b`, 'i');
    if (wordRegex.test(str)) {
      return num;
    }
  }

  const digitMatch = str.match(/\d+/);
  if (digitMatch) {
    return String(parseInt(digitMatch[0], 10));
  }

  return str.replace(/[^a-z0-9]/g, '');
}

export function isClassMatch(
  classA: ClassLevel | string | undefined | null,
  classB: ClassLevel | string | undefined | null
): boolean {
  if (!classA || !classB) return false;

  const idA = String(typeof classA === 'string' ? classA : (classA.id || '')).trim();
  const idB = String(typeof classB === 'string' ? classB : (classB.id || '')).trim();

  if (idA && idB) {
    if (idA === idB) return true;
    if (idA.toLowerCase() === idB.toLowerCase()) return true;
  }

  const nameA = String(typeof classA === 'string' ? classA : (classA.nameEn || classA.id || '')).trim();
  const nameB = String(typeof classB === 'string' ? classB : (classB.nameEn || classB.id || '')).trim();
  if (nameA && nameB && nameA.toLowerCase() === nameB.toLowerCase()) return true;

  const numA = typeof classA === 'object' && classA.numericValue ? classA.numericValue : parseInt(idA.replace(/\D/g, ''), 10);
  const numB = typeof classB === 'object' && classB.numericValue ? classB.numericValue : parseInt(idB.replace(/\D/g, ''), 10);
  if (!isNaN(numA) && !isNaN(numB) && numA > 0 && numA === numB) return true;

  const normA = normalizeClassKey(nameA || idA);
  const normB = normalizeClassKey(nameB || idB);
  if (normA && normB && normA === normB) return true;

  return false;
}

export function isShiftMatch(studentOrObj: any, selectedShift?: string | null): boolean {
  if (!selectedShift) return true;
  const filterNorm = String(selectedShift).toLowerCase().trim();
  if (
    filterNorm === '' ||
    filterNorm === 'all' ||
    filterNorm === 'all shift' ||
    filterNorm === 'all shifts' ||
    filterNorm === 'all-shift' ||
    filterNorm === 'all_shift'
  ) {
    return true;
  }

  let rawShift = '';
  if (typeof studentOrObj === 'string') {
    rawShift = studentOrObj;
  } else if (studentOrObj && typeof studentOrObj === 'object') {
    rawShift =
      studentOrObj.shift ||
      studentOrObj.admissionShift ||
      studentOrObj.shiftName ||
      studentOrObj.shiftPreference ||
      (studentOrObj.placement && studentOrObj.placement.shift) ||
      '';
  }

  const studentShiftNorm = String(rawShift || '').toLowerCase().trim();

  if (!studentShiftNorm) {
    return filterNorm.includes('morning') || filterNorm === 'm';
  }

  if (studentShiftNorm === filterNorm) {
    return true;
  }

  const filterHasMorning = filterNorm.includes('morning') || filterNorm === 'm';
  const studentHasMorning = studentShiftNorm.includes('morning') || studentShiftNorm === 'm';
  if (filterHasMorning && studentHasMorning) return true;

  const filterHasDay = filterNorm.includes('day') || filterNorm === 'd';
  const studentHasDay = studentShiftNorm.includes('day') || studentShiftNorm === 'd';
  if (filterHasDay && studentHasDay) return true;

  const cleanFilter = filterNorm.replace(/\bshift\b/g, '').replace(/[-_]/g, ' ').trim();
  const cleanStudent = studentShiftNorm.replace(/\bshift\b/g, '').replace(/[-_]/g, ' ').trim();
  if (cleanFilter && cleanStudent && cleanFilter === cleanStudent) {
    return true;
  }

  return false;
}

export function getSectionsForClass(
  clsOrId: ClassLevel | string | undefined | null,
  db: AppDatabase
): Section[] {
  const allSections = Array.isArray(db?.sections) ? db.sections : [];
  if (!clsOrId || clsOrId === 'all') {
    return allSections;
  }

  const allClasses = Array.isArray(db?.classes) ? db.classes : [];
  const targetClass = typeof clsOrId === 'string'
    ? allClasses.find(c => isClassMatch(c, clsOrId)) || { id: clsOrId, nameEn: clsOrId }
    : clsOrId;

  const targetClassId = targetClass.id;

  const matchedSections = allSections.filter(sec => {
    if (sec.classId === targetClassId) return true;
    if (isClassMatch(sec.classId, targetClass)) return true;
    return false;
  });

  const sectionResults: Section[] = [...matchedSections];

  if (Array.isArray(targetClass.sections) && targetClass.sections.length > 0) {
    for (const secNameOrId of targetClass.sections) {
      if (!sectionResults.some(s => s.id === secNameOrId || s.name.toLowerCase() === secNameOrId.toLowerCase())) {
        sectionResults.push({
          id: `s-${targetClassId}-${secNameOrId.toLowerCase().replace(/[^a-z0-9]/g, '-')}`,
          classId: targetClassId,
          name: secNameOrId.startsWith('Section') ? secNameOrId : `Section ${secNameOrId}`,
          capacity: 50
        });
      }
    }
  }

  const studentSections = new Set<string>();
  for (const st of (Array.isArray(db?.students) ? db.students : [])) {
    if (isClassMatch(st.classId, targetClass)) {
      if (st.section && st.section.trim()) studentSections.add(st.section.trim());
    }
  }
  for (const secName of studentSections) {
    if (!sectionResults.some(s => s.name.toLowerCase() === secName.toLowerCase())) {
      sectionResults.push({
        id: `s-${targetClassId}-${secName.toLowerCase().replace(/[^a-z0-9]/g, '-')}`,
        classId: targetClassId,
        name: secName.startsWith('Section') ? secName : `Section ${secName}`,
        capacity: 50
      });
    }
  }

  if (sectionResults.length === 0) {
    sectionResults.push({
      id: `s-${targetClassId}-default`,
      classId: targetClassId,
      name: 'Default / Section A',
      capacity: 50
    });
  }

  return sectionResults;
}

export function getSectionName(
  sectionIdOrName: string | undefined | null,
  classId?: string,
  db?: AppDatabase
): string {
  if (!sectionIdOrName || !sectionIdOrName.trim() || sectionIdOrName === 'all') {
    return 'N/A';
  }

  const raw = sectionIdOrName.trim();
  if (raw === 'default') return 'Default';
  if (raw.toLowerCase() === 'n/a' || raw === '-') return 'N/A';

  const sectionsList = Array.isArray(db?.sections) ? db.sections : [];
  const foundById = sectionsList.find(s => s && s.id === raw);
  if (foundById && foundById.name) return foundById.name;

  const foundByName = sectionsList.find(
    s => s && s.name && s.name.toLowerCase() === raw.toLowerCase() && (!classId || isClassMatch(s.classId, classId))
  );
  if (foundByName && foundByName.name) return foundByName.name;

  if (raw.startsWith('s-')) {
    const parts = raw.split('-');
    const lastPart = parts[parts.length - 1];
    if (lastPart.length === 1) return `Section ${lastPart.toUpperCase()}`;
    return parts.slice(1).map(p => p.charAt(0).toUpperCase() + p.slice(1)).join(' ');
  }

  return raw;
}

export function getAssignedSubjectsForClassGroup(
  db: AppDatabase,
  classId: string,
  group?: string,
  academicYear?: string
): Subject[] {
  const allClasses = Array.isArray(db?.classes) ? db.classes : [];
  const cls = allClasses.find(c => c.id === classId);
  const supportsGroups = classSupportsGroups(cls);
  const assignments = Array.isArray(db?.subjectAssignments) ? db.subjectAssignments : [];
  const allSubjects = Array.isArray(db?.subjects) ? db.subjects : [];

  let matching = assignments.find(a => {
    if (a.classId !== classId) return false;
    if (academicYear && a.academicYear && a.academicYear !== academicYear) return false;
    if (supportsGroups && group && group !== 'all') {
      return a.group === group;
    }
    return !a.group || a.group === '' || a.group === 'General';
  });

  if (!matching && supportsGroups && group && group !== 'all') {
    matching = assignments.find(a => a.classId === classId && a.group === group);
  }

  if (!matching) {
    matching = assignments.find(a => a.classId === classId && (!a.group || a.group === '' || a.group === 'General'));
  }

  if (matching && Array.isArray(matching.subjectIds) && matching.subjectIds.length > 0) {
    return allSubjects.filter(s => matching!.subjectIds.includes(s.id) && s.active);
  }

  if (!matching) {
    const classSubs = allSubjects.filter(s => s.classId === classId && s.active);
    if (supportsGroups && group && group !== 'all') {
      return classSubs.filter(s => !s.group || s.group === group);
    }
    return classSubs;
  }

  return [];
}

export function getAssignedSubjectsForStudent(student: Student, db: AppDatabase): Subject[] {
  if (!student) return [];
  const allSubjects = Array.isArray(db?.subjects) ? db.subjects : [];
  let subjects: Subject[] = [];

  if (Array.isArray(student.assignedSubjectIds) && student.assignedSubjectIds.length > 0) {
    subjects = allSubjects.filter(s => student.assignedSubjectIds!.includes(s.id) && s.active);
  } else {
    subjects = getAssignedSubjectsForClassGroup(
      db,
      student.classId,
      student.group,
      student.academicYear
    );
  }

  if (student.optionalSubjectId) {
    const optSub = allSubjects.find(s => s.id === student.optionalSubjectId && s.active);
    if (optSub && !subjects.some(s => s.id === optSub.id)) {
      subjects.push(optSub);
    }
  }

  return subjects;
}

export function isSubjectAssignedToStudent(student: Student, subjectId: string, db: AppDatabase): boolean {
  const studentSubs = getAssignedSubjectsForStudent(student, db);
  return studentSubs.some(s => s.id === subjectId);
}

export function saveSubjectAssignment(
  db: AppDatabase,
  assignment: SubjectAssignment,
  applyToStudents = true
): AppDatabase {
  const existingAssignments = [...(Array.isArray(db?.subjectAssignments) ? db.subjectAssignments : [])];
  const idx = existingAssignments.findIndex(
    a => a.id === assignment.id ||
      (a.classId === assignment.classId &&
       (a.group || '') === (assignment.group || '') &&
       (a.academicYear || '') === (assignment.academicYear || ''))
  );

  const updatedAssignment: SubjectAssignment = {
    ...assignment,
    id: assignment.id || `asg-${Date.now()}`,
    updatedAt: new Date().toISOString()
  };

  if (idx >= 0) {
    existingAssignments[idx] = updatedAssignment;
  } else {
    existingAssignments.push(updatedAssignment);
  }

  let updatedStudents = [...(Array.isArray(db?.students) ? db.students : [])];
  if (applyToStudents) {
    updatedStudents = updatedStudents.map(st => {
      if (st.classId !== assignment.classId) return st;
      if (assignment.academicYear && st.academicYear && st.academicYear !== assignment.academicYear) return st;
      if (assignment.group && st.group && st.group !== assignment.group) return st;

      return {
        ...st,
        assignedSubjectIds: [...assignment.subjectIds]
      };
    });
  }

  const cls = (Array.isArray(db?.classes) ? db.classes : []).find(c => c.id === assignment.classId);
  let updatedDb: AppDatabase = {
    ...db,
    subjectAssignments: existingAssignments,
    students: updatedStudents
  };

  updatedDb = logAuditAction(
    updatedDb,
    'ASSIGN_SUBJECTS_CLASS_GROUP',
    `Assigned ${assignment.subjectIds.length} subjects to ${cls?.nameEn || assignment.classId}${
      assignment.group ? ` (${assignment.group})` : ''
    }${assignment.academicYear ? ` [Session: ${assignment.academicYear}]` : ''}`
  );

  return ensureDatabaseIntegrity(updatedDb);
}

export function assignSubjectsToStudent(
  db: AppDatabase,
  studentId: string,
  subjectIds: string[],
  optionalSubjectId?: string
): AppDatabase {
  const studentsList = Array.isArray(db?.students) ? db.students : [];
  const targetStudent = studentsList.find(s => s.id === studentId);
  if (!targetStudent) return db;

  const updatedStudents = studentsList.map(st => {
    if (st.id === studentId) {
      return {
        ...st,
        assignedSubjectIds: [...new Set(subjectIds)],
        optionalSubjectId: optionalSubjectId !== undefined ? optionalSubjectId : st.optionalSubjectId
      };
    }
    return st;
  });

  let updatedDb: AppDatabase = {
    ...db,
    students: updatedStudents
  };

  updatedDb = logAuditAction(
    updatedDb,
    'ASSIGN_SUBJECTS_INDIVIDUAL_STUDENT',
    `Updated assigned subjects for student ${targetStudent.nameEn} (Roll: ${targetStudent.rollNo}, Class: ${targetStudent.classId}): ${subjectIds.length} subjects`
  );

  return ensureDatabaseIntegrity(updatedDb);
}

export const DESIGNATED_SUPER_ADMIN_ID = '01936988967';

export function enforceSingleSuperAdmin(users: User[]): User[] {
  if (!Array.isArray(users)) return [];
  let foundSuperAdmin = false;

  const result = users.map(u => {
    const isDesignated =
      u.username === DESIGNATED_SUPER_ADMIN_ID ||
      (u.mobileNumber && u.mobileNumber === DESIGNATED_SUPER_ADMIN_ID) ||
      (u.email && (u.email.toLowerCase() === '123mirabulh@gmail.com' || u.email.toLowerCase() === 'mirabul@schoolportal.com'));
    if (isDesignated) {
      foundSuperAdmin = true;
      return {
        ...u,
        username: DESIGNATED_SUPER_ADMIN_ID,
        fullName: u.fullName || 'Md. Mirabul Hossen',
        role: 'Super Admin' as const,
        email: '123mirabulh@gmail.com',
        mobileNumber: DESIGNATED_SUPER_ADMIN_ID,
        isMasterAdmin: true,
        status: 'active' as const
      };
    }

    if (u.role === 'Super Admin') {
      return {
        ...u,
        role: 'School Administrator' as const,
        isMasterAdmin: false
      };
    }
    return u;
  });

  if (!foundSuperAdmin) {
    result.unshift({
      id: 'usr-mirabul',
      username: DESIGNATED_SUPER_ADMIN_ID,
      fullName: 'Md. Mirabul Hossen',
      role: 'Super Admin',
      email: '123mirabulh@gmail.com',
      mobileNumber: DESIGNATED_SUPER_ADMIN_ID,
      instituteName: 'Central Administration & Master Control',
      studentLimit: 10000,
      status: 'active',
      isMasterAdmin: true,
      avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80'
    });
  }

  return result;
}

export function loadDatabase(): AppDatabase {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    let base: AppDatabase;
    if (!raw) {
      base = getInitialDatabase();
      base = ensureDatabaseIntegrity(base);
      saveDatabase(base);
    } else {
      const parsed = JSON.parse(raw);
      base = ensureDatabaseIntegrity(parsed);
    }

    base.currentUser = null;
    base.isAuthenticated = false;

    const savedUserId = sessionStorage.getItem(SESSION_KEY) || localStorage.getItem(SESSION_KEY);
    const savedToken = sessionStorage.getItem(TOKEN_KEY) || localStorage.getItem(TOKEN_KEY);
    if (savedUserId && savedToken) {
      const found = (base.users || []).find(u => u.id === savedUserId && u.status === 'active');
      if (found) {
        base.currentUser = found;
        base.isAuthenticated = true;
      }
    }

    return base;
  } catch (err) {
    console.error('Error loading database, resetting to initial:', err);
    const initial = ensureDatabaseIntegrity(getInitialDatabase());
    saveDatabase(initial);
    return initial;
  }
}

/**
 * Persists data to browser localStorage and asynchronously to Server
 */
export function saveDatabase(db: AppDatabase): void {
  try {
    const safeDb = ensureDatabaseIntegrity(db);
    const toStore = { ...safeDb, currentUser: null, isAuthenticated: false };

    // ১. লোকাল স্টোরেজে তাত্ক্ষণিক স্থায়ী সংরক্ষণ
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(toStore));
    } catch (lsErr) {
      console.warn('LocalStorage limit reached or quota exceeded:', lsErr);
    }

    // ২. ডুয়াল-হেডার সহ সার্ভার কল
    const token = getSessionToken();
    const headers: Record<string, string> = {
      'Content-Type': 'application/json'
    };
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
      headers['x-session-token'] = token;
      headers['session-token'] = token;
    }

    fetch('/api/db', {
      method: 'POST',
      headers,
      body: JSON.stringify(toStore)
    }).then(res => {
      if (res.status === 401) {
        console.warn('Server session expired, local persistence kept intact.');
      }
    }).catch((err) => {
      console.warn('Network or server save warning:', err);
    });
  } catch (err) {
    console.error('Failed to save to localStorage:', err);
  }
}

/**
 * Fetches latest state from server safely without restoring deleted defaults
 */
export async function syncDatabaseFromServer(): Promise<AppDatabase | null> {
  try {
    const token = getSessionToken();
    const headers: Record<string, string> = {};
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
      headers['x-session-token'] = token;
      headers['session-token'] = token;
    }

    const res = await fetch('/api/db', { headers });

    if (res.ok) {
      const contentType = res.headers.get('content-type');
      if (contentType && contentType.includes('application/json')) {
        const serverDb = await res.json();
        if (serverDb && typeof serverDb === 'object') {
          const local = loadDatabase();

          // সার্ভারের খালি লোগো যাতে ব্যবহারকারীর আপলোড করা লোগো মুছে না দেয়
          const safeLogo = (serverDb.schoolSettings && serverDb.schoolSettings.logoUrl)
            ? serverDb.schoolSettings.logoUrl
            : (local.schoolSettings?.logoUrl || '');

          const safeDb = ensureDatabaseIntegrity({
            ...local,
            ...serverDb,
            schoolSettings: {
              ...(local.schoolSettings || {}),
              ...(serverDb.schoolSettings || {}),
              logoUrl: safeLogo
            },
            classes: Array.isArray(serverDb.classes) ? serverDb.classes : local.classes,
            sections: Array.isArray(serverDb.sections) ? serverDb.sections : local.sections,
            subjects: Array.isArray(serverDb.subjects) ? serverDb.subjects : [],
            students: Array.isArray(serverDb.students) ? serverDb.students : [],
            teachers: Array.isArray(serverDb.teachers) ? serverDb.teachers : [],
            staff: Array.isArray(serverDb.staff) ? serverDb.staff : [],
            examinations: Array.isArray(serverDb.examinations) ? serverDb.examinations : [],
            examRoutines: Array.isArray(serverDb.examRoutines) ? serverDb.examRoutines : [],
            currentUser: local.currentUser,
            isAuthenticated: local.isAuthenticated
          });

          localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...safeDb, currentUser: null, isAuthenticated: false }));
          return safeDb;
        }
      }
    }
  } catch {
    // Fallback gracefully on network error
  }
  return null;
}

export async function initializeBlankDatabaseServer(blankDb: AppDatabase, requesterId: string): Promise<boolean> {
  try {
    const token = getSessionToken();
    const res = await fetch('/api/database/initialize-blank', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? {
          'Authorization': `Bearer ${token}`,
          'x-session-token': token,
          'session-token': token
        } : {})
      },
      body: JSON.stringify({ requesterId, blankData: blankDb })
    });
    return res.ok;
  } catch (err) {
    console.warn('Backend blank initialization failed, local fallback used:', err);
    return true;
  }
}

export async function updateSuperAdminProfileServer(avatar?: string, fullName?: string, email?: string): Promise<boolean> {
  try {
    const token = getSessionToken();
    const res = await fetch('/api/users/superadmin/profile', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? {
          'Authorization': `Bearer ${token}`,
          'x-session-token': token,
          'session-token': token
        } : {})
      },
      body: JSON.stringify({ userId: DESIGNATED_SUPER_ADMIN_ID, avatar, fullName, email })
    });
    return res.ok;
  } catch {
    return true;
  }
}

export async function updateSuperAdminPasswordServer(currentPassword: string, newPassword: string): Promise<boolean> {
  try {
    const token = getSessionToken();
    const res = await fetch('/api/users/superadmin/password', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? {
          'Authorization': `Bearer ${token}`,
          'x-session-token': token,
          'session-token': token
        } : {})
      },
      body: JSON.stringify({ userId: DESIGNATED_SUPER_ADMIN_ID, currentPassword, newPassword })
    });
    return res.ok;
  } catch {
    return true;
  }
}

export interface RequestUsernameChangeResult {
  success: boolean;
  message?: string;
  email?: string;
  expiresInSeconds?: number;
  expiresAt?: string;
  error?: string;
}

export interface VerifyUsernameChangeResult {
  success: boolean;
  message?: string;
  newUsername?: string;
  remainingAttempts?: number;
  error?: string;
}

export async function requestUsernameChangeServer(currentPassword: string, newUsername: string): Promise<RequestUsernameChangeResult> {
  try {
    const token = getSessionToken();
    const res = await fetch('/api/request-username-change', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? {
          'Authorization': `Bearer ${token}`,
          'x-session-token': token,
          'session-token': token
        } : {})
      },
      body: JSON.stringify({ current_password: currentPassword, new_username: newUsername })
    });
    const data = await res.json();
    if (!res.ok) {
      return { success: false, error: data.error || 'Failed to request username change.' };
    }
    return { success: true, ...data };
  } catch (err: any) {
    return { success: false, error: err.message || 'Network connection failed.' };
  }
}

export async function verifyUsernameChangeServer(otp: string): Promise<VerifyUsernameChangeResult> {
  try {
    const token = getSessionToken();
    const res = await fetch('/api/verify-username-change', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? {
          'Authorization': `Bearer ${token}`,
          'x-session-token': token,
          'session-token': token
        } : {})
      },
      body: JSON.stringify({ otp })
    });
    const data = await res.json();
    if (!res.ok) {
      return { success: false, error: data.error || 'Verification failed.', remainingAttempts: data.remainingAttempts };
    }
    return { success: true, ...data };
  } catch (err: any) {
    return { success: false, error: err.message || 'Network connection failed.' };
  }
}

export function logAuditAction(
  db: AppDatabase,
  action: string,
  details: string
): AppDatabase {
  const actorName = db.currentUser
    ? `${db.currentUser.fullName} (${db.currentUser.role})`
    : 'System / Guest';

  const newLog: AuditLog = {
    id: `log-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
    timestamp: new Date().toISOString().replace('T', ' ').substring(0, 19),
    user: actorName,
    action,
    details,
    ipAddress: '127.0.0.1'
  };

  const logsList = Array.isArray(db?.auditLogs) ? db.auditLogs : [];
  const updatedLogs = [newLog, ...logsList].slice(0, 100);
  return { ...db, auditLogs: updatedLogs };
}

export interface DeleteStudentResult {
  success: boolean;
  mode?: 'deleted' | 'archived';
  message: string;
  hasRelatedRecords?: boolean;
  relatedCounts?: {
    marks: number;
    attendance: number;
    fees: number;
    results: number;
  };
}

export async function deleteStudentFromServer(
  studentId: string,
  options?: { force?: boolean; archive?: boolean }
): Promise<DeleteStudentResult> {
  try {
    const token = getSessionToken();
    const query = new URLSearchParams();
    if (options?.force) query.set('force', 'true');
    if (options?.archive) query.set('archive', 'true');

    const res = await fetch(`/api/students/${encodeURIComponent(studentId)}?${query.toString()}`, {
      method: 'DELETE',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? {
          'Authorization': `Bearer ${token}`,
          'x-session-token': token,
          'session-token': token
        } : {})
      }
    });

    const data = await res.json().catch(() => ({}));
    const errMsg = data.error || data.message || '';

    // সার্ভারে আলাদা রো না থাকলে (404 বা not found) সেটিকে সফল ধরে নেওয়া হবে,
    // যাতে /api/db সিঙ্কের মাধ্যমে মূল ডেটাবেস থেকে শিক্ষার্থীটি পরিষ্কারভাবে মুছে যায়।
    if (res.status === 404 || /not\s*found/i.test(errMsg)) {
      return {
        success: true,
        mode: options?.archive ? 'archived' : 'deleted',
        message: 'Student removed from active register.'
      };
    }

    if (!res.ok) {
      return {
        success: false,
        message: errMsg || 'Failed to delete student',
        hasRelatedRecords: data.hasRelatedRecords,
        relatedCounts: data.relatedCounts
      };
    }

    return {
      success: true,
      mode: data.mode,
      message: data.message
    };
  } catch (err: any) {
    return {
      success: false,
      message: err.message || 'Network error deleting student'
    };
  }
}
