import React, { useState, useEffect } from 'react';
import {
  Briefcase,
  Users,
  Search,
  CheckCircle2,
  XCircle,
  Clock,
  Eye,
  FileCheck2,
  Printer,
  Download,
  AlertCircle,
  ToggleLeft,
  ToggleRight,
  ShieldAlert,
  ChevronDown,
  RefreshCw,
  Plus,
  Filter,
  Check,
  X,
  Calendar,
  MapPin,
  FileSpreadsheet
} from 'lucide-react';
import { AppDatabase, logAuditAction, saveDatabase } from '../../services/storage';
import { JobApplication, JobAdmitCard, JobCircular, RecruitmentSettings, DEFAULT_EXAM_INSTRUCTIONS } from '../../types/recruitment';

interface AdminRecruitmentViewProps {
  db: AppDatabase;
  onUpdateDb: (updated: AppDatabase) => void;
  onNavigateToPublicApply?: () => void;
  onNavigateToPublicAdmit?: () => void;
}

export const AdminRecruitmentView: React.FC<AdminRecruitmentViewProps> = ({
  db,
  onUpdateDb,
  onNavigateToPublicApply,
  onNavigateToPublicAdmit
}) => {
  const [applications, setApplications] = useState<JobApplication[]>(db.jobApplications || []);
  const [admitCards, setAdmitCards] = useState<JobAdmitCard[]>(db.jobAdmitCards || []);
  const [isLoading, setIsLoading] = useState<boolean>(false);

  // Filters & Search
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [postFilter, setPostFilter] = useState<string>('all');
  const [publishFilter, setPublishFilter] = useState<string>('all');

  // Modals
  const [viewingApp, setViewingApp] = useState<JobApplication | null>(null);
  const [admitModalApp, setAdmitModalApp] = useState<JobApplication | null>(null);

  // Admit Card Form State
  const [examRollNo, setExamRollNo] = useState<string>('');
  const [examDate, setExamDate] = useState<string>('');
  const [examTime, setExamTime] = useState<string>('10:00 AM - 12:00 PM');
  const [examCenter, setExamCenter] = useState<string>('Main Academic Building, Examination Hall');
  const [instructions, setInstructions] = useState<string>(DEFAULT_EXAM_INSTRUCTIONS);
  const [isPublishedDirectly, setIsPublishedDirectly] = useState<boolean>(true);

  // Master Website Visibility & Publication Settings
  const [isCircularActive, setIsCircularActive] = useState<boolean>(
    Boolean(db.recruitmentSettings?.isCircularActive)
  );
  const [isAdmitCardPublished, setIsAdmitCardPublished] = useState<boolean>(
    Boolean(db.recruitmentSettings?.isAdmitCardPublished)
  );
  const [circulars, setCirculars] = useState<JobCircular[]>(db.jobCirculars || []);
  const [isUpdatingSettings, setIsUpdatingSettings] = useState<boolean>(false);
  const [isCircularModalOpen, setIsCircularModalOpen] = useState<boolean>(false);
  const [newCircularTitle, setNewCircularTitle] = useState<string>('Staff & Faculty Recruitment Notice 2026');
  const [newCircularPosts, setNewCircularPosts] = useState<string>('Assistant Teacher (English), Assistant Teacher (Math), Junior Accountant, Office Assistant');
  const [newCircularDeadline, setNewCircularDeadline] = useState<string>('2026-12-31');

  // Toast notifications
  const [successToast, setSuccessToast] = useState<string>('');
  const [errorToast, setErrorToast] = useState<string>('');

  // Fetch applications & publication settings from server
  const fetchAllDataFromServer = () => {
    setIsLoading(true);
    // 1. Applications & Admit Cards
    fetch('/api/recruitment/applications')
      .then(r => r.json())
      .then(data => {
        if (data.success) {
          setApplications(data.applications || []);
          setAdmitCards(data.admitCards || []);
          onUpdateDb({
            ...db,
            jobApplications: data.applications || [],
            jobAdmitCards: data.admitCards || []
          });
        }
      })
      .catch(() => {});

    // 2. Publication Settings & Status
    fetch('/api/recruitment/status')
      .then(r => r.json())
      .then(data => {
        if (data.success) {
          setIsCircularActive(Boolean(data.settings?.isCircularActive));
          setIsAdmitCardPublished(Boolean(data.settings?.isAdmitCardPublished));
          setCirculars(data.circulars || []);
          onUpdateDb({
            ...db,
            recruitmentSettings: data.settings,
            jobCirculars: data.circulars || []
          });
        }
      })
      .catch(() => {})
      .finally(() => setIsLoading(false));
  };

  useEffect(() => {
    fetchAllDataFromServer();
  }, []);

  // 1. Toggle Job Circular Active (Publish on Website vs Draft/Inactive)
  const handleToggleCircularActive = async () => {
    setIsUpdatingSettings(true);
    const nextVal = !isCircularActive;
    try {
      const res = await fetch('/api/recruitment/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isCircularActive: nextVal })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setIsCircularActive(nextVal);
        setSuccessToast(
          nextVal
            ? 'Job Circulars are now ACTIVE: "Careers" link is now visible on the public website!'
            : 'Job Circulars are now DRAFT / INACTIVE: "Careers" link is completely hidden from visitors.'
        );
        onUpdateDb({
          ...db,
          recruitmentSettings: {
            ...db.recruitmentSettings,
            isCircularActive: nextVal,
            isAdmitCardPublished
          }
        });
        window.dispatchEvent(new Event('storage'));
        setTimeout(() => setSuccessToast(''), 4000);
      } else {
        setErrorToast(data.error || 'Failed to update circular publication status.');
        setTimeout(() => setErrorToast(''), 4000);
      }
    } catch (err: any) {
      setErrorToast(err.message);
      setTimeout(() => setErrorToast(''), 4000);
    } finally {
      setIsUpdatingSettings(false);
    }
  };

  // 2. Toggle Admit Cards Published (Published vs Hidden)
  const handleToggleAdmitCardsPublished = async () => {
    setIsUpdatingSettings(true);
    const nextVal = !isAdmitCardPublished;
    try {
      const res = await fetch('/api/recruitment/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isAdmitCardPublished: nextVal })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setIsAdmitCardPublished(nextVal);
        setSuccessToast(
          nextVal
            ? 'Admit Cards are now PUBLISHED: "Admit Card" link is visible on the website for candidate download!'
            : 'Admit Cards are now HIDDEN from the public website.'
        );
        onUpdateDb({
          ...db,
          recruitmentSettings: {
            ...db.recruitmentSettings,
            isCircularActive,
            isAdmitCardPublished: nextVal
          }
        });
        window.dispatchEvent(new Event('storage'));
        setTimeout(() => setSuccessToast(''), 4000);
      } else {
        setErrorToast(data.error || 'Failed to update admit card publication status.');
        setTimeout(() => setErrorToast(''), 4000);
      }
    } catch (err: any) {
      setErrorToast(err.message);
      setTimeout(() => setErrorToast(''), 4000);
    } finally {
      setIsUpdatingSettings(false);
    }
  };

  // 3. Save or Create New Circular
  const handleCreateCircular = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCircularTitle.trim()) {
      setErrorToast('Please enter circular title.');
      return;
    }
    const postsArray = newCircularPosts.split(',').map(p => p.trim()).filter(Boolean);
    try {
      const res = await fetch('/api/recruitment/circulars', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: newCircularTitle.trim(),
          postNames: postsArray,
          deadlineDate: newCircularDeadline,
          status: 'active'
        })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setSuccessToast(`Circular "${newCircularTitle}" created and activated!`);
        setIsCircularModalOpen(false);
        fetchAllDataFromServer();
        setTimeout(() => setSuccessToast(''), 4000);
      } else {
        setErrorToast(data.error || 'Failed to save circular.');
      }
    } catch (err: any) {
      setErrorToast(err.message);
    }
  };

  // Open Admit Card Configuration Modal
  const handleOpenAdmitModal = (app: JobApplication) => {
    setAdmitModalApp(app);
    // Find existing admit card if any
    const existing = admitCards.find(c => c.applicantId === app.id || c.trackingId === app.trackingId);
    if (existing) {
      setExamRollNo(existing.examRollNo);
      setExamDate(existing.examDate);
      setExamTime(existing.examTime);
      setExamCenter(existing.examCenter);
      setInstructions(existing.instructions || DEFAULT_EXAM_INSTRUCTIONS);
      setIsPublishedDirectly(existing.isPublished);
    } else {
      // Auto increment Roll Number: e.g. ROLL-2026-1001
      const year = new Date().getFullYear();
      const nextRoll = 1000 + admitCards.length + 1;
      setExamRollNo(`ROLL-${year}-${nextRoll}`);
      // Default to 14 days from now
      const defaultDate = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
      setExamDate(defaultDate);
      setExamTime('10:00 AM - 12:00 PM');
      setExamCenter('Main Academic Building, Room 204');
      setInstructions(DEFAULT_EXAM_INSTRUCTIONS);
      setIsPublishedDirectly(true);
    }
  };

  // Save / Generate Admit Card
  const handleSaveAdmitCard = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!admitModalApp) return;

    try {
      const response = await fetch('/api/recruitment/admit-card/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          applicantId: admitModalApp.id,
          trackingId: admitModalApp.trackingId,
          examRollNo: examRollNo.trim(),
          examDate: examDate.trim(),
          examTime: examTime.trim(),
          examCenter: examCenter.trim(),
          instructions: instructions.trim(),
          isPublished: isPublishedDirectly,
          generatedBy: db.currentUser?.fullName || 'Administrator'
        })
      });

      const resData = await response.json();
      if (resData.success && resData.admitCard) {
        const updatedCard = resData.admitCard as JobAdmitCard;
        const newCards = [
          ...admitCards.filter(c => c.applicantId !== updatedCard.applicantId && c.trackingId !== updatedCard.trackingId),
          updatedCard
        ];
        const newApps = applications.map(a =>
          a.id === updatedCard.applicantId ? { ...a, status: 'approved' as const } : a
        );

        setAdmitCards(newCards);
        setApplications(newApps);
        onUpdateDb({
          ...db,
          jobAdmitCards: newCards,
          jobApplications: newApps
        });

        setAdmitModalApp(null);
        setSuccessToast(`Admit card generated for ${admitModalApp.fullNameEn} (Roll: ${updatedCard.examRollNo}). Status: ${updatedCard.isPublished ? 'Published' : 'Unpublished'}`);
        setTimeout(() => setSuccessToast(''), 4000);
      } else {
        setErrorToast(resData.error || 'Failed to generate admit card.');
      }
    } catch (err: any) {
      setErrorToast('Network error generating admit card: ' + err.message);
    }
  };

  // Instant Publish / Unpublish Toggle
  const handleTogglePublish = async (admitCard: JobAdmitCard) => {
    const nextPublishedState = !admitCard.isPublished;
    try {
      const response = await fetch(`/api/recruitment/admit-card/${admitCard.id}/publish`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isPublished: nextPublishedState })
      });

      const resData = await response.json();
      if (resData.success) {
        const updatedCards = admitCards.map(c =>
          c.id === admitCard.id ? { ...c, isPublished: nextPublishedState } : c
        );
        setAdmitCards(updatedCards);
        onUpdateDb({ ...db, jobAdmitCards: updatedCards });

        setSuccessToast(
          nextPublishedState
            ? `Admit Card for Roll ${admitCard.examRollNo} has been PUBLISHED. Candidates can now download it.`
            : `Admit Card for Roll ${admitCard.examRollNo} has been UNPUBLISHED. Public download is now blocked.`
        );
        setTimeout(() => setSuccessToast(''), 4000);
      } else {
        setErrorToast(resData.error || 'Failed to update publish state.');
      }
    } catch (err: any) {
      setErrorToast('Network error updating publish state: ' + err.message);
    }
  };

  // Batch Publish All or Unpublish All
  const handleBatchPublishToggle = async (publishAll: boolean) => {
    const cardsToUpdate = admitCards.filter(c => c.isPublished !== publishAll);
    if (cardsToUpdate.length === 0) {
      setSuccessToast(`All admit cards are already ${publishAll ? 'published' : 'unpublished'}.`);
      setTimeout(() => setSuccessToast(''), 3000);
      return;
    }

    try {
      for (const card of cardsToUpdate) {
        await fetch(`/api/recruitment/admit-card/${card.id}/publish`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ isPublished: publishAll })
        });
      }

      const updated = admitCards.map(c => ({ ...c, isPublished: publishAll }));
      setAdmitCards(updated);
      onUpdateDb({ ...db, jobAdmitCards: updated });

      setSuccessToast(`Batch update complete: All ${cardsToUpdate.length} admit cards are now ${publishAll ? 'PUBLISHED' : 'UNPUBLISHED'}.`);
      setTimeout(() => setSuccessToast(''), 4000);
    } catch (err: any) {
      setErrorToast('Failed to complete batch update: ' + err.message);
    }
  };

  // Update Application Status (Approve / Reject)
  const handleUpdateAppStatus = async (appId: string, status: 'approved' | 'rejected' | 'pending') => {
    try {
      const response = await fetch(`/api/recruitment/applications/${appId}/status`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status })
      });

      const resData = await response.json();
      if (resData.success) {
        const updated = applications.map(a => a.id === appId ? { ...a, status } : a);
        setApplications(updated);
        onUpdateDb({ ...db, jobApplications: updated });
        if (viewingApp && viewingApp.id === appId) {
          setViewingApp({ ...viewingApp, status });
        }
        setSuccessToast(`Application marked as ${status.toUpperCase()}`);
        setTimeout(() => setSuccessToast(''), 3000);
      }
    } catch (err: any) {
      setErrorToast('Failed to update application status: ' + err.message);
    }
  };

  // Export applications to CSV
  const handleExportCsv = () => {
    const headers = [
      'Tracking ID',
      'Post Applied',
      'Full Name (English)',
      'Father Name',
      'Mother Name',
      'Mobile Phone',
      'Email',
      'NID/Birth Reg',
      'Gender',
      'Date of Birth',
      'Submission Date',
      'Status',
      'Exam Roll No',
      'Admit Card Published'
    ];

    const rows = applications.map(a => {
      const card = admitCards.find(c => c.applicantId === a.id || c.trackingId === a.trackingId);
      return [
        `"${a.trackingId}"`,
        `"${a.postAppliedFor}"`,
        `"${a.fullNameEn}"`,
        `"${a.fatherName}"`,
        `"${a.motherName}"`,
        `"${a.phone}"`,
        `"${a.email}"`,
        `"${a.nidOrBirthReg}"`,
        `"${a.gender}"`,
        `"${a.dateOfBirth}"`,
        `"${a.submittedAt ? a.submittedAt.slice(0, 10) : ''}"`,
        `"${a.status.toUpperCase()}"`,
        `"${card ? card.examRollNo : 'N/A'}"`,
        `"${card ? (card.isPublished ? 'YES' : 'NO') : 'NO'}"`
      ].join(',');
    });

    const csvContent = 'data:text/csv;charset=utf-8,\uFEFF' + [headers.join(','), ...rows].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `Job_Applications_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Distinct posts list for filter
  const distinctPosts = Array.from(new Set(applications.map(a => a.postAppliedFor))).filter(Boolean);

  // Filtered applications
  const filteredApplications = applications.filter(a => {
    const q = searchQuery.toLowerCase();
    const matchesSearch =
      a.fullNameEn.toLowerCase().includes(q) ||
      (a.fullNameBn && a.fullNameBn.includes(q)) ||
      a.trackingId.toLowerCase().includes(q) ||
      a.phone.includes(q) ||
      a.postAppliedFor.toLowerCase().includes(q);

    if (!matchesSearch) return false;

    if (statusFilter !== 'all' && a.status !== statusFilter) return false;
    if (postFilter !== 'all' && a.postAppliedFor !== postFilter) return false;

    if (publishFilter !== 'all') {
      const card = admitCards.find(c => c.applicantId === a.id || c.trackingId === a.trackingId);
      if (publishFilter === 'published' && (!card || !card.isPublished)) return false;
      if (publishFilter === 'unpublished' && (!card || card.isPublished)) return false;
      if (publishFilter === 'no_card' && card) return false;
    }

    return true;
  });

  // KPI Metrics
  const totalApps = applications.length;
  const pendingApps = applications.filter(a => a.status === 'pending').length;
  const approvedApps = applications.filter(a => a.status === 'approved').length;
  const rejectedApps = applications.filter(a => a.status === 'rejected').length;
  const publishedCards = admitCards.filter(c => c.isPublished).length;

  return (
    <div className="space-y-5 text-xs font-sans">
      {/* Toast Notifications */}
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

      {/* Top Header Card */}
      <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-base sm:text-lg font-black text-slate-900 flex items-center gap-2">
            <Briefcase className="w-5 h-5 text-indigo-600" />
            <span>Job Recruitment & Examination Admit Card Control</span>
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Manage online job applicants, review qualifications & CVs, configure hall seating, and publish official admit cards.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onNavigateToPublicApply && (
            <button
              type="button"
              onClick={onNavigateToPublicApply}
              className="px-3 py-1.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-900 font-bold rounded-lg text-xs transition cursor-pointer border border-indigo-200"
            >
              Public Application Page
            </button>
          )}

          {onNavigateToPublicAdmit && (
            <button
              type="button"
              onClick={onNavigateToPublicAdmit}
              className="px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-amber-400 font-bold rounded-lg text-xs transition cursor-pointer"
            >
              Public Admit Card Page
            </button>
          )}

          <button
            type="button"
            onClick={fetchAllDataFromServer}
            className="p-2 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg cursor-pointer"
            title="Refresh List"
          >
            <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Dynamic Website Publication & Visibility Control Panel */}
      <div className="bg-gradient-to-r from-slate-900 via-slate-850 to-indigo-950 p-5 rounded-2xl text-white shadow-md border border-slate-700/60">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-700/60">
          <div>
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-amber-400"></span>
              <h3 className="text-sm font-black tracking-wide text-white uppercase">
                Public Website Publication & Visibility Controls
              </h3>
            </div>
            <p className="text-xs text-slate-300 mt-1">
              Control the live display of recruitment links across public headers, navigation bars, and candidate portals.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setIsCircularModalOpen(true)}
              className="px-3 py-1.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold rounded-xl text-xs flex items-center gap-1.5 transition cursor-pointer shadow-xs"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Configure Job Circular</span>
            </button>
            <button
              type="button"
              onClick={fetchAllDataFromServer}
              disabled={isLoading}
              className="px-2.5 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl text-xs flex items-center gap-1 transition cursor-pointer border border-slate-700"
              title="Sync Status"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        {/* The Two Main Status Toggles required by user */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-4">
          {/* Toggle 1: Job Circulars Active (Publish on Website) vs Draft / Inactive (Hide from Website) */}
          <div className={`p-4 rounded-xl border transition-all ${
            isCircularActive
              ? 'bg-emerald-950/40 border-emerald-500/40'
              : 'bg-slate-800/60 border-slate-700/80'
          }`}>
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <Briefcase className={`w-4 h-4 ${isCircularActive ? 'text-emerald-400' : 'text-slate-400'}`} />
                  <h4 className="font-bold text-xs text-white">Job Circulars & Application Form</h4>
                </div>
                <div className="flex items-center gap-2 pt-0.5">
                  <span className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase flex items-center gap-1.5 ${
                    isCircularActive
                      ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                      : 'bg-slate-700 text-slate-400 border border-slate-600'
                  }`}>
                    <span className={`w-1.5 h-1.5 rounded-full ${isCircularActive ? 'bg-emerald-400 animate-pulse' : 'bg-slate-500'}`} />
                    {isCircularActive ? 'Active (Publish on Website)' : 'Draft / Inactive (Hide from Website)'}
                  </span>
                </div>
                <p className="text-[11px] text-slate-300 pt-1">
                  {isCircularActive
                    ? 'Careers link is visible on public navbar. Visitors can browse circulars and submit applications.'
                    : 'Careers link is hidden by default. Direct visits to /careers display a polite closed notice.'}
                </p>
              </div>

              {/* Action Button */}
              <button
                type="button"
                onClick={handleToggleCircularActive}
                disabled={isUpdatingSettings}
                className={`shrink-0 px-3.5 py-2 rounded-xl font-bold text-xs flex items-center gap-2 transition cursor-pointer shadow-sm ${
                  isCircularActive
                    ? 'bg-rose-600 hover:bg-rose-500 text-white'
                    : 'bg-emerald-600 hover:bg-emerald-500 text-white'
                }`}
              >
                {isCircularActive ? (
                  <>
                    <ToggleRight className="w-4 h-4 text-white" />
                    <span>Switch to Inactive</span>
                  </>
                ) : (
                  <>
                    <ToggleLeft className="w-4 h-4 text-white" />
                    <span>Publish on Website</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Toggle 2: Admit Card Downloads Published vs Hidden */}
          <div className={`p-4 rounded-xl border transition-all ${
            isAdmitCardPublished
              ? 'bg-indigo-950/40 border-indigo-500/40'
              : 'bg-slate-800/60 border-slate-700/80'
          }`}>
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <Download className={`w-4 h-4 ${isAdmitCardPublished ? 'text-indigo-400' : 'text-slate-400'}`} />
                  <h4 className="font-bold text-xs text-white">Admit Card Downloads</h4>
                </div>
                <div className="flex items-center gap-2 pt-0.5">
                  <span className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase flex items-center gap-1.5 ${
                    isAdmitCardPublished
                      ? 'bg-indigo-500/20 text-indigo-300 border border-indigo-500/30'
                      : 'bg-slate-700 text-slate-400 border border-slate-600'
                  }`}>
                    <span className={`w-1.5 h-1.5 rounded-full ${isAdmitCardPublished ? 'bg-indigo-400 animate-pulse' : 'bg-slate-500'}`} />
                    {isAdmitCardPublished ? 'Admit Cards Published' : 'Admit Cards Hidden'}
                  </span>
                </div>
                <p className="text-[11px] text-slate-300 pt-1">
                  {isAdmitCardPublished
                    ? 'Admit Card link is visible on navbar. Approved candidates can search & download their cards.'
                    : 'Admit Card link is hidden from navbar. Direct visits to /job-admit display polite closed notice.'}
                </p>
              </div>

              {/* Action Button */}
              <button
                type="button"
                onClick={handleToggleAdmitCardsPublished}
                disabled={isUpdatingSettings}
                className={`shrink-0 px-3.5 py-2 rounded-xl font-bold text-xs flex items-center gap-2 transition cursor-pointer shadow-sm ${
                  isAdmitCardPublished
                    ? 'bg-rose-600 hover:bg-rose-500 text-white'
                    : 'bg-indigo-600 hover:bg-indigo-500 text-white'
                }`}
              >
                {isAdmitCardPublished ? (
                  <>
                    <ToggleRight className="w-4 h-4 text-white" />
                    <span>Hide Downloads</span>
                  </>
                ) : (
                  <>
                    <ToggleLeft className="w-4 h-4 text-white" />
                    <span>Publish Downloads</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3">
        <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-2xs text-center">
          <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wide">Total Applicants</p>
          <p className="text-xl font-black text-slate-900 mt-0.5">{totalApps}</p>
        </div>
        <div className="bg-amber-50 p-3.5 rounded-xl border border-amber-200 shadow-2xs text-center">
          <p className="text-[11px] font-bold text-amber-800 uppercase tracking-wide">Pending Review</p>
          <p className="text-xl font-black text-amber-700 mt-0.5">{pendingApps}</p>
        </div>
        <div className="bg-emerald-50 p-3.5 rounded-xl border border-emerald-200 shadow-2xs text-center">
          <p className="text-[11px] font-bold text-emerald-800 uppercase tracking-wide">Approved</p>
          <p className="text-xl font-black text-emerald-700 mt-0.5">{approvedApps}</p>
        </div>
        <div className="bg-rose-50 p-3.5 rounded-xl border border-rose-200 shadow-2xs text-center">
          <p className="text-[11px] font-bold text-rose-800 uppercase tracking-wide">Rejected</p>
          <p className="text-xl font-black text-rose-700 mt-0.5">{rejectedApps}</p>
        </div>
        <div className="bg-indigo-50 p-3.5 rounded-xl border border-indigo-200 shadow-2xs text-center">
          <p className="text-[11px] font-bold text-indigo-800 uppercase tracking-wide">Published Cards</p>
          <p className="text-xl font-black text-indigo-700 mt-0.5">{publishedCards}</p>
        </div>
      </div>

      {/* Filter and Action Bar */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
          {/* Search Bar */}
          <div className="relative sm:col-span-2">
            <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
            <input
              type="text"
              placeholder="Search by Name, Tracking ID (e.g. JOB-2026-0001), or Phone..."
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-3 py-2 border border-slate-300 rounded-xl text-xs font-medium focus:ring-2 focus:ring-indigo-500 outline-none"
            />
          </div>

          {/* Status Filter */}
          <div>
            <select
              value={statusFilter}
              onChange={e => setStatusFilter(e.target.value)}
              className="w-full border border-slate-300 rounded-xl p-2 text-xs font-bold text-slate-700 bg-white"
            >
              <option value="all">All Application Statuses</option>
              <option value="pending">Pending</option>
              <option value="approved">Approved</option>
              <option value="rejected">Rejected</option>
            </select>
          </div>

          {/* Post Filter */}
          <div>
            <select
              value={postFilter}
              onChange={e => setPostFilter(e.target.value)}
              className="w-full border border-slate-300 rounded-xl p-2 text-xs font-bold text-slate-700 bg-white"
            >
              <option value="all">All Job Posts</option>
              {distinctPosts.map(p => (
                <option key={p} value={p}>{p}</option>
              ))}
            </select>
          </div>
        </div>

        {/* Second Row: Publish Status & Batch Actions */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-bold text-slate-500">Admit Card Status:</span>
            <select
              value={publishFilter}
              onChange={e => setPublishFilter(e.target.value)}
              className="border border-slate-300 rounded-lg px-2 py-1 text-xs font-bold text-slate-700 bg-white"
            >
              <option value="all">All Admit States</option>
              <option value="published">Published Only</option>
              <option value="unpublished">Unpublished Only</option>
              <option value="no_card">Card Not Generated</option>
            </select>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => handleBatchPublishToggle(true)}
              className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-lg text-[11px] flex items-center gap-1 cursor-pointer transition shadow-2xs"
            >
              <Check className="w-3.5 h-3.5" />
              <span>Publish All Cards</span>
            </button>

            <button
              type="button"
              onClick={() => handleBatchPublishToggle(false)}
              className="px-3 py-1.5 bg-amber-600 hover:bg-amber-700 text-white font-bold rounded-lg text-[11px] flex items-center gap-1 cursor-pointer transition shadow-2xs"
            >
              <X className="w-3.5 h-3.5" />
              <span>Unpublish All</span>
            </button>

            <button
              type="button"
              onClick={handleExportCsv}
              className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-lg text-[11px] flex items-center gap-1 cursor-pointer transition border border-slate-300"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-slate-600" />
              <span>Export CSV</span>
            </button>
          </div>
        </div>
      </div>

      {/* Applications Data Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-extrabold text-[11px]">
                <th className="py-3 px-3 w-12 text-center">Photo</th>
                <th className="py-3 px-3">Applicant / Tracking ID</th>
                <th className="py-3 px-3">Post Applied</th>
                <th className="py-3 px-3">Contact</th>
                <th className="py-3 px-3 text-center">Status</th>
                <th className="py-3 px-3 text-center">Exam Roll No</th>
                <th className="py-3 px-3 text-center">Admit Card Publish</th>
                <th className="py-3 px-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredApplications.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-slate-400">
                    <Briefcase className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                    <p className="font-bold text-slate-600">No job applications match the selected criteria.</p>
                    <p className="text-[11px]">Candidates can apply through the public career portal.</p>
                  </td>
                </tr>
              ) : (
                filteredApplications.map(app => {
                  const card = admitCards.find(c => c.applicantId === app.id || c.trackingId === app.trackingId);
                  const isPublished = card ? card.isPublished : false;

                  return (
                    <tr key={app.id} className="hover:bg-slate-50/70 transition-colors">
                      {/* Photo */}
                      <td className="py-2.5 px-3 text-center">
                        {app.photoUrl ? (
                          <img
                            src={app.photoUrl}
                            alt={app.fullNameEn}
                            className="w-9 h-9 rounded-full object-cover mx-auto border border-slate-300 shadow-2xs"
                          />
                        ) : (
                          <div className="w-9 h-9 rounded-full bg-indigo-50 text-indigo-700 font-bold flex items-center justify-center mx-auto text-xs">
                            {app.fullNameEn.charAt(0)}
                          </div>
                        )}
                      </td>

                      {/* Applicant & Tracking ID */}
                      <td className="py-2.5 px-3">
                        <strong className="text-slate-900 block font-bold text-xs">{app.fullNameEn}</strong>
                        <div className="flex items-center gap-1.5 mt-0.5">
                          <span className="font-mono text-[10px] bg-indigo-50 text-indigo-800 font-black px-1.5 py-0.5 rounded">
                            {app.trackingId}
                          </span>
                          {app.fullNameBn && (
                            <span className="text-[10px] text-slate-500 font-serif truncate max-w-[140px]">{app.fullNameBn}</span>
                          )}
                        </div>
                      </td>

                      {/* Post */}
                      <td className="py-2.5 px-3">
                        <span className="font-bold text-indigo-900">{app.postAppliedFor}</span>
                        <span className="text-[10px] text-slate-400 block">
                          Applied: {app.submittedAt ? app.submittedAt.slice(0, 10) : ''}
                        </span>
                      </td>

                      {/* Contact */}
                      <td className="py-2.5 px-3 font-mono">
                        <div className="font-bold text-slate-800">{app.phone}</div>
                        {app.email && (
                          <div className="text-[10px] text-slate-400 truncate max-w-[140px]">{app.email}</div>
                        )}
                      </td>

                      {/* Status */}
                      <td className="py-2.5 px-3 text-center">
                        <span className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider ${
                          app.status === 'approved'
                            ? 'bg-emerald-100 text-emerald-800'
                            : (app.status === 'rejected' ? 'bg-rose-100 text-rose-800' : 'bg-amber-100 text-amber-800')
                        }`}>
                          {app.status}
                        </span>
                      </td>

                      {/* Roll Number */}
                      <td className="py-2.5 px-3 text-center font-mono">
                        {card ? (
                          <span className="bg-slate-100 text-slate-900 font-black px-2 py-0.5 rounded text-[11px] border border-slate-200">
                            {card.examRollNo}
                          </span>
                        ) : (
                          <span className="text-slate-400">--</span>
                        )}
                      </td>

                      {/* Admit Card Publish / Unpublish Toggle Action */}
                      <td className="py-2.5 px-3 text-center">
                        {card ? (
                          <button
                            type="button"
                            onClick={() => handleTogglePublish(card)}
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-black cursor-pointer transition shadow-2xs border ${
                              card.isPublished
                                ? 'bg-emerald-500 hover:bg-emerald-600 text-white border-emerald-600'
                                : 'bg-amber-100 hover:bg-amber-200 text-amber-900 border-amber-300'
                            }`}
                            title={card.isPublished ? 'Click to Unpublish' : 'Click to Publish'}
                          >
                            {card.isPublished ? (
                              <>
                                <CheckCircle2 className="w-3 h-3 text-white" />
                                <span>Published</span>
                              </>
                            ) : (
                              <>
                                <XCircle className="w-3 h-3 text-amber-700" />
                                <span>Unpublished</span>
                              </>
                            )}
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleOpenAdmitModal(app)}
                            className="text-[10px] font-bold text-indigo-600 hover:text-indigo-800 hover:underline cursor-pointer"
                          >
                            + Generate Card
                          </button>
                        )}
                      </td>

                      {/* Actions */}
                      <td className="py-2.5 px-3 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => setViewingApp(app)}
                            className="p-1.5 text-slate-600 hover:text-indigo-600 hover:bg-slate-100 rounded-lg cursor-pointer transition"
                            title="View Full Application CV"
                          >
                            <Eye className="w-4 h-4" />
                          </button>

                          <button
                            type="button"
                            onClick={() => handleOpenAdmitModal(app)}
                            className="p-1.5 text-indigo-600 hover:text-indigo-800 hover:bg-indigo-50 rounded-lg cursor-pointer transition font-bold"
                            title="Configure Admit Card"
                          >
                            <FileCheck2 className="w-4 h-4" />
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

      {/* =================================================================== */}
      {/* MODAL 1: ADMIT CARD CONFIGURATION & PUBLISH TOGGLE MODAL           */}
      {/* =================================================================== */}
      {admitModalApp && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-sm font-black text-slate-900 flex items-center gap-1.5">
                  <FileCheck2 className="w-4 h-4 text-indigo-600" />
                  <span>Configure Examination Admit Card</span>
                </h3>
                <p className="text-[11px] text-slate-500">
                  Candidate: <strong className="text-slate-800">{admitModalApp.fullNameEn}</strong> ({admitModalApp.trackingId})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAdmitModalApp(null)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveAdmitCard} className="space-y-3.5">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Exam Roll Number *
                  </label>
                  <input
                    type="text"
                    required
                    value={examRollNo}
                    onChange={e => setExamRollNo(e.target.value.toUpperCase())}
                    className="w-full border border-slate-300 rounded-xl p-2 text-xs font-mono font-black text-indigo-950 uppercase"
                    placeholder="e.g. ROLL-2026-1001"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Exam Date *
                  </label>
                  <input
                    type="date"
                    required
                    value={examDate}
                    onChange={e => setExamDate(e.target.value)}
                    className="w-full border border-slate-300 rounded-xl p-2 text-xs font-bold text-slate-800"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Exam Time *
                  </label>
                  <input
                    type="text"
                    required
                    value={examTime}
                    onChange={e => setExamTime(e.target.value)}
                    className="w-full border border-slate-300 rounded-xl p-2 text-xs font-bold text-slate-800"
                    placeholder="10:00 AM - 12:00 PM"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Exam Center / Room *
                  </label>
                  <input
                    type="text"
                    required
                    value={examCenter}
                    onChange={e => setExamCenter(e.target.value)}
                    className="w-full border border-slate-300 rounded-xl p-2 text-xs font-medium text-slate-800"
                    placeholder="Room 204, Academic Campus"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Examination Rules & Special Instructions
                </label>
                <textarea
                  rows={4}
                  value={instructions}
                  onChange={e => setInstructions(e.target.value)}
                  className="w-full border border-slate-300 rounded-xl p-2 text-[11px] font-medium text-slate-800 leading-relaxed"
                />
              </div>

              {/* Publish / Unpublish Toggle Action */}
              <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl flex items-center justify-between">
                <div>
                  <span className="font-black text-xs text-slate-900 block">
                    Admit Card Public Availability
                  </span>
                  <span className="text-[11px] text-slate-500">
                    {isPublishedDirectly
                      ? 'Published: Candidate can immediately download this card from the public portal.'
                      : 'Unpublished: Candidate will see "Under Review" notice until published.'}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setIsPublishedDirectly(!isPublishedDirectly)}
                  className={`px-3 py-1.5 rounded-xl font-black text-xs transition cursor-pointer flex items-center gap-1.5 shadow-2xs ${
                    isPublishedDirectly
                      ? 'bg-emerald-600 text-white'
                      : 'bg-amber-100 text-amber-900 border border-amber-300'
                  }`}
                >
                  {isPublishedDirectly ? <CheckCircle2 className="w-4 h-4" /> : <XCircle className="w-4 h-4" />}
                  <span>{isPublishedDirectly ? 'Published' : 'Unpublished'}</span>
                </button>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setAdmitModalApp(null)}
                  className="px-4 py-2 border rounded-xl text-slate-700 font-bold hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-extrabold rounded-xl shadow-xs cursor-pointer text-xs"
                >
                  Save Admit Card
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* MODAL 2: FULL APPLICANT CV REVIEW MODAL                             */}
      {/* =================================================================== */}
      {viewingApp && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-2xl w-full p-6 sm:p-7 shadow-2xl border border-slate-200 space-y-5 my-auto max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-sm font-black text-slate-900">
                  Applicant Profile & Curriculum Vitae
                </h3>
                <span className="font-mono text-xs font-black text-indigo-700">
                  Tracking ID: {viewingApp.trackingId}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setViewingApp(null)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Applicant Summary */}
            <div className="flex items-start gap-4 p-4 bg-slate-50 rounded-2xl border border-slate-200">
              <div className="w-20 h-24 rounded-xl border border-slate-300 overflow-hidden bg-white shrink-0">
                {viewingApp.photoUrl ? (
                  <img src={viewingApp.photoUrl} alt="Photo" className="w-full h-full object-cover" />
                ) : (
                  <Users className="w-8 h-8 text-slate-300 m-auto mt-7" />
                )}
              </div>
              <div className="flex-1 text-xs space-y-1">
                <h4 className="text-sm font-black text-slate-900">{viewingApp.fullNameEn}</h4>
                <p className="font-bold text-indigo-900">{viewingApp.postAppliedFor}</p>
                <p className="text-slate-600">Mobile: <strong className="font-mono text-slate-900">{viewingApp.phone}</strong> | Email: {viewingApp.email || 'N/A'}</p>
                <p className="text-slate-600">NID: <span className="font-mono">{viewingApp.nidOrBirthReg}</span> | DOB: {viewingApp.dateOfBirth}</p>
                <p className="text-slate-600">Father: {viewingApp.fatherName} | Mother: {viewingApp.motherName}</p>
              </div>
            </div>

            {/* Address */}
            <div className="grid grid-cols-2 gap-3 text-xs bg-white p-3 rounded-xl border border-slate-200">
              <div>
                <strong className="text-slate-500 block text-[10px] uppercase">Present Address:</strong>
                <span className="text-slate-800">{viewingApp.presentAddress}</span>
              </div>
              <div>
                <strong className="text-slate-500 block text-[10px] uppercase">Permanent Address:</strong>
                <span className="text-slate-800">{viewingApp.permanentAddress}</span>
              </div>
            </div>

            {/* Educational Qualifications Table */}
            <div>
              <h5 className="font-extrabold text-xs text-slate-900 uppercase tracking-wide mb-1.5">
                Educational Credentials
              </h5>
              <div className="border border-slate-200 rounded-xl overflow-hidden text-xs">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-50 text-slate-600 font-bold text-[11px] border-b">
                      <th className="py-2 px-2.5">Level</th>
                      <th className="py-2 px-2.5">Board/Uni</th>
                      <th className="py-2 px-2.5">Year</th>
                      <th className="py-2 px-2.5">Subject</th>
                      <th className="py-2 px-2.5">Result</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {(viewingApp.qualifications || []).map((q, idx) => (
                      <tr key={idx}>
                        <td className="py-1.5 px-2.5 font-bold text-slate-900">{q.examLevel}</td>
                        <td className="py-1.5 px-2.5">{q.boardOrUniversity}</td>
                        <td className="py-1.5 px-2.5 font-mono">{q.passingYear}</td>
                        <td className="py-1.5 px-2.5">{q.subjectOrGroup}</td>
                        <td className="py-1.5 px-2.5 font-black text-indigo-950">{q.resultOrGpa}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Experience & Skills */}
            <div className="bg-slate-50 p-3 rounded-xl border border-slate-200 text-xs space-y-1 text-slate-700">
              <div><strong>Experience:</strong> {viewingApp.experienceYears || 'None'}</div>
              <div><strong>Experience Details:</strong> {viewingApp.experienceDetails || 'None'}</div>
              <div><strong>Technical Skills:</strong> {viewingApp.specialSkills || 'None'}</div>
            </div>

            {/* Applicant Signature */}
            {viewingApp.signatureUrl && (
              <div className="flex items-center gap-3">
                <span className="text-xs font-bold text-slate-600">Applicant Signature:</span>
                <img src={viewingApp.signatureUrl} alt="Signature" className="h-8 max-w-[140px] object-contain border p-0.5 rounded bg-white" />
              </div>
            )}

            {/* Actions: Status Changer & Admit Button */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-100">
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-slate-600">Change Status:</span>
                <button
                  type="button"
                  onClick={() => handleUpdateAppStatus(viewingApp.id, 'approved')}
                  className="px-3 py-1 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-lg text-xs cursor-pointer shadow-2xs"
                >
                  Approve
                </button>
                <button
                  type="button"
                  onClick={() => handleUpdateAppStatus(viewingApp.id, 'rejected')}
                  className="px-3 py-1 bg-rose-600 hover:bg-rose-700 text-white font-bold rounded-lg text-xs cursor-pointer shadow-2xs"
                >
                  Reject
                </button>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const target = viewingApp;
                    setViewingApp(null);
                    handleOpenAdmitModal(target);
                  }}
                  className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-black rounded-xl text-xs cursor-pointer shadow-xs flex items-center gap-1.5"
                >
                  <FileCheck2 className="w-4 h-4" />
                  <span>Admit Card Settings</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Job Circular Configuration Modal */}
      {isCircularModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <Briefcase className="w-5 h-5 text-amber-600" />
                <h3 className="text-base font-black text-slate-900">Job Circular Configuration</h3>
              </div>
              <button
                type="button"
                onClick={() => setIsCircularModalOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateCircular} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Circular Title / Notification Name *
                </label>
                <input
                  type="text"
                  required
                  value={newCircularTitle}
                  onChange={e => setNewCircularTitle(e.target.value)}
                  placeholder="e.g. Staff & Faculty Recruitment Notice 2026"
                  className="w-full border border-slate-300 rounded-xl p-2.5 text-xs font-medium focus:ring-2 focus:ring-amber-500 outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Positions / Job Titles (Comma-separated)
                </label>
                <textarea
                  rows={2}
                  value={newCircularPosts}
                  onChange={e => setNewCircularPosts(e.target.value)}
                  placeholder="Assistant Teacher (English), Assistant Teacher (Math), Junior Accountant, Office Assistant"
                  className="w-full border border-slate-300 rounded-xl p-2.5 text-xs font-medium focus:ring-2 focus:ring-amber-500 outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Application Deadline Date *
                </label>
                <input
                  type="date"
                  required
                  value={newCircularDeadline}
                  onChange={e => setNewCircularDeadline(e.target.value)}
                  className="w-full border border-slate-300 rounded-xl p-2.5 text-xs font-medium focus:ring-2 focus:ring-amber-500 outline-none"
                />
                <span className="text-[11px] text-slate-400 block mt-1">
                  The Careers link will remain visible on the website while active, or can be toggled directly at any time.
                </span>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsCircularModalOpen(false)}
                  className="px-4 py-2 border border-slate-300 rounded-xl text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-amber-500 hover:bg-amber-600 text-slate-950 font-black rounded-xl text-xs transition cursor-pointer shadow-md"
                >
                  Save & Publish Circular
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
