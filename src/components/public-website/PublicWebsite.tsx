import React, { useState, useEffect } from 'react';
import { User, WebsiteCustomPage } from '../../types';
import { AppDatabase } from '../../services/storage';
import { INITIAL_WEBSITE_DATA } from '../../data/initialWebsiteData';
import { PublicNavbar } from './PublicNavbar';
import { PublicFooter } from './PublicFooter';
import { PublicHome } from './PublicHome';
import { PublicAbout } from './PublicAbout';
import { PublicPrincipalMessage } from './PublicPrincipalMessage';
import { PublicFaculty } from './PublicFaculty';
import { PublicCommittee } from './PublicCommittee';
import { PublicAcademics } from './PublicAcademics';
import { PublicNotices } from './PublicNotices';
import { PublicNews } from './PublicNews';
import { PublicGallery } from './PublicGallery';
import { PublicAdmissions } from './PublicAdmissions';
import { PublicResults } from './PublicResults';
import { PublicContact } from './PublicContact';
import { PublicCustomPage } from './PublicCustomPage';
import { PublicStudentLookup } from './PublicStudentLookup';
import { PublicJobApplicationView } from '../recruitment/PublicJobApplicationView';
import { PublicAdmitCardView } from '../recruitment/PublicAdmitCardView';
import { InactiveRecruitmentNotice } from '../recruitment/InactiveRecruitmentNotice';
import { PublicExamRoutineSection } from './PublicExamRoutineSection';
import { LayoutDashboard, Settings2, ShieldCheck, ArrowRight } from 'lucide-react';

interface PublicWebsiteProps {
  db: AppDatabase;
  onUpdateDb: (updated: AppDatabase) => void;
  currentUser?: User | null;
  onGoToPortal: () => void;
  onGoToCMS?: () => void;
  initialPage?: string;
}

export const PublicWebsite: React.FC<PublicWebsiteProps> = ({
  db,
  onUpdateDb,
  currentUser,
  onGoToPortal,
  onGoToCMS,
  initialPage = 'home',
}) => {
  const [currentPage, setCurrentPage] = useState<string>(initialPage);

  // Safe fallback to guarantee website & settings are never undefined
  const safeWebsite = db?.website || INITIAL_WEBSITE_DATA;

  // Dynamic Recruitment Status (default to false / hidden)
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

  // Scroll to top on page change
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [currentPage]);

  const handleNavigate = (page: string, slug?: string) => {
    if (page === 'custom-page' && slug) {
      setCurrentPage(slug.replace(/^\//, ''));
    } else if (slug) {
      setCurrentPage(slug.replace(/^\//, ''));
    } else {
      setCurrentPage(page.replace(/^\//, ''));
    }
  };

  // Find if current page is a custom page
  const cleanCurrentPage = currentPage.replace(/^\//, '').replace(/^page-/, '');
  const customPage = (safeWebsite.customPages || []).find(
    (p: WebsiteCustomPage) => {
      const cleanSlug = (p.slug || '').replace(/^\//, '');
      const matches = cleanSlug === cleanCurrentPage || p.slug === currentPage || p.id === currentPage || `page-${cleanSlug}` === currentPage;
      if (!matches) return false;
      return p.isPublished !== false || !!currentUser;
    }
  );

  return (
    <div className="min-h-screen flex flex-col bg-white text-slate-900 font-sans selection:bg-amber-500 selection:text-white">
      {/* Top Admin Switcher Bar */}
      {currentUser && (
        <div className="bg-slate-900 text-slate-200 px-4 py-2 border-b border-slate-800 text-xs flex flex-wrap items-center justify-between gap-3 sticky top-0 z-50 shadow-md no-print print:hidden">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
            <ShieldCheck className="w-4 h-4 text-amber-400" />
            <span>
              Administrator Session Active: <strong className="text-white">{currentUser.fullName}</strong> ({currentUser.role})
            </span>
          </div>

          <div className="flex items-center gap-3">
            {onGoToCMS && (
              <button
                onClick={onGoToCMS}
                className="inline-flex items-center gap-1.5 px-3 py-1 bg-slate-800 hover:bg-slate-700 text-amber-400 font-semibold rounded transition border border-slate-700"
              >
                <Settings2 className="w-3.5 h-3.5" />
                Website CMS Manager
              </button>
            )}
            <button
              onClick={onGoToPortal}
              className="inline-flex items-center gap-1.5 px-3 py-1 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold rounded transition shadow-sm"
            >
              <LayoutDashboard className="w-3.5 h-3.5" />
              Return to Admin Portal
              <ArrowRight className="w-3 h-3" />
            </button>
          </div>
        </div>
      )}

      {/* Main Public Navbar */}
      <div className="no-print print:hidden">
        <PublicNavbar
          website={safeWebsite}
          activePage={currentPage}
          onNavigate={handleNavigate}
          onOpenPortal={onGoToPortal}
          onOpenCMS={onGoToCMS}
          isLoggedInAdmin={!!currentUser}
          recruitmentStatus={recruitmentStatus}
        />
      </div>

      {/* Page Body */}
      <main className="flex-1">
        {currentPage === 'home' && (
          <PublicHome website={safeWebsite} db={db} onNavigate={handleNavigate} />
        )}

        {currentPage === 'about' && (
          <PublicAbout website={safeWebsite} onNavigate={handleNavigate} />
        )}

        {currentPage === 'principal-message' && (
          <PublicPrincipalMessage website={safeWebsite} />
        )}

        {currentPage === 'faculty' && (
          <PublicFaculty website={safeWebsite} />
        )}

        {currentPage === 'committee' && (
          <PublicCommittee website={safeWebsite} />
        )}

        {currentPage === 'academics' && (
          <PublicAcademics website={safeWebsite} db={db} onNavigate={handleNavigate} />
        )}

        {currentPage === 'notices' && (
          <PublicNotices website={safeWebsite} db={db} />
        )}

        {(currentPage === 'exam-routine' || currentPage === 'exam-routines') && (
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
            <PublicExamRoutineSection db={db} />
          </div>
        )}

        {currentPage === 'news' && (
          <PublicNews website={safeWebsite} />
        )}

        {currentPage === 'gallery' && (
          <PublicGallery website={safeWebsite} />
        )}

        {currentPage === 'admissions' && (
          <PublicAdmissions website={safeWebsite} db={db} onUpdateDb={onUpdateDb} onNavigate={handleNavigate} />
        )}

        {currentPage === 'results' && (
          <PublicResults db={db} onNavigate={handleNavigate} />
        )}

        {currentPage === 'student-information' && (
          <PublicStudentLookup db={db} />
        )}

        {currentPage === 'contact' && (
          <PublicContact db={db} onUpdateDb={onUpdateDb} />
        )}

        {(currentPage === 'careers' || currentPage === 'job-apply') && (
          recruitmentStatus.isCareersActive ? (
            <PublicJobApplicationView
              db={db}
              onUpdateDb={onUpdateDb}
              onNavigateToAdmitCard={() => handleNavigate('job-admit')}
              onBackToWebsite={() => handleNavigate('home')}
            />
          ) : (
            <InactiveRecruitmentNotice
              type="careers"
              onBackToHome={() => handleNavigate('home')}
              onViewNotices={() => handleNavigate('notices')}
              contactPhone={db?.schoolSettings?.phone || ''}
              contactEmail={db?.schoolSettings?.email || ''}
            />
          )
        )}

        {(currentPage === 'job-admit' || currentPage === 'admit-card') && (
          recruitmentStatus.isAdmitCardActive ? (
            <PublicAdmitCardView
              db={db}
              onNavigateToApply={() => handleNavigate('careers')}
              onBackToWebsite={() => handleNavigate('home')}
            />
          ) : (
            <InactiveRecruitmentNotice
              type="admit_card"
              onBackToHome={() => handleNavigate('home')}
              onViewNotices={() => handleNavigate('notices')}
              contactPhone={db?.schoolSettings?.phone || ''}
              contactEmail={db?.schoolSettings?.email || ''}
            />
          )
        )}

        {customPage && (
          <PublicCustomPage page={customPage} db={db} onNavigate={handleNavigate} />
        )}

        {/* Fallback if route not found and not a custom page */}
        {currentPage !== 'home' &&
          currentPage !== 'about' &&
          currentPage !== 'principal-message' &&
          currentPage !== 'faculty' &&
          currentPage !== 'committee' &&
          currentPage !== 'academics' &&
          currentPage !== 'notices' &&
          currentPage !== 'news' &&
          currentPage !== 'gallery' &&
          currentPage !== 'admissions' &&
          currentPage !== 'results' &&
          currentPage !== 'student-information' &&
          currentPage !== 'contact' &&
          currentPage !== 'careers' &&
          currentPage !== 'job-apply' &&
          currentPage !== 'job-admit' &&
          currentPage !== 'admit-card' &&
          !customPage && (
            <div className="py-24 px-4 text-center">
              <h2 className="text-3xl font-bold text-slate-900">Page Not Found</h2>
              <p className="mt-2 text-slate-500">The requested page could not be located.</p>
              <button
                onClick={() => handleNavigate('home')}
                className="mt-6 px-6 py-2.5 bg-amber-500 hover:bg-amber-600 font-bold text-slate-900 rounded-lg text-sm transition"
              >
                Return to Homepage
              </button>
            </div>
          )}
      </main>

      {/* Main Public Footer */}
      <div className="no-print print:hidden">
        <PublicFooter
          website={safeWebsite}
          onNavigate={handleNavigate}
          onOpenPortal={onGoToPortal}
          onOpenCMS={onGoToCMS}
          recruitmentStatus={recruitmentStatus}
        />
      </div>
    </div>
  );
};
