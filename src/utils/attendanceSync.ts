import { Student, AttendanceRecord } from '../types';

export interface AttendanceSyncEvent {
  type: 'ATTENDANCE_SCANNED';
  studentId: string;
  id: string;
  admissionNo?: string;
  status: 'present' | 'absent' | 'late' | 'leave';
  date: string;
  record: AttendanceRecord;
  student: Student;
  timestamp: number;
}

export const BROADCAST_CHANNEL_NAME = 'attendance_sync';
export const LEGACY_BROADCAST_CHANNEL = 'ebiddalay_attendance_channel';
export const UNIFIED_ATTENDANCE_STORAGE_KEY = 'school_attendance_data';
export const LOCAL_STORAGE_SYNC_KEY = 'ebiddalay_attendance_sync_event';
export const CUSTOM_EVENT_NAME = 'attendance_sync';
export const LEGACY_CUSTOM_EVENT = 'ebiddalay-attendance-local-scan';

/**
 * Returns YYYY-MM-DD formatted date in local client timezone (avoids UTC drift).
 */
export function getLocalDateString(d: Date = new Date()): string {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Robust Student Identifier Matching
 * Parses QR code content (JSON or plain text) and resolves the matching student record:
 * - If JSON: extracts studentId, id, student_id, rollNo, roll, classId, name
 * - If plain text: matches against student.id, student.studentId, student.admissionNo, or roll number
 * - Completely case-insensitive and trimmed of whitespace
 */
export function findStudentByPayload(
  rawPayload: string,
  students: Student[],
  preferredClassId?: string
): Student | null {
  if (!rawPayload || !rawPayload.trim()) return null;
  const raw = rawPayload.trim();

  let targetId = '';
  let targetStudentId = '';
  let targetAdmissionNo = '';
  let targetRollNo: number | null = null;
  let targetClassId = '';
  let targetName = '';

  // 1. Try parsing JSON format
  try {
    let jsonStr = raw;
    if (jsonStr.startsWith('"') && jsonStr.endsWith('"')) {
      try {
        jsonStr = JSON.parse(jsonStr);
      } catch {
        // continue
      }
    }
    const jsonMatch = jsonStr.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      const parsed = JSON.parse(jsonMatch[0]);
      targetId = String(parsed.id || '').trim();
      targetStudentId = String(parsed.studentId || parsed.student_id || '').trim();
      targetAdmissionNo = String(parsed.admissionNo || parsed.admission_no || '').trim();
      if (parsed.rollNo !== undefined && parsed.rollNo !== null && parsed.rollNo !== '') {
        targetRollNo = Number(parsed.rollNo);
      } else if (parsed.roll !== undefined && parsed.roll !== null && parsed.roll !== '') {
        targetRollNo = Number(parsed.roll);
      }
      targetClassId = String(parsed.classId || parsed.class_id || '').trim();
      targetName = String(parsed.name || parsed.nameEn || '').trim();
    }
  } catch {
    // Non-JSON format, proceed to string patterns
  }

  // 2. Try parsing pipe-delimited format: EBIDDALAY|studentId|roll|classId|...
  if (!targetStudentId && !targetId && raw.includes('|')) {
    const parts = raw.split('|').map(p => p.trim());
    if (parts[0].toUpperCase() === 'EBIDDALAY') {
      targetStudentId = parts[1] || '';
      targetRollNo = parts[2] ? Number(parts[2]) : null;
      targetClassId = parts[3] || '';
    }
  }

  // 3. Plain text fallback: extract roll number if text says "Roll 5" or "Roll: 5"
  if (!targetStudentId && !targetId && !targetRollNo) {
    const rollRegex = /(?:roll|roll\s*no|roll\s*#)[\s.:#-]*(\d+)/i;
    const match = raw.match(rollRegex);
    if (match) {
      targetRollNo = Number(match[1]);
    } else if (/^\d+$/.test(raw)) {
      targetRollNo = Number(raw);
    }
  }

  // If still no extracted ID, treat raw text as potential student ID
  if (!targetStudentId && !targetId) {
    targetStudentId = raw;
  }

  const normTarget = (targetStudentId || targetId).toLowerCase().trim();
  const normId = targetId.toLowerCase().trim();
  const normStdId = targetStudentId.toLowerCase().trim();
  const normAdm = targetAdmissionNo.toLowerCase().trim();

  // PASS 1: Exact ID matching (id, studentId, admissionNo)
  let matched = students.find(s => {
    const sId = (s.id || '').toLowerCase().trim();
    const sStdId = (s.studentId || '').toLowerCase().trim();
    const sAdm = (s.admissionNo || '').toLowerCase().trim();

    if (normId && (sId === normId || sStdId === normId || sAdm === normId)) return true;
    if (normStdId && (sStdId === normStdId || sId === normStdId || sAdm === normStdId)) return true;
    if (normTarget && (sId === normTarget || sStdId === normTarget || sAdm === normTarget)) return true;
    if (normAdm && (sAdm === normAdm || sStdId === normAdm || sId === normAdm)) return true;
    return false;
  });

  if (matched) return matched;

  // PASS 2: Roll number + Class ID match
  if (targetRollNo !== null && !isNaN(targetRollNo)) {
    // If targetClassId is specified in payload
    if (targetClassId) {
      matched = students.find(s => {
        const clsMatch = s.classId.toLowerCase().trim() === targetClassId.toLowerCase().trim();
        return clsMatch && s.rollNo === targetRollNo;
      });
      if (matched) return matched;
    }

    // If preferredClassId (current active class view) is specified
    if (preferredClassId && preferredClassId !== 'all') {
      matched = students.find(s => {
        const clsMatch = s.classId.toLowerCase().trim() === preferredClassId.toLowerCase().trim();
        return clsMatch && s.rollNo === targetRollNo;
      });
      if (matched) return matched;
    }

    // If roll is unique across active students
    const withRoll = students.filter(s => s.rollNo === targetRollNo && s.status === 'active');
    if (withRoll.length === 1) {
      return withRoll[0];
    }
  }

  // PASS 3: Partial / alphanumeric match (e.g., STD-2026-0001 vs STD20260001)
  if (normTarget) {
    const strippedTarget = normTarget.replace(/[^a-z0-9]/g, '');
    matched = students.find(s => {
      const strippedSId = (s.id || '').toLowerCase().replace(/[^a-z0-9]/g, '');
      const strippedStdId = (s.studentId || '').toLowerCase().replace(/[^a-z0-9]/g, '');
      const strippedAdm = (s.admissionNo || '').toLowerCase().replace(/[^a-z0-9]/g, '');
      return (
        (strippedSId && strippedSId === strippedTarget) ||
        (strippedStdId && strippedStdId === strippedTarget) ||
        (strippedAdm && strippedAdm === strippedTarget)
      );
    });
    if (matched) return matched;
  }

  // PASS 4: Name match if targetName was provided
  if (targetName && targetRollNo) {
    matched = students.find(s => {
      const nameMatch = (s.nameEn || '').toLowerCase().trim() === targetName.toLowerCase().trim();
      return nameMatch && s.rollNo === targetRollNo;
    });
    if (matched) return matched;
  }

  return null;
}

/**
 * Broadcasts a verified attendance scan across all tabs, windows, and local components.
 * Emits on BroadcastChannel('attendance_sync') and saves to localStorage['school_attendance_data'].
 */
export function broadcastAttendanceScan(record: AttendanceRecord, student: Student): void {
  const syncEvent: AttendanceSyncEvent = {
    type: 'ATTENDANCE_SCANNED',
    studentId: student.studentId || record.studentId || student.id,
    id: student.id,
    admissionNo: student.admissionNo || '',
    status: record.status || 'present',
    date: record.date || getLocalDateString(),
    record,
    student,
    timestamp: Date.now()
  };

  // 1. Web BroadcastChannel ('attendance_sync' and fallback 'ebiddalay_attendance_channel')
  try {
    if (typeof BroadcastChannel !== 'undefined') {
      const bc1 = new BroadcastChannel(BROADCAST_CHANNEL_NAME);
      bc1.postMessage(syncEvent);
      bc1.close();

      const bc2 = new BroadcastChannel(LEGACY_BROADCAST_CHANNEL);
      bc2.postMessage(syncEvent);
      bc2.close();
    }
  } catch {
    // BroadcastChannel unsupported or blocked; fallback to storage event
  }

  // 2. LocalStorage Event under unified key 'school_attendance_data' & fallback key
  try {
    // Read previous records list if any
    let existingList: any[] = [];
    try {
      const prev = localStorage.getItem(UNIFIED_ATTENDANCE_STORAGE_KEY);
      if (prev) {
        const parsed = JSON.parse(prev);
        if (Array.isArray(parsed)) {
          existingList = parsed;
        } else if (parsed && Array.isArray(parsed.records)) {
          existingList = parsed.records;
        }
      }
    } catch {
      // ignore
    }

    const updatedList = [
      ...existingList.filter(item => {
        const itemDate = item.date || item.record?.date;
        const itemStdId = item.studentId || item.id || item.record?.studentId;
        const match = itemDate === syncEvent.date && (
          itemStdId === student.id ||
          itemStdId === student.studentId ||
          (student.admissionNo && itemStdId === student.admissionNo)
        );
        return !match;
      }),
      {
        studentId: student.studentId || student.id,
        id: student.id,
        admissionNo: student.admissionNo || '',
        status: syncEvent.status,
        date: syncEvent.date,
        timestamp: syncEvent.timestamp,
        record: syncEvent.record,
        student: syncEvent.student
      }
    ];

    const storagePayload = {
      type: 'ATTENDANCE_SCANNED',
      studentId: student.studentId || student.id,
      id: student.id,
      admissionNo: student.admissionNo || '',
      status: syncEvent.status,
      date: syncEvent.date,
      timestamp: syncEvent.timestamp,
      record: syncEvent.record,
      student: syncEvent.student,
      latest: syncEvent,
      records: updatedList
    };

    localStorage.setItem(UNIFIED_ATTENDANCE_STORAGE_KEY, JSON.stringify(storagePayload));
    localStorage.setItem(LOCAL_STORAGE_SYNC_KEY, JSON.stringify(syncEvent));
  } catch {
    // LocalStorage quota or access error
  }

  // 3. Same-tab DOM CustomEvent
  try {
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent(CUSTOM_EVENT_NAME, { detail: syncEvent }));
      window.dispatchEvent(new CustomEvent(LEGACY_CUSTOM_EVENT, { detail: syncEvent }));
    }
  } catch {
    // ignore
  }
}

/**
 * Subscribes to attendance synchronization events from any tab, window, or scanner route.
 * Listens to BroadcastChannel('attendance_sync') and localStorage['school_attendance_data'].
 * Returns an unsubscription cleanup function.
 */
export function subscribeToAttendanceSync(
  callback: (event: AttendanceSyncEvent) => void
): () => void {
  let bcPrimary: BroadcastChannel | null = null;
  let bcLegacy: BroadcastChannel | null = null;

  const handleIncomingData = (data: any) => {
    if (!data) return;
    const normalized: AttendanceSyncEvent = {
      type: 'ATTENDANCE_SCANNED',
      studentId: data.studentId || data.record?.studentId || data.id || '',
      id: data.id || data.student?.id || data.record?.studentId || '',
      admissionNo: data.admissionNo || data.student?.admissionNo || '',
      status: data.status || data.record?.status || 'present',
      date: data.date || data.record?.date || getLocalDateString(),
      record: data.record || {
        id: `att-${data.date || getLocalDateString()}-${data.id || data.studentId}`,
        date: data.date || getLocalDateString(),
        studentId: data.id || data.studentId,
        classId: data.student?.classId || '',
        sectionId: data.student?.sectionId || '',
        status: data.status || 'present',
        markedBy: 'QR Scanner'
      },
      student: data.student,
      timestamp: data.timestamp || Date.now()
    };
    callback(normalized);
  };

  // 1. BroadcastChannel Listeners
  try {
    if (typeof BroadcastChannel !== 'undefined') {
      bcPrimary = new BroadcastChannel(BROADCAST_CHANNEL_NAME);
      bcPrimary.onmessage = (e: MessageEvent) => {
        handleIncomingData(e.data);
      };

      bcLegacy = new BroadcastChannel(LEGACY_BROADCAST_CHANNEL);
      bcLegacy.onmessage = (e: MessageEvent) => {
        handleIncomingData(e.data);
      };
    }
  } catch {
    bcPrimary = null;
    bcLegacy = null;
  }

  // 2. Storage Event Listener (cross-tab fallback)
  const handleStorage = (e: StorageEvent) => {
    if ((e.key === UNIFIED_ATTENDANCE_STORAGE_KEY || e.key === LOCAL_STORAGE_SYNC_KEY) && e.newValue) {
      try {
        const parsed = JSON.parse(e.newValue);
        if (parsed.latest) {
          handleIncomingData(parsed.latest);
        } else {
          handleIncomingData(parsed);
        }
      } catch {
        // ignore
      }
    }
  };

  // 3. Same-window CustomEvent Listeners
  const handleCustomEvent = (e: Event) => {
    const ce = e as CustomEvent<any>;
    if (ce.detail) {
      handleIncomingData(ce.detail);
    }
  };

  if (typeof window !== 'undefined') {
    window.addEventListener('storage', handleStorage);
    window.addEventListener(CUSTOM_EVENT_NAME, handleCustomEvent);
    window.addEventListener(LEGACY_CUSTOM_EVENT, handleCustomEvent);
  }

  return () => {
    if (bcPrimary) {
      try {
        bcPrimary.close();
      } catch {
        // ignore
      }
    }
    if (bcLegacy) {
      try {
        bcLegacy.close();
      } catch {
        // ignore
      }
    }
    if (typeof window !== 'undefined') {
      window.removeEventListener('storage', handleStorage);
      window.removeEventListener(CUSTOM_EVENT_NAME, handleCustomEvent);
      window.removeEventListener(LEGACY_CUSTOM_EVENT, handleCustomEvent);
    }
  };
}
