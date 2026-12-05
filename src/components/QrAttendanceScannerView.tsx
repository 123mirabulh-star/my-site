import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  Zap,
  ZapOff,
  SwitchCamera,
  Lock,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  ArrowLeft,
  Volume2,
  VolumeX,
  Users,
  Search,
  Delete,
  RefreshCw,
  GraduationCap
} from 'lucide-react';
import { Html5Qrcode, Html5QrcodeSupportedFormats } from 'html5-qrcode';
import { Student, AttendanceRecord } from '../types';
import { AppDatabase, logAuditAction } from '../services/storage';
import { getLocalDateString, findStudentByPayload, broadcastAttendanceScan } from '../utils/attendanceSync';

interface QrAttendanceScannerViewProps {
  db: AppDatabase;
  onUpdateDb: (updated: AppDatabase) => void;
  onExitToWebsite: () => void;
}

interface ScanFeedback {
  type: 'success' | 'warning' | 'error';
  student?: Student;
  title: string;
  subtitle: string;
  timestamp: string;
  className?: string;
  sectionName?: string;
  isTeacher?: boolean;
}

const PIN_STORAGE_KEY = 'ebiddalay_scanner_pin_session';
const QR_VIEWPORT_ID = 'qr-camera-viewport';

export const QrAttendanceScannerView: React.FC<QrAttendanceScannerViewProps> = ({
  db,
  onUpdateDb,
  onExitToWebsite
}) => {
  const operatorPin = db.schoolSettings?.operatorPin || '1234';

  const [isUnlocked, setIsUnlocked] = useState<boolean>(() => {
    try {
      return sessionStorage.getItem(PIN_STORAGE_KEY) === 'true';
    } catch {
      return false;
    }
  });
  const [enteredPin, setEnteredPin] = useState<string>('');
  const [pinError, setPinError] = useState<string>('');
  const [pinShake, setPinShake] = useState<boolean>(false);

  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [isTorchOn, setIsTorchOn] = useState<boolean>(false);
  const [isTorchSupported, setIsTorchSupported] = useState<boolean>(false);
  const [isScannerRunning, setIsScannerRunning] = useState<boolean>(false);
  const [cameraError, setCameraError] = useState<string>('');
  const [soundEnabled, setSoundEnabled] = useState<boolean>(true);

  const [activeFeedback, setActiveFeedback] = useState<ScanFeedback | null>(null);
  const [manualInput, setManualInput] = useState<string>('');
  const [showManualInput, setShowManualInput] = useState<boolean>(false);

  const todayDate = getLocalDateString();

  const dbRef = useRef<AppDatabase>(db);
  dbRef.current = db;

  const onUpdateDbRef = useRef(onUpdateDb);
  onUpdateDbRef.current = onUpdateDb;

  const html5QrCodeRef = useRef<Html5Qrcode | null>(null);
  const isProcessingScanRef = useRef<boolean>(false);
  const isStartingCameraRef = useRef<boolean>(false);
  const resetTimerRef = useRef<number | null>(null);
  const manualScanTimerRef = useRef<number | null>(null);

  const todayAttendance = (db.attendance || []).filter(
    a => a.date === todayDate && a.status === 'present'
  );

  const playSound = useCallback((type: 'success' | 'warning' | 'error') => {
    if (!soundEnabled) return;
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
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
        gain.gain.setValueAtTime(0.12, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.3);
      }

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.3);
    } catch {
      // Ignore audio gesture restrictions
    }

    if (navigator.vibrate) {
      try {
        if (type === 'success') {
          navigator.vibrate([120, 60, 120]);
        } else if (type === 'warning') {
          navigator.vibrate([200, 100, 200]);
        } else {
          navigator.vibrate(300);
        }
      } catch {
        // Ignore vibration errors
      }
    }
  }, [soundEnabled]);

  const handlePinDigit = (digit: string) => {
    if (enteredPin.length >= 4) return;
    const newPin = enteredPin + digit;
    setEnteredPin(newPin);
    setPinError('');

    if (newPin.length === 4) {
      if (newPin === operatorPin) {
        setIsUnlocked(true);
        try {
          sessionStorage.setItem(PIN_STORAGE_KEY, 'true');
        } catch {
          // ignore storage error
        }
        setEnteredPin('');
      } else {
        setPinShake(true);
        setPinError('Incorrect Passcode. Please try again.');
        playSound('error');
        setTimeout(() => {
          setPinShake(false);
          setEnteredPin('');
        }, 600);
      }
    }
  };

  const handlePinBackspace = () => {
    setEnteredPin(prev => prev.slice(0, -1));
    setPinError('');
  };

  const handlePinClear = () => {
    setEnteredPin('');
    setPinError('');
  };

  const stopCamera = useCallback(async () => {
    try {
      const instance = html5QrCodeRef.current;
      if (instance) {
        if (instance.isScanning) {
          await instance.stop();
        }
        await instance.clear();
      }
      setIsScannerRunning(false);
      setIsTorchOn(false);
    } catch (err) {
      console.warn('Error stopping camera:', err);
    }
  }, []);

  const handleLockScanner = useCallback(async () => {
    await stopCamera();
    setIsUnlocked(false);
    try {
      sessionStorage.removeItem(PIN_STORAGE_KEY);
    } catch {
      // ignore
    }
    setEnteredPin('');
    setActiveFeedback(null);
  }, [stopCamera]);

  const processQrPayload = useCallback((rawPayload: string) => {
    if (!rawPayload || !rawPayload.trim()) return;
    if (isProcessingScanRef.current) return;
    isProcessingScanRef.current = true;

    const currentDb = dbRef.current;
    const now = new Date();
    const timeStr = now.toLocaleTimeString('en-US', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit'
    });

    const raw = rawPayload.trim();

    // 1. Faculty / Teacher match
    let matchedTeacher: any = undefined;
    let parsedTeacherId = '';
    try {
      if ((raw.startsWith('{') && raw.endsWith('}')) || (raw.startsWith('{"') && raw.includes('}'))) {
        const parsed = JSON.parse(raw);
        if (parsed.teacherId) parsedTeacherId = String(parsed.teacherId).trim();
        else if (parsed.id && String(parsed.id).toLowerCase().startsWith('tch-')) parsedTeacherId = String(parsed.id).trim();
        else if (parsed.type === 'teacher' && parsed.id) parsedTeacherId = String(parsed.id).trim();
      }
    } catch {}

    const tNorm = (parsedTeacherId || raw).toLowerCase();
    matchedTeacher = (currentDb.teachers || []).find((t: any) =>
      (t.teacherId && t.teacherId.toLowerCase() === tNorm) ||
      (t.id && t.id.toLowerCase() === tNorm) ||
      (t.biometricDeviceId && String(t.biometricDeviceId).toLowerCase() === tNorm) ||
      (t.biometric_device_id && String(t.biometric_device_id).toLowerCase() === tNorm) ||
      (t.phone && t.phone.replace(/\D/g, '') === tNorm.replace(/\D/g, ''))
    );

    if (matchedTeacher) {
      const teacherIdStr = matchedTeacher.teacherId || matchedTeacher.id;
      const existingTeacherAtt = (currentDb as any).teacherAttendance || [];
      const alreadyCheckedIn =
        existingTeacherAtt.some(
          (a: any) => a.date === todayDate && a.teacherId === teacherIdStr && a.status === 'present'
        ) ||
        (currentDb.attendance || []).some(
          a => a.date === todayDate && a.studentId === teacherIdStr && a.status === 'present'
        );

      if (alreadyCheckedIn) {
        playSound('warning');
        setActiveFeedback({
          type: 'warning',
          isTeacher: true,
          title: 'Already Checked In Today',
          subtitle: `${matchedTeacher.nameEn} is already verified for today.`,
          timestamp: timeStr,
          className: matchedTeacher.department || 'Faculty',
          sectionName: teacherIdStr
        });

        if (resetTimerRef.current) window.clearTimeout(resetTimerRef.current);
        resetTimerRef.current = window.setTimeout(() => {
          setActiveFeedback(null);
          isProcessingScanRef.current = false;
        }, 1500);
        return;
      }

      playSound('success');

      const newTeacherRecord = {
        id: `att-tch-${todayDate}-${teacherIdStr}`,
        date: todayDate,
        teacherId: teacherIdStr,
        status: 'present',
        checkIn: timeStr,
        source: 'qr',
        remarks: `Verified via Mobile QR Scanner at ${timeStr}`
      };

      const updatedTeacherAtt = [
        ...existingTeacherAtt.filter((a: any) => !(a.date === todayDate && a.teacherId === teacherIdStr)),
        newTeacherRecord
      ];

      const existingAtt = currentDb.attendance || [];
      const updatedAtt = [
        ...existingAtt.filter(
          a => !(a.date === todayDate && (a.studentId === teacherIdStr || (a as any).teacherId === teacherIdStr))
        ),
        {
          id: `att-${todayDate}-${teacherIdStr}`,
          date: todayDate,
          studentId: teacherIdStr,
          classId: 'faculty',
          sectionId: matchedTeacher.department || '',
          status: 'present',
          remarks: `Faculty Check-In at ${timeStr}`,
          markedBy: 'QR Scanner'
        }
      ];

      const updatedDb: AppDatabase = {
        ...currentDb,
        attendance: updatedAtt,
        ...({ teacherAttendance: updatedTeacherAtt } as any)
      };

      onUpdateDbRef.current(updatedDb);

      fetch('/api/attendance/teacher/scan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          teacherId: teacherIdStr,
          date: todayDate,
          time: timeStr,
          source: 'qr',
          status: 'present',
          isTeacher: true
        })
      }).catch(() => {});

      try {
        if (typeof BroadcastChannel !== 'undefined') {
          const channel = new BroadcastChannel('attendance_sync');
          channel.postMessage({
            type: 'TEACHER_ATTENDANCE_SCANNED',
            isTeacher: true,
            teacherId: teacherIdStr,
            date: todayDate,
            checkIn: timeStr,
            record: newTeacherRecord,
            timestamp: Date.now()
          });
          channel.close();
        }
      } catch {}

      setActiveFeedback({
        type: 'success',
        isTeacher: true,
        title: matchedTeacher.nameEn,
        subtitle: `${matchedTeacher.designation || 'Faculty'} • Department: ${matchedTeacher.department || 'General'}`,
        timestamp: timeStr,
        className: matchedTeacher.department || 'Faculty',
        sectionName: teacherIdStr
      });

      if (resetTimerRef.current) window.clearTimeout(resetTimerRef.current);
      resetTimerRef.current = window.setTimeout(() => {
        setActiveFeedback(null);
        isProcessingScanRef.current = false;
      }, 1800);
      return;
    }

    // 2. Student ID / Admit Card QR Payload
    let lookupKey = raw;
    try {
      if ((raw.startsWith('{') && raw.endsWith('}')) || (raw.startsWith('{"') && raw.includes('}'))) {
        const parsed = JSON.parse(raw);
        lookupKey = parsed.studentId || parsed.id || parsed.admissionNo || parsed.rollNo || raw;
      } else if (raw.startsWith('EBIDDALAY|')) {
        const parts = raw.split('|');
        lookupKey = parts[1] || raw;
      }
    } catch {}

    let matchedStudent = findStudentByPayload(lookupKey, currentDb.students);
    if (!matchedStudent) {
      matchedStudent = currentDb.students.find(
        s =>
          s.studentId === lookupKey ||
          s.id === lookupKey ||
          s.admissionNo === lookupKey ||
          String(s.rollNo) === lookupKey ||
          (s.studentId && lookupKey.includes(s.studentId)) ||
          (s.admissionNo && lookupKey.includes(s.admissionNo))
      );
    }

    if (!matchedStudent) {
      playSound('error');
      setActiveFeedback({
        type: 'error',
        title: 'Unrecognized QR Code',
        subtitle: `No student or faculty record found for: "${raw.slice(0, 28)}"`,
        timestamp: timeStr
      });

      if (resetTimerRef.current) window.clearTimeout(resetTimerRef.current);
      resetTimerRef.current = window.setTimeout(() => {
        setActiveFeedback(null);
        isProcessingScanRef.current = false;
      }, 1500);
      return;
    }

    const cls = currentDb.classes.find(c => c.id === matchedStudent.classId);
    const sec = currentDb.sections.find(s => s.id === matchedStudent.sectionId);
    const className = cls?.nameEn || 'Class';
    const sectionName = sec?.name || 'Section A';

    const existingRecords = currentDb.attendance || [];
    const alreadyPresent = existingRecords.some(
      a =>
        a.date === todayDate &&
        (a.studentId === matchedStudent.id ||
          a.studentId === matchedStudent.studentId ||
          (matchedStudent.studentId && a.studentId.toLowerCase() === matchedStudent.studentId.toLowerCase())) &&
        a.status === 'present'
    );

    if (alreadyPresent) {
      playSound('warning');
      setActiveFeedback({
        type: 'warning',
        student: matchedStudent,
        title: 'Already Marked for Today',
        subtitle: `${matchedStudent.nameEn} (Roll #${matchedStudent.rollNo}) is already verified for today.`,
        timestamp: timeStr,
        className,
        sectionName
      });
    } else {
      const newRecord: AttendanceRecord = {
        id: `att-${todayDate}-${matchedStudent.id}`,
        date: todayDate,
        studentId: matchedStudent.id,
        classId: matchedStudent.classId,
        sectionId: matchedStudent.sectionId || '',
        status: 'present',
        remarks: `Verified via Mobile QR Scanner at ${timeStr}`,
        markedBy: 'QR Scanner Operator'
      };

      const updatedRecords = [
        ...existingRecords.filter(
          a =>
            !(
              a.date === todayDate &&
              (a.studentId === matchedStudent.id ||
                a.studentId === matchedStudent.studentId ||
                (matchedStudent.studentId && a.studentId.toLowerCase() === matchedStudent.studentId.toLowerCase()))
            )
        ),
        newRecord
      ];

      const updatedDb = logAuditAction(
        {
          ...currentDb,
          attendance: updatedRecords
        },
        'QR_SCAN_ATTENDANCE',
        `Student ${matchedStudent.nameEn} (Roll #${matchedStudent.rollNo}, Class ${className}) marked Present via Mobile Scanner.`
      );

      onUpdateDbRef.current(updatedDb);

      try {
        localStorage.setItem(
          'school_attendance_data',
          JSON.stringify({
            studentId: matchedStudent.studentId || matchedStudent.id,
            id: matchedStudent.id,
            admissionNo: matchedStudent.admissionNo || '',
            status: 'present',
            date: todayDate,
            timestamp: Date.now(),
            record: newRecord,
            student: matchedStudent
          })
        );
      } catch {}

      try {
        if (typeof BroadcastChannel !== 'undefined') {
          const directBc = new BroadcastChannel('attendance_sync');
          directBc.postMessage({
            type: 'ATTENDANCE_SCANNED',
            studentId: matchedStudent.studentId || matchedStudent.id,
            id: matchedStudent.id,
            admissionNo: matchedStudent.admissionNo || '',
            status: 'present',
            date: todayDate,
            record: newRecord,
            student: matchedStudent,
            timestamp: Date.now()
          });
          directBc.close();
        }
      } catch {}

      fetch('/api/attendance/scan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          studentId: matchedStudent.studentId || matchedStudent.id,
          id: matchedStudent.id,
          admissionNo: matchedStudent.admissionNo || '',
          status: 'present',
          date: todayDate,
          rawPayload: raw,
          record: newRecord,
          student: matchedStudent
        })
      }).catch(apiErr => {
        console.warn('Backend attendance scan sync warning:', apiErr);
      });

      broadcastAttendanceScan(newRecord, matchedStudent);
      playSound('success');

      setActiveFeedback({
        type: 'success',
        student: matchedStudent,
        title: matchedStudent.nameEn,
        subtitle: `Roll #${matchedStudent.rollNo} • ${className} • ${sectionName}`,
        timestamp: timeStr,
        className,
        sectionName
      });
    }

    if (resetTimerRef.current) window.clearTimeout(resetTimerRef.current);
    resetTimerRef.current = window.setTimeout(() => {
      setActiveFeedback(null);
      isProcessingScanRef.current = false;
    }, 1500);
  }, [playSound, todayDate]);

  const startCamera = useCallback(async (facing: 'environment' | 'user') => {
    if (isStartingCameraRef.current) return;
    isStartingCameraRef.current = true;
    try {
      setCameraError('');
      const element = document.getElementById(QR_VIEWPORT_ID);
      if (!element) return;

      if (html5QrCodeRef.current) {
        try {
          if (html5QrCodeRef.current.isScanning) {
            await html5QrCodeRef.current.stop();
          }
          await html5QrCodeRef.current.clear();
        } catch {
          // ignore cleanup error before re-init
        }
      }

      const scanner = new Html5Qrcode(QR_VIEWPORT_ID, {
        formatsToSupport: [Html5QrcodeSupportedFormats.QR_CODE],
        verbose: false
      });
      html5QrCodeRef.current = scanner;

      const config = {
        fps: 20,
        qrbox: (viewfinderWidth: number, viewfinderHeight: number) => {
          const minEdge = Math.min(viewfinderWidth, viewfinderHeight);
          const boxSize = Math.max(200, Math.floor(minEdge * 0.92));
          return { width: boxSize, height: boxSize };
        }
      };

      await scanner.start(
        { facingMode: facing },
        config,
        decodedText => {
          if (!isProcessingScanRef.current) {
            processQrPayload(decodedText);
          }
        },
        () => {
          // Continuous scan attempt
        }
      );

      setIsScannerRunning(true);

      try {
        const videoEl = document.querySelector<HTMLVideoElement>(`#${QR_VIEWPORT_ID} video`);
        if (videoEl) {
          videoEl.style.width = '100%';
          videoEl.style.height = '100%';
          videoEl.style.objectFit = 'cover';
          videoEl.style.display = 'block';
        }
        if (videoEl && videoEl.srcObject) {
          const stream = videoEl.srcObject as MediaStream;
          const track = stream.getVideoTracks()[0];
          const caps = (track as any).getCapabilities ? (track as any).getCapabilities() : null;
          setIsTorchSupported(!!(caps && caps.torch));
        }
      } catch {
        setIsTorchSupported(false);
      }
    } catch (err: any) {
      console.warn('Camera start error:', err);
      setIsScannerRunning(false);
      setCameraError(
        err?.message ||
          'Unable to access camera. Please allow camera permissions in your browser or use manual entry below.'
      );
    } finally {
      isStartingCameraRef.current = false;
    }
  }, [processQrPayload]);

  const toggleTorch = async () => {
    try {
      const videoEl = document.querySelector<HTMLVideoElement>(`#${QR_VIEWPORT_ID} video`);
      if (videoEl && videoEl.srcObject) {
        const stream = videoEl.srcObject as MediaStream;
        const track = stream.getVideoTracks()[0];
        const newTorchState = !isTorchOn;
        await (track as any).applyConstraints({
          advanced: [{ torch: newTorchState }]
        });
        setIsTorchOn(newTorchState);
      }
    } catch (err) {
      console.warn('Torch toggle not supported on this device/track:', err);
    }
  };

  const toggleCameraFacing = async () => {
    const nextFacing = facingMode === 'environment' ? 'user' : 'environment';
    setFacingMode(nextFacing);
  };

  useEffect(() => {
    if (!isUnlocked) return;
    const timer = window.setTimeout(() => {
      startCamera(facingMode);
    }, 250);
    return () => {
      window.clearTimeout(timer);
    };
  }, [isUnlocked, facingMode, startCamera]);

  useEffect(() => {
    return () => {
      if (resetTimerRef.current) {
        window.clearTimeout(resetTimerRef.current);
      }
      if (manualScanTimerRef.current) {
        window.clearTimeout(manualScanTimerRef.current);
      }
      if (html5QrCodeRef.current && html5QrCodeRef.current.isScanning) {
        html5QrCodeRef.current.stop().catch(() => {});
      }
    };
  }, []);

  if (!isUnlocked) {
    return (
      <div className="min-h-screen bg-slate-950 text-white flex flex-col justify-between p-6 select-none">
        <div className="flex items-center justify-between pt-2">
          <button
            onClick={onExitToWebsite}
            className="flex items-center gap-1.5 text-xs text-slate-400 hover:text-white px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-800 transition cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4 text-amber-400" />
            <span>Return to Website</span>
          </button>
          <div className="text-[11px] font-mono text-slate-500">{todayDate}</div>
        </div>

        <div className={`max-w-xs w-full mx-auto text-center space-y-6 ${pinShake ? 'animate-shake' : ''}`}>
          <div className="space-y-2">
            <div className="w-16 h-16 rounded-2xl bg-indigo-600/20 text-indigo-400 border border-indigo-500/30 flex items-center justify-center mx-auto shadow-lg">
              <Lock className="w-8 h-8" />
            </div>
            <h2 className="text-xl font-black uppercase tracking-tight text-white">
              {db.schoolSettings.nameEn || 'E-Biddalay'}
            </h2>
            <p className="text-xs text-indigo-300 font-semibold">
              Daily Attendance Scanner &bull; Operator Gate
            </p>
            <p className="text-[11px] text-slate-400">
              Enter 4-digit operator passcode to start scanning
            </p>
          </div>

          <div className="flex justify-center items-center gap-4 py-2">
            {[0, 1, 2, 3].map(idx => (
              <div
                key={idx}
                className={`w-4 h-4 rounded-full transition-all duration-200 border-2 ${
                  enteredPin.length > idx
                    ? 'bg-indigo-500 border-indigo-400 scale-110 shadow-sm shadow-indigo-500/50'
                    : 'bg-slate-900 border-slate-700'
                }`}
              />
            ))}
          </div>

          {pinError && (
            <p className="text-xs font-semibold text-rose-400 bg-rose-950/60 border border-rose-900/60 py-1 px-3 rounded-lg">
              {pinError}
            </p>
          )}

          <div className="grid grid-cols-3 gap-3.5 pt-2">
            {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map(num => (
              <button
                key={num}
                type="button"
                onClick={() => handlePinDigit(num)}
                className="h-14 rounded-2xl bg-slate-900/80 hover:bg-slate-800 active:bg-indigo-600 active:scale-95 text-xl font-bold text-white border border-slate-800 shadow-md transition flex items-center justify-center cursor-pointer"
              >
                {num}
              </button>
            ))}
            <button
              type="button"
              onClick={handlePinClear}
              className="h-14 rounded-2xl bg-slate-900/40 hover:bg-slate-800/80 text-xs font-bold text-slate-400 border border-slate-800/60 flex items-center justify-center cursor-pointer active:scale-95 transition"
            >
              Clear
            </button>
            <button
              type="button"
              onClick={() => handlePinDigit('0')}
              className="h-14 rounded-2xl bg-slate-900/80 hover:bg-slate-800 active:bg-indigo-600 active:scale-95 text-xl font-bold text-white border border-slate-800 shadow-md transition flex items-center justify-center cursor-pointer"
            >
              0
            </button>
            <button
              type="button"
              onClick={handlePinBackspace}
              className="h-14 rounded-2xl bg-slate-900/40 hover:bg-slate-800/80 text-slate-300 border border-slate-800/60 flex items-center justify-center cursor-pointer active:scale-95 transition"
            >
              <Delete className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="text-center text-[10px] text-slate-600 py-2">
          Protected Mobile Attendance Terminal &bull; E-Biddalay
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-950 text-white flex flex-col justify-between overflow-hidden select-none relative font-sans">
      <header className="bg-slate-900/90 backdrop-blur border-b border-slate-800 px-4 py-3 flex items-center justify-between z-20 shrink-0">
        <div className="flex items-center gap-2.5">
          {db.schoolSettings.logoUrl ? (
            <img
              src={db.schoolSettings.logoUrl}
              alt="Logo"
              className="w-8 h-8 rounded-lg object-contain bg-white p-0.5"
            />
          ) : (
            <div className="w-8 h-8 rounded-lg bg-indigo-600 text-white flex items-center justify-center font-bold text-xs">
              EB
            </div>
          )}
          <div className="leading-tight">
            <h1 className="text-xs font-extrabold text-white truncate max-w-[160px] sm:max-w-xs">
              {db.schoolSettings.nameEn || 'Attendance Scanner'}
            </h1>
            <div className="flex items-center gap-1.5 text-[10px] text-emerald-400 font-mono">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-ping" />
              <span>LIVE CAMERA ACTIVE • FULL AREA</span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => setSoundEnabled(!soundEnabled)}
            title={soundEnabled ? 'Mute Chime' : 'Enable Chime'}
            className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 transition cursor-pointer"
          >
            {soundEnabled ? (
              <Volume2 className="w-4 h-4 text-emerald-400" />
            ) : (
              <VolumeX className="w-4 h-4 text-slate-500" />
            )}
          </button>

          <button
            onClick={handleLockScanner}
            title="Lock Scanner"
            className="flex items-center gap-1 text-[11px] font-semibold bg-rose-950/70 hover:bg-rose-900 text-rose-300 border border-rose-800/80 px-2.5 py-1.5 rounded-lg transition cursor-pointer"
          >
            <Lock className="w-3.5 h-3.5" />
            <span>Lock</span>
          </button>
        </div>
      </header>

      <main className="flex-1 flex flex-col items-center justify-center relative p-2 sm:p-4 overflow-hidden">
        <div className="w-full max-w-md flex-1 min-h-[380px] sm:min-h-[440px] max-h-[70vh] relative rounded-3xl overflow-hidden bg-black border-2 border-indigo-500/50 shadow-2xl flex items-center justify-center">
          <div
            id={QR_VIEWPORT_ID}
            className="w-full h-full [&>video]:w-full [&>video]:h-full [&>video]:object-cover"
          />

          <div className="absolute inset-3 pointer-events-none">
            <div className="absolute top-0 left-0 w-10 h-10 border-t-4 border-l-4 border-indigo-400 rounded-tl-2xl" />
            <div className="absolute top-0 right-0 w-10 h-10 border-t-4 border-r-4 border-indigo-400 rounded-tr-2xl" />
            <div className="absolute bottom-0 left-0 w-10 h-10 border-b-4 border-l-4 border-indigo-400 rounded-bl-2xl" />
            <div className="absolute bottom-0 right-0 w-10 h-10 border-b-4 border-r-4 border-indigo-400 rounded-br-2xl" />

            {isScannerRunning && !activeFeedback && (
              <div className="absolute top-1/2 left-2 right-2 h-0.5 bg-gradient-to-r from-transparent via-indigo-400 to-transparent animate-bounce shadow-sm shadow-indigo-400" />
            )}
          </div>

          <div className="absolute bottom-3 inset-x-0 flex justify-center items-center gap-3 z-10 pointer-events-auto">
            {isTorchSupported && (
              <button
                type="button"
                onClick={toggleTorch}
                className={`p-2.5 rounded-full backdrop-blur-md border shadow-lg transition cursor-pointer ${
                  isTorchOn
                    ? 'bg-amber-500 text-slate-950 border-amber-300'
                    : 'bg-slate-900/80 text-white border-slate-700 hover:bg-slate-800'
                }`}
                title={isTorchOn ? 'Turn Flash Off' : 'Turn Flash On'}
              >
                {isTorchOn ? <Zap className="w-5 h-5 fill-slate-950" /> : <ZapOff className="w-5 h-5" />}
              </button>
            )}

            <button
              type="button"
              onClick={toggleCameraFacing}
              className="p-2.5 rounded-full bg-slate-900/80 hover:bg-slate-800 text-white border border-slate-700 shadow-lg backdrop-blur-md transition cursor-pointer active:rotate-180"
              title="Flip Camera (Front/Back)"
            >
              <SwitchCamera className="w-5 h-5" />
            </button>

            <button
              type="button"
              onClick={() => {
                startCamera(facingMode);
              }}
              className="p-2.5 rounded-full bg-slate-900/80 hover:bg-slate-800 text-white border border-slate-700 shadow-lg backdrop-blur-md transition cursor-pointer"
              title="Restart Camera"
            >
              <RefreshCw className="w-5 h-5" />
            </button>
          </div>

          {cameraError && (
            <div className="absolute inset-0 bg-slate-950/95 flex flex-col items-center justify-center p-6 text-center space-y-3 z-20">
              <AlertTriangle className="w-10 h-10 text-amber-400" />
              <h3 className="text-sm font-bold text-white">Camera Notice</h3>
              <p className="text-xs text-slate-300 max-w-xs">{cameraError}</p>
              <button
                type="button"
                onClick={() => startCamera(facingMode)}
                className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold rounded-lg cursor-pointer transition shadow-md"
              >
                Retry Camera Access
              </button>
            </div>
          )}
        </div>

        <p className="text-[11px] text-slate-300 font-medium mt-2.5 text-center">
          Hold the QR code anywhere inside the camera frame for instant scan
        </p>

        {activeFeedback && (
          <div
            className={`w-full max-w-md mt-2.5 p-4 rounded-2xl border shadow-2xl transition-all duration-300 animate-in fade-in zoom-in-95 ${
              activeFeedback.type === 'success'
                ? 'bg-emerald-950/90 border-emerald-500 text-emerald-100 shadow-emerald-900/40'
                : activeFeedback.type === 'warning'
                ? 'bg-amber-950/90 border-amber-500 text-amber-100 shadow-amber-900/40'
                : 'bg-rose-950/90 border-rose-500 text-rose-100 shadow-rose-900/40'
            }`}
          >
            <div className="flex items-center gap-3">
              {activeFeedback.isTeacher ? (
                <div className="w-14 h-14 rounded-xl bg-emerald-600 text-white font-black text-xl flex items-center justify-center border-2 border-emerald-400/80 shadow-md shrink-0">
                  <GraduationCap className="w-8 h-8 text-white" />
                </div>
              ) : activeFeedback.student ? (
                activeFeedback.student.photoUrl ? (
                  <img
                    src={activeFeedback.student.photoUrl}
                    alt={activeFeedback.student.nameEn}
                    className="w-14 h-14 rounded-xl object-cover border-2 border-white/60 shadow-md shrink-0"
                  />
                ) : (
                  <div className="w-14 h-14 rounded-xl bg-white/20 text-white font-black text-xl flex items-center justify-center border-2 border-white/40 shrink-0">
                    {activeFeedback.student.nameEn.charAt(0) || 'S'}
                  </div>
                )
              ) : (
                <div className="w-14 h-14 rounded-xl bg-rose-900 text-rose-200 flex items-center justify-center shrink-0">
                  <XCircle className="w-8 h-8" />
                </div>
              )}

              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-1.5 mb-1">
                  {activeFeedback.type === 'success' && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-emerald-500 text-slate-950">
                      <CheckCircle2 className="w-3 h-3" /> Marked Present
                    </span>
                  )}
                  {activeFeedback.type === 'warning' && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-amber-400 text-slate-950">
                      <AlertTriangle className="w-3 h-3" /> Already Checked In
                    </span>
                  )}
                  {activeFeedback.type === 'error' && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-rose-500 text-white">
                      <XCircle className="w-3 h-3" /> Unrecognized
                    </span>
                  )}
                  <span className="text-[10px] font-mono opacity-70 ml-auto">
                    {activeFeedback.timestamp}
                  </span>
                </div>

                <h3 className="font-black text-sm text-white truncate">
                  {activeFeedback.student ? activeFeedback.student.nameEn : activeFeedback.title}
                </h3>

                {activeFeedback.isTeacher ? (
                  <p className="text-[11px] text-emerald-200/90 font-medium truncate mt-0.5">
                    {activeFeedback.subtitle}
                  </p>
                ) : activeFeedback.student ? (
                  <div className="text-[11px] text-slate-200/90 font-medium flex items-center gap-2 mt-0.5 flex-wrap">
                    <span className="font-mono font-bold text-amber-300">
                      Roll #{activeFeedback.student.rollNo}
                    </span>
                    <span>&bull;</span>
                    <span>{activeFeedback.className}</span>
                    <span>&bull;</span>
                    <span className="opacity-80 font-mono text-[10px]">
                      {activeFeedback.student.studentId}
                    </span>
                  </div>
                ) : (
                  <p className="text-[11px] text-rose-200 mt-0.5">{activeFeedback.subtitle}</p>
                )}
              </div>
            </div>

            <div className="mt-2.5 pt-2 border-t border-white/10 flex items-center justify-between text-[10px] opacity-80 font-mono">
              <span>Ready for next scan in 1.5s</span>
              <span className="animate-pulse font-bold text-emerald-300">Scanning continuous &rarr;</span>
            </div>
          </div>
        )}
      </main>

      <footer className="bg-slate-900 border-t border-slate-800 p-3 z-20 space-y-2 shrink-0">
        <div className="max-w-md mx-auto flex items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2 bg-slate-950 border border-slate-800 px-3 py-1.5 rounded-xl">
            <Users className="w-4 h-4 text-emerald-400" />
            <span className="text-slate-400 text-[11px]">Today's Present:</span>
            <strong className="text-emerald-400 font-mono text-sm">{todayAttendance.length}</strong>
          </div>

          <button
            onClick={() => setShowManualInput(!showManualInput)}
            className="text-[11px] text-indigo-300 hover:text-white font-semibold flex items-center gap-1 px-3 py-1.5 rounded-xl bg-slate-800 border border-slate-700 cursor-pointer transition"
          >
            <Search className="w-3.5 h-3.5" />
            <span>{showManualInput ? 'Hide Manual' : 'Manual ID'}</span>
          </button>
        </div>

        {showManualInput && (
          <form
            onSubmit={e => {
              e.preventDefault();
              if (manualScanTimerRef.current) {
                window.clearTimeout(manualScanTimerRef.current);
                manualScanTimerRef.current = null;
              }
              if (manualInput.trim()) {
                processQrPayload(manualInput.trim());
                setManualInput('');
              }
            }}
            className="max-w-md mx-auto flex gap-2 pt-1"
          >
            <input
              type="text"
              value={manualInput}
              onChange={e => {
                const val = e.target.value;
                setManualInput(val);
                if (manualScanTimerRef.current) {
                  window.clearTimeout(manualScanTimerRef.current);
                  manualScanTimerRef.current = null;
                }
                const trimmed = val.trim();
                if ((trimmed.startsWith('{') && trimmed.endsWith('}')) || /^(STD|ADM|TCH)-/i.test(trimmed)) {
                  processQrPayload(trimmed);
                  setManualInput('');
                  return;
                }
                if (trimmed.length >= 3) {
                  manualScanTimerRef.current = window.setTimeout(() => {
                    processQrPayload(trimmed);
                    setManualInput('');
                  }, 250);
                }
              }}
              onKeyDown={e => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  if (manualScanTimerRef.current) {
                    window.clearTimeout(manualScanTimerRef.current);
                    manualScanTimerRef.current = null;
                  }
                  if (manualInput.trim()) {
                    processQrPayload(manualInput.trim());
                    setManualInput('');
                  }
                }
              }}
              placeholder="Auto-submits on scan, ID (STD-..., ADM-...), or Enter..."
              className="flex-1 bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs font-mono text-white focus:outline-none focus:border-indigo-500"
              autoFocus
            />
            <button
              type="submit"
              className="bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs px-3 py-2 rounded-xl cursor-pointer"
            >
              Verify
            </button>
          </form>
        )}
      </footer>
    </div>
  );
};
