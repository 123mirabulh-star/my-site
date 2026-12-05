import React from 'react';
import { Palette, Check, Sparkles } from 'lucide-react';
import { PageBannerConfig } from '../../types/website';
import { BANNER_GRADIENT_PRESETS, getBannerBackgroundStyle } from '../../utils/bannerHelper';

interface BannerColorPickerProps {
  banner: PageBannerConfig;
  onChange: (updated: PageBannerConfig) => void;
  defaultPreset?: string;
  label?: string;
}

export const BannerColorPicker: React.FC<BannerColorPickerProps> = ({
  banner,
  onChange,
  defaultPreset = 'navy',
  label = 'Banner Background Style & Color',
}) => {
  const currentPresetId = banner.presetId || (banner.bgType === 'gradient' ? defaultPreset : undefined);
  const currentBgType = banner.bgType || 'gradient';
  const currentHex = banner.bgColor || '#1e3a8a';

  const handleSelectPreset = (presetId: string) => {
    const preset = BANNER_GRADIENT_PRESETS.find(p => p.id === presetId);
    if (!preset) return;
    onChange({
      ...banner,
      bgType: 'gradient',
      presetId,
      bgGradient: preset.gradient,
      bgColor: preset.preview,
    });
  };

  const handleHexChange = (hex: string) => {
    onChange({
      ...banner,
      bgType: 'solid',
      presetId: undefined,
      bgColor: hex,
      bgGradient: undefined,
    });
  };

  const bannerPreview = getBannerBackgroundStyle(banner, defaultPreset);

  return (
    <div className="space-y-4 bg-slate-50 p-4 sm:p-5 rounded-2xl border border-slate-200">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Palette className="w-4 h-4 text-blue-600" />
          <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider">{label}</h4>
        </div>
        <div className="flex items-center gap-1.5 text-xs">
          <button
            type="button"
            onClick={() => {
              const defaultP = BANNER_GRADIENT_PRESETS.find(p => p.id === defaultPreset) || BANNER_GRADIENT_PRESETS[0];
              onChange({
                ...banner,
                bgType: 'gradient',
                presetId: defaultP.id,
                bgGradient: defaultP.gradient,
                bgColor: defaultP.preview,
              });
            }}
            className={`px-2.5 py-1 rounded-lg font-bold text-[11px] transition cursor-pointer ${
              currentBgType === 'gradient'
                ? 'bg-blue-600 text-white shadow-xs'
                : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
            }`}
          >
            Gradient Presets
          </button>
          <button
            type="button"
            onClick={() => {
              onChange({
                ...banner,
                bgType: 'solid',
                presetId: undefined,
                bgColor: currentHex,
                bgGradient: undefined,
              });
            }}
            className={`px-2.5 py-1 rounded-lg font-bold text-[11px] transition cursor-pointer ${
              currentBgType === 'solid'
                ? 'bg-blue-600 text-white shadow-xs'
                : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
            }`}
          >
            Solid Color (Hex)
          </button>
        </div>
      </div>

      {/* Preset Swatches */}
      {currentBgType === 'gradient' && (
        <div className="space-y-2">
          <label className="text-[11px] font-bold text-slate-600 flex items-center gap-1">
            <Sparkles className="w-3 h-3 text-amber-500" />
            Curated Institutional Gradient Presets:
          </label>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            {BANNER_GRADIENT_PRESETS.map(preset => {
              const isSelected = currentPresetId === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => handleSelectPreset(preset.id)}
                  style={{ background: preset.gradient }}
                  className={`h-14 rounded-xl p-2.5 text-left text-white relative transition-all flex flex-col justify-end shadow-xs cursor-pointer ${
                    isSelected
                      ? 'ring-2 ring-offset-2 ring-blue-600 scale-[1.02]'
                      : 'opacity-85 hover:opacity-100 hover:scale-[1.01]'
                  }`}
                >
                  <span className="text-[11px] font-extrabold drop-shadow-xs">{preset.name}</span>
                  {isSelected && (
                    <span className="absolute top-1.5 right-1.5 w-4 h-4 rounded-full bg-white text-blue-700 flex items-center justify-center shadow-xs">
                      <Check className="w-3 h-3" />
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Solid Hex Color Picker */}
      {currentBgType === 'solid' && (
        <div className="space-y-2">
          <label className="text-[11px] font-bold text-slate-600">Custom Solid Hex Color:</label>
          <div className="flex items-center gap-3">
            <input
              type="color"
              value={currentHex.startsWith('#') ? currentHex : '#1e3a8a'}
              onChange={e => handleHexChange(e.target.value)}
              className="w-12 h-10 p-1 rounded-xl border border-slate-300 cursor-pointer bg-white"
            />
            <input
              type="text"
              value={currentHex}
              onChange={e => handleHexChange(e.target.value)}
              placeholder="#1e3a8a"
              className="w-36 px-3 py-2 text-xs font-mono font-bold bg-white border border-slate-300 rounded-xl focus:ring-2 focus:ring-blue-500 focus:outline-hidden"
            />
            <div className="flex items-center gap-1.5 flex-wrap">
              {['#0f172a', '#1e3a8a', '#065f46', '#581c87', '#881337', '#0e7490', '#1e293b'].map(c => (
                <button
                  key={c}
                  type="button"
                  onClick={() => handleHexChange(c)}
                  style={{ backgroundColor: c }}
                  className={`w-7 h-7 rounded-lg border border-white shadow-xs cursor-pointer transition-transform ${
                    currentHex.toLowerCase() === c.toLowerCase() ? 'scale-110 ring-2 ring-blue-500' : 'hover:scale-105'
                  }`}
                  title={c}
                />
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Live Preview Box */}
      <div className="pt-2 border-t border-slate-200/70">
        <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-1.5">
          Live Banner Look Preview
        </span>
        <div
          className="relative overflow-hidden rounded-xl p-4 sm:p-5 shadow-xs text-white"
          style={bannerPreview.style}
        >
          <div className="relative z-10 space-y-1">
            {banner.badge && (
              <span className="inline-block text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-white/20 backdrop-blur-xs">
                {banner.badge}
              </span>
            )}
            <h5 className="text-base sm:text-lg font-black tracking-tight text-white drop-shadow-xs">
              {banner.title || 'Institutional Page Banner Title'}
            </h5>
            <p className="text-xs text-slate-200/90 max-w-xl font-medium">
              {banner.subtitle || banner.description || 'Editable subtitle and institutional highlights preview text will render here.'}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
