import React, { useState, useEffect, useRef, useCallback } from 'react';
import { compressImage } from '../utils/imageCompressor';
import {
  GraduationCap,
  Briefcase,
  Phone,
  Mail,
  Plus,
  Search,
  CheckCircle2,
  X,
  Trash2,
  AlertCircle,
  Building,
  UserCheck,
  ShieldAlert,
  Award,
  Camera,
  Upload,
  QrCode,
  Printer,
  Download,
  Calendar,
  Clock,
  Fingerprint,
  RefreshCw,
  Scan,
  Edit,
  FileSpreadsheet,
  Check,
  UserX,
  Volume2,
  VolumeX,
  Droplet,
  IdCard
} from 'lucide-react';
import QRCode from 'qrcode';
import { Html5Qrcode } from 'html5-qrcode';
import { Teacher, Staff, TeacherAttendanceRecord } from '../types';
import { AppDatabase, logAuditAction, saveDatabase } from '../services/storage';
import { BulkIdCardModal } from './common/BulkIdCardModal';
import { ErrorBoundary } from './common/ErrorBoundary';

interface FacultyViewProps {
  db: AppDatabase;
  onUpdateDb: (updated: AppDatabase) => void;
  mode?: 'teachers' | 'staff' | 'attendance';
}

export const FacultyView: React.FC<FacultyViewProps> = ({
  db,
  onUpdateDb,
  mode = 'teachers'
}) => {
  const [activeTab, setActiveTab] = useState<'teachers' | 'attendance' | 'staff'>(
    mode === 'staff' ? 'staff' : (mode === 'attendance' ? 'attendance' : 'teachers')
  );
  const [isAdding, setIsAdding] = useState(false);
  const [editingTeacher, setEditingTeacher] = useState<Teacher | null>(null);
  const [memberType, setMemberType] = useState<'teacher' | 'staff'>(mode === 'staff' ? 'staff' : 'teacher');

  // ID Card Modal
  const [idCardTeacher, setIdCardTeacher] = useState<Teacher | null>(null);
  const [idCardQrDataUrl, setIdCardQrDataUrl] = useState<string>('');
  const [isBulkIdModalOpen, setIsBulkIdModalOpen] = useState(false);

  // Daily Attendance State
  const [attendanceDate, setAttendanceDate] = useState<string>(
    new Date().toISOString().slice(0, 10)
  );
  const [teacherAttendanceMap, setTeacherAttendanceMap] = useState<Record<string, TeacherAttendanceRecord>>({});
  const [isAttendanceSaving, setIsAttendanceSaving] = useState(false);
  const [isQuickScannerOpen, setIsQuickScannerOpen] = useState(false);
  const [scannerFeedback, setScannerFeedback] = useState<{
    type: 'success' | 'warning' | 'error';
    message: string;
    teacherName?: string;
    photoUrl?: string;
    checkInTime?: string;
    checkOutTime?: string;
  } | null>(null);

  // Quick Scanner camera ref & state
  const quickScannerRef = useRef<Html5Qrcode | null>(null);
  const [isCameraActive, setIsCameraActive] = useState(false);
  const [manualScanInput, setManualScanInput] = useState('');
  const [soundEnabled, setSoundEnabled] = useState(true);

  // Search filter
  const [searchQuery, setSearchQuery] = useState('');

  // Toast notifications
  const [successToast, setSuccessToast] = useState('');
  const [errorToast, setErrorToast] = useState('');

  // Delete modal state
  const [deleteTarget, setDeleteTarget] = useState<{
    id: string;
    name: string;
    type: 'teacher' | 'staff';
  } | null>(null);

  // Form state
  const [formState, setFormState] = useState<{
    nameEn: string;
    roleOrDesignation: string;
    department: string;
    phone: string;
    email: string;
    qualification: string;
    bloodGroup: string;
    biometricDeviceId: string;
    photoUrl: string;
  }>({
    nameEn: '',
    roleOrDesignation: 'Assistant Teacher',
    department: 'Science',
    phone: '',
    email: '',
    qualification: 'M.Sc',
    bloodGroup: '',
    biometricDeviceId: '',
    photoUrl: ''
  });

  // Guard lists against undefined
  const teachersList: Teacher[] = Array.isArray(db?.teachers) ? db.teachers : [];
  const staffList: Staff[] = Array.isArray(db?.staff) ? db.staff : [];
  const schoolName = db?.schoolSettings?.nameEn || (db?.schoolSettings as any)?.name || 'Academic Institution';

  // Sync with prop when sidebar changes navigation
  useEffect(() => {
    if (mode === 'staff') {
      setActiveTab('staff');
      setMemberType('staff');
    } else if (mode === 'attendance') {
      setActiveTab('attendance');
    } else {
      setActiveTab('teachers');
      setMemberType('teacher');
    }
  }, [mode]);

  // Authorization check
  const isAuthorized = !db?.currentUser || db.currentUser.role === 'Super Admin' || db.currentUser.role === 'School Administrator';

  // ---------------------------------------------------------------------------
  // Load and Synchronize Teacher Attendance for the selected date
  // ---------------------------------------------------------------------------
  const syncAttendanceForDate = useCallback((targetDate: string) => {
    const stored = Array.isArray(db?.teacherAttendance) ? db.teacherAttendance : [];
    const forDate = stored.filter(a => a && a.date === targetDate);
    const map: Record<string, TeacherAttendanceRecord> = {};
    for (const rec of forDate) {
      if (rec?.teacherId) {
        map[rec.teacherId] = rec;
      }
    }
    setTeacherAttendanceMap(map);

    fetch(`/api/attendance/teacher/today?date=${targetDate}`)
      .then(res => {
        if (!res.ok) return null;
        const ct = res.headers.get('content-type');
        return ct && ct.includes('application/json') ? res.json() : null;
      })
      .then(data => {
        if (data && data.success && Array.isArray(data.attendance)) {
          const remoteMap: Record<string, TeacherAttendanceRecord> = {};
          data.attendance.forEach((r: any) => {
            if (r?.teacherId) {
              remoteMap[r.teacherId] = {
                id: r.id || `tatt-${targetDate}-${r.teacherId}`,
                date: r.date || targetDate,
                teacherId: r.teacherId,
                status: r.status || 'absent',
                checkInTime: r.checkInTime || '',
                checkOutTime: r.checkOutTime || '',
                source: r.source || 'qr',
                biometricDeviceId: r.biometricDeviceId || '',
                remarks: r.remarks || '',
                markedBy: r.markedBy || ''
              };
            }
          });
          setTeacherAttendanceMap(prev => ({ ...prev, ...remoteMap }));
        }
      })
      .catch(() => {});
  }, [db?.teacherAttendance]);

  useEffect(() => {
    syncAttendanceForDate(attendanceDate);
  }, [attendanceDate, syncAttendanceForDate]);

  // ---------------------------------------------------------------------------
  // Sound Player for Scanner
  // ---------------------------------------------------------------------------
  const playSound = useCallback((type: 'success' | 'warning' | 'error') => {
    if (!soundEnabled) return;
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      if (type === 'success') {
        osc.type = 'sine';
        osc.frequency.setValueAtTime(880, ctx.currentTime);
        osc.frequency.exponentialRampToValueAtTime(1320, ctx.currentTime + 0.12);
        gain.gain.setValueAtTime(0.15, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.28);
      } else if (type === 'warning') {
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(440, ctx.currentTime);
        osc.frequency.setValueAtTime(330, ctx.currentTime + 0.1);
        gain.gain.setValueAtTime(0.12, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.25);
      } else {
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(220, ctx.currentTime);
        gain.gain.setValueAtTime(0.15, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.3);
      }
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.3);
    } catch {}
  }, [soundEnabled]);

  // ---------------------------------------------------------------------------
  // Generate QR Code for ID Card (Enlarged & Calibrated High Resolution)
  // ---------------------------------------------------------------------------
  const handleOpenIdCard = async (teacher: Teacher) => {
    setIdCardTeacher(teacher);
    try {
      const qrPayload = JSON.stringify({
        teacherId: teacher.teacherId || teacher.id,
        id: teacher.id,
        name: teacher.nameEn || (teacher as any).name || 'Faculty',
        type: 'teacher',
        school: schoolName
      });
      const dataUrl = await QRCode.toDataURL(qrPayload, {
        margin: 1,
        width: 320,
        color: {
          dark: '#0f172a',
          light: '#ffffff'
        }
      });
      setIdCardQrDataUrl(dataUrl);
    } catch {
      setIdCardQrDataUrl('');
    }
  };

  // ---------------------------------------------------------------------------
  // Photo Upload Handler (Auto-Compressed for Cloud Database & Turso)
  // ---------------------------------------------------------------------------
  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      setErrorToast('Please select a valid image file (PNG, JPG, or JPEG).');
      return;
    }

    try {
      const compressed = await compressImage(file, 400, 400, 0.8);
      setFormState(prev => ({ ...prev, photoUrl: compressed }));
    } catch (err: any) {
      setErrorToast(err?.message || 'Failed to process and compress image file.');
    }
  };

  // ---------------------------------------------------------------------------
  // Open Add / Edit Modal
  // ---------------------------------------------------------------------------
  const handleOpenAddModal = (type: 'teacher' | 'staff') => {
    if (!isAuthorized) {
      setErrorToast('Permission Denied: Only Administrators can add faculty or staff members.');
      return;
    }
    setEditingTeacher(null);
    setMemberType(type);
    setFormState({
      nameEn: '',
      roleOrDesignation: type === 'teacher' ? 'Assistant Teacher' : 'Office Assistant',
      department: 'Science',
      phone: '',
      email: '',
      qualification: type === 'teacher' ? 'M.Sc' : 'B.A / Graduate',
      bloodGroup: '',
      biometricDeviceId: '',
      photoUrl: ''
    });
    setErrorToast('');
    setIsAdding(true);
  };

  const handleOpenEditModal = (teacher: Teacher) => {
    if (!isAuthorized) {
      setErrorToast('Permission Denied: Only Administrators can edit faculty records.');
      return;
    }
    setEditingTeacher(teacher);
    setMemberType('teacher');
    setFormState({
      nameEn: teacher.nameEn || (teacher as any).name || '',
      roleOrDesignation: teacher.designation || 'Assistant Teacher',
      department: teacher.department || 'Science',
      phone: teacher.phone || '',
      email: teacher.email || '',
      qualification: teacher.qualification || 'M.Sc',
      bloodGroup: teacher.bloodGroup || '',
      biometricDeviceId: teacher.biometricDeviceId ? String(teacher.biometricDeviceId) : (teacher.biometric_device_id ? String(teacher.biometric_device_id) : ''),
      photoUrl: teacher.photoUrl || ''
    });
    setErrorToast('');
    setIsAdding(true);
  };

  // ---------------------------------------------------------------------------
  // Add / Edit Member Handler
  // ---------------------------------------------------------------------------
  const handleSaveMember = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorToast('');

    if (!isAuthorized) {
      setErrorToast('Permission Denied: You are not authorized to perform this action.');
      return;
    }

    const cleanName = formState.nameEn.trim();
    if (!cleanName) {
      setErrorToast('Please enter the full name of the member.');
      return;
    }

    const cleanPhone = formState.phone.trim();
    if (!cleanPhone) {
      setErrorToast('Please provide a valid contact phone number.');
      return;
    }

    if (memberType === 'teacher') {
      if (editingTeacher) {
        const updatedTeachers = teachersList.map(t => {
          if (t.id === editingTeacher.id) {
            return {
              ...t,
              nameEn: cleanName,
              designation: formState.roleOrDesignation.trim() || 'Assistant Teacher',
              department: formState.department.trim() || 'General',
              phone: cleanPhone,
              email: formState.email.trim(),
              qualification: formState.qualification.trim() || 'Graduate',
              bloodGroup: formState.bloodGroup.trim() || undefined,
              biometricDeviceId: formState.biometricDeviceId.trim() || undefined,
              biometric_device_id: formState.biometricDeviceId.trim() || undefined,
              photoUrl: formState.photoUrl || t.photoUrl
            };
          }
          return t;
        });

        let updatedDb: AppDatabase = {
          ...db,
          teachers: updatedTeachers
        };

        updatedDb = logAuditAction(
          updatedDb,
          'UPDATE_TEACHER',
          `Updated profile and credentials for teacher ${cleanName} (ID: ${editingTeacher.teacherId})`
        );

        saveDatabase(updatedDb);
        onUpdateDb(updatedDb);

        setIsAdding(false);
        setEditingTeacher(null);
        setSuccessToast(`Teacher "${cleanName}" profile updated successfully.`);
        setTimeout(() => setSuccessToast(''), 4000);
        return;
      }

      if (teachersList.some(t => (t.phone || '').replace(/\s+/g, '') === cleanPhone.replace(/\s+/g, ''))) {
        setErrorToast(`A teacher with phone number "${cleanPhone}" is already registered.`);
        return;
      }

      const nextNum = teachersList.length + 1;
      const teacherId = `TCH-${String(nextNum).padStart(3, '0')}`;

      const newTeacherObj: Teacher = {
        id: `tch-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
        teacherId,
        nameEn: cleanName,
        designation: formState.roleOrDesignation.trim() || 'Assistant Teacher',
        department: formState.department.trim() || 'General',
        phone: cleanPhone,
        email: formState.email.trim() || `${cleanName.toLowerCase().replace(/[^a-z0-9]/g, '')}@school.edu.bd`,
        joinDate: new Date().toISOString().split('T')[0],
        qualification: formState.qualification.trim() || 'Graduate',
        bloodGroup: formState.bloodGroup.trim() || undefined,
        biometricDeviceId: formState.biometricDeviceId.trim() || undefined,
        biometric_device_id: formState.biometricDeviceId.trim() || undefined,
        photoUrl: formState.photoUrl || undefined,
        status: 'active'
      };

      let updatedDb: AppDatabase = {
        ...db,
        teachers: [newTeacherObj, ...teachersList]
      };

      updatedDb = logAuditAction(
        updatedDb,
        'ADD_TEACHER',
        `Registered teaching faculty member ${newTeacherObj.nameEn} (${newTeacherObj.designation}, ID: ${teacherId})`
      );

      saveDatabase(updatedDb);
      onUpdateDb(updatedDb);

      setIsAdding(false);
      setSuccessToast(`Teacher "${cleanName}" (${newTeacherObj.designation}) added successfully with ID ${teacherId}.`);
      setTimeout(() => setSuccessToast(''), 4000);
    } else {
      if (staffList.some(s => (s.phone || '').replace(/\s+/g, '') === cleanPhone.replace(/\s+/g, ''))) {
        setErrorToast(`A staff member with phone number "${cleanPhone}" is already registered.`);
        return;
      }

      const nextNum = staffList.length + 1;
      const staffId = `STF-${String(nextNum).padStart(3, '0')}`;

      const newStaffObj: Staff = {
        id: `stf-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
        staffId,
        nameEn: cleanName,
        role: formState.roleOrDesignation.trim() || 'Office Assistant',
        phone: cleanPhone,
        status: 'active'
      };

      let updatedDb: AppDatabase = {
        ...db,
        staff: [newStaffObj, ...staffList]
      };

      updatedDb = logAuditAction(
        updatedDb,
        'ADD_STAFF',
        `Registered office staff member ${newStaffObj.nameEn} (${newStaffObj.role}, ID: ${staffId})`
      );

      saveDatabase(updatedDb);
      onUpdateDb(updatedDb);

      setIsAdding(false);
      setSuccessToast(`Office staff member "${cleanName}" (${newStaffObj.role}) added successfully.`);
      setTimeout(() => setSuccessToast(''), 4000);
    }
  };

  // ---------------------------------------------------------------------------
  // Delete Member Confirm Handler
  // ---------------------------------------------------------------------------
  const handleConfirmDelete = () => {
    if (!deleteTarget) return;

    if (!isAuthorized) {
      setErrorToast('Permission Denied: Only Administrators can delete faculty records.');
      setDeleteTarget(null);
      return;
    }

    if (deleteTarget.type === 'teacher') {
      const targetTeacher = teachersList.find(t => t.id === deleteTarget.id);
      const updatedTeachers = teachersList.filter(t => t.id !== deleteTarget.id);

      let updatedDb: AppDatabase = {
        ...db,
        teachers: updatedTeachers
      };

      updatedDb = logAuditAction(
        updatedDb,
        'DELETE_TEACHER',
        `Deleted teacher ${deleteTarget.name} (ID: ${targetTeacher?.teacherId || deleteTarget.id}) from faculty directory`
      );

      saveDatabase(updatedDb);
      onUpdateDb(updatedDb);

      setSuccessToast(`Teacher record "${deleteTarget.name}" deleted successfully.`);
    } else {
      const targetStaff = staffList.find(s => s.id === deleteTarget.id);
      const updatedStaff = staffList.filter(s => s.id !== deleteTarget.id);

      let updatedDb: AppDatabase = {
        ...db,
        staff: updatedStaff
      };

      updatedDb = logAuditAction(
        updatedDb,
        'DELETE_STAFF',
        `Deleted office staff member ${deleteTarget.name} (ID: ${targetStaff?.staffId || deleteTarget.id})`
      );

      saveDatabase(updatedDb);
      onUpdateDb(updatedDb);

      setSuccessToast(`Staff record "${deleteTarget.name}" deleted successfully.`);
    }

    setDeleteTarget(null);
    setTimeout(() => setSuccessToast(''), 4000);
  };

  // ---------------------------------------------------------------------------
  // Teacher Attendance: Status & Time Change Handlers
  // ---------------------------------------------------------------------------
  const handleUpdateTeacherStatus = (teacher: Teacher, newStatus: 'present' | 'absent' | 'late' | 'leave') => {
    const timeFormatted = new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true });
    const teacherKey = teacher.teacherId || teacher.id;
    const existing = teacherAttendanceMap[teacherKey];

    let checkIn = existing?.checkInTime || '';
    if (newStatus === 'present' || newStatus === 'late') {
      if (!checkIn) checkIn = timeFormatted;
    }

    const updatedRecord: TeacherAttendanceRecord = {
      id: existing?.id || `tatt-${attendanceDate}-${teacherKey}`,
      date: attendanceDate,
      teacherId: teacherKey,
      status: newStatus,
      checkInTime: checkIn,
      checkOutTime: existing?.checkOutTime || '',
      source: 'manual',
      biometricDeviceId: teacher.biometricDeviceId ? String(teacher.biometricDeviceId) : undefined,
      remarks: `Manually marked ${newStatus}`,
      markedBy: db?.currentUser?.fullName || 'Administrator',
      updatedAt: new Date().toISOString()
    };

    setTeacherAttendanceMap(prev => ({
      ...prev,
      [teacherKey]: updatedRecord
    }));

    fetch('/api/attendance/teacher/save', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        date: attendanceDate,
        records: [updatedRecord]
      })
    }).catch(() => {});
  };

  const handleMarkAllTeachersPresent = () => {
    const timeFormatted = new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true });
    const newMap = { ...teacherAttendanceMap };
    const updatedRecords: TeacherAttendanceRecord[] = [];

    for (const teacher of teachersList) {
      const teacherKey = teacher.teacherId || teacher.id;
      const existing = newMap[teacherKey];
      const rec: TeacherAttendanceRecord = {
        id: existing?.id || `tatt-${attendanceDate}-${teacherKey}`,
        date: attendanceDate,
        teacherId: teacherKey,
        status: 'present',
        checkInTime: existing?.checkInTime || timeFormatted,
        checkOutTime: existing?.checkOutTime || '',
        source: 'manual',
        biometricDeviceId: teacher.biometricDeviceId ? String(teacher.biometricDeviceId) : undefined,
        remarks: 'Bulk marked Present',
        markedBy: db?.currentUser?.fullName || 'Administrator',
        updatedAt: new Date().toISOString()
      };
      newMap[teacherKey] = rec;
      updatedRecords.push(rec);
    }

    setTeacherAttendanceMap(newMap);

    fetch('/api/attendance/teacher/save', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        date: attendanceDate,
        records: updatedRecords
      })
    })
      .then(() => {
        setSuccessToast(`All ${teachersList.length} teachers marked Present for ${attendanceDate}`);
        setTimeout(() => setSuccessToast(''), 3000);
      })
      .catch(() => {});
  };

  // ---------------------------------------------------------------------------
  // Quick Scanner Ingestion Execution
  // ---------------------------------------------------------------------------
  const executeTeacherScan = useCallback(async (payloadString: string) => {
    if (!payloadString || !payloadString.trim()) return;

    let targetTeacherId = payloadString.trim();
    try {
      const parsed = JSON.parse(targetTeacherId);
      if (parsed.teacherId) targetTeacherId = parsed.teacherId;
      else if (parsed.id) targetTeacherId = parsed.id;
    } catch {}

    const matched = teachersList.find(t =>
      (t.teacherId && t.teacherId.toLowerCase() === targetTeacherId.toLowerCase()) ||
      (t.id && t.id.toLowerCase() === targetTeacherId.toLowerCase()) ||
      (t.biometricDeviceId && String(t.biometricDeviceId) === targetTeacherId) ||
      (t.biometric_device_id && String(t.biometric_device_id) === targetTeacherId) ||
      (t.nameEn && t.nameEn.toLowerCase() === targetTeacherId.toLowerCase())
    );

    try {
      const response = await fetch('/api/attendance/teacher/scan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          teacherId: matched ? (matched.teacherId || matched.id) : targetTeacherId,
          date: attendanceDate,
          source: 'qr',
          isTeacher: true
        })
      });

      const resData = await response.json();
      if (resData.success && resData.record) {
        playSound('success');
        const isOut = resData.isCheckOut;
        setScannerFeedback({
          type: 'success',
          message: isOut ? 'Check-out Recorded' : 'Check-in Recorded',
          teacherName: matched ? (matched.nameEn || (matched as any).name) : (resData.teacher?.nameEn || targetTeacherId),
          photoUrl: matched?.photoUrl || resData.teacher?.photoUrl,
          checkInTime: resData.record.checkInTime,
          checkOutTime: resData.record.checkOutTime
        });

        setTeacherAttendanceMap(prev => ({
          ...prev,
          [resData.record.teacherId]: resData.record
        }));

        setManualScanInput('');
        setTimeout(() => setScannerFeedback(null), 3000);
      } else {
        playSound('error');
        setScannerFeedback({
          type: 'error',
          message: resData.error || 'Scan unrecognized for faculty',
          teacherName: targetTeacherId
        });
        setTimeout(() => setScannerFeedback(null), 3000);
      }
    } catch (err: any) {
      playSound('error');
      setScannerFeedback({
        type: 'error',
        message: 'Network error processing scan: ' + (err.message || 'Server timeout')
      });
      setTimeout(() => setScannerFeedback(null), 3000);
    }
  }, [attendanceDate, teachersList, playSound]);

  const startCamera = async () => {
    try {
      const qrScanner = new Html5Qrcode('quick-teacher-qr-reader');
      quickScannerRef.current = qrScanner;
      setIsCameraActive(true);

      await qrScanner.start(
        { facingMode: 'environment' },
        {
          fps: 10,
          qrbox: { width: 220, height: 220 }
        },
        (decodedText) => {
          executeTeacherScan(decodedText);
        },
        () => {}
      );
    } catch (err) {
      console.warn('Camera start error:', err);
      setIsCameraActive(false);
    }
  };

  const stopCamera = async () => {
    if (quickScannerRef.current) {
      try {
        await quickScannerRef.current.stop();
        quickScannerRef.current.clear();
      } catch {}
      quickScannerRef.current = null;
    }
    setIsCameraActive(false);
  };

  const handleCloseQuickScanner = () => {
    stopCamera();
    setIsQuickScannerOpen(false);
    setScannerFeedback(null);
  };

  // ---------------------------------------------------------------------------
  // Export Attendance to CSV
  // ---------------------------------------------------------------------------
  const handleExportAttendanceCsv = () => {
    const headers = ['SL', 'Teacher ID', 'Full Name', 'Designation', 'Department', 'Phone', 'Date', 'Status', 'Check-In', 'Check-Out', 'Source'];
    const rows = teachersList.map((t, idx) => {
      const teacherKey = t.teacherId || t.id;
      const att = teacherAttendanceMap[teacherKey];
      const status = att ? att.status.toUpperCase() : 'ABSENT';
      const checkIn = att?.checkInTime || '--';
      const checkOut = att?.checkOutTime || '--';
      const source = att?.source || 'N/A';
      const teacherName = t.nameEn || (t as any).name || 'Faculty';
      return [
        idx + 1,
        `"${t.teacherId || ''}"`,
        `"${teacherName}"`,
        `"${t.designation || ''}"`,
        `"${t.department || ''}"`,
        `"${t.phone || ''}"`,
        `"${attendanceDate}"`,
        `"${status}"`,
        `"${checkIn}"`,
        `"${checkOut}"`,
        `"${source}"`
      ].join(',');
    });

    const csvContent = 'data:text/csv;charset=utf-8,\uFEFF' + [headers.join(','), ...rows].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `Teacher_Attendance_${attendanceDate}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // ---------------------------------------------------------------------------
  // Print Attendance Sheet
  // ---------------------------------------------------------------------------
  const handlePrintAttendanceSheet = () => {
    const printWindow = window.open('', '_blank');
    if (!printWindow) return;

    const rowsHtml = teachersList.map((t, idx) => {
      const teacherKey = t.teacherId || t.id;
      const att = teacherAttendanceMap[teacherKey];
      const status = att?.status ? att.status.toUpperCase() : 'ABSENT';
      const checkIn = att?.checkInTime || '--';
      const checkOut = att?.checkOutTime || '--';
      const statusColor = status === 'PRESENT' ? '#166534' : (status === 'LATE' ? '#854d0e' : (status === 'LEAVE' ? '#1e40af' : '#991b1b'));
      const teacherName = t.nameEn || (t as any).name || 'Faculty';

      return `
        <tr>
          <td style="text-align: center;">${idx + 1}</td>
          <td><strong>${t.teacherId || ''}</strong></td>
          <td>${teacherName}</td>
          <td>${t.designation || ''}</td>
          <td>${t.department || ''}</td>
          <td style="text-align: center; font-family: monospace;">${checkIn}</td>
          <td style="text-align: center; font-family: monospace;">${checkOut}</td>
          <td style="text-align: center; font-weight: bold; color: ${statusColor};">${status}</td>
          <td style="border-bottom: 1px solid #ccc; width: 120px;"></td>
        </tr>
      `;
    }).join('');

    printWindow.document.write(`
      <!DOCTYPE html>
      <html>
        <head>
          <title>Teacher Daily Attendance Sheet - ${attendanceDate}</title>
          <style>
            body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; font-size: 12px; margin: 25px; color: #111; }
            .header { text-align: center; border-bottom: 2px solid #222; padding-bottom: 12px; margin-bottom: 15px; }
            .header h1 { margin: 0; font-size: 20px; text-transform: uppercase; }
            .header p { margin: 3px 0; color: #555; }
            .meta { display: flex; justify-content: space-between; margin-bottom: 15px; font-weight: bold; }
            table { width: 100%; border-collapse: collapse; margin-top: 10px; }
            th, td { border: 1px solid #999; padding: 6px 8px; font-size: 11px; }
            th { background-color: #f3f4f6; text-align: left; }
            .footer { margin-top: 50px; display: flex; justify-content: space-between; padding: 0 40px; }
            .sig-line { border-top: 1px solid #333; width: 180px; text-align: center; padding-top: 5px; font-weight: bold; }
            @media print {
              @page { size: portrait; margin: 15mm; }
            }
          </style>
        </head>
        <body>
          <div class="header">
            <h1>${schoolName}</h1>
            <p>${db?.schoolSettings?.address || ''} | EIIN: ${db?.schoolSettings?.eiin || 'N/A'}</p>
            <h3 style="margin-top: 8px; margin-bottom: 0;">DAILY FACULTY ATTENDANCE SHEET</h3>
          </div>
          <div class="meta">
            <span>Date: ${attendanceDate}</span>
            <span>Total Faculty: ${teachersList.length}</span>
            <span>Generated: ${new Date().toLocaleTimeString()}</span>
          </div>
          <table>
            <thead>
              <tr>
                <th style="width: 30px; text-align: center;">SL</th>
                <th style="width: 70px;">Teacher ID</th>
                <th>Teacher Full Name</th>
                <th>Designation</th>
                <th>Department</th>
                <th style="width: 80px; text-align: center;">In Time</th>
                <th style="width: 80px; text-align: center;">Out Time</th>
                <th style="width: 70px; text-align: center;">Status</th>
                <th style="width: 120px; text-align: center;">Teacher Signature</th>
              </tr>
            </thead>
            <tbody>
              ${rowsHtml}
            </tbody>
          </table>
          <div class="footer">
            <div class="sig-line">Prepared By / Operator</div>
            <div class="sig-line">Headmaster / Principal</div>
          </div>
          <script>
            window.onload = function() { window.print(); };
          </script>
        </body>
      </html>
    `);
    printWindow.document.close();
  };

  // ---------------------------------------------------------------------------
  // Print Single Teacher ID Card (Enlarged High Resolution QR Code)
  // ---------------------------------------------------------------------------
  const handlePrintIdCard = () => {
    if (!idCardTeacher) return;
    const printWindow = window.open('', '_blank');
    if (!printWindow) return;

    const teacherName = idCardTeacher.nameEn || (idCardTeacher as any).name || 'Faculty';

    printWindow.document.write(`
      <!DOCTYPE html>
      <html>
        <head>
          <title>Teacher ID Card - ${teacherName}</title>
          <style>
            body { margin: 0; padding: 20px; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; display: flex; justify-content: center; }
            .card {
              width: 240px;
              height: 390px;
              border-radius: 12px;
              border: 1.5px solid #0f172a;
              box-shadow: 0 4px 12px rgba(0,0,0,0.1);
              overflow: hidden;
              background: #ffffff;
              display: flex;
              flex-direction: column;
              text-align: center;
              position: relative;
              box-sizing: border-box;
            }
            .card-header {
              background: linear-gradient(135deg, #0f172a 0%, #1e1b4b 100%);
              color: #ffffff;
              padding: 10px 8px 6px;
            }
            .school-name { font-size: 11px; font-weight: 800; text-transform: uppercase; margin: 0; line-height: 1.2; }
            .card-badge {
              display: inline-block;
              background: #facc15;
              color: #0f172a;
              font-size: 8.5px;
              font-weight: 900;
              padding: 2px 8px;
              border-radius: 999px;
              margin-top: 4px;
              letter-spacing: 0.5px;
            }
            .photo-wrap {
              margin: 8px auto 4px;
              width: 72px;
              height: 72px;
              border-radius: 50%;
              border: 2.5px solid #1e1b4b;
              overflow: hidden;
              background: #f3f4f6;
              display: flex;
              align-items: center;
              justify-content: center;
            }
            .photo-wrap img { width: 100%; height: 100%; object-fit: cover; }
            .teacher-name { font-size: 12.5px; font-weight: bold; color: #0f172a; margin: 2px 8px 0; }
            .teacher-desig { font-size: 10px; font-weight: 700; color: #4338ca; margin: 1px 0 0; }
            .teacher-dept { font-size: 8.5px; color: #64748b; margin: 0; }
            .card-details {
              padding: 4px 10px;
              font-size: 8.5px;
              color: #334155;
              text-align: left;
              line-height: 1.4;
              background: #f8fafc;
              margin: 4px 10px 0;
              border-radius: 6px;
              border: 1px solid #e2e8f0;
            }
            .card-details span { font-weight: bold; color: #0f172a; }
            .qr-wrap { 
              margin: 6px auto 2px;
              padding: 3px;
              background: #ffffff;
              border: 1.5px solid #0f172a;
              border-radius: 8px;
              display: inline-block;
            }
            .qr-wrap img { width: 92px; height: 92px; display: block; margin: 0 auto; }
            .footer-strip {
              background: #0f172a;
              color: #ffffff;
              font-size: 7.5px;
              padding: 4px 8px;
              margin-top: auto;
              font-weight: 700;
              font-family: monospace;
              display: flex;
              justify-content: space-between;
            }
            @media print {
              body { padding: 0; }
              .card { box-shadow: none; border: 1.5px solid #000; }
            }
          </style>
        </head>
        <body>
          <div class="card">
            <div class="card-header">
              <div class="school-name">${schoolName}</div>
              <div class="card-badge">FACULTY IDENTITY CARD</div>
            </div>
            <div class="photo-wrap">
              ${idCardTeacher.photoUrl ? `<img src="${idCardTeacher.photoUrl}" alt="${teacherName}" />` : `<div style="font-size: 26px; font-weight: bold; color: #1e1b4b;">${teacherName.charAt(0)}</div>`}
            </div>
            <div class="teacher-name">${teacherName}</div>
            <div class="teacher-desig">${idCardTeacher.designation || 'Faculty'}</div>
            <div class="teacher-dept">${idCardTeacher.department || 'General'}</div>
            <div class="card-details">
              <div><span>ID:</span> ${idCardTeacher.teacherId || idCardTeacher.id}</div>
              <div><span>Blood Group:</span> ${idCardTeacher.bloodGroup || 'N/A'}</div>
              <div><span>Phone:</span> ${idCardTeacher.phone || 'N/A'}</div>
            </div>
            <div class="qr-wrap">
              ${idCardQrDataUrl ? `<img src="${idCardQrDataUrl}" alt="QR" />` : ''}
            </div>
            <div class="footer-strip">
              <span>SESSION: ${db?.schoolSettings?.currentAcademicYear || '2026'}</span>
              <span>NON-TRANSFERABLE</span>
            </div>
          </div>
          <script>
            window.onload = function() { window.print(); };
          </script>
        </body>
      </html>
    `);
    printWindow.document.close();
  };

  // ---------------------------------------------------------------------------
  // Filtered Lists & Metrics Calculation
  // ---------------------------------------------------------------------------
  const filteredTeachers = teachersList.filter(t => {
    if (!t) return false;
    const q = (searchQuery || '').toLowerCase();
    const name = (t.nameEn || (t as any).name || '').toLowerCase();
    const tid = (t.teacherId || '').toLowerCase();
    const des = (t.designation || '').toLowerCase();
    const dep = (t.department || '').toLowerCase();
    const ph = (t.phone || '');
    return name.includes(q) || tid.includes(q) || des.includes(q) || dep.includes(q) || ph.includes(q);
  });

  const filteredStaff = staffList.filter(s => {
    if (!s) return false;
    const q = (searchQuery || '').toLowerCase();
    const name = (s.nameEn || (s as any).name || '').toLowerCase();
    const sid = (s.staffId || '').toLowerCase();
    const role = (s.role || '').toLowerCase();
    const ph = (s.phone || '');
    return name.includes(q) || sid.includes(q) || role.includes(q) || ph.includes(q);
  });

  const totalFacultyCount = teachersList.length;
  let presentCount = 0;
  let absentCount = 0;
  let lateCount = 0;
  let leaveCount = 0;

  for (const t of teachersList) {
    const teacherKey = t.teacherId || t.id;
    const rec = teacherAttendanceMap[teacherKey];
    if (rec) {
      if (rec.status === 'present') presentCount++;
      else if (rec.status === 'late') lateCount++;
      else if (rec.status === 'leave') leaveCount++;
      else absentCount++;
    } else {
      absentCount++;
    }
  }

  const attendanceRate = totalFacultyCount > 0
    ? Math.round(((presentCount + lateCount) / totalFacultyCount) * 100)
    : 0;

  return (
    <div className="space-y-5 text-xs">
      {successToast && (
        <div className="bg-emerald-50 border border-emerald-300 text-emerald-800 p-3.5 rounded-xl font-bold flex items-center gap-2 shadow-xs">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{successToast}</span>
        </div>
      )}

      {errorToast && (
        <div className="bg-red-50 border border-red-300 text-red-800 p-3.5 rounded-xl font-bold flex items-center gap-2 shadow-xs">
          <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
          <span>{errorToast}</span>
        </div>
      )}

      {/* Top Header */}
      <div className="bg-white p-4 rounded-xl border border-gray-200 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-bold text-gray-900 flex items-center gap-2">
            <GraduationCap className="w-5 h-5 text-indigo-600" />
            <span>Teachers & Staff Faculty Management</span>
          </h3>
          <p className="text-xs text-gray-500 mt-0.5">
            Faculty profiles, ID cards with scannable QR codes, and automated daily attendance roll call.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {activeTab === 'attendance' ? (
            <>
              <button
                onClick={() => setIsQuickScannerOpen(true)}
                className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs px-3.5 py-2 rounded-lg flex items-center gap-1.5 shadow-xs cursor-pointer transition-colors"
              >
                <Scan className="w-4 h-4" />
                <span>Quick Scanner</span>
              </button>
              <button
                onClick={handlePrintAttendanceSheet}
                className="bg-gray-100 hover:bg-gray-200 text-gray-800 font-bold text-xs px-3 py-2 rounded-lg flex items-center gap-1.5 border border-gray-300 cursor-pointer"
                title="Print Daily Sheet"
              >
                <Printer className="w-4 h-4" />
                <span>Print Sheet</span>
              </button>
            </>
          ) : (
            <div className="flex items-center gap-2">
              <button
                onClick={() => setIsBulkIdModalOpen(true)}
                className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs px-3.5 py-2 rounded-lg flex items-center gap-1.5 shadow-xs cursor-pointer transition-colors"
                title="Generate & Print 8-cards-per-A4 Faculty ID Cards"
              >
                <IdCard className="w-4 h-4 text-amber-300" />
                <span>Generate Teacher ID Cards</span>
              </button>
              <button
                onClick={() => handleOpenAddModal(activeTab === 'staff' ? 'staff' : 'teacher')}
                className="bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs px-4 py-2 rounded-lg flex items-center gap-1.5 shadow-xs cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Add {activeTab === 'staff' ? 'Office Staff' : 'Faculty Teacher'}</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Primary Navigation Tabs */}
      <div className="flex items-center gap-2 border-b border-gray-200">
        <button
          onClick={() => setActiveTab('teachers')}
          className={`pb-2.5 px-3 text-xs font-bold border-b-2 transition-colors cursor-pointer flex items-center gap-1.5 ${
            activeTab === 'teachers'
              ? 'border-indigo-600 text-indigo-700'
              : 'border-transparent text-gray-500 hover:text-gray-900'
          }`}
        >
          <GraduationCap className="w-4 h-4" />
          <span>Teaching Faculty ({teachersList.length})</span>
        </button>

        <button
          onClick={() => setActiveTab('attendance')}
          className={`pb-2.5 px-3 text-xs font-bold border-b-2 transition-colors cursor-pointer flex items-center gap-1.5 ${
            activeTab === 'attendance'
              ? 'border-indigo-600 text-indigo-700'
              : 'border-transparent text-gray-500 hover:text-gray-900'
          }`}
        >
          <Calendar className="w-4 h-4" />
          <span>Faculty Daily Attendance</span>
          <span className="bg-emerald-100 text-emerald-800 text-[10px] px-1.5 py-0.5 rounded-full font-bold">
            Live
          </span>
        </button>

        <button
          onClick={() => setActiveTab('staff')}
          className={`pb-2.5 px-3 text-xs font-bold border-b-2 transition-colors cursor-pointer flex items-center gap-1.5 ${
            activeTab === 'staff'
              ? 'border-indigo-600 text-indigo-700'
              : 'border-transparent text-gray-500 hover:text-gray-900'
          }`}
        >
          <Briefcase className="w-4 h-4" />
          <span>Office Staff ({staffList.length})</span>
        </button>
      </div>

      {/* TAB 1: TEACHING FACULTY DIRECTORY */}
      {activeTab === 'teachers' && (
        <div className="space-y-4">
          <div className="relative max-w-md">
            <Search className="w-4 h-4 absolute left-3 top-2.5 text-gray-400" />
            <input
              type="text"
              placeholder="Search faculty by name, ID, department, or phone..."
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-3 py-2 border border-gray-300 rounded-lg text-xs font-medium focus:ring-2 focus:ring-indigo-500 outline-none"
            />
          </div>

          {filteredTeachers.length === 0 ? (
            <div className="p-8 text-center bg-white rounded-xl border border-gray-200 text-gray-500 space-y-2">
              <GraduationCap className="w-8 h-8 text-indigo-400 mx-auto" />
              <p className="font-bold">No teachers registered in directory yet.</p>
              <p className="text-xs">Click the <strong>Add Faculty Teacher</strong> button above to add faculty members.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredTeachers.map(t => {
                const teacherName = t.nameEn || (t as any).name || 'Faculty Member';
                return (
                  <div key={t.id} className="bg-white rounded-xl border border-gray-200 p-4 shadow-2xs space-y-3 flex flex-col justify-between">
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-3">
                          {t.photoUrl ? (
                            <img
                              src={t.photoUrl}
                              alt={teacherName}
                              className="w-12 h-12 rounded-full object-cover border-2 border-indigo-200 shrink-0"
                            />
                          ) : (
                            <div className="w-12 h-12 rounded-full bg-indigo-50 text-indigo-700 font-bold flex items-center justify-center text-sm border-2 border-indigo-200 shrink-0">
                              {teacherName.charAt(0)}
                            </div>
                          )}
                          <div>
                            <h4 className="text-sm font-bold text-gray-900">{teacherName}</h4>
                            <p className="text-xs font-medium text-gray-600">{t.designation || 'Teacher'}</p>
                            <span className="font-mono text-[10px] bg-indigo-50 text-indigo-800 font-bold px-1.5 py-0.5 rounded mt-0.5 inline-block">
                              {t.teacherId || t.id}
                            </span>
                          </div>
                        </div>

                        {t.bloodGroup && (
                          <span className="bg-rose-50 text-rose-700 border border-rose-200 font-bold px-1.5 py-0.5 rounded text-[10px] shrink-0 flex items-center gap-0.5">
                            <Droplet className="w-3 h-3 text-rose-500" />
                            <span>{t.bloodGroup}</span>
                          </span>
                        )}
                      </div>

                      <div className="bg-gray-50 p-2.5 rounded-lg text-xs space-y-1 text-gray-600">
                        <div className="flex justify-between">
                          <span>Department:</span>
                          <strong className="text-gray-800">{t.department || 'General'}</strong>
                        </div>
                        <div className="flex justify-between">
                          <span>Qualification:</span>
                          <span className="font-medium text-gray-800">{t.qualification || 'N/A'}</span>
                        </div>
                        {t.biometricDeviceId && (
                          <div className="flex justify-between">
                            <span className="flex items-center gap-1 text-purple-700">
                              <Fingerprint className="w-3 h-3" />
                              <span>Biometric PIN:</span>
                            </span>
                            <strong className="text-purple-800 font-mono">{t.biometricDeviceId}</strong>
                          </div>
                        )}
                        <div className="flex justify-between font-mono">
                          <span>Phone:</span>
                          <span className="font-bold text-gray-900">{t.phone || 'N/A'}</span>
                        </div>
                        {t.email && (
                          <div className="flex justify-between truncate">
                            <span>Email:</span>
                            <span className="text-blue-600 font-mono truncate max-w-[170px]">{t.email}</span>
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center justify-between pt-2 border-t border-gray-100 text-xs">
                      <button
                        type="button"
                        onClick={() => handleOpenIdCard(t)}
                        className="bg-indigo-50 hover:bg-indigo-100 text-indigo-800 font-bold px-2.5 py-1.5 rounded-lg flex items-center gap-1.5 transition-colors cursor-pointer"
                        title="Generate and Print Teacher ID Card"
                      >
                        <QrCode className="w-3.5 h-3.5 text-indigo-600" />
                        <span>ID Card</span>
                      </button>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleOpenEditModal(t)}
                          className="text-gray-600 hover:text-indigo-600 hover:bg-gray-100 p-1.5 rounded-lg cursor-pointer transition-colors"
                          title="Edit Profile & Photo"
                        >
                          <Edit className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget({ id: t.id, name: teacherName, type: 'teacher' })}
                          className="text-red-500 hover:text-red-700 hover:bg-red-50 p-1.5 rounded-lg cursor-pointer transition-colors"
                          title="Delete Record"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: FACULTY DAILY ATTENDANCE & ROLL CALL */}
      {activeTab === 'attendance' && (
        <div className="space-y-4">
          <div className="bg-white p-3.5 rounded-xl border border-gray-200 shadow-2xs flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <label className="font-bold text-gray-700 flex items-center gap-1.5">
                <Calendar className="w-4 h-4 text-indigo-600" />
                <span>Attendance Date:</span>
              </label>
              <input
                type="date"
                value={attendanceDate}
                onChange={e => setAttendanceDate(e.target.value)}
                className="border border-gray-300 rounded-lg px-2.5 py-1.5 font-bold text-gray-800 text-xs focus:ring-2 focus:ring-indigo-500 outline-none"
              />
              <button
                type="button"
                onClick={() => syncAttendanceForDate(attendanceDate)}
                className="p-1.5 text-gray-500 hover:text-indigo-600 hover:bg-gray-100 rounded-lg cursor-pointer"
                title="Refresh Status"
              >
                <RefreshCw className="w-4 h-4" />
              </button>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleMarkAllTeachersPresent}
                className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold px-3 py-1.5 rounded-lg flex items-center gap-1 cursor-pointer transition-colors shadow-2xs"
              >
                <Check className="w-3.5 h-3.5" />
                <span>Mark All Present</span>
              </button>

              <button
                type="button"
                onClick={handleExportAttendanceCsv}
                className="bg-gray-50 hover:bg-gray-100 border border-gray-300 text-gray-700 font-bold px-3 py-1.5 rounded-lg flex items-center gap-1 cursor-pointer transition-colors"
                title="Export CSV"
              >
                <Download className="w-3.5 h-3.5 text-gray-600" />
                <span>CSV</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-3">
            <div className="bg-white p-3 rounded-xl border border-gray-200 shadow-2xs text-center">
              <p className="text-[11px] font-bold text-gray-500 uppercase tracking-wide">Total Faculty</p>
              <p className="text-xl font-black text-gray-900 mt-0.5">{totalFacultyCount}</p>
            </div>
            <div className="bg-emerald-50 p-3 rounded-xl border border-emerald-200 shadow-2xs text-center">
              <p className="text-[11px] font-bold text-emerald-800 uppercase tracking-wide">Present</p>
              <p className="text-xl font-black text-emerald-700 mt-0.5">{presentCount}</p>
            </div>
            <div className="bg-red-50 p-3 rounded-xl border border-red-200 shadow-2xs text-center">
              <p className="text-[11px] font-bold text-red-800 uppercase tracking-wide">Absent</p>
              <p className="text-xl font-black text-red-700 mt-0.5">{absentCount}</p>
            </div>
            <div className="bg-amber-50 p-3 rounded-xl border border-amber-200 shadow-2xs text-center">
              <p className="text-[11px] font-bold text-amber-800 uppercase tracking-wide">Late</p>
              <p className="text-xl font-black text-amber-700 mt-0.5">{lateCount}</p>
            </div>
            <div className="bg-blue-50 p-3 rounded-xl border border-blue-200 shadow-2xs text-center">
              <p className="text-[11px] font-bold text-blue-800 uppercase tracking-wide">Leave</p>
              <p className="text-xl font-black text-blue-700 mt-0.5">{leaveCount}</p>
            </div>
            <div className="bg-indigo-50 p-3 rounded-xl border border-indigo-200 shadow-2xs text-center">
              <p className="text-[11px] font-bold text-indigo-800 uppercase tracking-wide">Today's Rate</p>
              <p className="text-xl font-black text-indigo-700 mt-0.5">{attendanceRate}%</p>
            </div>
          </div>

          <div className="bg-white rounded-xl border border-gray-200 shadow-2xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-gray-50 border-b border-gray-200 text-gray-600 font-bold text-[11px]">
                    <th className="py-2.5 px-3 w-12 text-center">Photo</th>
                    <th className="py-2.5 px-3">Faculty Member</th>
                    <th className="py-2.5 px-3">Department</th>
                    <th className="py-2.5 px-3 text-center">Check-In</th>
                    <th className="py-2.5 px-3 text-center">Check-Out</th>
                    <th className="py-2.5 px-3 text-center">Attendance Status</th>
                    <th className="py-2.5 px-3 text-center">Source</th>
                    <th className="py-2.5 px-3 text-right">Card</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 text-xs">
                  {teachersList.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-8 text-center text-gray-400">
                        No teachers found in directory.
                      </td>
                    </tr>
                  ) : (
                    teachersList.map((teacher) => {
                      const teacherKey = teacher.teacherId || teacher.id;
                      const rec = teacherAttendanceMap[teacherKey];
                      const currentStatus = rec?.status || 'absent';
                      const checkIn = rec?.checkInTime || '--';
                      const checkOut = rec?.checkOutTime || '--';
                      const source = rec?.source || 'N/A';
                      const teacherName = teacher.nameEn || (teacher as any).name || 'Faculty Member';

                      return (
                        <tr key={teacher.id} className="hover:bg-gray-50/70 transition-colors">
                          <td className="py-2 px-3 text-center">
                            {teacher.photoUrl ? (
                              <img
                                src={teacher.photoUrl}
                                alt={teacherName}
                                className="w-8 h-8 rounded-full object-cover mx-auto border border-gray-200"
                              />
                            ) : (
                              <div className="w-8 h-8 rounded-full bg-indigo-50 text-indigo-700 font-bold flex items-center justify-center mx-auto text-[11px]">
                                {teacherName.charAt(0)}
                              </div>
                            )}
                          </td>
                          <td className="py-2 px-3">
                            <strong className="text-gray-900 block font-semibold">{teacherName}</strong>
                            <div className="flex items-center gap-1.5 mt-0.5">
                              <span className="font-mono text-[10px] text-gray-500 font-bold">{teacher.teacherId || teacher.id}</span>
                              <span className="text-[10px] text-gray-400">•</span>
                              <span className="text-[10px] text-gray-600">{teacher.designation || 'Teacher'}</span>
                            </div>
                          </td>
                          <td className="py-2 px-3 text-gray-700">
                            <span>{teacher.department || 'General'}</span>
                          </td>
                          <td className="py-2 px-3 text-center font-mono text-[11px]">
                            {checkIn !== '--' ? (
                              <span className="bg-emerald-50 text-emerald-800 px-2 py-0.5 rounded font-bold border border-emerald-200">
                                {checkIn}
                              </span>
                            ) : (
                              <span className="text-gray-400">--</span>
                            )}
                          </td>
                          <td className="py-2 px-3 text-center font-mono text-[11px]">
                            {checkOut !== '--' ? (
                              <span className="bg-blue-50 text-blue-800 px-2 py-0.5 rounded font-bold border border-blue-200">
                                {checkOut}
                              </span>
                            ) : (
                              <span className="text-gray-400">--</span>
                            )}
                          </td>
                          <td className="py-2 px-3">
                            <div className="flex items-center justify-center gap-1">
                              <button
                                type="button"
                                onClick={() => handleUpdateTeacherStatus(teacher, 'present')}
                                className={`px-2 py-1 rounded text-[11px] font-bold cursor-pointer transition-colors ${
                                  currentStatus === 'present'
                                    ? 'bg-emerald-600 text-white shadow-2xs'
                                    : 'bg-gray-100 text-gray-600 hover:bg-emerald-50 hover:text-emerald-700'
                                }`}
                              >
                                P
                              </button>
                              <button
                                type="button"
                                onClick={() => handleUpdateTeacherStatus(teacher, 'absent')}
                                className={`px-2 py-1 rounded text-[11px] font-bold cursor-pointer transition-colors ${
                                  currentStatus === 'absent'
                                    ? 'bg-red-600 text-white shadow-2xs'
                                    : 'bg-gray-100 text-gray-600 hover:bg-red-50 hover:text-red-700'
                                }`}
                              >
                                A
                              </button>
                              <button
                                type="button"
                                onClick={() => handleUpdateTeacherStatus(teacher, 'late')}
                                className={`px-2 py-1 rounded text-[11px] font-bold cursor-pointer transition-colors ${
                                  currentStatus === 'late'
                                    ? 'bg-amber-600 text-white shadow-2xs'
                                    : 'bg-gray-100 text-gray-600 hover:bg-amber-50 hover:text-amber-700'
                                }`}
                              >
                                L
                              </button>
                              <button
                                type="button"
                                onClick={() => handleUpdateTeacherStatus(teacher, 'leave')}
                                className={`px-2 py-1 rounded text-[11px] font-bold cursor-pointer transition-colors ${
                                  currentStatus === 'leave'
                                    ? 'bg-blue-600 text-white shadow-2xs'
                                    : 'bg-gray-100 text-gray-600 hover:bg-blue-50 hover:text-blue-700'
                                }`}
                              >
                                LV
                              </button>
                            </div>
                          </td>
                          <td className="py-2 px-3 text-center">
                            {rec ? (
                              <span className="font-mono text-[10px] bg-gray-100 text-gray-700 px-1.5 py-0.5 rounded font-semibold uppercase">
                                {source}
                              </span>
                            ) : (
                              <span className="text-gray-300">--</span>
                            )}
                          </td>
                          <td className="py-2 px-3 text-right">
                            <button
                              type="button"
                              onClick={() => handleOpenIdCard(teacher)}
                              className="text-indigo-600 hover:text-indigo-800 hover:bg-indigo-50 p-1.5 rounded-lg cursor-pointer"
                              title="Teacher ID Card"
                            >
                              <QrCode className="w-4 h-4" />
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

      {/* TAB 3: OFFICE STAFF LIST */}
      {activeTab === 'staff' && (
        <div className="space-y-4">
          <div className="relative max-w-md">
            <Search className="w-4 h-4 absolute left-3 top-2.5 text-gray-400" />
            <input
              type="text"
              placeholder="Search staff by name, ID, or phone..."
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-3 py-2 border border-gray-300 rounded-lg text-xs font-medium focus:ring-2 focus:ring-indigo-500 outline-none"
            />
          </div>

          {filteredStaff.length === 0 ? (
            <div className="p-8 text-center bg-white rounded-xl border border-gray-200 text-gray-500 space-y-2">
              <Briefcase className="w-8 h-8 text-purple-400 mx-auto" />
              <p className="font-bold">No office staff registered yet.</p>
              <p className="text-xs">Click the <strong>Add Office Staff</strong> button above to register office staff.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredStaff.map(s => {
                const staffName = s.nameEn || (s as any).name || 'Staff Member';
                return (
                  <div key={s.id} className="bg-white rounded-xl border border-gray-200 p-4 shadow-2xs space-y-3 flex flex-col justify-between">
                    <div className="space-y-2">
                      <div className="flex items-start justify-between">
                        <div>
                          <h4 className="text-sm font-bold text-gray-900">{staffName}</h4>
                          <p className="text-xs font-bold text-purple-700">{s.role || 'Staff'}</p>
                        </div>
                        <span className="font-mono text-[10px] bg-gray-100 px-2 py-0.5 rounded font-bold">
                          {s.staffId || s.id}
                        </span>
                      </div>
                      <div className="bg-gray-50 p-2.5 rounded-lg text-xs space-y-1">
                        <p className="font-mono text-gray-700 flex justify-between">
                          <span>Phone:</span>
                          <strong className="text-gray-900">{s.phone || 'N/A'}</strong>
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center justify-between pt-2 border-t text-xs">
                      <span className="text-[11px] text-gray-500 capitalize">Status: {s.status || 'Active'}</span>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget({ id: s.id, name: staffName, type: 'staff' })}
                        className="text-red-600 hover:text-red-800 hover:bg-red-50 px-2 py-1 rounded-lg font-bold flex items-center gap-1 cursor-pointer transition-colors"
                        title="Delete Staff Record"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Delete</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* MODAL 1: TEACHER ID CARD PREVIEW & PRINT TEMPLATE */}
      {idCardTeacher && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-sm w-full p-5 shadow-2xl border border-gray-200 space-y-4">
            <div className="flex items-center justify-between border-b pb-3">
              <h3 className="font-bold text-sm text-gray-900 flex items-center gap-1.5">
                <QrCode className="w-4 h-4 text-indigo-600" />
                <span>Teacher ID Card Preview</span>
              </h3>
              <button
                onClick={() => setIdCardTeacher(null)}
                className="text-gray-400 hover:text-gray-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="mx-auto w-[240px] rounded-xl border border-slate-900 overflow-hidden shadow-md bg-white text-center flex flex-col">
              <div className="bg-gradient-to-r from-slate-950 via-slate-900 to-slate-950 text-white p-3">
                <h4 className="text-[11px] font-black uppercase tracking-wide leading-tight line-clamp-1">
                  {schoolName}
                </h4>
                <div className="inline-block bg-amber-400 text-slate-950 text-[9px] font-extrabold px-2.5 py-0.5 rounded-full mt-1 tracking-wider">
                  FACULTY IDENTITY CARD
                </div>
              </div>

              <div className="my-2 mx-auto">
                <div className="w-20 h-20 rounded-full border-2 border-slate-900 overflow-hidden bg-gray-100 flex items-center justify-center shadow-inner">
                  {idCardTeacher.photoUrl ? (
                    <img
                      src={idCardTeacher.photoUrl}
                      alt={idCardTeacher.nameEn || 'Faculty'}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <span className="text-2xl font-black text-indigo-900">
                      {(idCardTeacher.nameEn || (idCardTeacher as any).name || 'F').charAt(0)}
                    </span>
                  )}
                </div>
              </div>

              <div className="px-3">
                <h5 className="font-bold text-sm text-gray-900 leading-tight">
                  {idCardTeacher.nameEn || (idCardTeacher as any).name || 'Faculty Member'}
                </h5>
                <p className="text-[10px] font-bold text-indigo-700 mt-0.5">{idCardTeacher.designation || 'Faculty'}</p>
                <p className="text-[9px] text-gray-500">{idCardTeacher.department || 'General'}</p>
              </div>

              <div className="bg-gray-50 border border-gray-200 rounded-lg p-2 m-2 text-left text-[9px] space-y-0.5 text-gray-700 font-medium">
                <div className="flex justify-between">
                  <span>Teacher ID:</span>
                  <strong className="font-mono text-gray-900">{idCardTeacher.teacherId || idCardTeacher.id}</strong>
                </div>
                {idCardTeacher.bloodGroup && (
                  <div className="flex justify-between">
                    <span>Blood Group:</span>
                    <strong className="text-rose-700 font-bold">{idCardTeacher.bloodGroup}</strong>
                  </div>
                )}
                <div className="flex justify-between">
                  <span>Phone:</span>
                  <span className="font-mono text-gray-900">{idCardTeacher.phone || 'N/A'}</span>
                </div>
              </div>

              {/* Large High-Contrast QR Code View */}
              <div className="my-1 flex flex-col items-center justify-center">
                <div className="p-1 bg-white border-2 border-slate-900 rounded-lg shadow-2xs">
                  {idCardQrDataUrl ? (
                    <img src={idCardQrDataUrl} alt="QR Code" className="w-24 h-24 mx-auto block" />
                  ) : (
                    <div className="w-24 h-24 bg-gray-100 mx-auto flex items-center justify-center text-gray-400">
                      <QrCode className="w-8 h-8" />
                    </div>
                  )}
                </div>
                <span className="text-[8px] font-mono font-bold text-slate-800 mt-0.5">
                  {idCardTeacher.teacherId || idCardTeacher.id}
                </span>
              </div>

              <div className="bg-slate-900 text-white px-2 py-1 text-[8px] font-mono flex justify-between">
                <span>SESSION: {db?.schoolSettings?.currentAcademicYear || '2026'}</span>
                <span>NON-TRANSFERABLE</span>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t">
              <button
                type="button"
                onClick={() => setIdCardTeacher(null)}
                className="px-3.5 py-1.5 border rounded-lg text-gray-700 font-bold hover:bg-gray-50 cursor-pointer text-xs"
              >
                Close
              </button>
              <button
                type="button"
                onClick={handlePrintIdCard}
                className="px-4 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-lg shadow-xs flex items-center gap-1.5 cursor-pointer text-xs"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Print ID Card</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 2: QUICK TEACHER ATTENDANCE SCANNER */}
      {isQuickScannerOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-5 shadow-2xl border border-gray-200 space-y-4">
            <div className="flex items-center justify-between border-b pb-3">
              <h3 className="font-bold text-sm text-gray-900 flex items-center gap-1.5">
                <Scan className="w-4 h-4 text-indigo-600" />
                <span>Quick Faculty Attendance Scanner</span>
              </h3>
              <button
                onClick={handleCloseQuickScanner}
                className="text-gray-400 hover:text-gray-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex items-center justify-between text-xs text-gray-500">
              <span>Date: <strong>{attendanceDate}</strong></span>
              <button
                type="button"
                onClick={() => setSoundEnabled(!soundEnabled)}
                className="flex items-center gap-1 text-gray-600 hover:text-gray-900 cursor-pointer"
              >
                {soundEnabled ? <Volume2 className="w-3.5 h-3.5 text-emerald-600" /> : <VolumeX className="w-3.5 h-3.5 text-gray-400" />}
                <span>{soundEnabled ? 'Beep On' : 'Beep Off'}</span>
              </button>
            </div>

            <div className="relative bg-gray-900 rounded-xl overflow-hidden aspect-[4/3] flex items-center justify-center text-white">
              <div id="quick-teacher-qr-reader" className="w-full h-full" />
              {!isCameraActive && (
                <div className="absolute inset-0 flex flex-col items-center justify-center p-4 text-center bg-gray-900/90 z-10 space-y-3">
                  <Camera className="w-8 h-8 text-indigo-400" />
                  <p className="text-xs text-gray-300">
                    Use your camera or connect a hardware barcode/QR gun to scan teacher cards.
                  </p>
                  <button
                    type="button"
                    onClick={startCamera}
                    className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold px-4 py-2 rounded-lg flex items-center gap-1.5 cursor-pointer text-xs"
                  >
                    <Camera className="w-4 h-4" />
                    <span>Start Camera Scanner</span>
                  </button>
                </div>
              )}
            </div>

            {scannerFeedback && (
              <div className={`p-3 rounded-xl border flex items-center gap-3 ${
                scannerFeedback.type === 'success'
                  ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                  : 'bg-red-50 border-red-300 text-red-900'
              }`}>
                {scannerFeedback.photoUrl ? (
                  <img
                    src={scannerFeedback.photoUrl}
                    alt={scannerFeedback.teacherName || 'Faculty'}
                    className="w-10 h-10 rounded-full object-cover border-2 border-white shadow-xs"
                  />
                ) : (
                  <CheckCircle2 className="w-6 h-6 text-emerald-600 shrink-0" />
                )}
                <div>
                  <h5 className="font-black text-xs">{scannerFeedback.message}</h5>
                  <p className="text-[11px] font-bold mt-0.5">{scannerFeedback.teacherName}</p>
                  {scannerFeedback.checkInTime && (
                    <p className="text-[10px] text-gray-600 mt-0.5 font-mono">
                      In: {scannerFeedback.checkInTime} {scannerFeedback.checkOutTime ? `| Out: ${scannerFeedback.checkOutTime}` : ''}
                    </p>
                  )}
                </div>
              </div>
            )}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                executeTeacherScan(manualScanInput);
              }}
              className="flex items-center gap-2"
            >
              <input
                type="text"
                autoFocus
                placeholder="Hardware scanner / Type Teacher ID (e.g. TCH-001)..."
                value={manualScanInput}
                onChange={e => setManualScanInput(e.target.value)}
                className="flex-1 border border-gray-300 rounded-lg p-2 text-xs font-mono font-bold focus:ring-2 focus:ring-indigo-500 outline-none"
              />
              <button
                type="submit"
                className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold px-4 py-2 rounded-lg text-xs cursor-pointer"
              >
                Enter
              </button>
            </form>

            <div className="flex justify-end pt-2 border-t">
              <button
                type="button"
                onClick={handleCloseQuickScanner}
                className="px-4 py-2 border rounded-lg text-gray-700 font-bold hover:bg-gray-50 cursor-pointer text-xs"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 3: ADD / EDIT TEACHER OR STAFF */}
      {isAdding && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-gray-200 max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b pb-3 mb-4">
              <h3 className="text-sm font-bold text-gray-900 flex items-center gap-1.5">
                <Plus className="w-4 h-4 text-indigo-600" />
                <span>
                  {editingTeacher
                    ? `Edit Faculty: ${editingTeacher.nameEn || (editingTeacher as any).name || ''}`
                    : `Register ${memberType === 'teacher' ? 'Teaching Faculty' : 'Office Staff'}`}
                </span>
              </h3>
              <button
                onClick={() => {
                  setIsAdding(false);
                  setEditingTeacher(null);
                }}
                className="text-gray-400 hover:text-gray-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveMember} className="space-y-3.5">
              {!editingTeacher && (
                <div>
                  <label className="block font-semibold text-gray-700 mb-1">Select Member Type</label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setMemberType('teacher');
                        setFormState(prev => ({
                          ...prev,
                          roleOrDesignation: 'Assistant Teacher',
                          qualification: 'M.Sc'
                        }));
                      }}
                      className={`py-2 rounded-lg font-bold border cursor-pointer ${
                        memberType === 'teacher' ? 'bg-indigo-600 text-white border-indigo-700 shadow-2xs' : 'bg-gray-50 text-gray-700'
                      }`}
                    >
                      Teaching Faculty
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setMemberType('staff');
                        setFormState(prev => ({
                          ...prev,
                          roleOrDesignation: 'Office Assistant',
                          qualification: 'Graduate'
                        }));
                      }}
                      className={`py-2 rounded-lg font-bold border cursor-pointer ${
                        memberType === 'staff' ? 'bg-indigo-600 text-white border-indigo-700 shadow-2xs' : 'bg-gray-50 text-gray-700'
                      }`}
                    >
                      Office Staff
                    </button>
                  </div>
                </div>
              )}

              {memberType === 'teacher' && (
                <div className="p-3 bg-gray-50 border border-gray-200 rounded-xl space-y-2">
                  <label className="block font-bold text-gray-700 text-xs">
                    Teacher Photo (For ID Card & Attendance)
                  </label>
                  <div className="flex items-center gap-3">
                    <div className="w-16 h-16 rounded-xl border-2 border-dashed border-gray-300 bg-white flex items-center justify-center overflow-hidden shrink-0">
                      {formState.photoUrl ? (
                        <img
                          src={formState.photoUrl}
                          alt="Preview"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <Camera className="w-6 h-6 text-gray-400" />
                      )}
                    </div>
                    <div className="flex-1 space-y-1.5">
                      <label className="inline-flex items-center gap-1.5 bg-white hover:bg-gray-50 border border-gray-300 text-gray-700 font-bold px-3 py-1.5 rounded-lg cursor-pointer text-xs shadow-2xs">
                        <Upload className="w-3.5 h-3.5" />
                        <span>Upload Photo (JPG/PNG)</span>
                        <input
                          type="file"
                          accept="image/png, image/jpeg, image/jpg"
                          onChange={handlePhotoUpload}
                          className="hidden"
                        />
                      </label>
                      {formState.photoUrl && (
                        <button
                          type="button"
                          onClick={() => setFormState(prev => ({ ...prev, photoUrl: '' }))}
                          className="text-red-500 hover:text-red-700 text-[11px] font-bold block"
                        >
                          Remove Photo
                        </button>
                      )}
                      <p className="text-[10px] text-gray-500">
                        Square photo recommended. Renders directly on physical ID Card and scanner screen.
                      </p>
                    </div>
                  </div>
                </div>
              )}

              <div>
                <label className="block font-semibold text-gray-700 mb-1">Full Name (English) *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Mohammad Rafiqul Islam"
                  value={formState.nameEn}
                  onChange={e => setFormState({ ...formState, nameEn: e.target.value })}
                  className="w-full border rounded-lg p-2 font-bold"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-gray-700 mb-1">
                    {memberType === 'teacher' ? 'Designation *' : 'Role *'}
                  </label>
                  <input
                    type="text"
                    required
                    value={formState.roleOrDesignation}
                    onChange={e => setFormState({ ...formState, roleOrDesignation: e.target.value })}
                    className="w-full border rounded-lg p-2 font-medium"
                    placeholder={memberType === 'teacher' ? 'Assistant Teacher' : 'Office Assistant'}
                  />
                </div>
                {memberType === 'teacher' ? (
                  <div>
                    <label className="block font-semibold text-gray-700 mb-1">Department</label>
                    <input
                      type="text"
                      value={formState.department}
                      onChange={e => setFormState({ ...formState, department: e.target.value })}
                      className="w-full border rounded-lg p-2 font-medium"
                      placeholder="e.g. Mathematics"
                    />
                  </div>
                ) : (
                  <div>
                    <label className="block font-semibold text-gray-700 mb-1">Phone *</label>
                    <input
                      type="text"
                      required
                      placeholder="+880 17..."
                      value={formState.phone}
                      onChange={e => setFormState({ ...formState, phone: e.target.value })}
                      className="w-full border rounded-lg p-2 font-mono"
                    />
                  </div>
                )}
              </div>

              {memberType === 'teacher' && (
                <>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block font-semibold text-gray-700 mb-1">Phone Number *</label>
                      <input
                        type="text"
                        required
                        placeholder="+880 17..."
                        value={formState.phone}
                        onChange={e => setFormState({ ...formState, phone: e.target.value })}
                        className="w-full border rounded-lg p-2 font-mono"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-gray-700 mb-1">Blood Group</label>
                      <select
                        value={formState.bloodGroup}
                        onChange={e => setFormState({ ...formState, bloodGroup: e.target.value })}
                        className="w-full border rounded-lg p-2 font-bold"
                      >
                        <option value="">Select (Optional)</option>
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

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block font-semibold text-gray-700 mb-1">Qualification</label>
                      <input
                        type="text"
                        value={formState.qualification}
                        onChange={e => setFormState({ ...formState, qualification: e.target.value })}
                        className="w-full border rounded-lg p-2"
                        placeholder="e.g. M.Sc (DU)"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-gray-700 mb-1">
                        Biometric Device ID (ZKTeco PIN)
                      </label>
                      <input
                        type="text"
                        placeholder="e.g. 101, 201"
                        value={formState.biometricDeviceId}
                        onChange={e => setFormState({ ...formState, biometricDeviceId: e.target.value })}
                        className="w-full border rounded-lg p-2 font-mono"
                      />
                    </div>
                  </div>
                </>
              )}

              <div>
                <label className="block font-semibold text-gray-700 mb-1">Official Email (Optional)</label>
                <input
                  type="email"
                  placeholder="e.g. teacher@school.edu.bd"
                  value={formState.email}
                  onChange={e => setFormState({ ...formState, email: e.target.value })}
                  className="w-full border rounded-lg p-2 font-mono"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t">
                <button
                  type="button"
                  onClick={() => {
                    setIsAdding(false);
                    setEditingTeacher(null);
                  }}
                  className="px-4 py-2 border rounded-lg text-gray-700 font-bold hover:bg-gray-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-blue-600 hover:bg-blue-500 text-white font-bold rounded-lg shadow-sm cursor-pointer"
                >
                  {editingTeacher ? 'Update Profile' : `Save ${memberType === 'teacher' ? 'Teacher' : 'Staff'} Record`}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 4: DELETE RECORD CONFIRMATION */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-sm w-full p-5 shadow-2xl border border-gray-200 space-y-3">
            <div className="flex items-center gap-2 text-red-600 font-bold text-sm">
              <ShieldAlert className="w-5 h-5 shrink-0" />
              <span>Confirm Record Deletion</span>
            </div>
            <p className="text-gray-700 text-xs">
              Are you sure you want to permanently delete the {deleteTarget.type === 'teacher' ? 'teacher' : 'staff'} record for:
            </p>
            <div className="p-2.5 bg-red-50 border border-red-200 rounded-lg font-bold text-red-900 text-xs">
              {deleteTarget.name}
            </div>
            <p className="text-[11px] text-gray-500">
              This action will remove the record from the institution faculty directory immediately.
            </p>
            <div className="flex justify-end gap-2 pt-2 border-t">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="px-3.5 py-1.5 border rounded-lg text-gray-700 font-bold hover:bg-gray-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                className="px-4 py-1.5 bg-red-600 hover:bg-red-700 text-white font-bold rounded-lg shadow-xs cursor-pointer flex items-center gap-1"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Yes, Delete Record</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Bulk Faculty ID Cards Modal */}
      {isBulkIdModalOpen && (
        <ErrorBoundary fallbackTitle="Bulk Faculty ID Card Generator">
          <BulkIdCardModal
            type="teacher"
            db={db}
            onClose={() => setIsBulkIdModalOpen(false)}
          />
        </ErrorBoundary>
      )}
    </div>
  );
};
