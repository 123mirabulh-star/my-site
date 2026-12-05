import React from 'react';
import {
  PageBannerConfig,
  AcademicConfig,
  AdmissionConfig,
} from '../types/website';

export interface GradientPreset {
  id: string;
  name: string;
  gradient: string;
  twClass: string;
  preview: string;
  border: string;
}

export const BANNER_GRADIENT_PRESETS: GradientPreset[] = [
  {
    id: 'navy',
    name: 'Royal Navy',
    gradient: 'linear-gradient(135deg, #0b192c 0%, #1e3a8a 50%, #172554 100%)',
    twClass: 'bg-gradient-to-r from-blue-950 via-blue-900 to-slate-900',
    preview: '#1e3a8a',
    border: 'border-blue-700',
  },
  {
    id: 'midnight',
    name: 'Midnight Slate',
    gradient: 'linear-gradient(135deg, #0f172a 0%, #1e293b 50%, #334155 100%)',
    twClass: 'bg-gradient-to-r from-slate-950 via-slate-900 to-indigo-950',
    preview: '#0f172a',
    border: 'border-slate-700',
  },
  {
    id: 'emerald',
    name: 'Emerald Forest',
    gradient: 'linear-gradient(135deg, #022c22 0%, #065f46 50%, #047857 100%)',
    twClass: 'bg-gradient-to-r from-emerald-950 via-emerald-900 to-teal-950',
    preview: '#065f46',
    border: 'border-emerald-700',
  },
  {
    id: 'purple',
    name: 'Imperial Purple',
    gradient: 'linear-gradient(135deg, #2e1065 0%, #581c87 50%, #3b0764 100%)',
    twClass: 'bg-gradient-to-r from-purple-950 via-purple-900 to-indigo-950',
    preview: '#581c87',
    border: 'border-purple-700',
  },
  {
    id: 'crimson',
    name: 'Crimson Rose',
    gradient: 'linear-gradient(135deg, #4c0519 0%, #881337 50%, #9f1239 100%)',
    twClass: 'bg-gradient-to-r from-rose-950 via-rose-900 to-slate-900',
    preview: '#881337',
    border: 'border-rose-700',
  },
  {
    id: 'amber',
    name: 'Amber Glow',
    gradient: 'linear-gradient(135deg, #451a03 0%, #78350f 50%, #9a3412 100%)',
    twClass: 'bg-gradient-to-r from-amber-950 via-orange-900 to-amber-900',
    preview: '#78350f',
    border: 'border-amber-700',
  },
  {
    id: 'ocean',
    name: 'Ocean Cyan',
    gradient: 'linear-gradient(135deg, #083344 0%, #0e7490 50%, #155e75 100%)',
    twClass: 'bg-gradient-to-r from-cyan-950 via-cyan-900 to-blue-950',
    preview: '#0e7490',
    border: 'border-cyan-700',
  },
  {
    id: 'classic',
    name: 'Deep Sapphire',
    gradient: 'linear-gradient(135deg, #1e1b4b 0%, #2563eb 50%, #1e40af 100%)',
    twClass: 'bg-gradient-to-r from-indigo-950 via-blue-600 to-blue-800',
    preview: '#2563eb',
    border: 'border-indigo-700',
  },
];

export const DEFAULT_ACADEMIC_CONFIG: AcademicConfig = {
  banner: {
    title: 'Academics & Curriculum',
    subtitle: 'Comprehensive pedagogical framework from foundational primary education through college preparatory excellence.',
    badge: 'Academic Programs & Faculty',
    bgType: 'gradient',
    presetId: 'navy',
    bgGradient: 'linear-gradient(135deg, #0b192c 0%, #1e3a8a 50%, #172554 100%)',
    bgColor: '#1e3a8a',
  },
  streamsTitle: 'Classes & Academic Streams Offered',
  streamsSubtitle: 'Primary to Higher Secondary',
  streams: [
    {
      id: 'stream-1',
      levelBadge: '1-5',
      title: 'Primary Section',
      description: 'Foundational literacy, mathematics, general science, ethics, and interactive English phonetics designed for curious young learners.',
      highlights: 'Classes 1, 2, 3, 4, 5 • General Curriculum',
      keySubjects: 'Bengali, English, Elementary Mathematics, Bangladesh & Global Studies, Science, Religious Education',
      colorTheme: 'blue',
    },
    {
      id: 'stream-2',
      levelBadge: '6-8',
      title: 'Junior Secondary Section',
      description: 'Integrated curriculum bridging core STEM foundations, computer technology, social sciences, life orientation, and physical education.',
      highlights: 'Classes 6, 7, 8 • Junior National Curriculum',
      keySubjects: 'Bengali, English, Mathematics, General Science, ICT, Bangladesh & Global Studies, Agriculture / Home Science',
      colorTheme: 'purple',
    },
    {
      id: 'stream-3',
      levelBadge: '9-12',
      title: 'Secondary & College Section',
      description: 'Specialized streams in Science, Humanities, and Business Studies with dedicated laboratory research and board preparation.',
      highlights: 'Class 9, 10 (SSC) & Class 11, 12 (HSC)',
      keySubjects: 'Science (Physics, Chemistry, Biology, Higher Math) • Business Studies (Accounting, Finance) • Humanities (Economics, Civics)',
      colorTheme: 'emerald',
    },
  ],
};

export const DEFAULT_ADMISSION_CONFIG: AdmissionConfig = {
  banner: {
    title: 'Online Admission & Enrollment',
    subtitle: 'Join an inspiring community dedicated to intellectual achievement, ethical leadership, and holistic student growth.',
    badge: 'Admissions Open 2026-27',
    bgType: 'gradient',
    presetId: 'emerald',
    bgGradient: 'linear-gradient(135deg, #022c22 0%, #065f46 50%, #047857 100%)',
    bgColor: '#065f46',
  },
  sessionText: 'Session 2026-2027',
  isPublished: true,
  startDate: '',
  endDate: '',
  closedMessage: 'Online admission applications are currently closed. For inquiries, please contact our admissions office.',
  closedMessageBn: 'অনলাইন ভর্তি আবেদন কার্যক্রম বর্তমানে বন্ধ রয়েছে। বিস্তারিত তথ্যের জন্য সরাসরি বিদ্যালয় অফিসে যোগাযোগ করুন।',
  eligibilityTitle: 'Eligibility Criteria',
  eligibilityDescription: 'Students applying for Class 1 through Class 9 must fulfill the age criteria set by the Ministry of Education. Class 11 admission follows board GPA qualification in SSC (Minimum GPA 4.50 for Science stream, GPA 3.50 for Business Studies and Humanities).',
  importantDatesTitle: 'Important Dates',
  importantDates: [
    { id: 'date-1', event: 'Online Application Window', date: 'October 15 - November 30, 2026' },
    { id: 'date-2', event: 'Written / Oral Evaluation', date: 'December 10, 2026' },
    { id: 'date-3', event: 'Merit & Waiting List Publication', date: 'December 18, 2026' },
    { id: 'date-4', event: 'Admission Formalities & Verification', date: 'December 20 - 28, 2026' },
  ],
  importantDatesNote: 'Dates are subject to official Ministry of Education directives.',
  requiredDocumentsTitle: 'Required Documents',
  requiredDocuments: [
    { id: 'doc-1', title: 'Birth Registration Certificate', note: 'Photocopy of 17-digit online digital certificate' },
    { id: 'doc-2', title: 'Passport Size Photographs', note: '3 recent colored photographs with white background' },
    { id: 'doc-3', title: 'Transfer Certificate (TC) & Marksheet', note: 'Original copy from preceding authorized institution' },
    { id: 'doc-4', title: 'Guardian National ID (NID)', note: 'Photocopy of father/mother or legal guardian NID card' },
  ],
  requiredDocumentsNote: 'Please bring original certificates during final document verification.',
};

export const DEFAULT_NOTICE_BANNER: PageBannerConfig = {
  title: 'Official Notices & Circulars',
  subtitle: 'Access institutional circulars, academic notifications, examination schedules, and urgent updates.',
  description: 'Access institutional circulars, academic notifications, examination schedules, and urgent updates.',
  badge: 'Official Bulletin',
  bgType: 'gradient',
  presetId: 'midnight',
  bgGradient: 'linear-gradient(135deg, #0f172a 0%, #1e293b 50%, #334155 100%)',
  bgColor: '#1e293b',
};

export const DEFAULT_NEWS_BANNER: PageBannerConfig = {
  title: 'News & Campus Happenings',
  subtitle: 'Discover latest stories, cultural celebrations, academic milestones, and sporting triumphs across campus.',
  description: 'Discover latest stories, cultural celebrations, academic milestones, and sporting triumphs across campus.',
  badge: 'Campus Pulse',
  bgType: 'gradient',
  presetId: 'emerald',
  bgGradient: 'linear-gradient(135deg, #022c22 0%, #065f46 50%, #047857 100%)',
  bgColor: '#065f46',
};

export const DEFAULT_GALLERY_BANNER: PageBannerConfig = {
  title: 'Photo Gallery & Campus Moments',
  subtitle: 'Explore vivid visual highlights of academic life, campus infrastructure, sports tournaments, and annual exhibitions.',
  description: 'Explore vivid visual highlights of academic life, campus infrastructure, sports tournaments, and annual exhibitions.',
  badge: 'Visual Archive',
  bgType: 'gradient',
  presetId: 'ocean',
  bgGradient: 'linear-gradient(135deg, #083344 0%, #0e7490 50%, #155e75 100%)',
  bgColor: '#0e7490',
};

/**
 * Returns background style and class names for a given page banner configuration.
 */
export function getBannerBackgroundStyle(
  banner?: PageBannerConfig,
  fallbackPreset: string = 'navy'
): { style: React.CSSProperties; className: string } {
  if (!banner) {
    const preset = BANNER_GRADIENT_PRESETS.find(p => p.id === fallbackPreset) || BANNER_GRADIENT_PRESETS[0];
    return {
      style: { background: preset.gradient },
      className: 'text-white',
    };
  }

  // Explicit solid color
  if (banner.bgType === 'solid' && banner.bgColor) {
    return {
      style: { backgroundColor: banner.bgColor },
      className: 'text-white',
    };
  }

  // Explicit custom or preset CSS gradient
  if (banner.bgGradient) {
    if (
      banner.bgGradient.startsWith('linear-gradient') ||
      banner.bgGradient.startsWith('radial-gradient')
    ) {
      return {
        style: { background: banner.bgGradient },
        className: 'text-white',
      };
    }
    // If it is a Tailwind class like 'bg-gradient-to-r ...'
    if (banner.bgGradient.includes('from-') || banner.bgGradient.includes('bg-')) {
      return {
        style: {},
        className: `${banner.bgGradient} text-white`,
      };
    }
  }

  // Lookup preset by presetId
  if (banner.presetId) {
    const preset = BANNER_GRADIENT_PRESETS.find(p => p.id === banner.presetId);
    if (preset) {
      return {
        style: { background: preset.gradient },
        className: 'text-white',
      };
    }
  }

  // Fallback to bgColor if provided
  if (banner.bgColor) {
    return {
      style: { backgroundColor: banner.bgColor },
      className: 'text-white',
    };
  }

  // Fallback preset
  const preset = BANNER_GRADIENT_PRESETS.find(p => p.id === fallbackPreset) || BANNER_GRADIENT_PRESETS[0];
  return {
    style: { background: preset.gradient },
    className: 'text-white',
  };
}
