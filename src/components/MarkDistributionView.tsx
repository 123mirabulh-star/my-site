import React, { useEffect, useMemo, useState } from 'react';
import {
  Sliders,
  AlertTriangle,
  Plus,
  Trash2,
  Save,
  CheckCircle2,
  Search,
  Layers
} from 'lucide-react';
import {
  AppDatabase,
  logAuditAction,
  isClassMatch,
  getGroupsForClass,
  getSectionsForClass,
  classSupportsGroups,
  buildMarkDistributionKey,
  getEffectiveSubjectForScope
} from '../services/storage';
import { AssessmentComponent, ComponentTypeCode, Subject } from '../types';

interface MarkDistributionViewProps {
  db: AppDatabase;
  onUpdateDb: (updated: AppDatabase) => void;
}

interface DistributionScope {
  classId: string;
  examId: string;
  academicYear: string;
  sectionId: string;
  shift: string;
  group: string;
}

const normalizeToken = (val?: string): string => {
  const v = (val || '').trim();
  if (
    !v ||
    v.toLowerCase() === 'all' ||
    v.toLowerCase() === 'general' ||
    v.toLowerCase() === 'none'
  ) {
    return '';
  }
  return v;
};

const isOptionalSub = (sub: Subject): boolean =>
  Boolean((sub as any).isOptional || sub.subjectType === 'optional');

const getSubjectDedupKey = (sub: Subject): string => {
  const code = String(sub.code || '').trim().toLowerCase();
  const name = String(sub.nameEn || '').trim().toLowerCase();
  const opt = isOptionalSub(sub) ? 'opt' : 'core';
  return `${code}__${name}__${opt}`;
};

export const MarkDistributionView: React.FC<MarkDistributionViewProps> = ({
  db,
  onUpdateDb
}) => {
  const classesList = Array.isArray(db.classes) ? db.classes : [];
  const groupsList = Array.isArray(db.groups) ? db.groups : [];
  const shiftsList = Array.isArray(db.shifts) ? db.shifts : [];
  const academicYearsList = Array.isArray(db.academicYears) ? db.academicYears : [];

  const [selectedClassId, setSelectedClassId] = useState<string>('');
  const [selectedExamId, setSelectedExamId] = useState<string>('');
  const [selectedSession, setSelectedSession] = useState<string>(
    db.schoolSettings?.currentAcademicYear || academicYearsList[0]?.year || ''
  );
  const [selectedSectionId, setSelectedSectionId] = useState<string>('');
  const [selectedShift, setSelectedShift] = useState<string>('');
  const [selectedGroup, setSelectedGroup] = useState<string>('');
  const [subjectSearch, setSubjectSearch] = useState<string>('');

  useEffect(() => {
    if (selectedClassId && !classesList.some(c => c.id === selectedClassId)) {
      setSelectedClassId('');
    }
  }, [classesList, selectedClassId]);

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
    return (
      classSupportsGroups(selectedClassObj) ||
      availableGroups.length > 0 ||
      is9_10_or_college
    );
  }, [selectedClassObj, availableGroups]);

  useEffect(() => {
    if (!classHasGroups) setSelectedGroup('');
  }, [classHasGroups]);

  const shiftOptions = useMemo(() => {
    const names = new Set<string>(['Morning', 'Day']);
    for (const s of shiftsList) {
      if (s?.name) names.add(s.name);
    }
    return Array.from(names);
  }, [shiftsList]);

  const availableExams = useMemo(() => {
    const fromExaminations = Array.isArray(db.examinations) ? db.examinations : [];
    const fromExamsProp = Array.isArray((db as any).exams) ? (db as any).exams : [];
    const fromRoutines = Array.isArray(db.examRoutines)
      ? db.examRoutines.map(r => ({
          id: r.id,
          name: r.exam_name || r.examName || 'Exam',
          academicYear: r.session,
          classId: ''
        }))
      : [];

    const map = new Map<
      string,
      { id: string; name: string; academicYear?: string; classId?: string }
    >();
    for (const item of [...fromExaminations, ...fromExamsProp, ...fromRoutines]) {
      if (item && item.id && !map.has(item.id)) {
        map.set(item.id, {
          id: item.id,
          name: item.name || 'Exam',
          academicYear: item.academicYear,
          classId: item.classId
        });
      }
    }

    return Array.from(map.values()).filter(ex => {
      if (
        !ex.classId ||
        ex.classId.toLowerCase() === 'all' ||
        ex.classId.toLowerCase() === 'all classes'
      ) {
        return true;
      }
      if (!selectedClassId) return true;
      return isClassMatch(ex.classId, selectedClassId);
    });
  }, [db.examinations, (db as any).exams, db.examRoutines, selectedClassId]);

  useEffect(() => {
    if (selectedExamId && !availableExams.some(ex => ex.id === selectedExamId)) {
      setSelectedExamId('');
    }
  }, [availableExams, selectedExamId]);

  const scope: DistributionScope = {
    classId: selectedClassId,
    examId: selectedExamId,
    academicYear: selectedSession,
    sectionId: selectedSectionId,
    shift: selectedShift,
    group: classHasGroups ? selectedGroup : ''
  };

  const scopedSubjects = useMemo(() => {
    if (!scope.classId) return [];
    const allSubjects = Array.isArray(db.subjects) ? db.subjects : [];
    const assignments = Array.isArray(db.subjectAssignments) ? db.subjectAssignments : [];

    const targetExam = normalizeToken(scope.examId).toLowerCase();
    const targetYear = normalizeToken(scope.academicYear).toLowerCase();
    const targetSection = normalizeToken(scope.sectionId).toLowerCase();
    const targetShift = normalizeToken(scope.shift).toLowerCase();
    const targetGroup = normalizeToken(scope.group).toLowerCase();

    const matchesAssignmentScope = (asg: any, requireExam: boolean): boolean => {
      if (!asg) return false;
      if (asg.classId && !isClassMatch(asg.classId, scope.classId)) return false;

      const asgExam = normalizeToken(asg.examId).toLowerCase();
      if (requireExam && targetExam && asgExam !== targetExam) return false;
      if (!requireExam && !targetExam && asgExam) return false;

      const asgYear = normalizeToken(asg.academicYear).toLowerCase();
      if (targetYear && asgYear && asgYear !== targetYear) return false;

      const asgSection = normalizeToken(asg.sectionId).toLowerCase();
      if (targetSection && asgSection && asgSection !== targetSection) return false;

      const asgShift = normalizeToken(asg.shift).toLowerCase();
      if (targetShift && asgShift && asgShift !== targetShift) return false;

      const asgGroup = normalizeToken(asg.group).toLowerCase();
      if (classHasGroups && targetGroup && asgGroup !== targetGroup) {
        return false;
      }

      return true;
    };

    const collectAssignmentIds = (requireExam: boolean): Set<string> => {
      const ids = new Set<string>();
      for (const asg of assignments) {
        if (!matchesAssignmentScope(asg, requireExam)) continue;
        (asg.subjectIds || []).forEach((id: string) => ids.add(id));
        const optIds = (asg as any).optionalSubjectIds;
        if (Array.isArray(optIds)) optIds.forEach((id: string) => ids.add(id));
      }
      return ids;
    };

    let candidates: Subject[] = [];

    if (targetExam) {
      const strictExamIds = collectAssignmentIds(true);
      const examTaggedSubjects = allSubjects.filter(sub => {
        if (!sub || sub.active === false) return false;
        if (!isClassMatch(sub.classId, scope.classId)) return false;
        if (normalizeToken((sub as any).examId).toLowerCase() !== targetExam) return false;
        if (
          classHasGroups &&
          targetGroup &&
          normalizeToken(sub.group).toLowerCase() !== targetGroup
        ) {
          return false;
        }
        return true;
      });

      const assignedSubjects = allSubjects.filter(s => {
        if (!s || s.active === false || !strictExamIds.has(s.id)) return false;
        if (
          classHasGroups &&
          targetGroup &&
          normalizeToken(s.group).toLowerCase() !== targetGroup
        ) {
          return false;
        }
        return true;
      });

      candidates = [...assignedSubjects, ...examTaggedSubjects];
    } else {
      const unassignedScopeIds = collectAssignmentIds(false);
      candidates =
        unassignedScopeIds.size > 0
          ? allSubjects.filter(s => {
              if (!s || s.active === false) return false;
              if (!unassignedScopeIds.has(s.id)) return false;
              if (normalizeToken((s as any).examId)) return false;
              if (
                classHasGroups &&
                targetGroup &&
                normalizeToken(s.group).toLowerCase() !== targetGroup
              ) {
                return false;
              }
              return true;
            })
          : [];
    }

    const scoreSubjectScope = (sub: Subject): number => {
      let score = 0;
      const subExam = normalizeToken((sub as any).examId).toLowerCase();
      const subYear = normalizeToken((sub as any).academicYear).toLowerCase();
      const subSection = normalizeToken((sub as any).sectionId).toLowerCase();
      const subShift = normalizeToken((sub as any).shift).toLowerCase();
      const subGroup = normalizeToken(sub.group).toLowerCase();

      if (targetExam && subExam === targetExam) score += 8;
      if (targetYear && subYear === targetYear) score += 4;
      if (targetSection && subSection === targetSection) score += 2;
      if (targetShift && subShift === targetShift) score += 2;
      if (targetGroup && subGroup === targetGroup) score += 8;
      return score;
    };

    const dedupByKey = new Map<string, { sub: Subject; score: number }>();

    for (const sub of candidates) {
      if (!sub || !sub.id || sub.active === false) continue;
      const subGroup = normalizeToken(sub.group).toLowerCase();
      if (classHasGroups && targetGroup && subGroup !== targetGroup) {
        continue;
      }

      const key = getSubjectDedupKey(sub);
      const score = scoreSubjectScope(sub);
      const prev = dedupByKey.get(key);

      if (!prev || score > prev.score) {
        dedupByKey.set(key, { sub, score });
      }
    }

    return Array.from(dedupByKey.values())
      .map(entry => entry.sub)
      .sort((a, b) => {
        const oa = Number(a.serialOrder ?? 9999);
        const ob = Number(b.serialOrder ?? 9999);
        if (oa !== ob) return oa - ob;
        return String(a.code || a.nameEn || '').localeCompare(String(b.code || b.nameEn || ''));
      });
  }, [
    db.subjects,
    db.subjectAssignments,
    scope.classId,
    scope.examId,
    scope.academicYear,
    scope.sectionId,
    scope.shift,
    scope.group,
    classHasGroups
  ]);

  const effectiveSubjects = useMemo(() => {
    if (!scope.classId) return [];
    const targetGroup = normalizeToken(scope.group).toLowerCase();
    return scopedSubjects
      .map(sub =>
        getEffectiveSubjectForScope(
          db,
          sub,
          scope.classId,
          scope.examId,
          sub.group,
          scope.academicYear,
          scope.sectionId,
          scope.shift
        )
      )
      .filter(sub => {
        if (!classHasGroups || !targetGroup) return true;
        return normalizeToken(sub.group).toLowerCase() === targetGroup;
      });
  }, [
    db,
    scopedSubjects,
    scope.classId,
    scope.examId,
    scope.academicYear,
    scope.sectionId,
    scope.shift,
    scope.group,
    classHasGroups
  ]);

  const filteredSubjects = useMemo(() => {
    const q = subjectSearch.trim().toLowerCase();
    if (!q) return effectiveSubjects;
    return effectiveSubjects.filter(
      s =>
        (s.nameEn || '').toLowerCase().includes(q) ||
        (s.code || '').toLowerCase().includes(q) ||
        (s.group || '').toLowerCase().includes(q)
    );
  }, [effectiveSubjects, subjectSearch]);

  const [selectedSubjectId, setSelectedSubjectId] = useState<string>(
    effectiveSubjects[0]?.id || ''
  );

  useEffect(() => {
    if (effectiveSubjects.length > 0) {
      if (!effectiveSubjects.some(s => s.id === selectedSubjectId)) {
        setSelectedSubjectId(effectiveSubjects[0].id);
      }
    } else {
      setSelectedSubjectId('');
    }
  }, [effectiveSubjects, selectedSubjectId]);

  const currentSubject = useMemo(
    () => effectiveSubjects.find(s => s.id === selectedSubjectId) || null,
    [effectiveSubjects, selectedSubjectId]
  );

  const [components, setComponents] = useState<AssessmentComponent[]>([]);
  const [subjectFullMarks, setSubjectFullMarks] = useState<number>(100);
  const [subjectPassMarks, setSubjectPassMarks] = useState<number>(33);
  const [savedSuccess, setSavedSuccess] = useState(false);

  useEffect(() => {
    if (currentSubject) {
      setComponents(
        Array.isArray(currentSubject.components)
          ? JSON.parse(JSON.stringify(currentSubject.components))
          : []
      );
      setSubjectFullMarks(currentSubject.fullMarks ?? 100);
      setSubjectPassMarks(currentSubject.passMarks ?? 33);
    } else {
      setComponents([]);
      setSubjectFullMarks(100);
      setSubjectPassMarks(33);
    }
    setSavedSuccess(false);
  }, [currentSubject]);

  const handleAddComponent = () => {
    const newCmp: AssessmentComponent = {
      id: `cmp-dist-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      name: 'Class Test / CA',
      code: 'CT',
      maxMarks: 20,
      passMarks: 7,
      weight: 1.0,
      contributesToFinal: true,
      ordering: components.length + 1
    };
    setComponents(prev => [...prev, newCmp]);
  };

  const handleRemoveComponent = (id: string) => {
    setComponents(prev => prev.filter(c => c.id !== id));
  };

  const applyPreset = (presetType: 'standard_100' | 'science_100' | 'split_50_50') => {
    if (presetType === 'standard_100') {
      setSubjectFullMarks(100);
      setSubjectPassMarks(33);
      setComponents([
        {
          id: `cmp-cq-${Date.now()}`,
          name: 'Creative/CQ',
          code: 'CQ',
          maxMarks: 70,
          passMarks: 23,
          weight: 1,
          contributesToFinal: true,
          ordering: 1
        },
        {
          id: `cmp-mcq-${Date.now()}`,
          name: 'MCQ',
          code: 'MCQ',
          maxMarks: 30,
          passMarks: 10,
          weight: 1,
          contributesToFinal: true,
          ordering: 2
        }
      ]);
    } else if (presetType === 'science_100') {
      setSubjectFullMarks(100);
      setSubjectPassMarks(33);
      setComponents([
        {
          id: `cmp-cq-${Date.now()}`,
          name: 'Written/CQ',
          code: 'CQ',
          maxMarks: 50,
          passMarks: 17,
          weight: 1,
          contributesToFinal: true,
          ordering: 1
        },
        {
          id: `cmp-mcq-${Date.now()}`,
          name: 'MCQ',
          code: 'MCQ',
          maxMarks: 25,
          passMarks: 8,
          weight: 1,
          contributesToFinal: true,
          ordering: 2
        },
        {
          id: `cmp-pr-${Date.now()}`,
          name: 'Practical',
          code: 'PR',
          maxMarks: 25,
          passMarks: 8,
          weight: 1,
          contributesToFinal: true,
          ordering: 3
        }
      ]);
    } else {
      setSubjectFullMarks(100);
      setSubjectPassMarks(33);
      setComponents([
        {
          id: `cmp-p1-${Date.now()}`,
          name: 'Paper 1',
          code: 'CQ',
          maxMarks: 50,
          passMarks: 17,
          weight: 1,
          contributesToFinal: true,
          ordering: 1
        },
        {
          id: `cmp-p2-${Date.now()}`,
          name: 'Paper 2',
          code: 'CQ',
          maxMarks: 50,
          passMarks: 17,
          weight: 1,
          contributesToFinal: true,
          ordering: 2
        }
      ]);
    }
  };

  const currentTotal = components.reduce(
    (sum, c) => sum + (c.contributesToFinal ? Number(c.maxMarks || 0) : 0),
    0
  );
  const isValid = currentTotal === Number(subjectFullMarks);

  const handleSaveDistribution = () => {
    if (!currentSubject) return;

    if (!isValid) {
      if (
        !confirm(
          `Component total (${currentTotal}) does not match Full Marks (${subjectFullMarks}). Update Full Marks to ${currentTotal}?`
        )
      ) {
        return;
      }
    }

    const finalFullMarks = isValid ? subjectFullMarks : currentTotal;
    const effectiveGroup = normalizeToken(scope.group) || currentSubject.group;
    const distKey = buildMarkDistributionKey(
      scope.classId,
      currentSubject.id,
      scope.examId,
      effectiveGroup,
      scope.academicYear,
      scope.sectionId,
      scope.shift
    );

    const nextDistributions = {
      ...(db.subjectMarkDistributions || {}),
      [distKey]: {
        id: distKey,
        classId: scope.classId,
        subjectId: currentSubject.id,
        examId: normalizeToken(scope.examId) || undefined,
        academicYear: normalizeToken(scope.academicYear) || undefined,
        sectionId: normalizeToken(scope.sectionId) || undefined,
        shift: normalizeToken(scope.shift) || undefined,
        group: effectiveGroup || undefined,
        serialOrder: currentSubject.serialOrder,
        fullMarks: finalFullMarks,
        passMarks: subjectPassMarks,
        components: components.map((c, idx) => ({ ...c, ordering: idx + 1 })),
        updatedAt: new Date().toISOString(),
        updatedBy: db.currentUser?.fullName || db.currentUser?.username || 'Administrator'
      }
    };

    const clsName = selectedClassObj?.nameEn || scope.classId;
    const examName = availableExams.find(ex => ex.id === scope.examId)?.name || 'Not Selected';

    let updatedDb: AppDatabase = {
      ...db,
      subjectMarkDistributions: nextDistributions
    };
    updatedDb = logAuditAction(
      updatedDb,
      'UPDATE_MARK_DISTRIBUTION',
      `Updated mark distribution for ${currentSubject.nameEn} (${clsName}, ${examName}, ${
        scope.academicYear || 'Not Selected'
      })`
    );

    onUpdateDb(updatedDb);
    setSavedSuccess(true);
    setTimeout(() => setSavedSuccess(false), 2500);
  };

  return (
    <div className="space-y-5">
      <div className="bg-white p-4 rounded-xl border border-gray-200 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-bold text-gray-900 flex items-center gap-2">
            <Sliders className="w-5 h-5 text-indigo-600" />
            Mark Distribution Management
          </h3>
          <p className="text-xs text-gray-500 mt-0.5">
            Configure component marks per Class, Exam, Session, Section, Shift, and Group. Serial order is managed in Subjects Management.
          </p>
        </div>
      </div>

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
          {availableExams.map(ex => (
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

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-4 bg-white rounded-xl border border-gray-200 shadow-2xs overflow-hidden h-fit">
          <div className="p-3 bg-gray-50 border-b border-gray-200 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-gray-600">
                Subjects ({filteredSubjects.length})
              </span>
              <span className="text-[10px] text-gray-400 font-mono">Serial order active</span>
            </div>
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-gray-400 absolute left-2.5 top-2" />
              <input
                type="text"
                value={subjectSearch}
                onChange={e => setSubjectSearch(e.target.value)}
                placeholder="Search subject or code..."
                className="w-full pl-8 pr-3 py-1.5 text-xs border border-gray-300 rounded-lg bg-white"
              />
            </div>
          </div>

          <div className="divide-y divide-gray-100 max-h-[520px] overflow-y-auto">
            {filteredSubjects.map((sub, idx) => {
              const isSelected = currentSubject?.id === sub.id;
              return (
                <button
                  key={sub.id}
                  type="button"
                  onClick={() => setSelectedSubjectId(sub.id)}
                  className={`w-full text-left px-3.5 py-2.5 text-xs flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                    isSelected
                      ? 'bg-indigo-600 text-white font-bold'
                      : 'text-gray-800 hover:bg-gray-50'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className={`text-[10px] font-mono font-bold w-6 h-6 rounded-md flex items-center justify-center shrink-0 ${
                        isSelected ? 'bg-white/20 text-white' : 'bg-gray-100 text-gray-700'
                      }`}
                    >
                      {sub.serialOrder ?? idx + 1}
                    </span>
                    <div className="min-w-0">
                      <div className="truncate font-bold">{sub.nameEn}</div>
                      <div
                        className={`text-[10px] font-mono ${
                          isSelected ? 'text-indigo-100' : 'text-gray-500'
                        }`}
                      >
                        Code: {sub.code}
                        {sub.group ? ` • ${sub.group}` : ''}
                      </div>
                    </div>
                  </div>
                  <span
                    className={`text-[10px] font-mono px-2 py-0.5 rounded shrink-0 ${
                      isSelected ? 'bg-white/20 text-white' : 'bg-gray-100 text-gray-700'
                    }`}
                  >
                    {sub.fullMarks ?? 100}M
                  </span>
                </button>
              );
            })}
            {filteredSubjects.length === 0 && (
              <div className="py-10 text-center text-xs text-gray-400">
                {selectedClassId
                  ? 'No subjects assigned for the selected exam/scope yet.'
                  : 'Select a Class and filters to view subjects.'}
              </div>
            )}
          </div>
        </div>

        <div className="lg:col-span-8">
          {currentSubject ? (
            <div className="bg-white rounded-xl border border-gray-200 shadow-2xs p-5 space-y-5">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-gray-200 pb-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs bg-indigo-50 text-indigo-700 font-bold px-2 py-0.5 rounded">
                      Code: {currentSubject.code}
                    </span>
                    <h4 className="text-base font-extrabold text-gray-900">
                      {currentSubject.nameEn}
                    </h4>
                    {currentSubject.group && (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-purple-50 text-purple-700 border border-purple-200">
                        {currentSubject.group}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-gray-500 mt-1">
                    Type: {(currentSubject.subjectType || 'compulsory').toUpperCase()} • Serial: #
                    {currentSubject.serialOrder ?? '-'}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => applyPreset('standard_100')}
                    className="text-[11px] bg-gray-50 hover:bg-gray-100 text-gray-800 px-2.5 py-1.5 rounded-lg border border-gray-300 font-semibold cursor-pointer"
                  >
                    CQ 70 + MCQ 30
                  </button>
                  <button
                    type="button"
                    onClick={() => applyPreset('science_100')}
                    className="text-[11px] bg-gray-50 hover:bg-gray-100 text-gray-800 px-2.5 py-1.5 rounded-lg border border-gray-300 font-semibold cursor-pointer"
                  >
                    CQ 50 + MCQ 25 + PR 25
                  </button>
                  <button
                    type="button"
                    onClick={() => applyPreset('split_50_50')}
                    className="text-[11px] bg-gray-50 hover:bg-gray-100 text-gray-800 px-2.5 py-1.5 rounded-lg border border-gray-300 font-semibold cursor-pointer"
                  >
                    P1 50 + P2 50
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 bg-gray-50 p-4 rounded-xl border border-gray-200">
                <div>
                  <label className="block text-[11px] font-bold uppercase text-gray-600 mb-1">
                    Target Full Marks
                  </label>
                  <input
                    type="number"
                    value={subjectFullMarks}
                    onChange={e => setSubjectFullMarks(Number(e.target.value))}
                    className="w-full bg-white border border-gray-300 rounded-lg px-3 py-2 text-sm font-bold text-indigo-900"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold uppercase text-gray-600 mb-1">
                    Pass Marks
                  </label>
                  <input
                    type="number"
                    value={subjectPassMarks}
                    onChange={e => setSubjectPassMarks(Number(e.target.value))}
                    className="w-full bg-white border border-gray-300 rounded-lg px-3 py-2 text-sm font-bold text-gray-800"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold uppercase text-gray-600 mb-1">
                    Active Components Total
                  </label>
                  <div
                    className={`px-3 py-2 rounded-lg font-bold text-sm border flex items-center justify-between ${
                      isValid
                        ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                        : 'bg-red-50 text-red-800 border-red-300'
                    }`}
                  >
                    <span>{currentTotal}</span>
                    <span className="text-[11px] font-semibold">
                      {isValid ? 'Matched' : 'Mismatch'}
                    </span>
                  </div>
                </div>
              </div>

              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h5 className="text-xs font-bold uppercase text-gray-700 tracking-wider">
                    Assessment Components
                  </h5>
                  <button
                    type="button"
                    onClick={handleAddComponent}
                    className="bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-bold px-3 py-1.5 rounded-lg text-xs flex items-center gap-1.5 border border-indigo-200 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add Component
                  </button>
                </div>

                <div className="overflow-x-auto border border-gray-200 rounded-xl">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-gray-100 text-gray-600 uppercase font-semibold">
                      <tr>
                        <th className="py-2.5 px-3">Component Name</th>
                        <th className="py-2.5 px-3 w-36">Type</th>
                        <th className="py-2.5 px-3 text-center w-24">Max</th>
                        <th className="py-2.5 px-3 text-center w-24">Pass</th>
                        <th className="py-2.5 px-3 text-center w-24">Final?</th>
                        <th className="py-2.5 px-3 text-right w-16">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                      {components.map((cmp, idx) => (
                        <tr key={cmp.id} className="hover:bg-gray-50">
                          <td className="py-2 px-3">
                            <input
                              type="text"
                              value={cmp.name}
                              onChange={e => {
                                const copy = [...components];
                                copy[idx].name = e.target.value;
                                setComponents(copy);
                              }}
                              className="w-full border border-gray-300 rounded-lg px-2.5 py-1.5 text-xs"
                            />
                          </td>
                          <td className="py-2 px-3">
                            <select
                              value={cmp.code}
                              onChange={e => {
                                const copy = [...components];
                                copy[idx].code = e.target.value as ComponentTypeCode;
                                setComponents(copy);
                              }}
                              className="w-full border border-gray-300 rounded-lg px-2 py-1.5 text-xs font-mono font-bold bg-white"
                            >
                              <option value="CQ">CQ</option>
                              <option value="MCQ">MCQ</option>
                              <option value="PR">PR</option>
                              <option value="CT">CT</option>
                              <option value="OR">OR</option>
                              <option value="AS">AS</option>
                            </select>
                          </td>
                          <td className="py-2 px-3 text-center">
                            <input
                              type="number"
                              min="0"
                              value={cmp.maxMarks}
                              onChange={e => {
                                const copy = [...components];
                                copy[idx].maxMarks = Number(e.target.value);
                                setComponents(copy);
                              }}
                              className="w-16 border border-gray-300 rounded-lg px-2 py-1.5 text-center font-bold text-gray-900"
                            />
                          </td>
                          <td className="py-2 px-3 text-center">
                            <input
                              type="number"
                              min="0"
                              value={cmp.passMarks}
                              onChange={e => {
                                const copy = [...components];
                                copy[idx].passMarks = Number(e.target.value);
                                setComponents(copy);
                              }}
                              className="w-16 border border-gray-300 rounded-lg px-2 py-1.5 text-center font-semibold text-gray-700"
                            />
                          </td>
                          <td className="py-2 px-3 text-center">
                            <input
                              type="checkbox"
                              checked={cmp.contributesToFinal}
                              onChange={e => {
                                const copy = [...components];
                                copy[idx].contributesToFinal = e.target.checked;
                                setComponents(copy);
                              }}
                              className="w-4 h-4 text-indigo-600 rounded cursor-pointer"
                            />
                          </td>
                          <td className="py-2 px-3 text-right">
                            <button
                              type="button"
                              onClick={() => handleRemoveComponent(cmp.id)}
                              className="p-1.5 text-red-600 hover:bg-red-50 rounded cursor-pointer"
                              title="Remove component"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      ))}
                      {components.length === 0 && (
                        <tr>
                          <td colSpan={6} className="py-6 text-center text-gray-400">
                            No components added. Click "Add Component" or apply a preset.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-4 border-t border-gray-200">
                <div className="space-y-1">
                  {savedSuccess && (
                    <span className="text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-300 px-3 py-1.5 rounded-lg inline-flex items-center gap-1.5">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                      Mark distribution saved for selected scope.
                    </span>
                  )}
                  {!isValid && (
                    <span className="text-xs font-semibold text-red-700 bg-red-50 border border-red-200 px-3 py-1.5 rounded-lg inline-flex items-center gap-1.5">
                      <AlertTriangle className="w-4 h-4 text-red-600" />
                      Component sum ({currentTotal}) does not match target full marks ({subjectFullMarks}).
                    </span>
                  )}
                </div>

                <button
                  type="button"
                  onClick={handleSaveDistribution}
                  className="bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold px-5 py-2.5 rounded-lg shadow-2xs flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Save className="w-4 h-4" />
                  Save Distribution
                </button>
              </div>
            </div>
          ) : (
            <div className="bg-white rounded-xl border border-gray-200 p-10 text-center text-xs text-gray-400">
              Select a subject from the left list to configure its mark distribution.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
