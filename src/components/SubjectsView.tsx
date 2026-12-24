import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Plus,
  Trash2,
  Edit3,
  CheckCircle2,
  Layers,
  Save,
  X,
  Search,
  Sliders,
  Upload,
  Download,
  CheckSquare,
  Square,
  Users,
  ArrowUpDown
} from 'lucide-react';
import {
  AppDatabase,
  logAuditAction,
  isClassMatch,
  isShiftMatch,
  getGroupsForClass,
  getSectionsForClass,
  classSupportsGroups
} from '../services/storage';
import { AssessmentComponent, Student, Subject } from '../types';

interface SubjectsViewProps {
  db: AppDatabase;
  onUpdateDb: (updated: AppDatabase) => void;
}

interface MasterSubjectItem {
  id: string;
  code: string;
  nameEn: string;
  nameBn?: string;
  active: boolean;
}

interface AssignmentScope {
  classId: string;
  examId: string;
  academicYear: string;
  sectionId: string;
  shift: string;
  group: string;
}

const DEFAULT_COMPONENTS = (): AssessmentComponent[] => [
  {
    id: `cmp-cq-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name: 'Creative/CQ',
    code: 'CQ',
    maxMarks: 70,
    passMarks: 23,
    weight: 1,
    contributesToFinal: true,
    ordering: 1
  },
  {
    id: `cmp-mcq-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name: 'MCQ',
    code: 'MCQ',
    maxMarks: 30,
    passMarks: 10,
    weight: 1,
    contributesToFinal: true,
    ordering: 2
  }
];

const normalizeToken = (val?: string): string => {
  const v = (val || '').trim();
  if (!v || v.toLowerCase() === 'all' || v.toLowerCase() === 'general' || v.toLowerCase() === 'none') {
    return '';
  }
  return v;
};

const normalizeSectionToken = (val?: string): string =>
  String(val || '')
    .trim()
    .toLowerCase()
    .replace(/^section[\s_-]*/i, '')
    .replace(/^[a-z0-9]+-(?=[a-z0-9]+$)/i, '')
    .trim();

const matchesSectionScope = (
  stu: Student,
  selectedSectionId: string,
  sectionsList: AppDatabase['sections']
): boolean => {
  const targetSection = normalizeToken(selectedSectionId);
  if (!targetSection) return true;

  const rawStudentSection = String(stu.sectionId || (stu as any).section || '').trim();
  if (!rawStudentSection) return false;
  if (rawStudentSection === targetSection) return true;

  const list = Array.isArray(sectionsList) ? sectionsList : [];
  const selectedObj = list.find(
    s =>
      String(s.id) === targetSection ||
      String(s.name || '').toLowerCase() === targetSection.toLowerCase()
  );
  const studentObj = list.find(
    s =>
      String(s.id) === rawStudentSection ||
      String(s.name || '').toLowerCase() === rawStudentSection.toLowerCase()
  );

  const targetTokens = new Set(
    [
      targetSection,
      selectedObj?.id,
      selectedObj?.name,
      (selectedObj as any)?.nameEn
    ]
      .filter(Boolean)
      .map(v => normalizeSectionToken(String(v)))
  );

  const studentTokens = [
    rawStudentSection,
    studentObj?.id,
    studentObj?.name,
    (studentObj as any)?.nameEn
  ]
    .filter(Boolean)
    .map(v => normalizeSectionToken(String(v)));

  return studentTokens.some(tok => targetTokens.has(tok));
};

const slugify = (val: string): string =>
  val.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'any';

const makeMasterKey = (code: string, nameEn: string): string =>
  `${code.trim().toLowerCase()}__${nameEn.trim().toLowerCase()}`;

const makeUniqueMasterId = (code: string, nameEn: string): string =>
  `master-${slugify(code)}-${slugify(nameEn)}`;

const isOptionalSubject = (sub: Subject): boolean =>
  Boolean((sub as any).isOptional || sub.subjectType === 'optional');

const makeScopedSubjectId = (
  scope: AssignmentScope,
  master: Pick<MasterSubjectItem, 'id' | 'code' | 'nameEn'>
): string => {
  const parts = [
    slugify(scope.classId || 'cls'),
    slugify(normalizeToken(scope.academicYear) || 'all-session'),
    slugify(normalizeToken(scope.examId) || 'all-exam'),
    slugify(normalizeToken(scope.sectionId) || 'all-section'),
    slugify(normalizeToken(scope.shift) || 'all-shift'),
    slugify(normalizeToken(scope.group) || 'common'),
    slugify(master.code || 'code'),
    slugify(master.nameEn || master.id)
  ];
  return parts.join('__');
};

const parseCodeAndNameCsv = (
  csvText: string
): Array<{ code: string; nameEn: string; nameBn?: string }> => {
  const lines = csvText
    .split(/\r?\n/)
    .map(l => l.trim())
    .filter(Boolean);

  const parsed: Array<{ code: string; nameEn: string; nameBn?: string }> = [];

  for (let i = 0; i < lines.length; i++) {
    const rawLine = lines[i];
    const sep = rawLine.includes(';') ? ';' : ',';
    const cols = rawLine
      .split(sep)
      .map(c => c.replace(/^["']|["']$/g, '').trim());

    if (cols.length < 2) continue;

    const c0 = cols[0].toLowerCase();
    const c1 = cols[1].toLowerCase();
    if (
      i === 0 &&
      (c0 === 'code' || c0 === 'subject_code' || c0 === 'subject code') &&
      (c1 === 'name' || c1 === 'subject_name' || c1 === 'subject name' || c1 === 'nameen')
    ) {
      continue;
    }

    const code = cols[0];
    const nameEn = cols[1];
    const nameBn = cols[2] || '';
    if (code && nameEn) {
      parsed.push({ code, nameEn, ...(nameBn ? { nameBn } : {}) });
    }
  }

  return parsed;
};

export const SubjectsView: React.FC<SubjectsViewProps> = ({ db, onUpdateDb }) => {
  const classesList = Array.isArray(db.classes) ? db.classes : [];
  const groupsList = Array.isArray(db.groups) ? db.groups : [];
  const shiftsList = Array.isArray(db.shifts) ? db.shifts : [];
  const academicYearsList = Array.isArray(db.academicYears) ? db.academicYears : [];
  const subjectsList = Array.isArray(db.subjects) ? db.subjects : [];
  const studentsList = Array.isArray(db.students) ? db.students : [];

  const examinationsList = useMemo(() => {
    const fromExams = Array.isArray(db.examinations) ? db.examinations : [];
    const fromAlt = Array.isArray((db as any).exams) ? (db as any).exams : [];
    const map = new Map<string, { id: string; name: string; academicYear?: string }>();
    for (const ex of [...fromExams, ...fromAlt]) {
      if (ex?.id && !map.has(ex.id)) {
        map.set(ex.id, {
          id: ex.id,
          name: ex.name || (ex as any).examName || 'Exam',
          academicYear: ex.academicYear
        });
      }
    }
    return Array.from(map.values());
  }, [db.examinations, (db as any).exams]);

  const shiftOptions = useMemo(() => {
    const names = new Set<string>(['Morning', 'Day']);
    for (const s of shiftsList) {
      if (s?.name) names.add(s.name);
    }
    return Array.from(names);
  }, [shiftsList]);

  const [activeTab, setActiveTab] = useState<'master' | 'assign'>('master');
  const [searchQuery, setSearchQuery] = useState('');
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const csvInputRef = useRef<HTMLInputElement | null>(null);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 3500);
  };

  // --- MASTER SUBJECTS ---
  const masterSubjects: MasterSubjectItem[] = useMemo(() => {
    const existing = (db as any).masterSubjects as MasterSubjectItem[] | undefined;
    if (Array.isArray(existing) && existing.length > 0) {
      const seenIds = new Set<string>();
      return existing.map(item => {
        const safeCode = (item.code || 'SUB').trim();
        const safeName = (item.nameEn || 'Untitled Subject').trim();
        let uniqueId = item.id || makeUniqueMasterId(safeCode, safeName);
        if (seenIds.has(uniqueId)) {
          uniqueId = makeUniqueMasterId(safeCode, safeName);
        }
        seenIds.add(uniqueId);
        return {
          ...item,
          id: uniqueId,
          code: safeCode,
          nameEn: safeName,
          nameBn: (item.nameBn || '').trim(),
          active: item.active !== false
        };
      });
    }

    const byKey = new Map<string, MasterSubjectItem>();
    for (const sub of subjectsList) {
      if (!sub) continue;
      const safeCode = (sub.code || 'SUB').trim();
      const safeName = (sub.nameEn || 'Untitled Subject').trim();
      const key = makeMasterKey(safeCode, safeName);
      if (!byKey.has(key)) {
        byKey.set(key, {
          id: makeUniqueMasterId(safeCode, safeName),
          code: safeCode,
          nameEn: safeName,
          nameBn: (sub as any).nameBn || '',
          active: sub.active !== false
        });
      }
    }
    return Array.from(byKey.values());
  }, [db, subjectsList]);

  const [editingMasterId, setEditingMasterId] = useState<string | null>(null);
  const [masterForm, setMasterForm] = useState({ code: '', nameEn: '', nameBn: '' });

  const handleSaveMasterSubject = (e: React.FormEvent) => {
    e.preventDefault();
    const code = masterForm.code.trim();
    const nameEn = masterForm.nameEn.trim();
    if (!nameEn || !code) return;

    let nextMasters: MasterSubjectItem[];
    if (editingMasterId) {
      nextMasters = masterSubjects.map(m =>
        m.id === editingMasterId ? { ...m, code, nameEn, nameBn: masterForm.nameBn.trim() } : m
      );
      showToast(`Master subject "${nameEn}" updated.`);
    } else {
      const targetKey = makeMasterKey(code, nameEn);
      if (masterSubjects.some(m => makeMasterKey(m.code, m.nameEn) === targetKey)) {
        showToast(`"${nameEn}" (${code}) already exists in Master List.`);
        return;
      }
      nextMasters = [
        ...masterSubjects,
        {
          id: makeUniqueMasterId(code, nameEn),
          code,
          nameEn,
          nameBn: masterForm.nameBn.trim(),
          active: true
        }
      ];
      showToast(`Master subject "${nameEn}" added to list.`);
    }

    let updatedDb = { ...db, masterSubjects: nextMasters } as AppDatabase;
    updatedDb = logAuditAction(updatedDb, 'UPDATE_MASTER_SUBJECT', `Saved master subject: ${nameEn} (${code})`);
    onUpdateDb(updatedDb);
    setEditingMasterId(null);
    setMasterForm({ code: '', nameEn: '', nameBn: '' });
  };

  const handleDeleteMasterSubject = (id: string) => {
    if (!confirm('Remove this subject from the Master List? Assigned class subjects will stay intact.')) return;
    const nextMasters = masterSubjects.filter(m => m.id !== id);
    onUpdateDb({ ...db, masterSubjects: nextMasters } as AppDatabase);
    showToast('Removed from Master List.');
  };

  const handleDownloadSampleCsv = () => {
    const sample = 'code,name\n101,Bangla\n107,English\n109,Mathematics\n111,Religion\n';
    const blob = new Blob([sample], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'subjects_template.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleCsvUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      const text = String(reader.result || '');
      const rows = parseCodeAndNameCsv(text);
      if (rows.length === 0) {
        showToast('No valid Subject Code and Subject Name rows found in CSV.');
        return;
      }

      const existingKeys = new Set(masterSubjects.map(m => makeMasterKey(m.code, m.nameEn)));

      let addedCount = 0;
      const nextMasters = [...masterSubjects];

      rows.forEach(row => {
        const key = makeMasterKey(row.code, row.nameEn);
        if (!existingKeys.has(key)) {
          existingKeys.add(key);
          nextMasters.push({
            id: makeUniqueMasterId(row.code, row.nameEn),
            code: row.code,
            nameEn: row.nameEn,
            nameBn: row.nameBn || '',
            active: true
          });
          addedCount++;
        }
      });

      let updatedDb = { ...db, masterSubjects: nextMasters } as AppDatabase;
      updatedDb = logAuditAction(updatedDb, 'IMPORT_MASTER_SUBJECTS_CSV', `Imported ${addedCount} subjects from CSV.`);
      onUpdateDb(updatedDb);
      showToast(`${addedCount} new subject(s) imported into Master List.`);
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const filteredMasters = masterSubjects.filter(m => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      m.nameEn.toLowerCase().includes(q) ||
      (m.nameBn || '').toLowerCase().includes(q) ||
      m.code.toLowerCase().includes(q)
    );
  });

  // --- CLASS ASSIGNMENT SCOPE (Unselected by default; can return to Select ...) ---
  const [selectedClassId, setSelectedClassId] = useState<string>('');
  const [selectedExamId, setSelectedExamId] = useState<string>('');
  const [selectedSession, setSelectedSession] = useState<string>(
    db.schoolSettings?.currentAcademicYear || academicYearsList[0]?.year || ''
  );
  const [selectedSectionId, setSelectedSectionId] = useState<string>('');
  const [selectedShift, setSelectedShift] = useState<string>('');
  const [selectedGroup, setSelectedGroup] = useState<string>('');

  const selectedClassObj = classesList.find(c => c.id === selectedClassId);
  const availableSections = useMemo(
    () => (selectedClassId ? getSectionsForClass(selectedClassId, db) : []),
    [selectedClassId, db]
  );
  const availableGroups = useMemo(
    () => (selectedClassObj ? getGroupsForClass(selectedClassObj, groupsList) : []),
    [selectedClassObj, groupsList]
  );
  const classHasGroups = useMemo(() => {
    if (!selectedClassObj) return false;
    const label = `${selectedClassObj.nameEn || ''} ${selectedClassObj.name || ''}`.toLowerCase();
    const is9_10_or_college = /\b(9|nine|10|ten|11|12|xi|xii|college|hsc)\b/.test(label);
    return classSupportsGroups(selectedClassObj) || availableGroups.length > 0 || is9_10_or_college;
  }, [selectedClassObj, availableGroups]);

  useEffect(() => {
    if (!classHasGroups) setSelectedGroup('');
  }, [classHasGroups]);

  const currentScope: AssignmentScope = {
    classId: selectedClassId,
    examId: selectedExamId,
    academicYear: selectedSession,
    sectionId: selectedSectionId,
    shift: selectedShift,
    group: classHasGroups ? selectedGroup : ''
  };

  useEffect(() => {
    setSelectedMasterIds([]);
    setEditingAssignedId(null);
  }, [
    currentScope.classId,
    currentScope.examId,
    currentScope.academicYear,
    currentScope.sectionId,
    currentScope.shift,
    currentScope.group
  ]);

  const [selectedMasterIds, setSelectedMasterIds] = useState<string[]>([]);
  const [assignAsOptional, setAssignAsOptional] = useState(false);

  const [editingAssignedId, setEditingAssignedId] = useState<string | null>(null);
  const [editAssignedForm, setEditAssignedForm] = useState({
    nameEn: '',
    code: '',
    fullMarks: 100,
    passMarks: 33,
    serialOrder: 1,
    subjectType: 'compulsory' as 'compulsory' | 'optional' | 'group'
  });

  const matchesCurrentScope = (sub: Subject): boolean => {
    if (!currentScope.classId || !sub || !isClassMatch(sub.classId, currentScope.classId)) return false;

    const targetExam = normalizeToken(currentScope.examId);
    const subExam = normalizeToken((sub as any).examId);
    if (targetExam && subExam !== targetExam) return false;

    const targetYear = normalizeToken(currentScope.academicYear);
    const subYear = normalizeToken((sub as any).academicYear);
    if (targetYear && subYear && subYear !== targetYear) return false;

    const targetSection = normalizeToken(currentScope.sectionId);
    const subSection = normalizeToken((sub as any).sectionId);
    if (targetSection && subSection !== targetSection) return false;

    const targetShift = normalizeToken(currentScope.shift).toLowerCase();
    const subShift = normalizeToken((sub as any).shift).toLowerCase();
    if (targetShift && subShift !== targetShift) return false;

    const targetGroup = normalizeToken(currentScope.group).toLowerCase();
    const subGroup = normalizeToken(sub.group).toLowerCase();
    if (classHasGroups && targetGroup && subGroup !== targetGroup) return false;

    return true;
  };

  const assignedClassSubjects = useMemo(() => {
    if (!currentScope.classId) return [];
    const filtered = subjectsList.filter(matchesCurrentScope);
    return [...filtered].sort((a, b) => {
      const orderA = Number(a.serialOrder ?? 9999);
      const orderB = Number(b.serialOrder ?? 9999);
      if (orderA !== orderB) return orderA - orderB;
      return (a.nameEn || '').localeCompare(b.nameEn || '');
    });
  }, [
    subjectsList,
    currentScope.classId,
    currentScope.examId,
    currentScope.academicYear,
    currentScope.sectionId,
    currentScope.shift,
    currentScope.group,
    classHasGroups
  ]);

  const scopeOptionalSubjects = useMemo(
    () => assignedClassSubjects.filter(isOptionalSubject),
    [assignedClassSubjects]
  );

  const scopeCoreSubjects = useMemo(
    () => assignedClassSubjects.filter(sub => !isOptionalSubject(sub)),
    [assignedClassSubjects]
  );

  const isMasterAssignedToScope = (master: MasterSubjectItem) => {
    if (!currentScope.classId) return false;
    const exactScopedId = makeScopedSubjectId(currentScope, master);
    const exactKey = makeMasterKey(master.code, master.nameEn);
    return assignedClassSubjects.some(
      sub => sub.id === exactScopedId || makeMasterKey(sub.code || '', sub.nameEn || '') === exactKey
    );
  };

  const toggleSelectMaster = (id: string) => {
    setSelectedMasterIds(prev => (prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]));
  };

  const commitAssignments = (mastersToAssign: MasterSubjectItem[], isOptional: boolean) => {
    if (mastersToAssign.length === 0) return;
    if (!currentScope.classId) {
      showToast('Please select a Class first.');
      return;
    }

    const targetExam = normalizeToken(currentScope.examId);
    const targetYear = normalizeToken(currentScope.academicYear);
    const targetSection = normalizeToken(currentScope.sectionId);
    const targetShift = normalizeToken(currentScope.shift);
    const targetGroup = classHasGroups ? normalizeToken(currentScope.group) : '';

    const nextSubjects = [...subjectsList];
    const newlyAddedIds: string[] = [];
    const maxOrder = assignedClassSubjects.reduce(
      (max, s) => Math.max(max, Number(s.serialOrder || 0)),
      0
    );

    mastersToAssign.forEach((master, idx) => {
      if (isMasterAssignedToScope(master)) return;
      const scopedId = makeScopedSubjectId(currentScope, master);
      if (nextSubjects.some(s => s.id === scopedId)) return;

      const created: Subject = {
        id: scopedId,
        masterSubjectId: master.id,
        code: master.code,
        nameEn: master.nameEn,
        ...(master.nameBn ? { nameBn: master.nameBn } : {}),
        classId: currentScope.classId,
        ...(targetExam ? { examId: targetExam } : {}),
        ...(targetYear ? { academicYear: targetYear } : {}),
        ...(targetSection ? { sectionId: targetSection } : {}),
        ...(targetShift ? { shift: targetShift } : {}),
        ...(targetGroup ? { group: targetGroup } : {}),
        subjectType: isOptional ? 'optional' : targetGroup ? 'group' : 'compulsory',
        isOptional,
        fullMarks: 100,
        passMarks: 33,
        active: true,
        components: DEFAULT_COMPONENTS(),
        serialOrder: maxOrder + idx + 1
      } as Subject;

      nextSubjects.push(created);
      newlyAddedIds.push(scopedId);
    });

    if (newlyAddedIds.length === 0) {
      showToast('Selected subjects are already assigned to this scope.');
      return;
    }

    const assignments = Array.isArray(db.subjectAssignments) ? [...db.subjectAssignments] : [];
    const existingIdx = assignments.findIndex(
      a =>
        isClassMatch(a.classId, currentScope.classId) &&
        normalizeToken((a as any).examId) === targetExam &&
        normalizeToken((a as any).academicYear) === targetYear &&
        normalizeToken((a as any).sectionId) === targetSection &&
        normalizeToken((a as any).shift).toLowerCase() === targetShift.toLowerCase() &&
        normalizeToken(a.group).toLowerCase() === targetGroup.toLowerCase()
    );

    if (existingIdx >= 0) {
      const current = { ...assignments[existingIdx] };
      if (isOptional) {
        const optIds = Array.isArray((current as any).optionalSubjectIds)
          ? [...(current as any).optionalSubjectIds]
          : [];
        newlyAddedIds.forEach(id => {
          if (!optIds.includes(id)) optIds.push(id);
        });
        (current as any).optionalSubjectIds = optIds;
      } else {
        const subIds = Array.isArray(current.subjectIds) ? [...current.subjectIds] : [];
        newlyAddedIds.forEach(id => {
          if (!subIds.includes(id)) subIds.push(id);
        });
        current.subjectIds = subIds;
      }
      assignments[existingIdx] = current;
    } else {
      assignments.push({
        id: `asg-${Date.now()}`,
        classId: currentScope.classId,
        ...(targetExam ? { examId: targetExam } : {}),
        ...(targetYear ? { academicYear: targetYear } : {}),
        ...(targetSection ? { sectionId: targetSection } : {}),
        ...(targetShift ? { shift: targetShift } : {}),
        ...(targetGroup ? { group: targetGroup } : {}),
        subjectIds: isOptional ? [] : newlyAddedIds,
        ...(isOptional ? { optionalSubjectIds: newlyAddedIds } : {})
      } as any);
    }

    const nextStudents = isOptional
      ? studentsList
      : studentsList.map(stu => {
          if (!stu || stu.status !== 'active') return stu;
          if (!isClassMatch(stu.classId, currentScope.classId)) return stu;
          if (targetYear && stu.academicYear && String(stu.academicYear).trim() !== targetYear) return stu;
          if (targetSection && !matchesSectionScope(stu, targetSection, db.sections || [])) return stu;
          if (targetShift && !isShiftMatch(stu, targetShift)) return stu;
          if (targetGroup && stu.group && stu.group.toLowerCase() !== targetGroup.toLowerCase()) return stu;

          const existingIds = Array.isArray(stu.assignedSubjectIds) ? stu.assignedSubjectIds : [];
          const mergedIds = Array.from(new Set([...existingIds, ...newlyAddedIds]));
          return { ...stu, assignedSubjectIds: mergedIds } as Student;
        });

    let updatedDb: AppDatabase = {
      ...db,
      subjects: nextSubjects,
      subjectAssignments: assignments,
      students: nextStudents
    };
    updatedDb = logAuditAction(
      updatedDb,
      'ASSIGN_SUBJECTS_SCOPED',
      `Assigned ${newlyAddedIds.length} ${isOptional ? 'optional' : 'core'} subject(s) to ${
        selectedClassObj?.nameEn || currentScope.classId
      }`
    );
    onUpdateDb(updatedDb);
    setSelectedMasterIds([]);
    showToast(
      isOptional
        ? `${newlyAddedIds.length} optional subject(s) added to scope pool. Assign individually per student below.`
        : `${newlyAddedIds.length} subject(s) assigned to the selected scope.`
    );
  };

  const handleSubmitSelectedAssignments = () => {
    const chosen = masterSubjects.filter(m => selectedMasterIds.includes(m.id));
    commitAssignments(chosen, assignAsOptional);
  };

  const handleChangeSubjectOrder = (subId: string, nextOrder: number) => {
    const safeOrder = Number.isFinite(nextOrder) && nextOrder > 0 ? Math.floor(nextOrder) : 1;
    const updatedSubjects = subjectsList.map(s =>
      s.id === subId ? ({ ...s, serialOrder: safeOrder } as Subject) : s
    );
    onUpdateDb({ ...db, subjects: updatedSubjects });
  };

  const handleToggleStudentOptionalSubject = (studentId: string, subjectId: string) => {
    const nextStudents = studentsList.map(stu => {
      if (stu.id !== studentId) return stu;
      const currentOptIds: string[] = Array.isArray((stu as any).optionalSubjectIds)
        ? [...(stu as any).optionalSubjectIds]
        : stu.optionalSubjectId
        ? [stu.optionalSubjectId]
        : [];

      const exists = currentOptIds.includes(subjectId);
      const nextOptIds = exists
        ? currentOptIds.filter(id => id !== subjectId)
        : [...currentOptIds, subjectId];

      const existingAssigned = Array.isArray(stu.assignedSubjectIds) ? stu.assignedSubjectIds : [];
      const nextAssigned = exists
        ? existingAssigned.filter(id => id !== subjectId)
        : Array.from(new Set([...existingAssigned, subjectId]));

      return {
        ...stu,
        optionalSubjectIds: nextOptIds,
        optionalSubjectId: nextOptIds[0] || undefined,
        assignedSubjectIds: nextAssigned
      } as Student;
    });

    onUpdateDb({ ...db, students: nextStudents });
  };

  const handleToggleOptional = (sub: Subject) => {
    const nextOpt = !isOptionalSubject(sub);
    const updatedSubjects = subjectsList.map(s =>
      s.id === sub.id
        ? ({
            ...s,
            isOptional: nextOpt,
            subjectType: nextOpt ? 'optional' : normalizeToken(s.group) ? 'group' : 'compulsory'
          } as Subject)
        : s
    );
    onUpdateDb({ ...db, subjects: updatedSubjects });
  };

  const handleStartEditAssigned = (sub: Subject) => {
    setEditingAssignedId(sub.id);
    setEditAssignedForm({
      nameEn: sub.nameEn || '',
      code: sub.code || '',
      fullMarks: Number(sub.fullMarks ?? 100),
      passMarks: Number(sub.passMarks ?? 33),
      serialOrder: Number(sub.serialOrder ?? 1),
      subjectType: isOptionalSubject(sub)
        ? 'optional'
        : sub.subjectType === 'group'
        ? 'group'
        : 'compulsory'
    });
  };

  const handleSaveEditAssigned = (subId: string) => {
    const updatedSubjects = subjectsList.map(s =>
      s.id === subId
        ? ({
            ...s,
            nameEn: editAssignedForm.nameEn.trim() || s.nameEn,
            code: editAssignedForm.code.trim() || s.code,
            fullMarks: Number(editAssignedForm.fullMarks || 100),
            passMarks: Number(editAssignedForm.passMarks || 33),
            serialOrder: Number(editAssignedForm.serialOrder || 1),
            subjectType: editAssignedForm.subjectType,
            isOptional: editAssignedForm.subjectType === 'optional'
          } as Subject)
        : s
    );
    onUpdateDb({ ...db, subjects: updatedSubjects });
    setEditingAssignedId(null);
    showToast('Class subject updated independently.');
  };

  const handleUnassignFromClass = (subId: string, name: string) => {
    if (!confirm(`Remove "${name}" from this scope only?`)) return;
    const updatedSubjects = subjectsList.filter(s => s.id !== subId);
    const updatedAssignments = (db.subjectAssignments || []).map(a => ({
      ...a,
      subjectIds: Array.isArray(a.subjectIds) ? a.subjectIds.filter(id => id !== subId) : [],
      ...(Array.isArray((a as any).optionalSubjectIds)
        ? { optionalSubjectIds: (a as any).optionalSubjectIds.filter((id: string) => id !== subId) }
        : {})
    }));
    const updatedStudents = studentsList.map(stu => {
      const nextOpt = Array.isArray((stu as any).optionalSubjectIds)
        ? (stu as any).optionalSubjectIds.filter((id: string) => id !== subId)
        : [];
      return {
        ...stu,
        optionalSubjectIds: nextOpt,
        optionalSubjectId: nextOpt[0] || undefined,
        assignedSubjectIds: Array.isArray(stu.assignedSubjectIds)
          ? stu.assignedSubjectIds.filter(id => id !== subId)
          : stu.assignedSubjectIds
      } as Student;
    });
    onUpdateDb({
      ...db,
      subjects: updatedSubjects,
      subjectAssignments: updatedAssignments,
      students: updatedStudents
    });
  };

  const enrolledStudentsInScope = useMemo(() => {
    if (!currentScope.classId) return [];
    const targetYear = normalizeToken(currentScope.academicYear);
    const targetSection = normalizeToken(currentScope.sectionId);
    const targetShift = normalizeToken(currentScope.shift);
    const targetGroup = normalizeToken(currentScope.group).toLowerCase();

    return studentsList
      .filter(stu => {
        if (!stu || stu.status !== 'active') return false;
        if (!isClassMatch(stu.classId, currentScope.classId)) return false;
        if (targetYear && stu.academicYear && String(stu.academicYear).trim() !== targetYear) return false;
        if (targetSection && !matchesSectionScope(stu, targetSection, db.sections || [])) return false;
        if (targetShift && !isShiftMatch(stu, targetShift)) return false;
        if (classHasGroups && targetGroup && (stu.group || '').toLowerCase() !== targetGroup) return false;
        return true;
      })
      .sort((a, b) => (Number(a.rollNo) || 0) - (Number(b.rollNo) || 0));
  }, [
    studentsList,
    db.sections,
    currentScope.classId,
    currentScope.academicYear,
    currentScope.sectionId,
    currentScope.shift,
    currentScope.group,
    classHasGroups
  ]);

  const subjectById = useMemo(() => {
    const map = new Map<string, Subject>();
    subjectsList.forEach(s => map.set(s.id, s));
    return map;
  }, [subjectsList]);

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="bg-white p-4 rounded-xl border border-gray-200 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-bold text-gray-900 flex items-center gap-2">
            <BookOpen className="w-5 h-5 text-indigo-600" />
            Subjects Management
          </h3>
          <p className="text-xs text-gray-500 mt-0.5">
            Import Master Subjects via CSV (code, name) and assign isolated copies with marksheet serial order.
          </p>
        </div>

        <div className="flex items-center gap-2 bg-gray-100 p-1 rounded-lg">
          <button
            type="button"
            onClick={() => setActiveTab('master')}
            className={`px-3.5 py-1.5 rounded-md text-xs font-bold cursor-pointer ${
              activeTab === 'master' ? 'bg-white text-indigo-700 shadow-2xs' : 'text-gray-600'
            }`}
          >
            1. Master Subject List ({masterSubjects.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('assign')}
            className={`px-3.5 py-1.5 rounded-md text-xs font-bold cursor-pointer ${
              activeTab === 'assign' ? 'bg-white text-indigo-700 shadow-2xs' : 'text-gray-600'
            }`}
          >
            2. Class Assignment ({assignedClassSubjects.length})
          </button>
        </div>
      </div>

      {toastMsg && (
        <div className="bg-emerald-50 border border-emerald-300 text-emerald-900 px-4 py-2.5 rounded-xl text-xs font-bold flex items-center justify-between">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            {toastMsg}
          </span>
          <button onClick={() => setToastMsg(null)} className="cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* TAB 1: MASTER LIST + CSV IMPORT */}
      {activeTab === 'master' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <div className="space-y-4">
            <form
              onSubmit={handleSaveMasterSubject}
              className="bg-white p-4 rounded-xl border border-gray-200 shadow-2xs space-y-3"
            >
              <h4 className="text-sm font-bold text-gray-900">
                {editingMasterId ? 'Edit Master Subject' : 'Add New Master Subject'}
              </h4>
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">Subject Code</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. 101"
                  value={masterForm.code}
                  onChange={e => setMasterForm({ ...masterForm, code: e.target.value })}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-xs font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">Subject Name</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Religion / Islam"
                  value={masterForm.nameEn}
                  onChange={e => setMasterForm({ ...masterForm, nameEn: e.target.value })}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">Secondary Name (Optional)</label>
                <input
                  type="text"
                  placeholder="Optional label"
                  value={masterForm.nameBn}
                  onChange={e => setMasterForm({ ...masterForm, nameBn: e.target.value })}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-xs"
                />
              </div>
              <div className="flex items-center gap-2 pt-1">
                <button
                  type="submit"
                  className="flex-1 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold py-2 rounded-lg flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  {editingMasterId ? 'Update' : 'Add to Master List'}
                </button>
                {editingMasterId && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingMasterId(null);
                      setMasterForm({ code: '', nameEn: '', nameBn: '' });
                    }}
                    className="px-3 py-2 text-xs font-bold bg-gray-100 rounded-lg cursor-pointer"
                  >
                    Cancel
                  </button>
                )}
              </div>
            </form>

            <div className="bg-white p-4 rounded-xl border border-dashed border-indigo-300 space-y-2.5">
              <div className="text-xs font-bold text-indigo-950 flex items-center gap-1.5">
                <Upload className="w-4 h-4 text-indigo-600" />
                Import Subjects via CSV (Code, Name)
              </div>
              <p className="text-[11px] text-gray-600">
                CSV format: <code>code,name</code> (e.g. <code>101,Bangla</code>).
              </p>
              <input
                ref={csvInputRef}
                type="file"
                accept=".csv,text/csv"
                onChange={handleCsvUpload}
                className="hidden"
              />
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => csvInputRef.current?.click()}
                  className="flex-1 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold py-2 rounded-lg flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  Upload CSV
                </button>
                <button
                  type="button"
                  onClick={handleDownloadSampleCsv}
                  className="px-3 py-2 bg-gray-100 hover:bg-gray-200 text-gray-800 text-xs font-bold rounded-lg flex items-center gap-1 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  Sample
                </button>
              </div>
            </div>
          </div>

          <div className="lg:col-span-2 bg-white rounded-xl border border-gray-200 shadow-2xs overflow-hidden">
            <div className="p-3 border-b border-gray-200 flex items-center justify-between gap-2 bg-gray-50">
              <span className="text-xs font-bold uppercase text-gray-600">All Master Subjects</span>
              <div className="relative w-56">
                <Search className="w-3.5 h-3.5 text-gray-400 absolute left-2.5 top-2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                  placeholder="Search subject or code..."
                  className="w-full pl-8 pr-3 py-1.5 text-xs border border-gray-300 rounded-lg bg-white"
                />
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-gray-100 text-gray-600 uppercase font-semibold">
                  <tr>
                    <th className="py-2.5 px-3">Code</th>
                    <th className="py-2.5 px-3">Subject Name</th>
                    <th className="py-2.5 px-3">Secondary Name</th>
                    <th className="py-2.5 px-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {filteredMasters.map(item => (
                    <tr key={item.id} className="hover:bg-gray-50">
                      <td className="py-2.5 px-3 font-mono font-bold text-indigo-700">{item.code}</td>
                      <td className="py-2.5 px-3 font-bold text-gray-900">{item.nameEn}</td>
                      <td className="py-2.5 px-3 text-gray-600">{item.nameBn || '—'}</td>
                      <td className="py-2.5 px-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingMasterId(item.id);
                              setMasterForm({ code: item.code, nameEn: item.nameEn, nameBn: item.nameBn || '' });
                            }}
                            className="p-1.5 text-blue-600 hover:bg-blue-50 rounded cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteMasterSubject(item.id)}
                            className="p-1.5 text-red-600 hover:bg-red-50 rounded cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: SCOPED CLASS ASSIGNMENT */}
      {activeTab === 'assign' && (
        <div className="space-y-4">
          <div className="bg-white p-4 rounded-xl border border-gray-200 shadow-2xs flex flex-wrap items-center gap-2.5">
            <div className="flex items-center gap-1.5">
              <Layers className="w-4 h-4 text-indigo-600" />
              <select
                value={selectedClassId}
                onChange={e => {
                  setSelectedClassId(e.target.value);
                  setSelectedSectionId('');
                }}
                className="text-xs font-bold bg-gray-50 border border-gray-300 rounded-lg px-2.5 py-1.5"
              >
                <option value="">Select Class</option>
                {classesList.map(c => (
                  <option key={c.id} value={c.id}>
                    {c.nameEn || c.name}
                  </option>
                ))}
              </select>
            </div>

            <select
              value={selectedExamId}
              onChange={e => setSelectedExamId(e.target.value)}
              className="text-xs font-bold bg-indigo-50/70 border border-indigo-200 rounded-lg px-2.5 py-1.5 text-indigo-950"
            >
              <option value="">Select Exam</option>
              {examinationsList.map(ex => (
                <option key={ex.id} value={ex.id}>
                  {ex.name}
                </option>
              ))}
            </select>

            <select
              value={selectedSession}
              onChange={e => setSelectedSession(e.target.value)}
              className="text-xs font-bold bg-amber-50 border border-amber-300 rounded-lg px-2.5 py-1.5 text-amber-950"
            >
              <option value="">Select Session</option>
              {academicYearsList.map(ay => (
                <option key={ay.id} value={ay.year}>
                  {ay.year}
                </option>
              ))}
            </select>

            <select
              value={selectedSectionId}
              onChange={e => setSelectedSectionId(e.target.value)}
              className="text-xs font-bold bg-gray-50 border border-gray-300 rounded-lg px-2.5 py-1.5"
            >
              <option value="">Select Section</option>
              {availableSections.map(sec => (
                <option key={sec.id} value={sec.id}>
                  {sec.name || sec.nameEn}
                </option>
              ))}
            </select>

            <select
              value={selectedShift}
              onChange={e => setSelectedShift(e.target.value)}
              className="text-xs font-bold bg-gray-50 border border-gray-300 rounded-lg px-2.5 py-1.5"
            >
              <option value="">Select Shift</option>
              {shiftOptions.map(sh => (
                <option key={sh} value={sh}>
                  {sh}
                </option>
              ))}
            </select>

            {classHasGroups && (
              <select
                value={selectedGroup}
                onChange={e => setSelectedGroup(e.target.value)}
                className="text-xs font-bold bg-purple-50 border border-purple-300 rounded-lg px-2.5 py-1.5 text-purple-950"
              >
                <option value="">Select Group</option>
                {availableGroups.map(g => (
                  <option key={g.id} value={g.name}>
                    {g.name}
                  </option>
                ))}
              </select>
            )}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-5 gap-5">
            {/* Left: Multi-select + Submit */}
            <div className="lg:col-span-2 bg-white rounded-xl border border-gray-200 shadow-2xs overflow-hidden h-fit">
              <div className="p-3 bg-gray-50 border-b border-gray-200 flex items-center justify-between gap-2">
                <span className="text-xs font-bold uppercase text-gray-600">
                  Select Subjects ({selectedMasterIds.length})
                </span>
                <label className="flex items-center gap-1.5 text-[11px] font-bold text-amber-900 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={assignAsOptional}
                    onChange={e => setAssignAsOptional(e.target.checked)}
                    className="rounded"
                  />
                  Optional / 4th
                </label>
              </div>

              <div className="divide-y divide-gray-100 max-h-[440px] overflow-y-auto">
                {masterSubjects.map(master => {
                  const alreadyAssigned = isMasterAssignedToScope(master);
                  const checked = selectedMasterIds.includes(master.id);
                  return (
                    <div
                      key={master.id}
                      onClick={() => !alreadyAssigned && toggleSelectMaster(master.id)}
                      className={`p-3 flex items-center justify-between gap-2 ${
                        alreadyAssigned ? 'bg-emerald-50/40' : 'hover:bg-gray-50 cursor-pointer'
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        {alreadyAssigned ? (
                          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                        ) : checked ? (
                          <CheckSquare className="w-4 h-4 text-indigo-600 shrink-0" />
                        ) : (
                          <Square className="w-4 h-4 text-gray-400 shrink-0" />
                        )}
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-gray-900 truncate">{master.nameEn}</div>
                          <div className="text-[10px] font-mono text-gray-500">Code: {master.code}</div>
                        </div>
                      </div>
                      {alreadyAssigned ? (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-100 text-emerald-800">
                          Assigned
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={e => {
                            e.stopPropagation();
                            commitAssignments([master], assignAsOptional);
                          }}
                          className="text-[10px] font-bold px-2 py-1 rounded bg-indigo-50 hover:bg-indigo-100 text-indigo-700 cursor-pointer flex items-center gap-0.5"
                        >
                          <Plus className="w-3 h-3" /> Add
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>

              <div className="p-3 border-t border-gray-200 bg-gray-50">
                <button
                  type="button"
                  disabled={selectedMasterIds.length === 0 || !selectedClassId}
                  onClick={handleSubmitSelectedAssignments}
                  className="w-full bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-white text-xs font-bold py-2.5 rounded-lg flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Save className="w-4 h-4" />
                  Submit & Assign Selected ({selectedMasterIds.length})
                </button>
              </div>
            </div>

            {/* Right: Assigned Subjects in Scope + Number Ordering */}
            <div className="lg:col-span-3 bg-white rounded-xl border border-gray-200 shadow-2xs overflow-hidden">
              <div className="p-3 bg-gray-50 border-b border-gray-200 flex items-center justify-between">
                <span className="text-xs font-bold uppercase text-gray-700">
                  Assigned Subjects ({assignedClassSubjects.length})
                </span>
                <span className="text-[10px] text-gray-500 flex items-center gap-1">
                  <Sliders className="w-3 h-3" /> Sorted by serial order for marksheet
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-gray-100 text-gray-600 uppercase font-semibold">
                    <tr>
                      <th className="py-2.5 px-2.5 w-20">
                        <span className="inline-flex items-center gap-1">
                          <ArrowUpDown className="w-3 h-3" /> Order
                        </span>
                      </th>
                      <th className="py-2.5 px-3">Code</th>
                      <th className="py-2.5 px-3">Subject Name</th>
                      <th className="py-2.5 px-3 text-center">Full / Pass</th>
                      <th className="py-2.5 px-3 text-center">Type</th>
                      <th className="py-2.5 px-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {assignedClassSubjects.map((sub, idx) => {
                      const isEditing = editingAssignedId === sub.id;
                      const isOpt = isOptionalSubject(sub);

                      if (isEditing) {
                        return (
                          <tr key={sub.id} className="bg-indigo-50/40">
                            <td className="py-2 px-2">
                              <input
                                type="number"
                                min={1}
                                value={editAssignedForm.serialOrder}
                                onChange={e =>
                                  setEditAssignedForm({ ...editAssignedForm, serialOrder: Number(e.target.value) })
                                }
                                className="w-14 border border-gray-300 rounded px-1.5 py-1 text-xs font-mono text-center"
                              />
                            </td>
                            <td className="py-2 px-2">
                              <input
                                type="text"
                                value={editAssignedForm.code}
                                onChange={e => setEditAssignedForm({ ...editAssignedForm, code: e.target.value })}
                                className="w-16 border border-gray-300 rounded px-1.5 py-1 text-xs font-mono"
                              />
                            </td>
                            <td className="py-2 px-2">
                              <input
                                type="text"
                                value={editAssignedForm.nameEn}
                                onChange={e => setEditAssignedForm({ ...editAssignedForm, nameEn: e.target.value })}
                                className="w-full border border-gray-300 rounded px-1.5 py-1 text-xs"
                              />
                            </td>
                            <td className="py-2 px-2 text-center">
                              <div className="inline-flex items-center gap-1">
                                <input
                                  type="number"
                                  value={editAssignedForm.fullMarks}
                                  onChange={e =>
                                    setEditAssignedForm({ ...editAssignedForm, fullMarks: Number(e.target.value) })
                                  }
                                  className="w-12 border border-gray-300 rounded px-1 py-1 text-xs text-center"
                                />
                                <span>/</span>
                                <input
                                  type="number"
                                  value={editAssignedForm.passMarks}
                                  onChange={e =>
                                    setEditAssignedForm({ ...editAssignedForm, passMarks: Number(e.target.value) })
                                  }
                                  className="w-12 border border-gray-300 rounded px-1 py-1 text-xs text-center"
                                />
                              </div>
                            </td>
                            <td className="py-2 px-2 text-center">
                              <select
                                value={editAssignedForm.subjectType}
                                onChange={e =>
                                  setEditAssignedForm({
                                    ...editAssignedForm,
                                    subjectType: e.target.value as 'compulsory' | 'optional' | 'group'
                                  })
                                }
                                className="border border-gray-300 rounded px-1.5 py-1 text-[11px]"
                              >
                                <option value="compulsory">Compulsory</option>
                                <option value="optional">Optional</option>
                                <option value="group">Group</option>
                              </select>
                            </td>
                            <td className="py-2 px-2 text-right whitespace-nowrap">
                              <button
                                type="button"
                                onClick={() => handleSaveEditAssigned(sub.id)}
                                className="text-emerald-700 font-bold text-[11px] mr-2 cursor-pointer"
                              >
                                Save
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingAssignedId(null)}
                                className="text-gray-500 text-[11px] cursor-pointer"
                              >
                                Cancel
                              </button>
                            </td>
                          </tr>
                        );
                      }

                      return (
                        <tr key={sub.id} className="hover:bg-gray-50">
                          <td className="py-2 px-2.5">
                            <input
                              type="number"
                              min={1}
                              value={Number(sub.serialOrder ?? idx + 1)}
                              onChange={e => handleChangeSubjectOrder(sub.id, Number(e.target.value))}
                              className="w-14 border border-gray-300 rounded px-1.5 py-1 text-xs font-mono font-bold text-indigo-900 text-center bg-white"
                            />
                          </td>
                          <td className="py-2.5 px-3 font-mono font-bold text-gray-700">{sub.code}</td>
                          <td className="py-2.5 px-3 font-bold text-gray-900">
                            {sub.nameEn}
                            {sub.group && (
                              <span className="ml-1.5 text-[10px] font-semibold px-1.5 py-0.5 rounded bg-purple-50 text-purple-700">
                                {sub.group}
                              </span>
                            )}
                          </td>
                          <td className="py-2.5 px-3 text-center font-mono">
                            {sub.fullMarks} / {sub.passMarks}
                          </td>
                          <td className="py-2.5 px-3 text-center">
                            <button
                              type="button"
                              onClick={() => handleToggleOptional(sub)}
                              className={`text-[10px] font-bold px-2 py-0.5 rounded uppercase cursor-pointer ${
                                isOpt
                                  ? 'bg-amber-100 text-amber-800 border border-amber-300'
                                  : 'bg-blue-50 text-blue-800 border border-blue-200'
                              }`}
                            >
                              {isOpt ? 'Optional' : sub.subjectType === 'group' ? 'Group' : 'Compulsory'}
                            </button>
                          </td>
                          <td className="py-2.5 px-3 text-right">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => handleStartEditAssigned(sub)}
                                className="p-1.5 text-blue-600 hover:bg-blue-50 rounded cursor-pointer"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleUnassignFromClass(sub.id, sub.nameEn)}
                                className="p-1.5 text-red-600 hover:bg-red-50 rounded cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                    {assignedClassSubjects.length === 0 && (
                      <tr>
                        <td colSpan={6} className="py-8 text-center text-gray-400">
                          {selectedClassId
                            ? 'No subjects assigned for this scope yet.'
                            : 'Select a Class and filters to view assigned subjects.'}
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          {/* Enrolled Students & Per-Student Optional Subject Selection */}
          <div className="bg-white rounded-xl border border-gray-200 shadow-2xs overflow-hidden">
            <div className="p-3 bg-gray-50 border-b border-gray-200 flex items-center justify-between">
              <span className="text-xs font-bold uppercase text-gray-700 flex items-center gap-1.5">
                <Users className="w-4 h-4 text-indigo-600" />
                Enrolled Students & Assigned Subjects ({enrolledStudentsInScope.length})
              </span>
              <span className="text-[11px] text-gray-500">
                Session: {currentScope.academicYear || 'Not Selected'}
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-gray-100 text-gray-600 uppercase font-semibold">
                  <tr>
                    <th className="py-2.5 px-3 w-20">Roll</th>
                    <th className="py-2.5 px-3 w-52">Student Name</th>
                    <th className="py-2.5 px-3">Assigned Subjects</th>
                    <th className="py-2.5 px-3 w-72">Optional Choice (Per Student)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {enrolledStudentsInScope.map(stu => {
                    const studentOptIds: string[] = Array.isArray((stu as any).optionalSubjectIds)
                      ? (stu as any).optionalSubjectIds
                      : stu.optionalSubjectId
                      ? [stu.optionalSubjectId]
                      : [];

                    const scopedStudentOptSubjects = studentOptIds
                      .map(id => subjectById.get(id))
                      .filter(
                        (s): s is Subject =>
                          Boolean(
                            s &&
                              isOptionalSubject(s) &&
                              assignedClassSubjects.some(as => as.id === s.id)
                          )
                      );

                    const dedupMap = new Map<string, Subject>();
                    for (const sub of [...scopeCoreSubjects, ...scopedStudentOptSubjects]) {
                      const dedupKey = `${(sub.code || '').trim().toLowerCase()}__${(sub.nameEn || '')
                        .trim()
                        .toLowerCase()}__${isOptionalSubject(sub) ? 'opt' : 'core'}`;
                      if (!dedupMap.has(dedupKey)) {
                        dedupMap.set(dedupKey, sub);
                      }
                    }

                    const displayedSubjects = Array.from(dedupMap.values()).sort(
                      (a, b) => Number(a.serialOrder ?? 9999) - Number(b.serialOrder ?? 9999)
                    );

                    return (
                      <tr key={stu.id} className="hover:bg-gray-50">
                        <td className="py-2.5 px-3 font-mono font-bold text-gray-800">
                          #{stu.rollNo || '-'}
                        </td>
                        <td className="py-2.5 px-3 font-bold text-gray-900">
                          {stu.nameEn || (stu as any).name || stu.id}
                        </td>
                        <td className="py-2.5 px-3">
                          {displayedSubjects.length > 0 ? (
                            <div className="flex flex-wrap gap-1.5">
                              {displayedSubjects.map(sub => {
                                const isOpt = isOptionalSubject(sub);
                                return (
                                  <span
                                    key={sub.id}
                                    className={`text-[10px] font-bold px-2 py-0.5 rounded border ${
                                      isOpt
                                        ? 'bg-amber-50 text-amber-800 border-amber-200'
                                        : 'bg-indigo-50 text-indigo-800 border-indigo-200'
                                    }`}
                                  >
                                    {sub.nameEn}
                                    {isOpt ? ' (Optional)' : ''}
                                  </span>
                                );
                              })}
                            </div>
                          ) : (
                            <span className="text-gray-400">No subjects assigned</span>
                          )}
                        </td>
                        <td className="py-2.5 px-3">
                          {scopeOptionalSubjects.length > 0 ? (
                            <div className="flex flex-wrap gap-1.5">
                              {scopeOptionalSubjects.map(optSub => {
                                const active = studentOptIds.includes(optSub.id);
                                return (
                                  <button
                                    key={optSub.id}
                                    type="button"
                                    onClick={() => handleToggleStudentOptionalSubject(stu.id, optSub.id)}
                                    className={`text-[10px] font-bold px-2 py-1 rounded border cursor-pointer ${
                                      active
                                        ? 'bg-amber-500 text-white border-amber-600'
                                        : 'bg-white text-gray-700 border-gray-300 hover:bg-amber-50'
                                    }`}
                                  >
                                    {active ? '✓ ' : '+ '}
                                    {optSub.nameEn}
                                  </button>
                                );
                              })}
                            </div>
                          ) : (
                            <span className="text-gray-400">No optional pool in scope</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                  {enrolledStudentsInScope.length === 0 && (
                    <tr>
                      <td colSpan={4} className="py-6 text-center text-gray-400">
                        No enrolled students found for the selected Class, Session, Section, Shift, and Group.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
