import React, { useState, useEffect, useMemo } from 'react';
import {
  Calendar,
  Plus,
  Printer,
  Scissors,
  Search,
  Filter,
  CheckCircle2,
  Clock,
  Layers,
  Building,
  Edit,
  Trash2,
  Copy,
  Globe,
  Eye,
  EyeOff,
  Sparkles,
  BookOpen,
  ArrowRight,
  AlertCircle,
  FileText
} from 'lucide-react';
import { ExamRoutine, ExamRoutineItem } from '../types';
import { AppDatabase, logAuditAction } from '../services/storage';
import { useLanguage } from '../context/LanguageContext';
import { formatNumber } from '../services/i18n';
import { ExamRoutinePrintModal } from './exam-routine/ExamRoutinePrintModal';
import { ExamRoutineEditorModal } from './exam-routine/ExamRoutineEditorModal';

interface ExamRoutineViewProps {
  db: AppDatabase;
  onUpdateDb: (updated: AppDatabase) => void;
}

export const ExamRoutineView: React.FC<ExamRoutineViewProps> = ({ db, onUpdateDb }) => {
  const { language } = useLanguage();
  const currentSession = String(db.schoolSettings?.currentAcademicYear || '2026');

  // State
  const [routines, setRoutines] = useState<ExamRoutine[]>(() => {
    return Array.isArray(db.examRoutines) ? db.examRoutines : [];
  });
  const [selectedSession, setSelectedSession] = useState<string>(currentSession);
  const [selectedClass, setSelectedClass] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'published' | 'draft'>('all');
  const [searchTerm, setSearchTerm] = useState('');

  // Modals
  const [activePrintRoutine, setActivePrintRoutine] = useState<ExamRoutine | null>(null);
  const [activeEditorRoutine, setActiveEditorRoutine] = useState<ExamRoutine | null | undefined>(undefined);
  // undefined = closed, null = new routine, ExamRoutine = editing existing
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [toastMessage, setToastMessage] = useState<{ text: string; type: 'success' | 'error' } | null>(null);

  const showToast = (text: string, type: 'success' | 'error' = 'success') => {
    setToastMessage({ text, type });
    setTimeout(() => setToastMessage(null), 3500);
  };

  // Fetch routines from Flask / Express backend API on mount
  useEffect(() => {
    let isMounted = true;
    setIsLoading(true);

    fetch('/api/exam-routines')
      .then(res => res.json())
      .then(data => {
        if (isMounted && data && data.success && Array.isArray(data.routines)) {
          setRoutines(data.routines);
          // Also sync to parent database state if different
          if (JSON.stringify(data.routines) !== JSON.stringify(db.examRoutines)) {
            onUpdateDb({
              ...db,
              examRoutines: data.routines
            });
          }
        }
      })
      .catch(err => {
        console.warn('Could not fetch exam routines from API, using local state:', err);
      })
      .finally(() => {
        if (isMounted) setIsLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, []);

  // Available sessions extracted from existing routines & academic years
  const availableSessions = useMemo(() => {
    const s = new Set<string>();
    s.add(currentSession);
    (db.academicYears || []).forEach(y => s.add(y.year));
    routines.forEach(r => {
      if (r.session) s.add(String(r.session));
    });
    return Array.from(s).sort().reverse();
  }, [routines, db.academicYears, currentSession]);

  // Filtered routines
  const filteredRoutines = useMemo(() => {
    return routines.filter(r => {
      // Session filter
      if (selectedSession !== 'all' && String(r.session) !== selectedSession) {
        return false;
      }
      // Class filter
      if (selectedClass !== 'all') {
        const cName = r.class_name || r.className || '';
        if (cName !== selectedClass) return false;
      }
      // Status filter
      const isPub = r.is_published ?? r.isPublished ?? true;
      if (statusFilter === 'published' && !isPub) return false;
      if (statusFilter === 'draft' && isPub) return false;

      // Search filter
      if (searchTerm.trim()) {
        const query = searchTerm.toLowerCase();
        const eName = (r.exam_name || r.examName || '').toLowerCase();
        const cName = (r.class_name || r.className || '').toLowerCase();
        const sec = (r.section || '').toLowerCase();
        const hasSub = (r.items || []).some(it =>
          (it.subject_name || it.subjectName || '').toLowerCase().includes(query)
        );
        if (!eName.includes(query) && !cName.includes(query) && !sec.includes(query) && !hasSub) {
          return false;
        }
      }

      return true;
    });
  }, [routines, selectedSession, selectedClass, statusFilter, searchTerm]);

  // Statistics
  const totalRoutines = routines.length;
  const publishedCount = routines.filter(r => (r.is_published ?? r.isPublished ?? true)).length;
  const totalScheduledPapers = routines.reduce((acc, r) => acc + (r.items?.length || 0), 0);

  // Toggle publish handler
  const handleTogglePublish = async (routineId: string, currentStatus: boolean) => {
    const nextStatus = !currentStatus;
    try {
      // Optimistic update
      const updatedList = routines.map(r => {
        if (r.id === routineId) {
          return { ...r, is_published: nextStatus, isPublished: nextStatus };
        }
        return r;
      });
      setRoutines(updatedList);
      onUpdateDb({ ...db, examRoutines: updatedList });

      const res = await fetch(`/api/exam-routines/${routineId}/publish`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ is_published: nextStatus })
      });
      const data = await res.json();
      if (data && data.success) {
        showToast(
          nextStatus
            ? 'Routine published successfully! Students can now view and download it.'
            : 'Routine unpublished and reverted to Draft mode.'
        );
      }
    } catch (err: any) {
      showToast('Failed to update publication status: ' + err.message, 'error');
    }
  };

  // Save (Create or Update) handler
  const handleSaveRoutine = async (routineData: Partial<ExamRoutine>) => {
    const isEdit = Boolean(routineData.id);
    const url = isEdit ? `/api/exam-routines/${routineData.id}` : '/api/exam-routines';
    const method = isEdit ? 'PUT' : 'POST';

    const res = await fetch(url, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(routineData)
    });
    const result = await res.json();

    if (!res.ok || !result.success) {
      throw new Error(result.error || 'Failed to save exam routine to backend database.');
    }

    const savedRoutine: ExamRoutine = result.routine || (routineData as ExamRoutine);

    let updatedList: ExamRoutine[];
    if (isEdit) {
      updatedList = routines.map(r => (r.id === savedRoutine.id ? savedRoutine : r));
    } else {
      updatedList = [savedRoutine, ...routines];
    }

    setRoutines(updatedList);
    const updatedDb = { ...db, examRoutines: updatedList };
    const loggedDb = logAuditAction(
      updatedDb,
      isEdit ? 'EXAM_ROUTINE_UPDATED' : 'EXAM_ROUTINE_CREATED',
      `${isEdit ? 'Updated' : 'Created'} examination routine for "${savedRoutine.exam_name || savedRoutine.examName}" (${savedRoutine.class_name || savedRoutine.className}) - ${savedRoutine.session}`
    );
    onUpdateDb(loggedDb);
    showToast(isEdit ? 'Routine updated and rescheduled successfully!' : 'New examination routine created successfully!');
  };

  // Delete handler
  const handleDeleteRoutine = async (routineId: string) => {
    try {
      const res = await fetch(`/api/exam-routines/${routineId}`, { method: 'DELETE' });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to delete routine');
      }

      const updatedList = routines.filter(r => r.id !== routineId);
      setRoutines(updatedList);
      const updatedDb = { ...db, examRoutines: updatedList };
      const loggedDb = logAuditAction(
        updatedDb,
        'EXAM_ROUTINE_DELETED',
        `Deleted examination routine (ID: ${routineId}) and cascaded schedule items.`
      );
      onUpdateDb(loggedDb);
      setDeleteConfirmId(null);
      showToast('Examination routine deleted successfully.');
    } catch (err: any) {
      showToast('Error deleting routine: ' + err.message, 'error');
    }
  };

  // Duplicate / Clone routine
  const handleDuplicateRoutine = (routine: ExamRoutine) => {
    const clone: ExamRoutine = {
      ...routine,
      id: `routine-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      exam_name: `${routine.exam_name || routine.examName} (Copy)`,
      examName: `${routine.exam_name || routine.examName} (Copy)`,
      is_published: false,
      isPublished: false,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
      items: (routine.items || []).map((it, idx) => ({
        ...it,
        id: `item-clone-${Date.now()}-${idx}`
      }))
    };
    setActiveEditorRoutine(clone);
  };

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto space-y-6">
      {/* Toast Notification */}
      {toastMessage && (
        <div
          className={`fixed bottom-5 right-5 z-50 px-4 py-3 rounded-xl shadow-xl border text-xs font-semibold flex items-center gap-2.5 transition transform translate-y-0 ${
            toastMessage.type === 'success'
              ? 'bg-slate-900 text-white border-slate-700'
              : 'bg-rose-900 text-white border-rose-700'
          }`}
        >
          {toastMessage.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
          )}
          <span>{toastMessage.text}</span>
        </div>
      )}

      {/* Top Banner / Heading */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-6 rounded-2xl shadow-xs border border-slate-200">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-blue-600 to-indigo-700 flex items-center justify-center text-white shadow-md shrink-0">
            <Calendar className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
                Exam Routine & Schedule Management
              </h1>
              <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-blue-100 text-blue-800 border border-blue-200">
                2-in-1 Dual Print
              </span>
            </div>
            <p className="text-xs sm:text-sm text-slate-500 mt-1">
              Design, reschedule, publish, and print institutional examination timetables with cutting guides.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            onClick={() => setActiveEditorRoutine(null)}
            className="px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-xl shadow-md transition flex items-center gap-2 hover:scale-[1.02] active:scale-95"
          >
            <Plus className="w-4 h-4" />
            Create Exam Routine
          </button>
        </div>
      </div>

      {/* Overview Stat Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between text-slate-500 mb-1">
            <span className="text-xs font-medium">Total Routines</span>
            <Calendar className="w-4 h-4 text-blue-500" />
          </div>
          <p className="text-2xl font-black text-slate-900">
            {formatNumber(totalRoutines, language)}
          </p>
          <span className="text-[11px] text-slate-400">Class & Term Schedules</span>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between text-slate-500 mb-1">
            <span className="text-xs font-medium">Published (Live)</span>
            <Globe className="w-4 h-4 text-emerald-500" />
          </div>
          <p className="text-2xl font-black text-emerald-600">
            {formatNumber(publishedCount, language)}
          </p>
          <span className="text-[11px] text-emerald-700/80">Visible on student portal</span>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between text-slate-500 mb-1">
            <span className="text-xs font-medium">Scheduled Papers</span>
            <BookOpen className="w-4 h-4 text-purple-500" />
          </div>
          <p className="text-2xl font-black text-slate-900">
            {formatNumber(totalScheduledPapers, language)}
          </p>
          <span className="text-[11px] text-slate-400">Subject Exam Slots</span>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between text-slate-500 mb-1">
            <span className="text-xs font-medium">Current Session</span>
            <Clock className="w-4 h-4 text-amber-500" />
          </div>
          <p className="text-2xl font-black text-slate-900 font-mono">
            {formatNumber(currentSession, language)}
          </p>
          <span className="text-[11px] text-slate-400">Active Academic Session</span>
        </div>
      </div>

      {/* Filters & Control Bar */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 flex-1 min-w-[280px]">
          {/* Search */}
          <div className="relative flex-1 min-w-[200px] max-w-md">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search by exam name, class, subject..."
              className="w-full pl-9 pr-3 py-1.5 border border-slate-300 rounded-lg text-xs focus:ring-2 focus:ring-blue-500 bg-slate-50 focus:bg-white"
            />
          </div>

          {/* Session Filter */}
          <div className="flex items-center gap-1.5 text-xs text-slate-600">
            <span className="font-semibold">Session:</span>
            <select
              value={selectedSession}
              onChange={(e) => setSelectedSession(e.target.value)}
              className="px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs bg-white text-slate-800 font-medium"
            >
              <option value="all">All Sessions</option>
              {availableSessions.map(sess => (
                <option key={sess} value={sess}>{sess}</option>
              ))}
            </select>
          </div>

          {/* Class Filter */}
          <div className="flex items-center gap-1.5 text-xs text-slate-600">
            <span className="font-semibold">Class:</span>
            <select
              value={selectedClass}
              onChange={(e) => setSelectedClass(e.target.value)}
              className="px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs bg-white text-slate-800 font-medium"
            >
              <option value="all">All Classes</option>
              {(db.classes || []).map(cls => (
                <option key={cls.id} value={cls.nameEn}>{cls.nameEn}</option>
              ))}
            </select>
          </div>

          {/* Status Filter */}
          <div className="flex items-center gap-1.5 text-xs text-slate-600">
            <span className="font-semibold">Status:</span>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as any)}
              className="px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs bg-white text-slate-800 font-medium"
            >
              <option value="all">All Status</option>
              <option value="published">Published Only</option>
              <option value="draft">Draft Only</option>
            </select>
          </div>
        </div>

        <div className="text-xs text-slate-500 font-medium">
          Showing <strong>{formatNumber(filteredRoutines.length, language)}</strong> of {formatNumber(routines.length, language)} routines
        </div>
      </div>

      {/* Routine Cards Grid */}
      {filteredRoutines.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center shadow-xs">
          <div className="w-16 h-16 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center mx-auto mb-3">
            <Calendar className="w-8 h-8" />
          </div>
          <h3 className="text-base font-bold text-slate-800">No Examination Routines Found</h3>
          <p className="text-xs text-slate-500 max-w-md mx-auto mt-1 mb-5">
            {searchTerm || selectedClass !== 'all' || statusFilter !== 'all'
              ? 'No routines match your current search and filter criteria. Try resetting filters.'
              : 'Start by creating your first institutional examination routine with subjects, dates, times, and print layouts.'}
          </p>
          <button
            onClick={() => setActiveEditorRoutine(null)}
            className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold shadow-md inline-flex items-center gap-2"
          >
            <Plus className="w-4 h-4" />
            Create Exam Routine
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {filteredRoutines.map((routine) => {
            const isPub = routine.is_published ?? routine.isPublished ?? true;
            const itemsCount = routine.items?.length || 0;
            const sortedItems = [...(routine.items || [])].sort((a, b) => {
              const orderA = a.sort_order ?? a.sortOrder ?? 0;
              const orderB = b.sort_order ?? b.sortOrder ?? 0;
              if (orderA !== orderB) return orderA - orderB;
              return (a.exam_date || a.examDate || '').localeCompare(b.exam_date || b.examDate || '');
            });

            const firstDate = sortedItems[0]?.exam_date || sortedItems[0]?.examDate;
            const lastDate = sortedItems[sortedItems.length - 1]?.exam_date || sortedItems[sortedItems.length - 1]?.examDate;

            return (
              <div
                key={routine.id}
                className="bg-white rounded-2xl border border-slate-200 shadow-xs hover:shadow-md transition flex flex-col overflow-hidden"
              >
                {/* Routine Card Header */}
                <div className="p-5 border-b border-slate-100 flex items-start justify-between gap-3 bg-gradient-to-r from-slate-50 to-white">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap mb-1.5">
                      <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-blue-100 text-blue-800 border border-blue-200">
                        {routine.class_name || routine.className}
                      </span>
                      {routine.section && routine.section !== 'All Sections' && (
                        <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">
                          {routine.section}
                        </span>
                      )}
                      <span className="text-[11px] font-mono font-medium px-2 py-0.5 rounded-full bg-gray-100 text-gray-700">
                        Session: {routine.session}
                      </span>
                    </div>

                    <h2 className="text-base font-extrabold text-slate-900 tracking-tight">
                      {routine.exam_name || routine.examName}
                    </h2>

                    {firstDate && (
                      <p className="text-xs text-slate-500 flex items-center gap-1.5 mt-1">
                        <Clock className="w-3.5 h-3.5 text-slate-400" />
                        <span>Schedule: <strong>{firstDate}</strong> {lastDate && lastDate !== firstDate ? `to ${lastDate}` : ''}</span>
                      </p>
                    )}
                  </div>

                  {/* Publish Status Toggle */}
                  <div className="shrink-0">
                    <button
                      type="button"
                      onClick={() => handleTogglePublish(routine.id, isPub)}
                      className={`px-2.5 py-1 rounded-full text-xs font-bold transition flex items-center gap-1.5 border shadow-2xs ${
                        isPub
                          ? 'bg-emerald-50 text-emerald-800 border-emerald-300 hover:bg-emerald-100'
                          : 'bg-amber-50 text-amber-800 border-amber-300 hover:bg-amber-100'
                      }`}
                      title={isPub ? 'Click to unpublish (hide from students)' : 'Click to publish (show to students)'}
                    >
                      {isPub ? (
                        <>
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                          <span>Published</span>
                        </>
                      ) : (
                        <>
                          <EyeOff className="w-3.5 h-3.5 text-amber-600" />
                          <span>Draft (Hidden)</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>

                {/* Subject Schedule Preview Table */}
                <div className="p-4 flex-1">
                  <div className="flex items-center justify-between mb-2 text-xs">
                    <span className="font-semibold text-slate-700">
                      Subject Timetable ({itemsCount} papers scheduled)
                    </span>
                    <span className="text-slate-400 text-[11px]">
                      Room / Hall assigned
                    </span>
                  </div>

                  <div className="bg-slate-50 border border-slate-200 rounded-xl overflow-hidden text-xs">
                    <div className="max-h-48 overflow-y-auto divide-y divide-slate-200">
                      {sortedItems.slice(0, 5).map((item, idx) => (
                        <div key={item.id || idx} className="p-2.5 flex items-center justify-between gap-2 hover:bg-white transition">
                          <div className="flex items-center gap-2 overflow-hidden">
                            <span className="w-5 h-5 rounded-full bg-slate-200 text-slate-700 flex items-center justify-center font-bold text-[10px] shrink-0 font-mono">
                              {idx + 1}
                            </span>
                            <div className="truncate">
                              <p className="font-bold text-slate-900 truncate">
                                {item.subject_name || item.subjectName}
                              </p>
                              <p className="text-[10px] text-slate-500">
                                {item.exam_date || item.examDate} ({item.exam_day || item.examDay || '—'})
                              </p>
                            </div>
                          </div>
                          <div className="text-right shrink-0 text-[11px]">
                            <p className="font-mono font-medium text-slate-700">
                              {item.start_time || item.startTime || '10:00 AM'} - {item.end_time || item.endTime || '01:00 PM'}
                            </p>
                            <span className="text-[10px] text-slate-500">
                              {item.room_number || item.roomNumber || 'Room Assigned'}
                            </span>
                          </div>
                        </div>
                      ))}
                      {itemsCount > 5 && (
                        <div className="p-2 text-center text-xs text-blue-600 bg-blue-50/50 font-medium">
                          + {itemsCount - 5} more subjects scheduled
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                {/* Card Actions Bottom Bar */}
                <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-between gap-2">
                  {/* Primary Print / PDF Button */}
                  <button
                    onClick={() => setActivePrintRoutine(routine)}
                    className="px-3.5 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-bold shadow-xs transition flex items-center gap-1.5"
                    title="Open Print & PDF preview with Dual 2-in-1 layout and cutting line"
                  >
                    <Scissors className="w-3.5 h-3.5 text-amber-300" />
                    <span>Print 2-in-1 Routine</span>
                  </button>

                  <div className="flex items-center gap-1">
                    {/* Edit */}
                    <button
                      onClick={() => setActiveEditorRoutine(routine)}
                      className="p-1.5 text-slate-600 hover:text-blue-700 hover:bg-blue-50 rounded-lg transition"
                      title="Edit & Reschedule Routine"
                    >
                      <Edit className="w-4 h-4" />
                    </button>

                    {/* Duplicate */}
                    <button
                      onClick={() => handleDuplicateRoutine(routine)}
                      className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-slate-200 rounded-lg transition"
                      title="Duplicate Routine for another Class"
                    >
                      <Copy className="w-4 h-4" />
                    </button>

                    {/* Delete */}
                    <button
                      onClick={() => setDeleteConfirmId(routine.id)}
                      className="p-1.5 text-rose-500 hover:text-rose-700 hover:bg-rose-50 rounded-lg transition"
                      title="Delete Routine"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteConfirmId && (
        <div className="fixed inset-0 z-50 bg-slate-900/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl p-6 max-w-md w-full shadow-2xl border border-slate-200 text-center">
            <div className="w-12 h-12 rounded-full bg-rose-100 text-rose-600 flex items-center justify-center mx-auto mb-3">
              <Trash2 className="w-6 h-6" />
            </div>
            <h3 className="text-base font-bold text-slate-900">Delete Examination Routine?</h3>
            <p className="text-xs text-slate-500 mt-1 mb-5">
              This action will permanently delete this routine and all related subject schedule items from SQLite database.
            </p>
            <div className="flex items-center justify-center gap-3">
              <button
                onClick={() => setDeleteConfirmId(null)}
                className="px-4 py-2 border border-slate-300 text-slate-700 hover:bg-slate-50 rounded-xl text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                onClick={() => handleDeleteRoutine(deleteConfirmId)}
                className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold shadow-md"
              >
                Yes, Delete Routine
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Print Preview Modal */}
      {activePrintRoutine && (
        <ExamRoutinePrintModal
          routine={activePrintRoutine}
          schoolSettings={db.schoolSettings}
          onClose={() => setActivePrintRoutine(null)}
        />
      )}

      {/* Editor Modal */}
      {activeEditorRoutine !== undefined && (
        <ExamRoutineEditorModal
          routine={activeEditorRoutine}
          db={db}
          onSave={handleSaveRoutine}
          onClose={() => setActiveEditorRoutine(undefined)}
        />
      )}
    </div>
  );
};
