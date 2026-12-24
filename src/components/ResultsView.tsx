import React, { useEffect, useMemo, useState } from 'react';
import {
  Award,
  Printer,
  Download,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  ShieldCheck,
  X,
  FileSpreadsheet,
  Layers,
  Sliders,
  ChevronLeft,
  ChevronRight,
  Trophy,
  Trash2
} from 'lucide-react';
import {
  CalculatedResult,
  Student,
  MarksheetSettings,
  ClassLevel,
  SubjectResultDetail,
  StudentMark,
  Subject
} from '../types';
import {
  AppDatabase,
  logAuditAction,
  getSectionsForClass,
  getSectionName,
  getGroupsForClass,
  classSupportsGroups,
  isClassMatch,
  isShiftMatch,
  getEffectiveSubjectForScope
} from '../services/storage';
import { calculateAllResults } from '../services/resultEngine';
import { downloadHtmlDocument, downloadCsv, printDocument } from '../utils/downloadHelper';
import { printElement } from '../utils/printHelper';
import { generateQrDataUrl } from '../utils/qrCodeHelper';
import { MarksheetSettingsModal } from './MarksheetSettingsModal';
import { DEFAULT_MARKSHEET_SETTINGS } from '../data/initialData';

interface ResultsViewProps {
  db: AppDatabase;
  onUpdateDb: (updated: AppDatabase) => void;
}

type ExtendedMarksheetSettings = MarksheetSettings & {
  bwBoldPrint?: boolean;
  showStudentPhoto?: boolean;
  showFatherMotherName?: boolean;
  showGroupSectionRoll?: boolean;
  showStudentId?: boolean;
  showAdmissionId?: boolean;
  showShift?: boolean;
  showMergedGpaColumn?: boolean;
  showAdditionalSubjectFor9_10_College?: boolean;
  showGpAbove2?: boolean;
  showFooterTagline?: boolean;
  footerTaglineText?: string;
  showQrCode?: boolean;
  showGradingScale?: boolean;
};

interface TabulationSubjectMeta {
  key: string;
  dedupKey: string;
  name: string;
  fullMarks: number;
  serialOrder: number;
  hasCq: boolean;
  hasMcq: boolean;
  hasPrac: boolean;
  isOptional: boolean;
}

interface MarksheetComponentColumns {
  showCq: boolean;
  showMcq: boolean;
  showPrac: boolean;
}

const GRADE_SCALE_ROWS = [
  { grade: 'A+', interval: '80-100', point: '5' },
  { grade: 'A', interval: '70-79', point: '4' },
  { grade: 'A-', interval: '60-69', point: '3.5' },
  { grade: 'B', interval: '50-59', point: '3' },
  { grade: 'C', interval: '40-49', point: '2' },
  { grade: 'D', interval: '33-39', point: '1' },
  { grade: 'F', interval: '00-32', point: '0' }
];

const formatPlainNumber = (val: unknown, fallback = '-'): string => {
  if (val === null || val === undefined) return fallback;
  const cleaned = String(val).replace(/^#+/, '').trim();
  return cleaned || fallback;
};

const normalizeToken = (val?: string): string => {
  const v = String(val || '').trim();
  if (!v || v.toLowerCase() === 'all' || v.toLowerCase() === 'general' || v.toLowerCase() === 'none') {
    return '';
  }
  return v.toLowerCase();
};

const normalizeSectionToken = (val?: string): string =>
  String(val || '')
    .trim()
    .toLowerCase()
    .replace(/^section[\s_-]*/i, '')
    .replace(/^[a-z0-9]+-(?=[a-z0-9]+$)/i, '')
    .trim();

const matchesSectionScope = (
  record: { sectionId?: string; section?: string } | undefined,
  selectedSectionId: string,
  sectionsList: Array<{ id?: string; name?: string; nameEn?: string }>
): boolean => {
  const target = normalizeToken(selectedSectionId);
  if (!target) return true;

  const rawRecordSection = String(record?.sectionId || record?.section || '').trim();
  if (!rawRecordSection) return false;
  if (rawRecordSection.toLowerCase() === target) return true;

  const list = Array.isArray(sectionsList) ? sectionsList : [];
  const selectedObj = list.find(
    s =>
      String(s.id || '').toLowerCase() === target ||
      String(s.name || '').toLowerCase() === target
  );
  const recordObj = list.find(
    s =>
      String(s.id || '').toLowerCase() === rawRecordSection.toLowerCase() ||
      String(s.name || '').toLowerCase() === rawRecordSection.toLowerCase()
  );

  const targetTokens = new Set(
    [target, selectedObj?.id, selectedObj?.name, selectedObj?.nameEn]
      .filter(Boolean)
      .map(v => normalizeSectionToken(String(v)))
  );

  const recordTokens = [
    rawRecordSection,
    recordObj?.id,
    recordObj?.name,
    recordObj?.nameEn
  ]
    .filter(Boolean)
    .map(v => normalizeSectionToken(String(v)));

  return recordTokens.some(tok => targetTokens.has(tok));
};

const isClass9_10OrCollege = (classLabel?: string): boolean => {
  if (!classLabel) return false;
  const normalized = classLabel.toLowerCase().trim();
  const tokens = normalized.split(/[^a-z0-9]+/).filter(Boolean);
  return (
    tokens.includes('9') ||
    tokens.includes('nine') ||
    tokens.includes('10') ||
    tokens.includes('ten') ||
    tokens.includes('11') ||
    tokens.includes('12') ||
    tokens.includes('xi') ||
    tokens.includes('xii') ||
    normalized.includes('college') ||
    normalized.includes('hsc') ||
    normalized.includes('intermediate')
  );
};

const getStudentOptionalIds = (student?: Student): string[] => {
  if (!student) return [];
  const raw = (student as any).optionalSubjectIds;
  if (Array.isArray(raw) && raw.length > 0) return raw;
  return student.optionalSubjectId ? [student.optionalSubjectId] : [];
};

const isOptionalSubject = (sub?: Partial<Subject>): boolean =>
  Boolean(sub && ((sub as any).isOptional || sub.subjectType === 'optional'));

const getSubjectDedupKey = (
  code: string | undefined,
  name: string | undefined,
  isOptional: boolean
): string => {
  const c = String(code || '').trim().toLowerCase();
  const n = String(name || '').trim().toLowerCase();
  return `${c}__${n}__${isOptional ? 'opt' : 'core'}`;
};

const resolveComponentScoreValue = (
  componentScores: Record<string, any> | undefined,
  component: { id?: string; code?: string; name?: string }
): number | null => {
  if (!componentScores || typeof componentScores !== 'object') return null;

  const candidateKeys = [
    component.id,
    component.code,
    String(component.code || '').toUpperCase(),
    String(component.code || '').toLowerCase(),
    String(component.id || '').toLowerCase(),
    ...(String(component.code || '').toUpperCase() === 'PR' ||
    String(component.code || '').toUpperCase() === 'PRACTICAL'
      ? ['PRAC', 'prac', 'PR', 'pr', 'PRACTICAL', 'practical']
      : []),
    ...(String(component.code || '').toUpperCase() === 'PRAC'
      ? ['PR', 'pr', 'PRACTICAL', 'practical']
      : [])
  ].filter(Boolean) as string[];

  for (const key of candidateKeys) {
    if (key in componentScores) {
      const raw = componentScores[key];
      if (raw !== undefined && raw !== null && String(raw).trim() !== '') {
        const num = Number(raw);
        if (Number.isFinite(num)) return num;
      }
    }
  }

  const normalizedEntries = Object.entries(componentScores);
  const targetCode = String(component.code || '').trim().toLowerCase();
  const targetId = String(component.id || '').trim().toLowerCase();
  for (const [k, raw] of normalizedEntries) {
    const lk = k.trim().toLowerCase();
    if ((targetId && lk === targetId) || (targetCode && lk === targetCode)) {
      if (raw !== undefined && raw !== null && String(raw).trim() !== '') {
        const num = Number(raw);
        if (Number.isFinite(num)) return num;
      }
    }
  }

  return null;
};

function computeGradeFromRatio(
  obtained: number,
  fullMarks: number,
  passMarks: number
): {
  letterGrade: string;
  gradePoint: number;
  passed: boolean;
} {
  const safeFull = fullMarks > 0 ? fullMarks : 100;
  const safePass = passMarks > 0 ? passMarks : Math.ceil(safeFull * 0.33);
  if (obtained < safePass) {
    return { letterGrade: 'F', gradePoint: 0, passed: false };
  }
  const pct = (obtained / safeFull) * 100;
  if (pct >= 80) return { letterGrade: 'A+', gradePoint: 5.0, passed: true };
  if (pct >= 70) return { letterGrade: 'A', gradePoint: 4.0, passed: true };
  if (pct >= 60) return { letterGrade: 'A-', gradePoint: 3.5, passed: true };
  if (pct >= 50) return { letterGrade: 'B', gradePoint: 3.0, passed: true };
  if (pct >= 40) return { letterGrade: 'C', gradePoint: 2.0, passed: true };
  if (pct >= 33) return { letterGrade: 'D', gradePoint: 1.0, passed: true };
  return { letterGrade: 'F', gradePoint: 0, passed: false };
}

const getSubComponentVal = (
  sub: SubjectResultDetail | undefined,
  code: 'CQ' | 'MCQ' | 'PRAC'
): string | number => {
  if (!sub) return '-';
  const breakdown = Array.isArray(sub.componentBreakdown) ? sub.componentBreakdown : [];
  const match = breakdown.find(c => {
    const cCode = String(c.code || '').toUpperCase();
    if (code === 'PRAC') return cCode === 'PR' || cCode === 'PRAC' || cCode === 'PRACTICAL';
    return cCode === code;
  });

  if (match && match.obtainedMarks !== undefined && match.obtainedMarks !== null) {
    return match.obtainedMarks;
  }
  return '-';
};

const getMarksheetComponentColumns = (
  subjects: SubjectResultDetail[],
  enabled: boolean
): MarksheetComponentColumns => {
  if (!enabled) {
    return { showCq: false, showMcq: false, showPrac: false };
  }

  let showCq = false;
  let showMcq = false;
  let showPrac = false;

  for (const sub of subjects) {
    const breakdown = Array.isArray(sub?.componentBreakdown) ? sub.componentBreakdown : [];
    for (const cmp of breakdown) {
      const code = String(cmp?.code || '').trim().toUpperCase();
      if (code === 'CQ') showCq = true;
      else if (code === 'MCQ') showMcq = true;
      else if (code === 'PR' || code === 'PRAC' || code === 'PRACTICAL') showPrac = true;
    }
  }

  return { showCq, showMcq, showPrac };
};

const findStudentMarksForExam = (
  marks: StudentMark[],
  student: Student | undefined,
  result: CalculatedResult
): StudentMark[] => {
  const candidates = new Set(
    [
      result.studentId,
      (result as any).studentCode,
      student?.id,
      student?.studentId,
      (student as any)?.admissionId,
      (student as any)?.admissionNo
    ]
      .filter(Boolean)
      .map(v => String(v).trim().toLowerCase())
  );

  return (Array.isArray(marks) ? marks : []).filter(m => {
    if (!m) return false;
    if (result.examId && m.examId !== result.examId) return false;
    const mStu = String(m.studentId || '').trim().toLowerCase();
    if (mStu && candidates.has(mStu)) return true;

    const mRoll = String((m as any).rollNo ?? '').trim();
    const rRoll = String(result.studentRoll ?? student?.rollNo ?? '').trim();
    return Boolean(
      mRoll &&
        rRoll &&
        mRoll === rRoll &&
        (!result.classId || isClassMatch(m.classId || '', result.classId))
    );
  });
};

const MarksheetQrBox: React.FC<{ payload: string; size?: number }> = ({ payload, size = 76 }) => {
  const [qrUrl, setQrUrl] = useState<string>('');

  useEffect(() => {
    let active = true;
    generateQrDataUrl(payload, 320).then(url => {
      if (active) setQrUrl(url);
    });
    return () => {
      active = false;
    };
  }, [payload]);

  return (
    <div className="w-22 h-22 border border-black bg-white p-1 flex items-center justify-center shrink-0">
      {qrUrl ? (
        <img
          src={qrUrl}
          alt="Result Verification QR Code"
          style={{
            width: size,
            height: size,
            objectFit: 'contain',
            imageRendering: 'crisp-edges'
          }}
        />
      ) : (
        <span className="text-[9px] font-black text-black">QR</span>
      )}
    </div>
  );
};

export const ResultsView: React.FC<ResultsViewProps> = ({ db, onUpdateDb }) => {
  const examinationsList = Array.isArray(db?.examinations) ? db.examinations : [];
  const classesList = Array.isArray(db?.classes) ? db.classes : [];
  const resultsList = Array.isArray(db?.results) ? db.results : [];
  const studentsList = Array.isArray(db?.students) ? db.students : [];
  const subjectsList = Array.isArray(db?.subjects) ? db.subjects : [];
  const academicYearsList = Array.isArray(db?.academicYears) ? db.academicYears : [];
  const shiftsList = Array.isArray(db?.shifts) ? db.shifts : [];
  const groupsList = Array.isArray(db?.groups) ? db.groups : [];

  const [selectedSession, setSelectedSession] = useState<string>('');
  const [selectedExamId, setSelectedExamId] = useState<string>('');
  const [selectedClassId, setSelectedClassId] = useState<string>('');
  const [selectedSectionId, setSelectedSectionId] = useState<string>('');
  const [selectedShift, setSelectedShift] = useState<string>('');
  const [selectedGroup, setSelectedGroup] = useState<string>('');
  const [activeTab, setActiveTab] = useState<'tabulation' | 'marksheet' | 'merit'>('tabulation');

  const [viewingResult, setViewingResult] = useState<CalculatedResult | null>(null);
  const [isRecalculating, setIsRecalculating] = useState(false);
  const [downloadMessage, setDownloadMessage] = useState<string | null>(null);
  const [isMarksheetSettingsOpen, setIsMarksheetSettingsOpen] = useState(false);
  const [generationValidationErrors, setGenerationValidationErrors] = useState<string[]>([]);
  const [showGenerationValidation, setShowGenerationValidation] = useState(false);

  const hasRequiredFilters = Boolean(selectedSession && selectedExamId && selectedClassId);

  const sectionLookupList = useMemo(() => {
    const classSections = getSectionsForClass(selectedClassId || undefined, db) || [];
    const globalSections = Array.isArray(db?.sections) ? db.sections : [];
    const map = new Map<string, { id?: string; name?: string; nameEn?: string }>();
    for (const s of [...classSections, ...globalSections]) {
      if (s && !map.has(String(s.id || s.name))) {
        map.set(String(s.id || s.name), s as any);
      }
    }
    return Array.from(map.values());
  }, [selectedClassId, db]);

  const activeExam = examinationsList.find(e => e?.id === selectedExamId) || {
    id: selectedExamId || 'exam-hy-2026',
    name: 'Examination',
    academicYear: selectedSession || db?.schoolSettings?.currentAcademicYear || '2026'
  };
  const activeExamName = activeExam?.name || (activeExam as any)?.examName || 'Examination';
  const activeExamYear =
    activeExam?.academicYear || selectedSession || db?.schoolSettings?.currentAcademicYear || '2026';

  const savedMarksheetSettings = (db?.schoolSettings?.marksheetSettings || {}) as ExtendedMarksheetSettings;
  const mSettings: ExtendedMarksheetSettings = {
    bwBoldPrint: true,
    showStudentPhoto: true,
    showFatherMotherName: true,
    showGroupSectionRoll: true,
    showStudentId: true,
    showAdmissionId: true,
    showShift: true,
    showMergedGpaColumn: true,
    showAdditionalSubjectFor9_10_College: true,
    showGpAbove2: true,
    showFooterTagline: true,
    showQrCode: true,
    showGradingScale: true,
    footerTaglineText: 'Education Builds a Better Tomorrow',
    ...DEFAULT_MARKSHEET_SETTINGS,
    ...savedMarksheetSettings,
    showStudentId: savedMarksheetSettings.showStudentId ?? true,
    showAdmissionId: savedMarksheetSettings.showAdmissionId ?? true,
    showShift: savedMarksheetSettings.showShift ?? true
  };

  const isBwBold = mSettings.bwBoldPrint !== false;
  const schoolName =
    db?.schoolSettings?.nameEn || (db?.schoolSettings as any)?.name || 'Academic Institution';

  const subjectById = useMemo(() => {
    const map = new Map<string, Subject>();
    subjectsList.forEach(s => {
      if (s?.id) map.set(s.id, s);
    });
    return map;
  }, [subjectsList]);

  const getStudentRecord = (result: CalculatedResult): Student | undefined => {
    const rStudentId = String(result.studentId || '').trim().toLowerCase();
    const rStudentCode = String((result as any).studentCode || result.studentId || '')
      .trim()
      .toLowerCase();
    const rRoll = String(result.studentRoll ?? '').trim().toLowerCase();

    return (
      studentsList.find(s => {
        const sId = String(s.id || '').trim().toLowerCase();
        const sCode = String(s.studentId || '').trim().toLowerCase();
        const sAdm = String((s as any).admissionNo || (s as any).admissionId || '').trim().toLowerCase();
        return (
          (rStudentId && (sId === rStudentId || sCode === rStudentId || sAdm === rStudentId)) ||
          (rStudentCode &&
            (sId === rStudentCode || sCode === rStudentCode || sAdm === rStudentCode))
        );
      }) ||
      studentsList.find(s => {
        const sRoll = String(s.rollNo ?? '').trim().toLowerCase();
        return (
          rRoll &&
          sRoll === rRoll &&
          (!result.classId || isClassMatch(s.classId, result.classId))
        );
      })
    );
  };

  const getFatherName = (student?: Student): string =>
    student?.fatherNameEn ||
    (student as any)?.fatherName ||
    (student as any)?.father_name ||
    '-';

  const getMotherName = (student?: Student): string =>
    student?.motherNameEn ||
    (student as any)?.motherName ||
    (student as any)?.mother_name ||
    '-';

  const getStudentIdValue = (student?: Student, result?: CalculatedResult): string => {
    const raw =
      student?.studentId ||
      (result as any)?.studentCode ||
      student?.id ||
      result?.studentId ||
      '';
    const cleaned = String(raw).trim();
    return cleaned || '-';
  };

  const getAdmissionIdValue = (student?: Student, result?: CalculatedResult): string => {
    const raw =
      (student as any)?.admissionId ||
      (student as any)?.admissionNo ||
      (student as any)?.admission_id ||
      (result as any)?.admissionId ||
      (result as any)?.admissionNo ||
      '';
    const cleaned = String(raw).trim();
    return cleaned || '-';
  };

  const getShiftValue = (student?: Student, result?: CalculatedResult): string => {
    const raw = student?.shift || result?.shift || '';
    const cleaned = String(raw).trim();
    return cleaned || '-';
  };

  const getStudentPhoto = (student?: Student): string | undefined =>
    student?.photoUrl ||
    (student as any)?.photo ||
    (student as any)?.avatar ||
    (student as any)?.imageUrl;

  const resolveClassObj = (classId?: string, student?: Student): ClassLevel | undefined => {
    const candidates = [student?.classId, classId].filter(Boolean) as string[];
    if (candidates.length === 0) return undefined;

    for (const candidate of candidates) {
      const normalized = candidate.trim().toLowerCase();
      const byId = classesList.find(c => (c?.id || '').trim().toLowerCase() === normalized);
      if (byId) return byId;
      const byName = classesList.find(
        c =>
          (c?.nameEn || '').trim().toLowerCase() === normalized ||
          (c?.name || '').trim().toLowerCase() === normalized ||
          (c?.nameBn || '').trim().toLowerCase() === normalized
      );
      if (byName) return byName;
    }
    return undefined;
  };

  const getSafeClassName = (classId?: string, student?: Student) => {
    const found = resolveClassObj(classId, student);
    if (found) {
      return found.nameEn || found.name || (found as any)?.className || 'General';
    }
    const raw = student?.classId || classId;
    if (!raw) return 'General';
    const cleaned = raw.replace(/^class[-_\s]*/i, '').trim();
    if (!cleaned) return 'General';
    return cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
  };

  const getDisplayGroupForResult = (
    result: CalculatedResult,
    student?: Student
  ): string | null => {
    const clsObj = resolveClassObj(result.classId, student);
    const clsName = clsObj?.nameEn || clsObj?.name || getSafeClassName(result.classId, student);
    const supportsGroups = clsObj
      ? classSupportsGroups(clsObj) || getGroupsForClass(clsObj, groupsList).length > 0
      : isClass9_10OrCollege(clsName);
    if (!supportsGroups) return null;

    const grp = student?.group || result.group || '';
    if (
      !grp ||
      grp.toLowerCase() === 'none' ||
      grp.toLowerCase() === 'n/a' ||
      grp.toLowerCase() === 'general'
    ) {
      return null;
    }
    return grp;
  };

  const resolveEffectiveSubjectForResult = (
    result: CalculatedResult,
    studentRec: Student | undefined,
    sub: SubjectResultDetail
  ) => {
    const clsId = result.classId || studentRec?.classId || '';
    const grp = result.group || studentRec?.group;
    const yr = result.academicYear || studentRec?.academicYear || activeExamYear;
    const secId = result.sectionId || studentRec?.sectionId;
    const sh = result.shift || studentRec?.shift;

    const baseSubject = subjectsList.find(s => s.id === sub.subjectId) || {
      id: sub.subjectId,
      code: '',
      nameEn: sub.subjectNameEn || (sub as any).subjectName || 'Subject',
      classId: clsId,
      group: grp,
      fullMarks: Number(sub.fullMarks || 100),
      passMarks: Number((sub as any).passMarks || Math.ceil((sub.fullMarks || 100) * 0.33)),
      components: (sub.componentBreakdown || []).map(c => ({
        id: c.componentId || c.code,
        name: c.componentName || c.code,
        code: c.code,
        maxMarks: c.maxMarks,
        passMarks: c.passMarks,
        weight: 1,
        contributesToFinal: true
      })),
      active: true
    };

    const effective = getEffectiveSubjectForScope(
      db,
      baseSubject as any,
      clsId,
      result.examId,
      grp,
      yr,
      secId,
      sh
    );

    return {
      code: effective.code || baseSubject.code,
      nameEn: effective.nameEn || sub.subjectNameEn || (sub as any).subjectName || 'Subject',
      fullMarks: Number(effective.fullMarks ?? sub.fullMarks ?? 100),
      passMarks: Number(
        effective.passMarks ??
          (sub as any).passMarks ??
          Math.ceil((effective.fullMarks ?? sub.fullMarks ?? 100) * 0.33)
      ),
      serialOrder: Number((effective as any).serialOrder ?? 9999)
    };
  };

  const normalizeResultForDisplay = (result: CalculatedResult): CalculatedResult => {
    const studentRec = getStudentRecord(result);
    const rawSubs = Array.isArray(result.subjectResults) ? result.subjectResults : [];
    const studentMarks = findStudentMarksForExam(db.marks || [], studentRec, result);

    const recoveredSubs: SubjectResultDetail[] = [...rawSubs];
    const existingSubIds = new Set(rawSubs.map(s => String(s.subjectId)));

    for (const mark of studentMarks) {
      if (existingSubIds.has(String(mark.subjectId))) continue;
      const subMeta = subjectById.get(mark.subjectId);
      if (!subMeta) continue;
      const numericSum = Object.values(mark.componentScores || {}).reduce((acc, v) => {
        const n = Number(v);
        return Number.isFinite(n) ? acc + n : acc;
      }, 0);
      const breakdown = Object.entries(mark.componentScores || {}).map(([code, val]) => ({
        componentId: code,
        componentName: code,
        code: code.toUpperCase(),
        maxMarks: 100,
        passMarks: 33,
        obtainedMarks: Number(val) || 0
      }));

      recoveredSubs.push({
        subjectId: subMeta.id,
        subjectNameEn: subMeta.nameEn,
        fullMarks: Number(subMeta.fullMarks || 100),
        totalObtained: mark.isAbsent ? 0 : numericSum,
        totalConverted: mark.isAbsent ? 0 : numericSum,
        componentBreakdown: breakdown,
        isOptional: isOptionalSubject(subMeta),
        letterGrade: 'F',
        gradePoint: 0
      } as SubjectResultDetail);
      existingSubIds.add(String(subMeta.id));
    }

    const dedupedSubsMap = new Map<
      string,
      { sub: SubjectResultDetail; meta: ReturnType<typeof resolveEffectiveSubjectForResult>; idx: number }
    >();

    recoveredSubs.forEach((sub, idx) => {
      const meta = resolveEffectiveSubjectForResult(result, studentRec, sub);
      const key = getSubjectDedupKey(meta.code, meta.nameEn, Boolean(sub.isOptional));
      if (!dedupedSubsMap.has(key)) {
        dedupedSubsMap.set(key, { sub, meta, idx });
      }
    });

    const enrichedSubs = Array.from(dedupedSubsMap.values())
      .map(({ sub, meta, idx }) => {
        const obtained = Number(sub.totalConverted ?? sub.totalObtained ?? 0);
        const gradeInfo = computeGradeFromRatio(obtained, meta.fullMarks, meta.passMarks);
        return {
          ...sub,
          subjectNameEn: meta.nameEn,
          fullMarks: meta.fullMarks,
          letterGrade: gradeInfo.letterGrade,
          gradePoint: gradeInfo.gradePoint,
          _serialOrder: meta.serialOrder,
          _idx: idx
        };
      })
      .sort((a, b) => {
        if (a._serialOrder !== b._serialOrder) return a._serialOrder - b._serialOrder;
        return a._idx - b._idx;
      })
      .map(({ _serialOrder, _idx, ...rest }) => rest);

    const mainSubs = enrichedSubs.filter(s => !s.isOptional);
    const optSubs = enrichedSubs.filter(s => Boolean(s.isOptional));

    if (mainSubs.length === 0 && rawSubs.filter(s => !s.isOptional).length === 0) {
      return {
        ...result,
        subjectResults: enrichedSubs,
        gpa: 0,
        letterGrade: 'F',
        resultStatus: optSubs.length > 0 ? ('INCOMPLETE' as any) : result.resultStatus
      };
    }

    const totalFull = enrichedSubs.reduce((sum, s) => sum + Number(s.fullMarks || 0), 0);
    const totalObt = enrichedSubs.reduce(
      (sum, s) => sum + Number(s.totalConverted ?? s.totalObtained ?? 0),
      0
    );
    const gpaPool = mainSubs.length > 0 ? mainSubs : enrichedSubs;
    const anyFailed = gpaPool.some(s => (s.letterGrade || 'F') === 'F');

    const basePointSum = gpaPool.reduce((sum, s) => sum + Number(s.gradePoint || 0), 0);
    const bonusPointSum =
      !anyFailed && mSettings.showGpAbove2 !== false
        ? optSubs.reduce((sum, s) => sum + Math.max(0, Number(s.gradePoint || 0) - 2), 0)
        : 0;

    const rawGpa = gpaPool.length > 0 ? (basePointSum + bonusPointSum) / gpaPool.length : 0;

    let finalGrade = 'F';
    let finalGpa = 0;
    if (!anyFailed && gpaPool.length > 0) {
      finalGpa = Number(Math.min(5, rawGpa).toFixed(2));
      if (finalGpa >= 5) finalGrade = 'A+';
      else if (finalGpa >= 4) finalGrade = 'A';
      else if (finalGpa >= 3.5) finalGrade = 'A-';
      else if (finalGpa >= 3) finalGrade = 'B';
      else if (finalGpa >= 2) finalGrade = 'C';
      else if (finalGpa >= 1) finalGrade = 'D';
    }

    return {
      ...result,
      subjectResults: enrichedSubs,
      totalFullMarks: totalFull > 0 ? totalFull : result.totalFullMarks,
      totalObtainedMarks: enrichedSubs.length > 0 ? totalObt : result.totalObtainedMarks,
      gpa: enrichedSubs.length > 0 ? finalGpa : result.gpa,
      letterGrade: enrichedSubs.length > 0 ? finalGrade : result.letterGrade,
      resultStatus:
        enrichedSubs.length > 0 ? (anyFailed ? 'FAILED' : 'PASSED') : result.resultStatus
    };
  };

  const examResults = useMemo(() => {
    if (!hasRequiredFilters) return [];
    return resultsList
      .filter(r => {
        if (!r) return false;
        if (r.academicYear !== selectedSession) return false;
        if (r.examId !== selectedExamId) return false;
        if (!isClassMatch(r.classId, selectedClassId)) return false;
        if (
          selectedSectionId &&
          !matchesSectionScope(r as any, selectedSectionId, sectionLookupList)
        ) {
          return false;
        }
        if (selectedShift && !isShiftMatch(r, selectedShift)) return false;
        if (selectedGroup && normalizeToken(r.group) !== normalizeToken(selectedGroup)) {
          return false;
        }
        return true;
      })
      .map(normalizeResultForDisplay);
  }, [
    hasRequiredFilters,
    resultsList,
    studentsList,
    subjectsList,
    db.marks,
    sectionLookupList,
    (db as any)?.subjectMarkDistributions,
    selectedSession,
    selectedExamId,
    selectedClassId,
    selectedSectionId,
    selectedShift,
    selectedGroup,
    mSettings.showGpAbove2
  ]);

  useEffect(() => {
    if (examResults.length === 0) {
      setViewingResult(null);
      return;
    }
    if (!viewingResult || !examResults.some(r => r.id === viewingResult.id)) {
      setViewingResult(examResults[0]);
    }
  }, [examResults, viewingResult]);

  const tabulationRows = useMemo(() => {
    return [...examResults].sort((a, b) => {
      const rollA = Number(formatPlainNumber(a.studentRoll, ''));
      const rollB = Number(formatPlainNumber(b.studentRoll, ''));
      if (Number.isFinite(rollA) && Number.isFinite(rollB) && rollA !== rollB) {
        return rollA - rollB;
      }
      const byRollStr = formatPlainNumber(a.studentRoll, '').localeCompare(
        formatPlainNumber(b.studentRoll, ''),
        undefined,
        { numeric: true }
      );
      if (byRollStr !== 0) return byRollStr;
      return (a.meritRank || Number.MAX_SAFE_INTEGER) - (b.meritRank || Number.MAX_SAFE_INTEGER);
    });
  }, [examResults]);

  const totalStudents = examResults.length;
  const passedStudents = examResults.filter(r => r.resultStatus === 'PASSED').length;
  const passRate = totalStudents > 0 ? (passedStudents / totalStudents) * 100 : 0;
  const averageGpa =
    totalStudents > 0
      ? examResults.reduce((acc, r) => acc + (r.gpa || 0), 0) / totalStudents
      : 0;

  const handleSaveMarksheetSettings = (newSettings: MarksheetSettings) => {
    const updatedSettings = {
      ...(db.schoolSettings || {}),
      marksheetSettings: {
        ...(db.schoolSettings?.marksheetSettings || {}),
        ...newSettings
      }
    };
    let updatedDb: AppDatabase = {
      ...db,
      schoolSettings: updatedSettings
    };
    if (updatedDb.website?.settings?.marksheetPageSettings) {
      updatedDb.website.settings.marksheetPageSettings.showRank =
        newSettings.showMeritPosition !== false;
    }
    updatedDb = logAuditAction(
      updatedDb,
      'UPDATE_MARKSHEET_SETTINGS',
      'Saved customized marksheet design settings from Result Management view.'
    );
    onUpdateDb(updatedDb);
    setDownloadMessage('Custom marksheet layout updated and saved successfully!');
    setTimeout(() => setDownloadMessage(null), 4000);
  };

  const resultScopeKey = [
    selectedExamId || 'none',
    selectedSession || 'none',
    selectedClassId || 'none',
    selectedSectionId || 'none',
    selectedShift || 'none',
    selectedGroup || 'none'
  ].join('::');

  const resultWorkflowMap = (db.resultWorkflow || {}) as NonNullable<
    AppDatabase['resultWorkflow']
  >;
  const activeResultWorkflowEntry = Object.entries(resultWorkflowMap).find(
    ([workflowKey, workflow]) => {
      if (!workflow || !hasRequiredFilters) return false;
      const [
        workflowExamId,
        workflowSession,
        workflowClassId,
        workflowSectionId,
        workflowShift,
        workflowGroup
      ] = workflowKey.split('::');
      if (workflow.examId !== selectedExamId && workflowExamId !== selectedExamId) {
        return false;
      }
      const scopeContains = (savedScope: string | undefined, selectedScope: string) =>
        !savedScope ||
        savedScope === 'all' ||
        savedScope === 'none' ||
        !selectedScope ||
        savedScope === selectedScope;
      return (
        scopeContains(workflowSession, selectedSession) &&
        scopeContains(workflowClassId, selectedClassId) &&
        scopeContains(workflowSectionId, selectedSectionId) &&
        scopeContains(workflowShift, selectedShift) &&
        scopeContains(workflowGroup, selectedGroup)
      );
    }
  );
  const activeResultWorkflowKey = activeResultWorkflowEntry?.[0];
  const activeResultWorkflow = activeResultWorkflowEntry?.[1];

  const selectedExamRecord = (db.examinations || []).find(exam => exam.id === selectedExamId);
  const legacyIncompleteResults =
    hasRequiredFilters && selectedExamRecord?.isPublished === false
      ? resultsList.filter(result => {
          if (!result) return false;
          if (result.examId !== selectedExamId) return false;
          if (result.academicYear !== selectedSession) return false;
          if (!isClassMatch(result.classId, selectedClassId)) return false;

          const studentMarks = (db.marks || []).filter(
            mark => mark && mark.examId === result.examId && mark.studentId === result.studentId
          );

          const hasAttendanceDecision = studentMarks.some(
            mark => mark.isAbsent === true || mark.isExempt === true
          );
          if (hasAttendanceDecision) return false;

          const hasActualNumericScore = studentMarks.some(
            mark =>
              mark.componentScores &&
              Object.values(mark.componentScores).some(
                score =>
                  score !== null &&
                  score !== undefined &&
                  score !== '' &&
                  Number.isFinite(Number(score))
              )
          );
          return !hasActualNumericScore;
        })
      : [];

  const getSubjectsForResultStudent = (student: Student): Subject[] => {
    const clsObj = resolveClassObj(student.classId, student);
    const supportsGroups = clsObj ? classSupportsGroups(clsObj) : isClass9_10OrCollege(student.classId);
    const targetYear = normalizeToken(
      selectedSession || student.academicYear || activeExamYear
    );
    const targetExam = selectedExamId ? String(selectedExamId).trim() : '';
    const assignments = Array.isArray(db.subjectAssignments) ? db.subjectAssignments : [];

    const matchingAssignments = assignments.filter((a: any) => {
      if (!a || !isClassMatch(a.classId, student.classId)) return false;
      if (targetYear && a.academicYear && normalizeToken(a.academicYear) !== targetYear) {
        return false;
      }
      if (a.examId && targetExam && String(a.examId).trim() !== targetExam) {
        return false;
      }
      if (
        a.sectionId &&
        (student.sectionId || (student as any).section) &&
        !matchesSectionScope(student as any, a.sectionId, sectionLookupList)
      ) {
        return false;
      }
      if (a.shift && student.shift && !isShiftMatch(student, a.shift)) {
        return false;
      }
      if (supportsGroups && student.group && a.group) {
        return normalizeToken(a.group) === normalizeToken(student.group);
      }
      return true;
    });

    const examSpecificAssignments = targetExam
      ? matchingAssignments.filter((a: any) => String(a.examId || '').trim() === targetExam)
      : matchingAssignments;
    const effectiveAssignments =
      examSpecificAssignments.length > 0 ? examSpecificAssignments : matchingAssignments;

    let candidates: Subject[] = [];
    const optIds = getStudentOptionalIds(student);

    if (effectiveAssignments.length > 0) {
      const assignedIds = new Set<string>();
      for (const a of effectiveAssignments as any[]) {
        (a.subjectIds || []).forEach((id: string) => assignedIds.add(id));
        (a.optionalSubjectIds || []).forEach((id: string) => {
          if (optIds.includes(id)) assignedIds.add(id);
        });
      }
      candidates = subjectsList.filter(s => s && s.active !== false && assignedIds.has(s.id));
    } else if (Array.isArray(student.assignedSubjectIds) && student.assignedSubjectIds.length > 0) {
      candidates = subjectsList.filter(
        s => s && s.active !== false && student.assignedSubjectIds!.includes(s.id)
      );
    } else {
      const classSubjects = subjectsList.filter(
        s => s && s.active !== false && isClassMatch(s.classId, student.classId)
      );
      candidates =
        supportsGroups && student.group
          ? classSubjects.filter(
              s => !s.group || normalizeToken(s.group) === normalizeToken(student.group)
            )
          : classSubjects;
    }

    for (const optId of optIds) {
      const optSub = subjectById.get(optId);
      if (optSub && optSub.active !== false && !candidates.some(c => c.id === optSub.id)) {
        candidates.push(optSub);
      }
    }

    const dedupMap = new Map<string, { sub: Subject; score: number }>();
    for (const sub of candidates) {
      const effectiveSub = getEffectiveSubjectForScope(
        db,
        sub,
        student.classId,
        selectedExamId,
        student.group || sub.group,
        student.academicYear || activeExamYear,
        student.sectionId,
        student.shift
      );
      const isOpt = isOptionalSubject(effectiveSub) || optIds.includes(sub.id);
      const key = getSubjectDedupKey(effectiveSub.code, effectiveSub.nameEn, isOpt);

      let score = 0;
      if (targetExam && String((sub as any).examId || '').trim() === targetExam) score += 8;
      if (student.group && normalizeToken(sub.group) === normalizeToken(student.group)) {
        score += 4;
      }
      if (
        (student.sectionId || (student as any).section) &&
        (sub as any).sectionId &&
        matchesSectionScope(student as any, (sub as any).sectionId, sectionLookupList)
      ) {
        score += 2;
      }

      const prev = dedupMap.get(key);
      if (!prev || score > prev.score) {
        dedupMap.set(key, { sub: effectiveSub, score });
      }
    }

    return Array.from(dedupMap.values())
      .map(item => item.sub)
      .sort((a, b) => Number((a as any).serialOrder ?? 9999) - Number((b as any).serialOrder ?? 9999));
  };

  const findMarkForStudentSubject = (
    marks: StudentMark[],
    student: Student,
    subject: Subject
  ): StudentMark | undefined => {
    const idCandidates = new Set(
      [
        student.id,
        student.studentId,
        (student as any).admissionId,
        (student as any).admissionNo
      ]
        .filter(Boolean)
        .map(v => String(v).trim().toLowerCase())
    );

    const examMarks = marks.filter(m => {
      if (!m) return false;
      if (selectedExamId && m.examId !== selectedExamId) return false;
      return idCandidates.has(String(m.studentId || '').trim().toLowerCase());
    });
    if (examMarks.length === 0) return undefined;

    const exact = examMarks.find(m => m.subjectId === subject.id);
    if (exact) return exact;

    const targetKey = getSubjectDedupKey(
      subject.code,
      subject.nameEn,
      isOptionalSubject(subject)
    );
    return examMarks.find(m => {
      const mSub = subjectById.get(m.subjectId);
      if (!mSub) return false;
      const mKey = getSubjectDedupKey(mSub.code, mSub.nameEn, isOptionalSubject(mSub));
      return mKey === targetKey;
    });
  };

  const validateResultInputs = (students: Student[]): string[] => {
    const issues: string[] = [];
    if (students.length === 0)
      return ['No active students found for the selected exam and filters.'];
    const marks = db.marks || [];
    students.forEach(student => {
      const studentSubjects = getSubjectsForResultStudent(student);
      const studentLabel = `${student.nameEn || student.id} (Roll ${formatPlainNumber(student.rollNo)})`;
      if (studentSubjects.length === 0) {
        issues.push(`${studentLabel}: No active subjects assigned for this class/group.`);
        return;
      }
      studentSubjects.forEach(subject => {
        const components = Array.isArray(subject.components) ? subject.components : [];
        if (components.length === 0) {
          issues.push(
            `${studentLabel}: Mark components are not configured for ${subject.nameEn}.`
          );
          return;
        }
        const mark = findMarkForStudentSubject(marks, student, subject);
        if (!mark) {
          issues.push(`${studentLabel}: Mark entry missing for ${subject.nameEn}.`);
          return;
        }
        if (mark.isAbsent || mark.isExempt) return;

        components.forEach(component => {
          const score = resolveComponentScoreValue(mark.componentScores, component);
          const maxAllowed = Number(component.maxMarks ?? subject.fullMarks ?? 100);
          if (score === null) {
            issues.push(
              `${studentLabel}: ${subject.nameEn} - ${component.name} mark is missing.`
            );
          } else if (score < 0 || score > maxAllowed) {
            issues.push(
              `${studentLabel}: ${subject.nameEn} - ${component.name} mark must be between 0 and ${maxAllowed}.`
            );
          }
        });
      });
    });
    return issues;
  };

  const handleGenerateResults = () => {
    if (!hasRequiredFilters) {
      setDownloadMessage('Session, Examination এবং Class সিলেক্ট করে তারপর Generate Results চাপুন।');
      return;
    }
    if (activeResultWorkflow?.finalized) {
      setDownloadMessage('Results are Final Submitted. Use Marks Correction to recalculate.');
      return;
    }
    const classStudents = studentsList.filter(student => {
      if (!student || student.status !== 'active') return false;
      if (student.academicYear !== selectedSession) return false;
      if (!isClassMatch(student.classId, selectedClassId)) return false;
      if (
        selectedSectionId &&
        !matchesSectionScope(student as any, selectedSectionId, sectionLookupList)
      ) {
        return false;
      }
      if (selectedShift && !isShiftMatch(student, selectedShift)) return false;
      if (selectedGroup && normalizeToken(student.group) !== normalizeToken(selectedGroup)) {
        return false;
      }
      return true;
    });
    const validationIssues = validateResultInputs(classStudents);
    if (validationIssues.length > 0) {
      setGenerationValidationErrors(validationIssues.slice(0, 80));
      setShowGenerationValidation(true);
      setDownloadMessage(
        `Could not generate results: ${validationIssues.length} incomplete or invalid entries found.`
      );
      return;
    }
    setGenerationValidationErrors([]);
    setShowGenerationValidation(false);
    setIsRecalculating(true);
    setTimeout(() => {
      const scopedSubjectMap = new Map<string, Subject>();
      const alignedMarksMap = new Map<string, StudentMark>();
      for (const m of db.marks || []) {
        if (m) alignedMarksMap.set(`${m.examId}__${m.studentId}__${m.subjectId}`, m);
      }

      classStudents.forEach(student => {
        const stuSubs = getSubjectsForResultStudent(student);
        stuSubs.forEach(sub => {
          if (!scopedSubjectMap.has(sub.id)) {
            scopedSubjectMap.set(sub.id, sub);
          }
          const matchedMark = findMarkForStudentSubject(db.marks || [], student, sub);
          if (matchedMark) {
            const normalizedScores: Record<string, number> = {
              ...(matchedMark.componentScores || {})
            };
            (sub.components || []).forEach(cmp => {
              const resolved = resolveComponentScoreValue(matchedMark.componentScores, cmp);
              if (resolved !== null) {
                normalizedScores[cmp.id] = resolved;
              }
            });
            const key = `${matchedMark.examId}__${student.id}__${sub.id}`;
            alignedMarksMap.set(key, {
              ...matchedMark,
              studentId: student.id,
              subjectId: sub.id,
              componentScores: normalizedScores
            });
          }
        });
      });

      const alignedMarks = Array.from(alignedMarksMap.values());
      const subjectsToUse = Array.from(scopedSubjectMap.values());
      const fallbackSubjects = subjectsList
        .filter(s => s && isClassMatch(s.classId, selectedClassId) && s.active !== false)
        .map(sub =>
          getEffectiveSubjectForScope(
            db,
            sub,
            sub.classId,
            selectedExamId,
            sub.group,
            selectedSession || activeExamYear,
            selectedSectionId || undefined,
            selectedShift || undefined
          )
        );

      const generated = calculateAllResults(
        classStudents,
        activeExam.id,
        selectedSession || activeExamYear,
        subjectsToUse.length > 0 ? subjectsToUse : fallbackSubjects,
        alignedMarks,
        db.gradingPolicy,
        db.conversionRules || [],
        db.subjectAssignments || [],
        (db as any).subjectMarkDistributions
      );

      const otherResults = resultsList.filter(r => {
        if (!r) return false;
        if (r.examId !== selectedExamId) return true;
        if (r.academicYear !== selectedSession) return true;
        if (!isClassMatch(r.classId, selectedClassId)) return true;
        if (
          selectedSectionId &&
          !matchesSectionScope(r as any, selectedSectionId, sectionLookupList)
        ) {
          return true;
        }
        if (selectedShift && !isShiftMatch(r, selectedShift)) return true;
        if (selectedGroup && normalizeToken(r.group) !== normalizeToken(selectedGroup)) {
          return true;
        }
        return false;
      });

      const updatedResults = [...otherResults, ...generated];
      const previousResults = resultsList.filter(result => {
        if (result.examId !== selectedExamId) return false;
        if (result.academicYear !== selectedSession) return false;
        if (!isClassMatch(result.classId, selectedClassId)) return false;
        if (
          selectedSectionId &&
          !matchesSectionScope(result as any, selectedSectionId, sectionLookupList)
        ) {
          return false;
        }
        if (selectedShift && !isShiftMatch(result, selectedShift)) return false;
        if (selectedGroup && normalizeToken(result.group) !== normalizeToken(selectedGroup)) {
          return false;
        }
        return true;
      });
      const workflow = {
        ...(db.resultWorkflow || {}),
        [resultScopeKey]: {
          examId: selectedExamId,
          scopeKey: resultScopeKey,
          previousResults,
          generatedResultIds: generated.map(result => result.id),
          finalized: false,
          updatedAt: new Date().toISOString()
        }
      };
      let updatedDb: AppDatabase = { ...db, results: updatedResults, resultWorkflow: workflow };

      updatedDb = logAuditAction(
        updatedDb,
        'GENERATE_RESULTS',
        `Generated examination results for ${activeExamName} (${generated.length} students calculated)`
      );

      onUpdateDb(updatedDb);
      setIsRecalculating(false);
      if (generated.length > 0) {
        setViewingResult(normalizeResultForDisplay(generated[0]));
      }
      setDownloadMessage(
        `Calculated results for ${generated.length} students. Tabulation, Marksheets & Merit List updated!`
      );
      setTimeout(() => setDownloadMessage(null), 5000);
    }, 400);
  };

  const handleRemoveLegacyIncompleteResults = () => {
    const idsToRemove = new Set(legacyIncompleteResults.map(result => result.id));
    if (idsToRemove.size === 0) return;
    const confirmed = window.confirm(
      `Remove ${idsToRemove.size} unpublished results with no mark-entry records for this exam and session?`
    );
    if (!confirmed) return;
    const remainingResults = (db.results || []).filter(result => !idsToRemove.has(result.id));
    let updatedDb: AppDatabase = { ...db, results: remainingResults };
    updatedDb = logAuditAction(
      updatedDb,
      'REMOVE_LEGACY_INCOMPLETE_RESULTS',
      `Removed ${idsToRemove.size} unpublished legacy results with no mark-entry records for ${activeExamName}.`
    );
    onUpdateDb(updatedDb);
    setViewingResult(null);
    setDownloadMessage(`Removed ${idsToRemove.size} incomplete results.`);
  };

  const handleUndoGeneratedResults = () => {
    const snapshot = activeResultWorkflow;
    if (!snapshot || snapshot.finalized) return;
    const generatedIds = new Set(snapshot.generatedResultIds);
    const withoutGenerated = (db.results || []).filter(result => !generatedIds.has(result.id));
    const restoredResults = [...withoutGenerated, ...snapshot.previousResults];
    const nextWorkflow = { ...(db.resultWorkflow || {}) };
    if (activeResultWorkflowKey) delete nextWorkflow[activeResultWorkflowKey];
    let updatedDb: AppDatabase = { ...db, results: restoredResults, resultWorkflow: nextWorkflow };
    updatedDb = logAuditAction(
      updatedDb,
      'UNDO_GENERATED_RESULTS',
      `Restored previous results for ${activeExamName}.`
    );
    onUpdateDb(updatedDb);
    setViewingResult(null);
    setDownloadMessage('Previous results restored.');
  };

  const handleFinalSubmitResults = () => {
    const snapshot = activeResultWorkflow;
    if (!snapshot || snapshot.finalized) return;
    const nextWorkflow = {
      ...(db.resultWorkflow || {}),
      [activeResultWorkflowKey || resultScopeKey]: {
        ...snapshot,
        finalized: true,
        updatedAt: new Date().toISOString()
      }
    };
    let updatedDb: AppDatabase = { ...db, resultWorkflow: nextWorkflow };
    updatedDb = logAuditAction(
      updatedDb,
      'FINAL_SUBMIT_RESULTS',
      `Final submitted results for ${activeExamName}.`
    );
    onUpdateDb(updatedDb);
    setDownloadMessage('Results marked as Final Submitted.');
  };

  const getAdditionalSubjectInfo = (result: CalculatedResult, studentClass: string) => {
    const enabledForClass =
      mSettings.showAdditionalSubjectFor9_10_College !== false && isClass9_10OrCollege(studentClass);
    if (!enabledForClass) return null;

    const allSubs = Array.isArray(result.subjectResults) ? result.subjectResults : [];
    const optionalSub = allSubs.find(s => Boolean(s.isOptional));
    if (!optionalSub) return null;

    const breakdown = Array.isArray(optionalSub.componentBreakdown)
      ? optionalSub.componentBreakdown
      : [];
    const hasCq = breakdown.some(c => String(c.code || '').toUpperCase() === 'CQ');
    const hasMcq = breakdown.some(c => String(c.code || '').toUpperCase() === 'MCQ');
    const hasPrac = breakdown.some(c =>
      ['PR', 'PRAC', 'PRACTICAL'].includes(String(c.code || '').toUpperCase())
    );

    const cqVal = breakdown.find(c => c.code === 'CQ')?.obtainedMarks ?? '-';
    const mcqVal = breakdown.find(c => c.code === 'MCQ')?.obtainedMarks ?? '-';
    const prVal = breakdown.find(c => c.code === 'PR')?.obtainedMarks ?? '-';

    const gp = Number(optionalSub.gradePoint || 0);
    const gpAbove2 = Math.max(0, gp - 2).toFixed(2);
    return {
      name: optionalSub.subjectNameEn || (optionalSub as any).subjectName || 'Additional Subject',
      fullMarks: optionalSub.fullMarks || 100,
      hasCq,
      hasMcq,
      hasPrac,
      cq: cqVal,
      mcq: mcqVal,
      practical: prVal,
      obtainedMarks: optionalSub.totalConverted ?? optionalSub.totalObtained ?? 0,
      letterGrade: optionalSub.letterGrade || 'F',
      gradePoint: gp.toFixed(2),
      gpAbove2
    };
  };

  const getQrPayload = (result: CalculatedResult): string => {
    const statusText =
      result.resultStatus === 'PASSED'
        ? `PASSED (GPA ${(result.gpa || 0).toFixed(2)}, ${result.letterGrade || 'F'})`
        : result.resultStatus || 'FAIL';

    return [
      `Name: ${result.studentNameEn || 'Student'}`,
      `Roll: ${formatPlainNumber(result.studentRoll, '')}`,
      `Marks: ${result.totalObtainedMarks ?? 0}`,
      `Result: ${statusText}`
    ].join('\n');
  };

  const buildStudentInfoRows = (
    result: CalculatedResult,
    student: Student | undefined,
    studentClass: string,
    studentSection: string,
    displayGroup: string | null,
    fatherName: string,
    motherName: string
  ): Array<[string, string, string?, string?]> => {
    const showParents = mSettings.showFatherMotherName !== false;
    const showMeta = mSettings.showGroupSectionRoll !== false;
    const showStudentId = mSettings.showStudentId !== false;
    const showAdmissionId = mSettings.showAdmissionId !== false;
    const showShift = mSettings.showShift !== false;

    const leftItems: Array<[string, string]> = [['STUDENT NAME', result.studentNameEn || 'Student']];
    if (showParents) {
      leftItems.push(["FATHER'S NAME", fatherName]);
      leftItems.push(["MOTHER'S NAME", motherName]);
    }
    if (showMeta) {
      leftItems.push(['SECTION', studentSection]);
    }
    if (showStudentId) {
      leftItems.push(['STUDENT ID', getStudentIdValue(student, result)]);
    }
    if (showAdmissionId) {
      leftItems.push(['ADMISSION ID', getAdmissionIdValue(student, result)]);
    }

    const rightItems: Array<[string, string]> = [['CLASS', studentClass]];
    if (showMeta) {
      rightItems.push(['ROLL NO', formatPlainNumber(result.studentRoll)]);
      if (displayGroup) {
        rightItems.push(['GROUP', displayGroup]);
      }
    }
    if (showShift) {
      rightItems.push(['SHIFT', getShiftValue(student, result)]);
    }

    const totalRows = Math.max(leftItems.length, rightItems.length);
    const rows: Array<[string, string, string?, string?]> = [];
    for (let i = 0; i < totalRows; i++) {
      const [lLabel, lVal] = leftItems[i] || ['', ''];
      const [rLabel, rVal] = rightItems[i] || ['', ''];
      rows.push([lLabel, lVal, rLabel || undefined, rVal || undefined]);
    }
    return rows;
  };

  const generateSingleMarksheetBody = async (result: CalculatedResult): Promise<string> => {
    const studentRec = getStudentRecord(result);
    const studentClass = getSafeClassName(result.classId, studentRec);
    const studentSection = getSectionName(
      result.sectionId || studentRec?.sectionId,
      result.classId || studentRec?.classId,
      db
    );
    const displayGroup = getDisplayGroupForResult(result, studentRec);
    const additionalSub = getAdditionalSubjectInfo(result, studentClass);
    const fatherName = getFatherName(studentRec);
    const motherName = getMotherName(studentRec);
    const studentPhoto = getStudentPhoto(studentRec);

    const fw = isBwBold ? '700' : '600';
    const fwHeavy = isBwBold ? '900' : '800';
    const ink = '#000000';
    const borderInk = '#000000';
    const headerBg = isBwBold ? '#E5E7EB' : '#F1F5F9';

    const qrPayload = getQrPayload(result);
    const qrDataUrl =
      mSettings.showQrCode !== false ? await generateQrDataUrl(qrPayload, 320) : '';
    const qrHtml =
      mSettings.showQrCode !== false && qrDataUrl
        ? `<div style="margin-top:16px; border:1.5px solid ${borderInk}; padding:3px; background:#fff; display:flex; align-items:center; justify-content:center; flex-shrink:0;">
          <img src="${qrDataUrl}" alt="Result Verification QR Code" style="width:76px; height:76px; object-fit:contain; image-rendering:crisp-edges; display:block;" />
        </div>`
        : '';

    const logoHtml =
      mSettings.showLogo && db?.schoolSettings?.logoUrl
        ? `<div style="text-align:center; margin-bottom:4px;">
          <img src="${db.schoolSettings.logoUrl}" alt="School Logo" style="max-height:54px; max-width:76px; object-fit:contain; margin:0 auto;" />
        </div>`
        : '';

    const scaleRowsHtml = GRADE_SCALE_ROWS.map(
      row => `
        <tr>
          <td style="border:1px solid ${borderInk}; padding:1px 4px; text-align:center; font-size:9px; font-weight:${fwHeavy};">${row.grade}</td>
          <td style="border:1px solid ${borderInk}; padding:1px 4px; text-align:center; font-size:9px; font-weight:${fwHeavy};">${row.interval}</td>
          <td style="border:1px solid ${borderInk}; padding:1px 4px; text-align:center; font-size:9px; font-weight:${fwHeavy};">${row.point}</td>
        </tr>
      `
    ).join('');

    const gradingScaleHtml =
      mSettings.showGradingScale !== false
        ? `<table style="border-collapse:collapse; width:126px; flex-shrink:0; color:${ink};">
          <thead>
            <tr style="background:${headerBg};">
              <th style="border:1px solid ${borderInk}; padding:2px 3px; font-size:8.5px; font-weight:${fwHeavy};">Letter Grade</th>
              <th style="border:1px solid ${borderInk}; padding:2px 3px; font-size:8.5px; font-weight:${fwHeavy};">Class Interval</th>
              <th style="border:1px solid ${borderInk}; padding:2px 3px; font-size:8.5px; font-weight:${fwHeavy};">Grade Point</th>
            </tr>
          </thead>
          <tbody>${scaleRowsHtml}</tbody>
        </table>`
        : '';

    const metaParts: string[] = [];
    if (mSettings.showEiin && db?.schoolSettings?.eiin)
      metaParts.push(`EIIN: ${db.schoolSettings.eiin}`);
    if (mSettings.showInstituteCode && db?.schoolSettings?.instituteCode)
      metaParts.push(`Code: ${db.schoolSettings.instituteCode}`);
    if (mSettings.showBoardName && db?.schoolSettings?.boardName)
      metaParts.push(`Board: ${db.schoolSettings.boardName}`);

    const mainSubjects = (result.subjectResults || []).filter(
      s => !s.isOptional || !additionalSub
    );
    const rowCount = Math.max(mainSubjects.length, 1);
    const mainCols = getMarksheetComponentColumns(
      mainSubjects,
      Boolean(mSettings.showComponentBreakdown)
    );

    const rowsHtml = mainSubjects
      .map((sub, idx) => {
        const breakdown = Array.isArray(sub.componentBreakdown) ? sub.componentBreakdown : [];
        const cqVal = breakdown.find(c => c.code === 'CQ')?.obtainedMarks ?? '-';
        const mcqVal = breakdown.find(c => c.code === 'MCQ')?.obtainedMarks ?? '-';
        const prVal = breakdown.find(c => c.code === 'PR')?.obtainedMarks ?? '-';

        const breakdownCells = [
          mainCols.showCq
            ? `<td style="text-align:center; font-weight:${fwHeavy}; border:1px solid ${borderInk}; padding:4px 5px;">${cqVal}</td>`
            : '',
          mainCols.showMcq
            ? `<td style="text-align:center; font-weight:${fwHeavy}; border:1px solid ${borderInk}; padding:4px 5px;">${mcqVal}</td>`
            : '',
          mainCols.showPrac
            ? `<td style="text-align:center; font-weight:${fwHeavy}; border:1px solid ${borderInk}; padding:4px 5px;">${prVal}</td>`
            : ''
        ].join('');

        const gradeCells = mSettings.showGradePoint
          ? `
          <td style="text-align:center; font-weight:${fwHeavy}; border:1px solid ${borderInk}; padding:4px 5px;">${sub.letterGrade || 'F'}</td>
          <td style="text-align:center; font-weight:${fwHeavy}; border:1px solid ${borderInk}; padding:4px 5px;">${(sub.gradePoint || 0).toFixed(2)}</td>
        `
          : '';

        const gpaSpanCell =
          idx === 0 && mSettings.showMergedGpaColumn !== false
            ? `<td rowspan="${rowCount}" style="text-align:center; vertical-align:middle; font-weight:${fwHeavy}; border:1.5px solid ${borderInk}; padding:6px; background:#F8FAFC; width:82px;">
            <div style="font-size:15px;">${(result.gpa || 0).toFixed(2)}</div>
            <div style="font-size:12px;">(${result.letterGrade || 'F'})</div>
          </td>`
            : '';

        return `
        <tr>
          <td style="text-align:center; font-weight:${fwHeavy}; border:1px solid ${borderInk}; padding:4px 5px;">${idx + 1}</td>
          <td style="font-weight:${fwHeavy}; border:1px solid ${borderInk}; padding:4px 6px;">${sub.subjectNameEn || (sub as any).subjectName || 'Subject'}</td>
          <td style="text-align:center; font-weight:${fwHeavy}; border:1px solid ${borderInk}; padding:4px 5px;">${sub.fullMarks || 100}</td>
          ${breakdownCells}
          <td style="text-align:center; font-weight:${fwHeavy}; border:1px solid ${borderInk}; padding:4px 5px;">${sub.totalConverted ?? sub.totalObtained ?? 0}</td>
          ${gradeCells}
          ${gpaSpanCell}
        </tr>
      `;
      })
      .join('');

    const breakdownHeaders = [
      mainCols.showCq
        ? `<th style="text-align:center; font-weight:${fwHeavy}; background:${headerBg}; border:1.5px solid ${borderInk}; padding:5px;">CQ</th>`
        : '',
      mainCols.showMcq
        ? `<th style="text-align:center; font-weight:${fwHeavy}; background:${headerBg}; border:1.5px solid ${borderInk}; padding:5px;">MCQ</th>`
        : '',
      mainCols.showPrac
        ? `<th style="text-align:center; font-weight:${fwHeavy}; background:${headerBg}; border:1.5px solid ${borderInk}; padding:5px;">PRACTICAL</th>`
        : ''
    ].join('');

    const gradeHeaders = mSettings.showGradePoint
      ? `
        <th style="text-align:center; font-weight:${fwHeavy}; background:${headerBg}; border:1.5px solid ${borderInk}; padding:5px;">LETTER GRADE</th>
        <th style="text-align:center; font-weight:${fwHeavy}; background:${headerBg}; border:1.5px solid ${borderInk}; padding:5px;">GRADE POINT</th>
      `
      : '';

    const gpaHeader =
      mSettings.showMergedGpaColumn !== false
        ? `<th style="text-align:center; font-weight:${fwHeavy}; background:${headerBg}; border:1.5px solid ${borderInk}; padding:5px;">GPA</th>`
        : '';

    const additionalSubjectHtml = additionalSub
      ? `
        <div style="margin-bottom:10px;">
          <div style="font-size:11px; font-weight:${fwHeavy}; text-transform:uppercase; margin-bottom:3px;">ADDITIONAL SUBJECT:</div>
          <table style="width:100%; border-collapse:collapse; font-size:10.5px; font-weight:${fwHeavy}; color:${ink}; border:1.5px solid ${borderInk};">
            <thead>
              <tr style="background:${headerBg};">
                <th style="border:1px solid ${borderInk}; padding:4px 6px; text-align:left;">SUBJECT NAME</th>
                <th style="border:1px solid ${borderInk}; padding:4px 5px; text-align:center;">FULL MARKS</th>
                ${additionalSub.hasCq ? `<th style="border:1px solid ${borderInk}; padding:4px 5px; text-align:center;">CQ</th>` : ''}
                ${additionalSub.hasMcq ? `<th style="border:1px solid ${borderInk}; padding:4px 5px; text-align:center;">MCQ</th>` : ''}
                ${additionalSub.hasPrac ? `<th style="border:1px solid ${borderInk}; padding:4px 5px; text-align:center;">PRACTICAL</th>` : ''}
                <th style="border:1px solid ${borderInk}; padding:4px 5px; text-align:center;">OBTAINED MARKS</th>
                <th style="border:1px solid ${borderInk}; padding:4px 5px; text-align:center;">LETTER GRADE</th>
                <th style="border:1px solid ${borderInk}; padding:4px 5px; text-align:center;">GRADE POINT</th>
                ${mSettings.showGpAbove2 !== false ? `<th style="border:1px solid ${borderInk}; padding:4px 5px; text-align:center;">GP ABOVE 2.00</th>` : ''}
              </tr>
            </thead>
            <tbody>
              <tr>
                <td style="border:1px solid ${borderInk}; padding:4px 6px;">${additionalSub.name}</td>
                <td style="border:1px solid ${borderInk}; padding:4px 5px; text-align:center;">${additionalSub.fullMarks}</td>
                ${additionalSub.hasCq ? `<td style="border:1px solid ${borderInk}; padding:4px 5px; text-align:center;">${additionalSub.cq}</td>` : ''}
                ${additionalSub.hasMcq ? `<td style="border:1px solid ${borderInk}; padding:4px 5px; text-align:center;">${additionalSub.mcq}</td>` : ''}
                ${additionalSub.hasPrac ? `<td style="border:1px solid ${borderInk}; padding:4px 5px; text-align:center;">${additionalSub.practical}</td>` : ''}
                <td style="border:1px solid ${borderInk}; padding:4px 5px; text-align:center;">${additionalSub.obtainedMarks}</td>
                <td style="border:1px solid ${borderInk}; padding:4px 5px; text-align:center;">${additionalSub.letterGrade}</td>
                <td style="border:1px solid ${borderInk}; padding:4px 5px; text-align:center;">${additionalSub.gradePoint}</td>
                ${mSettings.showGpAbove2 !== false ? `<td style="border:1px solid ${borderInk}; padding:4px 5px; text-align:center;">${additionalSub.gpAbove2}</td>` : ''}
              </tr>
            </tbody>
          </table>
        </div>
      `
      : '';

    const photoHtml =
      mSettings.showStudentPhoto !== false
        ? `<div style="width:84px; height:98px; border:1.5px solid ${borderInk}; display:flex; align-items:center; justify-content:center; overflow:hidden; background:#F8FAFC; flex-shrink:0;">
          ${
            studentPhoto
              ? `<img src="${studentPhoto}" alt="${result.studentNameEn}" style="width:100%; height:100%; object-fit:cover;" />`
              : `<span style="font-size:10px; font-weight:${fwHeavy};">PHOTO</span>`
          }
        </div>`
        : '';

    const infoRows = buildStudentInfoRows(
      result,
      studentRec,
      studentClass,
      studentSection,
      displayGroup,
      fatherName,
      motherName
    );

    const infoTableHtml = `
      <table style="width:100%; border-collapse:collapse; font-size:11px; font-weight:${fwHeavy}; color:${ink};">
        <tbody>
          ${infoRows
            .map(
              ([l1, v1, l2, v2]) => `
            <tr>
              <td style="padding:2px 4px; width:126px; white-space:nowrap;">${l1}</td>
              <td style="padding:2px 4px; width:12px; text-align:center;">${l1 ? ':' : ''}</td>
              <td style="padding:2px 8px;">${v1}</td>
              ${
                l2
                  ? `<td style="padding:2px 4px; width:82px; white-space:nowrap;">${l2}</td><td style="padding:2px 4px; width:12px; text-align:center;">:</td><td style="padding:2px 6px; width:120px; white-space:nowrap;">${v2 || ''}</td>`
                  : '<td colspan="3"></td>'
              }
            </tr>
          `
            )
            .join('')}
        </tbody>
      </table>
    `;

    const signaturesHtml = mSettings.showSignatures
      ? `
        <div style="display:flex; justify-content:space-between; gap:44px; margin-top:64px; font-size:11px; font-weight:${fwHeavy}; color:${ink};">
          <div style="border-top:1.5px solid ${borderInk}; flex:1; text-align:center; padding-top:6px;">${mSettings.signature1Title || 'Class Teacher'}</div>
          <div style="border-top:1.5px solid ${borderInk}; flex:1; text-align:center; padding-top:6px;">${mSettings.signature2Title || 'Exam Controller'}</div>
          <div style="border-top:1.5px solid ${borderInk}; flex:1; text-align:center; padding-top:6px;">${mSettings.signature3Title || 'Headmaster / Principal'}</div>
        </div>
      `
      : '';

    const taglineHtml =
      mSettings.showFooterTagline !== false && mSettings.footerTaglineText
        ? `<div style="margin-top:10px; text-align:center; font-size:10.5px; font-style:italic; font-weight:${fwHeavy}; color:${ink};">${mSettings.footerTaglineText}</div>`
        : '';

    return `
      <div style="font-family:'Segoe UI', Arial, sans-serif; color:${ink}; font-weight:${fw}; border:2px solid ${borderInk}; padding:14px; background:#fff;">
        <div style="display:flex; align-items:flex-start; justify-content:space-between; gap:10px; border-bottom:1.5px solid ${borderInk}; padding-bottom:8px; margin-bottom:10px;">
          ${qrHtml}
          <div style="flex:1; text-align:center;">
            ${logoHtml}
            <h1 style="margin:0; font-size:18px; text-transform:uppercase; font-weight:${fwHeavy};">${schoolName}</h1>
            ${mSettings.showSchoolAddress && db?.schoolSettings?.address ? `<p style="margin:1px 0; font-size:10.5px; font-weight:${fwHeavy};">${db.schoolSettings.address}</p>` : ''}
            ${metaParts.length > 0 ? `<p style="margin:1px 0; font-size:10px; font-weight:${fwHeavy};">${metaParts.join(' | ')}</p>` : ''}
            <div style="margin-top:4px; font-size:11.5px; font-weight:${fwHeavy}; text-transform:uppercase;">${mSettings.headerTitle || 'ACADEMIC TRANSCRIPT & MARK SHEET'}</div>
            <div style="font-size:10.5px; font-weight:${fwHeavy};">${activeExamName}- Academic Session ${result.academicYear || activeExamYear}</div>
          </div>
          ${gradingScaleHtml}
        </div>

        <div style="display:flex; align-items:center; justify-content:space-between; gap:10px; border:1.5px solid ${borderInk}; padding:6px 8px; margin-bottom:10px;">
          <div style="flex:1;">${infoTableHtml}</div>
          ${photoHtml}
        </div>

        <table style="width:100%; border-collapse:collapse; font-size:10.5px; font-weight:${fwHeavy}; border:1.5px solid ${borderInk}; margin-bottom:10px;">
          <thead>
            <tr>
              <th style="text-align:center; background:${headerBg}; border:1.5px solid ${borderInk}; padding:5px;">SI. NO.</th>
              <th style="text-align:left; background:${headerBg}; border:1.5px solid ${borderInk}; padding:5px;">SUBJECT NAME</th>
              <th style="text-align:center; background:${headerBg}; border:1.5px solid ${borderInk}; padding:5px;">FULL MARKS</th>
              ${breakdownHeaders}
              <th style="text-align:center; background:${headerBg}; border:1.5px solid ${borderInk}; padding:5px;">OBTAINED MARKS</th>
              ${gradeHeaders}
              ${gpaHeader}
            </tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
        </table>

        ${additionalSubjectHtml}

        <table style="width:100%; border-collapse:collapse; font-size:10.5px; font-weight:${fwHeavy}; border:1.5px solid ${borderInk}; margin-bottom:8px;">
          <thead>
            <tr style="background:${headerBg};">
              <th style="border:1px solid ${borderInk}; padding:4px; text-align:center;">TOTAL MARKS</th>
              <th style="border:1px solid ${borderInk}; padding:4px; text-align:center;">TOTAL OBTAINED MARKS</th>
              <th style="border:1px solid ${borderInk}; padding:4px; text-align:center;">FINAL GPA:</th>
              ${mSettings.showResultStatus ? `<th style="border:1px solid ${borderInk}; padding:4px; text-align:center;">RESULT</th>` : ''}
              ${mSettings.showMeritPosition !== false ? `<th style="border:1px solid ${borderInk}; padding:4px; text-align:center;">MERIT POSITION:</th>` : ''}
            </tr>
          </thead>
          <tbody>
            <tr>
              <td style="border:1px solid ${borderInk}; padding:5px; text-align:center;">${result.totalFullMarks || 0}</td>
              <td style="border:1px solid ${borderInk}; padding:5px; text-align:center;">${result.totalObtainedMarks || 0}</td>
              <td style="border:1px solid ${borderInk}; padding:5px; text-align:center;">${(result.gpa || 0).toFixed(2)} (${result.letterGrade || 'F'})</td>
              ${mSettings.showResultStatus ? `<td style="border:1px solid ${borderInk}; padding:5px; text-align:center;">${result.resultStatus}</td>` : ''}
              ${mSettings.showMeritPosition !== false ? `<td style="border:1px solid ${borderInk}; padding:5px; text-align:center;">${formatPlainNumber(result.meritRank)}</td>` : ''}
            </tr>
          </tbody>
        </table>

        ${signaturesHtml}
        ${taglineHtml}
      </div>
    `;
  };

  const handlePrintSingleMarksheet = async (result: CalculatedResult) => {
    const bodyContent = await generateSingleMarksheetBody(result);
    printDocument(`${result.studentNameEn} - Mark Sheet (${activeExamName})`, bodyContent);
  };

  const handleDownloadSingleMarksheet = async (result: CalculatedResult) => {
    const cleanRoll = formatPlainNumber(result.studentRoll, 'NA');
    const filename = `MarkSheet_${(result.studentNameEn || 'Student').replace(/\s+/g, '_')}_Roll_${cleanRoll}`;
    const bodyContent = await generateSingleMarksheetBody(result);
    downloadHtmlDocument(filename, `${result.studentNameEn} - Mark Sheet`, bodyContent);
    setDownloadMessage(
      `Mark sheet downloaded successfully for ${result.studentNameEn} (Roll ${cleanRoll}).`
    );
    setTimeout(() => setDownloadMessage(null), 5000);
  };

  const handlePrintAllClassMarksheets = async () => {
    if (examResults.length === 0) {
      alert('No calculated results available to print.');
      return;
    }
    const bodies = await Promise.all(examResults.map(r => generateSingleMarksheetBody(r)));
    const combinedBody = bodies
      .map(
        (body, idx) => `
      <div style="${idx < bodies.length - 1 ? 'page-break-after: always; padding-bottom: 24px; margin-bottom: 24px;' : ''}">
        ${body}
      </div>
    `
      )
      .join('');
    printDocument(`All Mark Sheets - ${activeExamName}`, combinedBody);
  };

  const handleDownloadAllClassMarksheets = async () => {
    if (examResults.length === 0) {
      alert('No calculated results available to download.');
      return;
    }

    const bodies = await Promise.all(examResults.map(r => generateSingleMarksheetBody(r)));
    const combinedBody = bodies
      .map(
        (body, idx) => `
      <div style="${idx < bodies.length - 1 ? 'page-break-after: always; padding-bottom: 28px; margin-bottom: 28px;' : ''}">
        ${body}
      </div>
    `
      )
      .join('');

    const filename = `All_MarkSheets_${activeExamName.replace(/\s+/g, '_')}_${selectedClassId || 'class'}`;
    downloadHtmlDocument(filename, `All Mark Sheets - ${activeExamName}`, combinedBody);
    setDownloadMessage(
      `Consolidated mark sheets for all ${examResults.length} students downloaded successfully!`
    );
    setTimeout(() => setDownloadMessage(null), 5000);
  };

  const handleDownloadTabulationHtml = () => {
    const area = document.getElementById('tabulation-sheet-area');
    if (!area || examResults.length === 0) return;

    const htmlContent = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>Tabulation Sheet - ${activeExamName}</title>
  <style>
    @page { size: A4 landscape; margin: 8mm; }
    body { font-family: Arial, sans-serif; color: #000; margin: 0; padding: 8px; font-weight: 700; background: #fff; }
    .tab-header { display: flex; align-items: center; justify-content: space-between; gap: 12px; border-bottom: 2px solid #000; padding-bottom: 8px; margin-bottom: 10px; }
    .tab-header-center { flex: 1; text-align: center; }
    .tab-header-center h1 { margin: 0; font-size: 18px; font-weight: 900; text-transform: uppercase; }
    .tab-header-center p { margin: 2px 0 0; font-size: 11px; font-weight: 800; }
    .tab-logo { width: 56px; height: 56px; object-fit: contain; }
    table { width: 100%; border-collapse: collapse; font-size: 9.5px; }
    th, td { border: 1.2px solid #000; padding: 3px 4px; color: #000; }
    th { background: #e5e7eb; font-weight: 900; text-transform: uppercase; }
    .text-center { text-align: center; }
    .no-print { display: none !important; }
    .sig-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 44px; margin-top: 64px; text-align: center; font-size: 11px; font-weight: 900; }
    .sig-line { border-top: 1.5px solid #000; padding-top: 6px; }
  </style>
</head>
<body>
  ${area.innerHTML}
</body>
</html>`;

    downloadHtmlDocument(
      `Tabulation_Sheet_${activeExamName.replace(/\s+/g, '_')}`,
      `Tabulation Sheet - ${activeExamName}`,
      htmlContent
    );
    setDownloadMessage('Tabulation Sheet (.html) downloaded successfully!');
    setTimeout(() => setDownloadMessage(null), 4000);
  };

  const handleDownloadTabulationCsv = () => {
    if (tabulationRows.length === 0) return;
    const headers = [
      'Merit',
      'Roll',
      'Student Name',
      'Class',
      'Section',
      'Shift',
      'Group',
      'Total Marks',
      'Full Marks',
      'Percentage',
      'GPA',
      'Grade',
      'Status'
    ];
    const rows = tabulationRows.map(r => {
      const stu = getStudentRecord(r);
      const secLabel = getSectionName(r.sectionId || stu?.sectionId, r.classId || stu?.classId, db);
      return [
        formatPlainNumber(r.meritRank),
        formatPlainNumber(r.studentRoll),
        r.studentNameEn,
        getSafeClassName(r.classId, stu),
        secLabel || '-',
        r.shift || '-',
        getDisplayGroupForResult(r, stu) || '-',
        r.totalObtainedMarks,
        r.totalFullMarks,
        `${(r.percentage || 0).toFixed(1)}%`,
        (r.gpa || 0).toFixed(2),
        r.letterGrade,
        r.resultStatus
      ];
    });
    downloadCsv(`Tabulation_Sheet_${activeExamName.replace(/\s+/g, '_')}`, headers, rows);
    setDownloadMessage(`Tabulation sheet CSV downloaded successfully (${rows.length} records)!`);
    setTimeout(() => setDownloadMessage(null), 5000);
  };

  const topPerformers = examResults
    .filter(r => r.resultStatus === 'PASSED' && r.meritRank && r.meritRank <= 3)
    .sort((a, b) => (a.meritRank || 0) - (b.meritRank || 0));

  const sortedMeritAll = [...examResults]
    .filter(r => r.resultStatus === 'PASSED')
    .sort((a, b) => {
      const rollA = Number(formatPlainNumber(a.studentRoll, ''));
      const rollB = Number(formatPlainNumber(b.studentRoll, ''));
      if (Number.isFinite(rollA) && Number.isFinite(rollB) && rollA !== rollB) {
        return rollA - rollB;
      }
      return formatPlainNumber(a.studentRoll, '').localeCompare(
        formatPlainNumber(b.studentRoll, ''),
        undefined,
        { numeric: true }
      );
    });

  const selectedClassObj = classesList.find(c => c.id === selectedClassId);
  const tabulationClassLabel = !selectedClassId
    ? '-'
    : selectedClassObj?.nameEn ||
      selectedClassObj?.name ||
      (selectedClassObj as any)?.className ||
      selectedClassId;
  const tabulationSectionLabel = !selectedSectionId
    ? '-'
    : getSectionName(selectedSectionId, selectedClassId || undefined, db) || selectedSectionId;
  const tabulationGroupLabel = selectedGroup || '-';
  const tabulationSessionLabel = selectedSession || '-';
  const logoSrc = db?.website?.settings?.logoUrl || db?.schoolSettings?.logoUrl;
  const addressText = db?.website?.settings?.address || db?.schoolSettings?.address || '';
  const eiinText = db?.website?.settings?.eiin || db?.schoolSettings?.eiin || '';

  const handlePrintMeritList = () => {
    if (sortedMeritAll.length === 0) return;
    const rowsHtml = sortedMeritAll
      .map(r => {
        const stu = getStudentRecord(r);
        return `
          <tr>
            <td style="border:1px solid #000; padding:3px 5px; text-align:center; font-weight:700;">${formatPlainNumber(r.studentRoll)}</td>
            <td style="border:1px solid #000; padding:3px 7px; text-align:left; font-weight:700; white-space:nowrap;">${r.studentNameEn}</td>
            <td style="border:1px solid #000; padding:3px 5px; text-align:center; font-weight:700;">${getSafeClassName(r.classId, stu)}</td>
            <td style="border:1px solid #000; padding:3px 5px; text-align:center; font-weight:700;">${r.totalFullMarks || 0}</td>
            <td style="border:1px solid #000; padding:3px 5px; text-align:center; font-weight:700;">${r.totalObtainedMarks || 0}</td>
            <td style="border:1px solid #000; padding:3px 5px; text-align:center; font-weight:700;">${(r.percentage || 0).toFixed(1)}%</td>
            <td style="border:1px solid #000; padding:3px 5px; text-align:center; font-weight:700;">${(r.gpa || 0).toFixed(2)}</td>
            <td style="border:1px solid #000; padding:3px 5px; text-align:center; font-weight:700;">${r.letterGrade || 'F'}</td>
            <td style="border:1px solid #000; padding:3px 5px; text-align:center; font-weight:900;">${formatPlainNumber(r.meritRank)}</td>
            <td style="border:1px solid #000; padding:3px 5px; text-align:center; font-weight:700; text-transform:uppercase;">${r.resultStatus || 'PASSED'}</td>
          </tr>
        `;
      })
      .join('');

    const addressTextLocal = db?.website?.settings?.address || db?.schoolSettings?.address || '';
    const logoHtml = logoSrc
      ? `<img src="${logoSrc}" alt="School Logo" style="width:56px; height:56px; object-fit:contain; flex-shrink:0;" />`
      : `<div style="width:56px; flex-shrink:0;"></div>`;

    const bodyHtml = `
      <div style="font-family:'Segoe UI', Arial, sans-serif; color:#000; padding:4px;">
        <div style="display:flex; align-items:center; justify-content:space-between; gap:12px; border-bottom:3px double #000; padding-bottom:8px; margin-bottom:10px;">
          ${logoHtml}
          <div style="flex:1; text-align:center;">
            <h1 style="margin:0; font-size:17px; font-weight:900; text-transform:uppercase;">${schoolName}</h1>
            ${addressTextLocal ? `<p style="margin:2px 0 0; font-size:10.5px; font-weight:700;">${addressTextLocal}</p>` : ''}
            <p style="margin:2px 0 0; font-size:10.5px; font-weight:800;">${eiinText ? `EIIN: ${eiinText} | ` : ''}MERIT LIST – ${activeExamName.toUpperCase()}</p>
            <p style="margin:2px 0 0; font-size:10.5px; font-weight:900; text-transform:uppercase;">CLASS: ${tabulationClassLabel.toUpperCase()} | SECTION: ${tabulationSectionLabel.toUpperCase()} | GROUP: ${tabulationGroupLabel.toUpperCase()} | SESSION: ${tabulationSessionLabel}</p>
            <p style="margin:2px 0 0; font-size:10px; font-weight:800; text-transform:uppercase;">COMPLETE EXAMINATION RANK SHEET (${sortedMeritAll.length} PASSED CANDIDATES)</p>
          </div>
          <div style="width:56px; flex-shrink:0;"></div>
        </div>
        <table style="width:100%; border-collapse:collapse; border:1.5px solid #000; font-size:10px;">
          <thead>
            <tr style="background:#f3f4f6; text-transform:uppercase; font-weight:900;">
              <th style="border:1px solid #000; padding:4px 5px; text-align:center;">CLASS<br/>ROLL</th>
              <th style="border:1px solid #000; padding:4px 7px; text-align:center;">STUDENT NAME</th>
              <th style="border:1px solid #000; padding:4px 5px; text-align:center;">CLASS</th>
              <th style="border:1px solid #000; padding:4px 5px; text-align:center;">TOTAL<br/>MARKS</th>
              <th style="border:1px solid #000; padding:4px 5px; text-align:center;">OBTAINED<br/>MARKS</th>
              <th style="border:1px solid #000; padding:4px 5px; text-align:center;">%</th>
              <th style="border:1px solid #000; padding:4px 5px; text-align:center;">GPA</th>
              <th style="border:1px solid #000; padding:4px 5px; text-align:center;">GRADE</th>
              <th style="border:1px solid #000; padding:4px 5px; text-align:center;">MERIT<br/>POSITION</th>
              <th style="border:1px solid #000; padding:4px 5px; text-align:center;">STATUS</th>
            </tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
        </table>
      </div>
    `;

    printDocument(`Merit List - ${activeExamName}`, bodyHtml);
  };

  const viewingResultNormalized =
    hasRequiredFilters && viewingResult ? normalizeResultForDisplay(viewingResult) : null;
  const viewingStudentRec = viewingResultNormalized
    ? getStudentRecord(viewingResultNormalized)
    : undefined;
  const viewingClassName = viewingResultNormalized
    ? getSafeClassName(viewingResultNormalized.classId, viewingStudentRec)
    : '';
  const viewingDisplayGroup = viewingResultNormalized
    ? getDisplayGroupForResult(viewingResultNormalized, viewingStudentRec)
    : null;
  const viewingAdditionalSub = viewingResultNormalized
    ? getAdditionalSubjectInfo(viewingResultNormalized, viewingClassName)
    : null;
  const viewingFatherName = getFatherName(viewingStudentRec);
  const viewingMotherName = getMotherName(viewingStudentRec);
  const viewingStudentPhoto = getStudentPhoto(viewingStudentRec);
  const viewingMainSubjects = viewingResultNormalized
    ? (viewingResultNormalized.subjectResults || []).filter(
        s => !s.isOptional || !viewingAdditionalSub
      )
    : [];
  const viewingMainCols = getMarksheetComponentColumns(
    viewingMainSubjects,
    Boolean(mSettings.showComponentBreakdown)
  );
  const viewingSectionName = viewingResultNormalized
    ? getSectionName(
        viewingResultNormalized.sectionId || viewingStudentRec?.sectionId,
        viewingResultNormalized.classId || viewingStudentRec?.classId,
        db
      )
    : '';
  const viewingInfoRows = viewingResultNormalized
    ? buildStudentInfoRows(
        viewingResultNormalized,
        viewingStudentRec,
        viewingClassName,
        viewingSectionName,
        viewingDisplayGroup,
        viewingFatherName,
        viewingMotherName
      )
    : [];

  const tabulationSubjects = useMemo(() => {
    const map = new Map<string, TabulationSubjectMeta>();

    examResults.forEach(res => {
      const stu = getStudentRecord(res);
      (res.subjectResults || []).forEach(sub => {
        const meta = resolveEffectiveSubjectForResult(res, stu, sub);
        const dedupKey = getSubjectDedupKey(meta.code, meta.nameEn, Boolean(sub.isOptional));
        const key = String(sub.subjectId || dedupKey).trim();
        if (!dedupKey) return;

        const breakdown = Array.isArray(sub.componentBreakdown) ? sub.componentBreakdown : [];
        const hasCq = breakdown.some(c => String(c.code || '').toUpperCase() === 'CQ');
        const hasMcq = breakdown.some(c => String(c.code || '').toUpperCase() === 'MCQ');
        const hasPrac = breakdown.some(c =>
          ['PR', 'PRAC', 'PRACTICAL'].includes(String(c.code || '').toUpperCase())
        );

        const existing = map.get(dedupKey);
        if (!existing) {
          map.set(dedupKey, {
            key,
            dedupKey,
            name: meta.nameEn,
            fullMarks: meta.fullMarks,
            serialOrder: meta.serialOrder,
            hasCq,
            hasMcq,
            hasPrac,
            isOptional: Boolean(sub.isOptional)
          });
        } else {
          existing.fullMarks = meta.fullMarks;
          existing.serialOrder = Math.min(existing.serialOrder, meta.serialOrder);
          existing.hasCq = existing.hasCq || hasCq;
          existing.hasMcq = existing.hasMcq || hasMcq;
          existing.hasPrac = existing.hasPrac || hasPrac;
          existing.isOptional = existing.isOptional || Boolean(sub.isOptional);
        }
      });
    });

    return Array.from(map.values()).sort((a, b) => {
      if (a.serialOrder !== b.serialOrder) return a.serialOrder - b.serialOrder;
      return a.name.localeCompare(b.name);
    });
  }, [examResults, db, subjectsList]);

  return (
    <div className="space-y-5">
      {downloadMessage && (
        <div className="bg-emerald-50 border-2 border-emerald-400 text-emerald-900 p-4 rounded-xl text-xs font-bold flex items-center justify-between shadow-md">
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
            <span>{downloadMessage}</span>
          </div>
          <button
            onClick={() => setDownloadMessage(null)}
            className="text-emerald-700 hover:text-emerald-950 p-1 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Top Header Controls Bar */}
      <div className="bg-white p-4 rounded-xl border border-gray-200 shadow-2xs flex flex-col lg:flex-row lg:items-center justify-between gap-3 no-print">
        <div>
          <h3 className="text-base font-bold text-gray-900 flex items-center gap-2">
            <Award className="w-5 h-5 text-blue-600" />
            <span>Result Management & Mark Sheets</span>
          </h3>
          <p className="text-xs text-gray-500 mt-0.5">
            Board standard 5.0 GPA calculation, official tabulation, printable mark sheets & merit lists.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={selectedSession}
            onChange={e => {
              const newSession = e.target.value;
              setSelectedSession(newSession);
              setSelectedExamId('');
            }}
            className="text-xs font-bold bg-amber-50 border border-amber-300 rounded-lg px-2.5 py-2 text-amber-950"
          >
            <option value="">Select Session</option>
            {academicYearsList.map(ay => (
              <option key={ay.id} value={ay.year}>
                Session {ay.year}
                {ay.isCurrent ? ' (Current)' : ''}
              </option>
            ))}
          </select>

          <select
            value={selectedExamId}
            onChange={e => setSelectedExamId(e.target.value)}
            className="text-xs font-bold bg-gray-50 border border-gray-300 rounded-lg px-2.5 py-2 text-blue-900"
          >
            <option value="">Select Examination</option>
            {examinationsList
              .filter(e => !selectedSession || e.academicYear === selectedSession)
              .map(e => (
                <option key={e.id} value={e.id}>
                  {e.name || (e as any).examName} ({e.academicYear})
                </option>
              ))}
          </select>

          <select
            value={selectedClassId}
            onChange={e => {
              setSelectedClassId(e.target.value);
              setSelectedSectionId('');
            }}
            className="text-xs font-bold bg-gray-50 border border-gray-300 rounded-lg px-2.5 py-2 text-gray-800"
          >
            <option value="">Select Class</option>
            {classesList.map(c => {
              const cName = c?.nameEn || c?.name || (c as any)?.className || 'Class';
              return (
                <option key={c.id} value={c.id}>
                  {cName}
                </option>
              );
            })}
          </select>

          <select
            value={selectedSectionId}
            onChange={e => setSelectedSectionId(e.target.value)}
            className="text-xs font-bold bg-gray-50 border border-gray-300 rounded-lg px-2.5 py-2 text-gray-800"
          >
            <option value="">Select Section</option>
            {getSectionsForClass(selectedClassId || undefined, db).map(s => (
              <option key={s.id} value={s.id}>
                {s.name || s.nameEn || 'Section'}
              </option>
            ))}
          </select>

          <select
            value={selectedShift}
            onChange={e => setSelectedShift(e.target.value)}
            className="text-xs font-bold bg-gray-50 border border-gray-300 rounded-lg px-2.5 py-2 text-gray-800"
          >
            <option value="">Select Shift</option>
            <option value="Morning">Morning</option>
            <option value="Day">Day</option>
            {shiftsList
              .filter(
                sh =>
                  !sh.name.toLowerCase().includes('morning') &&
                  !sh.name.toLowerCase().includes('day')
              )
              .map(sh => (
                <option key={sh.id} value={sh.name}>
                  {sh.name}
                </option>
              ))}
          </select>

          <select
            value={selectedGroup}
            onChange={e => setSelectedGroup(e.target.value)}
            className="text-xs font-bold bg-gray-50 border border-gray-300 rounded-lg px-2.5 py-2 text-indigo-900"
          >
            <option value="">Select Group</option>
            {groupsList.map(grp => (
              <option key={grp.id} value={grp.name}>
                {grp.name}
              </option>
            ))}
          </select>

          {!activeResultWorkflow && legacyIncompleteResults.length > 0 && (
            <button
              onClick={handleRemoveLegacyIncompleteResults}
              className="bg-rose-50 hover:bg-rose-100 text-rose-800 border border-rose-300 text-xs font-bold px-3 py-2 rounded-lg flex items-center gap-1.5"
            >
              <Trash2 className="w-3.5 h-3.5" /> Remove Incomplete ({legacyIncompleteResults.length})
            </button>
          )}

          <button
            onClick={handleGenerateResults}
            disabled={isRecalculating || !hasRequiredFilters}
            className="bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white text-xs font-bold px-3.5 py-2 rounded-lg flex items-center gap-1.5 shadow-xs cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isRecalculating ? 'animate-spin' : ''}`} />
            <span>{isRecalculating ? 'Calculating GPA...' : 'Generate Results'}</span>
          </button>

          {activeResultWorkflow && !activeResultWorkflow.finalized && (
            <button
              onClick={handleUndoGeneratedResults}
              className="bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300 text-xs font-bold px-3 py-2 rounded-lg flex items-center gap-1.5"
            >
              <RefreshCw className="w-3.5 h-3.5" /> Undo / Restore
            </button>
          )}

          {activeResultWorkflow && !activeResultWorkflow.finalized && (
            <button
              onClick={() => {
                if (
                  window.confirm(
                    'Confirm Final Submit? This batch cannot be undone after Final Submit.'
                  )
                )
                  handleFinalSubmitResults();
              }}
              className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold px-3 py-2 rounded-lg flex items-center gap-1.5"
            >
              <ShieldCheck className="w-3.5 h-3.5" /> Final Submit
            </button>
          )}

          {activeResultWorkflow?.finalized && (
            <span className="text-xs font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2">
              Final Submitted · Marks corrections recalculate results
            </span>
          )}

          <button
            onClick={() => setIsMarksheetSettingsOpen(true)}
            className="bg-indigo-50 hover:bg-indigo-100 text-indigo-900 border border-indigo-200 text-xs font-bold px-3 py-2 rounded-lg flex items-center gap-1.5 shadow-2xs cursor-pointer"
          >
            <Sliders className="w-3.5 h-3.5 text-indigo-600" />
            <span>Marksheet Settings</span>
          </button>
        </div>
      </div>

      {showGenerationValidation && generationValidationErrors.length > 0 && (
        <div className="bg-amber-50 border border-amber-300 text-amber-950 p-4 rounded-xl no-print">
          <div className="flex items-center justify-between gap-3 mb-2">
            <strong className="text-sm">
              Generation blocked: Fix incomplete entries first ({generationValidationErrors.length})
            </strong>
            <button
              onClick={() => setShowGenerationValidation(false)}
              className="text-amber-900 p-1"
              aria-label="Close"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <ul className="list-disc pl-5 space-y-1 text-xs max-h-48 overflow-y-auto">
            {generationValidationErrors.map((issue, index) => (
              <li key={`${index}-${issue}`}>{issue}</li>
            ))}
          </ul>
          {generationValidationErrors.length >= 80 && (
            <p className="text-xs mt-2">Showing first 80 issues.</p>
          )}
        </div>
      )}

      {/* Tabs */}
      <div className="flex items-center gap-2 border-b border-gray-200 no-print">
        <button
          onClick={() => setActiveTab('tabulation')}
          className={`pb-2.5 px-3 text-xs font-bold border-b-2 transition-colors cursor-pointer ${
            activeTab === 'tabulation'
              ? 'border-blue-600 text-blue-600'
              : 'border-transparent text-gray-500 hover:text-gray-900'
          }`}
        >
          Tabulation Sheet ({examResults.length})
        </button>
        <button
          onClick={() => setActiveTab('marksheet')}
          className={`pb-2.5 px-3 text-xs font-bold border-b-2 transition-colors cursor-pointer ${
            activeTab === 'marksheet'
              ? 'border-blue-600 text-blue-600'
              : 'border-transparent text-gray-500 hover:text-gray-900'
          }`}
        >
          Individual Mark Sheet & Download
        </button>
        <button
          onClick={() => setActiveTab('merit')}
          className={`pb-2.5 px-3 text-xs font-bold border-b-2 transition-colors cursor-pointer ${
            activeTab === 'merit'
              ? 'border-blue-600 text-blue-600'
              : 'border-transparent text-gray-500 hover:text-gray-900'
          }`}
        >
          Merit List & Top Performers
        </button>
      </div>

      {/* TAB 1: TABULATION SHEET */}
      {activeTab === 'tabulation' && (
        <div className="bg-white rounded-xl border-2 border-black overflow-hidden">
          {!hasRequiredFilters ? (
            <div className="p-12 text-center text-gray-600 space-y-2">
              <AlertTriangle className="w-8 h-8 text-amber-500 mx-auto" />
              <p className="font-bold text-gray-900">
                Session, Examination এবং Class সিলেক্ট করুন।
              </p>
              <p className="text-xs text-gray-500">
                ফিল্টার সিলেক্ট না করা পর্যন্ত Tabulation Sheet লোড হবে না।
              </p>
            </div>
          ) : (
            <>
              <div className="p-3.5 border-b-2 border-black bg-gray-100 flex flex-wrap items-center justify-between gap-3 no-print">
                <div>
                  <span className="text-xs font-black uppercase tracking-wider text-black block">
                    Exam Tabulation Sheet: {activeExamName}
                  </span>
                  <span className="text-[11px] font-bold text-gray-800">
                    {totalStudents} Students Evaluated • {passedStudents} Passed ({passRate.toFixed(1)}
                    %) • Avg GPA: {averageGpa.toFixed(2)}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      printElement('tabulation-sheet-area', `Tabulation Sheet - ${activeExamName}`)
                    }
                    className="bg-black hover:bg-gray-800 text-white font-bold px-3 py-1.5 rounded-lg text-xs flex items-center gap-1.5 cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>Print Tabulation Sheet</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadTabulationHtml}
                    className="bg-emerald-700 hover:bg-emerald-600 text-white font-bold px-3 py-1.5 rounded-lg text-xs flex items-center gap-1.5 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download Sheet (.html)</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadAllClassMarksheets}
                    className="bg-blue-700 hover:bg-blue-600 text-white font-bold px-3 py-1.5 rounded-lg text-xs flex items-center gap-1.5 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>All Mark Sheets (.html)</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadTabulationCsv}
                    className="bg-white hover:bg-gray-100 text-black border-2 border-black font-bold px-3 py-1.5 rounded-lg text-xs flex items-center gap-1.5 cursor-pointer"
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5" />
                    <span>Export CSV</span>
                  </button>
                </div>
              </div>

              <div id="tabulation-sheet-area" className="overflow-x-auto bg-white p-4 text-black">
                <div className="tab-header flex items-center justify-between gap-4 border-b-2 border-black pb-2.5 mb-3">
                  {logoSrc ? (
                    <img
                      src={logoSrc}
                      alt="School Logo"
                      className="tab-logo w-14 h-14 object-contain shrink-0"
                    />
                  ) : (
                    <div className="w-14 shrink-0" />
                  )}

                  <div className="tab-header-center flex-1 text-center">
                    <h1 className="text-lg md:text-xl font-black uppercase tracking-tight text-black">
                      {schoolName}
                    </h1>
                    {addressText && (
                      <p className="text-[11px] font-extrabold text-black">{addressText}</p>
                    )}
                    <p className="text-[10.5px] font-extrabold text-black">
                      {eiinText ? `EIIN: ${eiinText} | ` : ''}TABULATION SHEET –{' '}
                      {activeExamName.toUpperCase()}
                    </p>
                    <p className="text-[10.5px] font-black text-black">
                      CLASS: {tabulationClassLabel.toUpperCase()} | SECTION:{' '}
                      {tabulationSectionLabel.toUpperCase()} | GROUP:{' '}
                      {tabulationGroupLabel.toUpperCase()} | SESSION: {tabulationSessionLabel} |
                      SUBJECT-WISE MARKS
                    </p>
                  </div>

                  <div className="w-14 shrink-0" />
                </div>

                {tabulationRows.length === 0 ? (
                  <div className="p-8 text-center text-gray-600 space-y-2">
                    <AlertTriangle className="w-8 h-8 text-amber-500 mx-auto" />
                    <p className="font-bold">No results found for the selected exam & class.</p>
                    <p className="text-xs">
                      Click the <strong>Generate Results</strong> button above to calculate marks and GPA.
                    </p>
                  </div>
                ) : (
                  <table className="w-full border-collapse border-2 border-black text-[10px] font-bold text-black">
                    <thead>
                      <tr className="bg-gray-200 uppercase font-black">
                        <th rowSpan={2} className="border border-black px-1.5 py-1 text-center">
                          Merit
                        </th>
                        <th rowSpan={2} className="border border-black px-1.5 py-1 text-center">
                          Roll
                        </th>
                        <th
                          rowSpan={2}
                          className="border border-black px-2 py-1 text-left min-w-[140px]"
                        >
                          Student Name
                        </th>

                        {tabulationSubjects.map(sub => {
                          const subCols =
                            (sub.hasCq ? 1 : 0) +
                              (sub.hasMcq ? 1 : 0) +
                              (sub.hasPrac ? 1 : 0) || 1;
                          return (
                            <th
                              key={sub.dedupKey}
                              colSpan={subCols}
                              className="border border-black px-1 py-1 text-center leading-tight"
                            >
                              <div>
                                {sub.name}
                                {sub.isOptional ? ' (ADD.)' : ''}
                              </div>
                              <div className="text-[8.5px] font-extrabold">Full: {sub.fullMarks}</div>
                            </th>
                          );
                        })}

                        <th rowSpan={2} className="border border-black px-1.5 py-1 text-center">
                          Total Marks
                        </th>
                        <th rowSpan={2} className="border border-black px-1.5 py-1 text-center">
                          GPA
                        </th>
                        <th rowSpan={2} className="border border-black px-1.5 py-1 text-center">
                          Grade
                        </th>
                        <th rowSpan={2} className="border border-black px-1.5 py-1 text-center">
                          Status
                        </th>
                        <th rowSpan={2} className="border border-black px-1.5 py-1 text-center no-print">
                          Actions
                        </th>
                      </tr>
                      <tr className="bg-gray-100 uppercase text-[8.5px] font-black">
                        {tabulationSubjects.map(sub => {
                          const cols: string[] = [];
                          if (sub.hasCq) cols.push('CQ');
                          if (sub.hasMcq) cols.push('MCQ');
                          if (sub.hasPrac) cols.push('PRAC');
                          if (cols.length === 0) cols.push('MK');
                          return cols.map(c => (
                            <th
                              key={`${sub.dedupKey}-${c}`}
                              className="border border-black px-1 py-0.5 text-center"
                            >
                              {c}
                            </th>
                          ));
                        })}
                      </tr>
                    </thead>
                    <tbody>
                      {tabulationRows.map(res => {
                        const stu = getStudentRecord(res);
                        return (
                          <tr key={res.id}>
                            <td className="border border-black px-1.5 py-1 text-center font-black">
                              {formatPlainNumber(res.meritRank)}
                            </td>
                            <td className="border border-black px-1.5 py-1 text-center font-black">
                              {formatPlainNumber(res.studentRoll)}
                            </td>
                            <td className="border border-black px-2 py-1 font-black whitespace-nowrap">
                              {res.studentNameEn}
                            </td>

                            {tabulationSubjects.map(sub => {
                              const subRes = (res.subjectResults || []).find(s => {
                                const meta = resolveEffectiveSubjectForResult(res, stu, s);
                                return (
                                  getSubjectDedupKey(meta.code, meta.nameEn, Boolean(s.isOptional)) ===
                                  sub.dedupKey
                                );
                              });
                              const cols: Array<'CQ' | 'MCQ' | 'PRAC' | 'MK'> = [];
                              if (sub.hasCq) cols.push('CQ');
                              if (sub.hasMcq) cols.push('MCQ');
                              if (sub.hasPrac) cols.push('PRAC');
                              if (cols.length === 0) cols.push('MK');

                              return cols.map(c => (
                                <td
                                  key={`${res.id}-${sub.dedupKey}-${c}`}
                                  className="border border-black px-1 py-1 text-center"
                                >
                                  {c === 'MK'
                                    ? subRes?.totalObtained ?? '-'
                                    : getSubComponentVal(subRes, c)}
                                </td>
                              ));
                            })}

                            <td className="border border-black px-1.5 py-1 text-center font-black whitespace-nowrap">
                              {res.totalObtainedMarks || 0} / {res.totalFullMarks || 0}
                            </td>
                            <td className="border border-black px-1.5 py-1 text-center font-black">
                              {(res.gpa || 0).toFixed(2)}
                            </td>
                            <td className="border border-black px-1.5 py-1 text-center font-black">
                              {res.letterGrade || 'F'}
                            </td>
                            <td className="border border-black px-1.5 py-1 text-center font-black uppercase">
                              {res.resultStatus}
                            </td>
                            <td className="border border-black px-1.5 py-1 text-center no-print">
                              <div className="flex items-center justify-center gap-1.5 whitespace-nowrap">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setViewingResult(res);
                                    setActiveTab('marksheet');
                                  }}
                                  className="text-[10px] font-black underline cursor-pointer"
                                >
                                  View
                                </button>
                                <span>|</span>
                                <button
                                  type="button"
                                  onClick={() => handlePrintSingleMarksheet(res)}
                                  className="text-[10px] font-black flex items-center gap-0.5 cursor-pointer"
                                >
                                  <Printer className="w-3 h-3" /> Print
                                </button>
                                <span>|</span>
                                <button
                                  type="button"
                                  onClick={() => handleDownloadSingleMarksheet(res)}
                                  className="text-[10px] font-black flex items-center gap-0.5 cursor-pointer"
                                >
                                  <Download className="w-3 h-3" /> File
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                )}

                <div className="sig-grid grid grid-cols-3 gap-12 mt-16 text-center text-xs font-black text-black">
                  <div className="sig-line border-t border-black pt-1.5">
                    {mSettings.signature1Title || 'Class Teacher'}
                  </div>
                  <div className="sig-line border-t border-black pt-1.5">
                    {mSettings.signature2Title || 'Exam Controller'}
                  </div>
                  <div className="sig-line border-t border-black pt-1.5">
                    {mSettings.signature3Title || 'Headmaster / Principal'}
                  </div>
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {/* TAB 2: INDIVIDUAL MARK SHEET */}
      {activeTab === 'marksheet' && (
        <div className="space-y-4">
          {!hasRequiredFilters ? (
            <div className="p-12 text-center text-gray-500 bg-white rounded-xl border border-gray-200">
              Session, Examination এবং Class সিলেক্ট করলে Mark Sheet দেখা যাবে।
            </div>
          ) : (
            <>
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-3.5 rounded-xl border no-print shadow-2xs">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold text-gray-600">Select Student:</span>
                  <select
                    value={viewingResultNormalized?.id || ''}
                    onChange={e => {
                      const found = examResults.find(r => r.id === e.target.value);
                      if (found) setViewingResult(found);
                    }}
                    className="text-xs font-bold bg-gray-50 border border-gray-300 rounded-lg p-2"
                  >
                    {examResults.map(r => (
                      <option key={r.id} value={r.id}>
                        Roll {formatPlainNumber(r.studentRoll)} - {r.studentNameEn} (GPA:{' '}
                        {(r.gpa || 0).toFixed(2)})
                      </option>
                    ))}
                  </select>

                  {examResults.length > 1 && (
                    <div className="flex items-center gap-1">
                      <button
                        onClick={() => {
                          const idx = examResults.findIndex(
                            r => r.id === viewingResultNormalized?.id
                          );
                          if (idx > 0) setViewingResult(examResults[idx - 1]);
                        }}
                        className="p-1.5 border rounded-lg hover:bg-gray-100 text-gray-600 cursor-pointer"
                      >
                        <ChevronLeft className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => {
                          const idx = examResults.findIndex(
                            r => r.id === viewingResultNormalized?.id
                          );
                          if (idx < examResults.length - 1) setViewingResult(examResults[idx + 1]);
                        }}
                        className="p-1.5 border rounded-lg hover:bg-gray-100 text-gray-600 cursor-pointer"
                      >
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    onClick={() =>
                      viewingResultNormalized && handlePrintSingleMarksheet(viewingResultNormalized)
                    }
                    className="bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs px-3.5 py-2 rounded-lg flex items-center gap-1.5 shadow-xs cursor-pointer"
                  >
                    <Printer className="w-4 h-4" />
                    <span>Print / Save PDF</span>
                  </button>

                  <button
                    onClick={() =>
                      viewingResultNormalized && handleDownloadSingleMarksheet(viewingResultNormalized)
                    }
                    className="bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs px-3.5 py-2 rounded-lg flex items-center gap-1.5 shadow-xs cursor-pointer"
                  >
                    <Download className="w-4 h-4" />
                    <span>Download Mark Sheet</span>
                  </button>

                  <button
                    onClick={handlePrintAllClassMarksheets}
                    className="bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs px-3.5 py-2 rounded-lg flex items-center gap-1.5 shadow-xs cursor-pointer"
                  >
                    <Layers className="w-4 h-4" />
                    <span>Print All ({examResults.length})</span>
                  </button>
                </div>
              </div>

              {viewingResultNormalized ? (
                <div
                  id="admin-marksheet-print-area"
                  className={`bg-white p-5 max-w-4xl mx-auto text-black border-2 border-black ${
                    isBwBold ? 'font-extrabold' : 'font-bold'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3 border-b-2 border-black pb-2.5 mb-3">
                    {mSettings.showQrCode !== false && (
                      <div className="mt-4">
                        <MarksheetQrBox
                          payload={getQrPayload(viewingResultNormalized)}
                          size={76}
                        />
                      </div>
                    )}

                    <div className="flex-1 text-center">
                      {mSettings.showLogo && db?.schoolSettings?.logoUrl && (
                        <img
                          src={db.schoolSettings.logoUrl}
                          alt="School Logo"
                          className="max-h-12 max-w-16 object-contain mx-auto mb-1"
                          onError={e => {
                            (e.target as HTMLElement).style.display = 'none';
                          }}
                        />
                      )}
                      <h2 className="text-lg font-black uppercase tracking-tight text-black leading-tight">
                        {schoolName}
                      </h2>
                      {mSettings.showSchoolAddress && db?.schoolSettings?.address && (
                        <p className="text-[11px] font-black text-black">
                          {db.schoolSettings.address}
                        </p>
                      )}
                      <div className="text-[10px] font-black text-black flex flex-wrap justify-center gap-2">
                        {mSettings.showEiin && db?.schoolSettings?.eiin && (
                          <span>EIIN: {db.schoolSettings.eiin}</span>
                        )}
                        {mSettings.showInstituteCode && db?.schoolSettings?.instituteCode && (
                          <span>| Code: {db.schoolSettings.instituteCode}</span>
                        )}
                        {mSettings.showBoardName && db?.schoolSettings?.boardName && (
                          <span>| Board: {db.schoolSettings.boardName}</span>
                        )}
                      </div>
                      <div className="mt-1 text-xs font-black uppercase text-black">
                        {mSettings.headerTitle || 'ACADEMIC TRANSCRIPT & MARK SHEET'}
                      </div>
                      <h3 className="text-[11px] font-black text-black">
                        {activeExamName}- Academic Session{' '}
                        {viewingResultNormalized.academicYear || activeExamYear}
                      </h3>
                    </div>

                    {mSettings.showGradingScale !== false && (
                      <table className="border-collapse border border-black text-[9px] font-black text-black shrink-0 w-32">
                        <thead>
                          <tr className="bg-gray-200">
                            <th className="border border-black px-1 py-0.5 text-center">Letter Grade</th>
                            <th className="border border-black px-1 py-0.5 text-center">
                              Class Interval
                            </th>
                            <th className="border border-black px-1 py-0.5 text-center">Grade Point</th>
                          </tr>
                        </thead>
                        <tbody>
                          {GRADE_SCALE_ROWS.map(row => (
                            <tr key={row.grade}>
                              <td className="border border-black px-1 py-0 text-center">{row.grade}</td>
                              <td className="border border-black px-1 py-0 text-center">
                                {row.interval}
                              </td>
                              <td className="border border-black px-1 py-0 text-center">{row.point}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    )}
                  </div>

                  <div className="flex items-center justify-between gap-3 border border-black p-2.5 mb-3 text-xs font-black text-black">
                    <table className="flex-1 border-collapse text-xs font-black text-black">
                      <tbody>
                        {viewingInfoRows.map(([lLabel, lVal, rLabel, rVal], rowIdx) => (
                          <tr key={rowIdx}>
                            <td className="py-0.5 pr-1 w-32 whitespace-nowrap">{lLabel}</td>
                            <td className="py-0.5 px-1 w-3 text-center">{lLabel ? ':' : ''}</td>
                            <td className="py-0.5 pr-4">{lVal}</td>
                            {rLabel ? (
                              <>
                                <td className="py-0.5 pr-1 w-20 whitespace-nowrap">{rLabel}</td>
                                <td className="py-0.5 px-1 w-3 text-center">:</td>
                                <td className="py-0.5 w-28 whitespace-nowrap">{rVal}</td>
                              </>
                            ) : (
                              <td colSpan={3} />
                            )}
                          </tr>
                        ))}
                      </tbody>
                    </table>

                    {mSettings.showStudentPhoto !== false && (
                      <div className="w-22 h-24 border border-black bg-gray-100 flex items-center justify-center overflow-hidden shrink-0">
                        {viewingStudentPhoto ? (
                          <img
                            src={viewingStudentPhoto}
                            alt={viewingResultNormalized.studentNameEn}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <span className="text-[10px] font-black text-black">PHOTO</span>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="overflow-x-auto border border-black mb-3">
                    <table className="w-full text-xs text-left font-black text-black border-collapse">
                      <thead className="uppercase text-[10.5px] bg-gray-200 text-black">
                        <tr>
                          <th className="py-1.5 px-2 border border-black text-center">SI. NO.</th>
                          <th className="py-1.5 px-2 border border-black">SUBJECT NAME</th>
                          <th className="py-1.5 px-2 border border-black text-center">FULL MARKS</th>
                          {viewingMainCols.showCq && (
                            <th className="py-1.5 px-2 border border-black text-center">CQ</th>
                          )}
                          {viewingMainCols.showMcq && (
                            <th className="py-1.5 px-2 border border-black text-center">MCQ</th>
                          )}
                          {viewingMainCols.showPrac && (
                            <th className="py-1.5 px-2 border border-black text-center">PRACTICAL</th>
                          )}
                          <th className="py-1.5 px-2 border border-black text-center">
                            OBTAINED MARKS
                          </th>
                          {mSettings.showGradePoint && (
                            <>
                              <th className="py-1.5 px-2 border border-black text-center">
                                LETTER GRADE
                              </th>
                              <th className="py-1.5 px-2 border border-black text-center">
                                GRADE POINT
                              </th>
                            </>
                          )}
                          {mSettings.showMergedGpaColumn !== false && (
                            <th className="py-1.5 px-2 border border-black text-center">GPA</th>
                          )}
                        </tr>
                      </thead>
                      <tbody>
                        {viewingMainSubjects.map((sub, idx) => {
                          const breakdown = Array.isArray(sub.componentBreakdown)
                            ? sub.componentBreakdown
                            : [];
                          const cqVal = breakdown.find(c => c.code === 'CQ')?.obtainedMarks ?? '-';
                          const mcqVal = breakdown.find(c => c.code === 'MCQ')?.obtainedMarks ?? '-';
                          const prVal = breakdown.find(c => c.code === 'PR')?.obtainedMarks ?? '-';

                          return (
                            <tr key={sub.subjectId}>
                              <td className="py-1.5 px-2 border border-black text-center">{idx + 1}</td>
                              <td className="py-1.5 px-2 border border-black">
                                {sub.subjectNameEn || (sub as any).subjectName || 'Subject'}
                              </td>
                              <td className="py-1.5 px-2 border border-black text-center">
                                {sub.fullMarks || 100}
                              </td>
                              {viewingMainCols.showCq && (
                                <td className="py-1.5 px-2 border border-black text-center">
                                  {cqVal}
                                </td>
                              )}
                              {viewingMainCols.showMcq && (
                                <td className="py-1.5 px-2 border border-black text-center">
                                  {mcqVal}
                                </td>
                              )}
                              {viewingMainCols.showPrac && (
                                <td className="py-1.5 px-2 border border-black text-center">
                                  {prVal}
                                </td>
                              )}
                              <td className="py-1.5 px-2 border border-black text-center">
                                {sub.totalConverted ?? sub.totalObtained ?? 0}
                              </td>
                              {mSettings.showGradePoint && (
                                <>
                                  <td className="py-1.5 px-2 border border-black text-center">
                                    {sub.letterGrade || 'F'}
                                  </td>
                                  <td className="py-1.5 px-2 border border-black text-center">
                                    {(sub.gradePoint || 0).toFixed(2)}
                                  </td>
                                </>
                              )}
                              {idx === 0 && mSettings.showMergedGpaColumn !== false && (
                                <td
                                  rowSpan={Math.max(viewingMainSubjects.length, 1)}
                                  className="py-2 px-2 border border-black text-center align-middle bg-gray-50 w-24"
                                >
                                  <div className="text-base font-black">
                                    {(viewingResultNormalized.gpa || 0).toFixed(2)}
                                  </div>
                                  <div className="text-xs font-black">
                                    ({viewingResultNormalized.letterGrade || 'F'})
                                  </div>
                                </td>
                              )}
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  {viewingAdditionalSub && (
                    <div className="mb-3">
                      <div className="text-[11px] font-black uppercase text-black mb-1">
                        ADDITIONAL SUBJECT:
                      </div>
                      <div className="overflow-x-auto border border-black">
                        <table className="w-full text-xs font-black text-black border-collapse">
                          <thead>
                            <tr className="bg-gray-200 uppercase text-[10.5px]">
                              <th className="py-1.5 px-2 border border-black text-left">
                                SUBJECT NAME
                              </th>
                              <th className="py-1.5 px-2 border border-black text-center">
                                FULL MARKS
                              </th>
                              {viewingAdditionalSub.hasCq && (
                                <th className="py-1.5 px-2 border border-black text-center">CQ</th>
                              )}
                              {viewingAdditionalSub.hasMcq && (
                                <th className="py-1.5 px-2 border border-black text-center">MCQ</th>
                              )}
                              {viewingAdditionalSub.hasPrac && (
                                <th className="py-1.5 px-2 border border-black text-center">
                                  PRACTICAL
                                </th>
                              )}
                              <th className="py-1.5 px-2 border border-black text-center">
                                OBTAINED MARKS
                              </th>
                              <th className="py-1.5 px-2 border border-black text-center">
                                LETTER GRADE
                              </th>
                              <th className="py-1.5 px-2 border border-black text-center">
                                GRADE POINT
                              </th>
                              {mSettings.showGpAbove2 !== false && (
                                <th className="py-1.5 px-2 border border-black text-center">
                                  GP ABOVE 2.00
                                </th>
                              )}
                            </tr>
                          </thead>
                          <tbody>
                            <tr>
                              <td className="py-1.5 px-2 border border-black">
                                {viewingAdditionalSub.name}
                              </td>
                              <td className="py-1.5 px-2 border border-black text-center">
                                {viewingAdditionalSub.fullMarks}
                              </td>
                              {viewingAdditionalSub.hasCq && (
                                <td className="py-1.5 px-2 border border-black text-center">
                                  {viewingAdditionalSub.cq}
                                </td>
                              )}
                              {viewingAdditionalSub.hasMcq && (
                                <td className="py-1.5 px-2 border border-black text-center">
                                  {viewingAdditionalSub.mcq}
                                </td>
                              )}
                              {viewingAdditionalSub.hasPrac && (
                                <td className="py-1.5 px-2 border border-black text-center">
                                  {viewingAdditionalSub.practical}
                                </td>
                              )}
                              <td className="py-1.5 px-2 border border-black text-center">
                                {viewingAdditionalSub.obtainedMarks}
                              </td>
                              <td className="py-1.5 px-2 border border-black text-center">
                                {viewingAdditionalSub.letterGrade}
                              </td>
                              <td className="py-1.5 px-2 border border-black text-center">
                                {viewingAdditionalSub.gradePoint}
                              </td>
                              {mSettings.showGpAbove2 !== false && (
                                <td className="py-1.5 px-2 border border-black text-center">
                                  {viewingAdditionalSub.gpAbove2}
                                </td>
                              )}
                            </tr>
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}

                  <div className="overflow-x-auto border border-black mb-6">
                    <table className="w-full text-xs font-black text-black border-collapse">
                      <thead>
                        <tr className="bg-gray-200 uppercase text-[10.5px]">
                          <th className="py-1.5 px-2 border border-black text-center">TOTAL MARKS</th>
                          <th className="py-1.5 px-2 border border-black text-center">
                            TOTAL OBTAINED MARKS
                          </th>
                          <th className="py-1.5 px-2 border border-black text-center">FINAL GPA:</th>
                          {mSettings.showResultStatus && (
                            <th className="py-1.5 px-2 border border-black text-center">RESULT</th>
                          )}
                          {mSettings.showMeritPosition !== false && (
                            <th className="py-1.5 px-2 border border-black text-center">
                              MERIT POSITION:
                            </th>
                          )}
                        </tr>
                      </thead>
                      <tbody>
                        <tr>
                          <td className="py-2 px-2 border border-black text-center">
                            {viewingResultNormalized.totalFullMarks || 0}
                          </td>
                          <td className="py-2 px-2 border border-black text-center">
                            {viewingResultNormalized.totalObtainedMarks || 0}
                          </td>
                          <td className="py-2 px-2 border border-black text-center">
                            {(viewingResultNormalized.gpa || 0).toFixed(2)} (
                            {viewingResultNormalized.letterGrade || 'F'})
                          </td>
                          {mSettings.showResultStatus && (
                            <td className="py-2 px-2 border border-black text-center">
                              {viewingResultNormalized.resultStatus}
                            </td>
                          )}
                          {mSettings.showMeritPosition !== false && (
                            <td className="py-2 px-2 border border-black text-center">
                              {formatPlainNumber(viewingResultNormalized.meritRank)}
                            </td>
                          )}
                        </tr>
                      </tbody>
                    </table>
                  </div>

                  {mSettings.showSignatures && (
                    <div className="grid grid-cols-3 gap-12 text-center text-xs font-black text-black pt-16">
                      <div className="border-t border-black pt-1.5">
                        {mSettings.signature1Title || 'Class Teacher'}
                      </div>
                      <div className="border-t border-black pt-1.5">
                        {mSettings.signature2Title || 'Exam Controller'}
                      </div>
                      <div className="border-t border-black pt-1.5">
                        {mSettings.signature3Title || 'Headmaster / Principal'}
                      </div>
                    </div>
                  )}

                  {mSettings.showFooterTagline !== false && mSettings.footerTaglineText && (
                    <div className="mt-4 pt-1 text-center text-xs italic font-black tracking-wide text-black">
                      {mSettings.footerTaglineText}
                    </div>
                  )}
                </div>
              ) : (
                <div className="p-8 text-center text-gray-400 bg-white rounded-xl">
                  No result selected for the chosen filters.
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* TAB 3: MERIT LIST & TOP PERFORMERS */}
      {activeTab === 'merit' && (
        <div className="space-y-6">
          {!hasRequiredFilters ? (
            <div className="p-12 text-center text-gray-500 bg-white rounded-xl border border-gray-200">
              Session, Examination এবং Class সিলেক্ট করলে Merit List দেখা যাবে।
            </div>
          ) : (
            <>
              <div className="bg-white rounded-xl border border-gray-200 p-4 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-3 no-print">
                <div>
                  <h4 className="text-sm font-bold text-gray-900 flex items-center gap-1.5">
                    <Trophy className="w-4 h-4 text-amber-500" />
                    <span>Official Merit List & Top Performers: {activeExamName}</span>
                  </h4>
                  <p className="text-xs text-gray-500 mt-0.5">
                    Rankings determined by PASSED status, GPA descending, followed by total obtained marks.
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handlePrintMeritList}
                    className="bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold px-3.5 py-2 rounded-lg flex items-center gap-1.5 shadow-xs cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>Print Merit List</span>
                  </button>
                </div>
              </div>

              {topPerformers.length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  {topPerformers.map(top => {
                    const isGold = top.meritRank === 1;
                    const isSilver = top.meritRank === 2;

                    return (
                      <div
                        key={top.id}
                        className={`p-5 rounded-2xl border-2 text-center space-y-2.5 transition-all shadow-sm ${
                          isGold
                            ? 'bg-gradient-to-b from-amber-100 via-amber-50 to-white border-amber-400'
                            : isSilver
                            ? 'bg-gradient-to-b from-slate-100 via-slate-50 to-white border-slate-300'
                            : 'bg-gradient-to-b from-orange-100 via-orange-50 to-white border-orange-300'
                        }`}
                      >
                        <div className="flex justify-center">
                          <div
                            className={`w-12 h-12 rounded-full flex items-center justify-center font-black text-xl shadow-md ${
                              isGold
                                ? 'bg-amber-400 text-amber-950 ring-4 ring-amber-200'
                                : isSilver
                                ? 'bg-slate-300 text-slate-900 ring-4 ring-slate-100'
                                : 'bg-orange-300 text-orange-950 ring-4 ring-orange-100'
                            }`}
                          >
                            {formatPlainNumber(top.meritRank)}
                          </div>
                        </div>

                        <span
                          className={`text-[11px] font-black uppercase tracking-wider px-3 py-0.5 rounded-full inline-block ${
                            isGold
                              ? 'bg-amber-300 text-amber-900'
                              : isSilver
                              ? 'bg-slate-200 text-slate-800'
                              : 'bg-orange-200 text-orange-900'
                          }`}
                        >
                          {isGold
                            ? '1st Position'
                            : isSilver
                            ? '2nd Position'
                            : '3rd Position'}
                        </span>

                        <div>
                          <h5 className="font-extrabold text-gray-900 text-base">
                            {top.studentNameEn}
                          </h5>
                          <span className="text-xs text-gray-500 font-mono">
                            Roll: {formatPlainNumber(top.studentRoll)}
                          </span>
                        </div>

                        <div className="pt-2 border-t border-gray-200/80">
                          <div className="text-2xl font-black text-blue-900">
                            {(top.gpa || 0).toFixed(2)}{' '}
                            <span className="text-base text-emerald-600">
                              ({top.letterGrade || 'F'})
                            </span>
                          </div>
                          <div className="text-xs text-gray-600 font-medium">
                            Total Marks: {top.totalObtainedMarks || 0} / {top.totalFullMarks || 0} (
                            {(top.percentage || 0).toFixed(1)}%)
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              <div
                id="merit-list-print-area"
                className="bg-white rounded-xl border border-gray-200 shadow-2xs overflow-hidden p-4 text-black"
              >
                <div className="flex items-center justify-between gap-4 border-b-4 border-double border-black pb-2.5 mb-3">
                  {logoSrc ? (
                    <img
                      src={logoSrc}
                      alt="School Logo"
                      className="w-14 h-14 object-contain shrink-0"
                    />
                  ) : (
                    <div className="w-14 shrink-0" />
                  )}

                  <div className="flex-1 text-center">
                    <h1 className="text-lg font-black uppercase tracking-tight text-black leading-tight">
                      {schoolName}
                    </h1>
                    {addressText && (
                      <p className="text-[11px] font-bold text-black leading-snug mt-0.5">
                        {addressText}
                      </p>
                    )}
                    <p className="text-[10.5px] font-extrabold text-black mt-0.5">
                      {eiinText ? `EIIN: ${eiinText} | ` : ''}MERIT LIST –{' '}
                      {activeExamName.toUpperCase()}
                    </p>
                    <p className="text-[10.5px] font-black uppercase text-black mt-0.5">
                      CLASS: {tabulationClassLabel.toUpperCase()} | SECTION:{' '}
                      {tabulationSectionLabel.toUpperCase()} | GROUP:{' '}
                      {tabulationGroupLabel.toUpperCase()} | SESSION: {tabulationSessionLabel}
                    </p>
                    <p className="text-[10px] font-extrabold uppercase text-black mt-0.5">
                      COMPLETE EXAMINATION RANK SHEET ({sortedMeritAll.length} PASSED CANDIDATES)
                    </p>
                  </div>

                  <div className="w-14 shrink-0" />
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full border-collapse border-2 border-black text-[10.5px] text-black font-bold">
                    <thead>
                      <tr className="bg-gray-100 uppercase font-black">
                        <th className="border border-black py-1 px-1.5 text-center leading-tight w-14">
                          CLASS
                          <br />
                          ROLL
                        </th>
                        <th className="border border-black py-1 px-2 text-center">STUDENT NAME</th>
                        <th className="border border-black py-1 px-1.5 text-center">CLASS</th>
                        <th className="border border-black py-1 px-1.5 text-center leading-tight w-16">
                          TOTAL
                          <br />
                          MARKS
                        </th>
                        <th className="border border-black py-1 px-1.5 text-center leading-tight w-20">
                          OBTAINED
                          <br />
                          MARKS
                        </th>
                        <th className="border border-black py-1 px-1.5 text-center">%</th>
                        <th className="border border-black py-1 px-1.5 text-center">GPA</th>
                        <th className="border border-black py-1 px-1.5 text-center">GRADE</th>
                        <th className="border border-black py-1 px-1.5 text-center leading-tight w-20">
                          MERIT
                          <br />
                          POSITION
                        </th>
                        <th className="border border-black py-1 px-1.5 text-center">STATUS</th>
                      </tr>
                    </thead>
                    <tbody>
                      {sortedMeritAll.map(r => {
                        const stu = getStudentRecord(r);
                        return (
                          <tr key={r.id}>
                            <td className="border border-black py-1 px-1.5 text-center font-bold">
                              {formatPlainNumber(r.studentRoll)}
                            </td>
                            <td className="border border-black py-1 px-2 text-left font-bold whitespace-nowrap">
                              {r.studentNameEn}
                            </td>
                            <td className="border border-black py-1 px-1.5 text-center">
                              {getSafeClassName(r.classId, stu)}
                            </td>
                            <td className="border border-black py-1 px-1.5 text-center">
                              {r.totalFullMarks || 0}
                            </td>
                            <td className="border border-black py-1 px-1.5 text-center">
                              {r.totalObtainedMarks || 0}
                            </td>
                            <td className="border border-black py-1 px-1.5 text-center">
                              {(r.percentage || 0).toFixed(1)}%
                            </td>
                            <td className="border border-black py-1 px-1.5 text-center">
                              {(r.gpa || 0).toFixed(2)}
                            </td>
                            <td className="border border-black py-1 px-1.5 text-center">
                              {r.letterGrade || 'F'}
                            </td>
                            <td className="border border-black py-1 px-1.5 text-center font-black">
                              {formatPlainNumber(r.meritRank)}
                            </td>
                            <td className="border border-black py-1 px-1.5 text-center font-bold uppercase">
                              {r.resultStatus || 'PASSED'}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {/* Marksheet Design & Layout Settings Modal */}
      <MarksheetSettingsModal
        isOpen={isMarksheetSettingsOpen}
        onClose={() => setIsMarksheetSettingsOpen(false)}
        currentSettings={db?.schoolSettings?.marksheetSettings || DEFAULT_MARKSHEET_SETTINGS}
        schoolSettings={db?.schoolSettings}
        onSave={handleSaveMarksheetSettings}
      />
    </div>
  );
};
