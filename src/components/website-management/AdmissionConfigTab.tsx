import React, { useState } from 'react';
import {
  Save,
  CheckCircle2,
  Calendar,
  FileCheck2,
  Plus,
  Trash2,
  Sparkles,
  GraduationCap,
  RotateCcw,
  Clock,
  AlertCircle,
  EyeOff,
  Eye,
} from 'lucide-react';
import { WebsiteData, AdmissionConfig, AdmissionDateItem, AdmissionDocumentItem } from '../../types/website';
import { DEFAULT_ADMISSION_CONFIG } from '../../utils/bannerHelper';
import { getAdmissionStatus } from '../../utils/admissionHelper';
import { BannerColorPicker } from './BannerColorPicker';

interface AdmissionConfigTabProps {
  website: WebsiteData;
  onSave: (updatedWebsite: WebsiteData, msg?: string) => void;
}

export const AdmissionConfigTab: React.FC<AdmissionConfigTabProps> = ({
  website,
  onSave,
}) => {
  const initialConfig: AdmissionConfig = website.admissionConfig || website.settings?.admissionConfig || DEFAULT_ADMISSION_CONFIG;
  const [config, setConfig] = useState<AdmissionConfig>({
    banner: {
      title: initialConfig.banner?.title || DEFAULT_ADMISSION_CONFIG.banner?.title || 'Online Admission & Enrollment',
      subtitle: initialConfig.banner?.subtitle || DEFAULT_ADMISSION_CONFIG.banner?.subtitle || 'Join an inspiring community dedicated to intellectual achievement, ethical leadership, and holistic student growth.',
      badge: initialConfig.banner?.badge || 'Admissions Open 2026-27',
      bgType: initialConfig.banner?.bgType || 'gradient',
      presetId: initialConfig.banner?.presetId || 'emerald',
      bgGradient: initialConfig.banner?.bgGradient || DEFAULT_ADMISSION_CONFIG.banner?.bgGradient,
      bgColor: initialConfig.banner?.bgColor || '#065f46',
    },
    isPublished: initialConfig.isPublished !== undefined
      ? initialConfig.isPublished
      : (website.settings?.admissionsOpen !== false),
    startDate: initialConfig.startDate || '',
    endDate: initialConfig.endDate || '',
    closedMessage: initialConfig.closedMessage || 'Online admission applications are currently closed. For inquiries, please contact our admissions office.',
    closedMessageBn: initialConfig.closedMessageBn || 'অনলাইন ভর্তি আবেদন কার্যক্রম বর্তমানে বন্ধ রয়েছে। বিস্তারিত তথ্যের জন্য সরাসরি বিদ্যালয় অফিসে যোগাযোগ করুন।',
    sessionText: initialConfig.sessionText || 'Session 2026-2027',
    eligibilityTitle: initialConfig.eligibilityTitle || 'Eligibility Criteria',
    eligibilityDescription: initialConfig.eligibilityDescription || DEFAULT_ADMISSION_CONFIG.eligibilityDescription,
    importantDatesTitle: initialConfig.importantDatesTitle || 'Important Dates',
    importantDates: initialConfig.importantDates && initialConfig.importantDates.length > 0
      ? initialConfig.importantDates
      : DEFAULT_ADMISSION_CONFIG.importantDates,
    importantDatesNote: initialConfig.importantDatesNote || DEFAULT_ADMISSION_CONFIG.importantDatesNote,
    requiredDocumentsTitle: initialConfig.requiredDocumentsTitle || 'Required Documents',
    requiredDocuments: initialConfig.requiredDocuments && initialConfig.requiredDocuments.length > 0
      ? initialConfig.requiredDocuments
      : DEFAULT_ADMISSION_CONFIG.requiredDocuments,
    requiredDocumentsNote: initialConfig.requiredDocumentsNote || DEFAULT_ADMISSION_CONFIG.requiredDocumentsNote,
  });

  const [savedSuccess, setSavedSuccess] = useState(false);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const updatedWebsite: WebsiteData = {
      ...website,
      admissionConfig: config,
      settings: {
        ...website.settings,
        admissionConfig: config,
        admissionsOpen: config.isPublished !== false,
      },
    };
    onSave(updatedWebsite, 'Online Admission configuration and scheduling saved successfully!');
    setSavedSuccess(true);
    setTimeout(() => setSavedSuccess(false), 3000);
  };

  const handleAddDateItem = () => {
    const newItem: AdmissionDateItem = {
      id: `date-${Date.now()}`,
      event: 'New Event / Milestone',
      date: 'Date / Deadline',
    };
    setConfig(prev => ({
      ...prev,
      importantDates: [...prev.importantDates, newItem],
    }));
  };

  const handleUpdateDateItem = (index: number, updated: AdmissionDateItem) => {
    setConfig(prev => {
      const dates = [...prev.importantDates];
      dates[index] = updated;
      return { ...prev, importantDates: dates };
    });
  };

  const handleDeleteDateItem = (index: number) => {
    setConfig(prev => ({
      ...prev,
      importantDates: prev.importantDates.filter((_, i) => i !== index),
    }));
  };

  const handleAddDocItem = () => {
    const newItem: AdmissionDocumentItem = {
      id: `doc-${Date.now()}`,
      title: 'Document Requirement',
      note: 'Submission notes or specification',
    };
    setConfig(prev => ({
      ...prev,
      requiredDocuments: [...prev.requiredDocuments, newItem],
    }));
  };

  const handleUpdateDocItem = (index: number, updated: AdmissionDocumentItem) => {
    setConfig(prev => {
      const docs = [...prev.requiredDocuments];
      docs[index] = updated;
      return { ...prev, requiredDocuments: docs };
    });
  };

  const handleDeleteDocItem = (index: number) => {
    setConfig(prev => ({
      ...prev,
      requiredDocuments: prev.requiredDocuments.filter((_, i) => i !== index),
    }));
  };

  const handleResetDefaults = () => {
    if (window.confirm('Reset Online Admission settings to default values?')) {
      setConfig(DEFAULT_ADMISSION_CONFIG);
    }
  };

  return (
    <form onSubmit={handleSave} className="bg-white rounded-xl shadow-sm border border-slate-200 p-6 space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-100">
        <div>
          <div className="flex items-center gap-2">
            <GraduationCap className="w-5 h-5 text-emerald-600" />
            <h3 className="text-lg font-bold text-slate-900">Online Admission Configuration</h3>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Customize the public Admission page banner, eligibility criteria, application timeline dates, and required documents checklist.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleResetDefaults}
            className="px-3.5 py-2 rounded-xl text-xs font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 transition flex items-center gap-1.5 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset Defaults
          </button>
          <button
            type="submit"
            className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl flex items-center gap-2 transition shadow-sm cursor-pointer"
          >
            <Save className="w-4 h-4 text-amber-300" />
            Save Admission Settings
          </button>
        </div>
      </div>

      {savedSuccess && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl text-xs font-bold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          Online Admission publishing controls, schedule, and checklist updated successfully!
        </div>
      )}

      {/* SECTION 1: DYNAMIC PUBLISH & SCHEDULED DATE CONTROLS */}
      {(() => {
        const liveStatus = getAdmissionStatus(config, website.settings);
        return (
          <div className="bg-slate-50 border border-slate-200 rounded-2xl p-5 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200/80 pb-3">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center font-bold">
                  <GraduationCap className="w-4 h-4" />
                </div>
                <div>
                  <h4 className="text-sm font-extrabold text-slate-900">
                    1. Online Admission Status & Automatic Scheduling
                  </h4>
                  <p className="text-[11px] text-slate-500">
                    Control form visibility, application start dates, submission deadlines, and offline notices.
                  </p>
                </div>
              </div>

              {/* Live Status Badge */}
              <div className="flex items-center gap-1.5 shrink-0">
                {liveStatus.isOpen ? (
                  <span className="inline-flex items-center gap-1.5 bg-emerald-100 text-emerald-800 text-xs font-bold px-3 py-1 rounded-full border border-emerald-300">
                    <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
                    <span>Active & Accepting Applications</span>
                  </span>
                ) : liveStatus.state === 'scheduled_future' ? (
                  <span className="inline-flex items-center gap-1.5 bg-amber-100 text-amber-900 text-xs font-bold px-3 py-1 rounded-full border border-amber-300">
                    <Clock className="w-3.5 h-3.5 text-amber-600" />
                    <span>Scheduled (Opens {config.startDate})</span>
                  </span>
                ) : liveStatus.state === 'expired' ? (
                  <span className="inline-flex items-center gap-1.5 bg-rose-100 text-rose-900 text-xs font-bold px-3 py-1 rounded-full border border-rose-300">
                    <AlertCircle className="w-3.5 h-3.5 text-rose-600" />
                    <span>Deadline Expired ({config.endDate})</span>
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 bg-slate-200 text-slate-700 text-xs font-bold px-3 py-1 rounded-full border border-slate-300">
                    <EyeOff className="w-3.5 h-3.5 text-slate-500" />
                    <span>Manually Suspended / Closed</span>
                  </span>
                )}
              </div>
            </div>

            {/* Master Publish Toggle Switch */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 rounded-xl bg-white border border-slate-200 shadow-2xs">
              <div className="space-y-0.5">
                <span className="text-xs font-bold text-slate-900 block">
                  Publish Online Admission Form
                </span>
                <p className="text-[11px] text-slate-500">
                  When switched off, the public online form is hidden and parents see your custom "Admission Closed" message instead.
                </p>
              </div>

              <label className="relative inline-flex items-center cursor-pointer shrink-0">
                <input
                  type="checkbox"
                  checked={config.isPublished !== false}
                  onChange={e => setConfig(prev => ({
                    ...prev,
                    isPublished: e.target.checked
                  }))}
                  className="sr-only peer"
                />
                <div className="w-14 h-7 bg-slate-300 peer-focus:outline-hidden peer-focus:ring-2 peer-focus:ring-emerald-400 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[3px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-6 after:w-6 after:transition-all peer-checked:bg-emerald-600"></div>
                <span className="ml-3 text-xs font-bold text-slate-800">
                  {config.isPublished !== false ? (
                    <span className="text-emerald-700 font-extrabold">Active (Published)</span>
                  ) : (
                    <span className="text-rose-600 font-extrabold">Inactive (Unpublished)</span>
                  )}
                </span>
              </label>
            </div>

            {/* Start Date & End Date (Deadline) Pickers */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-white p-4 rounded-xl border border-slate-200">
              <div>
                <label className="text-xs font-bold text-slate-700 flex items-center justify-between mb-1">
                  <span className="flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5 text-blue-600" />
                    <span>Application Start Date (Opens)</span>
                  </span>
                  {config.startDate && (
                    <button
                      type="button"
                      onClick={() => setConfig(prev => ({ ...prev, startDate: '' }))}
                      className="text-[10px] text-slate-400 hover:text-rose-600 font-semibold cursor-pointer"
                    >
                      Clear
                    </button>
                  )}
                </label>
                <input
                  type="date"
                  value={config.startDate || ''}
                  onChange={e => setConfig(prev => ({
                    ...prev,
                    startDate: e.target.value
                  }))}
                  className="w-full px-3.5 py-2 text-xs bg-slate-50 border border-slate-300 rounded-lg text-slate-800 font-medium focus:bg-white focus:ring-2 focus:ring-emerald-500"
                />
                <p className="text-[10px] text-slate-400 mt-1">
                  Leave blank to allow applications immediately without a future start restriction.
                </p>
              </div>

              <div>
                <label className="text-xs font-bold text-slate-700 flex items-center justify-between mb-1">
                  <span className="flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-rose-600" />
                    <span>Application End Date (Deadline)</span>
                  </span>
                  {config.endDate && (
                    <button
                      type="button"
                      onClick={() => setConfig(prev => ({ ...prev, endDate: '' }))}
                      className="text-[10px] text-slate-400 hover:text-rose-600 font-semibold cursor-pointer"
                    >
                      Clear
                    </button>
                  )}
                </label>
                <input
                  type="date"
                  value={config.endDate || ''}
                  onChange={e => setConfig(prev => ({
                    ...prev,
                    endDate: e.target.value
                  }))}
                  className="w-full px-3.5 py-2 text-xs bg-slate-50 border border-slate-300 rounded-lg text-slate-800 font-medium focus:bg-white focus:ring-2 focus:ring-emerald-500"
                />
                <p className="text-[10px] text-slate-400 mt-1">
                  Applications will automatically close when this date passes.
                </p>
              </div>
            </div>

            {/* Custom "Admission Closed" Message Field */}
            <div className="bg-white p-4 rounded-xl border border-slate-200 space-y-3">
              <div>
                <label className="text-xs font-bold text-slate-800 flex items-center gap-1.5 mb-1">
                  <AlertCircle className="w-3.5 h-3.5 text-amber-600" />
                  <span>Custom "Admission Closed" Notice Message (English)</span>
                </label>
                <textarea
                  rows={2}
                  value={config.closedMessage || ''}
                  onChange={e => setConfig(prev => ({
                    ...prev,
                    closedMessage: e.target.value
                  }))}
                  placeholder="Online admission applications are currently closed. For inquiries, please contact our admissions office at +880 1711-234568."
                  className="w-full px-3.5 py-2 text-xs bg-slate-50 border border-slate-300 rounded-lg text-slate-800 focus:bg-white focus:ring-2 focus:ring-emerald-500 leading-relaxed"
                />
              </div>

              <div>
                <label className="text-xs font-bold text-slate-800 flex items-center gap-1.5 mb-1">
                  <span>Custom "Admission Closed" Notice Message (বাংলা / Optional)</span>
                </label>
                <textarea
                  rows={2}
                  value={config.closedMessageBn || ''}
                  onChange={e => setConfig(prev => ({
                    ...prev,
                    closedMessageBn: e.target.value
                  }))}
                  placeholder="অনলাইন ভর্তি আবেদন কার্যক্রম বর্তমানে বন্ধ রয়েছে। যেকোনো তথ্যের জন্য সরাসরি বিদ্যালয় অফিসে যোগাযোগ করুন।"
                  className="w-full px-3.5 py-2 text-xs bg-slate-50 border border-slate-300 rounded-lg text-slate-800 focus:bg-white focus:ring-2 focus:ring-emerald-500 leading-relaxed"
                />
                <p className="text-[10px] text-slate-500 mt-1">
                  Shown to visitors on the public admissions page whenever applications are disabled, pending start date, or past deadline.
                </p>
              </div>
            </div>
          </div>
        );
      })()}

      {/* SECTION 2: ADMISSION BANNER */}
      <div className="space-y-4 pt-4 border-t border-slate-200">
        <div className="flex items-center gap-2 border-b border-slate-100 pb-2">
          <Sparkles className="w-4 h-4 text-emerald-600" />
          <h4 className="text-sm font-extrabold text-slate-900">2. Online Admission Banner & Theme</h4>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="text-xs font-bold text-slate-700 block mb-1">Banner Title</label>
            <input
              type="text"
              value={config.banner?.title || ''}
              onChange={e => setConfig(prev => ({
                ...prev,
                banner: { ...prev.banner, title: e.target.value }
              }))}
              placeholder="Online Admission & Enrollment"
              className="w-full px-3.5 py-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:ring-2 focus:ring-emerald-500 focus:outline-hidden font-medium"
              required
            />
          </div>

          <div>
            <label className="text-xs font-bold text-slate-700 block mb-1">Banner Badge / Tag (Optional)</label>
            <input
              type="text"
              value={config.banner?.badge || ''}
              onChange={e => setConfig(prev => ({
                ...prev,
                banner: { ...prev.banner, badge: e.target.value }
              }))}
              placeholder="e.g. Admissions Open 2026-27"
              className="w-full px-3.5 py-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:ring-2 focus:ring-emerald-500 focus:outline-hidden font-medium"
            />
          </div>

          <div className="md:col-span-2">
            <label className="text-xs font-bold text-slate-700 block mb-1">Banner Subtitle / Invitation Text</label>
            <textarea
              rows={2}
              value={config.banner?.subtitle || ''}
              onChange={e => setConfig(prev => ({
                ...prev,
                banner: { ...prev.banner, subtitle: e.target.value }
              }))}
              placeholder="Join an inspiring community dedicated to intellectual achievement, ethical leadership, and holistic student growth."
              className="w-full px-3.5 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:ring-2 focus:ring-emerald-500 focus:outline-hidden leading-relaxed"
            />
          </div>
        </div>

        {/* Color and Gradient Picker */}
        <BannerColorPicker
          banner={config.banner || {}}
          onChange={updatedBanner => setConfig(prev => ({ ...prev, banner: updatedBanner }))}
          defaultPreset="emerald"
          label="Admission Banner Background & Gradient Picker"
        />
      </div>

      {/* SECTION 3: ELIGIBILITY CRITERIA */}
      <div className="space-y-4 pt-4 border-t border-slate-200">
        <div className="flex items-center gap-2 border-b border-slate-100 pb-2">
          <CheckCircle2 className="w-4 h-4 text-blue-600" />
          <h4 className="text-sm font-extrabold text-slate-900">3. Eligibility Criteria (Requirements & GPA Rules)</h4>
        </div>

        <div className="space-y-3">
          <div>
            <label className="text-xs font-bold text-slate-700 block mb-1">Section Title</label>
            <input
              type="text"
              value={config.eligibilityTitle || ''}
              onChange={e => setConfig(prev => ({ ...prev, eligibilityTitle: e.target.value }))}
              placeholder="Eligibility Criteria"
              className="w-full px-3.5 py-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:ring-2 focus:ring-blue-500 focus:outline-hidden font-medium"
            />
          </div>

          <div>
            <label className="text-xs font-bold text-slate-700 block mb-1">
              Admission Requirements, Age Limit & GPA / Grade Rules
            </label>
            <textarea
              rows={4}
              value={config.eligibilityDescription || ''}
              onChange={e => setConfig(prev => ({ ...prev, eligibilityDescription: e.target.value }))}
              placeholder="Students applying for Class 1 through Class 9 must fulfill the age criteria set by the Ministry of Education. Class 11 admission follows board GPA qualification in SSC (Minimum GPA 4.50 for Science stream, GPA 3.50 for Business Studies & Humanities)."
              className="w-full px-3.5 py-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:ring-2 focus:ring-blue-500 focus:outline-hidden leading-relaxed"
            />
          </div>
        </div>
      </div>

      {/* SECTION 4: IMPORTANT DATES */}
      <div className="space-y-4 pt-4 border-t border-slate-200">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-2">
          <div className="flex items-center gap-2">
            <Calendar className="w-4 h-4 text-emerald-600" />
            <h4 className="text-sm font-extrabold text-slate-900">4. Important Dates & Application Timeline</h4>
          </div>
          <button
            type="button"
            onClick={handleAddDateItem}
            className="px-3 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 rounded-lg text-xs font-bold flex items-center gap-1.5 transition cursor-pointer self-start sm:self-auto"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Date Milestone
          </button>
        </div>

        <div>
          <label className="text-xs font-bold text-slate-700 block mb-1">Section Title</label>
          <input
            type="text"
            value={config.importantDatesTitle || ''}
            onChange={e => setConfig(prev => ({ ...prev, importantDatesTitle: e.target.value }))}
            placeholder="Important Dates"
            className="w-full max-w-md px-3.5 py-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:ring-2 focus:ring-emerald-500 focus:outline-hidden font-medium"
          />
        </div>

        <div className="space-y-2.5">
          {config.importantDates.map((item, idx) => (
            <div
              key={item.id || idx}
              className="flex items-center gap-2.5 p-3 bg-slate-50 rounded-xl border border-slate-200"
            >
              <span className="w-6 h-6 rounded-md bg-emerald-100 text-emerald-800 font-bold text-xs flex items-center justify-center shrink-0">
                {idx + 1}
              </span>
              <div className="flex-1 grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input
                  type="text"
                  value={item.event}
                  onChange={e => handleUpdateDateItem(idx, { ...item, event: e.target.value })}
                  placeholder="Event / Phase (e.g. Online Application Window)"
                  className="w-full px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500 font-medium"
                  required
                />
                <input
                  type="text"
                  value={item.date}
                  onChange={e => handleUpdateDateItem(idx, { ...item, date: e.target.value })}
                  placeholder="Date / Deadline (e.g. Oct 15 - Nov 30)"
                  className="w-full px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500 font-mono font-medium"
                  required
                />
              </div>
              {config.importantDates.length > 1 && (
                <button
                  type="button"
                  onClick={() => handleDeleteDateItem(idx)}
                  className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg hover:bg-white transition cursor-pointer"
                  title="Remove Date"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
            </div>
          ))}
        </div>

        <div>
          <label className="text-[11px] font-bold text-slate-600 block mb-1">Additional Timeline Notes / Directives</label>
          <input
            type="text"
            value={config.importantDatesNote || ''}
            onChange={e => setConfig(prev => ({ ...prev, importantDatesNote: e.target.value }))}
            placeholder="Dates are subject to official Ministry of Education directives."
            className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500 text-slate-600"
          />
        </div>
      </div>

      {/* SECTION 5: REQUIRED DOCUMENTS */}
      <div className="space-y-4 pt-4 border-t border-slate-200">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-2">
          <div className="flex items-center gap-2">
            <FileCheck2 className="w-4 h-4 text-purple-600" />
            <h4 className="text-sm font-extrabold text-slate-900">5. Required Documents Checklist</h4>
          </div>
          <button
            type="button"
            onClick={handleAddDocItem}
            className="px-3 py-1.5 bg-purple-50 hover:bg-purple-100 text-purple-700 border border-purple-200 rounded-lg text-xs font-bold flex items-center gap-1.5 transition cursor-pointer self-start sm:self-auto"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Document Requirement
          </button>
        </div>

        <div>
          <label className="text-xs font-bold text-slate-700 block mb-1">Section Title</label>
          <input
            type="text"
            value={config.requiredDocumentsTitle || ''}
            onChange={e => setConfig(prev => ({ ...prev, requiredDocumentsTitle: e.target.value }))}
            placeholder="Required Documents"
            className="w-full max-w-md px-3.5 py-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:ring-2 focus:ring-purple-500 focus:outline-hidden font-medium"
          />
        </div>

        <div className="space-y-2.5">
          {config.requiredDocuments.map((item, idx) => (
            <div
              key={item.id || idx}
              className="flex items-center gap-2.5 p-3 bg-slate-50 rounded-xl border border-slate-200"
            >
              <span className="w-6 h-6 rounded-md bg-purple-100 text-purple-800 font-bold text-xs flex items-center justify-center shrink-0">
                {idx + 1}
              </span>
              <div className="flex-1 grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input
                  type="text"
                  value={item.title}
                  onChange={e => handleUpdateDocItem(idx, { ...item, title: e.target.value })}
                  placeholder="Document Name (e.g. Birth Registration Certificate)"
                  className="w-full px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:ring-2 focus:ring-purple-500 font-medium"
                  required
                />
                <input
                  type="text"
                  value={item.note || ''}
                  onChange={e => handleUpdateDocItem(idx, { ...item, note: e.target.value })}
                  placeholder="Notes / Instructions (e.g. 17-digit online digital copy)"
                  className="w-full px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:ring-2 focus:ring-purple-500"
                />
              </div>
              {config.requiredDocuments.length > 1 && (
                <button
                  type="button"
                  onClick={() => handleDeleteDocItem(idx)}
                  className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg hover:bg-white transition cursor-pointer"
                  title="Remove Document"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
            </div>
          ))}
        </div>

        <div>
          <label className="text-[11px] font-bold text-slate-600 block mb-1">Submission Notes / Verification Advisory</label>
          <input
            type="text"
            value={config.requiredDocumentsNote || ''}
            onChange={e => setConfig(prev => ({ ...prev, requiredDocumentsNote: e.target.value }))}
            placeholder="Please bring original documents during physical verification."
            className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:ring-2 focus:ring-purple-500 text-slate-600"
          />
        </div>
      </div>

      <div className="flex justify-end pt-4 border-t border-slate-100">
        <button
          type="submit"
          className="px-6 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl flex items-center gap-2 transition shadow-sm cursor-pointer"
        >
          <Save className="w-4 h-4 text-amber-300" />
          Save Admission Settings
        </button>
      </div>
    </form>
  );
};
