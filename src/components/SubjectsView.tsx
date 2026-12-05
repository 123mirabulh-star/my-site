import React, { useState, useMemo } from 'react';
import {
  BookOpen,
  Plus,
  Edit,
  Trash2,
  CheckCircle,
  XCircle,
  Search,
  Filter,
  Layers,
  Save,
  X,
  Sliders,
  Check,
  FileSpreadsheet,
  Upload,
  Download,
  AlertCircle,
  CheckCircle2,
  AlertTriangle,
  Users,
  UserCheck,
  CheckSquare,
  Square,
  ArrowRight,
  Info,
  RefreshCw,
  FolderPlus,
  Tag
} from 'lucide-react';
import { Subject, AssessmentComponent, ComponentTypeCode, SubjectAssignment, Student } from '../types';
import {
  AppDatabase,
  logAuditAction,
  classSupportsGroups,
  getGroupsForClass,
  getAssignedSubjectsForClassGroup,
  getAssignedSubjectsForStudent,
  isSubjectAssignedToStudent,
  saveSubjectAssignment,
  assignSubjectsToStudent
} from '../services/storage';
import { downloadCsv } from '../utils/downloadHelper';

interface SubjectsViewProps {
  db: AppDatabase;
  onUpdateDb: (updated: AppDatabase) => void;
  onNavigateToMarkDistribution: () => void;
}

type SubjectTab = 'catalog' | 'class_group' | 'individual';

export const SubjectsView: React.FC<SubjectsViewProps> = ({
  db,
  onUpdateDb,
  onNavigateToMarkDistribution
}) => {
  // Navigation Tabs
  const [activeTab, setActiveTab] = useState<SubjectTab>('class_group');

  // Shared Notifications / Messages
  const [bannerMsg, setBannerMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const showSuccessBanner = (msg: string) => {
    setBannerMsg(msg);
    setTimeout(() => setBannerMsg(''), 4000);
  };

  // =========================================================================
  // TAB 1: SUBJECT CATALOG STATE & HANDLERS
  // =========================================================================
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedClassId, setSelectedClassId] = useState<string>('all');
  const [editingSubject, setEditingSubject] = useState<Subject | null>(null);
  const [isCreating, setIsCreating] = useState(false);
  const [deleteSubjectTarget, setDeleteSubjectTarget] = useState<Subject | null>(null);

  // Bulk Excel/CSV Import state
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [parsedImportSubjects, setParsedImportSubjects] = useState<Partial<Subject>[]>([]);
  const [importError, setImportError] = useState('');
  const [importSuccess, setImportSuccess] = useState('');

  const handleDownloadSubjectTemplateCsv = () => {
    const headers = [
      'Subject Code',
      'Subject Name',
      'Class Name',
      'Subject Type (compulsory/elective)',
      'Group (Optional: Science/Humanities/Business Studies/General)',
      'Full Marks',
      'Pass Marks',
      'CQ Marks',
      'MCQ Marks',
      'Practical Marks'
    ];
    const sampleRows = [
      ['101', 'Bangla 1st Paper', 'Class 6', 'compulsory', 'General', '100', '33', '70', '30', '0'],
      ['102', 'Bangla 2nd Paper', 'Class 6', 'compulsory', 'General', '100', '33', '70', '30', '0'],
      ['107', 'English 1st Paper', 'Class 6', 'compulsory', 'General', '100', '33', '100', '0', '0'],
      ['109', 'Mathematics', 'Class 6', 'compulsory', 'General', '100', '33', '70', '30', '0'],
      ['127', 'General Science', 'Class 6', 'compulsory', 'General', '100', '33', '50', '25', '25'],
      ['136', 'Physics', 'Class 10', 'compulsory', 'Science', '100', '33', '50', '25', '25'],
      ['137', 'Chemistry', 'Class 10', 'compulsory', 'Science', '100', '33', '50', '25', '25'],
      ['138', 'Biology', 'Class 10', 'compulsory', 'Science', '100', '33', '50', '25', '25'],
      ['126', 'Higher Mathematics', 'Class 10', 'elective', 'Science', '100', '33', '50', '25', '25']
    ];
    downloadCsv('Subject_Import_Template', headers, sampleRows);
  };

  const handleParseSubjectCsv = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setImportError('');
    setImportSuccess('');

    const reader = new FileReader();
    reader.onload = evt => {
      const text = (evt.target?.result as string) || '';
      const lines = text.split(/\r?\n/).filter(line => line.trim().length > 0);
      if (lines.length < 2) {
        setImportError('File must contain a header row and at least one subject data row.');
        return;
      }

      const rows: Partial<Subject>[] = [];
      for (let i = 1; i < lines.length; i++) {
        const parts = lines[i].split(',').map(p => p.trim().replace(/^"|"$/g, ''));
        if (parts.length >= 2 && parts[1]) {
          const code = parts[0] || `${Math.floor(100 + Math.random() * 900)}`;
          const nameEn = parts[1];
          const className = parts[2] || '';
          const subType = (parts[3]?.toLowerCase() === 'elective' ? 'elective' : 'compulsory') as 'compulsory' | 'elective';
          const groupName = parts[4] || '';
          const fullMarks = parseInt(parts[5]) || 100;
          const passMarks = parseInt(parts[6]) || Math.round(fullMarks * 0.33);
          const cqMarks = parseInt(parts[7]) || (fullMarks >= 100 ? 70 : fullMarks);
          const mcqMarks = parseInt(parts[8]) || (fullMarks >= 100 ? 30 : 0);
          const prMarks = parseInt(parts[9]) || 0;

          const matchedClass = db.classes.find(
            c => c.nameEn.toLowerCase() === className.toLowerCase() ||
                 c.nameEn.toLowerCase().includes(className.toLowerCase())
          ) || db.classes[0];

          const components: AssessmentComponent[] = [];
          if (cqMarks > 0) {
            components.push({
              id: `cmp-cq-${Date.now()}-${i}`,
              name: 'Creative/CQ',
              code: 'CQ',
              maxMarks: cqMarks,
              passMarks: Math.round(cqMarks * 0.33),
              weight: 1,
              contributesToFinal: true,
              ordering: 1
            });
          }
          if (mcqMarks > 0) {
            components.push({
              id: `cmp-mcq-${Date.now()}-${i}`,
              name: 'MCQ',
              code: 'MCQ',
              maxMarks: mcqMarks,
              passMarks: Math.round(mcqMarks * 0.33),
              weight: 1,
              contributesToFinal: true,
              ordering: 2
            });
          }
          if (prMarks > 0) {
            components.push({
              id: `cmp-pr-${Date.now()}-${i}`,
              name: 'Practical',
              code: 'PR',
              maxMarks: prMarks,
              passMarks: Math.round(prMarks * 0.33),
              weight: 1,
              contributesToFinal: true,
              ordering: 3
            });
          }

          rows.push({
            code,
            nameEn,
            classId: matchedClass?.id || 'c6',
            group: groupName || undefined,
            subjectType: subType,
            fullMarks,
            passMarks,
            active: true,
            components
          });
        }
      }

      setParsedImportSubjects(rows);
    };

    reader.readAsText(file);
  };

  const handleConfirmSubjectImport = () => {
    if (parsedImportSubjects.length === 0) return;

    const newSubjects: Subject[] = parsedImportSubjects.map((r, i) => ({
      id: `sub-${Date.now()}-${i}`,
      code: r.code || `${100 + i}`,
      nameEn: r.nameEn || 'Subject',
      classId: r.classId || db.classes[0]?.id || 'c6',
      group: r.group,
      subjectType: r.subjectType || 'compulsory',
      fullMarks: r.fullMarks || 100,
      passMarks: r.passMarks || 33,
      active: true,
      teacherName: '',
      components: r.components || []
    }));

    const updatedDb = logAuditAction(
      {
        ...db,
        subjects: [...db.subjects, ...newSubjects]
      },
      'BULK_SUBJECT_IMPORT',
      `Imported ${newSubjects.length} subjects via Excel/CSV file upload.`
    );

    onUpdateDb(updatedDb);
    setImportSuccess(`Successfully imported ${newSubjects.length} subjects!`);
    setParsedImportSubjects([]);
    setTimeout(() => {
      setIsImportModalOpen(false);
      setImportSuccess('');
    }, 1500);
  };

  const [formData, setFormData] = useState<Subject>({
    id: '',
    code: '',
    nameEn: '',
    classId: db.classes[0]?.id || 'c10',
    group: '',
    subjectType: 'compulsory',
    fullMarks: 100,
    passMarks: 33,
    active: true,
    teacherName: '',
    components: [
      { id: 'cmp-cq', name: 'Creative/CQ', code: 'CQ', maxMarks: 70, passMarks: 23, weight: 1, contributesToFinal: true, ordering: 1 },
      { id: 'cmp-mcq', name: 'MCQ', code: 'MCQ', maxMarks: 30, passMarks: 10, weight: 1, contributesToFinal: true, ordering: 2 }
    ]
  });

  const filteredSubjects = useMemo(() => {
    return db.subjects.filter(sub => {
      const matchesSearch =
        sub.nameEn.toLowerCase().includes(searchTerm.toLowerCase()) ||
        sub.code.includes(searchTerm);
      const matchesClass = selectedClassId === 'all' || sub.classId === selectedClassId;
      return matchesSearch && matchesClass;
    });
  }, [db.subjects, searchTerm, selectedClassId]);

  const handleOpenCreate = () => {
    setIsCreating(true);
    setEditingSubject(null);
    setFormData({
      id: `sub-${Date.now()}`,
      code: `${Math.floor(110 + Math.random() * 80)}`,
      nameEn: '',
      classId: selectedClassId !== 'all' ? selectedClassId : (db.classes[0]?.id || 'c10'),
      group: '',
      subjectType: 'compulsory',
      fullMarks: 100,
      passMarks: 33,
      active: true,
      teacherName: '',
      components: [
        { id: `cmp-${Date.now()}-1`, name: 'Creative/CQ', code: 'CQ', maxMarks: 70, passMarks: 23, weight: 1, contributesToFinal: true, ordering: 1 },
        { id: `cmp-${Date.now()}-2`, name: 'MCQ', code: 'MCQ', maxMarks: 30, passMarks: 10, weight: 1, contributesToFinal: true, ordering: 2 }
      ]
    });
  };

  const handleOpenEdit = (sub: Subject) => {
    setEditingSubject(sub);
    setIsCreating(false);
    setFormData(JSON.parse(JSON.stringify(sub)));
  };

  const handleAddComponentRow = () => {
    const newComponent: AssessmentComponent = {
      id: `cmp-${Date.now()}`,
      name: 'Practical',
      code: 'PR',
      maxMarks: 25,
      passMarks: 8,
      weight: 1,
      contributesToFinal: true,
      ordering: formData.components.length + 1
    };
    setFormData({
      ...formData,
      components: [...formData.components, newComponent]
    });
  };

  const handleRemoveComponentRow = (id: string) => {
    setFormData({
      ...formData,
      components: formData.components.filter(c => c.id !== id)
    });
  };

  const handleSaveSubject = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.nameEn?.trim() || !formData.code?.trim()) {
      alert('Please fill out Subject Name and Subject Code.');
      return;
    }

    const compTotal = formData.components.reduce(
      (sum, c) => sum + (c.contributesToFinal ? Number(c.maxMarks) : 0),
      0
    );
    const finalFullMarks = compTotal > 0 ? compTotal : Number(formData.fullMarks) || 100;
    const finalFormData: Subject = {
      ...formData,
      nameEn: formData.nameEn.trim(),
      code: formData.code.trim(),
      group: formData.group?.trim() || undefined,
      fullMarks: finalFullMarks,
      passMarks: Number(formData.passMarks) || Math.round(finalFullMarks * 0.33)
    };

    let updatedSubjects: Subject[];
    if (isCreating) {
      updatedSubjects = [...db.subjects, finalFormData];
    } else {
      updatedSubjects = db.subjects.map(s => (s.id === finalFormData.id ? finalFormData : s));
    }

    let updatedDb: AppDatabase = {
      ...db,
      subjects: updatedSubjects
    };

    updatedDb = logAuditAction(
      updatedDb,
      isCreating ? 'CREATE_SUBJECT' : 'UPDATE_SUBJECT',
      `${isCreating ? 'Created' : 'Updated'} subject ${finalFormData.nameEn} (Code: ${finalFormData.code}, Full Marks: ${finalFormData.fullMarks})`
    );

    onUpdateDb(updatedDb);
    setIsCreating(false);
    setEditingSubject(null);
    showSuccessBanner(`Subject "${finalFormData.nameEn}" saved successfully.`);
  };

  const handleConfirmDeleteSubject = () => {
    if (!deleteSubjectTarget) return;
    const target = deleteSubjectTarget;

    const remainingSubjects = db.subjects.filter(s => s.id !== target.id);
    const remainingMarks = db.marks.filter(m => m.subjectId !== target.id);

    // Also remove from subjectAssignments and student assignments
    const cleanedAssignments = (db.subjectAssignments || []).map(a => ({
      ...a,
      subjectIds: a.subjectIds.filter(id => id !== target.id)
    }));

    const cleanedStudents = db.students.map(st => {
      let changed = false;
      let newAssigned = st.assignedSubjectIds;
      let newOpt = st.optionalSubjectId;
      if (st.assignedSubjectIds?.includes(target.id)) {
        newAssigned = st.assignedSubjectIds.filter(id => id !== target.id);
        changed = true;
      }
      if (st.optionalSubjectId === target.id) {
        newOpt = undefined;
        changed = true;
      }
      return changed ? { ...st, assignedSubjectIds: newAssigned, optionalSubjectId: newOpt } : st;
    });

    let updatedDb: AppDatabase = {
      ...db,
      subjects: remainingSubjects,
      marks: remainingMarks,
      subjectAssignments: cleanedAssignments,
      students: cleanedStudents
    };

    updatedDb = logAuditAction(
      updatedDb,
      'DELETE_SUBJECT',
      `Deleted subject: ${target.nameEn} (Code: ${target.code}, Class: ${target.classId})`
    );

    onUpdateDb(updatedDb);
    setDeleteSubjectTarget(null);
    showSuccessBanner(`Subject "${target.nameEn}" deleted successfully.`);
  };

  const handleToggleActive = (sub: Subject) => {
    const updated = db.subjects.map(s => (s.id === sub.id ? { ...s, active: !s.active } : s));
    let updatedDb = { ...db, subjects: updated };
    updatedDb = logAuditAction(
      updatedDb,
      'TOGGLE_SUBJECT_STATUS',
      `${sub.active ? 'Deactivated' : 'Activated'} subject ${sub.nameEn} (${sub.code})`
    );
    onUpdateDb(updatedDb);
  };

  // =========================================================================
  // TAB 2: CLASS & GROUP SUBJECT ASSIGNMENT STATE & HANDLERS
  // =========================================================================
  const defaultSession = db.schoolSettings.currentAcademicYear || db.academicYears?.[0]?.year || '2026';
  const [asgSession, setAsgSession] = useState<string>(defaultSession);
  const [asgClassId, setAsgClassId] = useState<string>(db.classes[0]?.id || 'c10');
  const [asgShift, setAsgShift] = useState<string>('all');
  const [asgGroup, setAsgGroup] = useState<string>('Science');

  const selectedAsgClass = useMemo(() => {
    return db.classes.find(c => c.id === asgClassId);
  }, [db.classes, asgClassId]);

  const asgSupportsGroups = useMemo(() => {
    return classSupportsGroups(selectedAsgClass);
  }, [selectedAsgClass]);

  const availableGroupsForAsg = useMemo(() => {
    if (!asgSupportsGroups) return [];
    return getGroupsForClass(selectedAsgClass, db.groups);
  }, [asgSupportsGroups, selectedAsgClass, db.groups]);

  // The effective group key for assignment (empty/General for junior classes)
  const effectiveAsgGroup = asgSupportsGroups ? asgGroup : '';

  // Get existing assignment record if configured
  const currentAssignmentRecord = useMemo(() => {
    const assignments = db.subjectAssignments || [];
    return assignments.find(a => {
      if (a.classId !== asgClassId) return false;
      if (a.academicYear && asgSession && a.academicYear !== asgSession) return false;
      if (asgSupportsGroups) {
        return (a.group || '') === (effectiveAsgGroup || '');
      }
      return !a.group || a.group === '' || a.group === 'General';
    });
  }, [db.subjectAssignments, asgClassId, asgSession, asgSupportsGroups, effectiveAsgGroup]);

  // Selected subject IDs for the assignment form
  const [selectedSubjectIds, setSelectedSubjectIds] = useState<string[]>([]);
  const [lastLoadedKey, setLastLoadedKey] = useState<string>('');

  // Sync selectedSubjectIds when filter changes
  const currentKey = `${asgSession}-${asgClassId}-${effectiveAsgGroup}`;
  if (lastLoadedKey !== currentKey) {
    setLastLoadedKey(currentKey);
    if (currentAssignmentRecord && Array.isArray(currentAssignmentRecord.subjectIds)) {
      setSelectedSubjectIds([...currentAssignmentRecord.subjectIds]);
    } else {
      // Pre-select subjects matching class and group
      const matching = db.subjects.filter(s => {
        if (s.classId !== asgClassId) return false;
        if (!s.active) return false;
        if (asgSupportsGroups && effectiveAsgGroup) {
          return !s.group || s.group === effectiveAsgGroup || s.group === 'General';
        }
        return true;
      });
      setSelectedSubjectIds(matching.map(s => s.id));
    }
  }

  // Candidate subjects available to assign to this class
  const candidateSubjects = useMemo(() => {
    return db.subjects.filter(s => {
      // Show subjects assigned to this class, or general subjects
      return s.classId === asgClassId;
    });
  }, [db.subjects, asgClassId]);

  // Matching enrolled students for this class, group, and session
  const matchingStudents = useMemo(() => {
    return db.students.filter(st => {
      if (st.classId !== asgClassId) return false;
      if (asgSession && st.academicYear && st.academicYear !== asgSession) return false;
      if (asgShift !== 'all' && st.shift && st.shift !== asgShift) return false;
      if (asgSupportsGroups && effectiveAsgGroup) {
        if (st.group && st.group !== effectiveAsgGroup) return false;
      }
      return st.status === 'active';
    });
  }, [db.students, asgClassId, asgSession, asgShift, asgSupportsGroups, effectiveAsgGroup]);

  const handleToggleSubjectSelection = (subId: string) => {
    setSelectedSubjectIds(prev =>
      prev.includes(subId) ? prev.filter(id => id !== subId) : [...prev, subId]
    );
  };

  const handleSelectAllCompulsory = () => {
    const compIds = candidateSubjects
      .filter(s => s.subjectType === 'compulsory')
      .map(s => s.id);
    setSelectedSubjectIds(prev => Array.from(new Set([...prev, ...compIds])));
  };

  const handleSelectAll = () => {
    setSelectedSubjectIds(candidateSubjects.map(s => s.id));
  };

  const handleClearAll = () => {
    setSelectedSubjectIds([]);
  };

  const handleSaveClassGroupAssignment = (applyToStudents: boolean) => {
    if (selectedSubjectIds.length === 0) {
      if (!confirm('No subjects are selected. Do you want to save this assignment with 0 subjects?')) {
        return;
      }
    }

    const assignmentToSave: SubjectAssignment = {
      id: currentAssignmentRecord?.id || `asg-${asgClassId}-${effectiveAsgGroup || 'gen'}-${asgSession}`,
      classId: asgClassId,
      group: effectiveAsgGroup || undefined,
      academicYear: asgSession,
      subjectIds: selectedSubjectIds,
      assignedStudentIds: matchingStudents.map(s => s.id),
      createdAt: currentAssignmentRecord?.createdAt || new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      updatedBy: db.currentUser?.fullName || db.currentUser?.username || 'Administrator'
    };

    const updatedDb = saveSubjectAssignment(db, assignmentToSave, applyToStudents);
    onUpdateDb(updatedDb);

    const groupLabel = asgSupportsGroups && effectiveAsgGroup ? ` (${effectiveAsgGroup})` : '';
    const studentNotice = applyToStudents
      ? ` and synchronized across ${matchingStudents.length} enrolled students`
      : '';
    showSuccessBanner(
      `Saved ${selectedSubjectIds.length} subjects for ${selectedAsgClass?.nameEn}${groupLabel} [${asgSession}]${studentNotice}.`
    );
  };

  const handleDeleteAssignmentRecord = (asgId: string) => {
    if (!confirm('Are you sure you want to remove this subject assignment configuration?')) return;
    const updatedAssignments = (db.subjectAssignments || []).filter(a => a.id !== asgId);
    let updatedDb: AppDatabase = {
      ...db,
      subjectAssignments: updatedAssignments
    };
    updatedDb = logAuditAction(
      updatedDb,
      'DELETE_SUBJECT_ASSIGNMENT',
      `Removed subject assignment configuration (ID: ${asgId})`
    );
    onUpdateDb(updatedDb);
    showSuccessBanner('Subject assignment configuration removed.');
  };

  // =========================================================================
  // TAB 3: INDIVIDUAL STUDENT SUBJECT CUSTOMIZATION STATE & HANDLERS
  // =========================================================================
  const [indSession, setIndSession] = useState<string>(defaultSession);
  const [indClassId, setIndClassId] = useState<string>(db.classes[0]?.id || 'c10');
  const [indGroup, setIndGroup] = useState<string>('all');
  const [indShift, setIndShift] = useState<string>('all');
  const [indSearch, setIndSearch] = useState<string>('');

  const selectedIndClass = useMemo(() => {
    return db.classes.find(c => c.id === indClassId);
  }, [db.classes, indClassId]);

  const indSupportsGroups = useMemo(() => {
    return classSupportsGroups(selectedIndClass);
  }, [selectedIndClass]);

  const availableGroupsForInd = useMemo(() => {
    if (!indSupportsGroups) return [];
    return getGroupsForClass(selectedIndClass, db.groups);
  }, [indSupportsGroups, selectedIndClass, db.groups]);

  // Filtered Students for Individual Customization Table
  const filteredStudentsForInd = useMemo(() => {
    return db.students.filter(st => {
      if (st.classId !== indClassId) return false;
      if (indSession && st.academicYear && st.academicYear !== indSession) return false;
      if (indShift !== 'all' && st.shift && st.shift !== indShift) return false;
      if (indSupportsGroups && indGroup !== 'all') {
        if (st.group && st.group !== indGroup) return false;
      }
      if (indSearch.trim()) {
        const query = indSearch.toLowerCase();
        const matchesName = st.nameEn.toLowerCase().includes(query);
        const matchesRoll = String(st.rollNo).includes(query);
        const matchesId = (st.studentId || '').toLowerCase().includes(query);
        if (!matchesName && !matchesRoll && !matchesId) return false;
      }
      return st.status === 'active';
    });
  }, [db.students, indClassId, indSession, indShift, indSupportsGroups, indGroup, indSearch]);

  // Modal state for customizing a single student
  const [studentToCustomize, setStudentToCustomize] = useState<Student | null>(null);
  const [custSelectedSubjectIds, setCustSelectedSubjectIds] = useState<string[]>([]);
  const [custOptionalSubjectId, setCustOptionalSubjectId] = useState<string>('');

  const handleOpenStudentCustomizer = (student: Student) => {
    setStudentToCustomize(student);
    const assignedSubs = getAssignedSubjectsForStudent(student, db);
    setCustSelectedSubjectIds(assignedSubs.map(s => s.id));
    setCustOptionalSubjectId(student.optionalSubjectId || '');
  };

  const handleToggleCustSubject = (subId: string) => {
    setCustSelectedSubjectIds(prev => {
      if (prev.includes(subId)) {
        // If unchecking the optional subject, also unset optional
        if (custOptionalSubjectId === subId) {
          setCustOptionalSubjectId('');
        }
        return prev.filter(id => id !== subId);
      } else {
        return [...prev, subId];
      }
    });
  };

  const handleResetStudentToDefault = () => {
    if (!studentToCustomize) return;
    // Get class/group default subjects
    const classGroupSubs = getAssignedSubjectsForClassGroup(
      db,
      studentToCustomize.classId,
      studentToCustomize.group,
      studentToCustomize.academicYear
    );
    setCustSelectedSubjectIds(classGroupSubs.map(s => s.id));
    setCustOptionalSubjectId('');
    showSuccessBanner('Subjects reset to Class & Group defaults. Click "Save Changes" to persist.');
  };

  const handleSaveStudentCustomization = () => {
    if (!studentToCustomize) return;

    if (custSelectedSubjectIds.length === 0) {
      if (!confirm('No subjects are selected for this student. Do you really want to save 0 subjects?')) {
        return;
      }
    }

    const updatedDb = assignSubjectsToStudent(
      db,
      studentToCustomize.id,
      custSelectedSubjectIds,
      custOptionalSubjectId || undefined
    );

    onUpdateDb(updatedDb);
    showSuccessBanner(`Successfully updated subjects for ${studentToCustomize.nameEn} (Roll: ${studentToCustomize.rollNo}).`);
    setStudentToCustomize(null);
  };

  return (
    <div className="space-y-5">
      {/* Top Main Navigation Header */}
      <div className="bg-white p-4 rounded-xl border border-gray-200 shadow-2xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-gray-900 flex items-center gap-2">
            <BookOpen className="w-5 h-5 text-blue-600" />
            Dynamic Subject Management & Assignment
          </h2>
          <p className="text-xs text-gray-500 mt-0.5">
            Configure subject catalogs, assign subjects dynamically to classes and academic streams, and customize individual student subjects.
          </p>
        </div>

        {/* Global Action Shortcuts */}
        <div className="flex items-center gap-2">
          <button
            onClick={() => setIsImportModalOpen(true)}
            className="bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-xs font-bold px-3 py-2 rounded-lg flex items-center gap-1.5 border border-emerald-300 cursor-pointer shadow-xs transition-colors"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
            <span>Import CSV</span>
          </button>
          <button
            onClick={onNavigateToMarkDistribution}
            className="bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-bold px-3 py-2 rounded-lg flex items-center gap-1.5 border border-indigo-200 cursor-pointer transition-colors"
          >
            <Sliders className="w-4 h-4" />
            <span>Mark Distribution</span>
          </button>
          <button
            onClick={handleOpenCreate}
            className="bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold px-3.5 py-2 rounded-lg flex items-center gap-1.5 shadow-xs cursor-pointer transition-colors"
          >
            <Plus className="w-4 h-4" />
            <span>Add Subject</span>
          </button>
        </div>
      </div>

      {/* Primary Tab Navigation */}
      <div className="flex items-center gap-1 bg-gray-100 p-1 rounded-xl border border-gray-200 text-xs font-bold">
        <button
          onClick={() => setActiveTab('class_group')}
          className={`flex-1 py-2.5 px-4 rounded-lg flex items-center justify-center gap-2 transition-all cursor-pointer ${
            activeTab === 'class_group'
              ? 'bg-white text-blue-700 shadow-xs border border-gray-200'
              : 'text-gray-600 hover:text-gray-900 hover:bg-gray-200/50'
          }`}
        >
          <Layers className="w-4 h-4" />
          <span>Class & Group Assignment</span>
          <span className="bg-blue-100 text-blue-800 text-[10px] px-1.5 py-0.5 rounded-full font-mono">
            {db.subjectAssignments?.length || 0}
          </span>
        </button>

        <button
          onClick={() => setActiveTab('individual')}
          className={`flex-1 py-2.5 px-4 rounded-lg flex items-center justify-center gap-2 transition-all cursor-pointer ${
            activeTab === 'individual'
              ? 'bg-white text-blue-700 shadow-xs border border-gray-200'
              : 'text-gray-600 hover:text-gray-900 hover:bg-gray-200/50'
          }`}
        >
          <Users className="w-4 h-4" />
          <span>Individual Student Customization</span>
          <span className="bg-purple-100 text-purple-800 text-[10px] px-1.5 py-0.5 rounded-full font-mono">
            {db.students.filter(s => Array.isArray(s.assignedSubjectIds) && s.assignedSubjectIds.length > 0).length} Overrides
          </span>
        </button>

        <button
          onClick={() => setActiveTab('catalog')}
          className={`flex-1 py-2.5 px-4 rounded-lg flex items-center justify-center gap-2 transition-all cursor-pointer ${
            activeTab === 'catalog'
              ? 'bg-white text-blue-700 shadow-xs border border-gray-200'
              : 'text-gray-600 hover:text-gray-900 hover:bg-gray-200/50'
          }`}
        >
          <BookOpen className="w-4 h-4" />
          <span>Subject Catalog</span>
          <span className="bg-gray-200 text-gray-800 text-[10px] px-1.5 py-0.5 rounded-full font-mono">
            {db.subjects.length}
          </span>
        </button>
      </div>

      {/* Banner / Notification */}
      {bannerMsg && (
        <div className="bg-emerald-50 border border-emerald-300 text-emerald-800 text-xs font-semibold p-3.5 rounded-xl flex items-center justify-between shadow-xs animate-in fade-in">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{bannerMsg}</span>
          </div>
          <button onClick={() => setBannerMsg('')} className="text-emerald-700 hover:text-emerald-900 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* ==================================================================== */}
      {/* TAB 1: CLASS & GROUP SUBJECT ASSIGNMENT                              */}
      {/* ==================================================================== */}
      {activeTab === 'class_group' && (
        <div className="space-y-5">
          {/* Filter Bar */}
          <div className="bg-white p-4 rounded-xl border border-gray-200 shadow-2xs space-y-3">
            <div className="flex items-center justify-between border-b pb-2">
              <div className="flex items-center gap-2">
                <Filter className="w-4 h-4 text-blue-600" />
                <h3 className="text-xs font-bold text-gray-900 uppercase tracking-wide">
                  Select Academic Target for Subject Assignment
                </h3>
              </div>
              <span className="text-[11px] text-gray-500 font-medium">
                Changes apply dynamically to marks entry and report cards
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3 text-xs">
              {/* 1. Academic Session */}
              <div>
                <label className="block font-bold text-gray-700 mb-1">
                  Academic Session *
                </label>
                <select
                  value={asgSession}
                  onChange={e => setAsgSession(e.target.value)}
                  className="w-full bg-white border border-gray-300 rounded-lg p-2 font-bold text-gray-900 focus:ring-2 focus:ring-blue-500"
                >
                  {db.academicYears.map(ay => (
                    <option key={ay.id} value={ay.year}>
                      Session {ay.year} {ay.isCurrent ? '★ (Current)' : ''}
                    </option>
                  ))}
                </select>
              </div>

              {/* 2. Class Level */}
              <div>
                <label className="block font-bold text-gray-700 mb-1">
                  Class Level *
                </label>
                <select
                  value={asgClassId}
                  onChange={e => {
                    const newClassId = e.target.value;
                    setAsgClassId(newClassId);
                    const newCls = db.classes.find(c => c.id === newClassId);
                    const groups = getGroupsForClass(newCls, db.groups);
                    if (groups.length > 0) {
                      setAsgGroup(groups[0].name);
                    } else {
                      setAsgGroup('');
                    }
                  }}
                  className="w-full bg-white border border-gray-300 rounded-lg p-2 font-bold text-gray-900 focus:ring-2 focus:ring-blue-500"
                >
                  {db.classes.map(c => (
                    <option key={c.id} value={c.id}>
                      {c.nameEn}
                    </option>
                  ))}
                </select>
              </div>

              {/* 3. Academic Group (Dynamic for 9, 10, college) */}
              <div>
                <label className="block font-bold text-gray-700 mb-1 flex items-center justify-between">
                  <span>Academic Group / Stream</span>
                  {!asgSupportsGroups && (
                    <span className="text-[10px] text-gray-400 font-normal">Not Applicable</span>
                  )}
                </label>
                {asgSupportsGroups ? (
                  <select
                    value={asgGroup}
                    onChange={e => setAsgGroup(e.target.value)}
                    className="w-full bg-white border border-amber-300 rounded-lg p-2 font-bold text-amber-950 focus:ring-2 focus:ring-amber-500"
                  >
                    {availableGroupsForAsg.map(g => (
                      <option key={g.id} value={g.name}>
                        {g.name}
                      </option>
                    ))}
                  </select>
                ) : (
                  <div className="bg-gray-100 border border-gray-200 text-gray-500 rounded-lg p-2 font-medium text-xs flex items-center gap-1.5">
                    <CheckCircle className="w-3.5 h-3.5 text-gray-400" />
                    <span>General (No Stream Required)</span>
                  </div>
                )}
              </div>

              {/* 4. Shift Filter */}
              <div>
                <label className="block font-bold text-gray-700 mb-1">
                  Shift Filter (Optional)
                </label>
                <select
                  value={asgShift}
                  onChange={e => setAsgShift(e.target.value)}
                  className="w-full bg-white border border-gray-300 rounded-lg p-2 text-gray-800"
                >
                  <option value="all">All Shifts ({matchingStudents.length} Students)</option>
                  {db.shifts.map(sh => (
                    <option key={sh.id} value={sh.name}>
                      {sh.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {/* Assignment Workbench Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            {/* Left Column (2 Cols): Subject Checkboxes */}
            <div className="lg:col-span-2 space-y-4">
              <div className="bg-white rounded-xl border border-gray-200 shadow-2xs overflow-hidden">
                <div className="p-3.5 border-b border-gray-200 bg-gray-50 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h4 className="text-xs font-bold text-gray-900 flex items-center gap-2">
                      <CheckSquare className="w-4 h-4 text-blue-600" />
                      <span>Select Subjects for {selectedAsgClass?.nameEn}</span>
                      {asgSupportsGroups && effectiveAsgGroup && (
                        <span className="bg-amber-100 text-amber-800 px-2 py-0.5 rounded-full text-[10px] font-bold">
                          {effectiveAsgGroup} Stream
                        </span>
                      )}
                    </h4>
                    <p className="text-[11px] text-gray-500 mt-0.5">
                      Check the subjects that should be assigned to students in this class and group.
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={handleSelectAllCompulsory}
                      className="px-2.5 py-1 text-[11px] bg-blue-50 text-blue-700 hover:bg-blue-100 rounded-md font-semibold border border-blue-200 cursor-pointer"
                    >
                      Compulsory Only
                    </button>
                    <button
                      type="button"
                      onClick={handleSelectAll}
                      className="px-2.5 py-1 text-[11px] bg-gray-100 text-gray-700 hover:bg-gray-200 rounded-md font-semibold border border-gray-300 cursor-pointer"
                    >
                      Select All
                    </button>
                    <button
                      type="button"
                      onClick={handleClearAll}
                      className="px-2.5 py-1 text-[11px] bg-gray-100 text-gray-700 hover:bg-gray-200 rounded-md font-semibold border border-gray-300 cursor-pointer"
                    >
                      Clear
                    </button>
                  </div>
                </div>

                {candidateSubjects.length === 0 ? (
                  <div className="p-8 text-center text-gray-500 space-y-3">
                    <BookOpen className="w-10 h-10 text-gray-300 mx-auto" />
                    <div>
                      <p className="text-sm font-semibold text-gray-700">No subjects cataloged for {selectedAsgClass?.nameEn}</p>
                      <p className="text-xs text-gray-400 mt-1">
                        Use the "Add Subject" button or "Subject Catalog" tab to add subjects for this class first.
                      </p>
                    </div>
                    <button
                      onClick={handleOpenCreate}
                      className="bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold px-3 py-1.5 rounded-lg inline-flex items-center gap-1.5 cursor-pointer shadow-xs"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add Subject for {selectedAsgClass?.nameEn}</span>
                    </button>
                  </div>
                ) : (
                  <div className="divide-y divide-gray-100 max-h-[500px] overflow-y-auto">
                    {candidateSubjects.map(sub => {
                      const isSelected = selectedSubjectIds.includes(sub.id);
                      return (
                        <div
                          key={sub.id}
                          onClick={() => handleToggleSubjectSelection(sub.id)}
                          className={`p-3 flex items-center justify-between gap-3 cursor-pointer transition-colors ${
                            isSelected ? 'bg-blue-50/70 hover:bg-blue-50' : 'hover:bg-gray-50'
                          }`}
                        >
                          <div className="flex items-center gap-3">
                            <input
                              type="checkbox"
                              checked={isSelected}
                              onChange={() => {}} // handled by parent div onClick
                              className="w-4 h-4 text-blue-600 rounded border-gray-300 focus:ring-blue-500 cursor-pointer"
                            />
                            <div>
                              <div className="flex items-center gap-2">
                                <span className="font-mono font-bold text-xs text-blue-900 bg-blue-100 px-1.5 py-0.5 rounded">
                                  {sub.code}
                                </span>
                                <span className="font-bold text-xs text-gray-900">{sub.nameEn}</span>
                                {sub.group && (
                                  <span className="bg-amber-100 text-amber-800 text-[10px] font-semibold px-2 py-0.5 rounded-full">
                                    {sub.group}
                                  </span>
                                )}
                                <span
                                  className={`text-[10px] px-1.5 py-0.5 rounded font-semibold uppercase ${
                                    sub.subjectType === 'compulsory'
                                      ? 'bg-emerald-100 text-emerald-800'
                                      : 'bg-purple-100 text-purple-800'
                                  }`}
                                >
                                  {sub.subjectType}
                                </span>
                              </div>
                              <div className="text-[11px] text-gray-500 mt-0.5 flex items-center gap-3">
                                <span>Full: <strong>{sub.fullMarks}</strong></span>
                                <span>Pass: <strong>{sub.passMarks}</strong></span>
                                {sub.components && sub.components.length > 0 && (
                                  <span className="text-gray-400">
                                    Breakdown: {sub.components.map(c => `${c.code}: ${c.maxMarks}`).join(' + ')}
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>

                          <div className="text-right">
                            {isSelected ? (
                              <span className="inline-flex items-center gap-1 text-[11px] font-bold text-blue-700 bg-blue-100 px-2 py-0.5 rounded">
                                <Check className="w-3 h-3" />
                                Assigned
                              </span>
                            ) : (
                              <span className="text-[11px] font-semibold text-gray-400">
                                Not Selected
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Bottom Action Footer */}
                <div className="p-3.5 bg-gray-50 border-t border-gray-200 flex flex-col sm:flex-row items-center justify-between gap-3">
                  <div className="text-xs text-gray-600 font-semibold">
                    <span className="text-blue-700 font-bold text-sm">{selectedSubjectIds.length}</span> of {candidateSubjects.length} subjects selected
                  </div>

                  <div className="flex items-center gap-2 w-full sm:w-auto">
                    <button
                      type="button"
                      onClick={() => handleSaveClassGroupAssignment(false)}
                      className="flex-1 sm:flex-none px-3.5 py-2 text-xs font-bold text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 cursor-pointer shadow-2xs flex items-center justify-center gap-1.5"
                    >
                      <Save className="w-3.5 h-3.5 text-gray-600" />
                      <span>Save as Class Default</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSaveClassGroupAssignment(true)}
                      className="flex-1 sm:flex-none px-4 py-2 text-xs font-bold text-white bg-blue-600 hover:bg-blue-500 rounded-lg cursor-pointer shadow-xs flex items-center justify-center gap-1.5"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>Save & Sync to All {matchingStudents.length} Students</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {/* Right Column (1 Col): Enrolled Students Preview & Assignment Summary */}
            <div className="space-y-4">
              {/* Enrolled Students Card */}
              <div className="bg-white rounded-xl border border-gray-200 shadow-2xs p-4 space-y-3">
                <div className="flex items-center justify-between border-b pb-2">
                  <div className="flex items-center gap-2">
                    <Users className="w-4 h-4 text-blue-600" />
                    <h4 className="text-xs font-bold text-gray-900">
                      Enrolled Students Preview
                    </h4>
                  </div>
                  <span className="bg-blue-100 text-blue-800 text-[11px] font-bold px-2 py-0.5 rounded-full font-mono">
                    {matchingStudents.length} Enrolled
                  </span>
                </div>

                <p className="text-[11px] text-gray-500 leading-relaxed">
                  Students enrolled in <strong>{selectedAsgClass?.nameEn}</strong>
                  {asgSupportsGroups && effectiveAsgGroup && ` (${effectiveAsgGroup} Stream)`} for Session <strong>{asgSession}</strong>:
                </p>

                {matchingStudents.length === 0 ? (
                  <div className="p-4 bg-gray-50 rounded-lg text-center text-xs text-gray-500">
                    No active students found matching these filters.
                  </div>
                ) : (
                  <div className="space-y-1.5 max-h-[220px] overflow-y-auto pr-1">
                    {matchingStudents.slice(0, 15).map(st => {
                      const assignedCount = st.assignedSubjectIds?.length || selectedSubjectIds.length;
                      return (
                        <div
                          key={st.id}
                          className="p-2 rounded-lg bg-gray-50 border border-gray-100 flex items-center justify-between text-xs"
                        >
                          <div className="flex items-center gap-2">
                            <span className="font-mono font-bold text-gray-700 bg-white border border-gray-200 px-1.5 py-0.5 rounded text-[10px]">
                              Roll {st.rollNo}
                            </span>
                            <div>
                              <div className="font-bold text-gray-900 text-[11px]">{st.nameEn}</div>
                              <div className="text-[10px] text-gray-400">
                                ID: {st.studentId} • {st.shift || 'General Shift'}
                              </div>
                            </div>
                          </div>

                          <div className="text-right">
                            <span className="text-[10px] font-bold text-blue-700 bg-blue-50 px-1.5 py-0.5 rounded border border-blue-200">
                              {assignedCount} Subs
                            </span>
                          </div>
                        </div>
                      );
                    })}
                    {matchingStudents.length > 15 && (
                      <p className="text-[10px] text-center text-gray-400 pt-1">
                        + {matchingStudents.length - 15} more students enrolled
                      </p>
                    )}
                  </div>
                )}
              </div>

              {/* Existing Subject Assignments Directory Card */}
              <div className="bg-white rounded-xl border border-gray-200 shadow-2xs p-4 space-y-3">
                <div className="flex items-center justify-between border-b pb-2">
                  <div className="flex items-center gap-2">
                    <Layers className="w-4 h-4 text-emerald-600" />
                    <h4 className="text-xs font-bold text-gray-900">
                      Configured Assignments ({db.subjectAssignments?.length || 0})
                    </h4>
                  </div>
                </div>

                <div className="space-y-2 max-h-[240px] overflow-y-auto pr-1 text-xs">
                  {(!db.subjectAssignments || db.subjectAssignments.length === 0) ? (
                    <div className="text-center p-3 text-gray-400 text-[11px]">
                      No assignment rules saved yet. Select subjects and click "Save as Class Default" above.
                    </div>
                  ) : (
                    db.subjectAssignments.map(asg => {
                      const cls = db.classes.find(c => c.id === asg.classId);
                      return (
                        <div
                          key={asg.id}
                          className="p-2.5 rounded-lg border border-gray-200 bg-gray-50 space-y-1"
                        >
                          <div className="flex items-center justify-between">
                            <div className="font-bold text-gray-900 text-xs">
                              {cls?.nameEn || asg.classId} {asg.group ? `(${asg.group})` : '(General)'}
                            </div>
                            <button
                              type="button"
                              onClick={() => handleDeleteAssignmentRecord(asg.id)}
                              className="text-gray-400 hover:text-red-600 p-0.5 cursor-pointer"
                              title="Delete this assignment configuration"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                          <div className="flex items-center justify-between text-[10px] text-gray-500">
                            <span>Session: <strong>{asg.academicYear || 'All'}</strong></span>
                            <span className="font-bold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200">
                              {asg.subjectIds?.length || 0} Subjects Assigned
                            </span>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* TAB 2: INDIVIDUAL STUDENT CUSTOMIZATION                              */}
      {/* ==================================================================== */}
      {activeTab === 'individual' && (
        <div className="space-y-4">
          {/* Filter Bar */}
          <div className="bg-white p-4 rounded-xl border border-gray-200 shadow-2xs space-y-3">
            <div className="flex items-center justify-between border-b pb-2">
              <div className="flex items-center gap-2">
                <Users className="w-4 h-4 text-purple-600" />
                <h3 className="text-xs font-bold text-gray-900 uppercase tracking-wide">
                  Student Subject Roster & Individual Overrides
                </h3>
              </div>
              <span className="text-[11px] text-gray-500 font-medium">
                Customize subjects, 4th subject, or optional subjects per student
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-5 gap-3 text-xs">
              {/* Session */}
              <div>
                <label className="block font-bold text-gray-700 mb-1">Session</label>
                <select
                  value={indSession}
                  onChange={e => setIndSession(e.target.value)}
                  className="w-full bg-white border border-gray-300 rounded-lg p-2 font-bold text-gray-900"
                >
                  {db.academicYears.map(ay => (
                    <option key={ay.id} value={ay.year}>
                      Session {ay.year}
                    </option>
                  ))}
                </select>
              </div>

              {/* Class */}
              <div>
                <label className="block font-bold text-gray-700 mb-1">Class</label>
                <select
                  value={indClassId}
                  onChange={e => setIndClassId(e.target.value)}
                  className="w-full bg-white border border-gray-300 rounded-lg p-2 font-bold text-gray-900"
                >
                  {db.classes.map(c => (
                    <option key={c.id} value={c.id}>
                      {c.nameEn}
                    </option>
                  ))}
                </select>
              </div>

              {/* Group */}
              <div>
                <label className="block font-bold text-gray-700 mb-1">Group</label>
                {indSupportsGroups ? (
                  <select
                    value={indGroup}
                    onChange={e => setIndGroup(e.target.value)}
                    className="w-full bg-white border border-amber-300 rounded-lg p-2 font-bold text-amber-950"
                  >
                    <option value="all">All Groups</option>
                    {availableGroupsForInd.map(g => (
                      <option key={g.id} value={g.name}>
                        {g.name}
                      </option>
                    ))}
                  </select>
                ) : (
                  <div className="bg-gray-100 border border-gray-200 text-gray-500 rounded-lg p-2 font-medium text-xs">
                    General
                  </div>
                )}
              </div>

              {/* Shift */}
              <div>
                <label className="block font-bold text-gray-700 mb-1">Shift</label>
                <select
                  value={indShift}
                  onChange={e => setIndShift(e.target.value)}
                  className="w-full bg-white border border-gray-300 rounded-lg p-2 text-gray-800"
                >
                  <option value="all">All Shifts</option>
                  {db.shifts.map(sh => (
                    <option key={sh.id} value={sh.name}>
                      {sh.name}
                    </option>
                  ))}
                </select>
              </div>

              {/* Student Search */}
              <div>
                <label className="block font-bold text-gray-700 mb-1">Search Student</label>
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-gray-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    placeholder="Name, roll, ID..."
                    value={indSearch}
                    onChange={e => setIndSearch(e.target.value)}
                    className="w-full pl-8 pr-2 py-2 text-xs bg-white border border-gray-300 rounded-lg"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Student Roster Table */}
          <div className="bg-white rounded-xl border border-gray-200 shadow-2xs overflow-hidden">
            <div className="p-3 border-b border-gray-200 bg-gray-50 flex items-center justify-between text-xs font-semibold text-gray-700">
              <span>Showing {filteredStudentsForInd.length} Students</span>
              <span className="text-[11px] text-gray-500">
                Click "Customize Subjects" on any student to modify their specific subject list or 4th subject.
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-gray-100 text-gray-600 uppercase font-semibold">
                  <tr>
                    <th className="py-2.5 px-3">Roll</th>
                    <th className="py-2.5 px-3">Student Name & ID</th>
                    <th className="py-2.5 px-3">Class & Section</th>
                    <th className="py-2.5 px-3">Group</th>
                    <th className="py-2.5 px-3">Shift</th>
                    <th className="py-2.5 px-3">Status / Assignment Mode</th>
                    <th className="py-2.5 px-3">Assigned Subjects</th>
                    <th className="py-2.5 px-3">4th / Optional</th>
                    <th className="py-2.5 px-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {filteredStudentsForInd.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="py-8 text-center text-gray-400">
                        No students found matching current criteria.
                      </td>
                    </tr>
                  ) : (
                    filteredStudentsForInd.map(st => {
                      const assignedSubs = getAssignedSubjectsForStudent(st, db);
                      const hasIndividualOverride = Array.isArray(st.assignedSubjectIds) && st.assignedSubjectIds.length > 0;
                      const optSubject = db.subjects.find(s => s.id === st.optionalSubjectId);

                      return (
                        <tr key={st.id} className="hover:bg-gray-50">
                          <td className="py-2.5 px-3 font-mono font-bold text-gray-900">
                            {st.rollNo}
                          </td>
                          <td className="py-2.5 px-3">
                            <div className="font-bold text-gray-900">{st.nameEn}</div>
                            <div className="font-mono text-[10px] text-gray-400">{st.studentId}</div>
                          </td>
                          <td className="py-2.5 px-3">
                            <span className="font-medium text-gray-800">
                              {selectedIndClass?.nameEn}
                            </span>
                            <span className="text-gray-400 text-[10px] ml-1">
                              ({db.sections.find(sec => sec.id === st.sectionId)?.name || 'Sec A'})
                            </span>
                          </td>
                          <td className="py-2.5 px-3">
                            <span className="font-semibold text-gray-700">
                              {st.group || 'General'}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 text-gray-600">
                            {st.shift || 'Default'}
                          </td>
                          <td className="py-2.5 px-3">
                            {hasIndividualOverride ? (
                              <span className="inline-flex items-center gap-1 bg-purple-100 text-purple-800 font-bold px-2 py-0.5 rounded-full text-[10px]">
                                <UserCheck className="w-3 h-3" />
                                Individual Override
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 bg-blue-50 text-blue-700 font-semibold px-2 py-0.5 rounded-full text-[10px] border border-blue-200">
                                Class Default
                              </span>
                            )}
                          </td>
                          <td className="py-2.5 px-3">
                            <div className="flex items-center gap-1 flex-wrap max-w-xs">
                              <span className="font-bold text-gray-900 font-mono text-[11px] mr-1">
                                {assignedSubs.length} subs:
                              </span>
                              {assignedSubs.slice(0, 4).map(sub => (
                                <span
                                  key={sub.id}
                                  className="bg-gray-100 text-gray-700 px-1.5 py-0.2 rounded text-[10px] font-mono border border-gray-200"
                                  title={sub.nameEn}
                                >
                                  {sub.code}
                                </span>
                              ))}
                              {assignedSubs.length > 4 && (
                                <span className="text-[10px] text-gray-400 font-semibold">
                                  +{assignedSubs.length - 4} more
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="py-2.5 px-3">
                            {optSubject ? (
                              <span className="bg-amber-100 text-amber-800 font-bold px-2 py-0.5 rounded text-[10px] font-mono">
                                {optSubject.nameEn} ({optSubject.code})
                              </span>
                            ) : (
                              <span className="text-gray-400 text-[10px]">None</span>
                            )}
                          </td>
                          <td className="py-2.5 px-3 text-right">
                            <button
                              onClick={() => handleOpenStudentCustomizer(st)}
                              className="px-2.5 py-1 text-xs font-bold text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg cursor-pointer transition-colors"
                            >
                              Customize
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* TAB 3: SUBJECT CATALOG TABLE                                         */}
      {/* ==================================================================== */}
      {activeTab === 'catalog' && (
        <div className="bg-white rounded-xl border border-gray-200 shadow-2xs overflow-hidden">
          <div className="p-3.5 border-b border-gray-200 bg-gray-50 flex flex-wrap items-center justify-between gap-3">
            <div className="relative flex-1 min-w-[220px]">
              <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search by subject name or code..."
                value={searchTerm}
                onChange={e => setSearchTerm(e.target.value)}
                className="w-full pl-9 pr-3 py-1.5 text-xs bg-white border border-gray-300 rounded-lg focus:outline-hidden focus:border-blue-500"
              />
            </div>

            <div className="flex items-center gap-2">
              <span className="text-xs text-gray-600 font-medium">Class Filter:</span>
              <select
                value={selectedClassId}
                onChange={e => setSelectedClassId(e.target.value)}
                className="text-xs bg-white border border-gray-300 rounded-lg px-2.5 py-1.5 font-medium text-gray-700"
              >
                <option value="all">All Classes ({db.subjects.length})</option>
                {db.classes.map(c => (
                  <option key={c.id} value={c.id}>
                    {c.nameEn}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-gray-100 text-gray-600 uppercase font-semibold">
                <tr>
                  <th className="py-3 px-3">Code</th>
                  <th className="py-3 px-3">Subject Name</th>
                  <th className="py-3 px-3">Class</th>
                  <th className="py-3 px-3">Stream / Group</th>
                  <th className="py-3 px-3">Type</th>
                  <th className="py-3 px-3 text-center">Full Marks</th>
                  <th className="py-3 px-3 text-center">Pass Marks</th>
                  <th className="py-3 px-3">Components Breakdown</th>
                  <th className="py-3 px-3">Teacher</th>
                  <th className="py-3 px-3 text-center">Status</th>
                  <th className="py-3 px-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {filteredSubjects.length === 0 ? (
                  <tr>
                    <td colSpan={11} className="py-8 text-center text-gray-400">
                      No subjects found. Add a new subject or import from CSV.
                    </td>
                  </tr>
                ) : (
                  filteredSubjects.map(sub => {
                    const cls = db.classes.find(c => c.id === sub.classId);
                    return (
                      <tr key={sub.id} className="hover:bg-gray-50/80">
                        <td className="py-3 px-3 font-mono font-bold text-gray-900">
                          {sub.code}
                        </td>
                        <td className="py-3 px-3">
                          <div className="font-bold text-gray-900">{sub.nameEn}</div>
                          {sub.nameBn && (
                            <div className="text-[10px] text-gray-500 font-bangla">{sub.nameBn}</div>
                          )}
                        </td>
                        <td className="py-3 px-3 font-medium text-gray-700">
                          {cls ? cls.nameEn : 'All Classes'}
                        </td>
                        <td className="py-3 px-3">
                          {sub.group ? (
                            <span className="bg-amber-100 text-amber-800 text-[10px] font-bold px-2 py-0.5 rounded-full">
                              {sub.group}
                            </span>
                          ) : (
                            <span className="text-gray-400 text-[10px]">General / All</span>
                          )}
                        </td>
                        <td className="py-3 px-3">
                          <span
                            className={`inline-block px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider ${
                              sub.subjectType === 'compulsory'
                                ? 'bg-blue-100 text-blue-700'
                                : 'bg-purple-100 text-purple-700'
                            }`}
                          >
                            {sub.subjectType}
                          </span>
                        </td>
                        <td className="py-3 px-3 text-center font-mono font-bold text-gray-900">
                          {sub.fullMarks}
                        </td>
                        <td className="py-3 px-3 text-center font-mono font-medium text-gray-600">
                          {sub.passMarks}
                        </td>
                        <td className="py-3 px-3">
                          <div className="flex flex-wrap gap-1">
                            {sub.components && sub.components.length > 0 ? (
                              sub.components.map(cmp => (
                                <span
                                  key={cmp.id}
                                  className="bg-gray-100 text-gray-700 px-1.5 py-0.5 rounded text-[10px] font-mono border border-gray-200"
                                >
                                  {cmp.code}: {cmp.maxMarks} (Pass: {cmp.passMarks})
                                </span>
                              ))
                            ) : (
                              <span className="text-gray-400 italic text-[11px]">No breakdown</span>
                            )}
                          </div>
                        </td>
                        <td className="py-3 px-3 text-gray-600">
                          {sub.teacherName || '-'}
                        </td>
                        <td className="py-3 px-3 text-center">
                          <button
                            onClick={() => handleToggleActive(sub)}
                            className="cursor-pointer"
                            title="Toggle active status"
                          >
                            {sub.active ? (
                              <CheckCircle className="w-4 h-4 text-emerald-500 inline" />
                            ) : (
                              <XCircle className="w-4 h-4 text-gray-300 inline" />
                            )}
                          </button>
                        </td>
                        <td className="py-3 px-3 text-right">
                          <div className="flex items-center justify-end gap-1">
                            <button
                              onClick={() => handleOpenEdit(sub)}
                              className="text-gray-400 hover:text-blue-600 p-1 cursor-pointer"
                              title="Edit Subject"
                            >
                              <Edit className="w-4 h-4" />
                            </button>
                            <button
                              onClick={() => setDeleteSubjectTarget(sub)}
                              className="text-gray-400 hover:text-red-600 p-1 cursor-pointer"
                              title="Delete Subject"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* MODAL: CUSTOMIZE INDIVIDUAL STUDENT SUBJECTS                         */}
      {/* ==================================================================== */}
      {studentToCustomize && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-2xl w-full p-6 shadow-2xl border border-gray-200 space-y-4 max-h-[90vh] flex flex-col">
            <div className="flex items-center justify-between border-b pb-3">
              <div className="flex items-center gap-2">
                <UserCheck className="w-5 h-5 text-purple-600" />
                <div>
                  <h3 className="text-base font-bold text-gray-900">
                    Customize Subjects: {studentToCustomize.nameEn}
                  </h3>
                  <p className="text-xs text-gray-500 font-mono">
                    Roll: {studentToCustomize.rollNo} • ID: {studentToCustomize.studentId} • Class: {db.classes.find(c => c.id === studentToCustomize.classId)?.nameEn || 'Class'} • Group: {studentToCustomize.group || 'General'}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setStudentToCustomize(null)}
                className="text-gray-400 hover:text-gray-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto space-y-4 pr-1 text-xs">
              <div className="bg-purple-50 border border-purple-200 rounded-xl p-3 text-purple-900 space-y-1">
                <div className="font-bold flex items-center gap-1.5 text-purple-800">
                  <Info className="w-4 h-4 text-purple-600 shrink-0" />
                  Individual Subject Assignment & 4th Subject
                </div>
                <p className="text-[11px] leading-relaxed">
                  Select the subjects this student is enrolled in. In marks entry and grade calculations, only these assigned subjects will be calculated for this student.
                </p>
              </div>

              {/* 4th / Optional Subject Selection */}
              <div className="bg-amber-50/70 border border-amber-200 rounded-xl p-3 space-y-2">
                <label className="block font-bold text-amber-900">
                  Select 4th / Optional Subject (Optional)
                </label>
                <select
                  value={custOptionalSubjectId}
                  onChange={e => {
                    const newOptId = e.target.value;
                    setCustOptionalSubjectId(newOptId);
                    if (newOptId && !custSelectedSubjectIds.includes(newOptId)) {
                      setCustSelectedSubjectIds([...custSelectedSubjectIds, newOptId]);
                    }
                  }}
                  className="w-full bg-white border border-amber-300 rounded-lg p-2 font-bold text-amber-950 focus:ring-2 focus:ring-amber-500"
                >
                  <option value="">-- No 4th / Optional Subject --</option>
                  {db.subjects
                    .filter(s => s.classId === studentToCustomize.classId && s.active)
                    .map(sub => (
                      <option key={sub.id} value={sub.id}>
                        {sub.nameEn} (Code: {sub.code}, Type: {sub.subjectType})
                      </option>
                    ))}
                </select>
                <p className="text-[10px] text-amber-700">
                  In Bangladeshi grading rules, points above 2.00 in the 4th subject are added to the student's total grade points.
                </p>
              </div>

              {/* Subject Checkbox List */}
              <div className="space-y-2">
                <div className="flex items-center justify-between font-bold text-gray-800">
                  <span>Assigned Subjects ({custSelectedSubjectIds.length} Selected)</span>
                  <button
                    type="button"
                    onClick={handleResetStudentToDefault}
                    className="text-xs text-blue-600 hover:text-blue-800 font-semibold cursor-pointer flex items-center gap-1"
                  >
                    <RefreshCw className="w-3 h-3" />
                    Reset to Class/Group Default
                  </button>
                </div>

                <div className="divide-y divide-gray-100 border border-gray-200 rounded-xl overflow-hidden max-h-64 overflow-y-auto">
                  {db.subjects
                    .filter(s => s.classId === studentToCustomize.classId && s.active)
                    .map(sub => {
                      const isAssigned = custSelectedSubjectIds.includes(sub.id);
                      const is4th = custOptionalSubjectId === sub.id;

                      return (
                        <div
                          key={sub.id}
                          onClick={() => handleToggleCustSubject(sub.id)}
                          className={`p-2.5 flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                            isAssigned ? 'bg-blue-50/60 hover:bg-blue-50' : 'hover:bg-gray-50'
                          }`}
                        >
                          <div className="flex items-center gap-2.5">
                            <input
                              type="checkbox"
                              checked={isAssigned}
                              onChange={() => {}}
                              className="w-4 h-4 text-blue-600 rounded border-gray-300 focus:ring-blue-500 cursor-pointer"
                            />
                            <div>
                              <div className="flex items-center gap-2">
                                <span className="font-mono font-bold text-blue-900 bg-blue-100 px-1 py-0.5 rounded text-[10px]">
                                  {sub.code}
                                </span>
                                <span className="font-bold text-gray-900">{sub.nameEn}</span>
                                {is4th && (
                                  <span className="bg-amber-100 text-amber-800 text-[9px] font-bold px-1.5 py-0.5 rounded uppercase">
                                    4th Subject
                                  </span>
                                )}
                              </div>
                              <div className="text-[10px] text-gray-400 mt-0.5">
                                Full: {sub.fullMarks} • Pass: {sub.passMarks} • {sub.subjectType}
                              </div>
                            </div>
                          </div>

                          <div>
                            {isAssigned ? (
                              <span className="text-[10px] font-bold text-blue-700 bg-blue-100 px-2 py-0.5 rounded">
                                Assigned
                              </span>
                            ) : (
                              <span className="text-[10px] text-gray-400">
                                Excluded
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })}
                </div>
              </div>
            </div>

            <div className="flex justify-between items-center pt-3 border-t">
              <button
                type="button"
                onClick={handleResetStudentToDefault}
                className="px-3 py-1.5 border border-gray-300 rounded-lg text-gray-700 font-semibold hover:bg-gray-50 text-xs cursor-pointer flex items-center gap-1.5"
              >
                <RefreshCw className="w-3.5 h-3.5 text-gray-500" />
                <span>Revert to Defaults</span>
              </button>

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setStudentToCustomize(null)}
                  className="px-4 py-2 border rounded-xl text-gray-700 font-semibold cursor-pointer text-xs"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleSaveStudentCustomization}
                  className="px-5 py-2 bg-purple-600 hover:bg-purple-500 text-white font-bold rounded-xl flex items-center gap-1.5 cursor-pointer shadow-xs text-xs"
                >
                  <Save className="w-4 h-4" />
                  <span>Save Student Subjects</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* MODAL: ADD / EDIT SUBJECT                                            */}
      {/* ==================================================================== */}
      {(isCreating || editingSubject) && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-xl w-full p-6 shadow-2xl border border-gray-200 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b pb-3">
              <h3 className="text-base font-bold text-gray-900 flex items-center gap-2">
                <BookOpen className="w-5 h-5 text-blue-600" />
                {isCreating ? 'Add New Subject' : 'Edit Subject Configuration'}
              </h3>
              <button
                onClick={() => {
                  setIsCreating(false);
                  setEditingSubject(null);
                }}
                className="text-gray-400 hover:text-gray-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveSubject} className="space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-gray-700 mb-1">
                    Subject Code *
                  </label>
                  <input
                    type="text"
                    required
                    value={formData.code}
                    onChange={e => setFormData({ ...formData, code: e.target.value })}
                    className="w-full bg-white border border-gray-300 rounded-lg p-2 font-mono font-bold"
                    placeholder="e.g. 101, 107, 136"
                  />
                </div>

                <div>
                  <label className="block font-bold text-gray-700 mb-1">
                    Class Level *
                  </label>
                  <select
                    value={formData.classId}
                    onChange={e => setFormData({ ...formData, classId: e.target.value })}
                    className="w-full bg-white border border-gray-300 rounded-lg p-2 font-semibold"
                  >
                    {db.classes.map(c => (
                      <option key={c.id} value={c.id}>
                        {c.nameEn}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-bold text-gray-700 mb-1">
                  Subject Name (English) *
                </label>
                <input
                  type="text"
                  required
                  value={formData.nameEn}
                  onChange={e => setFormData({ ...formData, nameEn: e.target.value })}
                  className="w-full bg-white border border-gray-300 rounded-lg p-2 font-semibold"
                  placeholder="e.g. Physics 1st Paper, Mathematics"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-gray-700 mb-1">
                    Academic Stream / Group (Optional)
                  </label>
                  <select
                    value={formData.group || ''}
                    onChange={e => setFormData({ ...formData, group: e.target.value })}
                    className="w-full bg-white border border-gray-300 rounded-lg p-2 font-medium"
                  >
                    <option value="">General / All Groups</option>
                    {db.groups.map(g => (
                      <option key={g.id} value={g.name}>
                        {g.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-gray-700 mb-1">
                    Subject Type *
                  </label>
                  <select
                    value={formData.subjectType}
                    onChange={e => setFormData({ ...formData, subjectType: e.target.value as any })}
                    className="w-full bg-white border border-gray-300 rounded-lg p-2 font-medium"
                  >
                    <option value="compulsory">Compulsory</option>
                    <option value="elective">Elective</option>
                    <option value="optional">Optional</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block font-bold text-gray-700 mb-1">
                    Full Marks *
                  </label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={formData.fullMarks}
                    onChange={e => setFormData({ ...formData, fullMarks: parseInt(e.target.value) || 100 })}
                    className="w-full bg-white border border-gray-300 rounded-lg p-2 font-mono font-bold"
                  />
                </div>

                <div>
                  <label className="block font-bold text-gray-700 mb-1">
                    Pass Marks *
                  </label>
                  <input
                    type="number"
                    min="0"
                    required
                    value={formData.passMarks}
                    onChange={e => setFormData({ ...formData, passMarks: parseInt(e.target.value) || 33 })}
                    className="w-full bg-white border border-gray-300 rounded-lg p-2 font-mono"
                  />
                </div>

                <div>
                  <label className="block font-bold text-gray-700 mb-1">
                    Teacher Name (Optional)
                  </label>
                  <input
                    type="text"
                    value={formData.teacherName || ''}
                    onChange={e => setFormData({ ...formData, teacherName: e.target.value })}
                    className="w-full bg-white border border-gray-300 rounded-lg p-2"
                    placeholder="Subject Teacher"
                  />
                </div>
              </div>

              {/* Assessment Components Breakdown */}
              <div className="space-y-2 border-t pt-3">
                <div className="flex items-center justify-between">
                  <div>
                    <label className="font-bold text-gray-800 text-xs">
                      Assessment Component Breakdown
                    </label>
                    <p className="text-[11px] text-gray-400">
                      Define CQ, MCQ, Practical, or Continuous Assessment maximum and pass marks.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleAddComponentRow}
                    className="px-2 py-1 bg-blue-50 text-blue-700 hover:bg-blue-100 rounded text-xs font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3 h-3" />
                    Add Component
                  </button>
                </div>

                <div className="space-y-2">
                  {formData.components.map((cmp, idx) => (
                    <div
                      key={cmp.id}
                      className="p-2.5 bg-gray-50 rounded-lg border border-gray-200 grid grid-cols-12 gap-2 items-center"
                    >
                      <div className="col-span-3">
                        <input
                          type="text"
                          value={cmp.name}
                          onChange={e => {
                            const newCmps = [...formData.components];
                            newCmps[idx].name = e.target.value;
                            setFormData({ ...formData, components: newCmps });
                          }}
                          className="w-full bg-white border border-gray-300 rounded p-1.5 text-xs font-medium"
                          placeholder="e.g. CQ, MCQ"
                        />
                      </div>
                      <div className="col-span-2">
                        <select
                          value={cmp.code}
                          onChange={e => {
                            const newCmps = [...formData.components];
                            newCmps[idx].code = e.target.value as ComponentTypeCode;
                            setFormData({ ...formData, components: newCmps });
                          }}
                          className="w-full bg-white border border-gray-300 rounded p-1.5 text-xs font-mono font-bold"
                        >
                          <option value="CQ">CQ</option>
                          <option value="MCQ">MCQ</option>
                          <option value="PR">PR</option>
                          <option value="CT">CT</option>
                          <option value="AS">AS</option>
                          <option value="OR">OR</option>
                        </select>
                      </div>
                      <div className="col-span-3">
                        <input
                          type="number"
                          value={cmp.maxMarks}
                          onChange={e => {
                            const newCmps = [...formData.components];
                            newCmps[idx].maxMarks = parseInt(e.target.value) || 0;
                            setFormData({ ...formData, components: newCmps });
                          }}
                          className="w-full bg-white border border-gray-300 rounded p-1.5 text-xs font-mono"
                          placeholder="Max"
                        />
                      </div>
                      <div className="col-span-3">
                        <input
                          type="number"
                          value={cmp.passMarks}
                          onChange={e => {
                            const newCmps = [...formData.components];
                            newCmps[idx].passMarks = parseInt(e.target.value) || 0;
                            setFormData({ ...formData, components: newCmps });
                          }}
                          className="w-full bg-white border border-gray-300 rounded p-1.5 text-xs font-mono"
                          placeholder="Pass"
                        />
                      </div>
                      <div className="col-span-1 text-center">
                        <button
                          type="button"
                          onClick={() => handleRemoveComponentRow(cmp.id)}
                          className="text-gray-400 hover:text-red-600 p-1 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t">
                <button
                  type="button"
                  onClick={() => {
                    setIsCreating(false);
                    setEditingSubject(null);
                  }}
                  className="px-4 py-2 border rounded-xl text-gray-700 font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-blue-600 hover:bg-blue-500 text-white font-bold rounded-xl flex items-center gap-1.5 cursor-pointer shadow-xs"
                >
                  <Save className="w-4 h-4" />
                  <span>{isCreating ? 'Save Subject' : 'Update Subject'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* MODAL: BULK CSV IMPORT                                               */}
      {/* ==================================================================== */}
      {isImportModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-xl w-full p-6 shadow-2xl border border-gray-200 space-y-4">
            <div className="flex items-center justify-between border-b pb-3">
              <h3 className="text-sm font-bold text-gray-900 flex items-center gap-2">
                <FileSpreadsheet className="w-5 h-5 text-emerald-600" />
                Bulk Subject Excel / CSV Import
              </h3>
              <button
                onClick={() => setIsImportModalOpen(false)}
                className="text-gray-400 hover:text-gray-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <p className="text-gray-600">
                Quickly populate your school curriculum by importing subjects from a standard CSV file.
              </p>

              <button
                type="button"
                onClick={handleDownloadSubjectTemplateCsv}
                className="bg-gray-100 hover:bg-gray-200 text-gray-800 px-3 py-1.5 rounded-lg border font-semibold flex items-center gap-1.5 cursor-pointer text-xs"
              >
                <Download className="w-3.5 h-3.5" />
                Download Sample Subject Import Template CSV
              </button>

              <div className="border-2 border-dashed border-gray-300 rounded-xl p-4 text-center space-y-2 hover:border-emerald-500 transition-colors">
                <Upload className="w-6 h-6 text-gray-400 mx-auto" />
                <label className="cursor-pointer text-emerald-700 font-bold block">
                  Click to select CSV File
                  <input
                    type="file"
                    accept=".csv,text/csv"
                    onChange={handleParseSubjectCsv}
                    className="hidden"
                  />
                </label>
              </div>

              {importError && (
                <div className="p-3 bg-red-50 text-red-700 border border-red-200 rounded-lg text-xs">
                  {importError}
                </div>
              )}

              {importSuccess && (
                <div className="p-3 bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-lg text-xs">
                  {importSuccess}
                </div>
              )}

              {parsedImportSubjects.length > 0 && (
                <div className="space-y-2">
                  <div className="font-bold text-gray-800">
                    Preview: {parsedImportSubjects.length} subjects found
                  </div>
                  <div className="max-h-40 overflow-y-auto border rounded-lg">
                    <table className="w-full text-[11px] text-left">
                      <thead className="bg-gray-100 text-gray-700 sticky top-0">
                        <tr>
                          <th className="p-2">Code</th>
                          <th className="p-2">Subject Name</th>
                          <th className="p-2">Class</th>
                          <th className="p-2">Full</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y">
                        {parsedImportSubjects.map((r, i) => (
                          <tr key={i} className="hover:bg-gray-50">
                            <td className="p-2 font-mono font-bold">{r.code}</td>
                            <td className="p-2 font-semibold text-gray-900">{r.nameEn}</td>
                            <td className="p-2">{db.classes.find(c => c.id === r.classId)?.nameEn || 'Class'}</td>
                            <td className="p-2 font-mono">{r.fullMarks}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              <div className="flex justify-end gap-2 pt-3 border-t">
                <button
                  type="button"
                  onClick={() => setIsImportModalOpen(false)}
                  className="px-4 py-2 border rounded-xl text-gray-700 font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={parsedImportSubjects.length === 0}
                  onClick={handleConfirmSubjectImport}
                  className={`px-5 py-2 rounded-xl text-white font-bold flex items-center gap-1.5 cursor-pointer shadow-xs ${
                    parsedImportSubjects.length > 0 ? 'bg-emerald-600 hover:bg-emerald-500' : 'bg-gray-300 cursor-not-allowed'
                  }`}
                >
                  <Check className="w-4 h-4" />
                  <span>Confirm & Import ({parsedImportSubjects.length})</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* MODAL: DELETE SUBJECT CONFIRMATION                                   */}
      {/* ==================================================================== */}
      {deleteSubjectTarget && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-gray-200 space-y-4">
            <div className="flex items-center justify-between border-b pb-3">
              <h3 className="text-sm font-bold text-gray-900 flex items-center gap-2">
                <AlertTriangle className="w-5 h-5 text-red-600" />
                Confirm Subject Deletion
              </h3>
              <button
                onClick={() => setDeleteSubjectTarget(null)}
                className="text-gray-400 hover:text-gray-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3 text-xs text-gray-700">
              <p>
                Are you sure you want to permanently remove this subject from the academic curriculum?
              </p>
              <div className="bg-gray-50 p-3 rounded-lg border border-gray-200 space-y-1">
                <div className="font-bold text-gray-900 text-sm">
                  {deleteSubjectTarget.nameEn} (Code: {deleteSubjectTarget.code})
                </div>
                <div className="text-gray-600 font-mono text-[11px]">
                  Class: {db.classes.find(c => c.id === deleteSubjectTarget.classId)?.nameEn || 'All Classes'} • Full Marks: {deleteSubjectTarget.fullMarks}
                </div>
              </div>

              {(() => {
                const linkedMarks = db.marks.filter(m => m.subjectId === deleteSubjectTarget.id).length;
                if (linkedMarks > 0) {
                  return (
                    <div className="bg-amber-50 border border-amber-200 rounded-lg p-3 text-amber-900 space-y-1">
                      <div className="font-bold flex items-center gap-1.5 text-amber-800">
                        <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                        Academic Records Safeguard Warning
                      </div>
                      <p className="text-[11px] leading-relaxed">
                        This subject currently has <strong>{linkedMarks} student mark entries</strong> recorded in student results. Deleting will clean related records to prevent orphan data in the database.
                      </p>
                    </div>
                  );
                }
                return null;
              })()}

              <p className="text-gray-500 text-[11px]">
                This deletion will be persistently saved and recorded in the system audit logs.
              </p>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t">
              <button
                type="button"
                onClick={() => setDeleteSubjectTarget(null)}
                className="px-4 py-2 border rounded-lg text-gray-700 font-semibold hover:bg-gray-50 cursor-pointer text-xs"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDeleteSubject}
                className="px-4 py-2 bg-red-600 hover:bg-red-500 text-white font-bold rounded-lg flex items-center gap-1.5 cursor-pointer shadow-xs text-xs"
              >
                <Trash2 className="w-4 h-4" />
                Yes, Delete Subject
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
