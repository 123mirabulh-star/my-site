import React, { useState, useEffect } from 'react';
import {
  X,
  Plus,
  Trash2,
  ChevronUp,
  ChevronDown,
  Calendar,
  Clock,
  Sparkles,
  Save,
  Layers,
  BookOpen,
  MapPin,
  AlertCircle,
  Check,
  Globe
} from 'lucide-react';
import { ExamRoutine, ExamRoutineItem, Examination, ClassLevel, Section, Subject } from '../../types';
import { AppDatabase, getAssignedSubjectsForClassGroup } from '../../services/storage';
import { useLanguage } from '../../context/LanguageContext';

interface ExamRoutineEditorModalProps {
  routine?: ExamRoutine | null;
  db: AppDatabase;
  onSave: (routineData: Partial<ExamRoutine>) => Promise<void>;
  onClose: () => void;
}

export const ExamRoutineEditorModal: React.FC<ExamRoutineEditorModalProps> = ({
  routine,
  db,
  onSave,
  onClose
}) => {
  const { language } = useLanguage();
  const currentSession = String(db.schoolSettings?.currentAcademicYear || '2026');

  // Step 1: Routine Master Info
  const [examName, setExamName] = useState(routine?.exam_name || routine?.examName || 'Half Yearly Examination');
  const [selectedExamId, setSelectedExamId] = useState('');
  const [className, setClassName] = useState(routine?.class_name || routine?.className || (db.classes?.[0]?.nameEn || 'Class Ten'));
  const [section, setSection] = useState(routine?.section || 'All Sections');
  const [session, setSession] = useState(routine?.session || currentSession);
  const [isPublished, setIsPublished] = useState(routine ? (routine.is_published ?? routine.isPublished ?? true) : true);

  // Step 2: Schedule Items
  const [items, setItems] = useState<ExamRoutineItem[]>(() => {
    if (routine && Array.isArray(routine.items) && routine.items.length > 0) {
      return [...routine.items].sort((a, b) => (a.sort_order ?? a.sortOrder ?? 0) - (b.sort_order ?? b.sortOrder ?? 0));
    }
    // Default initial blank row
    return [
      {
        id: `item-${Date.now()}-1`,
        subject_name: 'Bangla 1st Paper',
        exam_date: new Date().toISOString().slice(0, 10),
        exam_day: getDayOfWeekFromDate(new Date().toISOString().slice(0, 10)),
        start_time: '10:00 AM',
        end_time: '01:00 PM',
        room_number: 'Room 201',
        sort_order: 1
      }
    ];
  });

  const [isSaving, setIsSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Helper to calculate day of week
  function getDayOfWeekFromDate(dateStr: string): string {
    if (!dateStr) return '';
    try {
      const parts = dateStr.split('-');
      if (parts.length === 3) {
        const d = new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10));
        const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
        return days[d.getDay()] || '';
      }
    } catch {}
    return '';
  }

  // Handle Exam Dropdown Selection
  const handleSelectPredefinedExam = (eId: string) => {
    setSelectedExamId(eId);
    const found = (db.examinations || []).find(e => e.id === eId);
    if (found) {
      setExamName(found.name);
      if (found.academicYear) {
        setSession(found.academicYear);
      }
    }
  };

  // Find class record if matching
  const matchedClass = (db.classes || []).find(
    c => c.nameEn === className || c.id === className || c.nameBn === className
  );

  // Available sections for current class
  const classSections = (db.sections || []).filter(
    s => !matchedClass || s.classId === matchedClass.id
  );

  // Available subjects for current class
  const classSubjects = matchedClass
    ? getAssignedSubjectsForClassGroup(db, matchedClass.id, undefined, session)
    : db.subjects;

  // Auto-populate rows with subjects from the selected class
  const handleAutoPopulateSubjects = () => {
    if (!classSubjects || classSubjects.length === 0) {
      setErrorMsg('No assigned subjects found for this class in configuration.');
      return;
    }

    const startDate = items[0]?.exam_date || new Date().toISOString().slice(0, 10);
    const startObj = new Date(startDate);

    let currentDate = new Date(startObj);
    const newItems: ExamRoutineItem[] = classSubjects.map((sub, idx) => {
      // Skip Friday (typical weekend in Bangladesh) if desired
      if (idx > 0) {
        currentDate.setDate(currentDate.getDate() + 2); // default every 2 days
        if (currentDate.getDay() === 5) {
          // Friday: move to Saturday
          currentDate.setDate(currentDate.getDate() + 1);
        }
      }

      const dateStr = currentDate.toISOString().slice(0, 10);
      return {
        id: `item-gen-${Date.now()}-${idx}`,
        subject_name: sub.nameEn,
        exam_date: dateStr,
        exam_day: getDayOfWeekFromDate(dateStr),
        start_time: '10:00 AM',
        end_time: '01:00 PM',
        room_number: `Room ${101 + (idx % 4)}`,
        sort_order: idx + 1
      };
    });

    setItems(newItems);
    setErrorMsg(null);
  };

  // Add individual row
  const handleAddRow = () => {
    const lastItem = items[items.length - 1];
    let nextDate = new Date().toISOString().slice(0, 10);

    if (lastItem && lastItem.exam_date) {
      try {
        const d = new Date(lastItem.exam_date);
        d.setDate(d.getDate() + 2);
        if (d.getDay() === 5) d.setDate(d.getDate() + 1); // skip Friday
        nextDate = d.toISOString().slice(0, 10);
      } catch {}
    }

    const newItem: ExamRoutineItem = {
      id: `item-${Date.now()}-${items.length + 1}`,
      subject_name: '',
      exam_date: nextDate,
      exam_day: getDayOfWeekFromDate(nextDate),
      start_time: lastItem?.start_time || '10:00 AM',
      end_time: lastItem?.end_time || '01:00 PM',
      room_number: lastItem?.room_number || 'Room 101',
      sort_order: items.length + 1
    };

    setItems(prev => [...prev, newItem]);
  };

  // Remove row
  const handleDeleteRow = (index: number) => {
    setItems(prev => prev.filter((_, i) => i !== index));
  };

  // Move row up
  const handleMoveUp = (index: number) => {
    if (index === 0) return;
    setItems(prev => {
      const copy = [...prev];
      const temp = copy[index - 1];
      copy[index - 1] = copy[index];
      copy[index] = temp;
      return copy.map((it, idx) => ({ ...it, sort_order: idx + 1 }));
    });
  };

  // Move row down
  const handleMoveDown = (index: number) => {
    if (index === items.length - 1) return;
    setItems(prev => {
      const copy = [...prev];
      const temp = copy[index + 1];
      copy[index + 1] = copy[index];
      copy[index] = temp;
      return copy.map((it, idx) => ({ ...it, sort_order: idx + 1 }));
    });
  };

  // Update item field
  const handleUpdateItem = (index: number, field: keyof ExamRoutineItem, value: any) => {
    setItems(prev => {
      const copy = [...prev];
      const updated = { ...copy[index], [field]: value };
      // Auto populate day when date changes
      if (field === 'exam_date' || field === 'examDate') {
        updated.exam_day = getDayOfWeekFromDate(value);
        updated.examDay = updated.exam_day;
      }
      copy[index] = updated;
      return copy;
    });
  };

  // Save handler
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!examName.trim()) {
      setErrorMsg('Please specify an Examination Name (e.g. Half Yearly Examination).');
      return;
    }
    if (!className.trim()) {
      setErrorMsg('Please specify a Class Name.');
      return;
    }
    if (items.length === 0) {
      setErrorMsg('Please add at least one subject schedule row.');
      return;
    }

    // Verify all rows have subject name and date
    for (let i = 0; i < items.length; i++) {
      if (!items[i].subject_name.trim()) {
        setErrorMsg(`Row #${i + 1} has an empty Subject Name. Please fill or delete it.`);
        return;
      }
      if (!items[i].exam_date) {
        setErrorMsg(`Row #${i + 1} (${items[i].subject_name}) is missing an Exam Date.`);
        return;
      }
    }

    try {
      setIsSaving(true);
      setErrorMsg(null);

      const payload: Partial<ExamRoutine> = {
        id: routine?.id,
        exam_name: examName.trim(),
        examName: examName.trim(),
        class_name: className.trim(),
        className: className.trim(),
        section: section || 'All Sections',
        session: session || currentSession,
        is_published: isPublished,
        isPublished: isPublished,
        items: items.map((it, idx) => ({
          ...it,
          sort_order: idx + 1,
          sortOrder: idx + 1,
          subject_name: it.subject_name.trim(),
          subjectName: it.subject_name.trim(),
          exam_day: it.exam_day || getDayOfWeekFromDate(it.exam_date),
          examDay: it.exam_day || getDayOfWeekFromDate(it.exam_date)
        }))
      };

      await onSave(payload);
      onClose();
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to save examination routine.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/80 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-5xl max-h-[94vh] flex flex-col border border-slate-200 overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between border-b border-slate-800">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-blue-600 flex items-center justify-center text-white shadow-md">
              <Calendar className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-white">
                {routine ? 'Edit Examination Routine' : 'Create New Examination Routine'}
              </h2>
              <p className="text-xs text-slate-400">
                Step-by-step schedule editor with dynamic subjects, date auto-calculation, and 2-in-1 layout support
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-6">
          {errorMsg && (
            <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 rounded-xl text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* STEP 1: ROUTINE MASTER METADATA */}
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 sm:p-5">
            <div className="flex items-center justify-between mb-3 border-b border-slate-200 pb-2">
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <span className="w-5 h-5 rounded-full bg-blue-600 text-white text-xs flex items-center justify-center font-bold">1</span>
                Examination & Class Target
              </h3>
              <div className="flex items-center gap-2">
                <span className="text-xs text-slate-600 font-medium">Public Visibility:</span>
                <button
                  type="button"
                  onClick={() => setIsPublished(!isPublished)}
                  className={`px-3 py-1 rounded-full text-xs font-bold transition flex items-center gap-1.5 border ${
                    isPublished
                      ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                      : 'bg-amber-100 text-amber-800 border-amber-300'
                  }`}
                >
                  <Globe className="w-3.5 h-3.5" />
                  {isPublished ? 'Published (Visible to Students)' : 'Draft (Admin Only)'}
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {/* Exam Name */}
              <div className="lg:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Exam Name / Title *
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    required
                    value={examName}
                    onChange={(e) => setExamName(e.target.value)}
                    placeholder="e.g. Half Yearly Examination, Annual Examination"
                    className="flex-1 px-3 py-2 border border-slate-300 rounded-lg text-xs focus:ring-2 focus:ring-blue-500 focus:border-blue-500 bg-white"
                  />
                  {db.examinations && db.examinations.length > 0 && (
                    <select
                      value={selectedExamId}
                      onChange={(e) => handleSelectPredefinedExam(e.target.value)}
                      className="px-2 py-2 border border-slate-300 rounded-lg text-xs bg-slate-100 text-slate-700 max-w-[130px]"
                      title="Select from configured examinations"
                    >
                      <option value="">Quick Select...</option>
                      {db.examinations.map(ex => (
                        <option key={ex.id} value={ex.id}>{ex.name}</option>
                      ))}
                    </select>
                  )}
                </div>
              </div>

              {/* Class Name */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Target Class *
                </label>
                <select
                  value={className}
                  onChange={(e) => setClassName(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs focus:ring-2 focus:ring-blue-500 focus:border-blue-500 bg-white"
                >
                  {(db.classes || []).map(cls => (
                    <option key={cls.id} value={cls.nameEn}>{cls.nameEn}</option>
                  ))}
                  <option value="All Classes">All Classes</option>
                </select>
              </div>

              {/* Section (Optional) */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Section (Optional)
                </label>
                <select
                  value={section}
                  onChange={(e) => setSection(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs focus:ring-2 focus:ring-blue-500 focus:border-blue-500 bg-white"
                >
                  <option value="All Sections">All Sections</option>
                  {classSections.map(s => (
                    <option key={s.id} value={s.name}>{s.name}</option>
                  ))}
                </select>
              </div>

              {/* Session */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Academic Session *
                </label>
                <input
                  type="text"
                  required
                  value={session}
                  onChange={(e) => setSession(e.target.value)}
                  placeholder="2026"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs focus:ring-2 focus:ring-blue-500 focus:border-blue-500 bg-white font-mono"
                />
              </div>
            </div>
          </div>

          {/* STEP 2: DYNAMIC SUBJECT SCHEDULE ROWS */}
          <div>
            <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <span className="w-5 h-5 rounded-full bg-blue-600 text-white text-xs flex items-center justify-center font-bold">2</span>
                Exam Schedule & Subject Timetable ({items.length} Subjects)
              </h3>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleAutoPopulateSubjects}
                  className="px-3 py-1.5 bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition"
                  title="Automatically create rows from configured class subjects"
                >
                  <Sparkles className="w-3.5 h-3.5 text-blue-600" />
                  Auto-Populate Class Subjects
                </button>
                <button
                  type="button"
                  onClick={handleAddRow}
                  className="px-3.5 py-1.5 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 transition shadow-xs"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add Subject Row
                </button>
              </div>
            </div>

            {/* Timetable Rows Table */}
            <div className="border border-slate-200 rounded-xl overflow-hidden bg-white shadow-xs">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="bg-slate-100 text-slate-700 font-semibold border-b border-slate-200 text-[11px] uppercase">
                    <th className="py-2.5 px-3 w-12 text-center">#</th>
                    <th className="py-2.5 px-3 min-w-[200px]">Subject Name *</th>
                    <th className="py-2.5 px-3 w-36">Exam Date *</th>
                    <th className="py-2.5 px-3 w-32">Day of Week</th>
                    <th className="py-2.5 px-3 w-48">Time Slot</th>
                    <th className="py-2.5 px-3 w-32">Room / Hall</th>
                    <th className="py-2.5 px-3 w-24 text-center">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {items.map((item, idx) => (
                    <tr key={item.id || idx} className="hover:bg-slate-50/70 transition">
                      {/* Row number / Reorder controls */}
                      <td className="py-2 px-2 text-center">
                        <div className="flex items-center justify-center gap-0.5">
                          <span className="font-mono font-bold text-slate-500 text-xs w-4">
                            {idx + 1}
                          </span>
                          <div className="flex flex-col ml-1">
                            <button
                              type="button"
                              onClick={() => handleMoveUp(idx)}
                              disabled={idx === 0}
                              className="text-slate-400 hover:text-slate-700 disabled:opacity-20 p-0.5"
                              title="Move Row Up"
                            >
                              <ChevronUp className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleMoveDown(idx)}
                              disabled={idx === items.length - 1}
                              className="text-slate-400 hover:text-slate-700 disabled:opacity-20 p-0.5"
                              title="Move Row Down"
                            >
                              <ChevronDown className="w-3 h-3" />
                            </button>
                          </div>
                        </div>
                      </td>

                      {/* Subject Name Input / Quick Select */}
                      <td className="py-2 px-3">
                        <div className="space-y-1">
                          <input
                            type="text"
                            required
                            value={item.subject_name}
                            onChange={(e) => handleUpdateItem(idx, 'subject_name', e.target.value)}
                            placeholder="e.g. Bangla 1st Paper, Mathematics"
                            className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md text-xs font-semibold text-slate-900 focus:ring-1 focus:ring-blue-500"
                          />
                          {/* Quick suggestions from class subjects */}
                          {classSubjects.length > 0 && !item.subject_name && (
                            <div className="flex flex-wrap gap-1 mt-1">
                              {classSubjects.slice(0, 4).map(cs => (
                                <button
                                  key={cs.id}
                                  type="button"
                                  onClick={() => handleUpdateItem(idx, 'subject_name', cs.nameEn)}
                                  className="text-[10px] px-1.5 py-0.5 bg-slate-100 hover:bg-blue-50 hover:text-blue-700 rounded text-slate-600 transition"
                                >
                                  + {cs.nameEn}
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                      </td>

                      {/* Exam Date Picker */}
                      <td className="py-2 px-3">
                        <input
                          type="date"
                          required
                          value={item.exam_date}
                          onChange={(e) => handleUpdateItem(idx, 'exam_date', e.target.value)}
                          className="w-full px-2 py-1.5 border border-slate-300 rounded-md text-xs focus:ring-1 focus:ring-blue-500 font-mono text-slate-800"
                        />
                      </td>

                      {/* Day of Week (Auto-calculated) */}
                      <td className="py-2 px-3">
                        <input
                          type="text"
                          value={item.exam_day}
                          onChange={(e) => handleUpdateItem(idx, 'exam_day', e.target.value)}
                          placeholder="Monday"
                          className="w-full px-2 py-1.5 bg-slate-50 border border-slate-200 rounded-md text-xs text-slate-700 font-medium"
                        />
                      </td>

                      {/* Time Slot (Start Time - End Time) */}
                      <td className="py-2 px-3">
                        <div className="flex items-center gap-1.5">
                          <input
                            type="text"
                            value={item.start_time}
                            onChange={(e) => handleUpdateItem(idx, 'start_time', e.target.value)}
                            placeholder="10:00 AM"
                            className="w-20 px-1.5 py-1.5 border border-slate-300 rounded-md text-xs text-center font-mono"
                          />
                          <span className="text-slate-400 font-bold">-</span>
                          <input
                            type="text"
                            value={item.end_time}
                            onChange={(e) => handleUpdateItem(idx, 'end_time', e.target.value)}
                            placeholder="01:00 PM"
                            className="w-20 px-1.5 py-1.5 border border-slate-300 rounded-md text-xs text-center font-mono"
                          />
                        </div>
                      </td>

                      {/* Room / Hall (Optional) */}
                      <td className="py-2 px-3">
                        <input
                          type="text"
                          value={item.room_number || ''}
                          onChange={(e) => handleUpdateItem(idx, 'room_number', e.target.value)}
                          placeholder="Room 101"
                          className="w-full px-2 py-1.5 border border-slate-300 rounded-md text-xs text-slate-700"
                        />
                      </td>

                      {/* Delete Action */}
                      <td className="py-2 px-3 text-center">
                        <button
                          type="button"
                          onClick={() => handleDeleteRow(idx)}
                          className="p-1.5 text-rose-500 hover:text-rose-700 hover:bg-rose-50 rounded-md transition"
                          title="Delete Subject Row"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="mt-3 flex justify-between items-center text-xs text-slate-500">
              <span>Tip: You can reorder rows with the arrows and change dates anytime.</span>
              <button
                type="button"
                onClick={handleAddRow}
                className="text-blue-600 hover:text-blue-800 font-semibold flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Another Row
              </button>
            </div>
          </div>

          {/* Modal Footer Controls */}
          <div className="pt-4 border-t border-slate-200 flex items-center justify-between">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 border border-slate-300 text-slate-700 hover:bg-slate-100 rounded-lg text-xs font-semibold transition"
            >
              Cancel
            </button>

            <div className="flex items-center gap-3">
              <button
                type="submit"
                disabled={isSaving}
                className="px-6 py-2.5 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white rounded-lg text-xs font-bold shadow-md transition flex items-center gap-2"
              >
                <Save className="w-4 h-4" />
                {isSaving ? 'Saving Updates...' : (routine ? 'Update Routine' : 'Create Routine')}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
