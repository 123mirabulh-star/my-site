import React, { useState, useMemo } from 'react';
import {
  Users,
  Search,
  Filter,
  Edit3,
  CheckCircle2,
  AlertTriangle,
  X,
  Check,
  Download,
  Printer,
  Calendar,
  Layers,
  Clock,
  Boxes,
  IdCard,
  ShieldAlert,
  Camera,
  Upload
} from 'lucide-react';
import { Student } from '../types';
import { AppDatabase, logAuditAction, classSupportsGroups, getGroupsForClass, isShiftMatch } from '../services/storage';
import { downloadCsv } from '../utils/downloadHelper';
import { printElement } from '../utils/printHelper';
import { BulkIdCardModal } from './common/BulkIdCardModal';
import { ErrorBoundary } from './common/ErrorBoundary';

interface StudentInformationViewProps {
  db: AppDatabase;
  onUpdateDb: (updated: AppDatabase) => void;
}

export const StudentInformationView: React.FC<StudentInformationViewProps> = ({
  db,
  onUpdateDb
}) => {
  // 5 Filters (empty by default; require matching Class + dependent Section/Group, or Search)
  const [selectedClassId, setSelectedClassId] = useState<string>('');
  const [selectedShift, setSelectedShift] = useState<string>('');
  const [selectedSession, setSelectedSession] = useState<string>('');
  const [selectedGroup, setSelectedGroup] = useState<string>('');
  const [selectedSectionId, setSelectedSectionId] = useState<string>('');
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [isBulkIdModalOpen, setIsBulkIdModalOpen] = useState(false);

  // Editing state for Placement & Session correction + Date of Birth + Gender + Blood Group + Photo
  const [editingStudent, setEditingStudent] = useState<Student | null>(null);
  const [editForm, setEditForm] = useState<{
    classId: string;
    sectionId: string;
    shift: string;
    academicYear: string;
    group: string;
    dateOfBirth: string;
    gender: string;
    bloodGroup: string;
    photoUrl: string;
    syncDraftMarksSession: boolean;
  }>({
    classId: '',
    sectionId: '',
    shift: '',
    academicYear: '',
    group: '',
    dateOfBirth: '',
    gender: 'Male',
    bloodGroup: '',
    photoUrl: '',
    syncDraftMarksSession: false
  });
  const [editError, setEditError] = useState<string>('');
  const [successBanner, setSuccessBanner] = useState<string>('');

  // Determine current class object
  const currentClassObj = useMemo(() => {
    if (!selectedClassId) return null;
    return (db.classes || []).find(c => c.id === selectedClassId) || null;
  }, [selectedClassId, db.classes]);

  // Dynamic sections dependent on selected class
  const availableSections = useMemo(() => {
    if (!selectedClassId) return [];
    return (db.sections || []).filter(s => s.classId === selectedClassId);
  }, [selectedClassId, db.sections]);

  // Dynamic groups dependent on selected class
  const classSupportsGroupStream = currentClassObj ? classSupportsGroups(currentClassObj) : false;
  const availableGroups = useMemo(() => {
    if (!selectedClassId || !classSupportsGroupStream) return [];
    return getGroupsForClass(currentClassObj, db.groups || []);
  }, [selectedClassId, classSupportsGroupStream, currentClassObj, db.groups]);

  // Handle Class change to dynamically update dependent filters
  const handleClassChange = (newClassId: string) => {
    setSelectedClassId(newClassId);
    setSelectedSectionId('');
    setSelectedGroup('');
  };

  // Require matching dependent filters for the selected class (or explicit search query)
  const missingRequirements = useMemo(() => {
    if (searchTerm.trim()) return [];
    const missing: string[] = [];
    if (!selectedClassId) missing.push('Class');
    if (selectedClassId && availableSections.length > 0 && !selectedSectionId) {
      missing.push('Section');
    }
    if (selectedClassId && availableGroups.length > 0 && !selectedGroup) {
      missing.push('Group');
    }
    return missing;
  }, [searchTerm, selectedClassId, availableSections.length, selectedSectionId, availableGroups.length, selectedGroup]);

  const isFilterReady = missingRequirements.length === 0;

  // Filter student records only when required class-matched filters (or search) are selected
  const filteredStudents = useMemo(() => {
    if (!isFilterReady) return [];

    return (db.students || []).filter(student => {
      if (selectedSession && student.academicYear !== selectedSession) {
        return false;
      }

      if (selectedClassId && student.classId !== selectedClassId) {
        return false;
      }

      if (selectedShift && !isShiftMatch(student, selectedShift)) {
        return false;
      }

      if (selectedSectionId && student.sectionId !== selectedSectionId) {
        return false;
      }

      if (selectedGroup) {
        if (!student.group || student.group !== selectedGroup) {
          return false;
        }
      }

      if (searchTerm.trim()) {
        const query = searchTerm.trim().toLowerCase();
        const matchesName =
          (student.nameEn || '').toLowerCase().includes(query) ||
          (student.nameBn && student.nameBn.includes(query));
        const matchesRoll = String(student.rollNo || '').includes(query);
        const matchesId = (student.studentId || '').toLowerCase().includes(query);
        const matchesAdm = (student.admissionNo || '').toLowerCase().includes(query);
        if (!matchesName && !matchesRoll && !matchesId && !matchesAdm) {
          return false;
        }
      }

      return true;
    });
  }, [
    isFilterReady,
    db.students,
    selectedSession,
    selectedClassId,
    selectedShift,
    selectedSectionId,
    selectedGroup,
    searchTerm
  ]);

  // Start editing a student's placement, session, date of birth, gender, blood group & photo
  const handleOpenEdit = (student: Student) => {
    setEditingStudent(student);
    const cls = (db.classes || []).find(c => c.id === student.classId);
    const validGroups = getGroupsForClass(cls, db.groups || []);

    const rawDob = (student as any).dateOfBirth || (student as any).dob || '';
    const formattedDob = rawDob.includes('T') ? rawDob.split('T')[0] : rawDob;

    setEditForm({
      classId: student.classId,
      sectionId: student.sectionId,
      shift: student.shift || (db.shifts?.[0]?.name || 'Morning'),
      academicYear: student.academicYear || db.schoolSettings.currentAcademicYear,
      group: student.group || (validGroups[0]?.name || ''),
      dateOfBirth: formattedDob,
      gender: student.gender || 'Male',
      bloodGroup: (student as any).bloodGroup || (student as any).blood_group || '',
      photoUrl: student.photoUrl || '',
      syncDraftMarksSession: false
    });
    setEditError('');
  };

  // Compress & load selected student photo safely into editForm.photoUrl
  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      setEditError('Please select a valid image file (JPG, PNG, WEBP).');
      return;
    }

    setEditError('');
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxSize = 300;
        let width = img.width;
        let height = img.height;

        if (width > height) {
          if (width > maxSize) {
            height = Math.round((height * maxSize) / width);
            width = maxSize;
          }
        } else {
          if (height > maxSize) {
            width = Math.round((width * maxSize) / height);
            height = maxSize;
          }
        }

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0, width, height);
          const compressedDataUrl = canvas.toDataURL('image/jpeg', 0.8);
          setEditForm(prev => ({ ...prev, photoUrl: compressedDataUrl }));
        } else if (typeof reader.result === 'string') {
          setEditForm(prev => ({ ...prev, photoUrl: reader.result }));
        }
      };
      if (typeof reader.result === 'string') {
        img.src = reader.result;
      }
    };
    reader.readAsDataURL(file);
  };

  // Save student placement, session edit, date of birth, gender, blood group & photo
  const handleSaveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingStudent) return;
    setEditError('');

    const targetClass = (db.classes || []).find(c => c.id === editForm.classId);
    if (!targetClass) {
      setEditError('Selected class is invalid.');
      return;
    }

    if (!editForm.academicYear.trim()) {
      setEditError('Academic Session is required. Please select a valid session.');
      return;
    }

    const validSections = (db.sections || []).filter(s => s.classId === editForm.classId);
    if (validSections.length > 0 && !validSections.some(s => s.id === editForm.sectionId)) {
      setEditError(`The selected section is not compatible with class "${targetClass.nameEn}".`);
      return;
    }

    const validGroups = getGroupsForClass(targetClass, db.groups || []);
    let finalGroup: string | undefined = undefined;
    if (classSupportsGroups(targetClass) && validGroups.length > 0) {
      if (editForm.group && validGroups.some(g => g.name === editForm.group)) {
        finalGroup = editForm.group;
      } else {
        finalGroup = validGroups[0].name;
      }
    }

    const previousSession = editingStudent.academicYear;
    const isSessionChanged = previousSession !== editForm.academicYear.trim();
    const newSession = editForm.academicYear.trim();
    const previousDob = (editingStudent as any).dateOfBirth || (editingStudent as any).dob || '';
    const isDobChanged = previousDob !== editForm.dateOfBirth;
    const isGenderChanged = (editingStudent.gender || '') !== (editForm.gender || '');
    const previousBloodGroup = (editingStudent as any).bloodGroup || (editingStudent as any).blood_group || '';
    const isBloodGroupChanged = previousBloodGroup !== (editForm.bloodGroup || '');
    const isPhotoChanged = (editingStudent.photoUrl || '') !== (editForm.photoUrl || '');

    const updatedStudents = (db.students || []).map(s => {
      if (s.id === editingStudent.id) {
        return {
          ...s,
          classId: editForm.classId,
          sectionId: editForm.sectionId || validSections[0]?.id || s.sectionId,
          shift: editForm.shift,
          academicYear: newSession,
          group: finalGroup,
          dateOfBirth: editForm.dateOfBirth,
          gender: editForm.gender as any,
          bloodGroup: editForm.bloodGroup,
          photoUrl: editForm.photoUrl
        };
      }
      return s;
    });

    let updatedMarks = db.marks;
    if (isSessionChanged && editForm.syncDraftMarksSession) {
      updatedMarks = (db.marks || []).map(m => {
        if (m.studentId === editingStudent.id) {
          return {
            ...m,
            academicYear: newSession,
            classId: editForm.classId,
            group: finalGroup,
            shift: editForm.shift
          };
        }
        return m;
      });
    }

    let updatedDb: AppDatabase = {
      ...db,
      students: updatedStudents,
      marks: updatedMarks
    };

    const actionType = isSessionChanged ? 'STUDENT_SESSION_CORRECTED' : 'STUDENT_PLACEMENT_UPDATED';
    const auditDetails = `Corrected placement for ${editingStudent.nameEn} (${editingStudent.studentId}): Class=${targetClass.nameEn}, Section=${(db.sections || []).find(sec => sec.id === editForm.sectionId)?.name || 'N/A'}, Shift=${editForm.shift}, Session=${newSession}${isSessionChanged ? ` (changed from ${previousSession})` : ''}${finalGroup ? `, Group=${finalGroup}` : ''}${isDobChanged ? `, DOB=${editForm.dateOfBirth || 'Cleared'}` : ''}${isGenderChanged ? `, Gender=${editForm.gender}` : ''}${isBloodGroupChanged ? `, BloodGroup=${editForm.bloodGroup || 'N/A'}` : ''}${isPhotoChanged ? ', Photo Updated' : ''}`;

    updatedDb = logAuditAction(updatedDb, actionType, auditDetails);
    onUpdateDb(updatedDb);

    setEditingStudent(null);
    setSuccessBanner(`Student information for "${editingStudent.nameEn}" successfully updated and saved to database.`);
    setTimeout(() => setSuccessBanner(''), 4500);
  };

  // Export CSV
  const handleExportCsv = () => {
    if (filteredStudents.length === 0) {
      alert('No students matching current filters to export.');
      return;
    }
    const headers = ['Roll No', 'Student ID', 'Admission No', 'Name (English)', 'Date of Birth', 'Class', 'Section', 'Shift', 'Session', 'Group', 'Gender', 'Blood Group', 'Guardian', 'Phone', 'Status'];
    const rows = filteredStudents.map(s => [
      s.rollNo,
      s.studentId,
      s.admissionNo,
      s.nameEn,
      (s as any).dateOfBirth || (s as any).dob || '',
      (db.classes || []).find(c => c.id === s.classId)?.nameEn || s.classId,
      (db.sections || []).find(sec => sec.id === s.sectionId)?.name || s.sectionId,
      s.shift || 'Morning',
      s.academicYear,
      s.group || 'N/A',
      s.gender,
      (s as any).bloodGroup || (s as any).blood_group || '',
      s.guardianName,
      s.guardianPhone,
      s.status
    ]);
    const scopeTag = `${selectedSession || 'filtered'}_${selectedClassId || 'scope'}`;
    downloadCsv(`Student_Information_${scopeTag}`, headers, rows);
  };

  // Print list
  const handlePrint = () => {
    if (filteredStudents.length === 0) {
      alert('No students to print.');
      return;
    }
    const className = selectedClassId
      ? ((db.classes || []).find(c => c.id === selectedClassId)?.nameEn || '')
      : 'Filtered';
    printElement('student-information-print-area', `Student_Info_${selectedSession || 'Filtered'}_${className}`);
  };

  return (
    <div className="space-y-5 text-xs">
      {/* Header Bar */}
      <div className="bg-white p-5 rounded-2xl border border-gray-200 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-700 flex items-center justify-center font-bold">
              <IdCard className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-gray-900 flex items-center gap-2">
                <span>Student Information & Placement Directory</span>
                <span className="text-[11px] bg-blue-100 text-blue-800 font-semibold px-2 py-0.5 rounded-full">
                  Multi-Filter
                </span>
              </h3>
              <p className="text-xs text-gray-500 mt-0.5">
                Session-isolated student lookup, class and stream placement, and academic session correction.
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={handleExportCsv}
            className="bg-gray-100 hover:bg-gray-200 text-gray-800 font-bold px-3.5 py-2 rounded-lg flex items-center gap-1.5 border border-gray-300 cursor-pointer transition-colors"
          >
            <Download className="w-4 h-4 text-gray-600" />
            <span>Export CSV</span>
          </button>
          <button
            onClick={() => setIsBulkIdModalOpen(true)}
            className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold px-3.5 py-2 rounded-lg flex items-center gap-1.5 shadow-xs cursor-pointer transition-colors"
            title="Generate & Print 8-cards-per-A4 Class ID Cards"
          >
            <IdCard className="w-4 h-4 text-amber-300" />
            <span>Generate Class ID Cards</span>
          </button>
          <button
            onClick={handlePrint}
            className="bg-blue-600 hover:bg-blue-500 text-white font-bold px-4 py-2 rounded-lg flex items-center gap-1.5 shadow-xs cursor-pointer transition-colors"
          >
            <Printer className="w-4 h-4" />
            <span>Print Student List</span>
          </button>
        </div>
      </div>

      {/* Success Notification Banner */}
      {successBanner && (
        <div className="bg-emerald-50 border-2 border-emerald-400 text-emerald-950 p-4 rounded-xl flex items-center justify-between shadow-xs">
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
            <span className="font-bold">{successBanner}</span>
          </div>
          <button
            onClick={() => setSuccessBanner('')}
            className="text-emerald-700 hover:text-emerald-950 p-1 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* 5 Dynamic Filter Controls Card */}
      <div className="bg-white p-5 rounded-2xl border border-gray-200 shadow-2xs space-y-4">
        <div className="flex items-center justify-between border-b border-gray-200 pb-3">
          <div className="flex items-center gap-2 font-bold text-gray-800 text-sm">
            <Filter className="w-4 h-4 text-blue-600" />
            <span>Dynamic Academic Placement Filters</span>
          </div>
          <span className="text-[11px] text-gray-500">
            Showing <strong className="text-blue-900">{filteredStudents.length}</strong> matching students
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3">
          {/* 1. Class Select */}
          <div>
            <label className="block font-bold text-gray-700 mb-1 flex items-center gap-1">
              <Layers className="w-3.5 h-3.5 text-blue-600" />
              <span>1. Class Select *</span>
            </label>
            <select
              value={selectedClassId}
              onChange={e => handleClassChange(e.target.value)}
              className="w-full bg-gray-50 border border-gray-300 rounded-lg p-2 font-bold text-gray-900 focus:bg-white focus:ring-2 focus:ring-blue-500"
            >
              <option value="">Select Class</option>
              {(db.classes || []).map(c => (
                <option key={c.id} value={c.id}>
                  {c.nameEn}
                </option>
              ))}
            </select>
          </div>

          {/* 2. Shift Select */}
          <div>
            <label className="block font-bold text-gray-700 mb-1 flex items-center gap-1">
              <Clock className="w-3.5 h-3.5 text-purple-600" />
              <span>2. Shift Select</span>
            </label>
            <select
              value={selectedShift}
              onChange={e => setSelectedShift(e.target.value)}
              className="w-full bg-gray-50 border border-gray-300 rounded-lg p-2 font-bold text-gray-900 focus:bg-white focus:ring-2 focus:ring-purple-500"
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
          </div>

          {/* 3. Session Select */}
          <div className="bg-amber-50/60 p-1.5 rounded-lg border border-amber-200">
            <label className="block font-bold text-amber-950 mb-1 flex items-center justify-between">
              <span className="flex items-center gap-1">
                <Calendar className="w-3.5 h-3.5 text-amber-600" />
                <span>3. Session Select</span>
              </span>
              <span className="text-[10px] text-amber-700 font-semibold uppercase">Academic Year</span>
            </label>
            <select
              value={selectedSession}
              onChange={e => setSelectedSession(e.target.value)}
              className="w-full bg-white border border-amber-300 rounded-lg p-1.5 font-extrabold text-amber-950 focus:ring-2 focus:ring-amber-500"
            >
              <option value="">Select Session</option>
              {(db.academicYears || []).map(ay => (
                <option key={ay.id} value={ay.year}>
                  {ay.year} {ay.isCurrent ? '(Current)' : ''}
                </option>
              ))}
            </select>
          </div>

          {/* 4. Group Select (Required if selected class supports groups) */}
          <div>
            <label className="block font-bold text-gray-700 mb-1 flex items-center justify-between">
              <span className="flex items-center gap-1">
                <Boxes className="w-3.5 h-3.5 text-indigo-600" />
                <span>4. Group Select{availableGroups.length > 0 ? ' *' : ''}</span>
              </span>
              {currentClassObj && !classSupportsGroupStream && (
                <span className="text-[10px] text-gray-400 font-normal">N/A for class</span>
              )}
            </label>
            <select
              value={selectedGroup}
              disabled={!selectedClassId || availableGroups.length === 0}
              onChange={e => setSelectedGroup(e.target.value)}
              className={`w-full border rounded-lg p-2 font-bold ${
                !selectedClassId || availableGroups.length === 0
                  ? 'bg-gray-100 text-gray-400 border-gray-200 cursor-not-allowed'
                  : 'bg-gray-50 border-gray-300 text-gray-900 focus:bg-white focus:ring-2 focus:ring-indigo-500'
              }`}
            >
              <option value="">
                {!selectedClassId
                  ? 'Select Class First'
                  : availableGroups.length === 0
                  ? 'No Groups for Class'
                  : 'Select Group'}
              </option>
              {availableGroups.map(grp => (
                <option key={grp.id} value={grp.name}>
                  {grp.name} ({grp.code || 'STREAM'})
                </option>
              ))}
            </select>
          </div>

          {/* 5. Section Select (Required if selected class has sections) */}
          <div>
            <label className="block font-bold text-gray-700 mb-1 flex items-center gap-1">
              <Users className="w-3.5 h-3.5 text-emerald-600" />
              <span>5. Section Select{availableSections.length > 0 ? ' *' : ''}</span>
            </label>
            <select
              value={selectedSectionId}
              disabled={!selectedClassId || availableSections.length === 0}
              onChange={e => setSelectedSectionId(e.target.value)}
              className={`w-full border rounded-lg p-2 font-bold ${
                !selectedClassId || availableSections.length === 0
                  ? 'bg-gray-100 text-gray-400 border-gray-200 cursor-not-allowed'
                  : 'bg-gray-50 border-gray-300 text-gray-900 focus:bg-white focus:ring-2 focus:ring-emerald-500'
              }`}
            >
              <option value="">
                {!selectedClassId
                  ? 'Select Class First'
                  : availableSections.length === 0
                  ? 'No Sections for Class'
                  : 'Select Section'}
              </option>
              {availableSections.map(s => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Search & Active Filters Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 absolute left-3 top-2.5 text-gray-400" />
            <input
              type="text"
              placeholder="Search by student name, roll #, ID, or admission #..."
              value={searchTerm}
              onChange={e => setSearchTerm(e.target.value)}
              className="w-full pl-9 pr-4 py-2 bg-gray-50 border border-gray-200 rounded-lg text-xs focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
            {searchTerm && (
              <button
                onClick={() => setSearchTerm('')}
                className="absolute right-3 top-2.5 text-gray-400 hover:text-gray-600 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] text-gray-500 font-semibold">Active Filter Scope:</span>
            {selectedClassId && (
              <span className="bg-blue-50 text-blue-800 border border-blue-200 px-2 py-0.5 rounded text-[11px] font-bold">
                Class: {(db.classes || []).find(c => c.id === selectedClassId)?.nameEn || selectedClassId}
              </span>
            )}
            {selectedSectionId && (
              <span className="bg-emerald-50 text-emerald-800 border border-emerald-200 px-2 py-0.5 rounded text-[11px] font-bold">
                Sec: {(db.sections || []).find(s => s.id === selectedSectionId)?.name || selectedSectionId}
              </span>
            )}
            {selectedGroup && (
              <span className="bg-indigo-50 text-indigo-800 border border-indigo-200 px-2 py-0.5 rounded text-[11px] font-bold">
                Group: {selectedGroup}
              </span>
            )}
            {selectedShift && (
              <span className="bg-purple-50 text-purple-800 border border-purple-200 px-2 py-0.5 rounded text-[11px] font-bold">
                Shift: {selectedShift}
              </span>
            )}
            {selectedSession && (
              <span className="bg-amber-50 text-amber-800 border border-amber-200 px-2 py-0.5 rounded text-[11px] font-bold">
                Session: {selectedSession}
              </span>
            )}
            {!selectedClassId && !selectedSectionId && !selectedGroup && !selectedShift && !selectedSession && (
              <span className="text-[11px] text-gray-400 italic">None selected</span>
            )}
          </div>
        </div>
      </div>

      {/* Student List Table */}
      <div id="student-information-print-area" className="bg-white rounded-2xl border border-gray-200 shadow-2xs overflow-hidden print-card">
        {filteredStudents.length === 0 ? (
          <div className="p-12 text-center space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-gray-100 text-gray-400 flex items-center justify-center mx-auto">
              <Users className="w-6 h-6" />
            </div>
            <h4 className="text-sm font-bold text-gray-800">
              {isFilterReady
                ? 'No students found matching selected filters'
                : `Select matching filters first (${missingRequirements.join(', ')})`}
            </h4>
            <p className="text-xs text-gray-500 max-w-md mx-auto">
              {isFilterReady
                ? 'Try adjusting Shift, Academic Session, or search query, or clear filters.'
                : 'Choose Class along with its matching Section and Group (if applicable), or enter a search query to load students.'}
            </p>
            {(selectedClassId || selectedSectionId || selectedGroup || selectedShift || selectedSession || searchTerm) && (
              <button
                onClick={() => {
                  setSelectedClassId('');
                  setSelectedShift('');
                  setSelectedSession('');
                  setSelectedGroup('');
                  setSelectedSectionId('');
                  setSearchTerm('');
                }}
                className="px-4 py-2 bg-blue-50 text-blue-700 font-bold rounded-lg border border-blue-200 hover:bg-blue-100 cursor-pointer"
              >
                Clear Filters
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead>
                <tr className="bg-gray-50 text-[11px] font-bold text-gray-500 uppercase tracking-wider border-b border-gray-200">
                  <th className="px-4 py-3 text-center">Roll #</th>
                  <th className="px-4 py-3">Student Name & ID</th>
                  <th className="px-4 py-3">Class & Section</th>
                  <th className="px-4 py-3 text-center">Shift</th>
                  <th className="px-4 py-3 text-center">Academic Session</th>
                  <th className="px-4 py-3 text-center">Group / Stream</th>
                  <th className="px-4 py-3">Guardian & Phone</th>
                  <th className="px-4 py-3 text-center">Status</th>
                  <th className="px-4 py-3 text-right">Placement Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {filteredStudents.map(student => {
                  const studentClass = (db.classes || []).find(c => c.id === student.classId);
                  const studentSection = (db.sections || []).find(s => s.id === student.sectionId);
                  const supportsGrp = classSupportsGroups(studentClass);

                  return (
                    <tr key={student.id} className="hover:bg-blue-50/40 transition-colors">
                      <td className="px-4 py-3 text-center">
                        <span className="font-mono font-bold text-gray-900 bg-gray-100 px-2 py-0.5 rounded text-xs">
                          #{student.rollNo}
                        </span>
                      </td>

                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          <div className="w-8 h-8 rounded-full bg-blue-100 text-blue-700 font-bold flex items-center justify-center text-xs shrink-0 overflow-hidden border border-blue-200">
                            {student.photoUrl ? (
                              <img src={student.photoUrl} alt={student.nameEn} className="w-full h-full object-cover" />
                            ) : (
                              student.nameEn.charAt(0)
                            )}
                          </div>
                          <div>
                            <div className="font-bold text-gray-900 text-xs">
                              {student.nameEn}
                            </div>
                            <div className="font-mono text-[10px] text-gray-500">
                              {student.studentId} • Adm: {student.admissionNo}
                            </div>
                          </div>
                        </div>
                      </td>

                      <td className="px-4 py-3 font-semibold text-gray-800">
                        <div>{studentClass?.nameEn || 'Unassigned'}</div>
                        <div className="text-[11px] text-gray-500">{studentSection?.name || '-'}</div>
                      </td>

                      <td className="px-4 py-3 text-center">
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-purple-50 text-purple-700 border border-purple-200">
                          {student.shift || 'Morning'}
                        </span>
                      </td>

                      <td className="px-4 py-3 text-center">
                        <span className="px-2.5 py-0.5 rounded text-[11px] font-extrabold bg-amber-50 text-amber-900 border border-amber-300">
                          {student.academicYear || db.schoolSettings.currentAcademicYear}
                        </span>
                      </td>

                      <td className="px-4 py-3 text-center">
                        {supportsGrp && student.group ? (
                          <span className="px-2 py-0.5 rounded text-[10.5px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">
                            {student.group}
                          </span>
                        ) : (
                          <span className="text-gray-400 text-[11px] italic">
                            {supportsGrp ? 'No group assigned' : 'N/A (General)'}
                          </span>
                        )}
                      </td>

                      <td className="px-4 py-3">
                        <div className="font-semibold text-gray-800">{student.guardianName || 'Guardian'}</div>
                        <div className="text-[10px] text-gray-500 font-mono">{student.guardianPhone || '-'}</div>
                      </td>

                      <td className="px-4 py-3 text-center">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            student.status === 'active'
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : 'bg-gray-100 text-gray-600 border border-gray-200'
                          }`}
                        >
                          {student.status.toUpperCase()}
                        </span>
                      </td>

                      <td className="px-4 py-3 text-right">
                        <button
                          onClick={() => handleOpenEdit(student)}
                          className="bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold px-3 py-1.5 rounded-lg border border-blue-200 flex items-center gap-1.5 ml-auto cursor-pointer transition-colors"
                          title="Correct student class, shift, session, group or section"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          <span>Edit Placement</span>
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* STUDENT PLACEMENT & SESSION EDIT MODAL */}
      {editingStudent && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-xl w-full p-6 shadow-2xl border border-gray-200 space-y-5 animate-in fade-in duration-200 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b pb-3">
              <div>
                <h3 className="text-base font-bold text-gray-900 flex items-center gap-2">
                  <Edit3 className="w-4 h-4 text-blue-600" />
                  <span>Correct Student Information & Session</span>
                </h3>
                <p className="text-xs text-gray-500 mt-0.5">
                  Update placement fields for <strong className="text-gray-800">{editingStudent.nameEn}</strong> ({editingStudent.studentId}).
                </p>
              </div>
              <button
                onClick={() => setEditingStudent(null)}
                className="text-gray-400 hover:text-gray-700 p-1 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {editError && (
              <div className="p-3 bg-rose-50 border border-rose-300 text-rose-900 rounded-xl text-xs font-bold flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                <span>{editError}</span>
              </div>
            )}

            <form onSubmit={handleSaveEdit} className="space-y-4">
              {/* Student Passport Photo Add / Update Box */}
              <div className="bg-blue-50/50 border border-blue-200 rounded-xl p-3.5 flex items-center gap-4">
                <div className="w-16 h-16 rounded-xl bg-white border border-blue-200 flex items-center justify-center overflow-hidden shrink-0 text-blue-700 font-bold text-lg">
                  {editForm.photoUrl ? (
                    <img
                      src={editForm.photoUrl}
                      alt={editingStudent.nameEn}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    editingStudent.nameEn.charAt(0)
                  )}
                </div>

                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-1.5 font-bold text-gray-900 text-xs">
                    <Camera className="w-3.5 h-3.5 text-blue-600" />
                    <span>Student Passport Photo (Add / Update)</span>
                  </div>
                  <p className="text-[11px] text-gray-500 mt-0.5">
                    Upload a photo if missed during admission, or replace the existing one.
                  </p>

                  <div className="flex flex-wrap items-center gap-2 mt-2">
                    <label className="cursor-pointer bg-blue-600 hover:bg-blue-500 text-white font-bold px-3 py-1.5 rounded-lg text-[11px] inline-flex items-center gap-1.5 transition-colors">
                      <Upload className="w-3.5 h-3.5" />
                      <span>{editForm.photoUrl ? 'Change Photo' : 'Browse Photo'}</span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handlePhotoUpload}
                        className="hidden"
                      />
                    </label>

                    {editForm.photoUrl && (
                      <button
                        type="button"
                        onClick={() => setEditForm(prev => ({ ...prev, photoUrl: '' }))}
                        className="px-2.5 py-1.5 bg-white hover:bg-rose-50 text-rose-600 border border-rose-200 rounded-lg text-[11px] font-bold cursor-pointer transition-colors"
                      >
                        Remove Photo
                      </button>
                    )}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {/* 1. Class Selection */}
                <div>
                  <label className="block font-bold text-gray-700 mb-1">
                    Class *
                  </label>
                  <select
                    value={editForm.classId}
                    onChange={e => {
                      const newClsId = e.target.value;
                      const newCls = (db.classes || []).find(c => c.id === newClsId);
                      const validGrp = getGroupsForClass(newCls, db.groups || []);
                      const validSec = (db.sections || []).find(s => s.classId === newClsId);
                      setEditForm(prev => ({
                        ...prev,
                        classId: newClsId,
                        sectionId: validSec?.id || '',
                        group: validGrp.length > 0 ? validGrp[0].name : ''
                      }));
                    }}
                    className="w-full bg-white border border-gray-300 rounded-lg p-2.5 font-bold text-gray-900 focus:ring-2 focus:ring-blue-500"
                  >
                    {(db.classes || []).map(c => (
                      <option key={c.id} value={c.id}>
                        {c.nameEn}
                      </option>
                    ))}
                  </select>
                </div>

                {/* 2. Section Selection */}
                <div>
                  <label className="block font-bold text-gray-700 mb-1">
                    Section *
                  </label>
                  <select
                    value={editForm.sectionId}
                    onChange={e => setEditForm(prev => ({ ...prev, sectionId: e.target.value }))}
                    className="w-full bg-white border border-gray-300 rounded-lg p-2.5 font-bold text-gray-900 focus:ring-2 focus:ring-blue-500"
                  >
                    {(db.sections || [])
                      .filter(s => s.classId === editForm.classId)
                      .map(s => (
                        <option key={s.id} value={s.id}>
                          {s.name}
                        </option>
                      ))}
                  </select>
                </div>

                {/* 3. Shift Selection */}
                <div>
                  <label className="block font-bold text-gray-700 mb-1">
                    Shift *
                  </label>
                  <select
                    value={editForm.shift}
                    onChange={e => setEditForm(prev => ({ ...prev, shift: e.target.value }))}
                    className="w-full bg-white border border-gray-300 rounded-lg p-2.5 font-bold text-gray-900 focus:ring-2 focus:ring-purple-500"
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

                {/* 4. Academic Session Correction */}
                <div className="bg-amber-50/70 p-2 rounded-xl border border-amber-300">
                  <label className="block font-bold text-amber-950 mb-1 flex items-center justify-between">
                    <span>Academic Session *</span>
                    <span className="text-[10px] text-amber-700 font-semibold uppercase">Correction</span>
                  </label>
                  <select
                    value={editForm.academicYear}
                    onChange={e => setEditForm(prev => ({ ...prev, academicYear: e.target.value }))}
                    className="w-full bg-white border border-amber-400 rounded-lg p-2 font-extrabold text-amber-950 focus:ring-2 focus:ring-amber-500"
                  >
                    {(db.academicYears || []).map(ay => (
                      <option key={ay.id} value={ay.year}>
                        {ay.year} {ay.isCurrent ? '(Current Session)' : ''}
                      </option>
                    ))}
                  </select>
                </div>

                {/* 5. Date of Birth Edit */}
                <div>
                  <label className="block font-bold text-gray-700 mb-1">
                    Date of Birth
                  </label>
                  <input
                    type="date"
                    value={editForm.dateOfBirth}
                    onChange={e => setEditForm(prev => ({ ...prev, dateOfBirth: e.target.value }))}
                    className="w-full bg-white border border-gray-300 rounded-lg p-2.5 font-bold text-gray-900 focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                {/* 6. Gender Edit */}
                <div>
                  <label className="block font-bold text-gray-700 mb-1">
                    Gender
                  </label>
                  <select
                    value={editForm.gender}
                    onChange={e => setEditForm(prev => ({ ...prev, gender: e.target.value }))}
                    className="w-full bg-white border border-gray-300 rounded-lg p-2.5 font-bold text-gray-900 focus:ring-2 focus:ring-blue-500"
                  >
                    <option value="Male">Male</option>
                    <option value="Female">Female</option>
                    <option value="Other">Other</option>
                  </select>
                </div>

                {/* 7. Blood Group Edit */}
                <div className="sm:col-span-2">
                  <label className="block font-bold text-gray-700 mb-1">
                    Blood Group
                  </label>
                  <select
                    value={editForm.bloodGroup}
                    onChange={e => setEditForm(prev => ({ ...prev, bloodGroup: e.target.value }))}
                    className="w-full bg-white border border-gray-300 rounded-lg p-2.5 font-bold text-gray-900 focus:ring-2 focus:ring-blue-500"
                  >
                    <option value="">Select Blood Group</option>
                    <option value="A+">A+</option>
                    <option value="A-">A-</option>
                    <option value="B+">B+</option>
                    <option value="B-">B-</option>
                    <option value="AB+">AB+</option>
                    <option value="AB-">AB-</option>
                    <option value="O+">O+</option>
                    <option value="O-">O-</option>
                  </select>
                </div>

                {/* 8. Group Selection (Compatible with Class) */}
                {(() => {
                  const currentCls = (db.classes || []).find(c => c.id === editForm.classId);
                  const validClassGroups = getGroupsForClass(currentCls, db.groups || []);

                  if (validClassGroups.length === 0) {
                    return (
                      <div className="sm:col-span-2 bg-gray-50 border border-gray-200 rounded-xl p-3 text-gray-500">
                        <span className="font-bold block text-gray-700">Group / Stream:</span>
                        <span className="text-[11px]">Class "{currentCls?.nameEn}" has no group assignments configured (General class). Group field is cleared.</span>
                      </div>
                    );
                  }

                  return (
                    <div className="sm:col-span-2 bg-indigo-50/70 border border-indigo-200 rounded-xl p-3">
                      <label className="block font-bold text-indigo-950 mb-1 flex items-center justify-between">
                        <span>Academic Group *</span>
                        <span className="text-[10px] text-indigo-700 font-semibold uppercase">
                          Stream for {currentCls?.nameEn}
                        </span>
                      </label>
                      <select
                        value={editForm.group || validClassGroups[0]?.name || ''}
                        onChange={e => setEditForm(prev => ({ ...prev, group: e.target.value }))}
                        className="w-full bg-white border border-indigo-300 rounded-lg p-2 font-bold text-indigo-900"
                      >
                        {validClassGroups.map(grp => (
                          <option key={grp.id} value={grp.name}>
                            {grp.name} ({grp.code || 'STREAM'})
                          </option>
                        ))}
                      </select>
                      <p className="text-[10px] text-indigo-700/80 mt-1">
                        Only groups assigned to this class are listed. Other classes will not show conflicting groups.
                      </p>
                    </div>
                  );
                })()}
              </div>

              {/* Historical Records Safeguard Notice & Checkbox */}
              <div className="p-3.5 bg-blue-50/70 border border-blue-200 rounded-xl space-y-2">
                <div className="flex items-center gap-2 font-bold text-blue-900 text-xs">
                  <ShieldAlert className="w-4 h-4 text-blue-600" />
                  <span>Academic Session Data Integrity Guarantee</span>
                </div>
                <p className="text-[11px] text-blue-800 leading-relaxed">
                  Correcting this student's academic session updates their master student record immediately. Existing historical examination marks and published results are preserved safely and will not be erased or corrupted.
                </p>

                {editingStudent.academicYear !== editForm.academicYear && (
                  <div className="pt-1 flex items-start gap-2">
                    <input
                      type="checkbox"
                      id="syncMarksSession"
                      checked={editForm.syncDraftMarksSession}
                      onChange={e => setEditForm(prev => ({ ...prev, syncDraftMarksSession: e.target.checked }))}
                      className="mt-0.5 rounded text-blue-600 w-4 h-4"
                    />
                    <label htmlFor="syncMarksSession" className="text-[11px] text-blue-950 font-bold cursor-pointer">
                      Also align current draft marks entries with the newly corrected session ({editForm.academicYear})
                    </label>
                  </div>
                )}
              </div>

              {/* Modal Action Buttons */}
              <div className="flex justify-end gap-2 pt-3 border-t">
                <button
                  type="button"
                  onClick={() => setEditingStudent(null)}
                  className="px-4 py-2 border border-gray-300 rounded-lg text-gray-700 font-bold hover:bg-gray-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-blue-600 hover:bg-blue-500 text-white font-bold rounded-lg shadow-xs flex items-center gap-1.5 cursor-pointer"
                >
                  <Check className="w-4 h-4" />
                  <span>Save Corrections</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Bulk Class ID Cards Modal */}
      {isBulkIdModalOpen && (
        <ErrorBoundary fallbackTitle="Bulk ID Card Generator">
          <BulkIdCardModal
            type="student"
            db={db}
            initialClassId={selectedClassId || undefined}
            initialSectionId={selectedSectionId || undefined}
            onClose={() => setIsBulkIdModalOpen(false)}
          />
        </ErrorBoundary>
      )}
    </div>
  );
};
