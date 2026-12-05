import React, { useState } from 'react';
import { Eye, X, ChevronLeft, ChevronRight, Sparkles } from 'lucide-react';
import { WebsiteData } from '../../types/website';
import { useLanguage } from '../../context/LanguageContext';
import { t, formatNumber, getLocalizedField } from '../../services/i18n';
import { DEFAULT_GALLERY_BANNER, getBannerBackgroundStyle } from '../../utils/bannerHelper';

interface PublicGalleryProps {
  website: WebsiteData;
}

export const PublicGallery: React.FC<PublicGalleryProps> = ({ website }) => {
  const { language } = useLanguage();
  const galleryAlbums = website.galleryAlbums || [];
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [activeLightboxIndex, setActiveLightboxIndex] = useState<number | null>(null);

  const banner = website.galleryBanner || website.settings?.galleryBanner || DEFAULT_GALLERY_BANNER;
  const bannerStyle = getBannerBackgroundStyle(banner, 'ocean');
  const bannerTitle = language === 'bn'
    ? (banner.titleBn || banner.title || t('gallery.heading', language))
    : (banner.title || t('gallery.heading', language));
  const bannerSubtitle = language === 'bn'
    ? (banner.subtitleBn || banner.subtitle || banner.description || t('gallery.subheading', language))
    : (banner.subtitle || banner.description || t('gallery.subheading', language));
  const bannerBadge = language === 'bn'
    ? (banner.badgeBn || banner.badge || t('gallery.badge', language))
    : (banner.badge || t('gallery.badge', language));

  // অ্যাডমিন প্যানেলের সাথে ১০০% সিঙ্ক:
  // অ্যাডমিন প্যানেলে website.gallery থাকলে সরাসরি সেটাই লোড হবে (ডিলিট করা ছবি আর আসবে না)
  const allImages = React.useMemo(() => {
    if (Array.isArray(website.gallery)) {
      return website.gallery;
    }
    
    // ফলব্যাক হিসেবে অ্যালবামের ছবি (যদি সরাসরি গ্যালারি না থাকে)
    const albumImages = galleryAlbums
      .filter(a => a.isPublished !== false)
      .flatMap(a => a.images || []);
      
    return albumImages.sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  }, [website.gallery, galleryAlbums]);

  const categories = Array.from(new Set(allImages.map(img => img.category))).filter(Boolean);

  const getCategoryLabel = (cat: string) => {
    if (language !== 'bn') return cat;
    const catMap: Record<string, string> = {
      Campus: 'ক্যাম্পাস',
      Events: 'ইভেন্ট ও উৎসব',
      Academic: 'শিক্ষা ও ল্যাব',
      Sports: 'খেলাধুলা ও অ্যাথলেটিকস',
      Cultural: 'সাংস্কৃতিক অনুষ্ঠান',
      Awards: 'পুরস্কার ও সম্মাননা'
    };
    return catMap[cat] || cat;
  };

  const filteredImages = allImages.filter(img =>
    selectedCategory === 'all' || img.category === selectedCategory
  );

  const handlePrev = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (activeLightboxIndex === null) return;
    setActiveLightboxIndex(prev => (prev === 0 ? filteredImages.length - 1 : (prev ?? 0) - 1));
  };

  const handleNext = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (activeLightboxIndex === null) return;
    setActiveLightboxIndex(prev => ((prev ?? 0) + 1) % filteredImages.length);
  };

  const currentLightboxImage = activeLightboxIndex !== null ? filteredImages[activeLightboxIndex] : null;

  return (
    <div className="w-full min-h-screen">
      {/* Full-Width Dynamic Hero Banner */}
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

      {/* Main Content & Gallery Grid */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14 space-y-10">
        {/* Category Filter Bar */}
        <div className="flex flex-wrap items-center justify-center gap-2">
          <button
            onClick={() => setSelectedCategory('all')}
            className={`text-xs px-4 py-2 rounded-xl font-bold transition-all cursor-pointer ${
              selectedCategory === 'all'
                ? 'bg-blue-600 text-white shadow-xs'
                : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
            }`}
          >
            {language === 'bn'
              ? `সকল ছবি (${formatNumber(allImages.length, 'bn')})`
              : `All Photos (${allImages.length})`}
          </button>
          {categories.map(cat => (
            <button
              key={cat}
              onClick={() => setSelectedCategory(cat)}
              className={`text-xs px-4 py-2 rounded-xl font-bold transition-all cursor-pointer ${
                selectedCategory === cat
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
              }`}
            >
              {getCategoryLabel(cat)}
            </button>
          ))}
        </div>

        {/* Images Grid */}
        {filteredImages.length === 0 ? (
          <div className="p-12 text-center text-slate-400 bg-white rounded-2xl border border-slate-200">
            {t('gallery.empty', language) || (language === 'bn' ? 'গ্যালারিতে বর্তমানে কোনো ছবি নেই।' : 'No images available in gallery.')}
          </div>
        ) : (
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
            {filteredImages.map((img, idx) => {
              const caption = getLocalizedField(img, 'caption', language);
              return (
                <div
                  key={img.id || `img-${idx}`}
                  onClick={() => setActiveLightboxIndex(idx)}
                  className="h-52 sm:h-60 rounded-2xl overflow-hidden relative group cursor-pointer shadow-sm border border-slate-200 bg-slate-100"
                >
                  <img
                    src={img.url || img.imageUrl}
                    alt={caption || 'Gallery Image'}
                    className="w-full h-full object-cover group-hover:scale-108 transition-transform duration-500"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/20 to-transparent opacity-0 group-hover:opacity-100 transition-opacity flex flex-col justify-end p-3.5 text-white">
                    {img.category && (
                      <span className="text-[10px] font-bold uppercase tracking-wider text-blue-300">
                        {getCategoryLabel(img.category)}
                      </span>
                    )}
                    {caption && (
                      <p className="text-xs font-semibold line-clamp-2">
                        {caption}
                      </p>
                    )}
                    <div className="mt-2 flex items-center gap-1 text-[11px] text-blue-200">
                      <Eye className="w-3.5 h-3.5" />
                      <span>{language === 'bn' ? 'সম্পূর্ণ ছবি দেখতে ক্লিক করুন' : 'Click to view full photo'}</span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Full-screen Lightbox Modal */}
      {currentLightboxImage && activeLightboxIndex !== null && (
        <div
          onClick={() => setActiveLightboxIndex(null)}
          className="fixed inset-0 z-50 bg-black/90 backdrop-blur-md flex items-center justify-center p-4 sm:p-8"
        >
          <button
            onClick={() => setActiveLightboxIndex(null)}
            className="absolute top-5 right-5 text-white/80 hover:text-white p-2 rounded-full bg-black/40 border border-white/20 z-50 cursor-pointer"
            aria-label="Close Lightbox"
          >
            <X className="w-6 h-6" />
          </button>

          <button
            onClick={handlePrev}
            className="absolute left-4 top-1/2 -translate-y-1/2 text-white/80 hover:text-white p-3 rounded-full bg-black/50 border border-white/20 z-50 cursor-pointer transition-all hover:scale-110"
            aria-label="Previous Image"
          >
            <ChevronLeft className="w-6 h-6" />
          </button>

          <button
            onClick={handleNext}
            className="absolute right-4 top-1/2 -translate-y-1/2 text-white/80 hover:text-white p-3 rounded-full bg-black/50 border border-white/20 z-50 cursor-pointer transition-all hover:scale-110"
            aria-label="Next Image"
          >
            <ChevronRight className="w-6 h-6" />
          </button>

          <div
            onClick={e => e.stopPropagation()}
            className="max-w-4xl max-h-[85vh] w-full flex flex-col items-center justify-center space-y-3"
          >
            <img
              src={currentLightboxImage.url || currentLightboxImage.imageUrl}
              alt={getLocalizedField(currentLightboxImage, 'caption', language)}
              className="max-h-[75vh] w-auto max-w-full object-contain rounded-xl shadow-2xl border border-white/10"
            />
            <div className="text-center text-white space-y-0.5">
              <span className="text-[11px] uppercase tracking-wider text-blue-400 font-bold">
                {getCategoryLabel(currentLightboxImage.category)} • {formatNumber(activeLightboxIndex + 1, language)} / {formatNumber(filteredImages.length, language)}
              </span>
              <p className="text-sm font-semibold">
                {getLocalizedField(currentLightboxImage, 'caption', language)}
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
