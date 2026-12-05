import React, { useState } from 'react';
import {
  GraduationCap,
  CheckCircle2,
  Calendar,
  Download,
  Send,
  Phone,
  FileCheck2,
  Sparkles,
  AlertCircle,
  Clock,
  EyeOff,
  ArrowRight,
} from 'lucide-react';
import { WebsiteData, WebsiteAdmissionInquiry } from '../../types/website';
import { AppDatabase } from '../../services/storage';
import { useLanguage } from '../../context/LanguageContext';
import { t, formatNumber, getLocalizedField } from '../../services/i18n';
import { DEFAULT_ADMISSION_CONFIG, getBannerBackgroundStyle } from '../../utils/bannerHelper';
import { getAdmissionStatus } from '../../utils/admissionHelper';

interface PublicAdmissionsProps {
  website: WebsiteData;
  db: AppDatabase;
  onUpdateDb: (updated: AppDatabase) => void;
  onNavigate: (page: string) => void;
}

export const PublicAdmissions: React.FC<PublicAdmissionsProps> = ({
  website,
  db,
  onUpdateDb,
  onNavigate
}) => {
  const { language } = useLanguage();
  const { settings, downloads } = website;

  const admissionConfig = website.admissionConfig || website.settings?.admissionConfig || DEFAULT_ADMISSION_CONFIG;
  const admissionStatus = getAdmissionStatus(admissionConfig, settings);
  const banner = admissionConfig.banner;
  const bannerStyle = getBannerBackgroundStyle(banner, 'emerald');

  const bannerTitle = language === 'bn'
    ? (banner?.titleBn || banner?.title || t('admissions.heading', language))
    : (banner?.title || t('admissions.heading', language));

  const bannerSubtitle = language === 'bn'
    ? (banner?.subtitleBn || banner?.subtitle || t('admissions.subheading', language))
    : (banner?.subtitle || t('admissions.subheading', language));

  const bannerBadge = language === 'bn'
    ? (!admissionStatus.isOpen
        ? (admissionStatus.state === 'scheduled_future' ? 'শীঘ্রই শুরু হবে' : 'ভর্তি আবেদন বন্ধ')
        : (banner?.badgeBn || banner?.badge || t('admissions.badge', language)))
    : (!admissionStatus.isOpen
        ? (admissionStatus.state === 'scheduled_future' ? `Opens ${admissionStatus.startDate || 'Soon'}` : 'Admissions Closed')
        : (banner?.badge || t('admissions.badge', language)));

  const eligibilityTitle = language === 'bn'
    ? (admissionConfig.eligibilityTitleBn || admissionConfig.eligibilityTitle || 'ভর্তির যোগ্যতা ও শর্তাবলী')
    : (admissionConfig.eligibilityTitle || 'Eligibility Criteria');

  const eligibilityDesc = language === 'bn'
    ? (admissionConfig.eligibilityDescriptionBn || admissionConfig.eligibilityDescription || '১ম শ্রেণি থেকে ৯ম শ্রেণিতে সরকারি নীতিমালা অনুযায়ী বয়সসীমা প্রযোজ্য। একাদশ শ্রেণির জন্য এসএসসি পরীক্ষায় ন্যূনতম জিপিএ শর্ত পূরণ করতে হবে।')
    : (admissionConfig.eligibilityDescription || 'Students applying for Class 1 through Class 9 must fulfill the age criteria set by the Ministry of Education. Class 11 admission follows board GPA qualification in SSC.');

  const importantDatesTitle = language === 'bn'
    ? (admissionConfig.importantDatesTitleBn || admissionConfig.importantDatesTitle || 'জরুরি সময়সূচি')
    : (admissionConfig.importantDatesTitle || 'Important Dates');

  const importantDates = admissionConfig.importantDates && admissionConfig.importantDates.length > 0
    ? admissionConfig.importantDates
    : DEFAULT_ADMISSION_CONFIG.importantDates;

  const requiredDocsTitle = language === 'bn'
    ? (admissionConfig.requiredDocumentsTitleBn || admissionConfig.requiredDocumentsTitle || 'প্রয়োজনীয় কাগজপত্র')
    : (admissionConfig.requiredDocumentsTitle || 'Required Documents');

  const requiredDocs = admissionConfig.requiredDocuments && admissionConfig.requiredDocuments.length > 0
    ? admissionConfig.requiredDocuments
    : DEFAULT_ADMISSION_CONFIG.requiredDocuments;

  // Dynamic Academic Sessions
  const availableSessions = React.useMemo(() => {
    const list: string[] = [];
    if (db.schoolSettings?.currentAcademicYear) {
      list.push(String(db.schoolSettings.currentAcademicYear));
    }
    if (db.academicYears && Array.isArray(db.academicYears)) {
      db.academicYears.forEach(y => {
        if (y.year && !list.includes(String(y.year))) {
          list.push(String(y.year));
        }
      });
    }
    ['2025', '2026', '2027', '2028'].forEach(y => {
      if (!list.includes(y)) list.push(y);
    });
    return list;
  }, [db.academicYears, db.schoolSettings]);

  const defaultSession = db.schoolSettings?.currentAcademicYear || availableSessions[0] || '2026';

  // Helper to determine if a class requires Group / Department selection (Science, Humanities, Business Studies)
  const isGroupEligibleClass = (className: string): boolean => {
    if (!className) return false;
    const s = className.toLowerCase().trim();
    return (
      /\b(9|10|11|12)\b/.test(s) ||
      s.includes('nine') ||
      s.includes('ten') ||
      s.includes('eleven') ||
      s.includes('twelve') ||
      s.includes('নবম') ||
      s.includes('দশম') ||
      s.includes('একাদশ') ||
      s.includes('দ্বাদশ') ||
      s.includes('hsc') ||
      s.includes('college') ||
      s.includes('ssc') ||
      s.includes('commerce') ||
      s.includes('science') ||
      s.includes('humanities')
    );
  };

  // Form state
  const [formData, setFormData] = useState({
    session: defaultSession,
    studentName: '',
    gender: 'Male',
    dateOfBirth: '2015-01-01',
    applyingClass: db.classes[0]?.nameEn || 'Class 6',
    group: 'Science',
    shiftPreference: 'Morning Shift',
    fatherName: '',
    motherName: '',
    hasLegalGuardian: false,
    legalGuardianName: '',
    guardianPhone: '+880 17',
    guardianEmail: '',
    address: '',
    previousSchool: ''
  });

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submittedId, setSubmittedId] = useState<string | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.studentName.trim() || !formData.guardianPhone.trim()) {
      alert(language === 'bn' ? 'অনুগ্রহ করে শিক্ষার্থীর পূর্ণ নাম এবং অভিভাবকের মোবাইল নম্বর দিন।' : 'Please fill out student full name and guardian phone number.');
      return;
    }

    if (!formData.fatherName.trim() || !formData.motherName.trim()) {
      alert(language === 'bn' ? 'অনুগ্রহ করে পিতা ও মাতার পূর্ণ নাম প্রদান করুন।' : "Please fill out Father's and Mother's full name.");
      return;
    }

    if (formData.hasLegalGuardian && !formData.legalGuardianName.trim()) {
      alert(language === 'bn' ? 'অনুগ্রহ করে আইনসম্মত অভিভাবকের নাম প্রদান করুন।' : 'Please fill out Legal Guardian name.');
      return;
    }

    if (isGroupEligibleClass(formData.applyingClass) && !formData.group.trim()) {
      alert(language === 'bn' ? 'অনুগ্রহ করে শাখা / বিভাগ (বিজ্ঞান, মানবিক বা ব্যবসায় শিক্ষা) নির্বাচন করুন।' : 'Please select a Group / Academic Stream.');
      return;
    }

    setIsSubmitting(true);
    setTimeout(() => {
      const newInquiryId = `INQ-${formData.session || new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;
      const resolvedGuardian = formData.hasLegalGuardian && formData.legalGuardianName.trim()
        ? formData.legalGuardianName.trim()
        : (formData.fatherName.trim() || formData.motherName.trim() || 'Parent/Guardian');

      const isEligibleForGroup = isGroupEligibleClass(formData.applyingClass);

      const newInquiry: WebsiteAdmissionInquiry = {
        id: `inq-${Date.now()}`,
        studentName: formData.studentName.trim(),
        gender: formData.gender,
        dateOfBirth: formData.dateOfBirth,
        session: formData.session,
        academicYear: formData.session,
        applyingClass: formData.applyingClass,
        group: isEligibleForGroup ? (formData.group || 'Science') : undefined,
        shiftPreference: formData.shiftPreference,
        fatherName: formData.fatherName.trim(),
        motherName: formData.motherName.trim(),
        hasLegalGuardian: formData.hasLegalGuardian,
        legalGuardianName: formData.hasLegalGuardian ? formData.legalGuardianName.trim() : undefined,
        guardianName: resolvedGuardian,
        guardianPhone: formData.guardianPhone.trim(),
        guardianEmail: formData.guardianEmail.trim() || undefined,
        address: formData.address.trim(),
        previousSchool: formData.previousSchool.trim() || undefined,
        submittedAt: new Date().toISOString().replace('T', ' ').substring(0, 16),
        status: 'pending'
      };

      const updatedWebsite: WebsiteData = {
        ...website,
        admissionInquiries: [newInquiry, ...(website.admissionInquiries || [])]
      };

      const updatedDb: AppDatabase = {
        ...db,
        website: updatedWebsite
      };

      onUpdateDb(updatedDb);
      setIsSubmitting(false);
      setSubmittedId(newInquiryId);
      setFormData({
        session: defaultSession,
        studentName: '',
        gender: 'Male',
        dateOfBirth: '2015-01-01',
        applyingClass: db.classes[0]?.nameEn || 'Class 6',
        group: 'Science',
        shiftPreference: 'Morning Shift',
        fatherName: '',
        motherName: '',
        hasLegalGuardian: false,
        legalGuardianName: '',
        guardianPhone: '+880 17',
        guardianEmail: '',
        address: '',
        previousSchool: ''
      });
    }, 600);
  };

  return (
    <div className="w-full min-h-screen">
      {/* Full-Width Dynamic Customizable Hero Banner */}
      <div
        className={`w-full py-12 sm:py-16 px-4 sm:px-6 lg:px-8 border-b border-slate-800/20 text-white ${bannerStyle.className}`}
        style={bannerStyle.style}
      >
        <div className="max-w-7xl mx-auto text-center flex flex-col items-center justify-center space-y-3">
          {bannerBadge && (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-white/20 text-white backdrop-blur-xs border border-white/20">
              <Sparkles className="w-3.5 h-3.5 text-amber-300" />
              {bannerBadge}
            </span>
          )}
          <h1 className="text-3xl sm:text-4xl lg:text-5xl font-black text-white tracking-tight drop-shadow-xs max-w-4xl mx-auto">
            {bannerTitle}
          </h1>
          <p className="text-xs sm:text-sm lg:text-base text-slate-200 font-medium leading-relaxed max-w-2xl mx-auto">
            {bannerSubtitle}
          </p>
        </div>
      </div>

      {/* Main Content Sections */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14 space-y-12">
        {/* Overview & Key Dates Grid */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* Card 1: Eligibility Criteria */}
        <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200 space-y-3 hover:shadow-xs transition">
          <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center font-bold">
            <CheckCircle2 className="w-5 h-5" />
          </div>
          <h3 className="font-extrabold text-slate-900 text-sm">
            {eligibilityTitle}
          </h3>
          <p className="text-xs text-slate-600 leading-relaxed whitespace-pre-line">
            {eligibilityDesc}
          </p>
        </div>

        {/* Card 2: Important Dates */}
        <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200 space-y-3 hover:shadow-xs transition">
          <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center font-bold">
            <Calendar className="w-5 h-5" />
          </div>
          <h3 className="font-extrabold text-slate-900 text-sm">
            {importantDatesTitle}
          </h3>
          <div className="text-xs text-slate-600 leading-relaxed space-y-1.5">
            {importantDates.map((item, idx) => (
              <div key={item.id || idx} className="flex items-start gap-1.5">
                <span className="text-emerald-600 font-bold">•</span>
                <div>
                  <span className="font-semibold text-slate-800">{item.event}: </span>
                  <span className="text-slate-600 font-mono text-[11px]">{item.date}</span>
                </div>
              </div>
            ))}
            {admissionConfig.importantDatesNote && (
              <p className="text-[10px] text-slate-400 pt-2 italic border-t border-slate-100">
                {admissionConfig.importantDatesNote}
              </p>
            )}
          </div>
        </div>

        {/* Card 3: Required Documents */}
        <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200 space-y-3 hover:shadow-xs transition">
          <div className="w-10 h-10 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center font-bold">
            <FileCheck2 className="w-5 h-5" />
          </div>
          <h3 className="font-extrabold text-slate-900 text-sm">
            {requiredDocsTitle}
          </h3>
          <div className="text-xs text-slate-600 leading-relaxed space-y-1.5">
            {requiredDocs.map((doc, idx) => (
              <div key={doc.id || idx} className="flex items-start gap-1.5">
                <span className="text-purple-600 font-bold">•</span>
                <div>
                  <span className="font-semibold text-slate-800">{doc.title}</span>
                  {doc.note && (
                    <span className="text-slate-500 text-[11px] block">{doc.note}</span>
                  )}
                </div>
              </div>
            ))}
            {admissionConfig.requiredDocumentsNote && (
              <p className="text-[10px] text-slate-400 pt-2 italic border-t border-slate-100">
                {admissionConfig.requiredDocumentsNote}
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Main Section: Application Form and Guidelines */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left Column: Online Inquiry & Application Form OR Closed Notice */}
        <div className="lg:col-span-7 bg-white rounded-2xl shadow-sm border border-slate-200 p-6 sm:p-8 space-y-6">
          {!admissionStatus.isOpen ? (
            /* ADMISSION CLOSED NOTICE */
            <div className="py-6 sm:py-10 text-center space-y-5 animate-in fade-in duration-200">
              <div className="w-16 h-16 rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center mx-auto shadow-xs border border-amber-200">
                <AlertCircle className="w-8 h-8" />
              </div>

              <div className="space-y-2 max-w-lg mx-auto">
                <span className="text-[11px] font-extrabold uppercase tracking-wider px-3 py-1 rounded-full bg-amber-100 text-amber-900 border border-amber-300 inline-block">
                  {admissionStatus.state === 'scheduled_future'
                    ? (language === 'bn' ? 'ভর্তি কার্যক্রম শীঘ্রই শুরু হবে' : 'Admission Scheduled to Open Soon')
                    : admissionStatus.state === 'expired'
                    ? (language === 'bn' ? 'ভর্তি আবেদনের সময়সীমা সমাপ্ত' : 'Admission Application Deadline Passed')
                    : (language === 'bn' ? 'অনলাইন ভর্তি আবেদন বন্ধ' : 'Online Admission Closed')}
                </span>

                <h3 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
                  {language === 'bn' ? 'অনলাইন আবেদন বর্তমানে স্থগিত রয়েছে' : 'Online Applications Currently Closed'}
                </h3>

                <p className="text-xs sm:text-sm text-slate-600 leading-relaxed font-medium">
                  {language === 'bn'
                    ? (admissionStatus.messageBn || admissionStatus.message)
                    : admissionStatus.message}
                </p>
              </div>

              {/* Schedule Details if specified */}
              {(admissionStatus.startDate || admissionStatus.endDate) && (
                <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl max-w-md mx-auto text-xs space-y-2 text-left shadow-2xs">
                  <div className="font-bold text-slate-800 text-[11px] uppercase tracking-wider text-center border-b border-slate-200 pb-1.5 flex items-center justify-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5 text-blue-600" />
                    <span>{language === 'bn' ? 'আবেদন সময়সূচি ও ডেডলাইন' : 'Application Window Schedule'}</span>
                  </div>
                  {admissionStatus.startDate && (
                    <div className="flex justify-between items-center text-slate-700">
                      <span>{language === 'bn' ? 'আবেদন শুরুর তারিখ:' : 'Application Start Date:'}</span>
                      <strong className="font-mono text-emerald-700 font-bold">{admissionStatus.startDate}</strong>
                    </div>
                  )}
                  {admissionStatus.endDate && (
                    <div className="flex justify-between items-center text-slate-700">
                      <span>{language === 'bn' ? 'আবেদনের শেষ তারিখ (ডেডলাইন):' : 'Closing Deadline:'}</span>
                      <strong className="font-mono text-rose-700 font-bold">{admissionStatus.endDate}</strong>
                    </div>
                  )}
                </div>
              )}

              {/* Direct helpline buttons */}
              <div className="pt-4 border-t border-slate-100 flex flex-col sm:flex-row items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => onNavigate('contact')}
                  className="w-full sm:w-auto px-5 py-2.5 bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs rounded-xl shadow-xs transition flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Phone className="w-3.5 h-3.5 text-amber-400" />
                  <span>{language === 'bn' ? 'অফিসে যোগাযোগ করুন' : 'Contact Admissions Office'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('notices')}
                  className="w-full sm:w-auto px-5 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-xs rounded-xl transition flex items-center justify-center gap-2 cursor-pointer"
                >
                  <span>{language === 'bn' ? 'ভর্তি সংক্রান্ত বিজ্ঞপ্তি' : 'View Official Circulars'}</span>
                </button>
              </div>
            </div>
          ) : (
            <>
              <div className="border-b border-slate-100 pb-3 flex items-center justify-between">
            <div>
              <h3 className="text-base sm:text-lg font-extrabold text-slate-900 flex items-center gap-2">
                <GraduationCap className="w-5 h-5 text-emerald-600" />
                <span>{t('admissions.form_title', language)}</span>
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                {t('admissions.form_desc', language)}
              </p>
            </div>
            <span className="text-[10px] font-bold uppercase tracking-wider bg-emerald-50 text-emerald-700 px-2.5 py-1 rounded-full">
              {language === 'bn' ? `সেশন ${formatNumber(formData.session, language)}` : `Session ${formData.session}`}
            </span>
          </div>

          {submittedId && (
            <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-900 space-y-1">
              <div className="flex items-center gap-2 font-bold text-sm">
                <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                <span>{t('admissions.success_heading', language)}</span>
              </div>
              <p className="text-xs text-emerald-800">
                {t('admissions.success_message', language)} <strong className="font-mono">{formatNumber(submittedId, language)}</strong>
              </p>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* Academic Session Selector */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {t('admissions.session', language)}
                </label>
                <select
                  required
                  value={formData.session}
                  onChange={e => setFormData({ ...formData, session: e.target.value })}
                  className="w-full text-xs p-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:outline-hidden focus:border-emerald-500 focus:bg-white font-semibold text-slate-800"
                >
                  {availableSessions.map(sess => (
                    <option key={sess} value={sess}>
                      {language === 'bn' ? `সেশন ${formatNumber(sess, language)}` : `Session ${sess}`}
                    </option>
                  ))}
                </select>
              </div>

              {/* Student Name */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {t('admissions.student_name', language)}
                </label>
                <input
                  type="text"
                  required
                  placeholder={language === 'bn' ? 'যেমন: তানভীর হোসেন' : 'e.g. Tanvir Hossain'}
                  value={formData.studentName}
                  onChange={e => setFormData({ ...formData, studentName: e.target.value })}
                  className="w-full text-xs p-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:outline-hidden focus:border-blue-500 focus:bg-white font-medium"
                />
              </div>

              {/* Gender */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {t('admissions.gender', language)}
                </label>
                <select
                  value={formData.gender}
                  onChange={e => setFormData({ ...formData, gender: e.target.value })}
                  className="w-full text-xs p-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:outline-hidden focus:border-blue-500 focus:bg-white font-medium"
                >
                  <option value="Male">{language === 'bn' ? 'পুরুষ' : 'Male'}</option>
                  <option value="Female">{language === 'bn' ? 'মহিলা' : 'Female'}</option>
                  <option value="Other">{language === 'bn' ? 'অন্যান্য' : 'Other'}</option>
                </select>
              </div>

              {/* Date of Birth */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {t('admissions.dob', language)}
                </label>
                <input
                  type="date"
                  required
                  value={formData.dateOfBirth}
                  onChange={e => setFormData({ ...formData, dateOfBirth: e.target.value })}
                  className="w-full text-xs p-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:outline-hidden focus:border-blue-500 focus:bg-white font-medium"
                />
              </div>

              {/* Applying Class */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {t('admissions.applying_class', language)}
                </label>
                <select
                  value={formData.applyingClass}
                  onChange={e => {
                    const nextClass = e.target.value;
                    const eligible = isGroupEligibleClass(nextClass);
                    setFormData({
                      ...formData,
                      applyingClass: nextClass,
                      group: eligible ? (formData.group || 'Science') : ''
                    });
                  }}
                  className="w-full text-xs p-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:outline-hidden focus:border-blue-500 focus:bg-white font-medium"
                >
                  {db.classes.map(c => (
                    <option key={c.id} value={c.nameEn}>
                      {language === 'bn' ? (c.nameBn || c.nameEn) : (c.nameEn || c.nameBn)}
                    </option>
                  ))}
                  <option value="Class 9">
                    {language === 'bn' ? 'নবম শ্রেণি (Class 9)' : 'Class 9'}
                  </option>
                  <option value="Class 10">
                    {language === 'bn' ? 'দশম শ্রেণি (Class 10)' : 'Class 10'}
                  </option>
                  <option value="Class 11">
                    {language === 'bn' ? 'একাদশ শ্রেণি (Class 11 / College)' : 'Class 11 / College'}
                  </option>
                  <option value="Class 12">
                    {language === 'bn' ? 'দ্বাদশ শ্রেণি (Class 12 / College)' : 'Class 12 / College'}
                  </option>
                </select>
              </div>

              {/* Conditional Group / Department Selector */}
              {isGroupEligibleClass(formData.applyingClass) && (
                <div className="transition-all duration-300">
                  <label className="block text-xs font-semibold text-indigo-900 mb-1 flex items-center justify-between">
                    <span>{t('admissions.group', language)}</span>
                    <span className="text-[10px] font-bold text-indigo-700 bg-indigo-100/80 px-2 py-0.5 rounded-full">
                      {language === 'bn' ? 'বাধ্যতামূলক' : 'Required'}
                    </span>
                  </label>
                  <select
                    required
                    value={formData.group}
                    onChange={e => setFormData({ ...formData, group: e.target.value })}
                    className="w-full text-xs p-2.5 bg-indigo-50/60 border border-indigo-200 rounded-xl focus:outline-hidden focus:border-indigo-500 focus:bg-white font-semibold text-indigo-950"
                  >
                    <option value="Science">{t('admissions.group_science', language)}</option>
                    <option value="Humanities">{t('admissions.group_humanities', language)}</option>
                    <option value="Business Studies">{t('admissions.group_business', language)}</option>
                  </select>
                </div>
              )}

              {/* Preferred Shift */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {t('admissions.shift', language)}
                </label>
                <select
                  value={formData.shiftPreference}
                  onChange={e => setFormData({ ...formData, shiftPreference: e.target.value })}
                  className="w-full text-xs p-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:outline-hidden focus:border-blue-500 focus:bg-white font-medium"
                >
                  {db.shifts.map(sh => (
                    <option key={sh.id} value={sh.name}>
                      {getLocalizedField(sh, 'name', language)} ({formatNumber(sh.startTime || '07:30 AM', language)})
                    </option>
                  ))}
                </select>
              </div>

              {/* Father's Full Name */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {t('admissions.father_name', language)}
                </label>
                <input
                  type="text"
                  required
                  placeholder={language === 'bn' ? 'যেমন: মো: রফিকুল ইসলাম' : 'e.g. Md. Rafiqul Islam'}
                  value={formData.fatherName}
                  onChange={e => setFormData({ ...formData, fatherName: e.target.value })}
                  className="w-full text-xs p-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:outline-hidden focus:border-blue-500 focus:bg-white font-medium"
                />
              </div>

              {/* Mother's Full Name */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {t('admissions.mother_name', language)}
                </label>
                <input
                  type="text"
                  required
                  placeholder={language === 'bn' ? 'যেমন: বেগম ফাতেমা আক্তার' : 'e.g. Begum Fatema Akhter'}
                  value={formData.motherName}
                  onChange={e => setFormData({ ...formData, motherName: e.target.value })}
                  className="w-full text-xs p-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:outline-hidden focus:border-blue-500 focus:bg-white font-medium"
                />
              </div>

              {/* Living with Legal Guardian Checkbox & Input */}
              <div className="sm:col-span-2 bg-slate-50/80 p-3 rounded-xl border border-slate-200 space-y-2">
                <label className="flex items-center gap-2.5 text-xs font-semibold text-slate-700 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={formData.hasLegalGuardian}
                    onChange={e => setFormData({ ...formData, hasLegalGuardian: e.target.checked })}
                    className="w-4 h-4 text-emerald-600 rounded border-slate-300 focus:ring-emerald-500 cursor-pointer"
                  />
                  <span>{t('admissions.has_legal_guardian', language)}</span>
                </label>

                {formData.hasLegalGuardian && (
                  <div className="pt-1.5 transition-all">
                    <label className="block text-xs font-semibold text-emerald-900 mb-1">
                      {t('admissions.legal_guardian_name', language)}
                    </label>
                    <input
                      type="text"
                      required={formData.hasLegalGuardian}
                      placeholder={language === 'bn' ? 'আইনসম্মত অভিভাবকের নাম ও সম্পর্ক (যেমন: মোহাম্মদ করিম - চাচা)' : 'e.g. Mohammad Karim (Uncle / Legal Guardian)'}
                      value={formData.legalGuardianName}
                      onChange={e => setFormData({ ...formData, legalGuardianName: e.target.value })}
                      className="w-full text-xs p-2.5 bg-white border border-emerald-300 rounded-xl focus:outline-hidden focus:border-emerald-500 font-medium"
                    />
                  </div>
                )}
              </div>

              {/* Guardian Phone */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {t('admissions.guardian_phone', language)}
                </label>
                <input
                  type="tel"
                  required
                  placeholder="+880 1711-000000"
                  value={formData.guardianPhone}
                  onChange={e => setFormData({ ...formData, guardianPhone: e.target.value })}
                  className="w-full text-xs p-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:outline-hidden focus:border-blue-500 focus:bg-white font-medium font-mono"
                />
              </div>

              {/* Guardian Email */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {t('admissions.guardian_email', language)}
                </label>
                <input
                  type="email"
                  placeholder="parent@example.com"
                  value={formData.guardianEmail}
                  onChange={e => setFormData({ ...formData, guardianEmail: e.target.value })}
                  className="w-full text-xs p-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:outline-hidden focus:border-blue-500 focus:bg-white font-medium"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {t('admissions.prev_school', language)}
              </label>
              <input
                type="text"
                placeholder={language === 'bn' ? 'পূর্ববর্তী বিদ্যালয়ের নাম' : 'e.g. Government Laboratory High School'}
                value={formData.previousSchool}
                onChange={e => setFormData({ ...formData, previousSchool: e.target.value })}
                className="w-full text-xs p-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:outline-hidden focus:border-blue-500 focus:bg-white font-medium"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {t('admissions.address', language)}
              </label>
              <textarea
                rows={2}
                required
                placeholder={language === 'bn' ? 'বাসা, সড়ক, এলাকা, জেলা' : 'House, Road, Area, Dhaka'}
                value={formData.address}
                onChange={e => setFormData({ ...formData, address: e.target.value })}
                className="w-full text-xs p-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:outline-hidden focus:border-blue-500 focus:bg-white font-medium"
              />
            </div>

            <div className="pt-2">
              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full sm:w-auto bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold text-xs px-6 py-3 rounded-xl shadow-md flex items-center justify-center gap-2 cursor-pointer transition-colors"
              >
                <Send className="w-4 h-4" />
                <span>
                  {isSubmitting
                    ? (language === 'bn' ? 'ফর্ম পাঠানো হচ্ছে...' : 'Submitting Application...')
                    : t('admissions.submit_btn', language)}
                </span>
              </button>
            </div>
          </form>
        </>
      )}
    </div>

        {/* Right Column: Download Form & Help */}
        <div className="lg:col-span-5 space-y-6">
          {/* Download Box */}
          <div className="bg-gradient-to-br from-blue-900 to-indigo-950 text-white rounded-2xl p-6 sm:p-7 shadow-md space-y-4">
            <span className="bg-blue-500/25 text-blue-300 text-[10px] font-bold px-2.5 py-0.5 rounded-full uppercase tracking-wider">
              {language === 'bn' ? 'অফলাইন আবেদন' : 'Offline Registration'}
            </span>

            <h3 className="text-lg font-black tracking-tight text-white">
              {language === 'bn' ? 'কাগজের ভর্তি ফরম প্রয়োজন?' : 'Prefer Paper Application Form?'}
            </h3>

            <p className="text-xs text-slate-300 leading-relaxed">
              {language === 'bn'
                ? 'বিদ্যালয়ের অফিশিয়াল ভর্তি ফরম (পিডিএফ) ডাউনলোড করে প্রিন্ট করুন এবং পূরণ করে প্রয়োজনীয় কাগজপত্রসহ বিদ্যালয় কাউন্টারে জমা দিন।'
                : 'Download the official printable Admission Application Form (PDF). Fill it out manually and submit it directly to the school administrative counter along with the required documents.'}
            </p>

            <div className="pt-2">
              <button
                onClick={() => onNavigate('results')}
                className="w-full bg-white text-slate-900 hover:bg-slate-100 font-extrabold text-xs px-4 py-2.5 rounded-xl flex items-center justify-center gap-2 shadow-sm transition-colors cursor-pointer"
              >
                <Download className="w-4 h-4 text-blue-600" />
                <span>{language === 'bn' ? 'ডাউনলোড সেকশনে যান' : 'Go to Downloads Section'}</span>
              </button>
            </div>
          </div>

          {/* Admission Contact Help */}
          <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-6 space-y-3.5">
            <h4 className="font-extrabold text-slate-900 text-sm border-b border-slate-100 pb-2.5 flex items-center gap-2">
              <Phone className="w-4 h-4 text-blue-600" />
              <span>{language === 'bn' ? 'ভর্তি তথ্য ও হেল্পডেস্ক' : 'Admission Helpdesk'}</span>
            </h4>

            <div className="text-xs text-slate-600 space-y-2">
              <p>
                {language === 'bn'
                  ? 'ফি, পরিবহন সুবিধা কিংবা ভর্তি পরীক্ষা সংক্রান্ত যেকোনো তথ্যের জন্য আমাদের কাউন্সেলরদের সাথে যোগাযোগ করুন।'
                  : 'Have questions regarding fees, transport coverage, or examination formats? Our admission counselors are available during school hours.'}
              </p>
              <div className="bg-slate-50 p-3 rounded-xl space-y-1 font-mono text-[11px] text-slate-700">
                <div>
                  <strong>{language === 'bn' ? 'সরাসরি হটলাইন:' : 'Direct Hotline:'}</strong> {formatNumber(settings.phone, language)}
                </div>
                <div>
                  <strong>{language === 'bn' ? 'অনুসন্ধান ইমেইল:' : 'Inquiry Email:'}</strong> {settings.email}
                </div>
                <div>
                  <strong>{language === 'bn' ? 'দাপ্তরিক সময়সূচি:' : 'Office Hours:'}</strong> {getLocalizedField(settings, 'openingHours', language)}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
  );
};
