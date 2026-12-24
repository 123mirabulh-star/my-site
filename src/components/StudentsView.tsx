import React, { useState, useEffect } from 'react';
import { compressImage } from '../utils/imageCompressor';
import {
  Users,
  UserPlus,
  Search,
  Filter,
  Download,
  Eye,
  Trash2,
  IdCard,
  Printer,
  X,
  Check,
  Phone,
  AlertCircle,
  Upload,
  Camera,
  FileSpreadsheet,
  CheckCircle2,
  Edit2,
  Award,
  Fingerprint
} from 'lucide-react';
import { Student } from '../types';
import {
  AppDatabase,
  logAuditAction,
  classSupportsGroups,
  getGroupsForClass,
  deleteStudentFromServer,
  getSectionsForClass,
  getSectionName,
  isClassMatch,
  isShiftMatch
} from '../services/storage';
import { downloadCsv, downloadHtmlDocument } from '../utils/downloadHelper';
import { printElement } from '../utils/printHelper';
import { StudentQrCode } from './common/StudentQrCode';
import { generateQrDataUrl, buildStudentQrPayload } from '../utils/qrCodeHelper';
import { BulkIdCardModal } from './common/BulkIdCardModal';
import { ErrorBoundary } from './common/ErrorBoundary';

interface StudentsViewProps {
  db: AppDatabase;
  onUpdateDb: (updated: AppDatabase) => void;
  initialMode?: 'list' | 'admission';
}

const normalizeToken = (value?: string): string =>
  String(value || '').trim().toLowerCase();

const normalizeSectionToken = (value?: string): string =>
  String(value || '')
    .trim()
    .toLowerCase()
    .replace(/^section[\s_-]*/i, '')
    .replace(/^[a-z0-9]+-(?=[a-z0-9]+$)/i, '')
    .trim();

const matchesStudentSection = (
  student: Student,
  selectedSectionId: string,
  selectedClassId: string,
  db: AppDatabase
): boolean => {
  if (!selectedSectionId) return true;

  const rawStudentSection = student.sectionId || (student as any).section || '';
  if (!rawStudentSection) return false;

  if (selectedClassId) {
    const classSections = getSectionsForClass(selectedClassId, db);
    const validSelected = classSections.some(
      s => String(s.id) === String(selectedSectionId) || normalizeToken(s.name) === normalizeToken(selectedSectionId)
    );
    if (!validSelected) return false;
  }

  if (String(rawStudentSection) === String(selectedSectionId)) return true;

  const sections = Array.isArray(db.sections) ? db.sections : [];
  const selectedSecObj = sections.find(
    s =>
      String(s.id) === String(selectedSectionId) ||
      String(s.name || '').toLowerCase() === String(selectedSectionId).toLowerCase()
  );
  const studentSecObj = sections.find(
    s =>
      String(s.id) === String(rawStudentSection) ||
      String(s.name || '').toLowerCase() === String(rawStudentSection).toLowerCase()
  );

  const candidates = new Set(
    [
      selectedSectionId,
      selectedSecObj?.id,
      selectedSecObj?.name,
      (selectedSecObj as any)?.nameEn
    ]
      .filter(Boolean)
      .map(v => normalizeSectionToken(String(v)))
  );

  const studentTokens = [
    rawStudentSection,
    studentSecObj?.id,
    studentSecObj?.name,
    (studentSecObj as any)?.nameEn
  ]
    .filter(Boolean)
    .map(v => normalizeSectionToken(String(v)));

  return studentTokens.some(tok => candidates.has(tok));
};

const resolveClassSectionId = (
  classId: string,
  preferredSectionId: string,
  db: AppDatabase
): string => {
  const validSections = getSectionsForClass(classId, db);
  if (preferredSectionId) {
    const exact = validSections.find(s => s.id === preferredSectionId);
    if (exact) return exact.id;
  }
  return validSections[0]?.id || preferredSectionId || '';
};

export const StudentsView: React.FC<StudentsViewProps> = ({
  db,
  onUpdateDb,
  initialMode = 'list'
}) => {
  const [activeTab, setActiveTab] = useState<'list' | 'admission'>(initialMode);

  useEffect(() => {
    if (initialMode) {
      setActiveTab(initialMode);
    }
  }, [initialMode]);

  const [searchTerm, setSearchTerm] = useState('');
  const [selectedClassId, setSelectedClassId] = useState<string>('');
  const [selectedSectionId, setSelectedSectionId] = useState<string>('');
  const [selectedStatus, setSelectedStatus] = useState<string>('');
  const [selectedGroup, setSelectedGroup] = useState<string>('');
  const [selectedShift, setSelectedShift] = useState<string>('');

  const [viewingStudent, setViewingStudent] = useState<Student | null>(null);
  const [idCardStudent, setIdCardStudent] = useState<Student | null>(null);
  const [isBulkIdModalOpen, setIsBulkIdModalOpen] = useState(false);
  const [testimonialStudent, setTestimonialStudent] = useState<Student | null>(null);
  const [editingStudent, setEditingStudent] = useState<Student | null>(null);

  const [deletingStudent, setDeletingStudent] = useState<Student | null>(null);
  const [deleteMode, setDeleteMode] = useState<'archive' | 'permanent'>('archive');
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [isDeletingLoading, setIsDeletingLoading] = useState(false);
  const [deleteFeedback, setDeleteFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [admissionError, setAdmissionError] = useState('');

  const studentLimit = Infinity;
  const isQuotaReached = false;

  const isSecondaryGroupClass = (classId: string): boolean => {
    const cls = db.classes.find(c => c.id === classId);
    return classSupportsGroups(cls);
  };

  const initialClassId = db.classes[0]?.id || 'c6';

  const [formData, setFormData] = useState({
    nameEn: '',
    rollNo: 1,
    admissionNo: `ADM-${Math.floor(10000 + Math.random() * 90000)}`,
    dateOfBirth: '2010-01-01',
    gender: 'Male' as 'Male' | 'Female' | 'Other',
    religion: 'Islam' as 'Islam' | 'Hinduism' | 'Buddhism' | 'Christianity' | 'Other',
    bloodGroup: 'N/A',
    classId: initialClassId,
    sectionId: resolveClassSectionId(initialClassId, db.sections[0]?.id || '', db),
    shift: 'Morning',
    fatherName: '',
    motherName: '',
    studentBirthRegNo: '',
    guardianName: '',
    guardianRelation: 'Father',
    guardianPhone: '+880 17',
    address: 'Dhaka, Bangladesh',
    optionalSubjectId: 'sub-hmath',
    photoUrl: '',
    group: db.groups?.[0]?.name || 'Science',
    academicYear: db.schoolSettings.currentAcademicYear || db.academicYears?.[0]?.year || '2026',
    biometricDeviceId: '',
    fingerprintEnrolled: false
  });

  const [formSuccess, setFormSuccess] = useState(false);

  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [parsedImportRows, setParsedImportRows] = useState<Partial<Student>[]>([]);
  const [importError, setImportError] = useState('');
  const [importSuccess, setImportSuccess] = useState('');

  const availableFilterSections = !selectedClassId
    ? []
    : getSectionsForClass(selectedClassId, db);

  const trimmedSearch = searchTerm.trim().toLowerCase();
  const hasActiveFilter = Boolean(selectedClassId) || trimmedSearch.length >= 2;

  const filteredStudents = !hasActiveFilter
    ? []
    : (db.students || [])
        .filter(student => {
          if (!student) return false;

          if (selectedClassId && !isClassMatch(student.classId, selectedClassId)) {
            return false;
          }

          if (selectedSectionId && !matchesStudentSection(student, selectedSectionId, selectedClassId, db)) {
            return false;
          }

          if (selectedGroup) {
            const cls = (db.classes || []).find(c => isClassMatch(c.id, student.classId));
            if (!classSupportsGroups(cls)) return false;
            if (normalizeToken(student.group) !== normalizeToken(selectedGroup)) return false;
          }

          if (selectedShift && !isShiftMatch(student, selectedShift)) {
            return false;
          }

          if (selectedStatus && normalizeToken(student.status) !== normalizeToken(selectedStatus)) {
            return false;
          }

          if (trimmedSearch) {
            const matchesSearch =
              (student.nameEn || '').toLowerCase().includes(trimmedSearch) ||
              (student.studentId || '').toLowerCase().includes(trimmedSearch) ||
              (student.admissionNo || '').toLowerCase().includes(trimmedSearch) ||
              String(student.rollNo || '').includes(trimmedSearch) ||
              Boolean(student.fatherName && student.fatherName.toLowerCase().includes(trimmedSearch)) ||
              Boolean(student.motherName && student.motherName.toLowerCase().includes(trimmedSearch));
            if (!matchesSearch) return false;
          }

          return true;
        })
        .sort((a, b) => {
          if (selectedClassId) {
            return (Number(a.rollNo) || 0) - (Number(b.rollNo) || 0);
          }
          if (a.classId !== b.classId) {
            return (a.classId || '').localeCompare(b.classId || '');
          }
          return (Number(a.rollNo) || 0) - (Number(b.rollNo) || 0);
        });

  const handleAdmissionSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setAdmissionError('');
    if (isQuotaReached) {
      setAdmissionError(`Student limit reached (${db.students.length}/${studentLimit}). Please contact the Super Administrator to upgrade your school quota.`);
      return;
    }

    if (!formData.nameEn.trim()) {
      setAdmissionError('Please enter student full name.');
      return;
    }

    if (!formData.fatherName.trim()) {
      setAdmissionError("Please enter Father's Name.");
      return;
    }

    if (!formData.motherName.trim()) {
      setAdmissionError("Please enter Mother's Name.");
      return;
    }

    if (!formData.academicYear || !formData.academicYear.trim()) {
      setAdmissionError('Please select a valid academic session for this student.');
      return;
    }

    const targetSession = formData.academicYear.trim();
    const newStudentId = `STD-${targetSession}-${Math.floor(1000 + Math.random() * 9000)}`;
    const isSecClass = isSecondaryGroupClass(formData.classId);
    const availableClassGroups = getGroupsForClass(db.classes.find(c => c.id === formData.classId), db.groups);
    const resolvedSectionId = resolveClassSectionId(formData.classId, formData.sectionId, db);

    const newStudent: Student = {
      id: `std-${Date.now()}`,
      studentId: newStudentId,
      admissionNo: formData.admissionNo.trim(),
      rollNo: Number(formData.rollNo) || 1,
      nameEn: formData.nameEn.trim(),
      dateOfBirth: formData.dateOfBirth,
      gender: formData.gender,
      religion: formData.religion,
      bloodGroup: formData.bloodGroup,
      classId: formData.classId,
      sectionId: resolvedSectionId,
      shift: formData.shift || undefined,
      academicYear: targetSession,
      admissionDate: new Date().toISOString().split('T')[0],
      fatherName: formData.fatherName.trim(),
      motherName: formData.motherName.trim(),
      studentBirthRegNo: formData.studentBirthRegNo.trim() || undefined,
      guardianName: formData.guardianName.trim() || formData.fatherName.trim() || formData.motherName.trim(),
      guardianRelation: formData.guardianRelation.trim() || 'Parent',
      guardianPhone: formData.guardianPhone.trim(),
      address: formData.address.trim(),
      photoUrl: formData.photoUrl || '',
      status: 'active',
      optionalSubjectId: formData.optionalSubjectId,
      duesAmount: 0,
      biometricDeviceId: formData.biometricDeviceId.trim() || undefined,
      biometric_device_id: formData.biometricDeviceId.trim() || undefined,
      fingerprintEnrolled: formData.fingerprintEnrolled || false,
      fingerprint_enrolled: formData.fingerprintEnrolled || false,
      group: isSecClass && availableClassGroups.length > 0
        ? (formData.group && availableClassGroups.some(g => g.name === formData.group) ? formData.group : availableClassGroups[0].name)
        : undefined
    };

    let updatedDb: AppDatabase = {
      ...db,
      students: [...(db.students || []), newStudent]
    };

    updatedDb = logAuditAction(
      updatedDb,
      'STUDENT_ADMISSION',
      `Admitted student ${newStudent.nameEn} (ID: ${newStudent.studentId}, Roll: ${newStudent.rollNo}) in ${db.classes.find(c => c.id === newStudent.classId)?.nameEn} [Section: ${getSectionName(newStudent.sectionId, newStudent.classId, updatedDb)}] [Session: ${newStudent.academicYear}]${newStudent.shift ? ` [Shift: ${newStudent.shift}]` : ''}${newStudent.group ? ` [Group: ${newStudent.group}]` : ''}`
    );

    onUpdateDb(updatedDb);
    setFormSuccess(true);
    const resetClassId = db.classes[0]?.id || 'c6';
    setTimeout(() => {
      setFormSuccess(false);
      setActiveTab('list');
      setFormData({
        nameEn: '',
        rollNo: 1,
        admissionNo: `ADM-${Math.floor(10000 + Math.random() * 90000)}`,
        dateOfBirth: '2010-01-01',
        gender: 'Male',
        religion: 'Islam',
        bloodGroup: 'N/A',
        classId: resetClassId,
        sectionId: resolveClassSectionId(resetClassId, db.sections[0]?.id || '', db),
        shift: 'Morning',
        fatherName: '',
        motherName: '',
        studentBirthRegNo: '',
        guardianName: '',
        guardianRelation: 'Father',
        guardianPhone: '+880 17',
        address: 'Dhaka, Bangladesh',
        optionalSubjectId: 'sub-hmath',
        photoUrl: '',
        group: db.groups?.[0]?.name || 'Science',
        academicYear: db.schoolSettings.currentAcademicYear || db.academicYears?.[0]?.year || '2026',
        biometricDeviceId: '',
        fingerprintEnrolled: false
      });
    }, 1500);
  };

  const handleSaveEditStudent = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingStudent) return;

    const isSec = isSecondaryGroupClass(editingStudent.classId);
    const resolvedSectionId = resolveClassSectionId(editingStudent.classId, editingStudent.sectionId, db);

    const updatedStudent: Student = {
      ...editingStudent,
      nameEn: editingStudent.nameEn.trim(),
      sectionId: resolvedSectionId,
      rollNo: Number(editingStudent.rollNo) || 1,
      fatherName: editingStudent.fatherName?.trim() || undefined,
      motherName: editingStudent.motherName?.trim() || undefined,
      studentBirthRegNo: editingStudent.studentBirthRegNo?.trim() || undefined,
      guardianName: editingStudent.guardianName.trim() || editingStudent.fatherName?.trim() || editingStudent.motherName?.trim() || 'Guardian',
      guardianPhone: editingStudent.guardianPhone.trim(),
      address: editingStudent.address.trim(),
      shift: editingStudent.shift || undefined,
      biometricDeviceId: editingStudent.biometricDeviceId ? String(editingStudent.biometricDeviceId).trim() || undefined : undefined,
      biometric_device_id: editingStudent.biometricDeviceId ? String(editingStudent.biometricDeviceId).trim() || undefined : undefined,
      fingerprintEnrolled: editingStudent.fingerprintEnrolled || false,
      fingerprint_enrolled: editingStudent.fingerprintEnrolled || false,
      group: isSec ? (editingStudent.group || db.groups?.[0]?.name || 'Science') : undefined
    };

    const updatedStudents = db.students.map(s =>
      s.id === updatedStudent.id ? updatedStudent : s
    );

    let updatedDb: AppDatabase = {
      ...db,
      students: updatedStudents
    };

    updatedDb = logAuditAction(
      updatedDb,
      'UPDATE_STUDENT',
      `Updated student profile for ${updatedStudent.nameEn} (ID: ${updatedStudent.studentId}, Section: ${getSectionName(updatedStudent.sectionId, updatedStudent.classId, updatedDb)}${updatedStudent.shift ? `, Shift: ${updatedStudent.shift}` : ''}${updatedStudent.group ? `, Group: ${updatedStudent.group}` : ''})`
    );

    onUpdateDb(updatedDb);
    setEditingStudent(null);
  };

  const executeStudentDelete = async () => {
    if (!deletingStudent) return;
    setIsDeletingLoading(true);
    setDeleteFeedback(null);
    try {
      const isPermanent = deleteMode === 'permanent';
      const targetId = deletingStudent.id;
      const targetCode = deletingStudent.studentId;

      let res = await deleteStudentFromServer(targetId, {
        force: isPermanent,
        archive: !isPermanent
      });

      if (!res.success && targetCode && targetCode !== targetId) {
        res = await deleteStudentFromServer(targetCode, {
          force: isPermanent,
          archive: !isPermanent
        });
      }

      const isNotFoundOnServer = !res.success && /not\s*found/i.test(res.message || '');
      if (!res.success && !isNotFoundOnServer) {
        setDeleteFeedback({ type: 'error', message: res.message });
        setIsDeletingLoading(false);
        return;
      }

      const matchesTarget = (val?: string) => {
        if (!val) return false;
        const cleanVal = String(val).trim().toLowerCase();
        return (
          cleanVal === String(targetId || '').trim().toLowerCase() ||
          cleanVal === String(targetCode || '').trim().toLowerCase()
        );
      };

      let updatedDb: AppDatabase;
      if (isPermanent) {
        updatedDb = {
          ...db,
          students: db.students.filter(s => !matchesTarget(s.id) && !matchesTarget(s.studentId)),
          marks: db.marks ? db.marks.filter(m => !matchesTarget(m.studentId)) : [],
          feePayments: db.feePayments ? db.feePayments.filter(f => !matchesTarget(f.studentId)) : [],
          results: db.results ? db.results.filter(r => !matchesTarget(r.studentId)) : []
        };
        if ((db as any).attendance) {
          (updatedDb as any).attendance = (db as any).attendance.filter((a: any) => !matchesTarget(a.studentId));
        }
        if ((db as any).fees) {
          (updatedDb as any).fees = (db as any).fees.filter((f: any) => !matchesTarget(f.studentId));
        }
        updatedDb = logAuditAction(
          updatedDb,
          'STUDENT_DELETED',
          `Permanently deleted student ${deletingStudent.nameEn} (ID: ${deletingStudent.studentId})`
        );
      } else {
        updatedDb = {
          ...db,
          students: db.students.map(s =>
            matchesTarget(s.id) || matchesTarget(s.studentId)
              ? { ...s, status: 'archived' as const }
              : s
          )
        };
        updatedDb = logAuditAction(
          updatedDb,
          'STUDENT_ARCHIVED',
          `Archived student ${deletingStudent.nameEn} (ID: ${deletingStudent.studentId})`
        );
      }

      onUpdateDb(updatedDb);
      setDeleteFeedback({
        type: 'success',
        message: isPermanent
          ? `Student "${deletingStudent.nameEn}" (${deletingStudent.studentId}) was permanently deleted from the directory.`
          : `Student "${deletingStudent.nameEn}" (${deletingStudent.studentId}) was safely archived.`
      });
      setDeletingStudent(null);
      setDeleteConfirmText('');
    } catch (err: any) {
      setDeleteFeedback({ type: 'error', message: err.message || 'Error executing student deletion' });
    } finally {
      setIsDeletingLoading(false);
    }
  };

  const handleExportCsv = () => {
    const headers = [
      'Student ID',
      'Admission No',
      'Roll',
      'Name',
      'Date of Birth',
      "Father's Name",
      "Mother's Name",
      'Class',
      'Section',
      'Shift',
      'Group',
      'Gender',
      'Blood Group',
      'Guardian',
      'Phone',
      'Dues BDT'
    ];
    const rows = filteredStudents.map(s => {
      const cls = db.classes.find(c => c.id === s.classId)?.nameEn || '';
      const sec = getSectionName(s.sectionId, s.classId, db);
      const rawDob = (s as any).dateOfBirth || (s as any).dob || '';
      const formattedDob = rawDob.includes('T') ? rawDob.split('T')[0] : rawDob;
      return [
        s.studentId,
        s.admissionNo,
        s.rollNo,
        s.nameEn,
        formattedDob,
        s.fatherName || '',
        s.motherName || '',
        cls,
        sec,
        s.shift || '',
        s.group || '',
        s.gender || '',
        s.bloodGroup || '',
        s.guardianName,
        s.guardianPhone,
        s.duesAmount || 0
      ];
    });
    downloadCsv(`Students_Register_${db.schoolSettings.currentAcademicYear}`, headers, rows);
  };

  const handleDownloadTemplateCsv = () => {
    const headers = [
      'Roll',
      'Student Name',
      'Class Name',
      'Section Name',
      'Gender',
      'Date of Birth',
      'Blood Group',
      "Father's Name",
      "Mother's Name",
      'Student Birth Reg No',
      'Guardian Name',
      'Guardian Phone',
      'Address',
      'Admission No',
      'Biometric Device ID',
      'Fingerprint Enrolled'
    ];
    const sampleRows = [
      ['1', 'Md. Shakib Al Hasan', 'Class 6', 'Section A', 'Male', '2012-03-15', 'B+', 'Khondokar Hasan', 'Shirin Akter', '20121234567890123', 'Khondokar Hasan', '+880 1711-123456', 'Dhaka', 'ADM-6001', '101', 'Yes'],
      ['2', 'Nusrat Jahan', 'Class 6', 'Section A', 'Female', '2012-07-22', 'N/A', 'Rafiqul Islam', 'Nasima Begum', '', 'Rafiqul Islam', '+880 1819-654321', 'Dhaka', 'ADM-6002', '102', 'No'],
      ['3', 'Tahmid Rahman', 'Class 7', 'Section B', 'Male', '2011-05-10', 'O+', 'Abdur Rahman', 'Fatema Khatun', '20119876543210987', 'Abdur Rahman', '+880 1912-987654', 'Dhaka', 'ADM-7001', '', 'No']
    ];
    downloadCsv('Student_Import_Template', headers, sampleRows);
  };

  const handleParseCsvFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setImportError('');
    setImportSuccess('');

    const reader = new FileReader();
    reader.onload = evt => {
      const text = (evt.target?.result as string) || '';

      const lines = text.split(/\r?\n/).filter(line => line.trim().length > 0);
      if (lines.length < 2) {
        setImportError('File must contain a header row and at least one student data row.');
        return;
      }

      const rawHeaders = lines[0].split(',').map(h => h.trim().toLowerCase().replace(/^"|"$/g, ''));
      const findCol = (predicate: (h: string) => boolean, defaultIndex: number): number => {
        const found = rawHeaders.findIndex(predicate);
        return found !== -1 ? found : defaultIndex;
      };

      const hasFatherCol = rawHeaders.some(h => h.includes('father'));
      const hasMotherCol = rawHeaders.some(h => h.includes('mother'));
      const isNewTemplate = hasFatherCol || hasMotherCol || rawHeaders.length >= 14;

      const rollIdx = findCol(h => h.includes('roll'), 0);
      const nameIdx = findCol(h => h.includes('student') || (h.includes('name') && !h.includes('class') && !h.includes('section') && !h.includes('father') && !h.includes('mother') && !h.includes('guardian')), 1);
      const classIdx = findCol(h => h.includes('class'), 2);
      const sectionIdx = findCol(h => h.includes('section'), 3);
      const genderIdx = findCol(h => h.includes('gender') || h.includes('sex'), 4);
      const dobIdx = findCol(h => (h.includes('birth') && !h.includes('reg')) || h.includes('dob'), 5);
      const bloodIdx = findCol(h => h.includes('blood'), 6);
      const fatherIdx = findCol(h => h.includes('father') || h.includes('baba') || h.includes('pita'), isNewTemplate ? 7 : -1);
      const motherIdx = findCol(h => h.includes('mother') || h.includes('ma') || h.includes('mata'), isNewTemplate ? 8 : -1);
      const birthRegIdx = findCol(h => h.includes('reg') || h.includes('brn') || h.includes('nid'), isNewTemplate ? 9 : -1);
      const guardianIdx = findCol(h => h.includes('guardian') && !h.includes('phone'), isNewTemplate ? 10 : 7);
      const phoneIdx = findCol(h => h.includes('phone') || h.includes('mobile') || h.includes('contact'), isNewTemplate ? 11 : 8);
      const addrIdx = findCol(h => h.includes('address') || h.includes('thikana'), isNewTemplate ? 12 : 9);
      const admNoIdx = findCol(h => h.includes('admission') || h.includes('adm'), isNewTemplate ? 13 : 10);
      const bioIdx = findCol(h => h.includes('biometric') || h.includes('bio') || h.includes('machine_pin'), -1);
      const fpIdx = findCol(h => h.includes('fingerprint') || h.includes('fp'), -1);

      const rows: Partial<Student>[] = [];
      for (let i = 1; i < lines.length; i++) {
        const parts = lines[i].split(',').map(p => p.trim().replace(/^"|"$/g, ''));
        const studentName = parts[nameIdx !== -1 ? nameIdx : 1];
        if (parts.length >= 2 && studentName) {
          const roll = parseInt(parts[rollIdx !== -1 ? rollIdx : 0]) || i;
          const className = parts[classIdx !== -1 ? classIdx : 2] || '';
          const sectionName = parts[sectionIdx !== -1 ? sectionIdx : 3] || 'Section A';
          const rawGender = parts[genderIdx !== -1 ? genderIdx : 4] || 'Male';
          const gender = (rawGender.toLowerCase() === 'female' ? 'Female' : 'Male') as 'Male' | 'Female';
          const dob = parts[dobIdx !== -1 ? dobIdx : 5] || '2011-01-01';
          const blood = parts[bloodIdx !== -1 ? bloodIdx : 6] || 'N/A';

          const father = fatherIdx !== -1 && parts[fatherIdx] ? parts[fatherIdx] : (parts[guardianIdx !== -1 ? guardianIdx : 7] || '');
          const mother = motherIdx !== -1 && parts[motherIdx] ? parts[motherIdx] : '';
          const birthRegNo = birthRegIdx !== -1 && parts[birthRegIdx] ? parts[birthRegIdx].trim() : '';

          const guardian = (guardianIdx !== -1 && parts[guardianIdx]) ? parts[guardianIdx] : (father || mother || 'Guardian');
          const phone = (phoneIdx !== -1 && parts[phoneIdx]) ? parts[phoneIdx] : '+880 17';
          const addr = (addrIdx !== -1 && parts[addrIdx]) ? parts[addrIdx] : 'Dhaka';
          const admNo = (admNoIdx !== -1 && parts[admNoIdx]) ? parts[admNoIdx] : `ADM-${Math.floor(10000 + Math.random() * 90000)}`;

          const bioDevId = bioIdx !== -1 && parts[bioIdx] ? parts[bioIdx].trim() : undefined;
          const fpRaw = fpIdx !== -1 && parts[fpIdx] ? parts[fpIdx].trim().toLowerCase() : '';
          const fpEnrolled = fpRaw === 'yes' || fpRaw === 'true' || fpRaw === '1';

          const matchedClass =
            db.classes.find(
              c =>
                isClassMatch(c.id, className) ||
                c.nameEn.toLowerCase() === className.toLowerCase() ||
                c.nameEn.toLowerCase().includes(className.toLowerCase())
            ) || db.classes[0];

          const classSections = getSectionsForClass(matchedClass?.id || '', db);
          const normSectionInput = normalizeSectionToken(sectionName);
          const matchedSection =
            classSections.find(
              s =>
                s.name.toLowerCase() === sectionName.toLowerCase() ||
                (s as any).nameEn?.toLowerCase() === sectionName.toLowerCase() ||
                normalizeSectionToken(s.name) === normSectionInput
            ) ||
            classSections[0] ||
            db.sections[0];

          rows.push({
            rollNo: roll,
            nameEn: studentName,
            classId: matchedClass?.id || 'c6',
            sectionId: matchedSection?.id || '',
            gender,
            dateOfBirth: dob,
            bloodGroup: blood,
            fatherName: father || undefined,
            motherName: mother || undefined,
            studentBirthRegNo: birthRegNo || undefined,
            guardianName: guardian,
            guardianPhone: phone,
            address: addr,
            admissionNo: admNo,
            photoUrl: '',
            status: 'active',
            duesAmount: 0,
            biometricDeviceId: bioDevId,
            biometric_device_id: bioDevId,
            fingerprintEnrolled: fpEnrolled,
            fingerprint_enrolled: fpEnrolled
          });
        }
      }

      setParsedImportRows(rows);
    };

    reader.readAsText(file);
  };

  const handleConfirmImport = () => {
    if (parsedImportRows.length === 0) {
      setImportError('No valid students to import.');
      return;
    }

    const newStudents: Student[] = parsedImportRows.map((row, idx) => {
      const targetClassId = row.classId || db.classes[0]?.id || 'c6';
      return {
        id: `std-${Date.now()}-${idx}`,
        studentId: `STD-${db.schoolSettings.currentAcademicYear}-${Math.floor(1000 + Math.random() * 9000)}`,
        admissionNo: row.admissionNo || `ADM-${Date.now()}-${idx}`,
        rollNo: row.rollNo || idx + 1,
        nameEn: row.nameEn || 'Student',
        dateOfBirth: row.dateOfBirth || '2011-01-01',
        gender: row.gender || 'Male',
        religion: 'Islam',
        bloodGroup: row.bloodGroup || 'N/A',
        classId: targetClassId,
        sectionId: resolveClassSectionId(targetClassId, row.sectionId || '', db),
        academicYear: db.schoolSettings.currentAcademicYear,
        admissionDate: new Date().toISOString().split('T')[0],
        fatherName: row.fatherName || undefined,
        motherName: row.motherName || undefined,
        studentBirthRegNo: row.studentBirthRegNo || undefined,
        guardianName: row.guardianName || row.fatherName || row.motherName || 'Guardian',
        guardianRelation: 'Father',
        guardianPhone: row.guardianPhone || '+880 17',
        address: row.address || 'Dhaka',
        photoUrl: '',
        status: 'active',
        duesAmount: 0,
        biometricDeviceId: row.biometricDeviceId || undefined,
        biometric_device_id: row.biometricDeviceId || undefined,
        fingerprintEnrolled: row.fingerprintEnrolled || false,
        fingerprint_enrolled: row.fingerprintEnrolled || false
      };
    });

    const updatedDb = logAuditAction(
      {
        ...db,
        students: [...(db.students || []), ...newStudents]
      },
      'BULK_STUDENT_IMPORT',
      `Imported ${newStudents.length} students via Excel/CSV file upload.`
    );

    onUpdateDb(updatedDb);
    setImportSuccess(`Successfully imported ${newStudents.length} students into the register!`);
    setParsedImportRows([]);
    setTimeout(() => {
      setIsImportModalOpen(false);
      setImportSuccess('');
    }, 1500);
  };

  const handleDownloadIdCardHtml = async (st: Student) => {
    const clsName = db.classes.find(c => c.id === st.classId)?.nameEn || 'Class';
    const secName = getSectionName(st.sectionId, st.classId, db);
    const qrDataUrl = await generateQrDataUrl(
      buildStudentQrPayload(st, { className: clsName, sectionName: secName }),
      320
    );
    const bodyContent = `
      <div style="width: 54mm; height: 85.6mm; margin: 0 auto; background: #ffffff; color: #0f172a; border-radius: 8px; border: 1px solid #cbd5e1; overflow: hidden; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; display: flex; flex-direction: column; justify-content: space-between; box-sizing: border-box; text-align: center;">
        <div style="background: #101b35; color: #ffffff; padding: 6px 8px 5px; border-bottom: 2px solid #f59e0b;">
          <h2 style="margin: 0; font-size: 8px; font-weight: 900; text-transform: uppercase; letter-spacing: -0.2px;">${db.schoolSettings.nameEn}</h2>
          <p style="margin: 1px 0 0; font-size: 6px; color: #93c5fd; font-family: monospace;">EIIN: ${db.schoolSettings.eiin || 'N/A'} • ${db.schoolSettings.boardName || 'Education Board'}</p>
          <div style="margin-top: 3px;"><span style="background: #f59e0b; color: #020617; font-size: 6px; font-weight: 800; padding: 1px 6px; border-radius: 999px; text-transform: uppercase; letter-spacing: 0.5px;">STUDENT ID CARD</span></div>
        </div>

        <div style="padding: 4px 6px; flex: 1; display: flex; flex-direction: column; justify-content: space-between;">
          <div style="margin: 1px auto 0;">
            ${st.photoUrl ? `<img src="${st.photoUrl}" style="width: 16mm; height: 18mm; border-radius: 4px; object-fit: cover; border: 1px solid #94a3b8; display: block; margin: 0 auto;" />` : `<div style="width: 16mm; height: 18mm; border-radius: 4px; background: #e2e8f0; color: #475569; font-size: 16px; font-weight: bold; line-height: 18mm; margin: 0 auto; border: 1px solid #cbd5e1;">${st.nameEn.charAt(0)}</div>`}
            ${st.bloodGroup ? `<div style="margin-top: 1px;"><span style="background: #fff1f2; color: #be123c; border: 1px solid #fecdd3; font-size: 5.5px; font-weight: 800; padding: 1px 3px; border-radius: 2px;">BG: ${st.bloodGroup}</span></div>` : ''}
          </div>

          <div style="margin: 1px 0;">
            <h3 style="margin: 0; font-size: 8.5px; font-weight: 800; text-transform: uppercase; color: #0f172a; line-height: 1.1;">${st.nameEn}</h3>
            ${st.nameBn ? `<div style="font-size: 6.5px; color: #475569; margin-top: 1px;">${st.nameBn}</div>` : ''}
          </div>

          <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 4px; padding: 3px 5px; text-align: left; font-size: 6.5px; line-height: 1.4; color: #334155;">
            <div style="display: flex; justify-content: space-between;"><span style="color: #64748b;">ID:</span><strong style="font-family: monospace; color: #0f172a;">${st.studentId}</strong></div>
            <div style="display: flex; justify-content: space-between;"><span style="color: #64748b;">Roll:</span><strong style="color: #1e3a8a;">#${st.rollNo}</strong></div>
            <div style="display: flex; justify-content: space-between;"><span style="color: #64748b;">Class:</span><strong style="color: #0f172a;">${clsName} (${secName})</strong></div>
          </div>

          ${qrDataUrl ? `
            <div style="margin: 1px auto 0;">
              <div style="background: #ffffff; padding: 2px; border: 1.5px solid #0f172a; border-radius: 4px; display: inline-block;">
                <img src="${qrDataUrl}" width="100" height="100" style="display: block;" />
              </div>
            </div>
          ` : ''}
        </div>

        <div style="background: #f1f5f9; padding: 2px 6px; font-size: 5.5px; color: #64748b; font-family: monospace; border-top: 1px solid #e2e8f0; display: flex; justify-content: space-between;">
          <span>SESSION: ${st.academicYear || db.schoolSettings.currentAcademicYear}</span>
          <span>NON-TRANSFERABLE</span>
        </div>
      </div>
    `;

    downloadHtmlDocument(`IDCard_${st.studentId}`, `${st.nameEn} - Student ID Card`, bodyContent);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-3.5 rounded-xl border border-gray-200 shadow-2xs no-print">
        <div className="flex items-center gap-2">
          <button
            onClick={() => setActiveTab('list')}
            className={`px-3.5 py-2 text-xs font-bold rounded-lg flex items-center gap-1.5 transition-colors cursor-pointer ${
              activeTab === 'list'
                ? 'bg-blue-600 text-white shadow-xs'
                : 'text-gray-600 hover:bg-gray-100'
            }`}
          >
            <Users className="w-4 h-4" />
            <span>Student Register ({(db.students || []).length} Students • Unlimited)</span>
          </button>
          <button
            onClick={() => setActiveTab('admission')}
            className={`px-3.5 py-2 text-xs font-bold rounded-lg flex items-center gap-1.5 transition-colors cursor-pointer ${
              activeTab === 'admission'
                ? 'bg-blue-600 text-white shadow-xs'
                : 'text-gray-600 hover:bg-gray-100'
            }`}
          >
            <UserPlus className="w-4 h-4" />
            <span>New Admission Form</span>
          </button>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => setIsImportModalOpen(true)}
            className="bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-xs font-bold px-3 py-2 rounded-lg flex items-center gap-1.5 border border-emerald-300 cursor-pointer shadow-xs transition-colors"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
            <span>Import Excel / CSV</span>
          </button>

          <button
            onClick={handleExportCsv}
            className="bg-gray-100 hover:bg-gray-200 text-gray-700 text-xs font-semibold px-3 py-2 rounded-lg flex items-center gap-1.5 border border-gray-300 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-gray-600" />
            <span>Download CSV</span>
          </button>

          <button
            onClick={() => setIsBulkIdModalOpen(true)}
            className="bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold px-3.5 py-2 rounded-lg flex items-center gap-1.5 shadow-xs cursor-pointer transition-colors"
            title="Generate & Print Class ID Cards"
          >
            <IdCard className="w-4 h-4 text-amber-300" />
            <span>Generate Class ID Cards</span>
          </button>

          {activeTab === 'list' && (
            <button
              onClick={() => setActiveTab('admission')}
              className="bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold px-3 py-2 rounded-lg flex items-center gap-1.5 shadow-xs cursor-pointer"
            >
              <UserPlus className="w-4 h-4" />
              <span>Admit Student</span>
            </button>
          )}
        </div>
      </div>

      {isQuotaReached && (
        <div className="bg-amber-50 border border-amber-300 text-amber-900 p-3.5 rounded-xl text-xs flex items-center gap-2 font-medium">
          <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
          <span>
            <strong>Student Quota Limit Reached ({(db.students || []).length} of {studentLimit} students).</strong> You cannot register more students without contacting the Super Administrator to upgrade your school quota.
          </span>
        </div>
      )}

      {activeTab === 'list' && (
        <div className="bg-white rounded-xl border border-gray-200 shadow-2xs overflow-hidden">
          <div className="p-4 border-b border-gray-100 flex flex-col sm:flex-row items-center justify-between gap-3">
            <div className="relative w-full sm:w-72">
              <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search by name, parent, roll, ID..."
                value={searchTerm}
                onChange={e => setSearchTerm(e.target.value)}
                className="w-full pl-9 pr-3 py-1.5 text-xs bg-gray-50 border border-gray-300 rounded-lg focus:outline-hidden focus:border-blue-500 focus:bg-white"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
              <Filter className="w-3.5 h-3.5 text-gray-400" />
              <select
                value={selectedClassId}
                onChange={e => {
                  const nextClassId = e.target.value;
                  setSelectedClassId(nextClassId);
                  setSelectedSectionId('');
                  if (!nextClassId) {
                    setSelectedGroup('');
                  }
                }}
                className="text-xs bg-white border border-gray-300 rounded-lg px-2.5 py-1.5 font-medium text-gray-700"
              >
                <option value="">Select Class</option>
                {(db.classes || []).map(c => (
                  <option key={c.id} value={c.id}>
                    {c.nameEn}
                  </option>
                ))}
              </select>

              <select
                value={selectedSectionId}
                disabled={!selectedClassId}
                onChange={e => setSelectedSectionId(e.target.value)}
                className="text-xs bg-white border border-gray-300 rounded-lg px-2.5 py-1.5 font-medium text-gray-700 disabled:bg-gray-100 disabled:text-gray-400"
              >
                <option value="">Select Section</option>
                {availableFilterSections.map(sec => (
                  <option key={sec.id} value={sec.id}>
                    {sec.name}
                  </option>
                ))}
              </select>

              <select
                value={selectedGroup}
                onChange={e => setSelectedGroup(e.target.value)}
                className="text-xs bg-white border border-gray-300 rounded-lg px-2.5 py-1.5 font-medium text-gray-700"
              >
                <option value="">Select Group</option>
                {(db.groups || []).map(grp => (
                  <option key={grp.id} value={grp.name}>
                    {grp.name}
                  </option>
                ))}
              </select>

              <select
                value={selectedShift}
                onChange={e => setSelectedShift(e.target.value)}
                className="text-xs bg-white border border-gray-300 rounded-lg px-2.5 py-1.5 font-medium text-gray-700"
              >
                <option value="">Select Shift</option>
                <option value="Morning">Morning</option>
                <option value="Day">Day</option>
                {(db.shifts || [])
                  .filter(sh => !sh.name.toLowerCase().includes('morning') && !sh.name.toLowerCase().includes('day'))
                  .map(sh => (
                    <option key={sh.id} value={sh.name}>
                      {sh.name}
                    </option>
                  ))}
              </select>

              <select
                value={selectedStatus}
                onChange={e => setSelectedStatus(e.target.value)}
                className="text-xs bg-white border border-gray-300 rounded-lg px-2.5 py-1.5 font-medium text-gray-700"
              >
                <option value="">Select Status</option>
                <option value="active">Active</option>
                <option value="archived">Archived</option>
              </select>
            </div>
          </div>

          {deleteFeedback && (
            <div className={`p-3 rounded-xl text-xs font-semibold flex items-center justify-between gap-2 border ${
              deleteFeedback.type === 'success'
                ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                : 'bg-red-50 text-red-800 border-red-300'
            }`}>
              <div className="flex items-center gap-2">
                {deleteFeedback.type === 'success' ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                ) : (
                  <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
                )}
                <span>{deleteFeedback.message}</span>
              </div>
              <button
                onClick={() => setDeleteFeedback(null)}
                className="p-1 hover:bg-black/5 rounded cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-gray-100 text-gray-600 uppercase font-semibold">
                <tr>
                  <th className="py-3 px-3">Roll</th>
                  <th className="py-3 px-3">Student Info & DOB</th>
                  <th className="py-3 px-3">Parents (Father / Mother)</th>
                  <th className="py-3 px-3">Class, Shift & Group</th>
                  <th className="py-3 px-3">Guardian Contact</th>
                  <th className="py-3 px-3">Admission No</th>
                  <th className="py-3 px-3 text-right">Fee Dues</th>
                  <th className="py-3 px-3 text-center">Status</th>
                  <th className="py-3 px-3 text-center">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {filteredStudents.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="py-8 text-center text-gray-400">
                      {hasActiveFilter
                        ? 'No student records found for the selected filter.'
                        : 'Select a Class or search at least 2 characters to view students.'}
                    </td>
                  </tr>
                ) : (
                  filteredStudents.map(student => {
                    const cls = (db.classes || []).find(c => c.id === student.classId);
                    const secLabel = getSectionName(student.sectionId, student.classId, db) || '-';
                    const rawDob = (student as any).dateOfBirth || (student as any).dob || '';
                    const formattedDob = rawDob.includes('T') ? rawDob.split('T')[0] : rawDob;
                    return (
                      <tr key={student.id} className="hover:bg-blue-50/40">
                        <td className="py-3 px-3 font-mono font-bold text-gray-900">
                          #{student.rollNo}
                        </td>
                        <td className="py-3 px-3">
                          <div className="flex items-center gap-2.5">
                            {student.photoUrl ? (
                              <img
                                src={student.photoUrl}
                                alt={student.nameEn}
                                className="w-8 h-8 rounded-full object-cover border border-gray-200 shrink-0"
                              />
                            ) : (
                              <div className="w-8 h-8 rounded-full bg-blue-100 text-blue-700 font-bold flex items-center justify-center border border-blue-200 text-xs shrink-0">
                                {student.nameEn.charAt(0) || 'S'}
                              </div>
                            )}
                            <div>
                              <div className="font-bold text-gray-900">{student.nameEn}</div>
                              <div className="text-[10px] text-gray-500 font-mono">
                                ID: {student.studentId}
                              </div>
                              {formattedDob && (
                                <div className="text-[10px] text-slate-600 font-mono mt-0.5">
                                  DOB: {formattedDob}
                                </div>
                              )}
                            </div>
                          </div>
                        </td>
                        <td className="py-3 px-3">
                          <div className="text-gray-900 font-medium">
                            <span className="text-[10px] text-gray-500 font-semibold">F:</span>{' '}
                            {student.fatherName || '-'}
                          </div>
                          <div className="text-gray-700 text-[11px] mt-0.5">
                            <span className="text-[10px] text-gray-500 font-semibold">M:</span>{' '}
                            {student.motherName || '-'}
                          </div>
                        </td>
                        <td className="py-3 px-3">
                          <div className="font-semibold text-gray-900">{cls?.nameEn || 'Class'}</div>
                          <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
                            <span className="text-[10px] text-gray-500">{secLabel}</span>
                            {student.shift && (
                              <span className="text-[9px] font-medium bg-slate-100 text-slate-700 px-1.5 py-0.2 rounded border border-slate-200">
                                {student.shift}
                              </span>
                            )}
                            {student.group && (
                              <span
                                className={`text-[9px] font-bold px-1.5 py-0.2 rounded ${
                                  student.group === 'Science'
                                    ? 'bg-blue-100 text-blue-800'
                                    : student.group === 'Humanities'
                                    ? 'bg-amber-100 text-amber-800'
                                    : 'bg-emerald-100 text-emerald-800'
                                }`}
                              >
                                {student.group}
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="py-3 px-3">
                          <div className="text-gray-900 font-medium">{student.guardianName}</div>
                          <div className="text-[10px] font-mono text-gray-500 flex items-center gap-1">
                            <Phone className="w-2.5 h-2.5 text-gray-400" />
                            {student.guardianPhone}
                          </div>
                        </td>
                        <td className="py-3 px-3 font-mono text-gray-600">
                          {student.admissionNo}
                        </td>
                        <td className="py-3 px-3 text-right font-mono font-bold">
                          {(student.duesAmount || 0) > 0 ? (
                            <span className="text-red-600">৳{student.duesAmount}</span>
                          ) : (
                            <span className="text-emerald-600">৳0</span>
                          )}
                        </td>
                        <td className="py-3 px-3 text-center">
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                              student.status === 'active'
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-gray-100 text-gray-600'
                            }`}
                          >
                            {student.status}
                          </span>
                        </td>
                        <td className="py-3 px-3 text-center">
                          <div className="flex items-center justify-center gap-1">
                            <button
                              onClick={() => setViewingStudent(student)}
                              className="p-1.5 text-blue-600 hover:bg-blue-50 rounded"
                              title="View Details"
                            >
                              <Eye className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={() => setEditingStudent({ ...student })}
                              className="p-1.5 text-indigo-600 hover:bg-indigo-50 rounded"
                              title="Edit Student Profile & Group"
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={() => setIdCardStudent(student)}
                              className="p-1.5 text-purple-600 hover:bg-purple-50 rounded"
                              title="Student ID Card"
                            >
                              <IdCard className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={() => setTestimonialStudent(student)}
                              className="p-1.5 text-emerald-600 hover:bg-emerald-50 rounded cursor-pointer"
                              title="Academic Testimonial / Character Certificate"
                            >
                              <Award className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={() => {
                                setDeletingStudent(student);
                                setDeleteConfirmText('');
                                setDeleteFeedback(null);
                                const hasRecords =
                                  (db.marks?.some(m => m.studentId === student.id || m.studentId === student.studentId)) ||
                                  ((db as any).attendance?.some((a: any) => a.studentId === student.id || a.studentId === student.studentId)) ||
                                  (db.feePayments?.some(f => f.studentId === student.id || f.studentId === student.studentId)) ||
                                  ((db as any).fees?.some((f: any) => f.studentId === student.id || f.studentId === student.studentId)) ||
                                  (db.results?.some(r => r.studentId === student.id || r.studentId === student.studentId));
                                setDeleteMode(hasRecords ? 'archive' : 'permanent');
                              }}
                              className="p-1.5 text-red-600 hover:bg-red-50 rounded cursor-pointer transition-colors"
                              title="Delete or Archive Student"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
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

      {activeTab === 'admission' && (
        <div className="bg-white rounded-2xl border border-gray-200 p-6 shadow-2xs max-w-4xl mx-auto space-y-6">
          <div className="border-b pb-4">
            <h3 className="text-base font-bold text-gray-900 flex items-center gap-2">
              <UserPlus className="w-5 h-5 text-blue-600" />
              Student Admission & Registration Form
            </h3>
            <p className="text-xs text-gray-500 mt-0.5">
              Enter academic enrollment, custom photo upload, personal details, and guardian contact for the student.
            </p>
          </div>

          {formSuccess && (
            <div className="mb-4 bg-emerald-50 border border-emerald-300 text-emerald-800 p-3 rounded-lg text-xs font-bold flex items-center gap-2">
              <Check className="w-4 h-4 text-emerald-600" />
              Student admitted successfully! Redirecting to register...
            </div>
          )}

          {admissionError && (
            <div className="mb-4 bg-red-50 border border-red-300 text-red-800 p-3 rounded-lg text-xs font-bold flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
                <span>{admissionError}</span>
              </div>
              <button
                type="button"
                onClick={() => setAdmissionError('')}
                className="p-1 hover:bg-black/5 rounded cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          <form onSubmit={handleAdmissionSubmit} className="space-y-6 text-xs">
            <div className="bg-gradient-to-r from-blue-50/60 to-indigo-50/60 p-4 sm:p-5 rounded-2xl border border-blue-200 space-y-3">
              <div className="flex flex-col sm:flex-row items-center gap-5">
                <div className="shrink-0 relative">
                  {formData.photoUrl ? (
                    <img
                      src={formData.photoUrl}
                      alt="Student"
                      className="w-24 h-28 rounded-xl object-cover border-2 border-blue-600 shadow-md bg-white"
                    />
                  ) : (
                    <div className="w-24 h-28 rounded-xl bg-white border-2 border-dashed border-blue-300 flex flex-col items-center justify-center text-blue-500 shadow-inner">
                      <Camera className="w-8 h-8 mb-1" />
                      <span className="text-[10px] font-bold text-center px-1">Upload Photo</span>
                    </div>
                  )}
                </div>

                <div className="space-y-2 flex-1 text-center sm:text-left">
                  <div>
                    <h4 className="font-bold text-gray-900 text-sm flex items-center justify-center sm:justify-start gap-1.5">
                      <Camera className="w-4 h-4 text-blue-600" />
                      <span>Student Passport Photo (Auto-Compressed)</span>
                    </h4>
                    <p className="text-[11px] text-gray-600 mt-0.5">
                      Select a photo from your computer or device. The photo will be automatically optimized to passport size (300x300px) and attached to the student&apos;s ID Card, Tabulation sheet, and Mark Sheet.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 pt-1">
                    <label className="bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs px-4 py-2 rounded-xl flex items-center gap-1.5 cursor-pointer shadow-xs transition-colors">
                      <Upload className="w-4 h-4" />
                      <span>Browse Photo From Device</span>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={async (e) => {
                          const file = e.target.files?.[0];
                          if (!file) return;
                          try {
                            const compressed = await compressImage(file, 300, 300, 0.8);
                            setFormData(prev => ({ ...prev, photoUrl: compressed }));
                          } catch (err: any) {
                            alert(err?.message || 'ছবি প্রসেস করতে ব্যর্থ হয়েছে।');
                          }
                        }}
                      />
                    </label>

                    {formData.photoUrl && (
                      <button
                        type="button"
                        onClick={() => setFormData(prev => ({ ...prev, photoUrl: '' }))}
                        className="bg-white border border-red-300 text-red-600 hover:bg-red-50 text-xs font-bold px-3 py-2 rounded-xl transition-colors cursor-pointer"
                      >
                        Remove Photo
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>

            <div className="bg-gray-50 p-4 rounded-xl border border-gray-200 space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="font-bold text-gray-900 uppercase tracking-wider text-[11px]">
                  2. Academic Placement & Session
                </h4>
                <span className="text-[11px] text-blue-700 bg-blue-50 border border-blue-200 px-2 py-0.5 rounded font-semibold">
                  Required: Select Academic Session
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
                <div className="bg-amber-50/70 p-2 rounded-lg border border-amber-200">
                  <label className="block font-bold text-amber-950 mb-1 flex items-center justify-between">
                    <span>Session *</span>
                    <span className="text-[10px] text-amber-700 font-semibold uppercase">Academic Year</span>
                  </label>
                  <select
                    required
                    value={formData.academicYear}
                    onChange={e => setFormData({ ...formData, academicYear: e.target.value })}
                    className="w-full bg-white border border-amber-300 rounded-lg p-2 font-bold text-amber-950 focus:ring-2 focus:ring-amber-500"
                  >
                    <option value="">-- Select Session --</option>
                    {(db.academicYears || []).map(ay => (
                      <option key={ay.id} value={ay.year}>
                        {ay.year}{ay.isCurrent ? ' (Current Session)' : ''}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-gray-700 mb-1">Class *</label>
                  <select
                    value={formData.classId}
                    onChange={e => {
                      const newClassId = e.target.value;
                      const newCls = db.classes.find(c => c.id === newClassId);
                      const validGroups = getGroupsForClass(newCls, db.groups);
                      const defaultGrp = validGroups.length > 0 ? validGroups[0].name : '';
                      const defaultSec = resolveClassSectionId(newClassId, '', db);
                      setFormData({
                        ...formData,
                        classId: newClassId,
                        sectionId: defaultSec,
                        group: defaultGrp
                      });
                    }}
                    className="w-full bg-white border border-gray-300 rounded-lg p-2 font-bold"
                  >
                    {(db.classes || []).map(c => (
                      <option key={c.id} value={c.id}>
                        {c.nameEn}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-gray-700 mb-1">Section *</label>
                  <select
                    value={formData.sectionId}
                    onChange={e => setFormData({ ...formData, sectionId: e.target.value })}
                    className="w-full bg-white border border-gray-300 rounded-lg p-2"
                  >
                    {getSectionsForClass(formData.classId, db).map(s => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-gray-700 mb-1">Shift *</label>
                  <select
                    value={formData.shift}
                    onChange={e => setFormData({ ...formData, shift: e.target.value })}
                    className="w-full bg-white border border-gray-300 rounded-lg p-2"
                  >
                    <option value="Morning">Morning</option>
                    <option value="Day">Day</option>
                    {(db.shifts || [])
                      .filter(sh => !sh.name.toLowerCase().includes('morning') && !sh.name.toLowerCase().includes('day'))
                      .map(sh => (
                        <option key={sh.id} value={sh.name}>
                          {sh.name}
                        </option>
                      ))}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-gray-700 mb-1">Roll Number *</label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={formData.rollNo}
                    onChange={e => setFormData({ ...formData, rollNo: parseInt(e.target.value) || 1 })}
                    className="w-full bg-white border border-gray-300 rounded-lg p-2 font-bold"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-gray-700 mb-1">Admission Number</label>
                  <input
                    type="text"
                    required
                    value={formData.admissionNo}
                    onChange={e => setFormData({ ...formData, admissionNo: e.target.value })}
                    className="w-full bg-gray-100 border border-gray-300 rounded-lg p-2 font-mono font-bold"
                  />
                </div>

                {(() => {
                  const currentCls = db.classes.find(c => c.id === formData.classId);
                  const validClassGroups = getGroupsForClass(currentCls, db.groups);
                  if (validClassGroups.length === 0) return null;

                  return (
                    <div className="col-span-full bg-indigo-50/70 border border-indigo-200 rounded-lg p-3">
                      <label className="block font-bold text-indigo-950 mb-1 flex items-center justify-between">
                        <span>Academic Group *</span>
                        <span className="text-[10px] text-indigo-700 font-semibold uppercase">
                          Stream for {currentCls?.nameEn}
                        </span>
                      </label>
                      <select
                        value={formData.group || validClassGroups[0]?.name || ''}
                        onChange={e => setFormData({ ...formData, group: e.target.value })}
                        className="w-full bg-white border border-indigo-300 rounded-lg p-2 font-bold text-indigo-900"
                      >
                        {validClassGroups.map(grp => (
                          <option key={grp.id} value={grp.name}>
                            {grp.name} ({grp.code || 'STREAM'})
                          </option>
                        ))}
                      </select>
                      <p className="text-[10px] text-indigo-700/80 mt-1">
                        Only groups assigned to {currentCls?.nameEn} are displayed. Primary and junior classes without group assignments do not require group selection.
                      </p>
                    </div>
                  );
                })()}
              </div>
            </div>

            <div className="space-y-3">
              <h4 className="font-bold text-gray-900 uppercase tracking-wider text-[11px]">
                3. Student Personal Information
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-gray-700 mb-1">Student Full Name *</label>
                  <input
                    type="text"
                    placeholder="e.g. Shakib Al Hasan"
                    required
                    value={formData.nameEn}
                    onChange={e => setFormData({ ...formData, nameEn: e.target.value })}
                    className="w-full border border-gray-300 rounded-lg p-2 font-bold"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-gray-700 mb-1">
                    Student's Birth Registration No <span className="text-gray-400 font-normal">(Optional)</span>
                    <span className="text-[10px] text-gray-500 font-normal ml-1">শিক্ষার্থীর জন্ম নিবন্ধন নম্বর</span>
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. 20101234567890123"
                    value={formData.studentBirthRegNo}
                    onChange={e => setFormData({ ...formData, studentBirthRegNo: e.target.value })}
                    className="w-full border border-gray-300 rounded-lg p-2 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-gray-700 mb-1">Date of Birth *</label>
                  <input
                    type="date"
                    required
                    value={formData.dateOfBirth}
                    onChange={e => setFormData({ ...formData, dateOfBirth: e.target.value })}
                    className="w-full border border-gray-300 rounded-lg p-2"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-gray-700 mb-1">Gender</label>
                  <select
                    value={formData.gender}
                    onChange={e => setFormData({ ...formData, gender: e.target.value as any })}
                    className="w-full border border-gray-300 rounded-lg p-2"
                  >
                    <option value="Male">Male</option>
                    <option value="Female">Female</option>
                    <option value="Other">Other</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-gray-700 mb-1">Blood Group</label>
                  <select
                    value={formData.bloodGroup}
                    onChange={e => setFormData({ ...formData, bloodGroup: e.target.value })}
                    className="w-full border border-gray-300 rounded-lg p-2"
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
              </div>
            </div>

            <div className="space-y-3">
              <h4 className="font-bold text-gray-900 uppercase tracking-wider text-[11px]">
                4. Parents & Guardian Information
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-2">
                <div>
                  <label className="block font-semibold text-gray-700 mb-1">
                    Father's Name * <span className="text-[10px] text-gray-500 font-normal">(পিতার নাম)</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Khondokar Hasan"
                    value={formData.fatherName}
                    onChange={e => setFormData({
                      ...formData,
                      fatherName: e.target.value,
                      guardianName: formData.guardianName || e.target.value
                    })}
                    className="w-full border border-gray-300 rounded-lg p-2 font-semibold"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-gray-700 mb-1">
                    Mother's Name * <span className="text-[10px] text-gray-500 font-normal">(মাতার নাম)</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Shirin Akter"
                    value={formData.motherName}
                    onChange={e => setFormData({ ...formData, motherName: e.target.value })}
                    className="w-full border border-gray-300 rounded-lg p-2 font-semibold"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-gray-700 mb-1">Primary Guardian Name *</label>
                  <input
                    type="text"
                    required
                    placeholder="Father/Mother/Guardian"
                    value={formData.guardianName}
                    onChange={e => setFormData({ ...formData, guardianName: e.target.value })}
                    className="w-full border border-gray-300 rounded-lg p-2"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-gray-700 mb-1">Relationship</label>
                  <input
                    type="text"
                    value={formData.guardianRelation}
                    onChange={e => setFormData({ ...formData, guardianRelation: e.target.value })}
                    className="w-full border border-gray-300 rounded-lg p-2"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-gray-700 mb-1">Contact Phone *</label>
                  <input
                    type="text"
                    required
                    value={formData.guardianPhone}
                    onChange={e => setFormData({ ...formData, guardianPhone: e.target.value })}
                    className="w-full border border-gray-300 rounded-lg p-2 font-mono"
                  />
                </div>
                <div className="sm:col-span-3">
                  <label className="block font-semibold text-gray-700 mb-1">Residential Address</label>
                  <input
                    type="text"
                    value={formData.address}
                    onChange={e => setFormData({ ...formData, address: e.target.value })}
                    className="w-full border border-gray-300 rounded-lg p-2"
                  />
                </div>
              </div>
            </div>

            <div className="space-y-3 bg-purple-50/50 p-4 rounded-xl border border-purple-100">
              <div className="flex items-center justify-between border-b border-purple-200 pb-2">
                <h4 className="font-bold text-purple-950 uppercase tracking-wider text-[11px] flex items-center gap-1.5">
                  <Fingerprint className="w-4 h-4 text-purple-600" />
                  <span>5. Biometric & Smart Attendance Integration (Optional)</span>
                </h4>
                <span className="text-[10px] bg-purple-200/70 text-purple-800 font-bold px-2 py-0.5 rounded">
                  ZKTeco & USB Reader
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-gray-700 mb-1">
                    Biometric Machine User ID / Device PIN (Optional)
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. 101, 102 (ZKTeco machine User PIN)"
                    value={formData.biometricDeviceId}
                    onChange={e => setFormData({ ...formData, biometricDeviceId: e.target.value })}
                    className="w-full border border-purple-200 bg-white rounded-lg p-2 font-mono"
                  />
                  <span className="text-[10px] text-gray-500 mt-1 block">
                    Optional. Matches attendance events ingested from ZKTeco LAN clocks, biometric devices, or Webhooks.
                  </span>
                </div>
                <div className="flex flex-col justify-start">
                  <label className="block font-semibold text-gray-700 mb-1">
                    Desktop USB Reader Status
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer p-2 bg-white rounded-lg border border-purple-200">
                    <input
                      type="checkbox"
                      checked={formData.fingerprintEnrolled}
                      onChange={e => setFormData({ ...formData, fingerprintEnrolled: e.target.checked })}
                      className="w-4 h-4 text-purple-600 rounded border-gray-300 focus:ring-purple-500 cursor-pointer"
                    />
                    <span className="font-semibold text-gray-800 text-xs">
                      Fingerprint Enrolled on Local Fingerprint Scanner
                    </span>
                  </label>
                  <span className="text-[10px] text-gray-500 mt-1">
                    Check if fingerprint template is recorded for local desktop USB scanner roll call.
                  </span>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 pt-4 border-t border-gray-200">
              <button
                type="button"
                onClick={() => setActiveTab('list')}
                className="px-4 py-2 border border-gray-300 rounded-lg text-gray-700 font-semibold hover:bg-gray-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isQuotaReached}
                className={`px-6 py-2.5 text-white font-bold rounded-xl shadow-md cursor-pointer ${
                  isQuotaReached ? 'bg-gray-400 cursor-not-allowed' : 'bg-blue-600 hover:bg-blue-500'
                }`}
              >
                Save & Admit Student
              </button>
            </div>
          </form>
        </div>
      )}

      {isImportModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-2xl w-full p-6 shadow-2xl border border-gray-200 max-h-[90vh] overflow-y-auto space-y-4 text-xs">
            <div className="flex items-center justify-between border-b pb-3">
              <div>
                <h3 className="text-base font-bold text-gray-900 flex items-center gap-2">
                  <FileSpreadsheet className="w-5 h-5 text-emerald-600" />
                  Import Student Data (Excel / CSV)
                </h3>
                <p className="text-xs text-gray-500">
                  Bulk import student profiles, roll numbers, and contacts from an Excel or CSV file.
                </p>
              </div>
              <button
                onClick={() => {
                  setIsImportModalOpen(false);
                  setParsedImportRows([]);
                  setImportError('');
                }}
                className="text-gray-400 hover:text-gray-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="bg-emerald-50 border border-emerald-200 p-3 rounded-xl flex items-center justify-between">
              <div>
                <span className="font-bold text-emerald-900 block">Sample CSV Template</span>
                <span className="text-[11px] text-emerald-700">Download the pre-formatted template with all columns.</span>
              </div>
              <button
                type="button"
                onClick={handleDownloadTemplateCsv}
                className="bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs px-3 py-1.5 rounded-lg flex items-center gap-1 shadow-xs cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download Template</span>
              </button>
            </div>

            <div className="border-2 border-dashed border-gray-300 rounded-xl p-5 text-center bg-gray-50 hover:bg-blue-50/40 transition-colors">
              <input
                type="file"
                accept=".csv,.txt"
                id="student-csv-file"
                className="hidden"
                onChange={handleParseCsvFile}
              />
              <label htmlFor="student-csv-file" className="cursor-pointer space-y-2 block">
                <Upload className="w-8 h-8 text-blue-600 mx-auto" />
                <span className="font-bold text-gray-800 block">
                  Click to select CSV / Excel exported file
                </span>
                <span className="text-[11px] text-gray-500 block">
                  Supports UTF-8 CSV with student names, rolls, and classes
                </span>
              </label>
            </div>

            {importError && (
              <div className="p-3 bg-red-50 border border-red-200 text-red-800 rounded-xl flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
                <span>{importError}</span>
              </div>
            )}

            {importSuccess && (
              <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>{importSuccess}</span>
              </div>
            )}

            {parsedImportRows.length > 0 && (
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-gray-700">
                    Preview Parsed Students ({parsedImportRows.length} records ready):
                  </span>
                  <span className="text-[11px] text-emerald-700 font-bold">
                    Quota: ∞ Unlimited
                  </span>
                </div>

                <div className="max-h-48 overflow-y-auto border rounded-xl">
                  <table className="w-full text-[11px] text-left">
                    <thead className="bg-gray-100 text-gray-700 sticky top-0">
                      <tr>
                        <th className="p-2">Roll</th>
                        <th className="p-2">Name</th>
                        <th className="p-2">Class</th>
                        <th className="p-2">Section</th>
                        <th className="p-2">Father's Name</th>
                        <th className="p-2">Mother's Name</th>
                        <th className="p-2">Birth Reg No</th>
                        <th className="p-2">Guardian & Phone</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y">
                      {parsedImportRows.map((r, i) => (
                        <tr key={i} className="hover:bg-gray-50">
                          <td className="p-2 font-mono font-bold">#{r.rollNo}</td>
                          <td className="p-2 font-semibold text-gray-900">{r.nameEn}</td>
                          <td className="p-2">{(db.classes || []).find(c => c.id === r.classId)?.nameEn || 'Class'}</td>
                          <td className="p-2">{getSectionName(r.sectionId, r.classId, db)}</td>
                          <td className="p-2 text-slate-800 font-medium">{r.fatherName || '-'}</td>
                          <td className="p-2 text-slate-800 font-medium">{r.motherName || '-'}</td>
                          <td className="p-2 font-mono text-slate-600">{r.studentBirthRegNo || '-'}</td>
                          <td className="p-2 font-mono">
                            <div>{r.guardianName}</div>
                            <div className="text-[10px] text-gray-500">{r.guardianPhone}</div>
                          </td>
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
                disabled={parsedImportRows.length === 0}
                onClick={handleConfirmImport}
                className={`px-5 py-2 rounded-xl text-white font-bold flex items-center gap-1.5 cursor-pointer shadow-xs ${
                  parsedImportRows.length > 0 ? 'bg-emerald-600 hover:bg-emerald-500' : 'bg-gray-300 cursor-not-allowed'
                }`}
              >
                <Check className="w-4 h-4" />
                <span>Confirm & Import ({parsedImportRows.length})</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {viewingStudent && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-gray-200 space-y-4 text-xs">
            <div className="flex items-center justify-between border-b pb-3">
              <h3 className="text-sm font-bold text-gray-900">Student Profile</h3>
              <button onClick={() => setViewingStudent(null)} className="text-gray-400 hover:text-gray-700">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex items-center gap-4 bg-blue-50 p-4 rounded-xl border border-blue-100">
              {viewingStudent.photoUrl ? (
                <img
                  src={viewingStudent.photoUrl}
                  alt={viewingStudent.nameEn}
                  className="w-16 h-16 rounded-xl object-cover border-2 border-blue-500 shadow-md shrink-0"
                />
              ) : (
                <div className="w-16 h-16 rounded-xl bg-blue-600 text-white font-black text-xl flex items-center justify-center shadow-md shrink-0">
                  {viewingStudent.nameEn.charAt(0) || 'S'}
                </div>
              )}
              <div>
                <h4 className="text-base font-bold text-gray-900">{viewingStudent.nameEn}</h4>
                <p className="text-xs text-blue-700 font-mono font-bold">
                  Roll: #{viewingStudent.rollNo} • ID: {viewingStudent.studentId}
                </p>
                <p className="text-[11px] text-gray-500 mt-0.5">
                  Admission No: {viewingStudent.admissionNo} • Session: {viewingStudent.academicYear}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 bg-gray-50 p-3 rounded-xl">
              <div>
                <span className="text-gray-500 block">Class & Section:</span>
                <strong className="text-gray-900">
                  {(db.classes || []).find(c => c.id === viewingStudent.classId)?.nameEn} •{' '}
                  {getSectionName(viewingStudent.sectionId, viewingStudent.classId, db)}
                </strong>
                {viewingStudent.shift && (
                  <span className="block mt-0.5 text-gray-700 font-semibold">
                    Shift: {viewingStudent.shift}
                  </span>
                )}
                {viewingStudent.group && (
                  <span className="block mt-0.5 font-bold text-indigo-700">
                    Group: {viewingStudent.group}
                  </span>
                )}
              </div>
              <div>
                <span className="text-gray-500 block">Blood Group & Gender:</span>
                <strong className="text-gray-900">{viewingStudent.bloodGroup} • {viewingStudent.gender}</strong>
              </div>
              <div>
                <span className="text-gray-500 block">Date of Birth:</span>
                <strong className="text-gray-900 font-mono">{viewingStudent.dateOfBirth || '-'}</strong>
              </div>
              <div>
                <span className="text-gray-500 block">Guardian:</span>
                <strong className="text-gray-900">{viewingStudent.guardianName} ({viewingStudent.guardianRelation})</strong>
              </div>
              <div>
                <span className="text-gray-500 block">Contact Phone:</span>
                <strong className="text-gray-900 font-mono">{viewingStudent.guardianPhone}</strong>
              </div>
              {viewingStudent.fatherName && (
                <div>
                  <span className="text-gray-500 block">Father's Name:</span>
                  <strong className="text-gray-900">{viewingStudent.fatherName}</strong>
                </div>
              )}
              {viewingStudent.motherName && (
                <div>
                  <span className="text-gray-500 block">Mother's Name:</span>
                  <strong className="text-gray-900">{viewingStudent.motherName}</strong>
                </div>
              )}
              {viewingStudent.studentBirthRegNo && (
                <div className="col-span-2">
                  <span className="text-gray-500 block">Student Birth Registration No:</span>
                  <strong className="text-gray-900 font-mono">{viewingStudent.studentBirthRegNo}</strong>
                </div>
              )}
              <div className="col-span-2">
                <span className="text-gray-500 block">Address:</span>
                <strong className="text-gray-900">{viewingStudent.address}</strong>
              </div>
            </div>

            <div className="flex justify-end pt-2 border-t">
              <button
                onClick={() => setViewingStudent(null)}
                className="px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-800 rounded-lg font-bold"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {idCardStudent && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-gray-200">
            <div className="flex items-center justify-between border-b pb-3 mb-4 no-print">
              <h3 className="text-sm font-bold text-gray-900 flex items-center gap-2">
                <IdCard className="w-4 h-4 text-purple-600" />
                Student ID Card Preview
              </h3>
              <button onClick={() => setIdCardStudent(null)} className="p-1 text-gray-400 hover:text-gray-700">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div id="student-id-card-print-area" className="mx-auto w-[240px] rounded-xl border border-blue-900/40 bg-white text-slate-900 shadow-xl overflow-hidden flex flex-col justify-between mb-5 text-center" style={{ minHeight: '380px' }}>
              <div className="bg-[#101b35] text-white p-2 border-b-2 border-amber-400">
                <div className="text-[10px] font-black uppercase tracking-tight text-white leading-tight">
                  {db.schoolSettings.nameEn}
                </div>
                <div className="text-[7.5px] text-blue-200 font-mono tracking-tight mt-0.5">
                  EIIN: {db.schoolSettings.eiin || 'N/A'} • {db.schoolSettings.boardName || 'Dhaka'}
                </div>
                <div className="mt-0.5">
                  <span className="inline-block bg-amber-400 text-slate-950 text-[7.5px] font-black px-2 py-0.5 rounded-full tracking-wider uppercase">
                    STUDENT IDENTITY CARD
                  </span>
                </div>
              </div>

              <div className="p-2 flex flex-col items-center justify-between flex-1 bg-gradient-to-b from-white to-slate-50 space-y-1">
                <div className="flex flex-col items-center">
                  <div className="w-16 h-18 rounded-md border border-slate-300 overflow-hidden bg-slate-100 flex items-center justify-center shadow-xs">
                    {idCardStudent.photoUrl ? (
                      <img
                        src={idCardStudent.photoUrl}
                        alt={idCardStudent.nameEn}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full bg-blue-100 text-blue-900 font-black text-lg flex items-center justify-center">
                        {idCardStudent.nameEn.charAt(0) || 'S'}
                      </div>
                    )}
                  </div>
                  {idCardStudent.bloodGroup && (
                    <span className="mt-0.5 inline-block px-1.5 py-0.2 bg-rose-50 text-rose-700 border border-rose-200 rounded text-[7.5px] font-black">
                      BG: {idCardStudent.bloodGroup}
                    </span>
                  )}
                </div>

                <div className="w-full">
                  <h4 className="text-[11px] font-black uppercase tracking-tight text-slate-900 leading-tight">
                    {idCardStudent.nameEn}
                  </h4>
                  {idCardStudent.nameBn && (
                    <p className="text-[8.5px] text-slate-600 font-medium">
                      {idCardStudent.nameBn}
                    </p>
                  )}

                  <div className="bg-slate-50 border border-slate-200 rounded-lg p-1.5 mt-1 text-left text-[8.5px] space-y-0.5 text-slate-700">
                    <div className="flex justify-between">
                      <span className="text-slate-500">Student ID:</span>
                      <span className="font-mono font-bold text-slate-900">{idCardStudent.studentId}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">Roll No:</span>
                      <span className="font-bold text-blue-900">#{idCardStudent.rollNo}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">Class & Sec:</span>
                      <span className="font-bold text-slate-800">
                        {(db.classes || []).find(c => c.id === idCardStudent.classId)?.nameEn} • {getSectionName(idCardStudent.sectionId, idCardStudent.classId, db)}
                        {idCardStudent.group ? ` (${idCardStudent.group})` : ''}
                      </span>
                    </div>
                    {idCardStudent.guardianPhone && (
                      <div className="flex justify-between">
                        <span className="text-slate-500">Emergency:</span>
                        <span className="font-mono font-bold text-slate-900">{idCardStudent.guardianPhone}</span>
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex flex-col items-center justify-center pt-0.5">
                  <div className="p-1.5 bg-white border-2 border-slate-900 rounded-xl shadow-xs flex items-center justify-center">
                    <StudentQrCode
                      student={idCardStudent}
                      size={105}
                      showLabel={false}
                    />
                  </div>
                  <span className="text-[8.5px] font-mono font-bold text-slate-900 mt-0.5 tracking-tight">
                    {idCardStudent.studentId}
                  </span>
                </div>
              </div>

              <div className="bg-slate-100 border-t border-slate-200 px-2 py-0.5 text-[7.5px] font-mono text-slate-500 flex justify-between">
                <span>SESSION: {idCardStudent.academicYear || db.schoolSettings.currentAcademicYear}</span>
                <span>NON-TRANSFERABLE</span>
              </div>
            </div>

            <div className="flex justify-end gap-2 no-print">
              <button
                onClick={() => handleDownloadIdCardHtml(idCardStudent)}
                className="bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold px-4 py-2 rounded-lg flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-4 h-4" />
                Download ID Card (.html)
              </button>
              <button
                onClick={() => printElement('student-id-card-print-area', `${idCardStudent.nameEn} - Student ID Card`)}
                className="bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold px-4 py-2 rounded-lg flex items-center gap-1.5 cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                Print
              </button>
              <button
                onClick={() => setIdCardStudent(null)}
                className="bg-gray-200 hover:bg-gray-300 text-gray-800 text-xs font-semibold px-4 py-2 rounded-lg cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {testimonialStudent && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-2xl w-full p-6 shadow-2xl border border-gray-200 max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b pb-3 mb-4 no-print">
              <h3 className="text-sm font-bold text-gray-900 flex items-center gap-2">
                <Award className="w-4 h-4 text-emerald-600" />
                Official Academic Testimonial & Character Certificate
              </h3>
              <button onClick={() => setTestimonialStudent(null)} className="p-1 text-gray-400 hover:text-gray-700 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div
              id="testimonial-print-area"
              className="bg-white border-8 border-double border-emerald-900 p-8 rounded-xl text-gray-900 space-y-6 shadow-xs relative"
            >
              <div className="text-center border-b-2 border-emerald-800 pb-4">
                <h2 className="text-xl md:text-2xl font-black uppercase text-emerald-950 tracking-wider">
                  {db.schoolSettings.nameEn}
                </h2>
                <p className="text-xs text-gray-600 mt-1">
                  {db.schoolSettings.address} &bull; EIIN: <span className="font-mono font-bold">{db.schoolSettings.eiin}</span> &bull; Board: {db.schoolSettings.boardName}
                </p>
                <div className="mt-3 inline-block bg-emerald-900 text-amber-200 font-extrabold text-xs uppercase px-5 py-1 rounded-full tracking-widest shadow-xs">
                  ACADEMIC TESTIMONIAL & CONDUCT CERTIFICATE
                </div>
              </div>

              <div className="flex justify-between text-xs text-gray-600 font-mono border-b pb-2">
                <span>Ref: <strong className="text-gray-900">TEST-{db.schoolSettings.currentAcademicYear}-{testimonialStudent.rollNo}</strong></span>
                <span>Date of Issue: <strong className="text-gray-900">{new Date().toLocaleDateString('en-GB')}</strong></span>
              </div>

              <div className="text-sm leading-relaxed text-gray-800 text-justify space-y-4">
                <p>
                  This is to certify that <strong className="text-emerald-950 text-base">{testimonialStudent.nameEn}</strong>,
                  son / daughter of <strong>{testimonialStudent.guardianName || 'Guardian'}</strong>,
                  bearing Student ID <span className="font-mono font-bold text-gray-900">{testimonialStudent.studentId}</span> and
                  Class Roll No. <strong className="text-gray-900">#{testimonialStudent.rollNo}</strong>,
                  is/was a bonafide student of this institution in{' '}
                  <strong>{(db.classes || []).find(c => c.id === testimonialStudent.classId)?.nameEn || 'Class'}</strong>{' '}
                  ({getSectionName(testimonialStudent.sectionId, testimonialStudent.classId, db)})
                  {testimonialStudent.group ? ` (${testimonialStudent.group} Group)` : ''} during the academic session{' '}
                  <strong className="text-blue-900">{testimonialStudent.academicYear || db.schoolSettings.currentAcademicYear}</strong>.
                </p>
                <p>
                  To the best of our institutional ledger records and observations, he / she bears a good moral character and demonstrated keen academic diligence, exemplary behavior, and active co-curricular participation during his/her enrollment.
                </p>
                <p>
                  He / She has not been involved in any subversive activity against institutional discipline. We wish him / her continued success and distinguished accomplishments in all future academic pursuits.
                </p>
              </div>

              <div className="grid grid-cols-3 gap-4 pt-12 text-center text-xs">
                <div>
                  <div className="border-t border-gray-400 pt-1.5 font-bold text-gray-700">Class Teacher</div>
                  <span className="text-[10px] text-gray-400">Verified</span>
                </div>
                <div className="flex flex-col items-center justify-center">
                  <div className="w-16 h-16 rounded-full border-2 border-dashed border-emerald-700/60 flex items-center justify-center text-[9px] font-black uppercase text-emerald-800 rotate-[-12deg]">
                    Official Seal
                  </div>
                </div>
                <div>
                  <div className="border-t border-gray-900 pt-1.5 font-extrabold text-gray-900">Headmaster / Principal</div>
                  <span className="text-[10px] text-gray-500 font-semibold">{db.schoolSettings.nameEn}</span>
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-4 no-print border-t mt-4">
              <button
                type="button"
                onClick={() => printElement('testimonial-print-area', `${testimonialStudent.nameEn} - Academic Testimonial`)}
                className="bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs px-5 py-2.5 rounded-xl flex items-center gap-1.5 shadow-xs cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                <span>Print Testimonial</span>
              </button>
              <button
                type="button"
                onClick={() => setTestimonialStudent(null)}
                className="bg-gray-200 hover:bg-gray-300 text-gray-800 text-xs font-semibold px-4 py-2.5 rounded-xl cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {editingStudent && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-gray-200 space-y-4 text-xs">
            <div className="flex items-center justify-between border-b pb-3">
              <h3 className="text-sm font-bold text-gray-900 flex items-center gap-2">
                <Edit2 className="w-4 h-4 text-indigo-600" />
                Edit Student Profile: {editingStudent.nameEn}
              </h3>
              <button onClick={() => setEditingStudent(null)} className="text-gray-400 hover:text-gray-700 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveEditStudent} className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div className="col-span-2">
                  <label className="block font-semibold text-gray-700 mb-1">Student Full Name *</label>
                  <input
                    type="text"
                    required
                    value={editingStudent.nameEn}
                    onChange={e => setEditingStudent({ ...editingStudent, nameEn: e.target.value })}
                    className="w-full border rounded-lg p-2 font-bold"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-gray-700 mb-1">Class</label>
                  <select
                    value={editingStudent.classId}
                    onChange={e => {
                      const nextClassId = e.target.value;
                      setEditingStudent({
                        ...editingStudent,
                        classId: nextClassId,
                        sectionId: resolveClassSectionId(nextClassId, '', db)
                      });
                    }}
                    className="w-full border rounded-lg p-2 font-bold"
                  >
                    {(db.classes || []).map(c => (
                      <option key={c.id} value={c.id}>
                        {c.nameEn}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-gray-700 mb-1">Section</label>
                  <select
                    value={editingStudent.sectionId}
                    onChange={e => setEditingStudent({ ...editingStudent, sectionId: e.target.value })}
                    className="w-full border rounded-lg p-2"
                  >
                    {getSectionsForClass(editingStudent.classId, db).map(s => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-gray-700 mb-1">Roll Number</label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={editingStudent.rollNo}
                    onChange={e => setEditingStudent({ ...editingStudent, rollNo: parseInt(e.target.value) || 1 })}
                    className="w-full border rounded-lg p-2 font-mono font-bold"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-gray-700 mb-1">Status</label>
                  <select
                    value={editingStudent.status}
                    onChange={e => setEditingStudent({ ...editingStudent, status: e.target.value as any })}
                    className="w-full border rounded-lg p-2 capitalize"
                  >
                    <option value="active">Active</option>
                    <option value="archived">Archived</option>
                    <option value="transferred">Transferred</option>
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-gray-700 mb-1">Shift</label>
                  <select
                    value={editingStudent.shift || 'Morning'}
                    onChange={e => setEditingStudent({ ...editingStudent, shift: e.target.value })}
                    className="w-full border rounded-lg p-2"
                  >
                    <option value="Morning">Morning</option>
                    <option value="Day">Day</option>
                    {(db.shifts || [])
                      .filter(sh => !sh.name.toLowerCase().includes('morning') && !sh.name.toLowerCase().includes('day'))
                      .map(sh => (
                        <option key={sh.id} value={sh.name}>
                          {sh.name}
                        </option>
                      ))}
                  </select>
                </div>

                {isSecondaryGroupClass(editingStudent.classId) && (
                  <div className="col-span-2 bg-indigo-50 border border-indigo-200 rounded-lg p-3">
                    <label className="block font-bold text-indigo-950 mb-1 flex items-center justify-between">
                      <span>Academic Group *</span>
                      <span className="text-[10px] text-indigo-700 font-semibold uppercase">Stream</span>
                    </label>
                    <select
                      value={editingStudent.group || (db.groups[0]?.name || 'Science')}
                      onChange={e => setEditingStudent({ ...editingStudent, group: e.target.value })}
                      className="w-full bg-white border border-indigo-300 rounded-lg p-2 font-bold text-indigo-900"
                    >
                      {(db.groups || []).map(grp => (
                        <option key={grp.id} value={grp.name}>
                          {grp.name}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div>
                  <label className="block font-semibold text-gray-700 mb-1">Father's Name</label>
                  <input
                    type="text"
                    value={editingStudent.fatherName || ''}
                    onChange={e => setEditingStudent({ ...editingStudent, fatherName: e.target.value })}
                    className="w-full border rounded-lg p-2 font-semibold"
                    placeholder="Father's Full Name"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-gray-700 mb-1">Mother's Name</label>
                  <input
                    type="text"
                    value={editingStudent.motherName || ''}
                    onChange={e => setEditingStudent({ ...editingStudent, motherName: e.target.value })}
                    className="w-full border rounded-lg p-2 font-semibold"
                    placeholder="Mother's Full Name"
                  />
                </div>

                <div className="col-span-2">
                  <label className="block font-semibold text-gray-700 mb-1">Student's Birth Registration No (Optional)</label>
                  <input
                    type="text"
                    value={editingStudent.studentBirthRegNo || ''}
                    onChange={e => setEditingStudent({ ...editingStudent, studentBirthRegNo: e.target.value })}
                    className="w-full border rounded-lg p-2 font-mono"
                    placeholder="e.g. 20101234567890123"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-gray-700 mb-1">Guardian Name</label>
                  <input
                    type="text"
                    value={editingStudent.guardianName}
                    onChange={e => setEditingStudent({ ...editingStudent, guardianName: e.target.value })}
                    className="w-full border rounded-lg p-2"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-gray-700 mb-1">Guardian Phone</label>
                  <input
                    type="text"
                    value={editingStudent.guardianPhone}
                    onChange={e => setEditingStudent({ ...editingStudent, guardianPhone: e.target.value })}
                    className="w-full border rounded-lg p-2 font-mono"
                  />
                </div>

                <div className="col-span-2">
                  <label className="block font-semibold text-gray-700 mb-1">Residential Address</label>
                  <input
                    type="text"
                    value={editingStudent.address}
                    onChange={e => setEditingStudent({ ...editingStudent, address: e.target.value })}
                    className="w-full border rounded-lg p-2"
                  />
                </div>

                <div className="col-span-2 bg-purple-50/60 p-3 rounded-xl border border-purple-200 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-purple-950 text-[11px] flex items-center gap-1.5">
                      <Fingerprint className="w-4 h-4 text-purple-600" />
                      Biometric Device Integration (Optional)
                    </span>
                    <span className="text-[10px] text-purple-700 bg-purple-100 px-2 py-0.5 rounded font-mono">
                      ZKTeco / USB Scanner
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <div>
                      <label className="block font-medium text-gray-700 mb-1 text-[11px]">
                        Biometric Machine PIN / User ID
                      </label>
                      <input
                        type="text"
                        value={editingStudent.biometricDeviceId || ''}
                        onChange={e => setEditingStudent({ ...editingStudent, biometricDeviceId: e.target.value })}
                        className="w-full border border-purple-200 bg-white rounded-lg p-1.5 font-mono text-xs"
                        placeholder="e.g. 101"
                      />
                    </div>
                    <div className="flex items-center pt-3 sm:pt-4">
                      <label className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={editingStudent.fingerprintEnrolled || false}
                          onChange={e => setEditingStudent({ ...editingStudent, fingerprintEnrolled: e.target.checked })}
                          className="w-4 h-4 text-purple-600 rounded border-gray-300 focus:ring-purple-500 cursor-pointer"
                        />
                        <span className="text-xs font-semibold text-gray-800">
                          Fingerprint Enrolled on USB Reader
                        </span>
                      </label>
                    </div>
                  </div>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t">
                <button
                  type="button"
                  onClick={() => setEditingStudent(null)}
                  className="px-4 py-2 border rounded-lg text-gray-700 font-semibold hover:bg-gray-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-indigo-600 hover:bg-indigo-500 text-white font-bold rounded-lg cursor-pointer shadow-xs"
                >
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {deletingStudent && (() => {
        const targetId = deletingStudent.id;
        const targetCode = deletingStudent.studentId;
        const marksCount = db.marks?.filter(m => m.studentId === targetId || m.studentId === targetCode).length || 0;
        const attendanceCount = ((db as any).attendance?.filter((a: any) => a.studentId === targetId || a.studentId === targetCode).length) || 0;
        const feesCount = (db.feePayments?.filter(f => f.studentId === targetId || f.studentId === targetCode).length || 0) +
                          (((db as any).fees?.filter((f: any) => f.studentId === targetId || f.studentId === targetCode).length) || 0);
        const resultsCount = db.results?.filter(r => r.studentId === targetId || r.studentId === targetCode).length || 0;
        const totalLinked = marksCount + attendanceCount + feesCount + resultsCount;
        const cls = (db.classes || []).find(c => c.id === deletingStudent.classId);
        const sec = (db.sections || []).find(s => s.id === deletingStudent.sectionId);
        const isPermanent = deleteMode === 'permanent';
        const isButtonDisabled = isDeletingLoading || (isPermanent && totalLinked > 0 && deleteConfirmText.trim().toUpperCase() !== 'DELETE');

        return (
          <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
            <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-gray-200 space-y-5 animate-in fade-in zoom-in-95 duration-150">
              <div className="flex items-start justify-between border-b pb-4">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-red-100 text-red-600 flex items-center justify-center font-bold shrink-0">
                    <Trash2 className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-gray-900">
                      {isPermanent ? 'Permanently Delete Student' : 'Archive Student Record'}
                    </h3>
                    <p className="text-xs text-gray-500">
                      Manage student directory entry and academic history records.
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => setDeletingStudent(null)}
                  className="text-gray-400 hover:text-gray-600 p-1 rounded-lg hover:bg-gray-100 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="bg-gray-50 p-4 rounded-xl border border-gray-200 flex items-center gap-4">
                {deletingStudent.photoUrl ? (
                  <img
                    src={deletingStudent.photoUrl}
                    alt={deletingStudent.nameEn}
                    className="w-14 h-16 rounded-lg object-cover border border-gray-300 shrink-0"
                  />
                ) : (
                  <div className="w-14 h-16 rounded-lg bg-blue-100 text-blue-700 font-extrabold text-xl flex items-center justify-center shrink-0 border border-blue-200">
                    {deletingStudent.nameEn.charAt(0)}
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <h4 className="font-bold text-gray-900 text-sm truncate">{deletingStudent.nameEn}</h4>
                  <div className="text-xs text-gray-600 space-y-0.5 mt-0.5 font-medium">
                    <p>
                      <span className="font-semibold text-gray-700">ID:</span> {deletingStudent.studentId} • <span className="font-semibold text-gray-700">Roll:</span> #{deletingStudent.rollNo}
                    </p>
                    <p>
                      <span className="font-semibold text-gray-700">Class:</span> {cls?.nameEn || deletingStudent.classId} {sec ? `(${sec.name})` : ''}
                    </p>
                    {deletingStudent.guardianName && (
                      <p className="text-[11px] text-gray-500 truncate">
                        Guardian: {deletingStudent.guardianName} ({deletingStudent.guardianPhone})
                      </p>
                    )}
                  </div>
                </div>
              </div>

              {totalLinked > 0 ? (
                <div className="bg-amber-50 border border-amber-300 rounded-xl p-4 text-xs space-y-3">
                  <div className="flex items-start gap-2.5 text-amber-900 font-bold">
                    <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                    <span>Existing Academic & Financial Records Detected</span>
                  </div>
                  <p className="text-amber-800 text-[11px] leading-relaxed">
                    This student has <strong>{totalLinked} associated institutional records</strong>:
                  </p>
                  <div className="grid grid-cols-2 gap-2 text-[11px]">
                    <span className="bg-white/80 px-2 py-1 rounded border border-amber-200 font-medium">
                      Exam Marks: <strong>{marksCount}</strong>
                    </span>
                    <span className="bg-white/80 px-2 py-1 rounded border border-amber-200 font-medium">
                      Attendance Logs: <strong>{attendanceCount}</strong>
                    </span>
                    <span className="bg-white/80 px-2 py-1 rounded border border-amber-200 font-medium">
                      Fee Invoices: <strong>{feesCount}</strong>
                    </span>
                    <span className="bg-white/80 px-2 py-1 rounded border border-amber-200 font-medium">
                      Published Results: <strong>{resultsCount}</strong>
                    </span>
                  </div>

                  <div className="pt-2 border-t border-amber-200 space-y-2">
                    <label className="flex items-start gap-2 cursor-pointer">
                      <input
                        type="radio"
                        name="deleteMode"
                        checked={deleteMode === 'archive'}
                        onChange={() => setDeleteMode('archive')}
                        className="mt-0.5 text-blue-600"
                      />
                      <div>
                        <span className="font-bold text-gray-900 block">Safe Archival (Recommended)</span>
                        <span className="text-[11px] text-gray-600">
                          Marks the student as Archived. Removes them from active directory rosters and filters, while preserving marksheet transcripts and fee ledger audits.
                        </span>
                      </div>
                    </label>

                    <label className="flex items-start gap-2 cursor-pointer pt-1">
                      <input
                        type="radio"
                        name="deleteMode"
                        checked={deleteMode === 'permanent'}
                        onChange={() => setDeleteMode('permanent')}
                        className="mt-0.5 text-red-600"
                      />
                      <div>
                        <span className="font-bold text-red-700 block">Permanent Deletion (Cascade)</span>
                        <span className="text-[11px] text-red-600">
                          Completely deletes the student and cascades removal of all associated exam marks, attendance, and fee history. Irreversible.
                        </span>
                      </div>
                    </label>
                  </div>

                  {isPermanent && (
                    <div className="pt-2 border-t border-amber-200 space-y-1.5">
                      <label className="block font-bold text-red-700 text-[11px]">
                        To confirm permanent deletion of this student and linked history, please type <span className="font-mono bg-red-100 px-1 py-0.5 rounded text-red-900 font-extrabold">DELETE</span> below:
                      </label>
                      <input
                        type="text"
                        value={deleteConfirmText}
                        onChange={e => setDeleteConfirmText(e.target.value)}
                        placeholder="Type DELETE to confirm"
                        className="w-full bg-white border border-red-300 rounded-lg p-2 text-xs font-mono font-bold text-red-900 focus:outline-hidden focus:ring-2 focus:ring-red-400"
                      />
                    </div>
                  )}
                </div>
              ) : (
                <div className="bg-emerald-50 border border-emerald-300 rounded-xl p-3.5 text-xs text-emerald-800 space-y-1">
                  <div className="flex items-center gap-2 font-bold text-emerald-900">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                    <span>Safe to Delete</span>
                  </div>
                  <p className="text-[11px]">
                    This student has no existing academic marks, attendance logs, or fee records. They can be safely deleted permanently without impacting historical records.
                  </p>
                </div>
              )}

              <div className="flex items-center justify-end gap-3 pt-3 border-t">
                <button
                  type="button"
                  onClick={() => setDeletingStudent(null)}
                  disabled={isDeletingLoading}
                  className="px-4 py-2 border border-gray-300 rounded-xl text-gray-700 font-semibold hover:bg-gray-50 text-xs cursor-pointer transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={executeStudentDelete}
                  disabled={isButtonDisabled}
                  className={`px-5 py-2 rounded-xl text-white font-bold text-xs flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer ${
                    isButtonDisabled
                      ? 'bg-gray-300 cursor-not-allowed text-gray-500'
                      : isPermanent
                        ? 'bg-red-600 hover:bg-red-700'
                        : 'bg-blue-600 hover:bg-blue-700'
                  }`}
                >
                  {isDeletingLoading ? (
                    <span>Processing...</span>
                  ) : (
                    <>
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>
                        {isPermanent ? 'Confirm Permanent Delete' : 'Confirm Archive Student'}
                      </span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {isBulkIdModalOpen && (
        <ErrorBoundary fallbackTitle="Bulk ID Card Generator">
          <BulkIdCardModal
            type="student"
            db={db}
            initialClassId={selectedClassId || undefined}
            onClose={() => setIsBulkIdModalOpen(false)}
          />
        </ErrorBoundary>
      )}
    </div>
  );
};
