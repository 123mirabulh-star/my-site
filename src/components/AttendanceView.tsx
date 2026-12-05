import React, { useState, useEffect, useRef } from 'react';
import {
  CalendarCheck,
  Check,
  X,
  Clock,
  Calendar,
  Save,
  CheckCircle2,
  Users,
  QrCode,
  ScanLine,
  ShieldCheck,
  History,
  AlertCircle,
  Sparkles,
  Volume2,
  Copy,
  ExternalLink,
  Lock,
  Printer,
  Download,
  FileText,
  Zap,
  Fingerprint,
  Radio,
  Cpu,
  Sliders
} from 'lucide-react';
import { Student, AttendanceRecord, AttendanceIntegrationSettings } from '../types';
import { AppDatabase, logAuditAction } from '../services/storage';
import { DEFAULT_ATTENDANCE_INTEGRATIONS } from '../data/initialData';
import { printElement } from '../utils/printHelper';
import { downloadCsv } from '../utils/downloadHelper';
import { getLocalDateString, findStudentByPayload, broadcastAttendanceScan, subscribeToAttendanceSync } from '../utils/attendanceSync';

export interface QrScanResult {
  success: boolean;
  message: string;
  student?: Student;
  timestamp: string;
}

export interface ScanHistoryItem {
  id: string;
  student: Student;
  timestamp: string;
  message: string;
}

interface AttendanceViewProps {
  db: AppDatabase;
  onUpdateDb: (updated: AppDatabase) => void;
  onOpenScannerRoute?: () => void;
}

export const AttendanceView: React.FC<AttendanceViewProps> = ({
  db,
  onUpdateDb,
  onOpenScannerRoute
}) => {
  const [selectedDate, setSelectedDate] = useState<string>(() => getLocalDateString());
  const [selectedClassId, setSelectedClassId] = useState<string>(
    db.classes[0]?.id || 'c10'
  );
  const [selectedSectionId, setSelectedSectionId] = useState<string>(
    db.sections.find(s => s.classId === (db.classes[0]?.id || 'c10'))?.id ||
      db.sections[0]?.id ||
      's-padma-10'
  );

  // Available sections for current class
  const classSections = db.sections.filter(s => s.classId === selectedClassId);
  const activeSections = classSections.length > 0 ? classSections : db.sections;

  // Filter active students for current class & section and SORT by Roll (Ascending)
  const students = (db.students || [])
    .filter(
      s =>
        s.classId === selectedClassId &&
        (selectedSectionId === 'all' || s.sectionId === selectedSectionId) &&
        s.status === 'active'
    )
    .sort((a, b) => (Number(a.rollNo) || 0) - (Number(b.rollNo) || 0)); // রোল নম্বর অনুযায়ী ক্রমানুসারে সাজানো

  // Robust helper to match attendance record with student record
  const getStudentStatusFromRecords = (student: Student, records: AttendanceRecord[]): 'present' | 'absent' | 'late' | 'leave' => {
    const sId = (student.id || '').toLowerCase().trim();
    const stdId = (student.studentId || '').toLowerCase().trim();
    const adm = (student.admissionNo || '').toLowerCase().trim();

    const record = records.find(r => {
      const rId = (r.studentId || '').toLowerCase().trim();
      return rId === sId || (stdId && rId === stdId) || (adm && rId === adm);
    });

    return record ? record.status : 'absent';
  };

  // Status mapping: studentId -> 'present' | 'absent' | 'late' | 'leave'
  // Default to Absent (or Unmarked) instead of All Present
  const [statusMap, setStatusMap] = useState<Record<string, 'present' | 'absent' | 'late' | 'leave'>>(() => {
    const map: Record<string, 'present' | 'absent' | 'late' | 'leave'> = {};
    const today = getLocalDateString();
    const recordsForDate = (db.attendance || []).filter(a => (a.date || '').trim() === today);

    for (const s of db.students) {
      map[s.id] = getStudentStatusFromRecords(s, recordsForDate);
    }
    return map;
  });

  // Source mapping: studentId -> 'qr' | 'biometric_device' | 'usb_fingerprint' | 'manual'
  const [sourceMap, setSourceMap] = useState<Record<string, 'qr' | 'biometric_device' | 'usb_fingerprint' | 'manual'>>(() => {
    const map: Record<string, 'qr' | 'biometric_device' | 'usb_fingerprint' | 'manual'> = {};
    const today = getLocalDateString();
    const recordsForDate = (db.attendance || []).filter(a => (a.date || '').trim() === today);
    for (const s of db.students) {
      const sId = (s.id || '').toLowerCase().trim();
      const stdId = (s.studentId || '').toLowerCase().trim();
      const adm = (s.admissionNo || '').toLowerCase().trim();
      const rec = recordsForDate.find(r => {
        const rId = (r.studentId || '').toLowerCase().trim();
        return rId === sId || (stdId && rId === stdId) || (adm && rId === adm);
      });
      if (rec && rec.source) {
        map[s.id] = rec.source as any;
      }
    }
    return map;
  });

  const [savedSuccess, setSavedSuccess] = useState(false);
  const [copyNotice, setCopyNotice] = useState<string>('');
  const [isPrintModalOpen, setIsPrintModalOpen] = useState(false);
  const [isIntegrationsModalOpen, setIsIntegrationsModalOpen] = useState(false);
  const [simulatingBio, setSimulatingBio] = useState(false);
  const [simulatingUsb, setSimulatingUsb] = useState(false);
  const [integrationSimMessage, setIntegrationSimMessage] = useState<string | null>(null);

  // Synchronize statusMap & sourceMap with persisted db.attendance records whenever selectedDate, db.attendance, or student list changes
  useEffect(() => {
    const recordsForDate = (db.attendance || []).filter(a => (a.date || '').trim() === selectedDate.trim());

    setStatusMap(() => {
      const updated: Record<string, 'present' | 'absent' | 'late' | 'leave'> = {};
      for (const s of db.students) {
        updated[s.id] = getStudentStatusFromRecords(s, recordsForDate);
      }
      return updated;
    });

    setSourceMap(() => {
      const map: Record<string, 'qr' | 'biometric_device' | 'usb_fingerprint' | 'manual'> = {};
      for (const s of db.students) {
        const sId = (s.id || '').toLowerCase().trim();
        const stdId = (s.studentId || '').toLowerCase().trim();
        const adm = (s.admissionNo || '').toLowerCase().trim();
        const rec = recordsForDate.find(r => {
          const rId = (r.studentId || '').toLowerCase().trim();
          return rId === sId || (stdId && rId === stdId) || (adm && rId === adm);
        });
        if (rec && rec.source) {
          map[s.id] = rec.source as any;
        }
      }
      return map;
    });
  }, [selectedDate, db.attendance, db.students]);

  // Real-time multi-device & cross-tab synchronization
  useEffect(() => {
    let isMounted = true;

    const handleIncomingSync = (payload: any) => {
      if (!payload) return;
      const eventDate = (payload.date || payload.record?.date || '').trim();
      const currentDate = selectedDate.trim();

      if (eventDate && eventDate !== currentDate) {
        return;
      }

      let targetStudent: Student | null = payload.student || null;
      if (!targetStudent) {
        const idToLookup = payload.studentId || payload.id || payload.record?.studentId || '';
        targetStudent = findStudentByPayload(idToLookup, db.students);
      }

      if (!targetStudent) return;

      const newStatus = (payload.status || payload.record?.status || 'present') as 'present' | 'absent' | 'late' | 'leave';
      const eventSource = (payload.source || payload.record?.source || 'qr') as 'qr' | 'biometric_device' | 'usb_fingerprint' | 'manual';

      setStatusMap(prev => ({
        ...prev,
        [targetStudent!.id]: newStatus
      }));

      setSourceMap(prev => ({
        ...prev,
        [targetStudent!.id]: eventSource
      }));

      setHighlightedStudentId(targetStudent.id);
      setTimeout(() => {
        if (isMounted) setHighlightedStudentId(null);
      }, 3500);
      playScanChime(true);

      const className = db.classes.find(c => c.id === targetStudent!.classId)?.nameEn || 'Class';
      const timeStr = new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
      const res: QrScanResult = {
        success: true,
        message: `Live Sync: ${targetStudent.nameEn} (Roll #${targetStudent.rollNo}, ${className}) marked Present!`,
        student: targetStudent,
        timestamp: timeStr
      };
      setLastScanResult(res);
      if (alertTimerRef.current) window.clearTimeout(alertTimerRef.current);
      alertTimerRef.current = window.setTimeout(() => {
        if (isMounted) setLastScanResult(null);
      }, 4000);

      setScanHistory(prev => [
        {
          id: `scan-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          student: targetStudent!,
          timestamp: timeStr,
          message: `Marked Present via Live Scanner Sync (${className})`
        },
        ...prev.slice(0, 19)
      ]);
    };

    let eventSource: EventSource | null = null;
    try {
      if (typeof window !== 'undefined' && 'EventSource' in window) {
        eventSource = new EventSource('/api/attendance/stream');
        eventSource.onmessage = (e: MessageEvent) => {
          try {
            if (!e.data || e.data.startsWith(':')) return;
            const data = JSON.parse(e.data);
            if (data && data.type === 'ATTENDANCE_SCANNED') {
              handleIncomingSync(data);
            }
          } catch {}
        };
      }
    } catch {
      eventSource = null;
    }

    let bcSync: BroadcastChannel | null = null;
    try {
      if (typeof BroadcastChannel !== 'undefined') {
        bcSync = new BroadcastChannel('attendance_sync');
        bcSync.onmessage = (e: MessageEvent) => {
          handleIncomingSync(e.data);
        };
      }
    } catch {
      bcSync = null;
    }

    const handleStorageChange = (e: StorageEvent) => {
      if ((e.key === 'school_attendance_data' || e.key === 'ebiddalay_attendance_sync_event') && e.newValue) {
        try {
          const parsed = JSON.parse(e.newValue);
          if (parsed.latest) {
            handleIncomingSync(parsed.latest);
          } else {
            handleIncomingSync(parsed);
          }
        } catch {}
      }
    };
    if (typeof window !== 'undefined') {
      window.addEventListener('storage', handleStorageChange);
    }

    const unsubscribeSync = subscribeToAttendanceSync(event => {
      handleIncomingSync(event);
    });

    const pollBackendAttendance = async () => {
      try {
        const res = await fetch(`/api/attendance/today?date=${encodeURIComponent(selectedDate.trim())}`);
        if (!res.ok) return;
        const data = await res.json();
        if (isMounted && data && Array.isArray(data.attendance)) {
          setStatusMap(prev => {
            let changed = false;
            const next = { ...prev };
            data.attendance.forEach((rec: any) => {
              const matchedStudent = db.students.find(s =>
                s.id === rec.studentId ||
                s.studentId === rec.studentId ||
                (s.admissionNo && s.admissionNo === rec.studentId)
              );
              if (matchedStudent && rec.status) {
                if (next[matchedStudent.id] !== rec.status) {
                  next[matchedStudent.id] = rec.status;
                  changed = true;
                }
                if (rec.source) {
                  setSourceMap(sPrev => sPrev[matchedStudent.id] === rec.source ? sPrev : { ...sPrev, [matchedStudent.id]: rec.source });
                }
              }
            });
            return changed ? next : prev;
          });
        }
      } catch {}
    };
    const pollTimer = setInterval(pollBackendAttendance, 2500);

    return () => {
      isMounted = false;
      clearInterval(pollTimer);
      if (eventSource) {
        try {
          eventSource.close();
        } catch {}
      }
      if (bcSync) {
        try {
          bcSync.close();
        } catch {}
      }
      if (typeof window !== 'undefined') {
        window.removeEventListener('storage', handleStorageChange);
      }
      unsubscribeSync();
    };
  }, [selectedDate, db.students, db.classes]);

  const handleCopyScannerLink = () => {
    const url = `${window.location.origin}/scanner`;
    if (navigator.clipboard) {
      navigator.clipboard.writeText(url)
        .then(() => {
          setCopyNotice(`Copied to clipboard: ${url}`);
          setTimeout(() => setCopyNotice(''), 3500);
        })
        .catch(() => {
          setCopyNotice(`Scanner Link: ${url}`);
          setTimeout(() => setCopyNotice(''), 4000);
        });
    } else {
      setCopyNotice(`Scanner Link: ${url}`);
      setTimeout(() => setCopyNotice(''), 4000);
    }
  };

  const handleOpenScanner = () => {
    if (onOpenScannerRoute) {
      onOpenScannerRoute();
    } else {
      window.open(`${window.location.origin}/scanner`, '_blank');
    }
  };

  const handleSimulateBioPunch = async () => {
    setSimulatingBio(true);
    setIntegrationSimMessage(null);
    try {
      const student = students.find(s => s.biometricDeviceId || (s as any).biometric_device_id) || students[0] || db.students[0];
      const bioId = student?.biometricDeviceId || (student as any)?.biometric_device_id || '101';
      const res = await fetch('/api/attendance/biometric', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: bioId,
          biometricDeviceId: bioId,
          studentId: student?.studentId,
          status: 'present',
          verifyType: 1
        })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setIntegrationSimMessage(`✅ ZKTeco Ingestion Success: ${data.student?.nameEn || 'Student'} marked Present (${data.record?.time || new Date().toLocaleTimeString()})`);
      } else {
        setIntegrationSimMessage(`⚠️ Biometric Response: ${data.message || 'Check connection'}`);
      }
    } catch (err: any) {
      setIntegrationSimMessage(`❌ Connection error: ${err.message}`);
    } finally {
      setSimulatingBio(false);
    }
  };

  const handleSimulateUsbPunch = async () => {
    setSimulatingUsb(true);
    setIntegrationSimMessage(null);
    try {
      const student = students.find(s => s.fingerprintEnrolled || (s as any).fingerprint_enrolled) || students[0] || db.students[0];
      const res = await fetch('/api/attendance/usb-fingerprint', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          studentId: student?.studentId || student?.id,
          biometricDeviceId: student?.biometricDeviceId,
          status: 'present',
          matchScore: 95
        })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setIntegrationSimMessage(`✅ Desktop USB Match Success: ${data.student?.nameEn || 'Student'} marked Present (${data.record?.time || new Date().toLocaleTimeString()})`);
      } else {
        setIntegrationSimMessage(`⚠️ USB Reader Response: ${data.message || 'Check connection'}`);
      }
    } catch (err: any) {
      setIntegrationSimMessage(`❌ Connection error: ${err.message}`);
    } finally {
      setSimulatingUsb(false);
    }
  };

  const [isScannerModalOpen, setIsScannerModalOpen] = useState(false);
  const [scanInputText, setScanInputText] = useState('');
  const [lastScanResult, setLastScanResult] = useState<QrScanResult | null>(null);
  const [scanHistory, setScanHistory] = useState<ScanHistoryItem[]>([]);
  const [highlightedStudentId, setHighlightedStudentId] = useState<string | null>(null);
  const scanInputRef = useRef<HTMLInputElement>(null);
  const autoScanTimerRef = useRef<number | null>(null);
  const alertTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (!isScannerModalOpen) return;

    const timer = setTimeout(() => {
      scanInputRef.current?.focus();
    }, 80);

    const handleGlobalKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsScannerModalOpen(false);
        return;
      }
      const target = e.target as HTMLElement | null;
      const isInput = target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT');
      if (!isInput && scanInputRef.current && e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
        scanInputRef.current.focus();
      }
    };

    window.addEventListener('keydown', handleGlobalKeyDown);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('keydown', handleGlobalKeyDown);
    };
  }, [isScannerModalOpen]);

  const playScanChime = (success: boolean = true) => {
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      if (success) {
        osc.type = 'sine';
        osc.frequency.setValueAtTime(880, ctx.currentTime);
        osc.frequency.exponentialRampToValueAtTime(1320, ctx.currentTime + 0.12);
        gain.gain.setValueAtTime(0.18, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.28);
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

    if (navigator.vibrate) {
      try {
        if (success) {
          navigator.vibrate([100, 50, 100]);
        } else {
          navigator.vibrate(250);
        }
      } catch {}
    }
  };

  const handleQrScan = (scannedPayload: string): QrScanResult => {
    const timestamp = new Date().toLocaleTimeString('en-US', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit'
    });

    if (!scannedPayload || !scannedPayload.trim()) {
      playScanChime(false);
      const res: QrScanResult = {
        success: false,
        message: 'Empty QR code payload received. Please scan again.',
        timestamp
      };
      setLastScanResult(res);
      if (alertTimerRef.current) window.clearTimeout(alertTimerRef.current);
      alertTimerRef.current = window.setTimeout(() => setLastScanResult(null), 3500);
      return res;
    }

    const raw = scannedPayload.trim();

    // ১. শিক্ষকদের আইডি কার্ড চেক (Teacher Verification)
    const matchedTeacher = (db.teachers || []).find(t => 
      t.id === raw || 
      t.teacherId === raw || 
      (t.phone && raw.includes(t.phone)) ||
      (t.id && raw.toLowerCase().includes(t.id.toLowerCase()))
    );

    if (matchedTeacher) {
      playScanChime(true);
      const teacherSuccessMsg = `Verified Teacher: ${matchedTeacher.nameEn} (${matchedTeacher.designation || 'Faculty'}) - Presence Recorded!`;
      const res: QrScanResult = {
        success: true,
        message: teacherSuccessMsg,
        timestamp
      };
      setLastScanResult(res);
      if (alertTimerRef.current) window.clearTimeout(alertTimerRef.current);
      alertTimerRef.current = window.setTimeout(() => setLastScanResult(null), 3500);

      setScanHistory(prev => [
        {
          id: `scan-teacher-${Date.now()}`,
          student: { 
            nameEn: matchedTeacher.nameEn, 
            rollNo: 0, 
            studentId: matchedTeacher.teacherId || matchedTeacher.id,
            id: matchedTeacher.id,
            classId: 'teacher',
            status: 'active'
          } as any,
          timestamp,
          message: `Faculty Attendance: ${matchedTeacher.nameEn} (${matchedTeacher.department || 'General'})`
        },
        ...prev.slice(0, 19)
      ]);
      return res;
    }

    // ২. অ্যাডমিট কার্ড বা স্টুডেন্ট আইডি পার্সিং
    let lookupKey = raw;
    try {
      if ((raw.startsWith('{') && raw.endsWith('}')) || (raw.startsWith('{"') && raw.includes('}'))) {
        const parsed = JSON.parse(raw);
        lookupKey = parsed.studentId || parsed.id || parsed.admissionNo || parsed.rollNo || raw;
      } else if (raw.startsWith('EBIDDALAY|')) {
        const parts = raw.split('|');
        if (parts.length >= 2) lookupKey = parts[1];
      }
    } catch (e) {}

    // ৩. শিক্ষার্থী যাচাই
    let matchedStudent = findStudentByPayload(lookupKey, db.students, selectedClassId);
    if (!matchedStudent) {
      matchedStudent = db.students.find(s => 
        s.studentId === lookupKey || 
        s.id === lookupKey || 
        s.admissionNo === lookupKey ||
        (s.studentId && lookupKey.includes(s.studentId)) ||
        (s.admissionNo && lookupKey.includes(s.admissionNo))
      );
    }

    if (!matchedStudent) {
      playScanChime(false);
      const res: QrScanResult = {
        success: false,
        message: `Verification failed: "${raw.slice(0, 32)}" not found in institution register.`,
        timestamp
      };
      setLastScanResult(res);
      if (alertTimerRef.current) window.clearTimeout(alertTimerRef.current);
      alertTimerRef.current = window.setTimeout(() => setLastScanResult(null), 3500);
      return res;
    }

    const currentSession = db.schoolSettings.currentAcademicYear || '2026';
    const studentSession = matchedStudent.academicYear || currentSession;

    // ৪. ভিউ সিঙ্ক ও হাজিরা প্রেজেন্ট মার্কিং
    if (matchedStudent.classId !== selectedClassId) {
      setSelectedClassId(matchedStudent.classId);
    }
    if (matchedStudent.sectionId && matchedStudent.sectionId !== selectedSectionId) {
      setSelectedSectionId(matchedStudent.sectionId);
    }

    setStatusMap(prev => ({
      ...prev,
      [matchedStudent!.id]: 'present'
    }));

    const timeStr = new Date().toLocaleTimeString('en-US', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit'
    });

    const newRecord: AttendanceRecord = {
      id: `att-${selectedDate}-${matchedStudent.id}`,
      date: selectedDate,
      studentId: matchedStudent.id,
      classId: matchedStudent.classId,
      sectionId: matchedStudent.sectionId || '',
      status: 'present',
      remarks: `Verified via QR Terminal at ${timeStr}`,
      markedBy: 'QR Scanner'
    };

    const otherRecords = (db.attendance || []).filter(
      a =>
        !(
          (a.date || '').trim() === selectedDate.trim() &&
          (a.studentId === matchedStudent!.id ||
            a.studentId === matchedStudent!.studentId ||
            (matchedStudent!.studentId && a.studentId.toLowerCase() === matchedStudent!.studentId.toLowerCase()))
        )
    );

    const updatedDb: AppDatabase = {
      ...db,
      attendance: [...otherRecords, newRecord]
    };
    onUpdateDb(updatedDb);

    broadcastAttendanceScan(newRecord, matchedStudent);

    fetch('/api/attendance/scan', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        studentId: matchedStudent.studentId || matchedStudent.id,
        id: matchedStudent.id,
        admissionNo: matchedStudent.admissionNo || '',
        status: 'present',
        date: selectedDate,
        rawPayload: raw,
        record: newRecord,
        student: matchedStudent
      })
    }).catch(apiErr => {
      console.warn('Backend attendance scan sync warning:', apiErr);
    });

    setHighlightedStudentId(matchedStudent.id);
    playScanChime(true);
    setTimeout(() => setHighlightedStudentId(null), 3500);

    const className = db.classes.find(c => c.id === matchedStudent!.classId)?.nameEn || 'Class';
    const successMsg = `Verified & Marked Present: ${matchedStudent.nameEn} (Roll #${matchedStudent.rollNo}, ${className}) for ${selectedDate}`;

    const res: QrScanResult = {
      success: true,
      message: successMsg,
      student: matchedStudent,
      timestamp
    };

    setLastScanResult(res);
    if (alertTimerRef.current) window.clearTimeout(alertTimerRef.current);
    alertTimerRef.current = window.setTimeout(() => setLastScanResult(null), 3500);

    setScanHistory(prev => [
      {
        id: `scan-${Date.now()}`,
        student: matchedStudent!,
        timestamp,
        message: `Marked Present (${className} • Session ${studentSession})`
      },
      ...prev.slice(0, 19)
    ]);

    return res;
  };

  const processScannedPayload = (payload: string) => {
    if (autoScanTimerRef.current) {
      window.clearTimeout(autoScanTimerRef.current);
      autoScanTimerRef.current = null;
    }
    const clean = payload.trim();
    if (!clean) return;

    handleQrScan(clean);
    setScanInputText('');
    requestAnimationFrame(() => {
      scanInputRef.current?.focus();
    });
  };

  const handleScannerInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const rawVal = e.target.value;
    setScanInputText(rawVal);

    if (autoScanTimerRef.current) {
      window.clearTimeout(autoScanTimerRef.current);
      autoScanTimerRef.current = null;
    }

    const trimmed = rawVal.trim();
    if (!trimmed) return;

    if ((trimmed.startsWith('{') && trimmed.endsWith('}')) || (trimmed.startsWith('{"') && trimmed.includes('}'))) {
      processScannedPayload(trimmed);
      return;
    }

    if (trimmed.startsWith('EBIDDALAY|')) {
      processScannedPayload(trimmed);
      return;
    }

    if (/^(STD|ADM|TEA)-/i.test(trimmed)) {
      processScannedPayload(trimmed);
      return;
    }

    if (trimmed.length >= 3) {
      autoScanTimerRef.current = window.setTimeout(() => {
        processScannedPayload(trimmed);
      }, 220);
    }
  };

  const handleScannerInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      if (scanInputText.trim()) {
        processScannedPayload(scanInputText.trim());
      }
    }
  };

  const handleSubmitScannerInput = (e: React.FormEvent) => {
    e.preventDefault();
    if (scanInputText.trim()) {
      processScannedPayload(scanInputText.trim());
    }
  };

  const markAll = (status: 'present' | 'absent') => {
    const map: Record<string, 'present' | 'absent' | 'late' | 'leave'> = { ...statusMap };
    for (const s of students) {
      map[s.id] = status;
    }
    setStatusMap(map);
  };

  const handleSaveAttendance = () => {
    const recordsToSave: AttendanceRecord[] = students.map(st => ({
      id: `att-${selectedDate}-${st.id}`,
      date: selectedDate,
      studentId: st.id,
      classId: st.classId,
      sectionId: st.sectionId || '',
      status: statusMap[st.id] || 'absent',
      markedBy: 'Admin / Teacher'
    }));

    const otherRecords = (db.attendance || []).filter(
      a =>
        !(
          (a.date || '').trim() === selectedDate.trim() &&
          students.some(s => s.id === a.studentId || s.studentId === a.studentId)
        )
    );

    const presentCount = students.filter(s => (statusMap[s.id] || 'absent') === 'present').length;
    let updatedDb: AppDatabase = {
      ...db,
      attendance: [...otherRecords, ...recordsToSave]
    };

    updatedDb = logAuditAction(
      updatedDb,
      'MARK_ATTENDANCE',
      `Marked attendance for ${students.length} students on ${selectedDate} (${presentCount} present)`
    );

    onUpdateDb(updatedDb);
    setSavedSuccess(true);
    setTimeout(() => setSavedSuccess(false), 2500);
  };

  const presentCount = students.filter(s => (statusMap[s.id] || 'absent') === 'present').length;
  const absentCount = students.filter(s => (statusMap[s.id] || 'absent') === 'absent').length;
  const lateCount = students.filter(s => statusMap[s.id] === 'late').length;
  const leaveCount = students.filter(s => statusMap[s.id] === 'leave').length;
  const attendanceRate = students.length > 0 ? ((presentCount + lateCount) / students.length) * 100 : 0;

  const currentClassName = db.classes.find(c => c.id === selectedClassId)?.nameEn || 'Class';
  const currentSectionName = selectedSectionId === 'all'
    ? 'All Sections'
    : (db.sections.find(s => s.id === selectedSectionId)?.name || 'Section');
  const currentSession = students[0]?.academicYear || db.schoolSettings.currentAcademicYear || '2026';

  const handleExportCsv = () => {
    const headers = ['Roll No', 'Student ID', 'Student Name', 'Class', 'Section', 'Shift', 'Date', 'Status', 'Signature / Remarks'];
    const rows = students.map(st => [
      st.rollNo,
      st.studentId,
      st.nameEn,
      currentClassName,
      db.sections.find(s => s.id === st.sectionId)?.name || currentSectionName,
      st.shift || 'Morning',
      selectedDate,
      (statusMap[st.id] || 'absent').toUpperCase(),
      ''
    ]);
    downloadCsv(`Attendance_${currentClassName.replace(/\s+/g, '_')}_${currentSectionName.replace(/\s+/g, '_')}_${selectedDate}`, headers, rows);
  };

  const handlePrintSheet = () => {
    printElement(
      'attendance-sheet-print-area',
      `${db.schoolSettings.nameEn} - Daily Attendance (${currentClassName} - ${selectedDate})`
    );
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="bg-white p-4 rounded-xl border border-gray-200 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-bold text-gray-900 flex items-center gap-2">
            <CalendarCheck className="w-5 h-5 text-cyan-600" />
            Attendance Management & Daily Roll Call
          </h3>
          <p className="text-xs text-gray-500 mt-0.5">
            Record student daily presence, absence, late arrivals, or scan Student ID & Admit Card QR codes.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {/* Standalone Mobile Scanner Buttons */}
          <button
            type="button"
            onClick={handleOpenScanner}
            className="bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold px-3 py-2 rounded-lg flex items-center gap-1.5 shadow-xs cursor-pointer transition-colors"
            title="Open Standalone Mobile QR Attendance Terminal (/scanner)"
          >
            <ExternalLink className="w-4 h-4" />
            <span>Open Scanner</span>
          </button>

          <button
            type="button"
            onClick={handleCopyScannerLink}
            className="bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-300 text-xs font-bold px-3 py-2 rounded-lg flex items-center gap-1.5 cursor-pointer shadow-xs transition-colors"
            title="Copy direct link to /scanner (adapts automatically to custom domain)"
          >
            <Copy className="w-3.5 h-3.5 text-indigo-600" />
            <span>Copy Scanner Link</span>
          </button>

          {/* Quick QR Scanner Modal Trigger */}
          <button
            onClick={() => setIsScannerModalOpen(true)}
            className="bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold px-3 py-2 rounded-lg flex items-center gap-1.5 border border-slate-300 cursor-pointer transition-colors"
            title="Open In-Page Scanner Modal"
          >
            <ScanLine className="w-4 h-4 text-slate-600" />
            <span>Modal Scanner</span>
          </button>

          {/* Hybrid Attendance Integrations Modal Trigger */}
          <button
            type="button"
            onClick={() => setIsIntegrationsModalOpen(true)}
            className="bg-purple-50 hover:bg-purple-100 text-purple-800 border border-purple-300 text-xs font-bold px-3 py-2 rounded-lg flex items-center gap-1.5 cursor-pointer shadow-xs transition-colors"
            title="Configure and test Hybrid Attendance: QR, ZKTeco Network Biometric, and USB Fingerprint"
          >
            <Cpu className="w-4 h-4 text-purple-600" />
            <span>Integrations & Devices</span>
          </button>

          {/* Download / Print Daily Attendance Sheet */}
          <button
            type="button"
            onClick={() => setIsPrintModalOpen(true)}
            className="bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-bold px-3 py-2 rounded-lg flex items-center gap-1.5 shadow-xs cursor-pointer transition-colors"
            title="Download or Print Official Daily Attendance Sheet"
          >
            <Printer className="w-4 h-4" />
            <span>Download / Print Attendance Sheet</span>
          </button>

          <button
            onClick={() => markAll('present')}
            className="bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-xs font-bold px-3 py-2 rounded-lg border border-emerald-200 cursor-pointer transition-colors"
            title="Mark all students present"
          >
            Mark All Present
          </button>

          <button
            onClick={() => markAll('absent')}
            className="bg-rose-50 hover:bg-rose-100 text-rose-800 text-xs font-bold px-3 py-2 rounded-lg border border-rose-200 cursor-pointer transition-colors"
            title="Reset/mark all students absent"
          >
            Mark All Absent
          </button>

          <button
            onClick={handleSaveAttendance}
            className="bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold px-5 py-2 rounded-lg flex items-center gap-1.5 shadow-xs cursor-pointer transition-colors"
          >
            <Save className="w-4 h-4" />
            <span>Save Attendance</span>
          </button>
        </div>
      </div>

      {/* Copy Notice Banner */}
      {copyNotice && (
        <div className="p-3 bg-indigo-50 border border-indigo-200 text-indigo-900 rounded-xl text-xs font-semibold flex items-center justify-between shadow-2xs">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-indigo-600" />
            <span>{copyNotice}</span>
            <span className="text-[10px] text-indigo-600 font-mono bg-indigo-100 px-1.5 py-0.5 rounded ml-2">
              Passcode: {db.schoolSettings.operatorPin || '1234'}
            </span>
          </div>
          <button
            onClick={() => setCopyNotice('')}
            className="text-indigo-400 hover:text-indigo-700 cursor-pointer p-1"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Real-time QR Verification Feedback Banner */}
      {lastScanResult && (
        <div
          className={`p-3.5 rounded-xl border text-xs font-semibold flex items-center justify-between transition-all ${
            lastScanResult.success
              ? 'bg-emerald-50 border-emerald-300 text-emerald-900 shadow-xs'
              : 'bg-red-50 border-red-300 text-red-900'
          }`}
        >
          <div className="flex items-center gap-2.5">
            {lastScanResult.success ? (
              <ShieldCheck className="w-5 h-5 text-emerald-600 shrink-0" />
            ) : (
              <AlertCircle className="w-5 h-5 text-red-600 shrink-0" />
            )}
            <div>
              <span className="block font-bold">{lastScanResult.message}</span>
              <span className="text-[10px] opacity-75 font-mono">
                Verified at {lastScanResult.timestamp} &bull; Ready for next QR scan
              </span>
            </div>
          </div>
          <button
            onClick={() => setLastScanResult(null)}
            className="text-gray-400 hover:text-gray-700 p-1 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Selectors and Stats */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 bg-white p-4 rounded-xl border border-gray-200 shadow-2xs text-xs">
        <div>
          <label className="block font-semibold text-gray-700 mb-1">Date</label>
          <input
            type="date"
            value={selectedDate}
            onChange={e => setSelectedDate(e.target.value)}
            className="w-full border border-gray-300 rounded-lg p-2 font-mono"
          />
        </div>
        <div>
          <label className="block font-semibold text-gray-700 mb-1">Class</label>
          <select
            value={selectedClassId}
            onChange={e => {
              const newClass = e.target.value;
              setSelectedClassId(newClass);
              const validSec = db.sections.filter(s => s.classId === newClass);
              if (validSec.length > 0) {
                setSelectedSectionId(validSec[0].id);
              }
            }}
            className="w-full border border-gray-300 rounded-lg p-2"
          >
            {db.classes.map(c => (
              <option key={c.id} value={c.id}>
                {c.nameEn}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block font-semibold text-gray-700 mb-1">Section</label>
          <select
            value={selectedSectionId}
            onChange={e => setSelectedSectionId(e.target.value)}
            className="w-full border border-gray-300 rounded-lg p-2"
          >
            <option value="all">All Sections</option>
            {activeSections.map(s => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </div>
        <div className="bg-cyan-50 border border-cyan-200 rounded-lg p-2.5 text-center flex flex-col justify-center">
          <span className="text-[10px] uppercase font-bold text-cyan-800 tracking-wider">
            Today's Rate
          </span>
          <span className="text-xl font-black text-cyan-900">
            {attendanceRate.toFixed(1)}%
          </span>
        </div>
      </div>

      {savedSuccess && (
        <div className="bg-emerald-50 border border-emerald-300 text-emerald-800 p-3 rounded-lg text-xs font-bold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          Attendance marked and saved successfully!
        </div>
      )}

      {/* Attendance Sheet */}
      <div className="bg-white rounded-xl border border-gray-200 shadow-2xs overflow-hidden">
        <div className="p-3 border-b border-gray-200 bg-gray-50 flex items-center justify-between text-xs">
          <span className="font-bold text-gray-700">
            Student Register ({students.length} Students)
          </span>
          <div className="flex items-center gap-3 font-semibold">
            <span className="text-emerald-700">Present: {presentCount}</span>
            <span className="text-red-600">Absent: {absentCount}</span>
            <span className="text-amber-600">Late: {lateCount}</span>
            <span className="text-purple-600">Leave: {leaveCount}</span>
          </div>
        </div>

        <div className="divide-y divide-gray-100">
          {students.length === 0 ? (
            <div className="p-8 text-center text-gray-500 text-xs">
              No students found for this class and section.
            </div>
          ) : (
            students.map(st => {
              const currentStatus = statusMap[st.id] || 'absent';
              const isJustScanned = highlightedStudentId === st.id;

              return (
                <div
                  key={st.id}
                  className={`p-3.5 flex items-center justify-between gap-3 transition-colors ${
                    isJustScanned
                      ? 'bg-emerald-100/70 border-l-4 border-emerald-600'
                      : 'hover:bg-gray-50/50'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <span className="w-8 h-8 rounded-full bg-blue-100 text-blue-900 flex items-center justify-center font-bold font-mono text-xs">
                      #{st.rollNo}
                    </span>
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <h5 className="font-bold text-gray-900 text-xs">{st.nameEn}</h5>
                        {isJustScanned && (
                          <span className="inline-flex items-center gap-1 text-[10px] bg-emerald-600 text-white font-bold px-1.5 py-0.5 rounded">
                            <Sparkles className="w-3 h-3" /> Just Scanned
                          </span>
                        )}
                        {(st.biometricDeviceId || (st as any).biometric_device_id) && (
                          <span className="text-[10px] bg-purple-50 text-purple-700 font-mono font-bold px-1.5 py-0.5 rounded border border-purple-200" title="Biometric Machine Device PIN">
                            Bio #{st.biometricDeviceId || (st as any).biometric_device_id}
                          </span>
                        )}
                        {(st.fingerprintEnrolled || (st as any).fingerprint_enrolled) && (
                          <span className="text-[10px] bg-amber-50 text-amber-700 font-bold px-1.5 py-0.5 rounded border border-amber-200 flex items-center gap-0.5" title="Enrolled on USB Fingerprint Reader">
                            <Fingerprint className="w-3 h-3 text-amber-600" /> FP Enrolled
                          </span>
                        )}
                        {currentStatus === 'present' && sourceMap[st.id] && (
                          <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded border flex items-center gap-1 ${
                            sourceMap[st.id] === 'biometric_device'
                              ? 'bg-purple-100 text-purple-800 border-purple-300'
                              : sourceMap[st.id] === 'usb_fingerprint'
                              ? 'bg-amber-100 text-amber-800 border-amber-300'
                              : sourceMap[st.id] === 'qr'
                              ? 'bg-indigo-100 text-indigo-800 border-indigo-300'
                              : 'bg-gray-100 text-gray-700 border-gray-300'
                          }`}>
                            {sourceMap[st.id] === 'biometric_device' && <Radio className="w-3 h-3 text-purple-600" />}
                            {sourceMap[st.id] === 'usb_fingerprint' && <Fingerprint className="w-3 h-3 text-amber-600" />}
                            {sourceMap[st.id] === 'qr' && <ScanLine className="w-3 h-3 text-indigo-600" />}
                            <span>
                              {sourceMap[st.id] === 'biometric_device' ? 'ZKTeco Bio' : sourceMap[st.id] === 'usb_fingerprint' ? 'USB Fingerprint' : sourceMap[st.id] === 'qr' ? 'QR Scan' : 'Manual'}
                            </span>
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] font-mono text-gray-500">
                        {st.studentId} • {st.shift || 'Morning'}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setStatusMap(prev => ({ ...prev, [st.id]: 'present' }))}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                        currentStatus === 'present'
                          ? 'bg-emerald-600 text-white shadow-xs'
                          : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                      }`}
                    >
                      Present (P)
                    </button>
                    <button
                      type="button"
                      onClick={() => setStatusMap(prev => ({ ...prev, [st.id]: 'absent' }))}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                        currentStatus === 'absent'
                          ? 'bg-red-600 text-white shadow-xs'
                          : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                      }`}
                    >
                      Absent (A)
                    </button>
                    <button
                      type="button"
                      onClick={() => setStatusMap(prev => ({ ...prev, [st.id]: 'late' }))}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                        currentStatus === 'late'
                          ? 'bg-amber-500 text-white shadow-xs'
                          : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                      }`}
                    >
                      Late (L)
                    </button>
                    <button
                      type="button"
                      onClick={() => setStatusMap(prev => ({ ...prev, [st.id]: 'leave' }))}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                        currentStatus === 'leave'
                          ? 'bg-purple-600 text-white shadow-xs'
                          : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                      }`}
                    >
                      Leave
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* QR Code Scanner Terminal Modal */}
      {isScannerModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-xl w-full p-6 shadow-2xl border border-gray-200 space-y-4 text-xs max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b pb-3">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-indigo-100 text-indigo-700 flex items-center justify-center">
                  <ScanLine className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-gray-900">
                    QR Attendance Scanner Terminal
                  </h3>
                  <p className="text-[11px] text-gray-500">
                    Scan Student ID Cards or Admit Cards using a 2D barcode reader or camera.
                  </p>
                </div>
              </div>
              <button
                onClick={() => setIsScannerModalOpen(false)}
                className="text-gray-400 hover:text-gray-700 cursor-pointer p-1"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Hardware Scanner & Input Form */}
            <form onSubmit={handleSubmitScannerInput} className="space-y-3">
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="font-bold text-gray-800 flex items-center gap-2">
                    <span className="relative flex h-2.5 w-2.5">
                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                      <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-500"></span>
                    </span>
                    <span>Ready for Instant Scan (Continuous Auto-Marking Active)</span>
                  </label>
                  <span className="text-[10px] font-mono font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-full flex items-center gap-1">
                    <Zap className="w-3 h-3 text-emerald-600" />
                    Zero-Click Mode
                  </span>
                </div>
                <div className="flex gap-2">
                  <input
                    ref={scanInputRef}
                    type="text"
                    value={scanInputText}
                    onChange={handleScannerInputChange}
                    onKeyDown={handleScannerInputKeyDown}
                    placeholder="Aim barcode gun or scan QR card (auto-submits instantly with zero clicks)..."
                    className="flex-1 border-2 border-indigo-400 bg-indigo-50/25 rounded-lg p-2.5 font-mono text-xs focus:ring-2 focus:ring-indigo-500 focus:outline-none transition-all shadow-inner"
                    autoFocus
                  />
                  <button
                    type="submit"
                    className="bg-indigo-600 hover:bg-indigo-500 text-white font-bold px-4 py-2.5 rounded-lg flex items-center gap-1.5 shadow-xs cursor-pointer"
                  >
                    <Check className="w-4 h-4" />
                    <span>Process</span>
                  </button>
                </div>
                <div className="flex items-center justify-between text-[10px] text-gray-500 mt-1.5">
                  <span className="flex items-center gap-1">
                    <Volume2 className="w-3 h-3 text-indigo-600" />
                    Instant chime on scan &bull; Input resets automatically &bull; Hands-free continuous scanning
                  </span>
                  <span className="font-medium text-indigo-600">
                    Auto-detects Enter key, JSON QR, and barcode pauses
                  </span>
                </div>
              </div>
            </form>

            {/* Quick Test / Simulation Buttons for Verification */}
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-bold text-slate-800 block text-[11px]">
                  Quick Test / Instant Simulation:
                </span>
                <span className="text-[10px] text-slate-500">
                  Simulates 100% automated instant zero-click scan
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {students.slice(0, 6).map(st => (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => {
                      const samplePayload = JSON.stringify({
                        app: 'EBIDDALAY',
                        studentId: st.studentId,
                        rollNo: st.rollNo,
                        classId: st.classId,
                        session: st.academicYear || '2026',
                        name: st.nameEn
                      });
                      processScannedPayload(samplePayload);
                    }}
                    className="bg-white hover:bg-indigo-50 text-indigo-900 border border-indigo-200 px-2.5 py-1 rounded text-[11px] font-semibold flex items-center gap-1 cursor-pointer shadow-2xs hover:border-indigo-400 transition"
                  >
                    <QrCode className="w-3 h-3 text-indigo-600" />
                    <span>
                      #{st.rollNo} {st.nameEn}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            {/* Active Feedback inside modal */}
            {lastScanResult && (
              <div
                className={`p-3 rounded-lg border text-xs font-semibold flex items-center justify-between transition-all duration-300 animate-in fade-in slide-in-from-top-1 ${
                  lastScanResult.success
                    ? 'bg-emerald-50 border-emerald-300 text-emerald-900 shadow-xs'
                    : 'bg-red-50 border-red-300 text-red-900'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  {lastScanResult.success ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  ) : (
                    <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
                  )}
                  <div>
                    <span className="font-bold block">{lastScanResult.message}</span>
                    <span className="text-[10px] opacity-75 font-mono">
                      Verified at {lastScanResult.timestamp} &bull; Ready for next student card
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setLastScanResult(null)}
                  className="text-gray-400 hover:text-gray-700 p-1 cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}

            {/* Recent Scans Log */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-gray-700 font-bold border-b pb-1">
                <span className="flex items-center gap-1.5">
                  <History className="w-3.5 h-3.5 text-gray-500" />
                  Recent QR Scans for Today ({scanHistory.length})
                </span>
                {scanHistory.length > 0 && (
                  <button
                    onClick={() => setScanHistory([])}
                    className="text-[10px] text-gray-400 hover:text-red-600 font-normal cursor-pointer"
                  >
                    Clear Log
                  </button>
                )}
              </div>

              {scanHistory.length === 0 ? (
                <div className="py-6 text-center text-gray-400 text-xs">
                  No QR scans recorded yet in this session.
                </div>
              ) : (
                <div className="max-h-44 overflow-y-auto space-y-1.5 pr-1">
                  {scanHistory.map(item => (
                    <div
                      key={item.id}
                      className="bg-emerald-50/60 border border-emerald-100 p-2 rounded-lg flex items-center justify-between text-[11px]"
                    >
                      <div className="flex items-center gap-2">
                        <span className="w-6 h-6 rounded-full bg-emerald-600 text-white font-bold flex items-center justify-center font-mono text-[10px]">
                          #{item.student.rollNo}
                        </span>
                        <div>
                          <strong className="text-gray-900">{item.student.nameEn}</strong>
                          <span className="text-gray-500 font-mono ml-1.5">
                            ({item.student.studentId})
                          </span>
                        </div>
                      </div>
                      <div className="text-right">
                        <span className="text-[10px] text-emerald-700 font-bold block">
                          Present ✅
                        </span>
                        <span className="text-[9px] text-gray-400 font-mono">
                          {item.timestamp}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="flex items-center justify-between pt-3 border-t">
              <span className="text-[11px] text-gray-500">
                Attendance rate today: <strong>{attendanceRate.toFixed(1)}%</strong>
              </span>
              <button
                type="button"
                onClick={() => setIsScannerModalOpen(false)}
                className="bg-gray-100 hover:bg-gray-200 text-gray-800 font-bold px-4 py-2 rounded-lg cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Printable Daily Attendance Sheet Modal */}
      {isPrintModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-3 sm:p-5 overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-4xl w-full p-4 sm:p-6 shadow-2xl border border-gray-200 space-y-4 text-xs max-h-[92vh] flex flex-col">
            <div className="flex items-center justify-between border-b pb-3 shrink-0">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-cyan-100 text-cyan-800 flex items-center justify-center">
                  <Printer className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-gray-900">
                    Daily Attendance Sheet & Roll Call Register
                  </h3>
                  <p className="text-[11px] text-gray-500">
                    Official A4 printable report with student status, stats summary, and teacher signature blocks.
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleExportCsv}
                  className="bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold px-3 py-1.5 rounded-lg flex items-center gap-1.5 border border-slate-300 cursor-pointer transition-colors"
                  title="Export Attendance Sheet as CSV"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Export CSV</span>
                </button>

                <button
                  type="button"
                  onClick={handlePrintSheet}
                  className="bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-bold px-4 py-1.5 rounded-lg flex items-center gap-1.5 shadow-xs cursor-pointer transition-colors"
                  title="Print official A4 attendance sheet"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Print Sheet (A4)</span>
                </button>

                <button
                  type="button"
                  onClick={() => setIsPrintModalOpen(false)}
                  className="text-gray-400 hover:text-gray-700 p-1.5 cursor-pointer ml-1"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="overflow-y-auto flex-1 pr-1 bg-slate-50/50 p-2 sm:p-4 rounded-xl border border-slate-200">
              <div
                id="attendance-sheet-print-area"
                className="bg-white p-6 sm:p-8 rounded-xl shadow-xs border border-slate-300 text-slate-900 font-sans max-w-3xl mx-auto"
                style={{ width: '100%', minHeight: '600px', background: '#ffffff' }}
              >
                <div className="text-center pb-4 mb-4 border-b-2 border-slate-800">
                  {db.schoolSettings.logoUrl && (
                    <div className="flex justify-center mb-2">
                      <img
                        src={db.schoolSettings.logoUrl}
                        alt="Logo"
                        className="h-14 w-14 object-contain"
                        crossOrigin="anonymous"
                      />
                    </div>
                  )}
                  <h1 className="text-xl sm:text-2xl font-black uppercase tracking-wide text-slate-900 m-0">
                    {db.schoolSettings.nameEn}
                  </h1>
                  {db.schoolSettings.nameBn && (
                    <h2 className="text-sm font-semibold text-slate-700 mt-0.5">
                      {db.schoolSettings.nameBn}
                    </h2>
                  )}
                  <p className="text-xs text-slate-600 mt-1">
                    {db.schoolSettings.address}
                  </p>
                  <p className="text-xs font-mono font-semibold text-slate-700 mt-0.5">
                    EIIN: {db.schoolSettings.eiin} • Board: {db.schoolSettings.boardName || 'Dhaka'} • Code: {db.schoolSettings.instituteCode || '1048'}
                  </p>
                  <div className="mt-3 inline-block bg-slate-900 text-white font-bold text-xs uppercase tracking-wider px-4 py-1 rounded">
                    Daily Attendance Sheet & Roll Call Register
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 p-3 bg-slate-50 rounded-lg border border-slate-200 text-xs mb-4">
                  <div>
                    <span className="text-slate-500 block text-[10px] uppercase font-bold">Date</span>
                    <strong className="text-slate-900 font-mono">{selectedDate}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500 block text-[10px] uppercase font-bold">Academic Session</span>
                    <strong className="text-slate-900">{currentSession}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500 block text-[10px] uppercase font-bold">Class / Grade</span>
                    <strong className="text-slate-900">{currentClassName}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500 block text-[10px] uppercase font-bold">Section</span>
                    <strong className="text-slate-900">{currentSectionName}</strong>
                  </div>
                </div>

                <table
                  className="w-full border-collapse border border-slate-300 text-xs mb-5"
                  style={{ borderCollapse: 'collapse', width: '100%' }}
                >
                  <thead>
                    <tr className="bg-slate-100 text-slate-800 text-[11px] font-bold">
                      <th className="border border-slate-300 p-2 text-center w-12 font-mono">Roll</th>
                      <th className="border border-slate-300 p-2 text-center w-24 font-mono">Student ID</th>
                      <th className="border border-slate-300 p-2 text-left">Student Full Name</th>
                      <th className="border border-slate-300 p-2 text-center w-20">Shift</th>
                      <th className="border border-slate-300 p-2 text-center w-28">Status</th>
                      <th className="border border-slate-300 p-2 text-center w-36">Signature / Remarks</th>
                    </tr>
                  </thead>
                  <tbody>
                    {students.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="border border-slate-300 p-4 text-center text-slate-400 italic">
                          No students enrolled in this class and section.
                        </td>
                      </tr>
                    ) : (
                      students.map((st, idx) => {
                        const status = statusMap[st.id] || 'absent';
                        return (
                          <tr
                            key={st.id}
                            className={idx % 2 === 0 ? 'bg-white' : 'bg-slate-50/60'}
                          >
                            <td className="border border-slate-300 p-2 text-center font-bold font-mono text-slate-900">
                              #{st.rollNo}
                            </td>
                            <td className="border border-slate-300 p-2 text-center font-mono text-slate-600">
                              {st.studentId}
                            </td>
                            <td className="border border-slate-300 p-2 font-semibold text-slate-900">
                              {st.nameEn}
                            </td>
                            <td className="border border-slate-300 p-2 text-center text-slate-600">
                              {st.shift || 'Morning'}
                            </td>
                            <td className="border border-slate-300 p-2 text-center font-bold">
                              {status === 'present' && (
                                <span className="inline-block px-2 py-0.5 rounded text-[10px] bg-emerald-100 text-emerald-800 font-bold border border-emerald-300">
                                  PRESENT (P)
                                </span>
                              )}
                              {status === 'absent' && (
                                <span className="inline-block px-2 py-0.5 rounded text-[10px] bg-rose-100 text-rose-800 font-bold border border-rose-300">
                                  ABSENT (A)
                                </span>
                              )}
                              {status === 'late' && (
                                <span className="inline-block px-2 py-0.5 rounded text-[10px] bg-amber-100 text-amber-800 font-bold border border-amber-300">
                                  LATE (L)
                                </span>
                              )}
                              {status === 'leave' && (
                                <span className="inline-block px-2 py-0.5 rounded text-[10px] bg-purple-100 text-purple-800 font-bold border border-purple-300">
                                  LEAVE
                                </span>
                              )}
                            </td>
                            <td className="border border-slate-300 p-2 text-center text-slate-400">
                              <div className="border-b border-dashed border-slate-300 h-4 w-full"></div>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>

                <div className="bg-slate-50 border border-slate-300 rounded-lg p-3 mb-8 text-xs">
                  <div className="font-bold text-slate-900 mb-1.5 uppercase text-[10px] tracking-wider">
                    Daily Attendance Summary & Statistics
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-center">
                    <div className="p-1.5 bg-white rounded border border-slate-200">
                      <span className="block text-[10px] text-slate-500">Total Enrolled</span>
                      <strong className="text-sm font-bold text-slate-900">{students.length}</strong>
                    </div>
                    <div className="p-1.5 bg-emerald-50 rounded border border-emerald-200">
                      <span className="block text-[10px] text-emerald-700">Total Present</span>
                      <strong className="text-sm font-bold text-emerald-800">{presentCount}</strong>
                    </div>
                    <div className="p-1.5 bg-rose-50 rounded border border-rose-200">
                      <span className="block text-[10px] text-rose-700">Total Absent</span>
                      <strong className="text-sm font-bold text-rose-800">{absentCount}</strong>
                    </div>
                    <div className="p-1.5 bg-amber-50 rounded border border-amber-200">
                      <span className="block text-[10px] text-amber-700">Late / Leave</span>
                      <strong className="text-sm font-bold text-amber-800">{lateCount + leaveCount}</strong>
                    </div>
                    <div className="p-1.5 bg-cyan-50 rounded border border-cyan-200">
                      <span className="block text-[10px] text-cyan-700">Attendance Rate</span>
                      <strong className="text-sm font-bold text-cyan-900">{attendanceRate.toFixed(1)}%</strong>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-6 pt-10 text-center text-xs text-slate-700">
                  <div>
                    <div className="border-t border-slate-400 pt-1.5 font-bold">
                      Class Teacher Signature
                    </div>
                    <span className="text-[10px] text-slate-400 block mt-0.5">Date: _______________</span>
                  </div>
                  <div>
                    <div className="border-t border-slate-400 pt-1.5 font-bold">
                      Attendance Officer / Operator
                    </div>
                    <span className="text-[10px] text-slate-400 block mt-0.5">Seal & Verification</span>
                  </div>
                  <div>
                    <div className="border-t border-slate-400 pt-1.5 font-bold text-slate-900">
                      Principal / Headmaster
                    </div>
                    <span className="text-[10px] text-slate-400 block mt-0.5">{db.schoolSettings.nameEn}</span>
                  </div>
                </div>

                <div className="mt-8 pt-3 border-t border-slate-200 text-center text-[10px] text-slate-400 font-mono">
                  Official Roll Call Document • Generated on {new Date().toLocaleString()} • eBiddalay Academic ERP
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* HYBRID ATTENDANCE INTEGRATIONS & HARDWARE DEVICES MODAL */}
      {isIntegrationsModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-2xl w-full p-6 shadow-2xl border border-gray-200 space-y-4 animate-in fade-in zoom-in-95 duration-150 text-xs">
            <div className="flex items-center justify-between border-b pb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-purple-100 text-purple-700 flex items-center justify-center font-bold shrink-0">
                  <Cpu className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-gray-900">
                    Hybrid Attendance Ingestion & Hardware Integrations
                  </h3>
                  <p className="text-[11px] text-gray-500">
                    Real-time multi-mode roll call: QR Code scanners, ZKTeco biometric LAN clocks, and desktop USB readers.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setIsIntegrationsModalOpen(false);
                  setIntegrationSimMessage(null);
                }}
                className="text-gray-400 hover:text-gray-600 p-1 rounded-lg hover:bg-gray-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {integrationSimMessage && (
              <div className="p-3 bg-purple-50 border border-purple-200 text-purple-900 rounded-xl font-semibold flex items-center gap-2">
                <Zap className="w-4 h-4 text-purple-600 shrink-0" />
                <span className="flex-1">{integrationSimMessage}</span>
                <button
                  type="button"
                  onClick={() => setIntegrationSimMessage(null)}
                  className="text-purple-400 hover:text-purple-700 text-xs font-bold"
                >
                  ✕
                </button>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="bg-indigo-50/60 border border-indigo-200 rounded-xl p-3 space-y-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5 font-bold text-indigo-900">
                    <ScanLine className="w-4 h-4 text-indigo-600" />
                    <span>Mobile & Guns</span>
                  </div>
                  <span className="text-[9px] bg-emerald-100 text-emerald-800 font-bold px-1.5 py-0.5 rounded">
                    Active
                  </span>
                </div>
                <p className="text-[10px] text-gray-600">
                  Scans Student ID & Admit Card QR codes via `/scanner` camera or hardware barcode gun.
                </p>
                <div className="pt-1 text-[10px] text-indigo-800 font-mono flex items-center justify-between border-t border-indigo-200">
                  <span>Target:</span>
                  <span className="font-bold">studentId</span>
                </div>
              </div>

              <div className="bg-purple-50/60 border border-purple-200 rounded-xl p-3 space-y-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5 font-bold text-purple-900">
                    <Radio className="w-4 h-4 text-purple-600" />
                    <span>ZKTeco Device</span>
                  </div>
                  <span className="text-[9px] bg-purple-100 text-purple-800 font-bold px-1.5 py-0.5 rounded">
                    {db.schoolSettings.attendanceIntegrations?.networkBiometricEnabled ?? true ? 'Active' : 'Disabled'}
                  </span>
                </div>
                <p className="text-[10px] text-gray-600">
                  Network biometric clock (IP: {db.schoolSettings.attendanceIntegrations?.networkBiometricIp || '192.168.1.201'}:{db.schoolSettings.attendanceIntegrations?.networkBiometricPort || 4370}).
                </p>
                <div className="pt-1 text-[10px] text-purple-800 font-mono flex items-center justify-between border-t border-purple-200">
                  <span>Target:</span>
                  <span className="font-bold">biometricDeviceId</span>
                </div>
              </div>

              <div className="bg-amber-50/60 border border-amber-200 rounded-xl p-3 space-y-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5 font-bold text-amber-900">
                    <Fingerprint className="w-4 h-4 text-amber-600" />
                    <span>USB Reader</span>
                  </div>
                  <span className="text-[9px] bg-amber-100 text-amber-800 font-bold px-1.5 py-0.5 rounded">
                    {db.schoolSettings.attendanceIntegrations?.usbFingerprintEnabled ?? true ? 'Active' : 'Disabled'}
                  </span>
                </div>
                <p className="text-[10px] text-gray-600">
                  Local desktop USB scanner agent (Baud: {db.schoolSettings.attendanceIntegrations?.usbFingerprintBaudRate || 9600}).
                </p>
                <div className="pt-1 text-[10px] text-amber-800 font-mono flex items-center justify-between border-t border-amber-200">
                  <span>Target:</span>
                  <span className="font-bold">fingerprintEnrolled</span>
                </div>
              </div>
            </div>

            <div className="bg-gray-50 border border-gray-200 rounded-xl p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="font-bold text-gray-900 flex items-center gap-1.5 text-xs">
                  <Zap className="w-4 h-4 text-amber-500" />
                  <span>Interactive Device Simulation & Live Verification</span>
                </h4>
                <span className="text-[10px] text-gray-500">
                  Triggers real Flask / SQLite database punch
                </span>
              </div>
              <p className="text-[11px] text-gray-600">
                Test how attendance events received from physical biometric hardware immediately update the database, broadcast via SSE, highlight the student row in green, and recalculate statistics without page reload.
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <button
                  type="button"
                  onClick={handleSimulateBioPunch}
                  disabled={simulatingBio}
                  className="bg-purple-600 hover:bg-purple-500 text-white font-bold p-3 rounded-xl flex items-center justify-center gap-2 shadow-xs transition cursor-pointer"
                >
                  <Radio className="w-4 h-4" />
                  <span>{simulatingBio ? 'Simulating ZKTeco Punch...' : 'Simulate ZKTeco Biometric Scan'}</span>
                </button>

                <button
                  type="button"
                  onClick={handleSimulateUsbPunch}
                  disabled={simulatingUsb}
                  className="bg-amber-600 hover:bg-amber-500 text-white font-bold p-3 rounded-xl flex items-center justify-center gap-2 shadow-xs transition cursor-pointer"
                >
                  <Fingerprint className="w-4 h-4" />
                  <span>{simulatingUsb ? 'Simulating USB Scanner...' : 'Simulate Desktop USB Fingerprint Scan'}</span>
                </button>
              </div>
            </div>

            <div className="border border-gray-200 rounded-xl p-3 bg-white space-y-2">
              <h5 className="font-bold text-gray-800 text-[11px] uppercase tracking-wider">
                Integrated Webhook Endpoints (Backend API)
              </h5>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[10px] font-mono">
                <div className="p-2 bg-gray-50 rounded border">
                  <span className="text-gray-500 block text-[9px] uppercase font-sans">Network Biometric:</span>
                  <strong className="text-purple-700">POST /api/attendance/biometric</strong>
                </div>
                <div className="p-2 bg-gray-50 rounded border">
                  <span className="text-gray-500 block text-[9px] uppercase font-sans">USB Fingerprint:</span>
                  <strong className="text-amber-700">POST /api/attendance/usb-fingerprint</strong>
                </div>
                <div className="p-2 bg-gray-50 rounded border">
                  <span className="text-gray-500 block text-[9px] uppercase font-sans">QR Code Scanner:</span>
                  <strong className="text-indigo-700">POST /api/attendance/scan</strong>
                </div>
                <div className="p-2 bg-gray-50 rounded border">
                  <span className="text-gray-500 block text-[9px] uppercase font-sans">Unified Ingestion:</span>
                  <strong className="text-blue-700">POST /api/attendance/ingest</strong>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between pt-3 border-t">
              <span className="text-[11px] text-gray-500 font-medium">
                Settings also accessible in Settings &gt; Hybrid Attendance Integrations
              </span>
              <button
                type="button"
                onClick={() => {
                  setIsIntegrationsModalOpen(false);
                  setIntegrationSimMessage(null);
                }}
                className="bg-gray-800 hover:bg-gray-700 text-white font-bold px-4 py-2 rounded-xl text-xs cursor-pointer transition-colors shadow-xs"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
