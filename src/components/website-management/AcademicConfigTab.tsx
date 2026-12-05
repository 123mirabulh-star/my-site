import React, { useState } from 'react';
import {
  Save,
  Layers,
  Plus,
  Trash2,
  Sparkles,
  BookOpen,
  RotateCcw,
  Tag,
  CheckCircle2,
} from 'lucide-react';
import { WebsiteData, AcademicConfig, AcademicStreamItem } from '../../types/website';
import { DEFAULT_ACADEMIC_CONFIG } from '../../utils/bannerHelper';
import { BannerColorPicker } from './BannerColorPicker';

interface AcademicConfigTabProps {
  website: WebsiteData;
  onSave: (updatedWebsite: WebsiteData, msg?: string) => void;
}

export const AcademicConfigTab: React.FC<AcademicConfigTabProps> = ({
  website,
  onSave,
}) => {
  const initialConfig: AcademicConfig = website.academicConfig || website.settings?.academicConfig || DEFAULT_ACADEMIC_CONFIG;
  const [config, setConfig] = useState<AcademicConfig>({
    banner: {
      title: initialConfig.banner?.title || DEFAULT_ACADEMIC_CONFIG.banner?.title || 'Academics & Curriculum',
      subtitle: initialConfig.banner?.subtitle || DEFAULT_ACADEMIC_CONFIG.banner?.subtitle || 'Comprehensive pedagogical framework from foundational primary education through college preparatory excellence.',
      badge: initialConfig.banner?.badge || 'Academic Programs & Faculty',
      bgType: initialConfig.banner?.bgType || 'gradient',
      presetId: initialConfig.banner?.presetId || 'navy',
      bgGradient: initialConfig.banner?.bgGradient || DEFAULT_ACADEMIC_CONFIG.banner?.bgGradient,
      bgColor: initialConfig.banner?.bgColor || '#1e3a8a',
    },
    streamsTitle: initialConfig.streamsTitle || 'Classes & Academic Streams Offered',
    streamsSubtitle: initialConfig.streamsSubtitle || 'Primary to Higher Secondary',
    streams: initialConfig.streams && initialConfig.streams.length > 0
      ? initialConfig.streams
      : DEFAULT_ACADEMIC_CONFIG.streams,
  });

  const [savedSuccess, setSavedSuccess] = useState(false);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const updatedWebsite: WebsiteData = {
      ...website,
      academicConfig: config,
      settings: {
        ...website.settings,
        academicConfig: config,
      },
    };
    onSave(updatedWebsite, 'Academic & Curriculum configuration saved successfully!');
    setSavedSuccess(true);
    setTimeout(() => setSavedSuccess(false), 3000);
  };

  const handleAddStream = () => {
    const newStream: AcademicStreamItem = {
      id: `stream-${Date.now()}`,
      levelBadge: 'New',
      title: 'New Academic Stream',
      description: 'Stream description outlining pedagogy, faculty focus, and learning environment.',
      highlights: 'Classes & Key Highlights',
      keySubjects: 'Core Subjects & Practical Laboratories',
      colorTheme: 'blue',
    };
    setConfig(prev => ({
      ...prev,
      streams: [...prev.streams, newStream],
    }));
  };

  const handleUpdateStream = (index: number, updatedStream: AcademicStreamItem) => {
    setConfig(prev => {
      const nextStreams = [...prev.streams];
      nextStreams[index] = updatedStream;
      return { ...prev, streams: nextStreams };
    });
  };

  const handleDeleteStream = (index: number) => {
    setConfig(prev => ({
      ...prev,
      streams: prev.streams.filter((_, i) => i !== index),
    }));
  };

  const handleResetDefaults = () => {
    if (window.confirm('Reset Academic & Curriculum settings to default values?')) {
      setConfig(DEFAULT_ACADEMIC_CONFIG);
    }
  };

  return (
    <form onSubmit={handleSave} className="bg-white rounded-xl shadow-sm border border-slate-200 p-6 space-y-8">
      {/* Header with Save Button */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-100">
        <div>
          <div className="flex items-center gap-2">
            <BookOpen className="w-5 h-5 text-blue-600" />
            <h3 className="text-lg font-bold text-slate-900">Academic & Curriculum Configuration</h3>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Customize the public Academics page hero banner, color scheme, and structured streams description.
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
            className="px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs rounded-xl flex items-center gap-2 transition shadow-sm cursor-pointer"
          >
            <Save className="w-4 h-4 text-amber-300" />
            Save Academic Settings
          </button>
        </div>
      </div>

      {savedSuccess && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl text-xs font-bold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          Academic & Curriculum banner and streams successfully updated!
        </div>
      )}

      {/* SECTION 1: BANNER CUSTOMIZATION */}
      <div className="space-y-4">
        <div className="flex items-center gap-2 border-b border-slate-100 pb-2">
          <Sparkles className="w-4 h-4 text-amber-500" />
          <h4 className="text-sm font-extrabold text-slate-900">1. Academics Page Banner & Theme</h4>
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
              placeholder="Academics & Curriculum"
              className="w-full px-3.5 py-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:ring-2 focus:ring-blue-500 focus:outline-hidden font-medium"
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
              placeholder="e.g. Academic Programs & Faculty"
              className="w-full px-3.5 py-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:ring-2 focus:ring-blue-500 focus:outline-hidden font-medium"
            />
          </div>

          <div className="md:col-span-2">
            <label className="text-xs font-bold text-slate-700 block mb-1">Banner Subtitle / Educational Vision</label>
            <textarea
              rows={2}
              value={config.banner?.subtitle || ''}
              onChange={e => setConfig(prev => ({
                ...prev,
                banner: { ...prev.banner, subtitle: e.target.value }
              }))}
              placeholder="Comprehensive pedagogical framework from foundational primary education through college preparatory excellence."
              className="w-full px-3.5 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:ring-2 focus:ring-blue-500 focus:outline-hidden leading-relaxed"
            />
          </div>
        </div>

        {/* Color and Gradient Picker */}
        <BannerColorPicker
          banner={config.banner || {}}
          onChange={updatedBanner => setConfig(prev => ({ ...prev, banner: updatedBanner }))}
          defaultPreset="navy"
          label="Academics Banner Background & Gradient Picker"
        />
      </div>

      {/* SECTION 2: CLASSES & ACADEMIC STREAMS OFFERED */}
      <div className="space-y-4 pt-4 border-t border-slate-200">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-2">
          <div className="flex items-center gap-2">
            <Layers className="w-4 h-4 text-blue-600" />
            <h4 className="text-sm font-extrabold text-slate-900">2. "Classes & Academic Streams Offered" Content</h4>
          </div>
          <button
            type="button"
            onClick={handleAddStream}
            className="px-3 py-1.5 bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 rounded-lg text-xs font-bold flex items-center gap-1.5 transition cursor-pointer self-start sm:self-auto"
          >
            <Plus className="w-3.5 h-3.5" />
            Add New Stream
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="text-xs font-bold text-slate-700 block mb-1">Section Heading</label>
            <input
              type="text"
              value={config.streamsTitle || ''}
              onChange={e => setConfig(prev => ({ ...prev, streamsTitle: e.target.value }))}
              placeholder="Classes & Academic Streams Offered"
              className="w-full px-3.5 py-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:ring-2 focus:ring-blue-500 focus:outline-hidden"
            />
          </div>
          <div>
            <label className="text-xs font-bold text-slate-700 block mb-1">Subtitle / Note</label>
            <input
              type="text"
              value={config.streamsSubtitle || ''}
              onChange={e => setConfig(prev => ({ ...prev, streamsSubtitle: e.target.value }))}
              placeholder="Primary to Higher Secondary"
              className="w-full px-3.5 py-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:ring-2 focus:ring-blue-500 focus:outline-hidden"
            />
          </div>
        </div>

        {/* Streams Cards List */}
        <div className="space-y-4 mt-3">
          {config.streams.map((stream, idx) => {
            return (
              <div
                key={stream.id || idx}
                className="bg-slate-50 p-4 sm:p-5 rounded-2xl border border-slate-200 space-y-4 hover:border-slate-300 transition"
              >
                <div className="flex items-center justify-between border-b border-slate-200/70 pb-3">
                  <div className="flex items-center gap-2">
                    <span className="w-6 h-6 rounded-lg bg-blue-100 text-blue-800 font-bold text-xs flex items-center justify-center">
                      {idx + 1}
                    </span>
                    <span className="text-xs font-bold text-slate-900">{stream.title || `Stream #${idx + 1}`}</span>
                  </div>
                  {config.streams.length > 1 && (
                    <button
                      type="button"
                      onClick={() => handleDeleteStream(idx)}
                      className="text-rose-600 hover:text-rose-700 text-xs font-bold flex items-center gap-1 transition cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Remove
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                  <div className="sm:col-span-3">
                    <label className="text-[11px] font-bold text-slate-600 block mb-1">Level Badge (e.g. 1-5, 6-8, 9-12)</label>
                    <input
                      type="text"
                      value={stream.levelBadge}
                      onChange={e => handleUpdateStream(idx, { ...stream, levelBadge: e.target.value })}
                      placeholder="e.g. 1-5"
                      className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 font-mono font-bold"
                      required
                    />
                  </div>

                  <div className="sm:col-span-6">
                    <label className="text-[11px] font-bold text-slate-600 block mb-1">Stream Title</label>
                    <input
                      type="text"
                      value={stream.title}
                      onChange={e => handleUpdateStream(idx, { ...stream, title: e.target.value })}
                      placeholder="e.g. Primary Section / Secondary Section"
                      className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 font-bold"
                      required
                    />
                  </div>

                  <div className="sm:col-span-3">
                    <label className="text-[11px] font-bold text-slate-600 block mb-1">Theme Accent</label>
                    <select
                      value={stream.colorTheme || 'blue'}
                      onChange={e => handleUpdateStream(idx, { ...stream, colorTheme: e.target.value })}
                      className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 font-medium"
                    >
                      <option value="blue">Blue</option>
                      <option value="purple">Purple</option>
                      <option value="emerald">Emerald Green</option>
                      <option value="amber">Amber / Orange</option>
                      <option value="rose">Rose Red</option>
                      <option value="indigo">Indigo</option>
                    </select>
                  </div>

                  <div className="sm:col-span-12">
                    <label className="text-[11px] font-bold text-slate-600 block mb-1">Stream Description</label>
                    <textarea
                      rows={2}
                      value={stream.description}
                      onChange={e => handleUpdateStream(idx, { ...stream, description: e.target.value })}
                      placeholder="Detailed pedagogical approach, learning goals, interactive methodology..."
                      className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 leading-relaxed"
                    />
                  </div>

                  <div className="sm:col-span-6">
                    <label className="text-[11px] font-bold text-slate-600 block mb-1">Curriculum Highlights</label>
                    <input
                      type="text"
                      value={stream.highlights}
                      onChange={e => handleUpdateStream(idx, { ...stream, highlights: e.target.value })}
                      placeholder="e.g. Classes 1, 2, 3, 4, 5 • General Curriculum"
                      className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                    />
                  </div>

                  <div className="sm:col-span-6">
                    <label className="text-[11px] font-bold text-slate-600 block mb-1">Key Subjects & Focus Areas</label>
                    <input
                      type="text"
                      value={stream.keySubjects}
                      onChange={e => handleUpdateStream(idx, { ...stream, keySubjects: e.target.value })}
                      placeholder="e.g. Science, Mathematics, ICT, English, Bengali"
                      className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                    />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div className="flex justify-end pt-4 border-t border-slate-100">
        <button
          type="submit"
          className="px-6 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs rounded-xl flex items-center gap-2 transition shadow-sm cursor-pointer"
        >
          <Save className="w-4 h-4 text-amber-300" />
          Save Academic Settings
        </button>
      </div>
    </form>
  );
};
