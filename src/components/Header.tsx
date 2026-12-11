import React, { useState } from 'react';
import { BookOpen, Menu, X } from 'lucide-react';
import { AppView } from '../types/qaida';

interface HeaderProps {
  currentView: AppView;
  lastVisitedOrder: number;
  onNavigate: (view: AppView) => void;
  onScrollToSection: (sectionId: string) => void;
}

export const Header: React.FC<HeaderProps> = ({
  currentView,
  lastVisitedOrder,
  onNavigate,
  onScrollToSection,
}) => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const handleSectionLink = (sectionId: string) => {
    setMobileMenuOpen(false);
    if (currentView.kind !== 'home') {
      onNavigate({ kind: 'home' });
      setTimeout(() => onScrollToSection(sectionId), 80);
    } else {
      onScrollToSection(sectionId);
    }
  };

  return (
    <header className="sticky top-0 z-40 border-b border-[#064E3B]/12 bg-[#FAF8F2]/95 backdrop-blur-md">
      <div className="mx-auto flex max-w-[1360px] items-center justify-between gap-8 px-4 py-3.5 sm:px-6 lg:px-8">
        {/* Zone 1: Single-line brand wordmark */}
        <button
          type="button"
          onClick={() => {
            setMobileMenuOpen(false);
            onNavigate({ kind: 'home' });
          }}
          className="flex items-center gap-2.5 text-lg font-bold tracking-tight text-[#064E3B] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#064E3B]"
        >
          <BookOpen className="h-5 w-5 text-[#B58E3C] shrink-0" aria-hidden="true" />
          <span className="font-urdu-ui">نورانی قاعدہ اکیڈمی</span>
        </button>

        {/* Zone 2: Concise single-line navigation links */}
        <nav
          aria-label="بنیادی مینو"
          className="hidden lg:flex items-center gap-6 text-sm font-medium text-[#37413C]"
        >
          <button
            type="button"
            onClick={() => handleSectionLink('takhtis-section')}
            className="whitespace-nowrap shrink-0 py-1 hover:text-[#064E3B] hover:underline underline-offset-8 decoration-[#B58E3C] transition-colors"
          >
            تختیاں
          </button>
          <button
            type="button"
            onClick={() => {
              setMobileMenuOpen(false);
              onNavigate({ kind: 'educational', pageNumber: 32 });
            }}
            className="whitespace-nowrap shrink-0 py-1 hover:text-[#064E3B] hover:underline underline-offset-8 decoration-[#B58E3C] transition-colors"
          >
            نماز و کلمات
          </button>
          <button
            type="button"
            onClick={() => handleSectionLink('surahs-section')}
            className="whitespace-nowrap shrink-0 py-1 hover:text-[#064E3B] hover:underline underline-offset-8 decoration-[#B58E3C] transition-colors"
          >
            قرآنی سورتیں
          </button>
          <button
            type="button"
            onClick={() => handleSectionLink('qa-section')}
            className="whitespace-nowrap shrink-0 py-1 hover:text-[#064E3B] hover:underline underline-offset-8 decoration-[#B58E3C] transition-colors"
          >
            سوالات و جوابات
          </button>
          <button
            type="button"
            onClick={() => {
              setMobileMenuOpen(false);
              onNavigate({ kind: 'manage' });
            }}
            className={`whitespace-nowrap shrink-0 py-1 transition-colors ${
              currentView.kind === 'manage'
                ? 'text-[#064E3B] font-semibold underline underline-offset-8 decoration-[#B58E3C]'
                : 'hover:text-[#064E3B] hover:underline underline-offset-8 decoration-[#B58E3C]'
            }`}
          >
            ترتیب و انتظام
          </button>
        </nav>

        {/* Zone 3: Single Primary Action */}
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => {
              setMobileMenuOpen(false);
              onNavigate({ kind: 'takhti', takhtiOrder: lastVisitedOrder });
            }}
            className="hidden sm:inline-flex items-center justify-center rounded-lg bg-[#064E3B] px-4 py-2 text-xs sm:text-sm font-medium text-[#FAF8F2] hover:bg-[#065F46] transition-colors whitespace-nowrap shrink-0 shadow-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#064E3B]"
          >
            {lastVisitedOrder > 1 ? `تختی ${lastVisitedOrder} جاری رکھیں` : 'تختی ۱ سے آغاز کریں'}
          </button>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            aria-label={mobileMenuOpen ? 'مینو بند کریں' : 'مینو کھولیں'}
            aria-expanded={mobileMenuOpen}
            className="inline-flex lg:hidden h-10 w-10 items-center justify-center rounded-lg border border-[#064E3B]/20 text-[#064E3B] hover:bg-[#064E3B]/5 transition-colors"
          >
            {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <div className="lg:hidden border-t border-[#064E3B]/10 bg-[#FAF8F2] px-4 py-3 space-y-1.5">
          <button
            type="button"
            onClick={() => handleSectionLink('takhtis-section')}
            className="block w-full text-right rounded-lg px-3 py-2.5 text-sm font-medium text-[#1C2420] hover:bg-[#064E3B]/5"
          >
            نورانی قاعدہ کی تختیاں (۱ تا ۳۰)
          </button>
          <button
            type="button"
            onClick={() => {
              setMobileMenuOpen(false);
              onNavigate({ kind: 'educational', pageNumber: 32 });
            }}
            className="block w-full text-right rounded-lg px-3 py-2.5 text-sm font-medium text-[#1C2420] hover:bg-[#064E3B]/5"
          >
            نماز، چھ کلمے اور مسنون دعائیں
          </button>
          <button
            type="button"
            onClick={() => handleSectionLink('surahs-section')}
            className="block w-full text-right rounded-lg px-3 py-2.5 text-sm font-medium text-[#1C2420] hover:bg-[#064E3B]/5"
          >
            قرآنی سورتیں
          </button>
          <button
            type="button"
            onClick={() => handleSectionLink('qa-section')}
            className="block w-full text-right rounded-lg px-3 py-2.5 text-sm font-medium text-[#1C2420] hover:bg-[#064E3B]/5"
          >
            سوالات و جوابات
          </button>
          <button
            type="button"
            onClick={() => {
              setMobileMenuOpen(false);
              onNavigate({ kind: 'manage' });
            }}
            className="block w-full text-right rounded-lg px-3 py-2.5 text-sm font-medium text-[#1C2420] hover:bg-[#064E3B]/5"
          >
            ترتیب و انتظام
          </button>
          <button
            type="button"
            onClick={() => {
              setMobileMenuOpen(false);
              onNavigate({ kind: 'takhti', takhtiOrder: lastVisitedOrder });
            }}
            className="mt-2 block w-full text-center rounded-lg bg-[#064E3B] px-4 py-2.5 text-sm font-medium text-[#FAF8F2]"
          >
            {lastVisitedOrder > 1 ? `تختی ${lastVisitedOrder} جاری رکھیں` : 'تختی ۱ سے آغاز کریں'}
          </button>
        </div>
      )}
    </header>
  );
};
