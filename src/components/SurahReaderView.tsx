import React from 'react';
import { ArrowLeft, ArrowRight, Home } from 'lucide-react';
import { VERIFIED_SURAHS } from '../data/educationalPages';

interface SurahReaderViewProps {
  surahId: string;
  onGoHome: () => void;
  onSelectSurah: (surahId: string) => void;
}

export const SurahReaderView: React.FC<SurahReaderViewProps> = ({
  surahId,
  onGoHome,
  onSelectSurah,
}) => {
  const index = VERIFIED_SURAHS.findIndex((s) => s.id === surahId);
  const currentIndex = index >= 0 ? index : 0;
  const surah = VERIFIED_SURAHS[currentIndex];
  const prevSurah = currentIndex > 0 ? VERIFIED_SURAHS[currentIndex - 1] : null;
  const nextSurah =
    currentIndex < VERIFIED_SURAHS.length - 1 ? VERIFIED_SURAHS[currentIndex + 1] : null;

  return (
    <div className="islamic-lattice-bg min-h-screen pb-16">
      <div className="sticky top-0 z-30 border-b border-[#D4AF5A]/25 bg-[#064E3B] text-[#FAF8F2] shadow-md">
        <div className="mx-auto flex max-w-[1100px] items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <button
            type="button"
            onClick={onGoHome}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#FAF8F2]/25 bg-[#FAF8F2]/10 px-3 py-1.5 text-xs sm:text-sm font-semibold hover:bg-[#FAF8F2]/20 whitespace-nowrap"
          >
            <Home className="h-4 w-4" />
            <span>صفحہ اول</span>
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={!prevSurah}
              onClick={() => prevSurah && onSelectSurah(prevSurah.id)}
              className="inline-flex items-center gap-1 rounded-lg border border-[#FAF8F2]/25 bg-[#053D2E] px-3 py-1.5 text-xs sm:text-sm font-medium hover:bg-[#047857] disabled:opacity-40 disabled:pointer-events-none whitespace-nowrap"
            >
              <ArrowRight className="h-4 w-4" />
              <span className="hidden sm:inline">پچھلی سورت</span>
            </button>

            <span className="rounded-lg border border-[#D4AF5A]/40 bg-[#053D2E] px-3 py-1.5 text-xs sm:text-sm font-bold whitespace-nowrap">
              {surah.nameUrdu}
            </span>

            <button
              type="button"
              disabled={!nextSurah}
              onClick={() => nextSurah && onSelectSurah(nextSurah.id)}
              className="inline-flex items-center gap-1 rounded-lg border border-[#FAF8F2]/25 bg-[#053D2E] px-3 py-1.5 text-xs sm:text-sm font-medium hover:bg-[#047857] disabled:opacity-40 disabled:pointer-events-none whitespace-nowrap"
            >
              <span className="hidden sm:inline">اگلی سورت</span>
              <ArrowLeft className="h-4 w-4" />
            </button>
          </div>

          <div className="hidden sm:block text-xs text-[#D4AF5A] tabular-nums">
            سورت {currentIndex + 1} / {VERIFIED_SURAHS.length}
          </div>
        </div>
      </div>

      {/* Surah Tabs */}
      <div className="mx-auto max-w-[950px] px-4 pt-6 sm:px-6">
        <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-[#064E3B]/15 bg-[#F4EFE6] p-1.5">
          {VERIFIED_SURAHS.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => onSelectSurah(s.id)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                s.id === surah.id
                  ? 'bg-[#064E3B] text-[#FAF8F2]'
                  : 'text-[#37413C] hover:bg-[#FFFFFF]/70 hover:text-[#064E3B]'
              }`}
            >
              {s.nameUrdu}
            </button>
          ))}
        </div>
      </div>

      {/* Focused Quranic Reading Frame */}
      <div className="mx-auto mt-6 max-w-[950px] px-4 sm:px-6">
        <div className="rounded-3xl border-2 border-[#B58E3C]/45 bg-[#FFFFFF] p-6 sm:p-10 shadow-md">
          <div className="border-b border-[#064E3B]/15 pb-5 text-center">
            <h1 className="font-arabic text-3xl sm:text-4xl font-bold text-[#064E3B]">
              {surah.nameArabic}
            </h1>
            <p className="mt-2 text-sm font-medium text-[#4A5550]">
              {surah.nameUrdu} · سورت نمبر {surah.number} · {surah.revelationType} · {surah.verseCount} آیات
            </p>
          </div>

          {surah.bismillah && (
            <p
              dir="rtl"
              className="font-arabic mt-6 text-center text-2xl sm:text-3xl text-[#064E3B]"
            >
              {surah.bismillah}
            </p>
          )}

          <div
            dir="rtl"
            className="font-arabic mt-6 space-y-4 rounded-2xl border border-[#064E3B]/10 bg-[#FAF8F2] p-6 sm:p-8 text-right text-3xl sm:text-4xl leading-[2.7] text-[#1C2420]"
          >
            {surah.verses.map((v) => (
              <div
                key={v.number}
                className="border-b border-[#064E3B]/8 pb-3 last:border-b-0 last:pb-0"
              >
                <span>{v.arabic}</span>{' '}
                <span className="text-2xl sm:text-3xl font-bold text-[#B58E3C]">
                  ﴿{v.number.toLocaleString('ar-EG')}﴾
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
