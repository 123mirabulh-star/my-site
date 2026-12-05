import React from 'react';
import { Briefcase, FileX2, ArrowLeft, Bell, Phone, Mail, Home } from 'lucide-react';

interface InactiveRecruitmentNoticeProps {
  type: 'careers' | 'admit_card';
  onBackToHome: () => void;
  onViewNotices?: () => void;
  contactPhone?: string;
  contactEmail?: string;
}

export const InactiveRecruitmentNotice: React.FC<InactiveRecruitmentNoticeProps> = ({
  type,
  onBackToHome,
  onViewNotices,
  contactPhone,
  contactEmail
}) => {
  const isCareers = type === 'careers';

  return (
    <div className="min-h-[70vh] flex items-center justify-center px-4 py-12">
      <div className="max-w-xl w-full bg-white rounded-3xl border border-slate-200/80 shadow-xl shadow-slate-100 p-8 sm:p-10 text-center relative overflow-hidden">
        {/* Subtle decorative background accent */}
        <div className="absolute top-0 left-0 right-0 h-2 bg-gradient-to-r from-slate-400 via-amber-500 to-indigo-600" />

        {/* Icon */}
        <div className="w-16 h-16 rounded-2xl bg-slate-100 border border-slate-200 text-slate-700 flex items-center justify-center mx-auto mb-6 shadow-inner">
          {isCareers ? (
            <Briefcase className="w-8 h-8 text-slate-700" />
          ) : (
            <FileX2 className="w-8 h-8 text-slate-700" />
          )}
        </div>

        {/* Badge */}
        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-100 text-slate-600 font-bold text-xs uppercase tracking-wider mb-4 border border-slate-200">
          <span className="w-2 h-2 rounded-full bg-slate-400" />
          <span>{isCareers ? 'Portal Offline / Inactive' : 'Downloads Closed'}</span>
        </div>

        {/* Main Headings */}
        <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight leading-snug">
          {isCareers
            ? 'No Active Recruitment Notice is Currently Available'
            : 'Recruitment Admit Card Portal is Currently Closed'}
        </h1>

        <p className="text-sm font-semibold text-slate-700 mt-2 font-bangla">
          {isCareers
            ? 'শিক্ষাপ্রতিষ্ঠানে এই মুহূর্তে কোনো সক্রিয় নিয়োগ বিজ্ঞপ্তি চালু নেই।'
            : 'নিয়োগ পরীক্ষার প্রবেশপত্র ডাউনলোড সেবা বর্তমানে বন্ধ রয়েছে।'}
        </p>

        {/* Explanatory Details */}
        <div className="my-6 p-4 rounded-2xl bg-slate-50 border border-slate-200/70 text-xs text-slate-600 leading-relaxed text-left space-y-2">
          <p>
            {isCareers
              ? 'Thank you for your interest in joining our institution. We are currently not accepting online job applications because no circular has been published or the application deadline has expired.'
              : 'Official examination admit cards are only accessible when an active examination session has been authorized and published by the Recruitment Committee.'}
          </p>
          <p className="text-slate-500">
            {isCareers
              ? 'Please check back later or monitor our official notice board for upcoming job advertisements and employment opportunities.'
              : 'Candidates will receive notification and access instructions once admit cards are officially released.'}
          </p>
        </div>

        {/* Navigation Action Buttons */}
        <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
          <button
            type="button"
            onClick={onBackToHome}
            className="w-full sm:w-auto px-6 py-2.5 bg-slate-900 hover:bg-slate-800 text-white font-bold rounded-xl text-xs transition-all shadow-md hover:shadow-lg flex items-center justify-center gap-2 cursor-pointer"
          >
            <Home className="w-4 h-4 text-amber-400" />
            <span>Return to Homepage</span>
          </button>

          {onViewNotices && (
            <button
              type="button"
              onClick={onViewNotices}
              className="w-full sm:w-auto px-5 py-2.5 bg-blue-50 hover:bg-blue-100 text-blue-900 font-bold rounded-xl text-xs transition border border-blue-200 flex items-center justify-center gap-2 cursor-pointer"
            >
              <Bell className="w-4 h-4 text-blue-600" />
              <span>View Official Notices</span>
            </button>
          )}
        </div>

        {/* Institutional Contact Footnote */}
        {(contactPhone || contactEmail) && (
          <div className="mt-8 pt-6 border-t border-slate-100 flex flex-wrap items-center justify-center gap-4 text-[11px] text-slate-500">
            {contactPhone && (
              <span className="flex items-center gap-1">
                <Phone className="w-3.5 h-3.5 text-slate-400" />
                <span>Help Desk: {contactPhone}</span>
              </span>
            )}
            {contactEmail && (
              <span className="flex items-center gap-1">
                <Mail className="w-3.5 h-3.5 text-slate-400" />
                <span>{contactEmail}</span>
              </span>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
