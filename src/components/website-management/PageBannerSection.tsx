import React from 'react';
import { Sparkles, Save, CheckCircle2 } from 'lucide-react';
import { PageBannerConfig } from '../../types/website';
import { BannerColorPicker } from './BannerColorPicker';

interface PageBannerSectionProps {
  pageTitle: string;
  banner: PageBannerConfig;
  defaultPreset?: string;
  defaultTitle: string;
  defaultSubtitle: string;
  subtitleLabel?: string;
  onChange: (updated: PageBannerConfig) => void;
  onSave?: () => void;
  savedSuccess?: boolean;
}

export const PageBannerSection: React.FC<PageBannerSectionProps> = ({
  pageTitle,
  banner,
  defaultPreset = 'midnight',
  defaultTitle,
  defaultSubtitle,
  subtitleLabel = 'Banner Subtitle / Description',
  onChange,
  onSave,
  savedSuccess = false,
}) => {
  return (
    <div className="bg-white rounded-2xl shadow-xs border border-slate-200 p-5 sm:p-6 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3">
        <div className="flex items-center gap-2">
          <Sparkles className="w-5 h-5 text-amber-500" />
          <div>
            <h4 className="text-sm font-extrabold text-slate-900">
              {pageTitle} Page Banner & Visual Customization
            </h4>
            <p className="text-xs text-slate-500">
              Customize the public header banner title, descriptive copy, and aesthetic color theme.
            </p>
          </div>
        </div>
        {onSave && (
          <button
            type="button"
            onClick={onSave}
            className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs rounded-xl flex items-center gap-2 transition shadow-xs cursor-pointer self-start sm:self-auto"
          >
            <Save className="w-3.5 h-3.5 text-amber-400" />
            Save Banner Style
          </button>
        )}
      </div>

      {savedSuccess && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl text-xs font-bold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          {pageTitle} banner updated successfully!
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div>
          <label className="text-xs font-bold text-slate-700 block mb-1">Banner Title</label>
          <input
            type="text"
            value={banner.title ?? defaultTitle}
            onChange={e => onChange({ ...banner, title: e.target.value })}
            placeholder={defaultTitle}
            className="w-full px-3.5 py-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:ring-2 focus:ring-blue-500 font-medium"
          />
        </div>

        <div>
          <label className="text-xs font-bold text-slate-700 block mb-1">Banner Badge / Category Tag (Optional)</label>
          <input
            type="text"
            value={banner.badge || ''}
            onChange={e => onChange({ ...banner, badge: e.target.value })}
            placeholder="e.g. Official Bulletin"
            className="w-full px-3.5 py-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:ring-2 focus:ring-blue-500 font-medium"
          />
        </div>

        <div className="md:col-span-2">
          <label className="text-xs font-bold text-slate-700 block mb-1">{subtitleLabel}</label>
          <textarea
            rows={2}
            value={banner.subtitle ?? banner.description ?? defaultSubtitle}
            onChange={e => onChange({
              ...banner,
              subtitle: e.target.value,
              description: e.target.value,
            })}
            placeholder={defaultSubtitle}
            className="w-full px-3.5 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:ring-2 focus:ring-blue-500 leading-relaxed"
          />
        </div>
      </div>

      <BannerColorPicker
        banner={banner}
        onChange={onChange}
        defaultPreset={defaultPreset}
        label={`${pageTitle} Banner Color Scheme & Gradient`}
      />
    </div>
  );
};
