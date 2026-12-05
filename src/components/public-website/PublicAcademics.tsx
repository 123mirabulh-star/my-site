import React from 'react';
import {
  Clock,
  Award,
  Layers,
  Sparkles,
  BookOpen
} from 'lucide-react';
import { WebsiteData } from '../../types/website';
import { AppDatabase } from '../../services/storage';
import { useLanguage } from '../../context/LanguageContext';
import { t, formatNumber, getLocalizedField } from '../../services/i18n';
import { DEFAULT_ACADEMIC_CONFIG, getBannerBackgroundStyle } from '../../utils/bannerHelper';
import { PublicExamRoutineSection } from './PublicExamRoutineSection';

interface PublicAcademicsProps {
  website: WebsiteData;
  db: AppDatabase;
  onNavigate: (page: string) => void;
}

export const PublicAcademics: React.FC<PublicAcademicsProps> = ({ website, db, onNavigate }) => {
  const { language } = useLanguage();

  const academicConfig = website.academicConfig || website.settings?.academicConfig || DEFAULT_ACADEMIC_CONFIG;
  const banner = academicConfig.banner;
  const bannerStyle = getBannerBackgroundStyle(banner, 'navy');

  const bannerTitle = language === 'bn'
    ? (banner?.titleBn || banner?.title || t('academics.heading', language))
    : (banner?.title || t('academics.heading', language));

  const bannerSubtitle = language === 'bn'
    ? (banner?.subtitleBn || banner?.subtitle || t('academics.subheading', language))
    : (banner?.subtitle || t('academics.subheading', language));

  const bannerBadge = language === 'bn'
    ? (banner?.badgeBn || banner?.badge || t('academics.badge', language))
    : (banner?.badge || t('academics.badge', language));

  const streamsTitle = language === 'bn'
    ? (academicConfig.streamsTitleBn || academicConfig.streamsTitle || t('academics.streams_title', language))
    : (academicConfig.streamsTitle || t('academics.streams_title', language));

  const streamsSubtitle = language === 'bn'
    ? (academicConfig.streamsSubtitleBn || academicConfig.streamsSubtitle || 'Primary to Higher Secondary')
    : (academicConfig.streamsSubtitle || 'Primary to Higher Secondary');

  const streams = academicConfig.streams && academicConfig.streams.length > 0
    ? academicConfig.streams
    : DEFAULT_ACADEMIC_CONFIG.streams;

  const getColorClasses = (colorTheme?: string) => {
    switch (colorTheme) {
      case 'purple':
        return {
          badge: 'bg-purple-100 text-purple-700',
          highlight: 'text-purple-700',
          border: 'border-purple-100',
        };
      case 'emerald':
        return {
          badge: 'bg-emerald-100 text-emerald-700',
          highlight: 'text-emerald-700',
          border: 'border-emerald-100',
        };
      case 'amber':
        return {
          badge: 'bg-amber-100 text-amber-700',
          highlight: 'text-amber-700',
          border: 'border-amber-100',
        };
      case 'rose':
        return {
          badge: 'bg-rose-100 text-rose-700',
          highlight: 'text-rose-700',
          border: 'border-rose-100',
        };
      case 'indigo':
        return {
          badge: 'bg-indigo-100 text-indigo-700',
          highlight: 'text-indigo-700',
          border: 'border-indigo-100',
        };
      default:
        return {
          badge: 'bg-blue-100 text-blue-700',
          highlight: 'text-blue-700',
          border: 'border-blue-100',
        };
    }
  };

  return (
    <div className="w-full min-h-screen">
      {/* Full-Width Hero Banner */}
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
        {/* Classes & Academic Streams */}
      <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-6 sm:p-8 space-y-6">
        <div className="border-b border-slate-100 pb-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Layers className="w-5 h-5 text-blue-600" />
            <h3 className="text-base sm:text-lg font-extrabold text-slate-900">
              {streamsTitle}
            </h3>
          </div>
          <span className="text-xs font-bold text-slate-500">
            {streamsSubtitle}
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {streams.map(stream => {
            const colors = getColorClasses(stream.colorTheme);
            const title = language === 'bn' ? (stream.titleBn || stream.title) : stream.title;
            const desc = language === 'bn' ? (stream.descriptionBn || stream.description) : stream.description;
            const highlights = language === 'bn' ? (stream.highlightsBn || stream.highlights) : stream.highlights;

            return (
              <div
                key={stream.id}
                className={`bg-slate-50 p-5 rounded-2xl border ${colors.border} space-y-3 hover:shadow-xs transition`}
              >
                <div className={`w-10 h-10 rounded-xl ${colors.badge} font-bold flex items-center justify-center text-sm font-mono`}>
                  {language === 'bn' ? formatNumber(stream.levelBadge, 'bn') : stream.levelBadge}
                </div>
                <h4 className="font-extrabold text-slate-900 text-sm">
                  {title}
                </h4>
                <p className="text-xs text-slate-600 leading-relaxed">
                  {desc}
                </p>
                {highlights && (
                  <div className={`text-[11px] font-semibold ${colors.highlight}`}>
                    {highlights}
                  </div>
                )}
                {stream.keySubjects && (
                  <div className="text-[10px] text-slate-500 pt-1 border-t border-slate-200/60">
                    <span className="font-bold text-slate-700">{language === 'bn' ? 'মূল বিষয়সমূহ: ' : 'Key Subjects: '}</span>
                    {stream.keySubjects}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Classes Table */}
        <div className="mt-4 pt-4 border-t border-slate-100">
          <h4 className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-3">
            {language === 'bn'
              ? `সক্রিয় শ্রেণি ও শাখা ধারণক্ষমতা (${formatNumber(db.classes.length, 'bn')} টি স্তর)`
              : `Active Classes & Section Capacities (${db.classes.length} Academic Levels)`}
          </h4>
          <div className="flex flex-wrap gap-2">
            {db.classes.map(cls => (
              <span
                key={cls.id}
                className="px-3 py-1.5 rounded-lg bg-blue-50 text-blue-900 border border-blue-200 text-xs font-bold flex items-center gap-1.5"
              >
                <span>{language === 'bn' ? (cls.nameBn || cls.nameEn) : (cls.nameEn || cls.nameBn)}</span>
                {cls.shifts && cls.shifts.length > 0 && (
                  <span className="text-[10px] text-blue-600 font-normal">
                    ({cls.shifts.join(', ')})
                  </span>
                )}
              </span>
            ))}
          </div>
        </div>
      </div>

      {/* Shifts & Timetable */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-6 space-y-4">
          <div className="flex items-center gap-2 text-slate-900 font-extrabold text-base border-b border-slate-100 pb-3">
            <Clock className="w-5 h-5 text-blue-600" />
            <span>{t('academics.shifts_title', language)}</span>
          </div>

          <div className="space-y-3">
            {db.shifts.map(shift => (
              <div
                key={shift.id}
                className="p-4 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between"
              >
                <div>
                  <h4 className="font-extrabold text-slate-900 text-sm">
                    {getLocalizedField(shift, 'name', language)}
                  </h4>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {shift.name.toLowerCase().includes('morning') || (shift.nameBn && shift.nameBn.includes('প্রভাতী'))
                      ? (language === 'bn' ? 'জুনিয়র শ্রেণি ও প্রাথমিক শাখাসমূহ' : 'Junior classes and early primary sections')
                      : (language === 'bn' ? 'মাধ্যমিক ও উচ্চ মাধ্যমিক শ্রেণিসমূহ' : 'Secondary and higher secondary classes')}
                  </p>
                </div>
                <div className="text-right">
                  <span className="text-xs font-black font-mono text-blue-700 bg-blue-50 px-2.5 py-1 rounded-md border border-blue-200">
                    {formatNumber(shift.startTime || '07:30 AM', language)} - {formatNumber(shift.endTime || '12:00 PM', language)}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Board Grading Scale */}
        <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-6 space-y-4">
          <div className="flex items-center gap-2 text-slate-900 font-extrabold text-base border-b border-slate-100 pb-3">
            <Award className="w-5 h-5 text-amber-500" />
            <span>{t('academics.grading_title', language)}</span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 text-slate-600 uppercase font-semibold">
                <tr>
                  <th className="py-2 px-2.5">{t('academics.marks_col', language)}</th>
                  <th className="py-2 px-2.5 text-center">{t('academics.grade_col', language)}</th>
                  <th className="py-2 px-2.5 text-center">{t('academics.point_col', language)}</th>
                  <th className="py-2 px-2.5">{t('academics.remarks_col', language)}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                <tr>
                  <td className="py-2 px-2.5 font-mono">{formatNumber('80% - 100%', language)}</td>
                  <td className="py-2 px-2.5 text-center font-bold text-emerald-700">A+</td>
                  <td className="py-2 px-2.5 text-center font-bold font-mono">{formatNumber('5.00', language)}</td>
                  <td className="py-2 px-2.5 text-slate-600">{language === 'bn' ? 'অসাধারণ (Outstanding)' : 'Outstanding'}</td>
                </tr>
                <tr>
                  <td className="py-2 px-2.5 font-mono">{formatNumber('70% - 79%', language)}</td>
                  <td className="py-2 px-2.5 text-center font-bold text-emerald-600">A</td>
                  <td className="py-2 px-2.5 text-center font-bold font-mono">{formatNumber('4.00', language)}</td>
                  <td className="py-2 px-2.5 text-slate-600">{language === 'bn' ? 'চমৎকার (Excellent)' : 'Excellent'}</td>
                </tr>
                <tr>
                  <td className="py-2 px-2.5 font-mono">{formatNumber('60% - 69%', language)}</td>
                  <td className="py-2 px-2.5 text-center font-bold text-blue-600">A-</td>
                  <td className="py-2 px-2.5 text-center font-bold font-mono">{formatNumber('3.50', language)}</td>
                  <td className="py-2 px-2.5 text-slate-600">{language === 'bn' ? 'খুব ভালো (Very Good)' : 'Very Good'}</td>
                </tr>
                <tr>
                  <td className="py-2 px-2.5 font-mono">{formatNumber('50% - 59%', language)}</td>
                  <td className="py-2 px-2.5 text-center font-bold text-purple-600">B</td>
                  <td className="py-2 px-2.5 text-center font-bold font-mono">{formatNumber('3.00', language)}</td>
                  <td className="py-2 px-2.5 text-slate-600">{language === 'bn' ? 'ভালো (Good)' : 'Good'}</td>
                </tr>
                <tr>
                  <td className="py-2 px-2.5 font-mono">{formatNumber('40% - 49%', language)}</td>
                  <td className="py-2 px-2.5 text-center font-bold text-amber-600">C</td>
                  <td className="py-2 px-2.5 text-center font-bold font-mono">{formatNumber('2.00', language)}</td>
                  <td className="py-2 px-2.5 text-slate-600">{language === 'bn' ? 'সন্তোষজনক (Satisfactory)' : 'Satisfactory'}</td>
                </tr>
                <tr>
                  <td className="py-2 px-2.5 font-mono">{formatNumber('33% - 39%', language)}</td>
                  <td className="py-2 px-2.5 text-center font-bold text-orange-600">D</td>
                  <td className="py-2 px-2.5 text-center font-bold font-mono">{formatNumber('1.00', language)}</td>
                  <td className="py-2 px-2.5 text-slate-600">{language === 'bn' ? 'উত্তীর্ণ (Pass)' : 'Pass'}</td>
                </tr>
                <tr>
                  <td className="py-2 px-2.5 font-mono">{formatNumber('00% - 32%', language)}</td>
                  <td className="py-2 px-2.5 text-center font-bold text-red-600">F</td>
                  <td className="py-2 px-2.5 text-center font-bold font-mono">{formatNumber('0.00', language)}</td>
                  <td className="py-2 px-2.5 text-slate-600">{language === 'bn' ? 'অনুত্তীর্ণ (Fail)' : 'Fail'}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Published Examination Routines Section */}
      <div className="mt-10 pt-8 border-t border-slate-200">
        <PublicExamRoutineSection
          db={db}
          title={language === 'bn' ? 'পরীক্ষার রুটিন ও সময়সূচি (২-ইন-১ প্রিন্ট)' : 'Examination Routines & Schedules (2-in-1 Print)'}
          subtitle={language === 'bn' ? '২০২৬ শিক্ষাবর্ষের সকল শ্রেণির পরীক্ষার নির্ধারিত সময়সূচি ও কাটিং গাইড সহ ২-ইন-১ প্রিন্ট সুবিধা।' : 'Class-wise published exam timetables with 2-in-1 dual print and cutting guides.'}
          embedded={true}
        />
      </div>
    </div>
  </div>
);
};
