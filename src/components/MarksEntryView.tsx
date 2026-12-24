import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  PenTool,
  Save,
  CheckCircle,
  Send,
  Boxes,
  Calendar,
  X
} from 'lucide-react';
import {
  AppDatabase,
  logAuditAction,
  classSupportsGroups,
  getGroupsForClass,
  getAssignedSubjectsForClassGroup,
  isSubjectAssignedToStudent,
  getSectionsForClass,
  isClassMatch,
  isShiftMatch,
  getEffectiveSubjectForScope
} from '../services/storage';
import { StudentMark, Subject } from '../types';
import { calculateAllResults } from '../services/resultEngine';

interface MarksEntryViewProps {
  db: AppDatabase;
  onUpdateDb: (updated: AppDatabase) => void;
  initialExamId?: string;
  onNavigateToResults: () => void;
  onNavigateToExaminations?: () => void;
  onNavigateToSubjects?: () => void;
}

type ExtendedAssignment = {
  classId: string;
  examId?: string;
  sectionId?: string;
  shift?: string;
  group?: string;
  academicYear?: string;
  subjectIds: string[];
  optionalSubjectIds?: string[];
  serialOrder?: Record<string, number> | string[];
};

const normalizeToken = (val?: string): string => {
  const v = String(val || '').trim();
  if (
    !v ||
    v.toLowerCase() === 'all' ||
    v.toLowerCase() === 'general' ||
    v.toLowerCase() === 'none'
  ) {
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
  record: { sectionId?: string; section?: string },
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

const isOptionalSub = (sub: Subject): boolean =>
  Boolean((sub as any).isOptional || sub.subjectType === 'optional');

const getSubjectDedupKey = (sub: Subject): string => {
  const code = String(sub.code || '').trim().toLowerCase();
  const name = String(sub.nameEn || '').trim().toLowerCase();
  const opt = isOptionalSub(sub) ? 'opt' : 'core';
  return `${code}__${name}__${opt}`;
};

const getStudentOptionalIds = (student: any): string[] => {
  if (Array.isArray(student?.optionalSubjectIds) && student.optionalSubjectIds.length > 0) {
    return student.optionalSubjectIds;
  }
  return student?.optionalSubjectId ? [student.optionalSubjectId] : [];
};

const pickBestAssignment = (
  assignments: ExtendedAssignment[],
  params: {
    classId: string;
    examId: string;
    academicYear: string;
    sectionId?: string;
    shift?: string;
    group?: string;
    isGroupRequired: boolean;
    sectionsList: Array<{ id?: string; name?: string; nameEn?: string }>;
  }
): ExtendedAssignment | undefined => {
  const classMatches = assignments.filter(a => a && isClassMatch(a.classId, params.classId));
  if (classMatches.length === 0) return undefined;

  const targetExam = normalizeToken(params.examId);
  const targetYear = normalizeToken(params.academicYear);
  const targetSection = normalizeToken(params.sectionId);
  const targetShift = normalizeToken(params.shift);
  const targetGroup =
    params.isGroupRequired && params.group && normalizeToken(params.group)
      ? normalizeToken(params.group)
      : '';

  let best: { item: ExtendedAssignment; score: number } | undefined;

  for (const a of classMatches) {
    const idsCount =
      (Array.isArray(a.subjectIds) ? a.subjectIds.length : 0) +
      (Array.isArray(a.optionalSubjectIds) ? a.optionalSubjectIds.length : 0);

    let score = idsCount > 0 ? 10 : 0;

    const aExam = normalizeToken(a.examId);
    if (targetExam) {
      if (aExam === targetExam) score += 100;
      else if (!aExam) score += 20;
      else score -= 30;
    }

    const aYear = normalizeToken(a.academicYear);
    if (targetYear) {
      if (aYear === targetYear) score += 40;
      else if (!aYear) score += 10;
      else score -= 15;
    }

    const aSec = normalizeToken(a.sectionId);
    if (targetSection) {
      if (matchesSectionScope(a, targetSection, params.sectionsList)) score += 30;
      else if (!aSec) score += 12;
      else score -= 20;
    } else if (!aSec) {
      score += 10;
    }

    const aShift = normalizeToken(a.shift);
    if (targetShift) {
      if (aShift === targetShift || isShiftMatch({ shift: a.shift }, params.shift!)) score += 20;
      else if (!aShift) score += 8;
      else score -= 10;
    }

    const aGroup = normalizeToken(a.group);
    if (targetGroup) {
      if (aGroup === targetGroup) score += 35;
      else if (!aGroup) score += 5;
      else score -= 25;
    } else if (!aGroup) {
      score += 10;
    }

    if (!best || score > best.score) {
      best = { item: a, score };
    }
  }

  return best?.item;
};

export const MarksEntryView: React.FC<MarksEntryViewProps> = ({
  db,
  onUpdateDb
}) => {
  const classesList = db.classes || [];
  const academicYearsList = db.academicYears || [];
  const studentsList = db.students || [];
  const marksList = db.marks || [];
  const resultsList = db.results || [];

  const allExams = useMemo(() => {
    const raw =
      Array.isArray(db.examinations) && db.examinations.length > 0
        ? db.examinations
        : Array.isArray((db as any).exams)
        ? (db as any).exams
        : [];
    return raw;
  }, [db.examinations, (db as any).exams]);

  // সব ফিল্টার শুরুতে খালি (unselected)
  const [selectedSession, setSelectedSession] = useState<string>('');
  const [selectedExamId, setSelectedExamId] = useState<string>('');
  const [selectedClassId, setSelectedClassId] = useState<string>('');
  const [selectedSectionId, setSelectedSectionId] = useState<string>('');
  const [selectedShift, setSelectedShift] = useState<string>('');
  const [selectedGroup, setSelectedGroup] = useState<string>('');
  const [selectedSubjectId, setSelectedSubjectId] = useState<string>('');

  const activeClass = useMemo(
    () => classesList.find(c => c.id === selectedClassId),
    [classesList, selectedClassId]
  );
  const isGroupRequired = activeClass ? classSupportsGroups(activeClass) : false;

  const availableShifts = db.shifts || [];
  const availableGroups = useMemo(
    () => (activeClass ? getGroupsForClass(activeClass, db.groups) : []),
    [activeClass, db.groups]
  );
  const classSections = useMemo(
    () => (selectedClassId ? getSectionsForClass(selectedClassId, db) || [] : []),
    [selectedClassId, db]
  );

  const sectionLookupList = useMemo(() => {
    const globalSections = Array.isArray(db.sections) ? db.sections : [];
    const map = new Map<string, { id?: string; name?: string; nameEn?: string }>();
    for (const s of [...classSections, ...globalSections]) {
      if (s && !map.has(String(s.id || s.name))) {
        map.set(String(s.id || s.name), s as any);
      }
    }
    return Array.from(map.values());
  }, [classSections, db.sections]);

  const activeGroupAssignment = useMemo(() => {
    if (!selectedClassId) return undefined;
    const assignments = (Array.isArray(db.subjectAssignments)
      ? db.subjectAssignments
      : []) as ExtendedAssignment[];

    return pickBestAssignment(assignments, {
      classId: selectedClassId,
      examId: selectedExamId,
      academicYear: selectedSession,
      sectionId: selectedSectionId,
      shift: selectedShift,
      group: selectedGroup,
      isGroupRequired,
      sectionsList: sectionLookupList
    });
  }, [
    db.subjectAssignments,
    selectedClassId,
    selectedGroup,
    selectedSession,
    selectedSectionId,
    selectedShift,
    selectedExamId,
    isGroupRequired,
    sectionLookupList
  ]);

  const assignedSubjects = useMemo(() => {
    if (!selectedClassId || !selectedExamId) return [];
    const allSubs = Array.isArray(db.subjects) ? db.subjects : [];
    const targetGroup = isGroupRequired && selectedGroup ? selectedGroup : undefined;
    const targetSection = selectedSectionId || undefined;
    const targetShift = selectedShift || undefined;
    const targetExam = selectedExamId.trim();
    const targetYear = normalizeToken(selectedSession);

    const examRuleForSelection = activeGroupAssignment;

    let candidateList: Subject[] = [];
    let orderedIdsFromAssignment: string[] = [];

    if (examRuleForSelection) {
      const coreIds = Array.isArray(examRuleForSelection.subjectIds)
        ? examRuleForSelection.subjectIds
        : [];
      const optIds = Array.isArray(examRuleForSelection.optionalSubjectIds)
        ? examRuleForSelection.optionalSubjectIds
        : [];
      orderedIdsFromAssignment = Array.from(new Set([...coreIds, ...optIds]));
      candidateList = allSubs.filter(
        s => orderedIdsFromAssignment.includes(s.id) && s.active !== false
      );
    }

    if (candidateList.length === 0) {
      const baseSubs = getAssignedSubjectsForClassGroup(
        db,
        selectedClassId,
        targetGroup,
        selectedSession,
        selectedExamId,
        targetSection
      );
      orderedIdsFromAssignment = baseSubs.map(s => s.id);

      const optionalPoolIds: string[] = Array.isArray(activeGroupAssignment?.optionalSubjectIds)
        ? activeGroupAssignment.optionalSubjectIds
        : [];

      const poolSubjects = allSubs.filter(s => {
        if (!isClassMatch(s.classId, selectedClassId) || s.active === false) return false;
        if (optionalPoolIds.length > 0) {
          return optionalPoolIds.includes(s.id);
        }
        if (isOptionalSub(s)) {
          if (isGroupRequired && selectedGroup) {
            return (
              !s.group ||
              s.group === 'General' ||
              s.group.toLowerCase() === selectedGroup.toLowerCase()
            );
          }
          return true;
        }
        return false;
      });

      const combined = [...baseSubs];
      for (const ps of poolSubjects) {
        if (!combined.some(existing => existing.id === ps.id)) {
          combined.push(ps);
          orderedIdsFromAssignment.push(ps.id);
        }
      }

      if (isGroupRequired && selectedGroup) {
        candidateList = combined.filter(sub => {
          if (!sub.group || sub.group === '' || sub.group === 'General') return true;
          if (sub.group.toLowerCase() === selectedGroup.toLowerCase()) return true;
          return optionalPoolIds.includes(sub.id);
        });
      } else {
        candidateList = combined;
      }
    }

    const scoreScope = (sub: Subject): number => {
      let score = 0;
      if (targetExam && normalizeToken((sub as any).examId) === targetExam.toLowerCase()) score += 8;
      if (targetYear && normalizeToken((sub as any).academicYear) === targetYear) score += 4;
      if (targetSection && matchesSectionScope(sub as any, targetSection, sectionLookupList))
        score += 2;
      if (targetShift && normalizeToken((sub as any).shift) === targetShift.toLowerCase())
        score += 2;
      if (targetGroup && normalizeToken(sub.group) === targetGroup.toLowerCase()) score += 8;
      return score;
    };

    const hasScopedGroupMatches =
      Boolean(targetGroup) &&
      candidateList.some(
        s => normalizeToken(s.group) === String(targetGroup).toLowerCase().trim()
      );

    const dedupMap = new Map<string, { sub: Subject; score: number }>();
    for (const sub of candidateList) {
      if (!sub || !sub.id) continue;
      if (hasScopedGroupMatches && !normalizeToken(sub.group)) continue;

      const key = getSubjectDedupKey(sub);
      const score = scoreScope(sub);
      const prev = dedupMap.get(key);
      if (!prev || score > prev.score) {
        dedupMap.set(key, { sub, score });
      }
    }

    const dedupedList = Array.from(dedupMap.values()).map(item => item.sub);
    const rawSerialMap = examRuleForSelection?.serialOrder || activeGroupAssignment?.serialOrder;

    const getOrderIndex = (sub: Subject, fallbackIdx: number): number => {
      if (typeof (sub as any).serialOrder === 'number' && !Number.isNaN((sub as any).serialOrder)) {
        return (sub as any).serialOrder;
      }
      if (Array.isArray(rawSerialMap)) {
        const idx = rawSerialMap.findIndex(id => String(id) === sub.id);
        if (idx !== -1) return idx + 1;
      } else if (rawSerialMap && typeof rawSerialMap === 'object') {
        const val = rawSerialMap[sub.id];
        if (typeof val === 'number' && !Number.isNaN(val)) return val;
      }
      const assignIdx = orderedIdsFromAssignment.indexOf(sub.id);
      if (assignIdx !== -1) return 1000 + assignIdx;
      return 5000 + fallbackIdx;
    };

    return [...dedupedList]
      .map((sub, idx) => ({ sub, order: getOrderIndex(sub, idx), idx }))
      .sort((a, b) => (a.order !== b.order ? a.order - b.order : a.idx - b.idx))
      .map(item => item.sub);
  }, [
    db,
    selectedClassId,
    selectedExamId,
    selectedGroup,
    selectedSession,
    selectedSectionId,
    selectedShift,
    isGroupRequired,
    activeGroupAssignment,
    sectionLookupList
  ]);

  useEffect(() => {
    if (selectedSubjectId && !assignedSubjects.some(s => s.id === selectedSubjectId)) {
      setSelectedSubjectId('');
    }
  }, [assignedSubjects, selectedSubjectId]);

  const activeExam = allExams.find((e: any) => e.id === selectedExamId) || null;
  const rawActiveSubject = assignedSubjects.find(s => s.id === selectedSubjectId) || null;

  const activeSubject = useMemo(() => {
    if (!rawActiveSubject || !selectedClassId || !selectedExamId) return null;
    const effectiveGroup =
      isGroupRequired && selectedGroup ? selectedGroup : rawActiveSubject.group;
    return getEffectiveSubjectForScope(
      db,
      rawActiveSubject,
      selectedClassId,
      selectedExamId,
      effectiveGroup,
      selectedSession,
      selectedSectionId,
      selectedShift
    );
  }, [
    rawActiveSubject,
    db,
    isGroupRequired,
    selectedGroup,
    selectedClassId,
    selectedExamId,
    selectedSession,
    selectedSectionId,
    selectedShift
  ]);

  const isActiveSubjectOptionalForGroup = useMemo(() => {
    if (!activeSubject) return false;
    const optPool: string[] = Array.isArray(activeGroupAssignment?.optionalSubjectIds)
      ? activeGroupAssignment.optionalSubjectIds
      : [];
    if (optPool.includes(activeSubject.id) || isOptionalSub(activeSubject)) return true;
    return studentsList.some(st => {
      if (st.status !== 'active' || !isClassMatch(st.classId, selectedClassId)) return false;
      if (
        selectedSession &&
        st.academicYear &&
        String(st.academicYear).trim() !== selectedSession
      ) {
        return false;
      }
      if (
        isGroupRequired &&
        selectedGroup &&
        st.group &&
        st.group.toLowerCase() !== selectedGroup.toLowerCase()
      ) {
        return false;
      }
      return getStudentOptionalIds(st).includes(activeSubject.id);
    });
  }, [
    activeSubject,
    activeGroupAssignment,
    studentsList,
    selectedClassId,
    selectedSession,
    isGroupRequired,
    selectedGroup
  ]);

  const sectionStudents = useMemo(() => {
    if (!selectedClassId || !selectedExamId || !activeSubject) return [];
    return studentsList
      .filter(s => {
        if (s.status !== 'active') return false;
        if (
          selectedSession &&
          s.academicYear &&
          String(s.academicYear).trim() !== selectedSession
        ) {
          return false;
        }
        if (!isClassMatch(s.classId, selectedClassId)) return false;
        if (
          selectedSectionId &&
          !matchesSectionScope(s as any, selectedSectionId, sectionLookupList)
        ) {
          return false;
        }
        if (selectedShift && !isShiftMatch(s, selectedShift)) return false;
        if (isGroupRequired && availableGroups.length > 0 && selectedGroup) {
          if (!s.group || s.group.toLowerCase() !== selectedGroup.toLowerCase()) return false;
        }
        if (isActiveSubjectOptionalForGroup) {
          const studentOptIds = getStudentOptionalIds(s);
          const tookThisOptional = studentOptIds.includes(activeSubject.id);
          const hasExplicitList =
            Array.isArray(s.assignedSubjectIds) && s.assignedSubjectIds.length > 0;
          const includedInExplicit =
            hasExplicitList && s.assignedSubjectIds!.includes(activeSubject.id);
          if (!tookThisOptional && !includedInExplicit) return false;
        }
        return true;
      })
      .sort((a, b) => (Number(a.rollNo) || 0) - (Number(b.rollNo) || 0));
  }, [
    studentsList,
    selectedSession,
    selectedClassId,
    selectedExamId,
    selectedSectionId,
    sectionLookupList,
    selectedShift,
    isGroupRequired,
    availableGroups.length,
    selectedGroup,
    activeSubject,
    isActiveSubjectOptionalForGroup
  ]);

  const [localScores, setLocalScores] = useState<
    Record<string, { scores: Record<string, number>; isAbsent: boolean }>
  >({});
  const [validationErrors, setValidationErrors] = useState<Record<string, string>>({});
  const [saveSuccessMsg, setSaveSuccessMsg] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const saveLockRef = useRef(false);

  const activeSubjectId = activeSubject?.id || '';

  useEffect(() => {
    if (!activeSubjectId || !selectedExamId) {
      setLocalScores({});
      setValidationErrors({});
      return;
    }

    const marksMap = new Map<string, StudentMark>();
    for (const m of marksList) {
      if (m.examId === selectedExamId && m.subjectId === activeSubjectId) {
        marksMap.set(m.studentId, m);
      }
    }

    const initial: Record<string, { scores: Record<string, number>; isAbsent: boolean }> = {};
    for (const st of sectionStudents) {
      const existing = marksMap.get(st.id);
      initial[st.id] = {
        scores: existing ? { ...existing.componentScores } : {},
        isAbsent: existing?.isAbsent || false
      };
    }
    setLocalScores(initial);
    setValidationErrors({});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    selectedSession,
    selectedExamId,
    selectedClassId,
    selectedSectionId,
    selectedShift,
    selectedGroup,
    activeSubjectId
  ]);

  useEffect(() => {
    if (!saveSuccessMsg) return;
    const timer = setTimeout(() => setSaveSuccessMsg(''), 3000);
    return () => clearTimeout(timer);
  }, [saveSuccessMsg]);

  const handleClassChange = (newClassId: string) => {
    setSelectedClassId(newClassId);
    setSelectedSectionId('');
    setSelectedSubjectId('');
    setSaveSuccessMsg('');
    const newCls = classesList.find(c => c.id === newClassId);
    if (!classSupportsGroups(newCls)) {
      setSelectedGroup('');
    }
  };

  const handleGroupChange = (newGroup: string) => {
    setSelectedGroup(newGroup);
    setSelectedSubjectId('');
    setSaveSuccessMsg('');
  };

  const handleScoreChange = (
    studentId: string,
    cmpId: string,
    value: string,
    maxMarks: number
  ) => {
    const num = value === '' ? 0 : Number(value);
    const errorKey = `${studentId}-${cmpId}`;
    if (num < 0 || num > maxMarks) {
      setValidationErrors(prev => ({
        ...prev,
        [errorKey]: `Cannot exceed maximum mark of ${maxMarks}`
      }));
    } else {
      setValidationErrors(prev => {
        const next = { ...prev };
        delete next[errorKey];
        return next;
      });
    }

    setLocalScores(prev => ({
      ...prev,
      [studentId]: {
        scores: {
          ...(prev[studentId]?.scores || {}),
          [cmpId]: num
        },
        isAbsent: prev[studentId]?.isAbsent || false
      }
    }));
  };

  const toggleAbsent = (studentId: string) => {
    setLocalScores(prev => ({
      ...prev,
      [studentId]: {
        scores: prev[studentId]?.scores || {},
        isAbsent: !prev[studentId]?.isAbsent
      }
    }));
  };

  const handleMarkKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      const table = e.currentTarget.closest('table');
      if (!table) return;

      const markInputs = Array.from(
        table.querySelectorAll<HTMLInputElement>('input[data-mark-input="true"]:not([disabled])')
      );

      const currentIndex = markInputs.indexOf(e.currentTarget);
      if (currentIndex !== -1 && currentIndex + 1 < markInputs.length) {
        const nextInput = markInputs[currentIndex + 1];
        nextInput.focus();
        nextInput.select();
      }
    }
  };

  const handleSaveMarks = (isSubmitted = false) => {
    if (saveLockRef.current || isSaving) return;

    if (Object.keys(validationErrors).length > 0) {
      alert(
        'Please fix the validation errors (marks exceeding maximum component limit) before saving.'
      );
      return;
    }

    if (!activeSubject || !selectedExamId || !selectedClassId) return;

    saveLockRef.current = true;
    setIsSaving(true);

    try {
      const assignedIdsSet = new Set(assignedSubjects.map(s => s.id));
      const markIndexByKey = new Map<string, number>();

      for (let i = 0; i < marksList.length; i++) {
        const m = marksList[i];
        markIndexByKey.set(`${m.studentId}__${m.examId}__${m.subjectId}`, i);
      }

      const updatedMarks: StudentMark[] = [...marksList];
      let savedCount = 0;
      const nowStamp = Date.now();
      const todayStr = new Date().toISOString().split('T')[0];
      const enteredByStr = db.currentUser
        ? `${db.currentUser.fullName} (${db.currentUser.role})`
        : 'System Admin';
      const academicYearStr =
        selectedSession || activeExam?.academicYear || db.schoolSettings?.currentAcademicYear || '2026';

      for (let i = 0; i < sectionStudents.length; i++) {
        const st = sectionStudents[i];
        const inExamAssignment = assignedIdsSet.has(activeSubject.id);
        if (!inExamAssignment && !isSubjectAssignedToStudent(st, activeSubject.id, db)) {
          continue;
        }

        const entry = localScores[st.id];
        const lookupKey = `${st.id}__${selectedExamId}__${activeSubject.id}`;
        const existingIndex = markIndexByKey.get(lookupKey);

        const markRecord: StudentMark = {
          id:
            existingIndex !== undefined
              ? updatedMarks[existingIndex].id
              : `mrk-${nowStamp}-${i}-${st.id}`,
          examId: selectedExamId,
          studentId: st.id,
          subjectId: activeSubject.id,
          classId: selectedClassId,
          academicYear: academicYearStr,
          group: st.group || (isGroupRequired && selectedGroup ? selectedGroup : undefined),
          shift: st.shift || selectedShift || undefined,
          componentScores: entry?.scores || {},
          isAbsent: entry?.isAbsent || false,
          enteredBy: enteredByStr,
          enteredAt: todayStr
        };

        if (existingIndex !== undefined) {
          updatedMarks[existingIndex] = markRecord;
        } else {
          markIndexByKey.set(lookupKey, updatedMarks.length);
          updatedMarks.push(markRecord);
        }
        savedCount++;
      }

      let updatedDb: AppDatabase = {
        ...db,
        marks: updatedMarks
      };

      const finalizedBatches = Object.values(db.resultWorkflow || {}).filter(
        batch => batch.examId === selectedExamId && batch.finalized
      );

      if (finalizedBatches.length > 0) {
        const finalizedResultIds = new Set(
          finalizedBatches.flatMap(batch => batch.generatedResultIds || [])
        );
        const finalizedStudentIds = new Set(
          resultsList
            .filter(result => finalizedResultIds.has(result.id))
            .map(result => result.studentId)
        );
        const finalizedStudents = studentsList.filter(
          student => finalizedStudentIds.has(student.id) && student.status === 'active'
        );

        if (finalizedStudents.length > 0) {
          const exam = allExams.find((item: any) => item.id === selectedExamId);
          const recalculated = calculateAllResults(
            finalizedStudents,
            selectedExamId,
            exam?.academicYear || db.schoolSettings?.currentAcademicYear || '2026',
            (db.subjects || []).filter(subject => subject.active),
            updatedMarks,
            db.gradingPolicy,
            db.conversionRules || [],
            db.subjectAssignments || []
          );
          const recalculatedIds = new Set(recalculated.map(result => result.id));
          updatedDb = {
            ...updatedDb,
            results: [
              ...resultsList.filter(result => !recalculatedIds.has(result.id)),
              ...recalculated
            ]
          };
        }
      }

      updatedDb = logAuditAction(
        updatedDb,
        isSubmitted ? 'SUBMIT_MARKS' : 'DRAFT_MARKS',
        `${isSubmitted ? 'Submitted' : 'Saved draft'} marks for ${activeSubject.nameEn} (${
          activeExam?.name || selectedExamId
        }, Class: ${activeClass?.nameEn}, ${savedCount} students)`
      );

      onUpdateDb(updatedDb);
      setSaveSuccessMsg(
        isSubmitted
          ? `সফলভাবে মার্ক সাবমিট হয়েছে! (${activeSubject.nameEn} — ${savedCount} জন শিক্ষার্থী)`
          : `ড্রাফট হিসেবে মার্ক সেভ হয়েছে! (${activeSubject.nameEn} — ${savedCount} জন শিক্ষার্থী)`
      );
    } finally {
      window.setTimeout(() => {
        saveLockRef.current = false;
        setIsSaving(false);
      }, 250);
    }
  };

  return (
    <div className="space-y-5">
      {saveSuccessMsg && (
        <div
          role="status"
          aria-live="polite"
          className="fixed top-5 right-5 z-50 max-w-md bg-emerald-600 text-white px-4 py-3 rounded-xl shadow-lg border border-emerald-400 flex items-center gap-2.5 text-xs font-bold"
        >
          <CheckCircle className="w-4 h-4 shrink-0 text-emerald-100" />
          <span className="flex-1">{saveSuccessMsg}</span>
          <button
            type="button"
            onClick={() => setSaveSuccessMsg('')}
            className="text-emerald-100 hover:text-white cursor-pointer"
            aria-label="Close notification"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      <div className="bg-white p-4 rounded-xl border border-gray-200 shadow-2xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-gray-200 pb-3">
          <div>
            <h3 className="text-base font-bold text-gray-900 flex items-center gap-2">
              <PenTool className="w-5 h-5 text-blue-600" />
              Marks Entry & Assessment Sheet
            </h3>
            <p className="text-xs text-gray-500 mt-0.5">
              Scoped marks recording synced with Subject serial order and Mark Distribution.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={isSaving || !activeSubject}
              onClick={() => handleSaveMarks(false)}
              className="bg-gray-100 hover:bg-gray-200 disabled:opacity-60 text-gray-800 text-xs font-bold px-3.5 py-2 rounded-lg flex items-center gap-1.5 border border-gray-300 cursor-pointer"
            >
              <Save className="w-4 h-4 text-gray-600" />
              {isSaving ? 'Saving...' : 'Save Draft'}
            </button>
            <button
              type="button"
              disabled={isSaving || !activeSubject}
              onClick={() => handleSaveMarks(true)}
              className="bg-blue-600 hover:bg-blue-500 disabled:opacity-60 text-white text-xs font-bold px-4 py-2 rounded-lg flex items-center gap-1.5 shadow-xs cursor-pointer"
            >
              <Send className="w-4 h-4" />
              {isSaving ? 'Submitting...' : 'Submit Marks'}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 lg:grid-cols-7 gap-3 text-xs">
          <div className="bg-amber-50/70 p-1.5 rounded-lg border border-amber-300">
            <label className="block font-bold text-amber-950 mb-1 flex items-center justify-between">
              <span className="flex items-center gap-1">
                <Calendar className="w-3.5 h-3.5 text-amber-600" />
                <span>1. Session *</span>
              </span>
              <span className="text-[9px] text-amber-700 font-semibold uppercase">Academic Year</span>
            </label>
            <select
              value={selectedSession}
              onChange={e => {
                setSelectedSession(e.target.value);
                setSelectedExamId('');
                setSelectedSubjectId('');
                setSaveSuccessMsg('');
              }}
              className="w-full bg-white border border-amber-400 rounded-lg p-1.5 font-extrabold text-amber-950 focus:ring-2 focus:ring-amber-500"
            >
              <option value="">Select Session</option>
              {academicYearsList.map(ay => (
                <option key={ay.id} value={ay.year}>
                  {ay.year}
                  {ay.isCurrent ? ' (Current)' : ''}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block font-semibold text-gray-700 mb-1">2. Examination</label>
            <select
              value={selectedExamId}
              onChange={e => {
                setSelectedExamId(e.target.value);
                setSelectedSubjectId('');
                setSaveSuccessMsg('');
              }}
              className="w-full bg-gray-50 border border-gray-300 rounded-lg p-2 font-bold text-blue-900"
            >
              <option value="">Select Examination</option>
              {allExams
                .filter(
                  (e: any) =>
                    !selectedSession ||
                    !e.academicYear ||
                    e.academicYear === selectedSession
                )
                .map((e: any) => (
                  <option key={e.id} value={e.id}>
                    {e.name} {e.academicYear ? `(${e.academicYear})` : ''}
                  </option>
                ))}
            </select>
          </div>

          <div>
            <label className="block font-semibold text-gray-700 mb-1">3. Class</label>
            <select
              value={selectedClassId}
              onChange={e => handleClassChange(e.target.value)}
              className="w-full bg-gray-50 border border-gray-300 rounded-lg p-2 font-bold text-gray-900"
            >
              <option value="">Select Class</option>
              {classesList.map(c => (
                <option key={c.id} value={c.id}>
                  {c.nameEn}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block font-semibold text-gray-700 mb-1">4. Section</label>
            <select
              value={selectedSectionId}
              onChange={e => {
                setSelectedSectionId(e.target.value);
                setSaveSuccessMsg('');
              }}
              className="w-full bg-gray-50 border border-gray-300 rounded-lg p-2 font-medium"
            >
              <option value="">Select Section</option>
              {classSections.map(s => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block font-semibold text-gray-700 mb-1">5. Shift</label>
            <select
              value={selectedShift}
              onChange={e => {
                setSelectedShift(e.target.value);
                setSaveSuccessMsg('');
              }}
              className="w-full bg-gray-50 border border-gray-300 rounded-lg p-2 font-medium text-indigo-900"
            >
              <option value="">Select Shift</option>
              <option value="Morning">Morning</option>
              <option value="Day">Day</option>
              {availableShifts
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
          </div>

          {isGroupRequired ? (
            <div className="bg-purple-50 p-1.5 rounded-lg border border-purple-200">
              <label className="block font-bold text-purple-900 mb-1 flex items-center gap-1">
                <Boxes className="w-3.5 h-3.5 text-purple-600" />
                <span>6. Group Stream *</span>
              </label>
              <select
                value={selectedGroup}
                onChange={e => handleGroupChange(e.target.value)}
                className="w-full bg-white border border-purple-300 rounded-md p-1 font-bold text-purple-900"
              >
                <option value="">Select Group</option>
                {availableGroups.map(grp => (
                  <option key={grp.id} value={grp.name}>
                    {grp.name}
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <div>
              <label className="block font-semibold text-gray-400 mb-1">6. Group</label>
              <div className="bg-gray-100 border border-gray-200 rounded-lg p-2 text-gray-400 italic">
                Not Applicable
              </div>
            </div>
          )}

          <div>
            <label className="block font-semibold text-gray-700 mb-1">7. Subject</label>
            <select
              value={selectedSubjectId}
              onChange={e => {
                setSelectedSubjectId(e.target.value);
                setSaveSuccessMsg('');
              }}
              disabled={assignedSubjects.length === 0}
              className={`w-full border rounded-lg p-2 font-bold ${
                assignedSubjects.length === 0
                  ? 'bg-gray-100 border-gray-300 text-gray-400'
                  : 'bg-gray-50 border-gray-300 text-purple-900'
              }`}
            >
              <option value="">Select Subject</option>
              {assignedSubjects.map((s, idx) => {
                const optPool: string[] = Array.isArray(activeGroupAssignment?.optionalSubjectIds)
                  ? activeGroupAssignment.optionalSubjectIds
                  : [];
                const isOpt = optPool.includes(s.id) || isOptionalSub(s);
                const serial = (s as any).serialOrder ?? idx + 1;
                return (
                  <option key={s.id} value={s.id}>
                    {serial}. {s.nameEn} ({s.code}){isOpt ? ' [Optional]' : ''}
                  </option>
                );
              })}
            </select>
          </div>
        </div>
      </div>

      {!activeSubject ? (
        <div className="bg-white border border-dashed border-gray-300 rounded-xl p-12 text-center min-h-[240px] flex flex-col items-center justify-center">
          <p className="text-xs font-medium text-gray-500">
            Session, Examination, Class এবং Subject সিলেক্ট করলে মার্কস শিট দেখা যাবে।
          </p>
        </div>
      ) : (
        <div className="bg-white rounded-xl border border-gray-200 shadow-2xs overflow-hidden">
          <div className="p-3.5 border-b border-gray-200 bg-gray-50 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-bold text-gray-900 text-xs">
                {activeSubject?.nameEn} (Total: {activeSubject?.fullMarks} Marks)
              </span>
              {activeExam && (
                <span className="bg-indigo-100 text-indigo-800 text-[10px] font-bold px-2 py-0.5 rounded-full border border-indigo-200">
                  Exam: {activeExam.name}
                </span>
              )}
              {isActiveSubjectOptionalForGroup && (
                <span className="bg-amber-100 text-amber-800 text-[10px] font-bold px-2 py-0.5 rounded-full border border-amber-300">
                  Optional Subject • Group Students Only
                </span>
              )}
              <span className="text-gray-400">•</span>
              <span className="text-xs text-gray-600">Students: {sectionStudents.length}</span>
            </div>
            <span className="text-xs text-gray-500 font-mono">
              Pass Marks: {activeSubject?.passMarks}
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-gray-100 text-gray-700 uppercase font-semibold">
                <tr>
                  <th className="py-2.5 px-3">Roll</th>
                  <th className="py-2.5 px-3">Student Name</th>
                  {(activeSubject?.components || []).map(cmp => (
                    <th key={cmp.id} className="py-2.5 px-3 text-center">
                      <div>{cmp.name}</div>
                      <div className="text-[10px] text-gray-500 font-mono font-normal">
                        Max: {cmp.maxMarks} | Pass: {cmp.passMarks}
                      </div>
                    </th>
                  ))}
                  <th className="py-2.5 px-3 text-center">Total Obtained</th>
                  <th className="py-2.5 px-3 text-center">Status</th>
                  <th className="py-2.5 px-3 text-center">Group</th>
                  <th className="py-2.5 px-3 text-center">Shift</th>
                  <th className="py-2.5 px-3 text-center">Absent?</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {sectionStudents.length === 0 ? (
                  <tr>
                    <td
                      colSpan={(activeSubject?.components?.length || 0) + 7}
                      className="py-8 text-center text-gray-500 font-medium"
                    >
                      নির্বাচিত ফিল্টারে কোনো সক্রিয় শিক্ষার্থী পাওয়া যায়নি।
                    </td>
                  </tr>
                ) : (
                  sectionStudents.map(student => {
                    const isAssigned =
                      assignedSubjects.some(s => s.id === activeSubject.id) ||
                      isSubjectAssignedToStudent(student, activeSubject.id, db);
                    const entry = localScores[student.id];
                    const isAbsent = entry?.isAbsent || false;

                    let studentSum = 0;
                    if (isAssigned && !isAbsent && activeSubject) {
                      for (const cmp of activeSubject.components || []) {
                        studentSum += Number(entry?.scores[cmp.id] || 0);
                      }
                    }

                    return (
                      <tr
                        key={student.id}
                        className={`hover:bg-blue-50/40 ${
                          !isAssigned
                            ? 'bg-gray-50/60 opacity-80'
                            : isAbsent
                            ? 'bg-red-50/40'
                            : ''
                        }`}
                      >
                        <td className="py-2 px-3 font-mono font-bold text-gray-900">
                          #{student.rollNo}
                        </td>
                        <td className="py-2 px-3">
                          <div className="font-bold text-gray-900">{student.nameEn}</div>
                          {student.studentId && (
                            <div className="text-[11px] font-mono text-gray-500">
                              ID: {student.studentId}
                            </div>
                          )}
                        </td>

                        {isAssigned ? (
                          (activeSubject?.components || []).map(cmp => {
                            const scoreVal = entry?.scores[cmp.id] ?? '';
                            const errorKey = `${student.id}-${cmp.id}`;
                            const hasError = !!validationErrors[errorKey];

                            return (
                              <td key={cmp.id} className="py-2 px-3 text-center">
                                <input
                                  type="number"
                                  min="0"
                                  max={cmp.maxMarks}
                                  disabled={isAbsent}
                                  value={isAbsent ? '' : scoreVal}
                                  placeholder={isAbsent ? 'ABS' : '0'}
                                  data-mark-input="true"
                                  onKeyDown={handleMarkKeyDown}
                                  onChange={e =>
                                    handleScoreChange(
                                      student.id,
                                      cmp.id,
                                      e.target.value,
                                      cmp.maxMarks
                                    )
                                  }
                                  className={`w-20 text-center font-bold p-1 rounded border text-xs ${
                                    hasError
                                      ? 'border-red-500 bg-red-50 text-red-700'
                                      : 'border-gray-300 bg-white focus:border-blue-500'
                                  }`}
                                />
                                {hasError && (
                                  <div className="text-[9px] text-red-600 font-bold mt-0.5">
                                    Exceeds {cmp.maxMarks}
                                  </div>
                                )}
                              </td>
                            );
                          })
                        ) : (
                          <td
                            colSpan={activeSubject?.components?.length || 1}
                            className="py-2 px-3 text-center text-gray-500 italic bg-gray-100/70 border border-dashed border-gray-200"
                          >
                            Subject not assigned to this student
                          </td>
                        )}

                        <td className="py-2 px-3 text-center">
                          <span
                            className={`font-extrabold px-2.5 py-1 rounded ${
                              !isAssigned
                                ? 'text-gray-400 bg-gray-100'
                                : 'text-blue-900 bg-blue-50'
                            }`}
                          >
                            {!isAssigned ? '-' : isAbsent ? 'ABS' : studentSum}
                          </span>
                        </td>

                        <td className="py-2 px-3 text-center">
                          {!isAssigned ? (
                            <span className="text-[10px] font-bold bg-gray-100 text-gray-600 px-2 py-0.5 rounded border border-gray-200">
                              NOT ASSIGNED
                            </span>
                          ) : isAbsent ? (
                            <span className="text-[10px] font-bold bg-red-100 text-red-800 px-2 py-0.5 rounded">
                              ABSENT
                            </span>
                          ) : studentSum >= (activeSubject?.passMarks || 33) ? (
                            <span className="text-[10px] font-bold bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded">
                              PASSED
                            </span>
                          ) : (
                            <span className="text-[10px] font-bold bg-amber-100 text-amber-800 px-2 py-0.5 rounded">
                              FAILED
                            </span>
                          )}
                        </td>

                        <td className="py-2 px-3 text-center">
                          <span className="text-[10px] font-bold bg-purple-50 text-purple-700 px-2 py-0.5 rounded border border-purple-200">
                            {student.group || 'General'}
                          </span>
                        </td>

                        <td className="py-2 px-3 text-center">
                          <span className="text-[10px] font-semibold bg-indigo-50 text-indigo-700 px-1.5 py-0.5 rounded border border-indigo-200">
                            {student.shift || 'Morning Shift'}
                          </span>
                        </td>

                        <td className="py-2 px-3 text-center">
                          <input
                            type="checkbox"
                            disabled={!isAssigned}
                            checked={isAssigned && isAbsent}
                            onChange={() => toggleAbsent(student.id)}
                            className="w-4 h-4 text-red-600 rounded cursor-pointer disabled:opacity-25 disabled:cursor-not-allowed"
                            title={!isAssigned ? 'Subject not assigned' : 'Mark Absent'}
                          />
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          <div className="p-4 bg-gray-50 border-t border-gray-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <p className="text-xs text-gray-500">
              Tip: Press Enter to move between mark inputs.
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={isSaving}
                onClick={() => handleSaveMarks(false)}
                className="bg-white hover:bg-gray-100 disabled:opacity-60 text-gray-800 font-semibold px-4 py-2 rounded-lg border text-xs cursor-pointer"
              >
                {isSaving ? 'Saving...' : 'Save as Draft'}
              </button>
              <button
                type="button"
                disabled={isSaving}
                onClick={() => handleSaveMarks(true)}
                className="bg-blue-600 hover:bg-blue-500 disabled:opacity-60 text-white font-bold px-5 py-2 rounded-lg text-xs shadow-xs cursor-pointer"
              >
                {isSaving ? 'Submitting...' : 'Submit & Finalize Marks'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
