import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  BookOpenCheck,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Download,
  Edit3,
  FileText,
  Layers,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { CATEGORY_OPTIONS, SEARCH_SUGGESTIONS } from '../data/defaultTakhtis';
import {
  DAILY_AND_NAMAZ_DUAS,
  DEFAULT_QA_ITEMS,
  SIX_KALIMAS,
  VERIFIED_SURAHS,
} from '../data/educationalPages';
import { PDF_BOOKS } from '../data/pdfBooks';
import {
  AppView,
  EducationalPageData,
  LessonCategory,
  PdfBook,
  QAItem,
  SurahItem,
  TakhtiPage,
} from '../types/qaida';
import { preloadTakhtiImage } from '../utils/imageCache';

interface HomepageProps {
  takhtis: TakhtiPage[];
  completedIds: string[];
  lastVisitedOrder: number;
  educationalPages: EducationalPageData[];
  qaItems: QAItem[];
  onNavigate: (view: AppView) => void;
  onResetProgress: () => void;
  onUpdateQAItems: (items: QAItem[]) => void;
  onResetQAItems: () => void;
}

type SearchResult =
  | { kind: 'takhti'; takhti: TakhtiPage }
  | { kind: 'educational'; page: EducationalPageData }
  | { kind: 'surah'; surah: SurahItem }
  | { kind: 'qa'; qa: QAItem }
  | { kind: 'pdf'; book: PdfBook };

const QA_TOPIC_OPTIONS: { id: QAItem['topic'] | 'all'; label: string }[] = [
  { id: 'all', label: 'تمام سوالات' },
  { id: 'huroof-harakat', label: 'حروف اور حرکات' },
  { id: 'tajweed-madd', label: 'مد، لین اور قلقلہ' },
  { id: 'noon-meem', label: 'نون و میم ساکن' },
  { id: 'namaz-wudu', label: 'نماز اور وضو' },
];

function normalizeUrduArabic(text: string): string {
  return text
    .trim()
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0670\u06D6-\u06ED]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/[ىي]/g, 'ی')
    .replace(/ك/g, 'ک')
    .replace(/ه/g, 'ہ');
}

export const Homepage: React.FC<HomepageProps> = ({
  takhtis,
  completedIds,
  lastVisitedOrder,
  educationalPages,
  qaItems,
  onNavigate,
  onResetProgress,
  onUpdateQAItems,
  onResetQAItems,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState<LessonCategory | 'all'>('all');
  const [showResetProgressConfirm, setShowResetProgressConfirm] = useState(false);

  // Q&A section state
  const [qaTopicFilter, setQaTopicFilter] = useState<QAItem['topic'] | 'all'>('all');
  const [expandedQAIds, setExpandedQAIds] = useState<Record<string, boolean>>({});
  const [highlightedQAId, setHighlightedQAId] = useState<string | null>(null);
  const [isEditingQA, setIsEditingQA] = useState(false);
  const [draftQAItems, setDraftQAItems] = useState<QAItem[]>(qaItems);

  const totalTakhtis = takhtis.length;
  const completedCount = completedIds.filter((id) => takhtis.some((t) => t.id === id)).length;
  const remainingCount = Math.max(0, totalTakhtis - completedCount);
  const completionPct =
    totalTakhtis > 0 ? Math.round((completedCount / totalTakhtis) * 100) : 0;

  const searchResults: SearchResult[] = useMemo(() => {
    const q = searchQuery.trim();
    if (!q) return [];
    const normQ = normalizeUrduArabic(q);

    const numericMatch = q.match(/\d+/);
    const numVal = numericMatch ? parseInt(numericMatch[0], 10) : null;

    const results: SearchResult[] = [];

    for (const takhti of takhtis) {
      const haystack = normalizeUrduArabic(
        `${takhti.title} ${takhti.subtitle} ${takhti.categoryLabel} ${takhti.keywords.join(' ')} تختی ${takhti.order}`
      );
      if (haystack.includes(normQ) || (numVal !== null && takhti.order === numVal)) {
        results.push({ kind: 'takhti', takhti });
      }
    }

    for (const page of educationalPages) {
      const stepsText = (page.namazSteps || [])
        .map((s) => `${s.title} ${s.urduExplanation}`)
        .join(' ');
      const secText = (page.sections || [])
        .map((s) => `${s.heading} ${s.body}`)
        .join(' ');
      const haystack = normalizeUrduArabic(
        `${page.title} ${page.subtitle} ${page.intro} ${stepsText} ${secText} صفحہ ${page.pageNumber}`
      );
      if (haystack.includes(normQ) || (numVal !== null && page.pageNumber === numVal)) {
        results.push({ kind: 'educational', page });
      }
    }

    for (const surah of VERIFIED_SURAHS) {
      const haystack = normalizeUrduArabic(
        `${surah.nameUrdu} ${surah.nameArabic} سورت سورة قرآن`
      );
      if (haystack.includes(normQ)) {
        results.push({ kind: 'surah', surah });
      }
    }

    for (const qa of qaItems) {
      const haystack = normalizeUrduArabic(`${qa.question} ${qa.answer} ${qa.topicLabel}`);
      if (haystack.includes(normQ)) {
        results.push({ kind: 'qa', qa });
      }
    }

    for (const book of PDF_BOOKS) {
      const haystack = normalizeUrduArabic(
        `${book.originalTitle} ${book.subtitle} ${book.description} pdf book کتاب مدنی قاعدہ نورانی قاعدہ`
      );
      if (haystack.includes(normQ)) {
        results.push({ kind: 'pdf', book });
      }
    }

    return results;
  }, [searchQuery, takhtis, educationalPages, qaItems]);

  const filteredTakhtis = useMemo(() => {
    if (selectedCategory === 'all') return takhtis;
    return takhtis.filter((t) => t.category === selectedCategory);
  }, [takhtis, selectedCategory]);

  const filteredQAItems = useMemo(() => {
    if (qaTopicFilter === 'all') return qaItems;
    return qaItems.filter((q) => q.topic === qaTopicFilter);
  }, [qaItems, qaTopicFilter]);

  const toggleQAExpand = (id: string) => {
    setExpandedQAIds((prev) => ({
      ...prev,
      [id]: prev[id] === false ? true : false,
    }));
  };

  const handleJumpToQA = (qa: QAItem) => {
    setQaTopicFilter('all');
    setExpandedQAIds((prev) => ({ ...prev, [qa.id]: true }));
    setHighlightedQAId(qa.id);
    setSearchQuery('');
    setTimeout(() => {
      const el = document.getElementById(`qa-card-${qa.id}`);
      el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 60);
    setTimeout(() => setHighlightedQAId(null), 2600);
  };

  const handleStartEditQA = () => {
    setDraftQAItems(JSON.parse(JSON.stringify(qaItems)) as QAItem[]);
    setIsEditingQA(true);
  };

  const handleSaveQA = () => {
    onUpdateQAItems(draftQAItems);
    setIsEditingQA(false);
  };

  const handleAddQAItem = () => {
    const newItem: QAItem = {
      id: `qa-custom-${Date.now()}`,
      topic: 'huroof-harakat',
      topicLabel: 'حروف اور حرکات',
      question: 'نیا سوال یہاں لکھیں؟',
      answer: 'اس سوال کا واضح اردو جواب یہاں تحریر کریں۔',
    };
    setDraftQAItems((prev) => [...prev, newItem]);
  };

  const namazPage = educationalPages.find((p) => p.type === 'namaz');

  return (
    <main className="islamic-lattice-bg min-h-screen">
      {/* 1. Welcome Hero & Course Progress Panel */}
      <section className="relative overflow-hidden border-b border-[#B58E3C]/30 islamic-emerald-bg text-[#FAF8F2]">
        <div className="mx-auto max-w-[1360px] px-4 py-10 sm:px-6 sm:py-14 lg:px-8 lg:py-16">
          <div className="grid grid-cols-1 items-stretch gap-8 lg:grid-cols-12">
            {/* Hero Intro */}
            <div className="lg:col-span-7 flex flex-col justify-center">
              <p className="text-xs sm:text-sm font-medium tracking-wide text-[#D4AF5A]">
                مستند قرآنی تعلیمی پورٹل · مکمل خاموش مطالعہ (بغیر آواز)
              </p>
              <h1
                className="mt-3 text-3xl font-bold leading-snug text-[#FAF8F2] sm:text-4xl lg:text-[2.75rem]"
                style={{ textWrap: 'balance' }}
              >
                <span className="font-urdu block leading-[1.9]">
                  آن لائن نورانی قاعدہ تعلیمی پلیٹ فارم
                </span>
              </h1>
              <p className="mt-4 max-w-2xl text-base leading-relaxed text-[#FAF8F2]/88">
                طلبہ، والدین اور اساتذہ کے لیے ایک پُرسکون، باوقار اور مکمل مفت تعلیمی ویب سائٹ۔
                تمام ۳۰ اصل تختیوں کا مطالعہ کریں، زوم اور قلم کے آلات سے مشق کریں، اور
                نماز، چھ کلمے، مسنون دعائیں، قرآنی سورتیں اور اردو سوالات و جوابات پڑھیں۔
              </p>

              <div className="mt-7 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => onNavigate({ kind: 'takhti', takhtiOrder: lastVisitedOrder })}
                  className="inline-flex items-center gap-2.5 rounded-xl bg-[#B58E3C] px-5 py-3 text-sm font-semibold text-[#1C2420] hover:bg-[#C9A44C] transition-colors shadow-sm whitespace-nowrap"
                >
                  <span>
                    {lastVisitedOrder > 1
                      ? `تختی نمبر ${lastVisitedOrder} سے مطالعہ جاری رکھیں`
                      : 'تختی نمبر ۱ سے مطالعہ شروع کریں'}
                  </span>
                  <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                </button>

                <button
                  type="button"
                  onClick={() => {
                    const el = document.getElementById('takhtis-section');
                    el?.scrollIntoView({ behavior: 'smooth' });
                  }}
                  className="inline-flex items-center gap-2 rounded-xl border border-[#FAF8F2]/25 bg-[#FAF8F2]/10 px-5 py-3 text-sm font-medium text-[#FAF8F2] hover:bg-[#FAF8F2]/18 transition-colors whitespace-nowrap"
                >
                  <span>نورانی قاعدہ کی تختیاں دیکھیں</span>
                </button>
              </div>
            </div>

            {/* Course Progress Panel */}
            <div className="lg:col-span-5 flex flex-col justify-between rounded-2xl border border-[#D4AF5A]/35 bg-[#053D2E]/90 p-6 shadow-md">
              <div>
                <div className="flex items-center justify-between border-b border-[#FAF8F2]/12 pb-3">
                  <h2 className="text-base font-semibold text-[#FAF8F2]">
                    کورس کی مجموعی پیش رفت
                  </h2>
                  <span className="font-latin text-xs font-semibold text-[#D4AF5A] tabular-nums">
                    {completionPct}% · {completedCount}/{totalTakhtis}
                  </span>
                </div>

                {/* Progress Bar */}
                <div className="mt-4">
                  <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#FAF8F2]/12">
                    <div
                      className="h-full rounded-full bg-[#D4AF5A] transition-all duration-300"
                      style={{ width: `${completionPct}%` }}
                    />
                  </div>
                </div>

                {/* 4 Metrics Grid */}
                <div className="mt-5 grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-2 xl:grid-cols-4 gap-2.5 text-center">
                  <div className="rounded-xl border border-[#FAF8F2]/10 bg-[#FAF8F2]/5 p-3">
                    <div className="text-lg font-bold text-[#FAF8F2] tabular-nums">
                      {totalTakhtis}
                    </div>
                    <div className="mt-0.5 text-[11px] text-[#FAF8F2]/80">کل تختیاں</div>
                  </div>
                  <div className="rounded-xl border border-[#FAF8F2]/10 bg-[#FAF8F2]/5 p-3">
                    <div className="text-lg font-bold text-[#D4AF5A] tabular-nums">
                      {completedCount}
                    </div>
                    <div className="mt-0.5 text-[11px] text-[#FAF8F2]/80">مکمل شدہ</div>
                  </div>
                  <div className="rounded-xl border border-[#FAF8F2]/10 bg-[#FAF8F2]/5 p-3">
                    <div className="text-lg font-bold text-[#FAF8F2] tabular-nums">
                      {lastVisitedOrder}
                    </div>
                    <div className="mt-0.5 text-[11px] text-[#FAF8F2]/80">موجودہ تختی</div>
                  </div>
                  <div className="rounded-xl border border-[#FAF8F2]/10 bg-[#FAF8F2]/5 p-3">
                    <div className="text-lg font-bold text-[#FAF8F2] tabular-nums">
                      {remainingCount}
                    </div>
                    <div className="mt-0.5 text-[11px] text-[#FAF8F2]/80">باقی تختیاں</div>
                  </div>
                </div>
              </div>

              <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-[#FAF8F2]/12 pt-3 text-xs text-[#FAF8F2]/75">
                <span>تختی کھول کر مکمل ہونے کا اندراج خود کریں</span>
                <div className="flex items-center gap-3">
                  {completedCount > 0 && (
                    <button
                      type="button"
                      onClick={() => setShowResetProgressConfirm(true)}
                      className="inline-flex items-center gap-1 text-[#FCA5A5] hover:underline whitespace-nowrap"
                    >
                      <RotateCcw className="h-3 w-3" />
                      <span>پیش رفت ری سیٹ</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onNavigate({ kind: 'manage' })}
                    className="text-[#D4AF5A] hover:underline whitespace-nowrap"
                  >
                    صفحات کا انتظام
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. Prominent Professional Search Section */}
      <section className="mx-auto -mt-6 max-w-[1140px] px-4 sm:px-6 lg:px-8 relative z-20">
        <div
          className={`rounded-2xl border bg-[#FFFFFF] p-4 sm:p-6 shadow-md transition-all ${
            searchFocused
              ? 'border-[#064E3B] ring-4 ring-[#064E3B]/10'
              : 'border-[#B58E3C]/35'
          }`}
        >
          <label
            htmlFor="qaida-search-input"
            className="block text-sm font-semibold text-[#064E3B] mb-2.5"
          >
            تختی نمبر، عربی یا اردو سبق، نماز، کلمات، سورتیں یا سوالات تلاش کریں
          </label>

          <div className="relative flex items-center">
            <Search
              className="pointer-events-none absolute right-4 h-5 w-5 text-[#064E3B]/75"
              aria-hidden="true"
            />
            <input
              id="qaida-search-input"
              type="text"
              value={searchQuery}
              onFocus={() => setSearchFocused(true)}
              onBlur={() => setTimeout(() => setSearchFocused(false), 180)}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="سبق تلاش کریں: حروف تہجی، زبر، زیر، پیش، تنوین، جزم، تشدید، مد، قلقلہ، ادغام، اخفاء، نماز..."
              className="w-full rounded-xl border border-[#064E3B]/20 bg-[#FAF8F2] py-3.5 pr-12 pl-11 text-sm sm:text-base text-[#1C2420] placeholder:text-[#5E6862] focus:border-[#064E3B] focus:bg-[#FFFFFF] focus:outline-none transition-colors"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="تلاش صاف کریں"
                className="absolute left-3 flex h-8 w-8 items-center justify-center rounded-lg text-[#4A5550] hover:bg-[#064E3B]/10 hover:text-[#064E3B]"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          {/* Search Suggestions */}
          <div className="mt-3.5 flex flex-wrap items-center gap-1.5">
            <span className="text-xs font-medium text-[#4A5550] ml-1.5">تلاش کے مشہور عنوانات:</span>
            {SEARCH_SUGGESTIONS.map((term) => (
              <button
                key={term}
                type="button"
                onClick={() => setSearchQuery(term)}
                className={`rounded-lg border px-2.5 py-1 text-xs transition-colors whitespace-nowrap ${
                  searchQuery.trim() === term
                    ? 'border-[#064E3B] bg-[#064E3B] text-[#FAF8F2]'
                    : 'border-[#064E3B]/15 bg-[#FAF8F2] text-[#1C2420] hover:border-[#B58E3C] hover:bg-[#F4EFE6]'
                }`}
              >
                {term}
              </button>
            ))}
          </div>

          {/* Live Search Results */}
          {searchQuery.trim() !== '' && (
            <div className="mt-4 border-t border-[#064E3B]/12 pt-4">
              <div className="mb-3 flex items-center justify-between text-xs text-[#4A5550]">
                <span>
                  نتائج برائے "{searchQuery.trim()}" —{' '}
                  <strong className="text-[#064E3B] tabular-nums">{searchResults.length}</strong>{' '}
                  متعلقہ اسباق ملے
                </span>
              </div>

              {searchResults.length === 0 ? (
                <div className="rounded-xl border border-[#064E3B]/10 bg-[#FAF8F2] p-5 text-center text-sm text-[#4A5550]">
                  کوئی مطابق سبق نہیں ملا۔ براہِ کرم دوسرا اردو یا عربی لفظ لکھیں یا نیچے دی گئی فہرست سے تختی منتخب کریں۔
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3 max-h-80 overflow-y-auto pl-1">
                  {searchResults.map((res, idx) => {
                    if (res.kind === 'takhti') {
                      return (
                        <button
                          key={`sr-t-${res.takhti.id}-${idx}`}
                          type="button"
                          onClick={() =>
                            onNavigate({ kind: 'takhti', takhtiOrder: res.takhti.order })
                          }
                          className="flex items-start justify-between gap-3 rounded-xl border border-[#064E3B]/15 bg-[#FAF8F2] p-3.5 text-right hover:border-[#064E3B] hover:bg-[#F4EFE6] transition-colors"
                        >
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-[#B58E3C]">
                              تختی نمبر {res.takhti.order} · {res.takhti.categoryLabel}
                            </div>
                            <div className="mt-1 text-sm font-bold text-[#1C2420] truncate">
                              {res.takhti.title}
                            </div>
                            <div className="mt-0.5 text-xs text-[#4A5550] line-clamp-1">
                              {res.takhti.subtitle}
                            </div>
                          </div>
                          <ArrowLeft className="h-4 w-4 text-[#064E3B] shrink-0 mt-1" />
                        </button>
                      );
                    }
                    if (res.kind === 'educational') {
                      return (
                        <button
                          key={`sr-e-${res.page.id}-${idx}`}
                          type="button"
                          onClick={() =>
                            onNavigate({ kind: 'educational', pageNumber: res.page.pageNumber })
                          }
                          className="flex items-start justify-between gap-3 rounded-xl border border-[#B58E3C]/30 bg-[#FAF8F2] p-3.5 text-right hover:border-[#064E3B] hover:bg-[#F4EFE6] transition-colors"
                        >
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-[#064E3B]">
                              تعلیمی صفحہ {res.page.pageNumber}
                            </div>
                            <div className="mt-1 text-sm font-bold text-[#1C2420] truncate">
                              {res.page.title}
                            </div>
                          </div>
                          <ArrowLeft className="h-4 w-4 text-[#064E3B] shrink-0 mt-1" />
                        </button>
                      );
                    }
                    if (res.kind === 'surah') {
                      return (
                        <button
                          key={`sr-s-${res.surah.id}-${idx}`}
                          type="button"
                          onClick={() => onNavigate({ kind: 'surah', surahId: res.surah.id })}
                          className="flex items-start justify-between gap-3 rounded-xl border border-[#B58E3C]/30 bg-[#FAF8F2] p-3.5 text-right hover:border-[#064E3B] hover:bg-[#F4EFE6] transition-colors"
                        >
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-[#B58E3C]">
                              قرآنی سورت · {res.surah.verseCount} آیات
                            </div>
                            <div className="mt-1 text-sm font-bold text-[#1C2420]">
                              {res.surah.nameUrdu}
                            </div>
                          </div>
                          <ArrowLeft className="h-4 w-4 text-[#064E3B] shrink-0 mt-1" />
                        </button>
                      );
                    }
                    if (res.kind === 'pdf') {
                      return (
                        <button
                          key={`sr-pdf-${res.book.id}-${idx}`}
                          type="button"
                          onClick={() => onNavigate({ kind: 'pdf', bookId: res.book.id })}
                          className="flex items-start justify-between gap-3 rounded-xl border border-[#B58E3C]/35 bg-[#FAF8F2] p-3.5 text-right hover:border-[#064E3B] hover:bg-[#F4EFE6] transition-colors"
                        >
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-[#B58E3C]">
                              PDF Book · {res.book.pageCount} Pages
                            </div>
                            <div className="mt-1 text-sm font-bold text-[#1C2420] truncate">
                              {res.book.originalTitle}
                            </div>
                          </div>
                          <ArrowLeft className="h-4 w-4 text-[#064E3B] shrink-0 mt-1" />
                        </button>
                      );
                    }
                    return (
                      <button
                        key={`sr-qa-${res.qa.id}-${idx}`}
                        type="button"
                        onClick={() => handleJumpToQA(res.qa)}
                        className="flex items-start justify-between gap-3 rounded-xl border border-[#064E3B]/20 bg-[#FAF8F2] p-3.5 text-right hover:border-[#064E3B] hover:bg-[#F4EFE6] transition-colors"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-[#064E3B]">
                            سوال و جواب · {res.qa.topicLabel}
                          </div>
                          <div className="mt-1 text-sm font-bold text-[#1C2420] truncate">
                            {res.qa.question}
                          </div>
                        </div>
                        <ArrowLeft className="h-4 w-4 text-[#064E3B] shrink-0 mt-1" />
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      </section>

      {/* 3. Noorani Qaida Directory — STRICTLY IMAGE-FREE TYPOGRAPHIC CARDS */}
      <section id="takhtis-section" className="mx-auto max-w-[1360px] px-4 py-14 sm:px-6 lg:px-8">
        <div className="flex flex-col gap-5 md:flex-row md:items-end md:justify-between border-b border-[#064E3B]/12 pb-6">
          <div>
            <p className="text-xs font-semibold tracking-wide text-[#B58E3C]">
              اصل نورانی قاعدہ کورس — ترتیب وار صفحات ۱ تا ۳۰
            </p>
            <h2 className="mt-1.5 text-2xl sm:text-3xl font-bold text-[#064E3B]">
              نورانی قاعدہ کی تختیاں
            </h2>
            <p className="mt-1.5 text-sm text-[#4A5550]">
              کسی بھی تختی کارڈ پر کلک کر کے اس کا اصل صفحہ کھولیں، زوم کریں اور قلم یا ہائی لائٹر سے مشق کریں۔
            </p>
          </div>

          {/* Category Filter Tabs */}
          <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-[#064E3B]/12 bg-[#F4EFE6] p-1.5">
            {CATEGORY_OPTIONS.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setSelectedCategory(cat.id)}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  selectedCategory === cat.id
                    ? 'bg-[#064E3B] text-[#FAF8F2] shadow-sm'
                    : 'text-[#37413C] hover:text-[#064E3B] hover:bg-[#FFFFFF]/60'
                }`}
              >
                {cat.label}
              </button>
            ))}
          </div>
        </div>

        {/* 30 Image-Free Typographic Takhti Cards */}
        <div className="mt-8 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {filteredTakhtis.map((takhti) => {
            const isCompleted = completedIds.includes(takhti.id);
            const isLastVisited = lastVisitedOrder === takhti.order;

            return (
              <button
                key={takhti.id}
                type="button"
                onPointerEnter={() => {
                  if (!takhti.isImageDeleted && !takhti.hasCustomImage && takhti.defaultImageUrl) {
                    preloadTakhtiImage(takhti.defaultImageUrl, { priority: 'low' }).catch(() => {});
                  }
                }}
                onFocus={() => {
                  if (!takhti.isImageDeleted && !takhti.hasCustomImage && takhti.defaultImageUrl) {
                    preloadTakhtiImage(takhti.defaultImageUrl, { priority: 'low' }).catch(() => {});
                  }
                }}
                onTouchStart={() => {
                  if (!takhti.isImageDeleted && !takhti.hasCustomImage && takhti.defaultImageUrl) {
                    preloadTakhtiImage(takhti.defaultImageUrl, { priority: 'high' }).catch(() => {});
                  }
                }}
                onClick={() => onNavigate({ kind: 'takhti', takhtiOrder: takhti.order })}
                className={`group relative flex flex-col justify-between overflow-hidden rounded-2xl border p-6 text-right transition-all duration-200 hover:-translate-y-1 hover:shadow-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#064E3B] ${
                  isLastVisited
                    ? 'border-[#B58E3C] bg-gradient-to-b from-[#FFFDF7] to-[#F7F1E1] shadow-sm'
                    : 'border-[#064E3B]/18 bg-gradient-to-b from-[#FFFFFF] to-[#FAF7EE] hover:border-[#064E3B]/55'
                }`}
              >
                {/* Subtle Islamic Geometric Star Ornament in Corner */}
                <svg
                  aria-hidden="true"
                  viewBox="0 0 64 64"
                  className="pointer-events-none absolute -left-3 -top-3 h-16 w-16 text-[#B58E3C]/18 transition-transform duration-300 group-hover:rotate-12"
                >
                  <path
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.5"
                    d="M32 6L39 25L58 32L39 39L32 58L25 39L6 32L25 25Z"
                  />
                  <rect
                    x="19"
                    y="19"
                    width="26"
                    height="26"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.2"
                    transform="rotate(45 32 32)"
                  />
                </svg>

                <div className="relative w-full">
                  {/* Top Row: Prominent Takhti Number & Status */}
                  <div className="flex items-start justify-between gap-2 border-b border-[#064E3B]/12 pb-3.5">
                    <div>
                      <span className="font-latin text-[11px] font-semibold uppercase tracking-widest text-[#B58E3C] block">
                        TAKHTI NO. {takhti.order}
                      </span>
                      <span className="mt-0.5 block text-xl font-bold text-[#064E3B] tabular-nums">
                        تختی نمبر {takhti.order}
                      </span>
                    </div>

                    <div className="flex items-center gap-1 text-xs font-medium shrink-0 pt-1">
                      {isCompleted ? (
                        <span className="inline-flex items-center gap-1 text-[#047857]">
                          <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                          <span>مکمل</span>
                        </span>
                      ) : isLastVisited ? (
                        <span className="inline-flex items-center gap-1 text-[#B58E3C]">
                          <BookOpenCheck className="h-4 w-4" aria-hidden="true" />
                          <span>موجودہ</span>
                        </span>
                      ) : null}
                    </div>
                  </div>

                  {/* Actual Lesson Title Underneath */}
                  <h3 className="mt-4 text-lg font-bold leading-snug text-[#1C2420] group-hover:text-[#064E3B] transition-colors">
                    {takhti.title}
                  </h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-[#4A5550]">
                    {takhti.categoryLabel}
                  </p>
                </div>

                {/* Card Footer Action */}
                <div className="relative mt-6 flex w-full items-center justify-between border-t border-[#064E3B]/10 pt-3.5 text-xs font-semibold text-[#064E3B]">
                  <span>تختی کھولیں</span>
                  <ArrowLeft
                    className="h-4 w-4 text-[#B58E3C] transition-transform duration-200 group-hover:-translate-x-1"
                    aria-hidden="true"
                  />
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* 4. Additional Educational Pages (31–36) */}
      <section
        id="educational-pages-section"
        className="border-t border-[#064E3B]/12 bg-[#F4EFE6]/75 py-14"
      >
        <div className="mx-auto max-w-[1360px] px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col gap-2 border-b border-[#064E3B]/12 pb-6">
            <p className="text-xs font-semibold tracking-wide text-[#B58E3C]">
              اضافی تعلیمی صفحات — ۳۱ تا ۳۶
            </p>
            <h2 className="text-2xl sm:text-3xl font-bold text-[#064E3B]">
              اضافی تعلیمی اسباق
            </h2>
            <p className="text-sm text-[#4A5550]">
              ۳۰ اصل تختیوں کے بعد حروف کی وضاحت، نماز کی مکمل تعلیم، چھ کلمے، دعائیں اور قرآنی سورتیں۔
            </p>
          </div>

          <div className="mt-8 grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
            {educationalPages.map((page) => (
              <button
                key={page.id}
                type="button"
                onClick={() => onNavigate({ kind: 'educational', pageNumber: page.pageNumber })}
                className="group flex flex-col justify-between rounded-2xl border border-[#064E3B]/15 bg-[#FFFFFF] p-6 text-right transition-all duration-200 hover:-translate-y-0.5 hover:border-[#064E3B]/45 hover:shadow-md"
              >
                <div>
                  <div className="flex items-center justify-between border-b border-[#064E3B]/10 pb-3">
                    <span className="text-sm font-bold text-[#B58E3C] tabular-nums">
                      تعلیمی صفحہ {page.pageNumber}
                    </span>
                    <FileText className="h-4 w-4 text-[#064E3B]/70" aria-hidden="true" />
                  </div>
                  <h3 className="mt-4 text-lg font-bold text-[#1C2420] group-hover:text-[#064E3B]">
                    {page.title}
                  </h3>
                  <p className="mt-1.5 text-xs font-medium text-[#064E3B]/80">{page.subtitle}</p>
                  <p className="mt-2.5 text-sm leading-relaxed text-[#4A5550] line-clamp-3">
                    {page.intro}
                  </p>
                </div>

                <div className="mt-5 flex items-center justify-between border-t border-[#064E3B]/10 pt-3 text-xs font-semibold text-[#064E3B]">
                  <span>صفحہ نمبر {page.pageNumber} پڑھیں</span>
                  <ArrowLeft className="h-4 w-4 transition-transform group-hover:-translate-x-1" />
                </div>
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* 5. Dedicated Namaz Learning Section */}
      <section id="namaz-section" className="mx-auto w-full max-w-[1360px] px-0 py-10 sm:px-6 sm:py-14 lg:px-8">
        <div className="rounded-none border-y border-x-0 sm:rounded-3xl sm:border-x border-[#B58E3C]/35 bg-[#FFFFFF] px-2.5 py-5 sm:p-8 shadow-sm">
          <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between border-b border-[#064E3B]/12 pb-5 px-1 sm:px-0">
            <div>
              <p className="text-xs font-semibold text-[#B58E3C]">
                عملی دینی تربیت · مکمل نماز کی ترتیب و اذکار
              </p>
              <h2 className="mt-1 text-2xl sm:text-3xl font-bold text-[#064E3B]">
                نماز کے تعلیمی صفحات
              </h2>
              <p className="mt-1.5 text-sm text-[#4A5550]">
                تکبیرِ تحریمہ، ثناء، تعوذ، تسمیہ، سورۃ الفاتحہ، سورۃ الاخلاص، رکوع، تسمیع، تحمید، سجدہ، تشہد، درودِ ابراہیمی، دعائے ماثورہ، سلام اور دعائے قنوت کی مکمل ترتیب۔
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate({ kind: 'educational', pageNumber: 32 })}
              className="inline-flex items-center gap-2 rounded-xl bg-[#064E3B] px-5 py-2.5 text-sm font-semibold text-[#FAF8F2] hover:bg-[#065F46] transition-colors whitespace-nowrap self-start"
            >
              <span>مکمل نماز صفحہ کھولیں</span>
              <ArrowLeft className="h-4 w-4" />
            </button>
          </div>

          <div className="mt-5 grid grid-cols-1 gap-3 sm:gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {(namazPage?.namazSteps || []).map((step) => (
              <div
                key={step.id}
                className="flex flex-col justify-between rounded-xl sm:rounded-2xl border border-[#064E3B]/12 bg-[#FAF8F2] p-3 sm:p-5"
              >
                <div>
                  <div className="text-xs font-bold text-[#B58E3C] tabular-nums">
                    مرحلہ {step.stepNumber}
                  </div>
                  <h3 className="mt-1 text-base font-bold text-[#064E3B]">{step.title}</h3>
                  {step.arabicText && (
                    <p
                      dir="rtl"
                      className="font-arabic mt-2.5 whitespace-pre-line rounded-xl border border-[#064E3B]/10 bg-[#FFFFFF] p-2.5 sm:p-3 text-right text-lg leading-[2.05] text-[#1C2420] line-clamp-3"
                    >
                      {step.arabicText}
                    </p>
                  )}
                </div>
                <p className="mt-2.5 text-xs leading-relaxed text-[#4A5550] line-clamp-2">
                  {step.urduExplanation}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 6. Six Kalimas & Essential Duas Sections */}
      <section className="mx-auto max-w-[1360px] px-4 pb-14 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          {/* Six Kalimas */}
          <div className="flex flex-col justify-between rounded-2xl border border-[#064E3B]/15 bg-[#FFFFFF] p-6 sm:p-8 shadow-sm">
            <div>
              <div className="flex items-center justify-between border-b border-[#064E3B]/10 pb-3">
                <h2 className="text-xl font-bold text-[#064E3B]">چھ کلمے</h2>
                <span className="text-xs font-medium text-[#B58E3C]">صفحہ ۳۳</span>
              </div>
              <p className="mt-3 text-sm text-[#4A5550]">
                اسلام کے چھ بنیادی کلمات مکمل اعراب اور مستند اردو ترجمے کے ساتھ مطالعہ کے لیے دستیاب ہیں۔
              </p>

              <div className="mt-5 rounded-xl border border-[#B58E3C]/25 bg-[#FAF8F2] p-4 text-center">
                <p className="text-xs font-semibold text-[#B58E3C]">{SIX_KALIMAS[0].title}</p>
                <p
                  dir="rtl"
                  className="font-arabic mt-2 text-2xl sm:text-3xl leading-[2] text-[#064E3B]"
                >
                  {SIX_KALIMAS[0].arabic}
                </p>
                <p className="mt-2 text-sm text-[#37413C]">{SIX_KALIMAS[0].urduTranslation}</p>
              </div>

              <div className="mt-4 grid grid-cols-2 gap-2 text-xs text-[#37413C]">
                {SIX_KALIMAS.map((k) => (
                  <div
                    key={k.id}
                    className="rounded-lg border border-[#064E3B]/10 bg-[#FAF8F2] px-3 py-2 truncate"
                  >
                    {k.title}
                  </div>
                ))}
              </div>
            </div>

            <button
              type="button"
              onClick={() => onNavigate({ kind: 'educational', pageNumber: 33 })}
              className="mt-6 inline-flex items-center justify-center gap-2 rounded-xl bg-[#064E3B] px-5 py-3 text-sm font-semibold text-[#FAF8F2] hover:bg-[#065F46] transition-colors"
            >
              <span>تمام چھ کلمات پڑھیں</span>
              <ArrowLeft className="h-4 w-4" />
            </button>
          </div>

          {/* Essential Duas */}
          <div className="flex flex-col justify-between rounded-2xl border border-[#064E3B]/15 bg-[#FFFFFF] p-6 sm:p-8 shadow-sm">
            <div>
              <div className="flex items-center justify-between border-b border-[#064E3B]/10 pb-3">
                <h2 className="text-xl font-bold text-[#064E3B]">ضروری مسنون دعائیں</h2>
                <span className="text-xs font-medium text-[#B58E3C]">صفحہ ۳۴</span>
              </div>
              <p className="mt-3 text-sm text-[#4A5550]">
                روزمرہ زندگی کی اہم مسنون دعائیں (کھانے، سونے، جاگنے، علم، والدین، گھر اور مسجد کی دعائیں)۔
              </p>

              <div className="mt-5 space-y-3">
                {DAILY_AND_NAMAZ_DUAS.slice(0, 2).map((dua) => (
                  <div
                    key={dua.id}
                    className="rounded-xl border border-[#064E3B]/12 bg-[#FAF8F2] p-4"
                  >
                    <div className="text-xs font-semibold text-[#B58E3C]">{dua.title}</div>
                    <div
                      dir="rtl"
                      className="font-arabic mt-1.5 text-xl sm:text-2xl leading-[1.9] text-[#064E3B]"
                    >
                      {dua.arabic}
                    </div>
                    <div className="mt-1 text-xs text-[#4A5550]">{dua.urduTranslation}</div>
                  </div>
                ))}
              </div>
            </div>

            <button
              type="button"
              onClick={() => onNavigate({ kind: 'educational', pageNumber: 34 })}
              className="mt-6 inline-flex items-center justify-center gap-2 rounded-xl border border-[#064E3B] bg-transparent px-5 py-3 text-sm font-semibold text-[#064E3B] hover:bg-[#064E3B] hover:text-[#FAF8F2] transition-colors"
            >
              <span>تمام دعائیں پڑھیں</span>
              <ArrowLeft className="h-4 w-4" />
            </button>
          </div>
        </div>
      </section>

      {/* 7. Quranic Surahs Section */}
      <section
        id="surahs-section"
        className="border-t border-[#B58E3C]/25 bg-[#064E3B] py-14 text-[#FAF8F2]"
      >
        <div className="mx-auto max-w-[1360px] px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between border-b border-[#FAF8F2]/15 pb-6">
            <div>
              <p className="text-xs font-semibold tracking-wide text-[#D4AF5A]">
                مستند قرآنی متن — مکمل اعراب و حرکات کے ساتھ
              </p>
              <h2 className="mt-1.5 text-2xl sm:text-3xl font-bold text-[#FAF8F2]">
                قرآنِ پاک کی مختصر سورتیں
              </h2>
              <p className="mt-1.5 text-sm text-[#FAF8F2]/80">
                نماز اور روزمرہ تلاوت کے لیے مختصر قرآنی سورتیں واضح عربی رسم الخط اور مکمل آیات کے ساتھ۔
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate({ kind: 'educational', pageNumber: 35 })}
              className="inline-flex items-center gap-2 rounded-xl border border-[#D4AF5A]/50 bg-[#D4AF5A]/15 px-4 py-2.5 text-xs sm:text-sm font-semibold text-[#D4AF5A] hover:bg-[#D4AF5A]/25 transition-colors whitespace-nowrap self-start"
            >
              <Layers className="h-4 w-4" aria-hidden="true" />
              <span>صفحہ ۳۵ (تمام سورتیں ایک ساتھ)</span>
            </button>
          </div>

          <div className="mt-8 grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
            {VERIFIED_SURAHS.map((surah) => (
              <div
                key={surah.id}
                className="flex flex-col justify-between rounded-2xl border border-[#D4AF5A]/30 bg-[#FAF8F2] p-6 text-[#1C2420] shadow-md"
              >
                <div>
                  <div className="flex items-center justify-between border-b border-[#064E3B]/12 pb-3">
                    <div>
                      <h3 className="text-lg font-bold text-[#064E3B]">{surah.nameUrdu}</h3>
                      <p className="text-xs text-[#4A5550]">
                        سورت نمبر {surah.number} · {surah.revelationType} · {surah.verseCount} آیات
                      </p>
                    </div>
                    <span className="font-arabic text-xl font-bold text-[#B58E3C]">
                      {surah.nameArabic}
                    </span>
                  </div>

                  {surah.bismillah && (
                    <p
                      dir="rtl"
                      className="font-arabic mt-4 text-center text-lg text-[#064E3B]/85"
                    >
                      {surah.bismillah}
                    </p>
                  )}

                  <div
                    dir="rtl"
                    className="font-arabic mt-3 rounded-xl border border-[#064E3B]/10 bg-[#FFFFFF] p-4 text-right text-2xl leading-[2.3] text-[#1C2420]"
                  >
                    {surah.verses.map((v) => (
                      <span key={v.number} className="inline">
                        {v.arabic}{' '}
                        <span className="text-lg text-[#B58E3C] font-bold">
                          ﴿{v.number.toLocaleString('ar-EG')}﴾
                        </span>{' '}
                      </span>
                    ))}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => onNavigate({ kind: 'surah', surahId: surah.id })}
                  className="mt-5 inline-flex items-center justify-center gap-2 rounded-xl bg-[#064E3B] px-4 py-2.5 text-xs font-semibold text-[#FAF8F2] hover:bg-[#065F46] transition-colors"
                >
                  <BookOpen className="h-3.5 w-3.5 text-[#D4AF5A]" aria-hidden="true" />
                  <span>بڑے حروف میں مطالعہ کریں</span>
                </button>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 8. FINAL SECTION: Dedicated Urdu Questions & Answers (سوالات و جوابات) */}
      <section id="qa-section" className="mx-auto max-w-[1360px] px-4 py-16 sm:px-6 lg:px-8">
        <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between border-b border-[#064E3B]/15 pb-6">
          <div>
            <p className="text-xs font-semibold tracking-wide text-[#B58E3C]">
              آخری تعلیمی باب — مکمل اردو رہنمائی
            </p>
            <h2 className="mt-1.5 text-2xl sm:text-3xl font-bold text-[#064E3B]">
              سوالات و جوابات
            </h2>
            <p className="mt-1.5 text-sm text-[#4A5550]">
              نورانی قاعدہ کے بنیادی حروف، حرکات، قواعدِ تجوید، نماز اور وضو سے متعلق اہم تعلیمی سوالات اور ان کے سادہ اردو جوابات۔
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {!isEditingQA ? (
              <button
                type="button"
                onClick={handleStartEditQA}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#064E3B]/25 bg-[#FFFFFF] px-4 py-2 text-xs font-semibold text-[#064E3B] hover:bg-[#F4EFE6]"
              >
                <Edit3 className="h-3.5 w-3.5" />
                <span>سوالات میں ترمیم کریں</span>
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={handleAddQAItem}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#064E3B] bg-[#FAF8F2] px-3.5 py-2 text-xs font-semibold text-[#064E3B] hover:bg-[#F4EFE6]"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>نیا سوال</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onResetQAItems();
                    setDraftQAItems(DEFAULT_QA_ITEMS);
                    setIsEditingQA(false);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#064E3B]/20 bg-[#FFFFFF] px-3.5 py-2 text-xs font-medium text-[#4A5550]"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>اصل بحال کریں</span>
                </button>
                <button
                  type="button"
                  onClick={handleSaveQA}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#064E3B] px-4 py-2 text-xs font-semibold text-[#FAF8F2] hover:bg-[#065F46]"
                >
                  <Check className="h-3.5 w-3.5" />
                  <span>محفوظ کریں</span>
                </button>
              </>
            )}
          </div>
        </div>

        {/* Topic Filter Tabs */}
        {!isEditingQA && (
          <div className="mt-6 flex flex-wrap items-center gap-1.5 rounded-xl border border-[#064E3B]/12 bg-[#F4EFE6] p-1.5 w-fit">
            {QA_TOPIC_OPTIONS.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setQaTopicFilter(t.id)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  qaTopicFilter === t.id
                    ? 'bg-[#064E3B] text-[#FAF8F2]'
                    : 'text-[#37413C] hover:text-[#064E3B] hover:bg-[#FFFFFF]/70'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        )}

        {/* Questions & Answers Grid */}
        {isEditingQA ? (
          <div className="mt-8 space-y-4">
            {draftQAItems.map((qa, idx) => (
              <div
                key={qa.id}
                className="rounded-2xl border border-[#064E3B]/20 bg-[#FFFFFF] p-5 shadow-xs space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <select
                    value={qa.topic}
                    onChange={(e) => {
                      const val = e.target.value as QAItem['topic'];
                      const label =
                        QA_TOPIC_OPTIONS.find((o) => o.id === val)?.label || qa.topicLabel;
                      const copy = [...draftQAItems];
                      copy[idx] = { ...qa, topic: val, topicLabel: label };
                      setDraftQAItems(copy);
                    }}
                    className="rounded-lg border border-[#064E3B]/20 bg-[#FAF8F2] px-3 py-1.5 text-xs font-medium text-[#064E3B]"
                  >
                    {QA_TOPIC_OPTIONS.filter((o) => o.id !== 'all').map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => setDraftQAItems(draftQAItems.filter((item) => item.id !== qa.id))}
                    className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs text-[#DC2626] hover:bg-[#DC2626]/10"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>حذف</span>
                  </button>
                </div>

                <input
                  type="text"
                  value={qa.question}
                  onChange={(e) => {
                    const copy = [...draftQAItems];
                    copy[idx] = { ...qa, question: e.target.value };
                    setDraftQAItems(copy);
                  }}
                  className="w-full rounded-xl border border-[#064E3B]/20 bg-[#FAF8F2] px-3.5 py-2 text-sm font-bold text-[#064E3B]"
                />
                <textarea
                  rows={2}
                  value={qa.answer}
                  onChange={(e) => {
                    const copy = [...draftQAItems];
                    copy[idx] = { ...qa, answer: e.target.value };
                    setDraftQAItems(copy);
                  }}
                  className="w-full rounded-xl border border-[#064E3B]/20 bg-[#FAF8F2] px-3.5 py-2 text-sm text-[#1C2420]"
                />
                <input
                  type="text"
                  dir="rtl"
                  placeholder="عربی مثال (اختیاری)"
                  value={qa.arabicExample || ''}
                  onChange={(e) => {
                    const copy = [...draftQAItems];
                    copy[idx] = { ...qa, arabicExample: e.target.value };
                    setDraftQAItems(copy);
                  }}
                  className="font-arabic w-full rounded-xl border border-[#064E3B]/20 bg-[#FAF8F2] px-3.5 py-2 text-lg text-[#064E3B]"
                />
              </div>
            ))}
          </div>
        ) : (
          <div className="mt-8 grid grid-cols-1 gap-4 lg:grid-cols-2">
            {filteredQAItems.map((qa, idx) => {
              const isOpen = expandedQAIds[qa.id] !== false;
              const isHighlighted = highlightedQAId === qa.id;

              return (
                <article
                  key={qa.id}
                  id={`qa-card-${qa.id}`}
                  className={`rounded-2xl border bg-[#FFFFFF] p-5 sm:p-6 transition-all ${
                    isHighlighted
                      ? 'border-[#B58E3C] ring-4 ring-[#B58E3C]/25'
                      : 'border-[#064E3B]/15 hover:border-[#064E3B]/35'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => toggleQAExpand(qa.id)}
                    aria-expanded={isOpen}
                    className="flex w-full items-start justify-between gap-3 text-right"
                  >
                    <div>
                      <span className="text-xs font-semibold text-[#B58E3C]">
                        سوال {idx + 1} · {qa.topicLabel}
                      </span>
                      <h3 className="mt-1 text-base sm:text-lg font-bold text-[#064E3B]">
                        {qa.question}
                      </h3>
                    </div>
                    <span className="mt-1 rounded-lg border border-[#064E3B]/12 bg-[#FAF8F2] p-1.5 text-[#064E3B] shrink-0">
                      {isOpen ? (
                        <ChevronUp className="h-4 w-4" />
                      ) : (
                        <ChevronDown className="h-4 w-4" />
                      )}
                    </span>
                  </button>

                  {isOpen && (
                    <div className="mt-3.5 border-t border-[#064E3B]/10 pt-3.5">
                      <p className="text-sm sm:text-base leading-[2] text-[#1C2420]">
                        {qa.answer}
                      </p>
                      {qa.arabicExample && (
                        <div
                          dir="rtl"
                          className="font-arabic mt-3 inline-block rounded-xl border border-[#B58E3C]/30 bg-[#FAF8F2] px-4 py-2 text-xl text-[#064E3B]"
                        >
                          {qa.arabicExample}
                        </div>
                      )}
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* 9. FINAL SECTION: Additional Reading — PDF Books */}
      <section
        id="pdf-books-section"
        className="border-t border-[#064E3B]/15 bg-[#F4EFE6]/85 py-16"
      >
        <div className="mx-auto max-w-[1360px] px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col gap-2 border-b border-[#064E3B]/15 pb-6 md:flex-row md:items-end md:justify-between">
            <div>
              <p className="text-xs font-semibold tracking-wide text-[#B58E3C]">
                اضافی مطالعہ — اصل پی ڈی ایف کتب
              </p>
              <h2
                dir="ltr"
                className="font-latin mt-1.5 text-2xl sm:text-3xl font-bold text-[#064E3B] text-right sm:text-right"
                style={{ textWrap: 'balance' }}
              >
                Additional Reading — PDF Books
              </h2>
              <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[#4A5550]">
                مکمل اصل پی ڈی ایف کتابیں براہِ راست ویب سائٹ کے اندر کھول کر پڑھیں۔ کسی بھی کتاب کے کارڈ پر کلک کریں اور مکمل زوم اور صفحہ نیویگیشن کنٹرولز کے ساتھ مطالعہ کریں۔
              </p>
            </div>
          </div>

          <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-2">
            {PDF_BOOKS.map((book, idx) => (
              <article
                key={book.id}
                role="button"
                tabIndex={0}
                onClick={() => onNavigate({ kind: 'pdf', bookId: book.id })}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onNavigate({ kind: 'pdf', bookId: book.id });
                  }
                }}
                className="group relative flex cursor-pointer flex-col justify-between overflow-hidden rounded-2xl border border-[#064E3B]/18 bg-gradient-to-b from-[#FFFFFF] to-[#FAF7EE] p-6 sm:p-8 text-right shadow-sm transition-all duration-200 hover:-translate-y-1 hover:border-[#064E3B]/55 hover:shadow-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#064E3B]"
              >
                {/* Subtle Islamic Geometric Ornament */}
                <svg
                  aria-hidden="true"
                  viewBox="0 0 80 80"
                  className="pointer-events-none absolute -left-4 -top-4 h-24 w-24 text-[#B58E3C]/16 transition-transform duration-300 group-hover:rotate-12"
                >
                  <path
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.5"
                    d="M40 8L49 31L72 40L49 49L40 72L31 49L8 40L31 31Z"
                  />
                  <rect
                    x="24"
                    y="24"
                    width="32"
                    height="32"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.2"
                    transform="rotate(45 40 40)"
                  />
                </svg>

                <div className="relative">
                  {/* Clean Unboxed Metadata Header */}
                  <div className="flex items-center justify-between gap-3 border-b border-[#064E3B]/12 pb-4">
                    <div className="font-latin flex items-center gap-2 text-xs font-semibold text-[#B58E3C] tabular-nums">
                      <span>Book 0{idx + 1}</span>
                      <span aria-hidden="true">·</span>
                      <span>{book.pageCount} Pages</span>
                      <span aria-hidden="true">·</span>
                      <span>{book.languageLabel}</span>
                    </div>
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#B58E3C]/30 bg-[#064E3B] text-[#D4AF5A] shrink-0">
                      <BookOpen className="h-5 w-5" aria-hidden="true" />
                    </div>
                  </div>

                  {/* Original PDF Book Title */}
                  <h3
                    dir={book.direction}
                    className={`mt-5 text-xl sm:text-2xl font-bold text-[#064E3B] group-hover:text-[#047857] transition-colors ${
                      book.direction === 'rtl' ? 'font-urdu-ui leading-relaxed' : 'font-latin text-left'
                    }`}
                  >
                    {book.originalTitle}
                  </h3>

                  <p
                    dir={book.direction}
                    className={`mt-1 text-xs sm:text-sm font-semibold text-[#B58E3C] ${
                      book.direction === 'ltr' ? 'font-latin text-left' : ''
                    }`}
                  >
                    {book.subtitle}
                  </p>

                  <p
                    dir={book.direction}
                    className={`mt-3 text-sm leading-relaxed text-[#4A5550] ${
                      book.direction === 'ltr' ? 'font-latin text-left' : ''
                    }`}
                  >
                    {book.description}
                  </p>
                </div>

                {/* Card Action Bar */}
                <div className="relative mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-[#064E3B]/12 pt-4">
                  <span className="inline-flex items-center gap-2 rounded-xl bg-[#064E3B] px-4 py-2.5 text-xs sm:text-sm font-semibold text-[#FAF8F2] group-hover:bg-[#065F46] transition-colors">
                    <FileText className="h-4 w-4 text-[#D4AF5A]" aria-hidden="true" />
                    <span className="font-latin">Read Book Inside Website</span>
                  </span>

                  <a
                    href={book.pdfUrl}
                    download={book.downloadFilename}
                    onClick={(e) => e.stopPropagation()}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#064E3B]/25 bg-[#FFFFFF] px-3.5 py-2.5 text-xs font-semibold text-[#064E3B] hover:border-[#064E3B] hover:bg-[#FAF8F2] transition-colors"
                  >
                    <Download className="h-3.5 w-3.5 text-[#B58E3C]" aria-hidden="true" />
                    <span className="font-latin">Download PDF</span>
                  </a>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* 10. Professional Footer */}
      <footer className="border-t border-[#064E3B]/15 bg-[#F4EFE6] py-8 text-sm text-[#4A5550]">
        <div className="mx-auto flex max-w-[1360px] flex-col items-center justify-between gap-4 px-4 sm:flex-row sm:px-6 lg:px-8">
          <div className="text-center sm:text-right">
            <p className="font-bold text-[#064E3B]">نورانی قاعدہ اکیڈمی — خاموش مطالعہ پلیٹ فارم</p>
            <p className="mt-1 text-xs">
              یہ ایک مکمل مفت، بغیر آواز (خاموش) تعلیمی ویب سائٹ ہے۔ آپ کی پیش رفت، سوالات کی ترامیم اور نشانات آپ کے براؤزر میں محفوظ رہتے ہیں۔
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-5 text-xs font-medium text-[#064E3B]">
            <button
              type="button"
              onClick={() => onNavigate({ kind: 'takhti', takhtiOrder: 1 })}
              className="hover:underline"
            >
              تختی ۱
            </button>
            <button
              type="button"
              onClick={() => onNavigate({ kind: 'educational', pageNumber: 32 })}
              className="hover:underline"
            >
              نماز کی تعلیم
            </button>
            <button
              type="button"
              onClick={() => onNavigate({ kind: 'educational', pageNumber: 33 })}
              className="hover:underline"
            >
              چھ کلمے
            </button>
            <button
              type="button"
              onClick={() => {
                const el = document.getElementById('pdf-books-section');
                el?.scrollIntoView({ behavior: 'smooth' });
              }}
              className="hover:underline"
            >
              پی ڈی ایف کتب
            </button>
            <button
              type="button"
              onClick={() => onNavigate({ kind: 'manage' })}
              className="hover:underline"
            >
              صفحات کا انتظام اور بیک اپ
            </button>
          </div>
        </div>
      </footer>

      {/* Reset Progress Confirmation Modal */}
      {showResetProgressConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs">
          <div className="w-full max-w-sm rounded-2xl border border-[#B58E3C]/40 bg-[#FAF8F2] p-6 shadow-2xl">
            <h3 className="text-lg font-bold text-[#064E3B]">کورس کی پیش رفت ری سیٹ کریں؟</h3>
            <p className="mt-2 text-sm leading-relaxed text-[#4A5550]">
              کیا آپ واقعی تمام مکمل شدہ تختیوں کا ریکارڈ صاف کر کے کورس کی پیش رفت دوبارہ صفر سے شروع کرنا چاہتے ہیں؟
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowResetProgressConfirm(false)}
                className="rounded-xl border border-[#064E3B]/20 bg-white px-4 py-2 text-xs font-medium text-[#1C2420]"
              >
                منسوخ کریں
              </button>
              <button
                type="button"
                onClick={() => {
                  onResetProgress();
                  setShowResetProgressConfirm(false);
                }}
                className="rounded-xl bg-[#DC2626] px-4 py-2 text-xs font-semibold text-white"
              >
                جی ہاں، ری سیٹ کریں
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
};
