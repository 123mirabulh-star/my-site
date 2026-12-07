import React, { useState, useEffect, useRef } from 'react';
import { Sidebar, NavItemKey } from './components/Sidebar';
import { Navbar } from './components/Navbar';
import { AuthScreen } from './components/AuthScreen';
import { DashboardView } from './components/DashboardView';
import { StudentsView } from './components/StudentsView';
import { StudentInformationView } from './components/StudentInformationView';
import { SubjectsView } from './components/SubjectsView';
import { MarkDistributionView } from './components/MarkDistributionView';
import { MarkConversionView } from './components/MarkConversionView';
import { MarksEntryView } from './components/MarksEntryView';
import { ResultsView } from './components/ResultsView';
import { GradingSettingsView } from './components/GradingSettingsView';
import { AttendanceView } from './components/AttendanceView';
import { FeesManagementView } from './components/FeesManagementView';
import { IncomeExpenseView } from './components/IncomeExpenseView';
import { NoticesView } from './components/NoticesView';
import { ReportsView } from './components/ReportsView';
import { SchoolSettingsView } from './components/SchoolSettingsView';
import { AuditLogsView } from './components/AuditLogsView';
import { BackupRestoreView } from './components/BackupRestoreView';
import { ClassRoutineView } from './components/ClassRoutineView';
import { ClassesSectionsView } from './components/ClassesSectionsView';
import { GroupSettingsView } from './components/GroupSettingsView';
import { FacultyView } from './components/FacultyView';
import { UserManagementView } from './components/UserManagementView';
import { AccessRequestsView } from './components/AccessRequestsView';
import { PromotionView } from './components/PromotionView';
import { ExaminationsView } from './components/ExaminationsView';
import { ExamRoutineView } from './components/ExamRoutineView';
import { ZipDownloaderModal } from './components/ZipDownloaderModal';
import { SuperAdminProfileModal } from './components/SuperAdminProfileModal';
import { PublicWebsite } from './components/public-website/PublicWebsite';
import { WebsiteManagementView } from './components/website-management/WebsiteManagementView';
import { QrAttendanceScannerView } from './components/QrAttendanceScannerView';
import { PublicJobApplicationView } from './components/recruitment/PublicJobApplicationView';
import { PublicAdmitCardView } from './components/recruitment/PublicAdmitCardView';
import { AdminRecruitmentView } from './components/recruitment/AdminRecruitmentView';
import { InactiveRecruitmentNotice } from './components/recruitment/InactiveRecruitmentNotice';
import {
  AppDatabase,
  loadDatabase,
  saveDatabase,
  setSessionUser,
  clearSessionAuth,
  getSessionToken,
  logAuditAction,
  syncDatabaseFromServer,
  ensureDatabaseIntegrity
} from './services/storage';
import { User, AttendanceRecord } from './types';
import { ArrowLeft, ShieldCheck } from 'lucide-react';
import { ErrorBoundary } from './components/common/ErrorBoundary';

function mergeAttendanceRecords(
  existingList: AttendanceRecord[] = [],
  incomingList: AttendanceRecord[] = []
): AttendanceRecord[] {
  const map = new Map<string, AttendanceRecord>();

  const putRecord = (rec: any) => {
    if (!rec || !rec.date || !rec.studentId) return;
    const key = `${String(rec.date).trim()}__${String(rec.studentId).trim().toLowerCase()}`;
    const prev = map.get(key);
    if (!prev) {
      map.set(key, rec);
      return;
    }
    // Preserve 'present' if either record is 'present' and incoming isn't a newer explicit override
    if (prev.status === 'present' && rec.status !== 'present') {
      return;
    }
    map.set(key, { ...prev, ...rec });
  };

  existingList.forEach(putRecord);
  incomingList.forEach(putRecord);

  return Array.from(map.values());
}

export default function App() {
  const [db, setDb] = useState<AppDatabase>(() => ensureDatabaseIntegrity(loadDatabase()));
  const dbRef = useRef<AppDatabase>(db);
  dbRef.current = db;
  const lastLocalSaveRef = useRef<number>(0);

  const [viewMode, setViewMode] = useState<'website' | 'portal' | 'auth' | 'scanner' | 'careers' | 'job_admit'>(() => {
    if (typeof window !== 'undefined') {
      const p = window.location.pathname;
      if (p === '/scanner' || p.startsWith('/scanner')) return 'scanner';
      if (p === '/careers' || p === '/job-apply' || p.startsWith('/careers') || p.startsWith('/job-apply')) return 'careers';
      if (p === '/job-admit' || p === '/admit-card' || p.startsWith('/job-admit') || p.startsWith('/admit-card')) return 'job_admit';
    }
    return 'website';
  });
  const [currentNav, setCurrentNav] = useState<NavItemKey>('dashboard');
  const [selectedMarksExamId, setSelectedMarksExamId] = useState<string>('');
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);
  const [isZipModalOpen, setIsZipModalOpen] = useState(false);
  const [isProfileModalOpen, setIsProfileModalOpen] = useState(false);

  const [recruitmentStatus, setRecruitmentStatus] = useState<{
    isCareersActive: boolean;
    isAdmitCardActive: boolean;
  }>({
    isCareersActive: Boolean(db?.recruitmentSettings?.isCircularActive),
    isAdmitCardActive: Boolean(db?.recruitmentSettings?.isAdmitCardPublished)
  });

  useEffect(() => {
    let isMounted = true;
    const syncStatus = () => {
      fetch('/api/recruitment/status')
        .then(res => res.json())
        .then(data => {
          if (isMounted && data && data.success) {
            setRecruitmentStatus({
              isCareersActive: Boolean(data.isCareersActive),
              isAdmitCardActive: Boolean(data.isAdmitCardActive)
            });
          }
        })
        .catch(() => {});
    };

    syncStatus();
    window.addEventListener('storage', syncStatus);
    return () => {
      isMounted = false;
      window.removeEventListener('storage', syncStatus);
    };
  }, [db?.recruitmentSettings]);

  // Helper to pull latest attendance records from backend if available
  const pullLatestAttendanceFromServer = async () => {
    try {
      const res = await fetch('/api/attendance/today', { cache: 'no-store' });
      if (!res.ok) return null;
      const data = await res.json();
      if (Array.isArray(data)) return data;
      if (Array.isArray(data?.attendance)) return data.attendance;
      if (Array.isArray(data?.records)) return data.records;
      return null;
    } catch {
      return null;
    }
  };

  // Synchronize database records safely and verify active session on startup
  useEffect(() => {
    let isMounted = true;
    const token = getSessionToken();

    if (token) {
      fetch('/api/auth/verify', {
        headers: {
          'Authorization': `Bearer ${token}`,
          'x-session-token': token
        }
      })
        .then(res => res.json())
        .then(data => {
          if (isMounted) {
            if (data && data.authenticated && data.user) {
              setDb(prev => ensureDatabaseIntegrity({
                ...prev,
                currentUser: data.user,
                isAuthenticated: true
              }));
            } else {
              clearSessionAuth();
              setDb(prev => ensureDatabaseIntegrity({
                ...prev,
                currentUser: null,
                isAuthenticated: false
              }));
            }
          }
        })
        .catch(() => {});
    }

    const applyServerSync = async () => {
      try {
        const [serverDb, serverTodayAtt] = await Promise.all([
          syncDatabaseFromServer(),
          pullLatestAttendanceFromServer()
        ]);

        if (!isMounted) return;
        // Skip overwriting local state if a save just happened within the last 10 seconds
        if (Date.now() - lastLocalSaveRef.current < 10000) return;

        setDb(prev => {
          const baseDb: AppDatabase =
            serverDb && typeof serverDb === 'object' && Array.isArray(serverDb.classes) && serverDb.classes.length > 0
              ? {
                  ...prev,
                  ...serverDb,
                  schoolSettings: { ...(prev.schoolSettings || {}), ...(serverDb.schoolSettings || {}) },
                  classes: serverDb.classes.map((c: any) => ({
                    ...c,
                    nameEn: c.nameEn || c.name || 'Class',
                    name: c.name || c.nameEn || 'Class'
                  })),
                  sections: (Array.isArray(serverDb.sections) && serverDb.sections.length > 0 ? serverDb.sections : prev.sections || []).map((s: any) => ({
                    ...s,
                    name: s.name || s.nameEn || 'Section',
                    nameEn: s.nameEn || s.name || 'Section'
                  })),
                  subjects: (Array.isArray(serverDb.subjects) && serverDb.subjects.length > 0) ? serverDb.subjects : (prev.subjects || []),
                  students: (Array.isArray(serverDb.students) && serverDb.students.length > 0) ? serverDb.students : (prev.students || []),
                  teachers: (Array.isArray(serverDb.teachers) && serverDb.teachers.length > 0) ? serverDb.teachers : (prev.teachers || []),
                  staff: (Array.isArray(serverDb.staff) && serverDb.staff.length > 0) ? serverDb.staff : (prev.staff || []),
                  examinations: (Array.isArray(serverDb.examinations) && serverDb.examinations.length > 0) ? serverDb.examinations : (prev.examinations || []),
                  groups: (Array.isArray(serverDb.groups) && serverDb.groups.length > 0) ? serverDb.groups : (prev.groups || []),
                  academicYears: (Array.isArray(serverDb.academicYears) && serverDb.academicYears.length > 0) ? serverDb.academicYears : (prev.academicYears || []),
                  currentUser: prev.currentUser,
                  isAuthenticated: prev.isAuthenticated
                }
              : prev;

          const incomingAtt: AttendanceRecord[] = [
            ...(Array.isArray(serverDb?.attendance) ? serverDb.attendance : []),
            ...(Array.isArray(serverTodayAtt) ? serverTodayAtt : [])
          ];

          const mergedAttendance = mergeAttendanceRecords(prev.attendance || [], incomingAtt);
          const merged = ensureDatabaseIntegrity({
            ...baseDb,
            attendance: mergeAttendanceRecords(baseDb.attendance || [], mergedAttendance)
          });

          saveDatabase(merged);
          return merged;
        });
      } catch {}
    };

    applyServerSync();

    // Periodic sync every 6 seconds (pauses while typing or within 10s of saving)
    const syncInterval = window.setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      if (Date.now() - lastLocalSaveRef.current < 10000) return;

      const activeEl = document.activeElement as HTMLElement | null;
      const isEditing =
        activeEl &&
        (activeEl.tagName === 'INPUT' ||
          activeEl.tagName === 'TEXTAREA' ||
          activeEl.tagName === 'SELECT' ||
          activeEl.isContentEditable);
      if (!isEditing) {
        applyServerSync();
      }
    }, 6000);

    return () => {
      isMounted = false;
      window.clearInterval(syncInterval);
    };
  }, []);

  // Synchronize attendance updates across tabs / BroadcastChannel / localStorage
  useEffect(() => {
    const handleStorageChange = (e: StorageEvent) => {
      if (e.key === 'ebiddalay_school_db_v3_en' && e.newValue) {
        try {
          const parsed = JSON.parse(e.newValue);
          if (parsed) {
            setDb(prev => {
              const merged = ensureDatabaseIntegrity({
                ...parsed,
                attendance: mergeAttendanceRecords(prev.attendance || [], parsed.attendance || [])
              });
              return merged;
            });
          }
        } catch {}
      } else if (e.key === 'school_attendance_data' && e.newValue) {
        try {
          const scanData = JSON.parse(e.newValue);
          if (scanData?.record) {
            setDb(prev => {
              const merged = ensureDatabaseIntegrity({
                ...prev,
                attendance: mergeAttendanceRecords(prev.attendance || [], [scanData.record])
              });
              saveDatabase(merged);
              return merged;
            });
          }
        } catch {}
      }
    };
    window.addEventListener('storage', handleStorageChange);

    let channel: BroadcastChannel | null = null;
    try {
      if (typeof BroadcastChannel !== 'undefined') {
        channel = new BroadcastChannel('attendance_sync');
        channel.onmessage = event => {
          const msg = event.data;
          if (msg && msg.record) {
            setDb(prev => {
              const merged = ensureDatabaseIntegrity({
                ...prev,
                attendance: mergeAttendanceRecords(prev.attendance || [], [msg.record])
              });
              saveDatabase(merged);
              return merged;
            });
          }
        };
      }
    } catch {}

    return () => {
      window.removeEventListener('storage', handleStorageChange);
      if (channel) {
        try {
          channel.close();
        } catch {}
      }
    };
  }, []);

  // Listen for browser navigation / URL pathname changes
  useEffect(() => {
    const handleLocationChange = () => {
      if (typeof window !== 'undefined') {
        const p = window.location.pathname;
        if (p === '/scanner' || p.startsWith('/scanner')) {
          setViewMode('scanner');
        } else if (p === '/careers' || p === '/job-apply' || p.startsWith('/careers')) {
          setViewMode('careers');
        } else if (p === '/job-admit' || p === '/admit-card' || p.startsWith('/job-admit')) {
          setViewMode('job_admit');
        } else if (p === '/' && (viewMode === 'scanner' || viewMode === 'careers' || viewMode === 'job_admit')) {
          setViewMode('website');
        }
      }
    };
    window.addEventListener('popstate', handleLocationChange);
    return () => window.removeEventListener('popstate', handleLocationChange);
  }, [viewMode]);

  const [authNotice, setAuthNotice] = useState<string | null>(null);
  const [intendedDestination, setIntendedDestination] = useState<NavItemKey | null>(null);

  const handleUpdateDb = (updated: AppDatabase) => {
    lastLocalSaveRef.current = Date.now();
    setDb(prev => {
      const mergedAttendance = mergeAttendanceRecords(prev.attendance || [], updated.attendance || []);
      const safe = ensureDatabaseIntegrity({
        ...updated,
        attendance: mergedAttendance
      });
      saveDatabase(safe);
      return safe;
    });
  };

  const handleLoginSuccess = (user: User) => {
    setDb(prev => ensureDatabaseIntegrity({
      ...prev,
      currentUser: user,
      isAuthenticated: true
    }));
    if (intendedDestination === 'website_management') {
      if (['Super Admin', 'School Administrator'].includes(user.role)) {
        setCurrentNav('website_management');
        setIntendedDestination(null);
        setAuthNotice(null);
        setViewMode('portal');
        return;
      }
    }
    setCurrentNav('dashboard');
    setIntendedDestination(null);
    setAuthNotice(null);
    setViewMode('portal');
  };

  const handleLogout = () => {
    const token = getSessionToken();
    if (token) {
      fetch('/api/auth/logout', {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${token}` }
      }).catch(() => {});
    }
    clearSessionAuth();
    const updated = logAuditAction(
      ensureDatabaseIntegrity({ ...dbRef.current, currentUser: null, isAuthenticated: false }),
      'USER_LOGOUT',
      `User signed out of portal`
    );
    handleUpdateDb(updated);
    setViewMode('website');
  };

  const handleSwitchUser = (newUser: User) => {
    setSessionUser(newUser);
    const updated: AppDatabase = ensureDatabaseIntegrity({ ...dbRef.current, currentUser: newUser });
    handleUpdateDb(updated);
  };

  const handleSelectAcademicYear = (newYear: string) => {
    const currentDb = dbRef.current;
    const updatedSettings = { ...currentDb.schoolSettings, currentAcademicYear: newYear };
    const updatedYears = (currentDb.academicYears || []).map(y => ({ ...y, isCurrent: y.year === newYear }));
    handleUpdateDb({ ...currentDb, schoolSettings: updatedSettings, academicYears: updatedYears });
  };

  const handleSelectNav = (key: NavItemKey) => {
    if (key === 'code_zip') {
      setIsZipModalOpen(true);
    } else {
      setCurrentNav(key);
    }
  };

  const handleGoToCMS = () => {
    if (db.isAuthenticated && db.currentUser) {
      if (['Super Admin', 'School Administrator'].includes(db.currentUser.role)) {
        setCurrentNav('website_management');
        setViewMode('portal');
      } else {
        setAuthNotice('Access Denied: Your current login role does not have administrative permissions to edit the public website.');
        setIntendedDestination('website_management');
        setViewMode('auth');
      }
    } else {
      setAuthNotice('Admin Authentication Required: Please sign in with your Administrator credentials.');
      setIntendedDestination('website_management');
      setViewMode('auth');
    }
  };

  const safeDb = ensureDatabaseIntegrity(db);

  if (viewMode === 'scanner') {
    return (
      <ErrorBoundary fallbackTitle="QR Attendance Scanner Recovery">
        <QrAttendanceScannerView
          db={safeDb}
          onUpdateDb={handleUpdateDb}
          onExitToWebsite={() => {
            if (typeof window !== 'undefined' && window.location.pathname !== '/') {
              window.history.pushState({}, '', '/');
            }
            setViewMode('website');
          }}
        />
      </ErrorBoundary>
    );
  }

  if (viewMode === 'careers') {
    return (
      <ErrorBoundary fallbackTitle="Job Application Recovery">
        <div className="min-h-screen bg-slate-50">
          {recruitmentStatus.isCareersActive ? (
            <PublicJobApplicationView
              db={safeDb}
              onUpdateDb={handleUpdateDb}
              onNavigateToAdmitCard={() => {
                if (typeof window !== 'undefined') {
                  window.history.pushState({}, '', '/job-admit');
                }
                setViewMode('job_admit');
              }}
              onBackToWebsite={() => {
                if (typeof window !== 'undefined' && window.location.pathname !== '/') {
                  window.history.pushState({}, '', '/');
                }
                setViewMode('website');
              }}
            />
          ) : (
            <InactiveRecruitmentNotice
              type="careers"
              onBackToHome={() => {
                if (typeof window !== 'undefined' && window.location.pathname !== '/') {
                  window.history.pushState({}, '', '/');
                }
                setViewMode('website');
              }}
              contactPhone={safeDb.schoolSettings?.phone || ''}
              contactEmail={safeDb.schoolSettings?.email || ''}
            />
          )}
        </div>
      </ErrorBoundary>
    );
  }

  if (viewMode === 'job_admit') {
    return (
      <ErrorBoundary fallbackTitle="Job Admit Card Recovery">
        <div className="min-h-screen bg-slate-50">
          {recruitmentStatus.isAdmitCardActive ? (
            <PublicAdmitCardView
              db={safeDb}
              onNavigateToApply={() => {
                if (typeof window !== 'undefined') {
                  window.history.pushState({}, '', '/careers');
                }
                setViewMode('careers');
              }}
              onBackToWebsite={() => {
                if (typeof window !== 'undefined' && window.location.pathname !== '/') {
                  window.history.pushState({}, '', '/');
                }
                setViewMode('website');
              }}
            />
          ) : (
            <InactiveRecruitmentNotice
              type="admit_card"
              onBackToHome={() => {
                if (typeof window !== 'undefined' && window.location.pathname !== '/') {
                  window.history.pushState({}, '', '/');
                }
                setViewMode('website');
              }}
              contactPhone={safeDb.schoolSettings?.phone || ''}
              contactEmail={safeDb.schoolSettings?.email || ''}
            />
          )}
        </div>
      </ErrorBoundary>
    );
  }

  if (viewMode === 'website') {
    return (
      <ErrorBoundary fallbackTitle="Public Website Recovery">
        <PublicWebsite
          db={safeDb}
          onUpdateDb={handleUpdateDb}
          currentUser={safeDb.isAuthenticated ? safeDb.currentUser : null}
          onGoToPortal={() => {
            if (safeDb.isAuthenticated && safeDb.currentUser) {
              setViewMode('portal');
            } else {
              setAuthNotice(null);
              setIntendedDestination(null);
              setViewMode('auth');
            }
          }}
          onGoToCMS={handleGoToCMS}
        />
      </ErrorBoundary>
    );
  }

  if (!safeDb.isAuthenticated || !safeDb.currentUser) {
    return (
      <ErrorBoundary fallbackTitle="Authentication Recovery">
        <div className="relative">
          <div className="fixed top-3 left-3 z-50">
            <button
              onClick={() => {
                setAuthNotice(null);
                setIntendedDestination(null);
                setViewMode('website');
              }}
              className="px-3.5 py-1.5 bg-slate-900/95 hover:bg-slate-950 text-white text-xs font-bold rounded-lg shadow-lg flex items-center gap-1.5 border border-slate-700 transition cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5 text-amber-400" />
              Return to Public Website
            </button>
          </div>
          <AuthScreen
            db={safeDb}
            onLoginSuccess={handleLoginSuccess}
            onUpdateDb={handleUpdateDb}
            initialNotice={authNotice}
            requiredRoleForDestination={intendedDestination === 'website_management' ? 'admin' : null}
          />
        </div>
      </ErrorBoundary>
    );
  }

  return (
    <div className="min-h-screen bg-[#F4F7FB] flex text-[#1E293B]">
      <Sidebar
        currentNav={currentNav}
        onSelectNav={handleSelectNav}
        isOpenMobile={isMobileSidebarOpen}
        onCloseMobile={() => setIsMobileSidebarOpen(false)}
        schoolSettings={safeDb.schoolSettings}
        currentUser={safeDb.currentUser}
        onOpenZipModal={() => setIsZipModalOpen(true)}
        onLogout={handleLogout}
        totalStudentsCount={safeDb.students?.length || 0}
      />

      <div className="flex-1 flex flex-col min-w-0 min-h-screen">
        <Navbar
          onToggleMobileSidebar={() => setIsMobileSidebarOpen(!isMobileSidebarOpen)}
          currentNav={currentNav}
          schoolSettings={safeDb.schoolSettings}
          currentUser={safeDb.currentUser}
          onSwitchUser={handleSwitchUser}
          allUsers={safeDb.users || []}
          academicYears={safeDb.academicYears || []}
          currentAcademicYear={safeDb.schoolSettings?.currentAcademicYear || '2026'}
          onSelectAcademicYear={handleSelectAcademicYear}
          onOpenZipModal={() => setIsZipModalOpen(true)}
          onOpenProfileModal={() => setIsProfileModalOpen(true)}
          onSelectNav={handleSelectNav}
          onLogout={handleLogout}
          onViewLiveSite={() => setViewMode('website')}
        />

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          <ErrorBoundary fallbackTitle="Portal Module Content Recovery">
            {currentNav === 'dashboard' && (
              <DashboardView
                db={safeDb}
                onUpdateDb={handleUpdateDb}
                onNavigate={handleSelectNav}
                onOpenZipModal={() => setIsZipModalOpen(true)}
              />
            )}

            {currentNav === 'website_management' && (
              ['Super Admin', 'School Administrator'].includes(safeDb.currentUser?.role || '') ? (
                <WebsiteManagementView
                  db={safeDb}
                  onUpdateDb={handleUpdateDb}
                  onViewLiveSite={() => setViewMode('website')}
                />
              ) : (
                <div className="bg-white rounded-2xl p-8 border border-red-200 text-center max-w-xl mx-auto my-12 space-y-4 shadow-sm">
                  <div className="w-12 h-12 rounded-xl bg-red-100 text-red-600 flex items-center justify-center mx-auto">
                    <ShieldCheck className="w-6 h-6" />
                  </div>
                  <h3 className="text-lg font-bold text-gray-900">Access Denied: Administrator Required</h3>
                  <p className="text-xs text-gray-600">
                    Your current login role ({safeDb.currentUser?.role || 'Guest'}) does not have permission to manage the public website.
                  </p>
                  <button
                    onClick={() => setCurrentNav('dashboard')}
                    className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-lg text-xs cursor-pointer"
                  >
                    Return to Portal Dashboard
                  </button>
                </div>
              )
            )}

            {currentNav === 'students' && (
              <StudentsView
                db={safeDb}
                onUpdateDb={handleUpdateDb}
                initialMode="list"
              />
            )}

            {currentNav === 'student_info' && (
              <StudentInformationView
                db={safeDb}
                onUpdateDb={handleUpdateDb}
              />
            )}

            {currentNav === 'admissions' && (
              <StudentsView
                db={safeDb}
                onUpdateDb={handleUpdateDb}
                initialMode="admission"
              />
            )}

            {currentNav === 'classes' && (
              <ClassesSectionsView
                db={safeDb}
                onUpdateDb={handleUpdateDb}
              />
            )}

            {currentNav === 'group_settings' && (
              <GroupSettingsView
                db={safeDb}
                onUpdateDb={handleUpdateDb}
              />
            )}

            {currentNav === 'subjects' && (
              <SubjectsView
                db={safeDb}
                onUpdateDb={handleUpdateDb}
                onNavigateToMarkDistribution={() => setCurrentNav('mark_distribution')}
              />
            )}

            {currentNav === 'teachers' && (
              <FacultyView
                db={safeDb}
                onUpdateDb={handleUpdateDb}
                mode="teachers"
              />
            )}

            {currentNav === 'staff' && (
              <FacultyView
                db={safeDb}
                onUpdateDb={handleUpdateDb}
                mode="staff"
              />
            )}

            {currentNav === 'job_recruitment' && (
              <AdminRecruitmentView
                db={safeDb}
                onUpdateDb={handleUpdateDb}
              />
            )}

            {currentNav === 'attendance' && (
              <AttendanceView
                db={safeDb}
                onUpdateDb={handleUpdateDb}
                onOpenScannerRoute={() => {
                  if (typeof window !== 'undefined') {
                    window.history.pushState({}, '', '/scanner');
                  }
                  setViewMode('scanner');
                }}
              />
            )}

            {(currentNav === 'fee_structure' || currentNav === 'fee_collection' || currentNav === 'payments') && (
              <FeesManagementView
                db={safeDb}
                onUpdateDb={handleUpdateDb}
              />
            )}

            {currentNav === 'income_expenses' && (
              <IncomeExpenseView
                db={safeDb}
                onUpdateDb={handleUpdateDb}
              />
            )}

            {currentNav === 'examinations' && (
              <ExaminationsView
                db={safeDb}
                onUpdateDb={handleUpdateDb}
                onNavigateToMarksEntry={(examId?: string) => {
                  if (examId) setSelectedMarksExamId(examId);
                  setCurrentNav('marks_entry');
                }}
                onNavigateToExamRoutine={() => setCurrentNav('exam_routine')}
              />
            )}

            {currentNav === 'exam_routine' && (
              <ExamRoutineView
                db={safeDb}
                onUpdateDb={handleUpdateDb}
              />
            )}

            {currentNav === 'mark_distribution' && (
              <MarkDistributionView
                db={safeDb}
                onUpdateDb={handleUpdateDb}
              />
            )}

            {currentNav === 'mark_conversion' && (
              <MarkConversionView
                db={safeDb}
                onUpdateDb={handleUpdateDb}
              />
            )}

            {currentNav === 'marks_entry' && (
              <MarksEntryView
                db={safeDb}
                onUpdateDb={handleUpdateDb}
                initialExamId={selectedMarksExamId}
                onNavigateToResults={() => setCurrentNav('results')}
                onNavigateToExaminations={() => setCurrentNav('examinations')}
                onNavigateToSubjects={() => setCurrentNav('subjects')}
              />
            )}

            {currentNav === 'results' && (
              <ResultsView
                db={safeDb}
                onUpdateDb={handleUpdateDb}
              />
            )}

            {currentNav === 'promotion' && (
              <PromotionView
                db={safeDb}
                onUpdateDb={handleUpdateDb}
              />
            )}

            {currentNav === 'grading_settings' && (
              <GradingSettingsView
                db={safeDb}
                onUpdateDb={handleUpdateDb}
              />
            )}

            {currentNav === 'class_routine' && (
              <ClassRoutineView
                db={safeDb}
                onUpdateDb={handleUpdateDb}
              />
            )}

            {currentNav === 'notices' && (
              <NoticesView
                db={safeDb}
                onUpdateDb={handleUpdateDb}
              />
            )}

            {currentNav === 'reports' && (
              <ReportsView
                db={safeDb}
              />
            )}

            {currentNav === 'users' && (
              <UserManagementView
                db={safeDb}
                onUpdateDb={handleUpdateDb}
              />
            )}

            {currentNav === 'access_requests' && (
              <AccessRequestsView
                db={safeDb}
                onUpdateDb={handleUpdateDb}
              />
            )}

            {currentNav === 'audit_logs' && (
              <AuditLogsView
                db={safeDb}
                onUpdateDb={handleUpdateDb}
              />
            )}

            {currentNav === 'backup_restore' && (
              <BackupRestoreView
                db={safeDb}
                onUpdateDb={handleUpdateDb}
              />
            )}

            {currentNav === 'school_settings' && (
              <SchoolSettingsView
                db={safeDb}
                onUpdateDb={handleUpdateDb}
              />
            )}
          </ErrorBoundary>
        </main>

        <footer className="py-4 border-t border-gray-200 bg-white text-center text-xs text-gray-500 no-print">
          <p className="font-bold text-gray-800">
            {safeDb.schoolSettings?.creatorCreditText || 'Web Software Created by Md. Mirabul Hossen'}
          </p>
          <p className="text-[11px] text-gray-400 mt-0.5">
            {safeDb.schoolSettings?.softwareBranding || 'E-Biddalay Cloud School Management • Enterprise Edition'}
          </p>
        </footer>
      </div>

      <ZipDownloaderModal
        isOpen={isZipModalOpen}
        onClose={() => setIsZipModalOpen(false)}
      />

      <SuperAdminProfileModal
        isOpen={isProfileModalOpen}
        onClose={() => setIsProfileModalOpen(false)}
        db={safeDb}
        onUpdateDb={handleUpdateDb}
        onLogout={handleLogout}
      />
    </div>
  );
}
