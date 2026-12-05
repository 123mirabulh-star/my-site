import React, { useState } from 'react';
import {
  Boxes,
  Plus,
  Edit2,
  Trash2,
  Users,
  CheckCircle2,
  AlertTriangle,
  X,
  Check,
  GraduationCap,
  Sparkles,
  Layers,
  BookOpen,
  Calendar,
  Filter,
  Search,
  ShieldCheck,
  ArrowRight
} from 'lucide-react';
import { AcademicGroup, ClassLevel, Student } from '../types';
import { AppDatabase, logAuditAction, classSupportsGroups, getGroupsForClass } from '../services/storage';

interface GroupSettingsViewProps {
  db: AppDatabase;
  onUpdateDb: (updated: AppDatabase) => void;
}

export const GroupSettingsView: React.FC<GroupSettingsViewProps> = ({
  db,
  onUpdateDb
}) => {
  const groups: AcademicGroup[] = db.groups || [];
  const [activeTab, setActiveTab] = useState<'groups' | 'classes' | 'student_assignment'>('groups');
  const [bannerMsg, setBannerMsg] = useState('');

  // Modals state
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [editingGroup, setEditingGroup] = useState<AcademicGroup | null>(null);
  const [groupForm, setGroupForm] = useState<{
    name: string;
    code: string;
    description: string;
    active: boolean;
    assignedClassIds: string[];
  }>({
    name: '',
    code: '',
    description: '',
    active: true,
    assignedClassIds: []
  });
  const [formError, setFormError] = useState('');

  // Deletion modal state (Requirement 5)
  const [deleteTarget, setDeleteTarget] = useState<AcademicGroup | null>(null);
  const [reassignGroupId, setReassignGroupId] = useState<string>('');
  const [deleteActionChoice, setDeleteActionChoice] = useState<'reassign' | 'unassign'>('unassign');

  // Student Group Assignment tab filters
  const [assignClassId, setAssignClassId] = useState<string>(
    db.classes.find(c => classSupportsGroups(c))?.id || db.classes[0]?.id || ''
  );
  const [assignShift, setAssignShift] = useState<string>('all');
  const [assignSession, setAssignSession] = useState<string>(
    db.schoolSettings.currentAcademicYear || db.academicYears[0]?.year || '2026'
  );
  const [assignSectionId, setAssignSectionId] = useState<string>('all');
  const [studentSearchTerm, setStudentSearchTerm] = useState<string>('');

  const showBanner = (msg: string) => {
    setBannerMsg(msg);
    setTimeout(() => setBannerMsg(''), 4500);
  };

  const handleOpenAdd = () => {
    setEditingGroup(null);
    const supportedClasses = db.classes.filter(c => classSupportsGroups(c)).map(c => c.id);
    setGroupForm({
      name: '',
      code: '',
      description: '',
      active: true,
      assignedClassIds: supportedClasses
    });
    setFormError('');
    setIsAddModalOpen(true);
  };

  const handleOpenEdit = (grp: AcademicGroup) => {
    setEditingGroup(grp);
    const assigned = Array.isArray(grp.assignedClassIds) && grp.assignedClassIds.length > 0
      ? grp.assignedClassIds
      : db.classes.filter(c => classSupportsGroups(c)).map(c => c.id);

    setGroupForm({
      name: grp.name,
      code: grp.code || '',
      description: grp.description || '',
      active: grp.active,
      assignedClassIds: assigned
    });
    setFormError('');
    setIsAddModalOpen(true);
  };

  const handleSaveGroup = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = groupForm.name.trim();

    if (!trimmedName) {
      setFormError('Group name is required.');
      return;
    }

    // Validate duplicate name (case-insensitive)
    const isDuplicate = groups.some(
      g => g.name.toLowerCase() === trimmedName.toLowerCase() && (!editingGroup || g.id !== editingGroup.id)
    );

    if (isDuplicate) {
      setFormError(`A group with the name "${trimmedName}" already exists. Please choose a unique name.`);
      return;
    }

    let updatedGroups: AcademicGroup[] = [...groups];
    let updatedStudents = [...db.students];

    if (editingGroup) {
      const oldName = editingGroup.name;
      updatedGroups = updatedGroups.map(g =>
        g.id === editingGroup.id
          ? {
              ...g,
              name: trimmedName,
              code: groupForm.code.trim().toUpperCase() || undefined,
              description: groupForm.description.trim() || undefined,
              active: groupForm.active,
              assignedClassIds: groupForm.assignedClassIds
            }
          : g
      );

      // If group name changed, cascade update to existing assigned students safely
      if (oldName !== trimmedName) {
        updatedStudents = updatedStudents.map(s =>
          s.group === oldName ? { ...s, group: trimmedName } : s
        );
      }
    } else {
      const newGroup: AcademicGroup = {
        id: `grp-${Date.now()}`,
        name: trimmedName,
        code: groupForm.code.trim().toUpperCase() || trimmedName.substring(0, 3).toUpperCase(),
        description: groupForm.description.trim() || undefined,
        active: groupForm.active,
        assignedClassIds: groupForm.assignedClassIds
      };
      updatedGroups.push(newGroup);
    }

    let updatedDb: AppDatabase = {
      ...db,
      groups: updatedGroups,
      students: updatedStudents
    };

    updatedDb = logAuditAction(
      updatedDb,
      editingGroup ? 'UPDATE_GROUP' : 'ADD_GROUP',
      `${editingGroup ? 'Updated' : 'Added'} academic group "${trimmedName}" with ${groupForm.assignedClassIds.length} assigned classes`
    );

    onUpdateDb(updatedDb);
    setIsAddModalOpen(false);
    setEditingGroup(null);
    showBanner(`Group "${trimmedName}" saved successfully.`);
  };

  // Safe Group Deletion Handler (Requirement 5)
  const handleOpenDelete = (grp: AcademicGroup) => {
    setDeleteTarget(grp);
    const otherGroups = groups.filter(g => g.id !== grp.id && g.active);
    setReassignGroupId(otherGroups[0]?.id || '');
    setDeleteActionChoice(otherGroups.length > 0 ? 'reassign' : 'unassign');
  };

  const handleExecuteDelete = () => {
    if (!deleteTarget) return;
    const target = deleteTarget;
    const assignedStudents = db.students.filter(s => s.group === target.name);
    const referencedMarks = db.marks.filter(m => m.group === target.name);

    let updatedStudents = [...db.students];
    let updatedMarks = [...db.marks];
    let actionSummary = '';

    if (deleteActionChoice === 'reassign' && reassignGroupId) {
      const targetReplacementGroup = groups.find(g => g.id === reassignGroupId);
      if (!targetReplacementGroup) {
        alert('Invalid replacement group selected.');
        return;
      }
      const newGroupName = targetReplacementGroup.name;

      // Reassign students
      updatedStudents = updatedStudents.map(s =>
        s.group === target.name ? { ...s, group: newGroupName } : s
      );

      // Reassign draft marks
      updatedMarks = updatedMarks.map(m =>
        m.group === target.name ? { ...m, group: newGroupName } : m
      );

      actionSummary = `Reassigned ${assignedStudents.length} students from "${target.name}" to "${newGroupName}".`;
    } else {
      // Safe unassign: clear group property without corrupting records
      updatedStudents = updatedStudents.map(s =>
        s.group === target.name ? { ...s, group: undefined } : s
      );
      actionSummary = `Safely unassigned group tag from ${assignedStudents.length} students without record loss.`;
    }

    // Remove group from database
    const updatedGroups = groups.filter(g => g.id !== target.id);

    let updatedDb: AppDatabase = {
      ...db,
      groups: updatedGroups,
      students: updatedStudents,
      marks: updatedMarks
    };

    updatedDb = logAuditAction(
      updatedDb,
      'DELETE_GROUP',
      `Deleted academic group "${target.name}". ${actionSummary}`
    );

    onUpdateDb(updatedDb);
    setDeleteTarget(null);
    showBanner(`Academic group "${target.name}" deleted successfully. Database updated.`);
  };

  // Toggle Class Group Support
  const handleToggleClassGroupSupport = (cls: ClassLevel) => {
    const currentEnabled = classSupportsGroups(cls);
    const updatedClasses = db.classes.map(c =>
      c.id === cls.id ? { ...c, hasGroups: !currentEnabled } : c
    );

    let updatedDb: AppDatabase = {
      ...db,
      classes: updatedClasses
    };

    updatedDb = logAuditAction(
      updatedDb,
      'TOGGLE_CLASS_GROUPS',
      `${!currentEnabled ? 'Enabled' : 'Disabled'} academic group assignment for ${cls.nameEn}`
    );

    onUpdateDb(updatedDb);
    showBanner(`Group stream assignment ${!currentEnabled ? 'enabled' : 'disabled'} for ${cls.nameEn}.`);
  };

  // Toggle single class assignment on group
  const handleToggleGroupClassAssignment = (groupId: string, classId: string) => {
    const targetGrp = groups.find(g => g.id === groupId);
    if (!targetGrp) return;

    let currentList = targetGrp.assignedClassIds;
    if (!Array.isArray(currentList) || currentList.length === 0) {
      currentList = db.classes.filter(c => classSupportsGroups(c)).map(c => c.id);
    }

    const hasClass = currentList.includes(classId);
    const updatedList = hasClass
      ? currentList.filter(id => id !== classId)
      : [...currentList, classId];

    const updatedGroups = groups.map(g =>
      g.id === groupId ? { ...g, assignedClassIds: updatedList } : g
    );

    const clsName = db.classes.find(c => c.id === classId)?.nameEn || classId;
    let updatedDb: AppDatabase = { ...db, groups: updatedGroups };
    updatedDb = logAuditAction(
      updatedDb,
      'UPDATE_GROUP_CLASS_ASSIGNMENT',
      `${hasClass ? 'Unassigned' : 'Assigned'} group "${targetGrp.name}" for class "${clsName}"`
    );

    onUpdateDb(updatedDb);
    showBanner(`Group "${targetGrp.name}" ${hasClass ? 'unassigned from' : 'assigned to'} ${clsName}.`);
  };

  // Change individual student group
  const handleChangeStudentGroup = (studentId: string, newGroup: string) => {
    const student = db.students.find(s => s.id === studentId);
    if (!student) return;

    const previousGroup = student.group || 'None';
    const updatedStudents = db.students.map(s =>
      s.id === studentId ? { ...s, group: newGroup === 'none' ? undefined : newGroup } : s
    );

    let updatedDb: AppDatabase = { ...db, students: updatedStudents };
    updatedDb = logAuditAction(
      updatedDb,
      'UPDATE_STUDENT_GROUP',
      `Changed group for ${student.nameEn} (#${student.rollNo}): from "${previousGroup}" to "${newGroup === 'none' ? 'None' : newGroup}"`
    );

    onUpdateDb(updatedDb);
    showBanner(`Group updated to "${newGroup === 'none' ? 'None' : newGroup}" for ${student.nameEn}.`);
  };

  // Student Group Assignment Tab filtered students
  const targetAssignmentClass = db.classes.find(c => c.id === assignClassId) || db.classes[0];
  const validGroupsForClass = getGroupsForClass(targetAssignmentClass, db.groups);

  const assignmentStudents = db.students.filter(s => {
    if (s.status !== 'active') return false;
    if (assignSession !== 'all' && s.academicYear !== assignSession) return false;
    if (assignClassId && s.classId !== assignClassId) return false;
    if (assignShift !== 'all' && s.shift && s.shift !== assignShift) return false;
    if (assignSectionId !== 'all' && s.sectionId !== assignSectionId) return false;
    if (studentSearchTerm.trim()) {
      const q = studentSearchTerm.trim().toLowerCase();
      const matchName = s.nameEn.toLowerCase().includes(q);
      const matchRoll = String(s.rollNo).includes(q);
      const matchId = s.studentId.toLowerCase().includes(q);
      if (!matchName && !matchRoll && !matchId) return false;
    }
    return true;
  });

  // Group metrics
  const assignedStudentsTotal = db.students.filter(s => s.group && s.status === 'active').length;
  const classesWithGroupsCount = db.classes.filter(c => classSupportsGroups(c)).length;

  return (
    <div className="space-y-5 text-xs">
      {/* Top Header Card */}
      <div className="bg-white p-5 rounded-2xl border border-gray-200 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <div className="w-10 h-10 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center font-bold">
              <Boxes className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-gray-900">
                Group Assignment Settings & Academic Streams
              </h3>
              <p className="text-xs text-gray-500 mt-0.5">
                Dynamic management of academic groups (Science, Humanities, Business Studies, etc.) for secondary and college classes.
              </p>
            </div>
          </div>
        </div>

        <button
          onClick={handleOpenAdd}
          className="bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs px-4 py-2 rounded-lg flex items-center gap-1.5 shadow-xs cursor-pointer transition-colors"
        >
          <Plus className="w-4 h-4" />
          <span>Add New Group</span>
        </button>
      </div>

      {/* Metrics Row */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="bg-white p-3.5 rounded-xl border border-gray-200 shadow-2xs">
          <span className="text-[11px] font-semibold text-gray-500 block">Total Groups</span>
          <span className="text-lg font-bold text-gray-900 mt-1 block">{groups.length}</span>
          <span className="text-[10px] text-gray-400">Configured in system</span>
        </div>
        <div className="bg-white p-3.5 rounded-xl border border-gray-200 shadow-2xs">
          <span className="text-[11px] font-semibold text-gray-500 block">Active Groups</span>
          <span className="text-lg font-bold text-emerald-600 mt-1 block">
            {groups.filter(g => g.active).length}
          </span>
          <span className="text-[10px] text-gray-400">Available for selection</span>
        </div>
        <div className="bg-white p-3.5 rounded-xl border border-gray-200 shadow-2xs">
          <span className="text-[11px] font-semibold text-gray-500 block">Assigned Students</span>
          <span className="text-lg font-bold text-purple-600 mt-1 block">
            {assignedStudentsTotal}
          </span>
          <span className="text-[10px] text-gray-400">In Science/Humanities/Business</span>
        </div>
        <div className="bg-white p-3.5 rounded-xl border border-gray-200 shadow-2xs">
          <span className="text-[11px] font-semibold text-gray-500 block">Classes with Groups</span>
          <span className="text-lg font-bold text-blue-600 mt-1 block">
            {classesWithGroupsCount}
          </span>
          <span className="text-[10px] text-gray-400">Nine, Ten & College levels</span>
        </div>
      </div>

      {/* Navigation Tabs Bar */}
      <div className="flex flex-wrap items-center gap-2 border-b border-gray-200 pb-1">
        <button
          onClick={() => setActiveTab('groups')}
          className={`flex items-center gap-2 px-4 py-2 text-xs font-bold rounded-lg cursor-pointer transition-colors ${
            activeTab === 'groups'
              ? 'bg-blue-600 text-white shadow-xs'
              : 'text-gray-600 hover:bg-gray-100'
          }`}
        >
          <Boxes className="w-4 h-4" />
          <span>Academic Groups ({groups.length})</span>
        </button>

        <button
          onClick={() => setActiveTab('classes')}
          className={`flex items-center gap-2 px-4 py-2 text-xs font-bold rounded-lg cursor-pointer transition-colors ${
            activeTab === 'classes'
              ? 'bg-blue-600 text-white shadow-xs'
              : 'text-gray-600 hover:bg-gray-100'
          }`}
        >
          <Layers className="w-4 h-4" />
          <span>Class Group Support & Assignment Matrix ({db.classes.length})</span>
        </button>

        <button
          onClick={() => setActiveTab('student_assignment')}
          className={`flex items-center gap-2 px-4 py-2 text-xs font-bold rounded-lg cursor-pointer transition-colors ${
            activeTab === 'student_assignment'
              ? 'bg-blue-600 text-white shadow-xs'
              : 'text-gray-600 hover:bg-gray-100'
          }`}
        >
          <Users className="w-4 h-4" />
          <span>Student Group Assignment Tool</span>
        </button>
      </div>

      {/* Banner */}
      {bannerMsg && (
        <div className="bg-emerald-50 border border-emerald-300 text-emerald-800 text-xs font-semibold p-3 rounded-xl flex items-center justify-between shadow-2xs">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{bannerMsg}</span>
          </div>
          <button onClick={() => setBannerMsg('')} className="text-emerald-700 hover:text-emerald-900 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* TAB 1: ACADEMIC GROUPS LIST */}
      {activeTab === 'groups' && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {groups.map(grp => {
            const studentCount = db.students.filter(
              s => s.group === grp.name && s.status === 'active'
            ).length;

            const assignedClasses = db.classes.filter(c => {
              if (Array.isArray(grp.assignedClassIds) && grp.assignedClassIds.length > 0) {
                return grp.assignedClassIds.includes(c.id);
              }
              return classSupportsGroups(c);
            });

            return (
              <div
                key={grp.id}
                className="bg-white rounded-2xl border border-gray-200 p-5 shadow-2xs flex flex-col justify-between space-y-4 hover:border-blue-300 transition-colors"
              >
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between">
                    <div>
                      <div className="flex items-center gap-2">
                        <h4 className="text-sm font-bold text-gray-900">{grp.name}</h4>
                        {grp.code && (
                          <span className="text-[10px] font-mono font-bold bg-blue-50 text-blue-700 border border-blue-200 px-1.5 py-0.5 rounded">
                            {grp.code}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-gray-500 mt-1 line-clamp-2">
                        {grp.description || 'No description provided.'}
                      </p>
                    </div>

                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                        grp.active
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          : 'bg-gray-100 text-gray-600 border border-gray-200'
                      }`}
                    >
                      {grp.active ? 'Active' : 'Inactive'}
                    </span>
                  </div>

                  <div className="bg-gray-50 p-2.5 rounded-xl border border-gray-100 flex items-center justify-between text-xs">
                    <span className="text-gray-600 flex items-center gap-1.5">
                      <Users className="w-3.5 h-3.5 text-gray-400" />
                      Enrolled Students:
                    </span>
                    <strong className="text-blue-900 font-bold">{studentCount} Students</strong>
                  </div>

                  {/* Assigned Classes Tags */}
                  <div>
                    <span className="text-[10px] font-bold text-gray-500 uppercase tracking-wider block mb-1">
                      Assigned To Classes ({assignedClasses.length}):
                    </span>
                    <div className="flex flex-wrap gap-1">
                      {assignedClasses.length > 0 ? (
                        assignedClasses.map(c => (
                          <span key={c.id} className="bg-purple-50 text-purple-700 border border-purple-200 px-1.5 py-0.5 rounded text-[10px] font-semibold">
                            {c.nameEn}
                          </span>
                        ))
                      ) : (
                        <span className="text-[11px] text-gray-400 italic">No classes assigned yet</span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between pt-3 border-t border-gray-100">
                  <button
                    onClick={() => handleOpenEdit(grp)}
                    className="text-blue-600 hover:text-blue-800 font-semibold flex items-center gap-1 cursor-pointer"
                  >
                    <Edit2 className="w-3.5 h-3.5" />
                    <span>Edit Group</span>
                  </button>

                  <button
                    onClick={() => handleOpenDelete(grp)}
                    className="text-red-600 hover:text-red-800 font-semibold flex items-center gap-1 cursor-pointer"
                    title="Safely delete group with assignment handling"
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

      {/* TAB 2: CLASS GROUP SUPPORT MATRIX */}
      {activeTab === 'classes' && (
        <div className="bg-white rounded-2xl border border-gray-200 shadow-2xs overflow-hidden">
          <div className="p-4 bg-gray-50/70 border-b border-gray-200 flex items-center justify-between">
            <div>
              <h4 className="font-bold text-gray-900 text-sm">Class & Level Group Support & Assignment Matrix</h4>
              <p className="text-xs text-gray-500 mt-0.5">
                Enable or disable stream assignment (Science, Humanities, Business Studies) and assign specific groups to classes. Supports Class 9, 10, Intermediate 1st Year, and Intermediate 2nd Year.
              </p>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead>
                <tr className="bg-gray-50 text-[11px] font-bold text-gray-500 uppercase tracking-wider border-b border-gray-200">
                  <th className="px-4 py-3">Class Name</th>
                  <th className="px-4 py-3">Numeric Level</th>
                  <th className="px-4 py-3">Enrolled Students</th>
                  <th className="px-4 py-3 text-center">Group Stream Status</th>
                  <th className="px-4 py-3">Assigned Groups</th>
                  <th className="px-4 py-3 text-right">Support Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {db.classes.map(cls => {
                  const isEnabled = classSupportsGroups(cls);
                  const enrolled = db.students.filter(s => s.classId === cls.id && s.status === 'active').length;
                  const withGroup = db.students.filter(s => s.classId === cls.id && s.group && s.status === 'active').length;
                  const groupsForThisClass = getGroupsForClass(cls, db.groups);

                  return (
                    <tr key={cls.id} className="hover:bg-blue-50/30 transition-colors">
                      <td className="px-4 py-3 font-bold text-gray-900">
                        {cls.nameEn}
                      </td>
                      <td className="px-4 py-3 text-gray-600 font-mono">
                        {cls.numericValue !== undefined ? cls.numericValue : '—'}
                      </td>
                      <td className="px-4 py-3">
                        <span className="text-gray-800 font-semibold">{enrolled} Students</span>
                        {isEnabled && withGroup > 0 && (
                          <span className="text-purple-700 font-bold ml-1.5">({withGroup} grouped)</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-center">
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                            isEnabled
                              ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                              : 'bg-gray-100 text-gray-600 border border-gray-200'
                          }`}
                        >
                          {isEnabled ? (
                            <>
                              <Check className="w-3 h-3 text-emerald-600" />
                              <span>Groups Enabled</span>
                            </>
                          ) : (
                            <span>Standard / General (No Groups)</span>
                          )}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        {isEnabled ? (
                          <div className="flex flex-wrap gap-1.5 items-center">
                            {groups.map(grp => {
                              const isAssigned = (Array.isArray(grp.assignedClassIds) && grp.assignedClassIds.length > 0)
                                ? grp.assignedClassIds.includes(cls.id)
                                : true;

                              return (
                                <button
                                  key={grp.id}
                                  onClick={() => handleToggleGroupClassAssignment(grp.id, cls.id)}
                                  className={`px-2 py-0.5 rounded text-[10px] font-bold cursor-pointer transition-colors border ${
                                    isAssigned
                                      ? 'bg-purple-100 text-purple-800 border-purple-300 hover:bg-purple-200'
                                      : 'bg-gray-50 text-gray-400 border-gray-200 line-through hover:text-gray-600'
                                  }`}
                                  title={isAssigned ? 'Click to unassign group' : 'Click to assign group to this class'}
                                >
                                  {grp.name}
                                </button>
                              );
                            })}
                          </div>
                        ) : (
                          <span className="text-gray-400 text-[11px] italic">Not Applicable for this level</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          onClick={() => handleToggleClassGroupSupport(cls)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                            isEnabled
                              ? 'bg-gray-100 hover:bg-gray-200 text-gray-700 border border-gray-300'
                              : 'bg-purple-600 hover:bg-purple-500 text-white shadow-xs'
                          }`}
                        >
                          {isEnabled ? 'Disable Groups' : 'Enable Groups'}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: STUDENT GROUP ASSIGNMENT TOOL */}
      {activeTab === 'student_assignment' && (
        <div className="space-y-4">
          <div className="bg-white p-4 rounded-xl border border-gray-200 shadow-2xs space-y-3">
            <div className="flex items-center justify-between border-b pb-2">
              <h4 className="font-bold text-gray-900 text-sm flex items-center gap-2">
                <Filter className="w-4 h-4 text-blue-600" />
                <span>Filter Students for Group Stream Assignment</span>
              </h4>
              <span className="text-[11px] text-gray-500 font-semibold">
                Found <strong className="text-blue-900">{assignmentStudents.length}</strong> students
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
              <div>
                <label className="block font-bold text-gray-700 mb-1">Class</label>
                <select
                  value={assignClassId}
                  onChange={e => {
                    setAssignClassId(e.target.value);
                    setAssignSectionId('all');
                  }}
                  className="w-full bg-gray-50 border border-gray-300 rounded-lg p-2 font-bold"
                >
                  {db.classes.map(c => (
                    <option key={c.id} value={c.id}>
                      {c.nameEn} {classSupportsGroups(c) ? '(Groups Supported)' : ''}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-bold text-gray-700 mb-1">Academic Session</label>
                <select
                  value={assignSession}
                  onChange={e => setAssignSession(e.target.value)}
                  className="w-full bg-white border border-amber-300 rounded-lg p-2 font-extrabold text-amber-950"
                >
                  <option value="all">All Sessions</option>
                  {db.academicYears.map(ay => (
                    <option key={ay.id} value={ay.year}>
                      Session {ay.year}{ay.isCurrent ? ' (Current)' : ''}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-bold text-gray-700 mb-1">Shift</label>
                <select
                  value={assignShift}
                  onChange={e => setAssignShift(e.target.value)}
                  className="w-full bg-gray-50 border border-gray-300 rounded-lg p-2 font-bold"
                >
                  <option value="all">All Shifts</option>
                  {db.shifts.map(sh => (
                    <option key={sh.id} value={sh.name}>
                      {sh.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-bold text-gray-700 mb-1">Section</label>
                <select
                  value={assignSectionId}
                  onChange={e => setAssignSectionId(e.target.value)}
                  className="w-full bg-gray-50 border border-gray-300 rounded-lg p-2 font-bold"
                >
                  <option value="all">All Sections</option>
                  {db.sections.filter(s => s.classId === assignClassId).map(s => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="relative">
              <Search className="w-4 h-4 absolute left-3 top-2.5 text-gray-400" />
              <input
                type="text"
                placeholder="Search student name, roll number, or ID..."
                value={studentSearchTerm}
                onChange={e => setStudentSearchTerm(e.target.value)}
                className="w-full pl-9 pr-4 py-2 bg-gray-50 border border-gray-200 rounded-lg text-xs"
              />
            </div>
          </div>

          {/* Student Table with Group Selection */}
          <div className="bg-white rounded-2xl border border-gray-200 shadow-2xs overflow-hidden">
            {assignmentStudents.length === 0 ? (
              <div className="p-8 text-center text-gray-500">
                No students found matching current filters.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left">
                  <thead>
                    <tr className="bg-gray-50 text-[11px] font-bold text-gray-500 uppercase tracking-wider border-b border-gray-200">
                      <th className="px-4 py-3 text-center">Roll</th>
                      <th className="px-4 py-3">Student Name</th>
                      <th className="px-4 py-3">Student ID</th>
                      <th className="px-4 py-3 text-center">Session</th>
                      <th className="px-4 py-3 text-center">Shift</th>
                      <th className="px-4 py-3">Current Group</th>
                      <th className="px-4 py-3 text-right">Assign New Group</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {assignmentStudents.map(student => (
                      <tr key={student.id} className="hover:bg-blue-50/30">
                        <td className="px-4 py-3 text-center font-bold font-mono">#{student.rollNo}</td>
                        <td className="px-4 py-3 font-bold text-gray-900">{student.nameEn}</td>
                        <td className="px-4 py-3 font-mono text-[11px] text-gray-500">{student.studentId}</td>
                        <td className="px-4 py-3 text-center">
                          <span className="bg-amber-50 text-amber-900 border border-amber-300 px-2 py-0.5 rounded font-extrabold text-[11px]">
                            {student.academicYear}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-center text-gray-600">{student.shift || 'Morning'}</td>
                        <td className="px-4 py-3">
                          {student.group ? (
                            <span className="bg-purple-100 text-purple-800 border border-purple-200 px-2 py-0.5 rounded font-bold text-[11px]">
                              {student.group}
                            </span>
                          ) : (
                            <span className="text-gray-400 italic">None</span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <select
                            value={student.group || 'none'}
                            onChange={e => handleChangeStudentGroup(student.id, e.target.value)}
                            className="bg-white border border-gray-300 rounded-lg p-1.5 font-bold text-blue-900 text-xs focus:ring-2 focus:ring-blue-500"
                          >
                            <option value="none">-- Unassigned / None --</option>
                            {validGroupsForClass.map(grp => (
                              <option key={grp.id} value={grp.name}>
                                {grp.name} ({grp.code || 'STREAM'})
                              </option>
                            ))}
                          </select>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* MODAL: ADD / EDIT ACADEMIC GROUP */}
      {isAddModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-gray-200 space-y-4 animate-in fade-in duration-200">
            <div className="flex items-center justify-between border-b pb-3">
              <div className="flex items-center gap-2">
                <Boxes className="w-5 h-5 text-blue-600" />
                <h4 className="text-sm font-bold text-gray-900">
                  {editingGroup ? 'Edit Academic Group' : 'Add New Academic Group'}
                </h4>
              </div>
              <button
                onClick={() => {
                  setIsAddModalOpen(false);
                  setEditingGroup(null);
                }}
                className="text-gray-400 hover:text-gray-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {formError && (
              <div className="bg-red-50 border border-red-200 text-red-700 p-2.5 rounded-xl text-xs flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{formError}</span>
              </div>
            )}

            <form onSubmit={handleSaveGroup} className="space-y-3.5">
              <div>
                <label className="block text-gray-700 font-bold mb-1">
                  Group Name (English) <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Science, Humanities, Business Studies"
                  value={groupForm.name}
                  onChange={e => {
                    setGroupForm(prev => ({ ...prev, name: e.target.value }));
                    setFormError('');
                  }}
                  className="w-full bg-gray-50 border border-gray-300 rounded-lg p-2.5 text-xs text-gray-900 focus:bg-white focus:border-blue-500 focus:outline-hidden"
                />
              </div>

              <div>
                <label className="block text-gray-700 font-bold mb-1">
                  Group Code / Abbreviation
                </label>
                <input
                  type="text"
                  placeholder="e.g. SCI, HUM, BUS"
                  value={groupForm.code}
                  onChange={e => setGroupForm(prev => ({ ...prev, code: e.target.value }))}
                  className="w-full bg-gray-50 border border-gray-300 rounded-lg p-2.5 text-xs text-gray-900 focus:bg-white uppercase font-mono"
                />
              </div>

              <div>
                <label className="block text-gray-700 font-bold mb-1">
                  Description / Subject Focus
                </label>
                <textarea
                  rows={2}
                  placeholder="e.g. Physics, Chemistry, Higher Math, Biology"
                  value={groupForm.description}
                  onChange={e => setGroupForm(prev => ({ ...prev, description: e.target.value }))}
                  className="w-full bg-gray-50 border border-gray-300 rounded-lg p-2.5 text-xs text-gray-900 focus:bg-white"
                />
              </div>

              {/* Class Assignment Checkboxes (Requirement 5) */}
              <div>
                <label className="block text-gray-700 font-bold mb-1.5 flex items-center justify-between">
                  <span>Assign Group to Classes *</span>
                  <span className="text-[10px] text-blue-600 font-semibold">
                    {groupForm.assignedClassIds.length} classes selected
                  </span>
                </label>
                <div className="grid grid-cols-2 gap-2 max-h-36 overflow-y-auto p-2 bg-gray-50 border border-gray-200 rounded-lg">
                  {db.classes.map(cls => {
                    const isChecked = groupForm.assignedClassIds.includes(cls.id);
                    return (
                      <label key={cls.id} className="flex items-center gap-2 text-[11px] font-semibold text-gray-800 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={e => {
                            if (e.target.checked) {
                              setGroupForm(prev => ({
                                ...prev,
                                assignedClassIds: [...prev.assignedClassIds, cls.id]
                              }));
                            } else {
                              setGroupForm(prev => ({
                                ...prev,
                                assignedClassIds: prev.assignedClassIds.filter(id => id !== cls.id)
                              }));
                            }
                          }}
                          className="rounded text-blue-600 w-3.5 h-3.5"
                        />
                        <span>{cls.nameEn}</span>
                      </label>
                    );
                  })}
                </div>
                <p className="text-[10px] text-gray-500 mt-1">
                  Groups will only appear in admission, student information, marks entry, and public website search for the assigned classes.
                </p>
              </div>

              <div className="flex items-center gap-2 pt-1">
                <input
                  type="checkbox"
                  id="grpActive"
                  checked={groupForm.active}
                  onChange={e => setGroupForm(prev => ({ ...prev, active: e.target.checked }))}
                  className="rounded text-blue-600 w-4 h-4"
                />
                <label htmlFor="grpActive" className="text-gray-800 font-semibold cursor-pointer">
                  Active (available for student admission, edit & marks entry)
                </label>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t">
                <button
                  type="button"
                  onClick={() => {
                    setIsAddModalOpen(false);
                    setEditingGroup(null);
                  }}
                  className="px-4 py-2 border rounded-lg text-gray-700 font-bold hover:bg-gray-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-blue-600 hover:bg-blue-500 text-white font-bold rounded-lg shadow-xs cursor-pointer"
                >
                  {editingGroup ? 'Save Changes' : 'Create Group'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* CONFIRMATION MODAL: SAFE GROUP DELETION (Requirement 5) */}
      {deleteTarget && (() => {
        const assignedStudents = db.students.filter(s => s.group === deleteTarget.name && s.status === 'active');
        const referencedMarks = db.marks.filter(m => m.group === deleteTarget.name);
        const otherGroups = groups.filter(g => g.id !== deleteTarget.id && g.active);

        return (
          <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-gray-200 space-y-4 animate-in fade-in duration-200">
              <div className="flex items-center justify-between border-b pb-3">
                <div className="flex items-center gap-2 text-red-600 font-bold text-sm">
                  <AlertTriangle className="w-5 h-5" />
                  <span>Confirm Academic Group Deletion</span>
                </div>
                <button
                  onClick={() => setDeleteTarget(null)}
                  className="text-gray-400 hover:text-gray-700 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="p-3.5 bg-red-50 border border-red-200 rounded-xl space-y-2 text-red-950 text-xs">
                <p className="font-bold text-sm">
                  Are you sure you want to delete the "{deleteTarget.name}" group?
                </p>
                <p className="text-red-800">
                  This action removes the group from the system configuration. Enrolled student records, historical marks, and academic files are protected from data corruption.
                </p>
              </div>

              {/* Status Report on Students and Marks */}
              <div className="bg-gray-50 p-3.5 rounded-xl border border-gray-200 space-y-2">
                <div className="font-bold text-gray-800 flex items-center justify-between text-xs">
                  <span>Referenced Records Analysis:</span>
                  <span className="font-mono text-purple-700 font-bold">{assignedStudents.length} Students &bull; {referencedMarks.length} Marks</span>
                </div>
                <p className="text-[11px] text-gray-600">
                  {assignedStudents.length > 0
                    ? `There are currently ${assignedStudents.length} active students assigned to "${deleteTarget.name}". Choose how to handle their group assignment below:`
                    : `No active students are currently assigned to "${deleteTarget.name}". Deletion is completely safe.`}
                </p>

                {assignedStudents.length > 0 && otherGroups.length > 0 && (
                  <div className="space-y-2.5 pt-2">
                    <label className="flex items-start gap-2 text-xs font-semibold text-gray-800 cursor-pointer">
                      <input
                        type="radio"
                        name="deleteAction"
                        checked={deleteActionChoice === 'reassign'}
                        onChange={() => setDeleteActionChoice('reassign')}
                        className="mt-0.5 text-blue-600"
                      />
                      <div>
                        <span>Reassign all {assignedStudents.length} students to another group:</span>
                        {deleteActionChoice === 'reassign' && (
                          <select
                            value={reassignGroupId}
                            onChange={e => setReassignGroupId(e.target.value)}
                            className="mt-1.5 w-full bg-white border border-gray-300 rounded-lg p-2 font-bold text-blue-900"
                          >
                            {otherGroups.map(g => (
                              <option key={g.id} value={g.id}>
                                Transfer to {g.name} ({g.code || 'STREAM'})
                              </option>
                            ))}
                          </select>
                        )}
                      </div>
                    </label>

                    <label className="flex items-start gap-2 text-xs font-semibold text-gray-800 cursor-pointer">
                      <input
                        type="radio"
                        name="deleteAction"
                        checked={deleteActionChoice === 'unassign'}
                        onChange={() => setDeleteActionChoice('unassign')}
                        className="mt-0.5 text-blue-600"
                      />
                      <div>
                        <span>Safely unassign group from students without deleting their profiles or marks (Group tag set to empty).</span>
                      </div>
                    </label>
                  </div>
                )}
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t">
                <button
                  type="button"
                  onClick={() => setDeleteTarget(null)}
                  className="px-4 py-2 border rounded-lg text-gray-700 font-bold hover:bg-gray-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleExecuteDelete}
                  className="px-5 py-2 bg-red-600 hover:bg-red-700 text-white font-bold rounded-lg shadow-xs cursor-pointer flex items-center gap-1.5"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>
                    {deleteActionChoice === 'reassign' && assignedStudents.length > 0
                      ? 'Reassign Students & Delete Group'
                      : 'Confirm & Delete Group'}
                  </span>
                </button>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
};
