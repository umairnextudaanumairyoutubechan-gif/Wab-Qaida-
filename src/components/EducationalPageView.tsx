import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Edit3,
  Home,
  PenTool,
  RotateCcw,
} from 'lucide-react';
import {
  DAILY_AND_NAMAZ_DUAS,
  DEFAULT_EDUCATIONAL_PAGES,
  SIX_KALIMAS,
  VERIFIED_SURAHS,
} from '../data/educationalPages';
import {
  AnnotationHistoryState,
  AnnotationItem,
  EducationalPageData,
  NormalizedPoint,
} from '../types/qaida';
import {
  ANNOTATION_COLORS,
  clamp,
  DrawingTool,
  isPointNearAnnotation,
} from '../utils/annotations';
import { AnnotationToolbar } from './AnnotationToolbar';

interface EducationalPageViewProps {
  pages: EducationalPageData[];
  currentPageNumber: number;
  historyByEduPageId: Record<string, AnnotationHistoryState>;
  onGoHome: () => void;
  onSelectPage: (pageNumber: number) => void;
  onUpdatePage: (updated: EducationalPageData) => void;
  onResetPages: () => void;
  onCommitAnnotations: (pageId: string, nextItems: AnnotationItem[]) => void;
  onUndoAnnotation: (pageId: string) => void;
  onRedoAnnotation: (pageId: string) => void;
  onClearAnnotations: (pageId: string) => void;
}

export const EducationalPageView: React.FC<EducationalPageViewProps> = ({
  pages,
  currentPageNumber,
  historyByEduPageId,
  onGoHome,
  onSelectPage,
  onUpdatePage,
  onResetPages,
  onCommitAnnotations,
  onUndoAnnotation,
  onRedoAnnotation,
  onClearAnnotations,
}) => {
  const page = pages.find((p) => p.pageNumber === currentPageNumber) || pages[0];
  const [isEditing, setIsEditing] = useState(false);
  const [draftPage, setDraftPage] = useState<EducationalPageData>(page);
  const [duaFilter, setDuaFilter] = useState<'all' | 'daily' | 'namaz'>('all');

  // Annotation state
  const annotatableRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const isDrawingRef = useRef(false);

  const [toolbarOpen, setToolbarOpen] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 768 : true
  );
  const [activeTool, setActiveTool] = useState<DrawingTool>(null);
  const [activeColor, setActiveColor] = useState<string>(ANNOTATION_COLORS[1].value);
  const [thickness, setThickness] = useState<number>(6);
  const [showColorPanel, setShowColorPanel] = useState(false);
  const [showClearConfirm, setShowClearConfirm] = useState(false);
  const [draftAnnotation, setDraftAnnotation] = useState<AnnotationItem | null>(null);
  const [containerSize, setContainerSize] = useState<{ width: number; height: number }>({
    width: 1000,
    height: 1400,
  });

  const canEdit = page.type === 'qa-explanation' || page.type === 'namaz';
  const pageHistory = historyByEduPageId[page.id] || {
    past: [],
    present: [],
    future: [],
  };
  const currentAnnotations = pageHistory.present;
  const canUndo = pageHistory.past.length > 0;
  const canRedo = pageHistory.future.length > 0;

  const svgViewBoxHeight = 1000 * (containerSize.height / Math.max(1, containerSize.width));

  // Measure annotatable content surface so SVG annotations stay anchored accurately across resizes
  useEffect(() => {
    const el = annotatableRef.current;
    if (!el) return;
    const measure = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setContainerSize({ width: rect.width, height: rect.height });
      }
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [page.id, duaFilter, isEditing]);

  // Reset transient annotation draft when changing educational pages
  useEffect(() => {
    setDraftAnnotation(null);
    setShowClearConfirm(false);
    setShowColorPanel(false);
    isDrawingRef.current = false;
  }, [page.id]);

  // Keyboard shortcuts for Undo/Redo/Escape (disabled while editing text inputs)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        isEditing ||
        document.activeElement instanceof HTMLInputElement ||
        document.activeElement instanceof HTMLTextAreaElement
      ) {
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) {
          onRedoAnnotation(page.id);
        } else {
          onUndoAnnotation(page.id);
        }
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        onRedoAnnotation(page.id);
        return;
      }
      if (e.key === 'Escape') {
        setShowClearConfirm(false);
        setShowColorPanel(false);
        setActiveTool(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isEditing, page.id, onUndoAnnotation, onRedoAnnotation]);

  const startEditing = () => {
    setActiveTool(null);
    setShowColorPanel(false);
    setDraftPage(JSON.parse(JSON.stringify(page)) as EducationalPageData);
    setIsEditing(true);
  };

  const handleSaveEdit = () => {
    onUpdatePage(draftPage);
    setIsEditing(false);
  };

  const filteredDuas = DAILY_AND_NAMAZ_DUAS.filter((d) =>
    duaFilter === 'all' ? true : d.category === duaFilter
  );

  const getNormalizedPoint = useCallback((clientX: number, clientY: number): NormalizedPoint => {
    const svg = svgRef.current;
    if (!svg) return { x: 0.5, y: 0.5 };
    const rect = svg.getBoundingClientRect();
    return {
      x: clamp((clientX - rect.left) / Math.max(1, rect.width), 0, 1),
      y: clamp((clientY - rect.top) / Math.max(1, rect.height), 0, 1),
    };
  }, []);

  const eraseAtPoint = useCallback(
    (pt: NormalizedPoint) => {
      const filtered = currentAnnotations.filter((ann) => !isPointNearAnnotation(pt, ann));
      if (filtered.length !== currentAnnotations.length) {
        onCommitAnnotations(page.id, filtered);
      }
    },
    [currentAnnotations, onCommitAnnotations, page.id]
  );

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (isEditing || !activeTool) return;
    if (showColorPanel) setShowColorPanel(false);
    e.currentTarget.setPointerCapture(e.pointerId);

    const pt = getNormalizedPoint(e.clientX, e.clientY);

    if (activeTool === 'eraser') {
      isDrawingRef.current = true;
      eraseAtPoint(pt);
      return;
    }

    isDrawingRef.current = true;
    const id = `edu-ann-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

    if (activeTool === 'pen' || activeTool === 'highlight') {
      setDraftAnnotation({
        id,
        type: activeTool,
        color: activeColor,
        thickness: activeTool === 'highlight' ? thickness * 3.2 : thickness,
        points: [pt],
      });
    } else {
      setDraftAnnotation({
        id,
        type: activeTool,
        color: activeColor,
        thickness,
        start: pt,
        end: pt,
      });
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDrawingRef.current || !activeTool || isEditing) return;
    const pt = getNormalizedPoint(e.clientX, e.clientY);

    if (activeTool === 'eraser') {
      eraseAtPoint(pt);
      return;
    }

    setDraftAnnotation((prev) => {
      if (!prev) return null;
      if (prev.type === 'pen' || prev.type === 'highlight') {
        return { ...prev, points: [...(prev.points || []), pt] };
      }
      return { ...prev, end: pt };
    });
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    if (isDrawingRef.current && draftAnnotation) {
      onCommitAnnotations(page.id, [...currentAnnotations, draftAnnotation]);
    }
    isDrawingRef.current = false;
    setDraftAnnotation(null);
  };

  const renderAnnotationSvg = (ann: AnnotationItem) => {
    const strokeW = ann.thickness;

    if ((ann.type === 'pen' || ann.type === 'highlight') && ann.points && ann.points.length > 0) {
      const d = ann.points
        .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x * 1000} ${p.y * svgViewBoxHeight}`)
        .join(' ');
      return (
        <path
          key={ann.id}
          d={
            ann.points.length === 1
              ? `M ${ann.points[0].x * 1000} ${ann.points[0].y * svgViewBoxHeight} l 0.1 0.1`
              : d
          }
          fill="none"
          stroke={ann.color}
          strokeWidth={strokeW}
          strokeLinecap="round"
          strokeLinejoin="round"
          opacity={ann.type === 'highlight' ? 0.35 : 0.95}
        />
      );
    }

    if (ann.start && ann.end) {
      const x1 = ann.start.x * 1000;
      const y1 = ann.start.y * svgViewBoxHeight;
      const x2 = ann.end.x * 1000;
      const y2 = ann.end.y * svgViewBoxHeight;

      if (ann.type === 'circle') {
        const cx = (x1 + x2) / 2;
        const cy = (y1 + y2) / 2;
        const rx = Math.abs(x2 - x1) / 2;
        const ry = Math.abs(y2 - y1) / 2;
        return (
          <ellipse
            key={ann.id}
            cx={cx}
            cy={cy}
            rx={Math.max(2, rx)}
            ry={Math.max(2, ry)}
            fill="none"
            stroke={ann.color}
            strokeWidth={strokeW}
            opacity={0.92}
          />
        );
      }

      if (ann.type === 'rectangle') {
        return (
          <rect
            key={ann.id}
            x={Math.min(x1, x2)}
            y={Math.min(y1, y2)}
            width={Math.max(2, Math.abs(x2 - x1))}
            height={Math.max(2, Math.abs(y2 - y1))}
            rx={4}
            fill="none"
            stroke={ann.color}
            strokeWidth={strokeW}
            opacity={0.92}
          />
        );
      }

      if (ann.type === 'underline') {
        return (
          <line
            key={ann.id}
            x1={x1}
            y1={y1}
            x2={x2}
            y2={y1}
            stroke={ann.color}
            strokeWidth={strokeW}
            strokeLinecap="round"
            opacity={0.95}
          />
        );
      }
    }

    return null;
  };

  const handleToggleTool = (tool: Exclude<DrawingTool, null>) => {
    setShowColorPanel(false);
    setActiveTool((prev) => (prev === tool ? null : tool));
  };

  const handleConfirmClearAll = () => {
    onClearAnnotations(page.id);
    setShowClearConfirm(false);
  };

  return (
    <div className="islamic-lattice-bg min-h-screen pb-16 overflow-x-hidden">
      {/* Top Navigation Bar */}
      <div className="sticky top-0 z-30 border-b border-[#D4AF5A]/25 bg-[#064E3B] text-[#FAF8F2] shadow-md">
        <div className="mx-auto flex max-w-[1200px] items-center justify-between gap-2 px-3 py-3 sm:px-6">
          <button
            type="button"
            onClick={onGoHome}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#FAF8F2]/25 bg-[#FAF8F2]/10 px-3 py-1.5 text-xs sm:text-sm font-semibold hover:bg-[#FAF8F2]/20 transition-colors whitespace-nowrap"
          >
            <Home className="h-4 w-4" />
            <span>صفحہ اول</span>
          </button>

          <div className="flex items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              disabled={page.pageNumber <= 31}
              onClick={() => {
                setIsEditing(false);
                onSelectPage(page.pageNumber - 1);
              }}
              className="inline-flex items-center gap-1 rounded-lg border border-[#FAF8F2]/25 bg-[#053D2E] px-2.5 sm:px-3 py-1.5 text-xs sm:text-sm font-medium hover:bg-[#047857] disabled:opacity-40 disabled:pointer-events-none whitespace-nowrap"
            >
              <ArrowRight className="h-4 w-4" />
              <span className="hidden sm:inline">پچھلا صفحہ</span>
            </button>

            <span className="rounded-lg border border-[#D4AF5A]/40 bg-[#053D2E] px-2.5 sm:px-3 py-1.5 text-xs sm:text-sm font-bold tabular-nums whitespace-nowrap">
              صفحہ {page.pageNumber} / 36
            </span>

            <button
              type="button"
              disabled={page.pageNumber >= 36}
              onClick={() => {
                setIsEditing(false);
                onSelectPage(page.pageNumber + 1);
              }}
              className="inline-flex items-center gap-1 rounded-lg border border-[#FAF8F2]/25 bg-[#053D2E] px-2.5 sm:px-3 py-1.5 text-xs sm:text-sm font-medium hover:bg-[#047857] disabled:opacity-40 disabled:pointer-events-none whitespace-nowrap"
            >
              <span className="hidden sm:inline">اگلا صفحہ</span>
              <ArrowLeft className="h-4 w-4" />
            </button>
          </div>

          <div className="flex items-center gap-1.5">
            {!isEditing && (
              <button
                type="button"
                onClick={() => {
                  setToolbarOpen((p) => !p);
                  setShowColorPanel(false);
                }}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  activeTool || toolbarOpen
                    ? 'border-[#D4AF5A] bg-[#D4AF5A] text-[#1C2420]'
                    : 'border-[#FAF8F2]/25 bg-[#FAF8F2]/10 text-[#FAF8F2] hover:bg-[#FAF8F2]/20'
                }`}
                title="نشان لگانے کے آلات"
              >
                <PenTool className="h-3.5 w-3.5" />
                <span className="hidden md:inline">نشان و قلم</span>
              </button>
            )}

            {canEdit && (
              <>
                {!isEditing ? (
                  <button
                    type="button"
                    onClick={startEditing}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#D4AF5A]/50 bg-[#D4AF5A]/15 px-2.5 sm:px-3 py-1.5 text-xs font-semibold text-[#D4AF5A] hover:bg-[#D4AF5A]/25 whitespace-nowrap"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">ترمیم کریں</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleSaveEdit}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#D4AF5A] px-3 py-1.5 text-xs font-bold text-[#1C2420] hover:bg-[#C9A44C] whitespace-nowrap"
                  >
                    <Check className="h-3.5 w-3.5" />
                    <span>محفوظ کریں</span>
                  </button>
                )}
              </>
            )}
          </div>
        </div>
      </div>

      {/* Quick Page Tabs 31–36 */}
      <div className="mx-auto max-w-[1100px] px-2.5 pt-4 sm:px-6 sm:pt-6">
        <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-[#064E3B]/15 bg-[#F4EFE6] p-1.5">
          {pages.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => {
                setIsEditing(false);
                onSelectPage(p.pageNumber);
              }}
              className={`rounded-lg px-2.5 sm:px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                p.pageNumber === page.pageNumber
                  ? 'bg-[#064E3B] text-[#FAF8F2]'
                  : 'text-[#37413C] hover:bg-[#FFFFFF]/70 hover:text-[#064E3B]'
              }`}
            >
              صفحہ {p.pageNumber}
            </button>
          ))}
        </div>
      </div>

      {/* Active Drawing Mode Status Banner */}
      {!isEditing && activeTool && (
        <div className="mx-auto mt-3 max-w-[1100px] px-2.5 sm:px-6">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#D4AF5A]/45 bg-[#064E3B] px-3.5 py-2 text-xs text-[#FAF8F2] shadow-xs">
            <span>
              نشان لگانے کا موڈ فعال ہے:{' '}
              <strong className="text-[#D4AF5A]">
                {activeTool === 'pen'
                  ? 'قلم'
                  : activeTool === 'highlight'
                  ? 'ہائی لائٹر'
                  : activeTool === 'circle'
                  ? 'دائرہ'
                  : activeTool === 'rectangle'
                  ? 'مستطیل'
                  : activeTool === 'underline'
                  ? 'خط کشید'
                  : 'ربڑ'}
              </strong>{' '}
              — صفحہ سکرول کرنے کے لیے آلہ دوبارہ کلک کر کے بند کریں۔
            </span>
            <button
              type="button"
              onClick={() => setActiveTool(null)}
              className="rounded-lg bg-[#D4AF5A] px-2.5 py-1 text-[11px] font-bold text-[#1C2420]"
            >
              مطالعہ موڈ پر واپس جائیں
            </button>
          </div>
        </div>
      )}

      {/* Main Content — Full Width on Mobile, Refined Card on Larger Screens */}
      <article className="mx-auto mt-4 sm:mt-6 w-full max-w-[1100px] px-0 sm:px-6">
        <div
          ref={annotatableRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          className={`relative rounded-none border-y border-x-0 sm:rounded-2xl sm:border-x border-[#064E3B]/15 bg-[#FFFFFF] px-2.5 py-5 sm:p-10 shadow-sm ${
            !isEditing && activeTool === 'eraser'
              ? 'cursor-cell touch-none select-none'
              : !isEditing && activeTool
              ? 'cursor-crosshair touch-none select-none'
              : ''
          }`}
        >
          <div className="border-b border-[#064E3B]/12 pb-5 sm:pb-6 px-1 sm:px-0">
            <span className="text-xs font-semibold text-[#B58E3C]">{page.subtitle}</span>
            {isEditing ? (
              <div className="mt-2 space-y-3">
                <input
                  type="text"
                  value={draftPage.title}
                  onChange={(e) => setDraftPage({ ...draftPage, title: e.target.value })}
                  className="w-full rounded-xl border border-[#064E3B]/25 bg-[#FAF8F2] px-4 py-2.5 text-xl font-bold text-[#064E3B]"
                />
                <textarea
                  rows={3}
                  value={draftPage.intro}
                  onChange={(e) => setDraftPage({ ...draftPage, intro: e.target.value })}
                  className="w-full rounded-xl border border-[#064E3B]/25 bg-[#FAF8F2] px-4 py-2.5 text-sm leading-relaxed text-[#1C2420]"
                />
              </div>
            ) : (
              <>
                <h1 className="mt-2 text-2xl sm:text-3xl font-bold text-[#064E3B]">
                  {page.title}
                </h1>
                <p className="mt-3 text-base leading-loose text-[#37413C]">{page.intro}</p>
              </>
            )}
          </div>

          {/* Type 1: Pages 31 & 36 — Urdu Explanations */}
          {page.type === 'qa-explanation' && (
            <div className="mt-6 sm:mt-8 space-y-5 sm:space-y-6">
              {(isEditing ? draftPage.sections : page.sections)?.map((sec, idx) => (
                <section
                  key={sec.id}
                  className="rounded-xl sm:rounded-2xl border border-[#064E3B]/12 bg-[#FAF8F2] px-3 py-4 sm:p-6"
                >
                  {isEditing ? (
                    <div className="space-y-3">
                      <input
                        type="text"
                        value={sec.heading}
                        onChange={(e) => {
                          const updated = [...(draftPage.sections || [])];
                          updated[idx] = { ...sec, heading: e.target.value };
                          setDraftPage({ ...draftPage, sections: updated });
                        }}
                        className="w-full rounded-lg border border-[#064E3B]/20 bg-white px-3 py-2 text-base font-bold text-[#064E3B]"
                      />
                      <textarea
                        rows={3}
                        value={sec.body}
                        onChange={(e) => {
                          const updated = [...(draftPage.sections || [])];
                          updated[idx] = { ...sec, body: e.target.value };
                          setDraftPage({ ...draftPage, sections: updated });
                        }}
                        className="w-full rounded-lg border border-[#064E3B]/20 bg-white px-3 py-2 text-sm leading-relaxed text-[#1C2420]"
                      />
                      <input
                        type="text"
                        dir="rtl"
                        placeholder="عربی مثال (اختیاری)"
                        value={sec.arabicSample || ''}
                        onChange={(e) => {
                          const updated = [...(draftPage.sections || [])];
                          updated[idx] = { ...sec, arabicSample: e.target.value };
                          setDraftPage({ ...draftPage, sections: updated });
                        }}
                        className="font-arabic w-full rounded-lg border border-[#064E3B]/20 bg-white px-3 py-2 text-xl text-[#064E3B]"
                      />
                    </div>
                  ) : (
                    <>
                      <h2 className="text-lg font-bold text-[#064E3B]">{sec.heading}</h2>
                      <p className="mt-2 text-base leading-[2] text-[#1C2420]">{sec.body}</p>
                      {sec.arabicSample && (
                        <div
                          dir="rtl"
                          className="font-arabic mt-4 whitespace-pre-line rounded-xl border border-[#B58E3C]/30 bg-[#FFFFFF] px-3 py-3 sm:p-4 text-center text-2xl sm:text-3xl leading-[2.15] text-[#064E3B]"
                        >
                          {sec.arabicSample}
                        </div>
                      )}
                    </>
                  )}
                </section>
              ))}

              {isEditing && (
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => {
                      const def = DEFAULT_EDUCATIONAL_PAGES.find(
                        (d) => d.pageNumber === page.pageNumber
                      );
                      if (def) setDraftPage(JSON.parse(JSON.stringify(def)));
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#064E3B]/20 bg-[#FAF8F2] px-3 py-1.5 text-xs font-medium text-[#37413C]"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>اصل مواد بحال کریں</span>
                  </button>
                </div>
              )}

              {!isEditing && (
                <div className="flex justify-end pt-2">
                  <button
                    type="button"
                    onClick={onResetPages}
                    className="text-xs text-[#4A5550] hover:text-[#064E3B] hover:underline"
                  >
                    تمام تعلیمی صفحات کو اصل حالت پر بحال کریں
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Type 2: Page 32 — Dedicated Namaz Learning Steps (Full Mobile Width) */}
          {page.type === 'namaz' && (
            <div className="mt-5 sm:mt-8 space-y-4 sm:space-y-5">
              {(isEditing ? draftPage.namazSteps : page.namazSteps)?.map((step, idx) => (
                <section
                  key={step.id}
                  className="rounded-xl sm:rounded-2xl border border-[#B58E3C]/35 bg-[#FAF8F2] px-2.5 py-4 sm:p-6"
                >
                  {isEditing ? (
                    <div className="space-y-3">
                      <input
                        type="text"
                        value={step.title}
                        onChange={(e) => {
                          const updated = [...(draftPage.namazSteps || [])];
                          updated[idx] = { ...step, title: e.target.value };
                          setDraftPage({ ...draftPage, namazSteps: updated });
                        }}
                        className="w-full rounded-lg border border-[#064E3B]/20 bg-white px-3 py-2 text-base font-bold text-[#064E3B]"
                      />
                      <textarea
                        rows={3}
                        value={step.urduExplanation}
                        onChange={(e) => {
                          const updated = [...(draftPage.namazSteps || [])];
                          updated[idx] = { ...step, urduExplanation: e.target.value };
                          setDraftPage({ ...draftPage, namazSteps: updated });
                        }}
                        className="w-full rounded-lg border border-[#064E3B]/20 bg-white px-3 py-2 text-sm text-[#1C2420]"
                      />
                      <textarea
                        rows={3}
                        dir="rtl"
                        placeholder="عربی دعا یا تسبیح (اختیاری)"
                        value={step.arabicText || ''}
                        onChange={(e) => {
                          const updated = [...(draftPage.namazSteps || [])];
                          updated[idx] = { ...step, arabicText: e.target.value };
                          setDraftPage({ ...draftPage, namazSteps: updated });
                        }}
                        className="font-arabic w-full rounded-lg border border-[#064E3B]/20 bg-white px-3 py-2 text-xl text-[#064E3B]"
                      />
                      <input
                        type="text"
                        placeholder="اردو ترجمہ (اختیاری)"
                        value={step.urduTranslation || ''}
                        onChange={(e) => {
                          const updated = [...(draftPage.namazSteps || [])];
                          updated[idx] = { ...step, urduTranslation: e.target.value };
                          setDraftPage({ ...draftPage, namazSteps: updated });
                        }}
                        className="w-full rounded-lg border border-[#064E3B]/20 bg-white px-3 py-2 text-sm text-[#37413C]"
                      />
                    </div>
                  ) : (
                    <>
                      <div className="flex items-center justify-between border-b border-[#064E3B]/10 pb-2.5">
                        <h2 className="text-lg font-bold text-[#064E3B]">{step.title}</h2>
                        <span className="text-xs font-bold text-[#B58E3C] tabular-nums">
                          مرحلہ {step.stepNumber}
                        </span>
                      </div>
                      <p className="mt-3 text-base leading-[2] text-[#1C2420]">
                        {step.urduExplanation}
                      </p>
                      {step.arabicText && (
                        <p
                          dir="rtl"
                          className="font-arabic mt-3.5 whitespace-pre-line rounded-xl border border-[#064E3B]/12 bg-[#FFFFFF] px-3 py-3 sm:p-5 text-right text-2xl sm:text-3xl leading-[2.35] text-[#064E3B]"
                        >
                          {step.arabicText}
                        </p>
                      )}
                      {step.urduTranslation && (
                        <p className="mt-3 text-sm leading-relaxed text-[#37413C]">
                          <strong className="text-[#064E3B]">ترجمہ: </strong>
                          {step.urduTranslation}
                        </p>
                      )}
                    </>
                  )}
                </section>
              ))}

              {isEditing && (
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => {
                      const def = DEFAULT_EDUCATIONAL_PAGES.find(
                        (d) => d.pageNumber === page.pageNumber
                      );
                      if (def) setDraftPage(JSON.parse(JSON.stringify(def)));
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#064E3B]/20 bg-[#FAF8F2] px-3 py-1.5 text-xs font-medium text-[#37413C]"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>نماز کا اصل مواد بحال کریں</span>
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Type 3: Page 33 — Six Kalimas */}
          {page.type === 'kalimas' && (
            <div className="mt-6 sm:mt-8 space-y-5 sm:space-y-6">
              {SIX_KALIMAS.map((kalima) => (
                <div
                  key={kalima.id}
                  className="rounded-xl sm:rounded-2xl border border-[#B58E3C]/35 bg-[#FAF8F2] px-3 py-4 sm:p-6"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#064E3B]/10 pb-3">
                    <h2 className="text-lg font-bold text-[#064E3B]">{kalima.title}</h2>
                    <span className="text-xs font-medium text-[#B58E3C]">{kalima.subtitle}</span>
                  </div>

                  <p
                    dir="rtl"
                    className="font-arabic mt-4 sm:mt-5 whitespace-pre-line rounded-xl border border-[#064E3B]/10 bg-[#FFFFFF] px-3 py-3 sm:p-5 text-right text-2xl sm:text-3xl leading-[2.35] text-[#1C2420]"
                  >
                    {kalima.arabic}
                  </p>

                  <div className="mt-4">
                    <span className="text-xs font-bold text-[#064E3B]">اردو ترجمہ:</span>
                    <p className="mt-1 text-sm sm:text-base leading-loose text-[#37413C]">
                      {kalima.urduTranslation}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Type 4: Page 34 — Essential Daily & Namaz Duas */}
          {page.type === 'duas' && (
            <div className="mt-6 sm:mt-8">
              <div className="mb-6 flex flex-wrap items-center gap-2 rounded-xl border border-[#064E3B]/12 bg-[#F4EFE6] p-1.5 w-fit">
                <button
                  type="button"
                  onClick={() => setDuaFilter('all')}
                  className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                    duaFilter === 'all'
                      ? 'bg-[#064E3B] text-[#FAF8F2]'
                      : 'text-[#37413C] hover:text-[#064E3B]'
                  }`}
                >
                  تمام دعائیں
                </button>
                <button
                  type="button"
                  onClick={() => setDuaFilter('daily')}
                  className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                    duaFilter === 'daily'
                      ? 'bg-[#064E3B] text-[#FAF8F2]'
                      : 'text-[#37413C] hover:text-[#064E3B]'
                  }`}
                >
                  روزمرہ کی مسنون دعائیں
                </button>
                <button
                  type="button"
                  onClick={() => setDuaFilter('namaz')}
                  className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                    duaFilter === 'namaz'
                      ? 'bg-[#064E3B] text-[#FAF8F2]'
                      : 'text-[#37413C] hover:text-[#064E3B]'
                  }`}
                >
                  نماز کی تسبیحات و دعائیں
                </button>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:gap-5 md:grid-cols-2">
                {filteredDuas.map((dua) => (
                  <div
                    key={dua.id}
                    className="flex flex-col justify-between rounded-xl sm:rounded-2xl border border-[#064E3B]/15 bg-[#FAF8F2] px-3 py-4 sm:p-5"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2 border-b border-[#064E3B]/10 pb-2.5">
                        <h2 className="text-base font-bold text-[#064E3B]">{dua.title}</h2>
                        <span className="text-xs font-medium text-[#B58E3C]">
                          {dua.category === 'namaz' ? 'نماز' : 'مسنون دعا'}
                        </span>
                      </div>

                      <p
                        dir="rtl"
                        className="font-arabic mt-4 whitespace-pre-line rounded-xl border border-[#064E3B]/10 bg-[#FFFFFF] px-3 py-3 sm:p-4 text-right text-2xl leading-[2.25] text-[#1C2420]"
                      >
                        {dua.arabic}
                      </p>
                    </div>

                    <p className="mt-3 text-sm leading-relaxed text-[#37413C]">
                      <strong className="text-[#064E3B]">ترجمہ: </strong>
                      {dua.urduTranslation}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Type 5: Page 35 — Verified Short Quranic Surahs */}
          {page.type === 'surahs' && (
            <div className="mt-6 sm:mt-8 space-y-5 sm:space-y-6">
              {VERIFIED_SURAHS.map((surah) => (
                <section
                  key={surah.id}
                  className="rounded-xl sm:rounded-2xl border border-[#B58E3C]/40 bg-[#FAF8F2] px-3 py-4 sm:p-8"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#064E3B]/15 pb-4">
                    <div>
                      <h2 className="text-xl font-bold text-[#064E3B]">{surah.nameUrdu}</h2>
                      <p className="mt-0.5 text-xs text-[#4A5550]">
                        سورت نمبر {surah.number} · {surah.revelationType} · {surah.verseCount} آیات
                      </p>
                    </div>
                    <span className="font-arabic text-2xl sm:text-3xl font-bold text-[#B58E3C]">
                      {surah.nameArabic}
                    </span>
                  </div>

                  {surah.bismillah && (
                    <p
                      dir="rtl"
                      className="font-arabic mt-5 text-center text-2xl text-[#064E3B]"
                    >
                      {surah.bismillah}
                    </p>
                  )}

                  <div
                    dir="rtl"
                    className="font-arabic mt-4 rounded-xl sm:rounded-2xl border border-[#064E3B]/12 bg-[#FFFFFF] px-3 py-4 sm:p-6 text-right text-3xl sm:text-[2.15rem] leading-[2.6] text-[#1C2420]"
                  >
                    {surah.verses.map((v) => (
                      <span key={v.number} className="inline">
                        {v.arabic}{' '}
                        <span className="text-2xl font-bold text-[#B58E3C]">
                          ﴿{v.number.toLocaleString('ar-EG')}﴾
                        </span>{' '}
                      </span>
                    ))}
                  </div>
                </section>
              ))}
            </div>
          )}

          {/* SVG Annotation Overlay Anchored Proportionally Over Page Content */}
          {!isEditing && (
            <svg
              ref={svgRef}
              viewBox={`0 0 1000 ${svgViewBoxHeight}`}
              preserveAspectRatio="none"
              className="pointer-events-none absolute inset-0 z-20 h-full w-full"
            >
              {currentAnnotations.map(renderAnnotationSvg)}
              {draftAnnotation && renderAnnotationSvg(draftAnnotation)}
            </svg>
          )}
        </div>
      </article>

      {/* Collapsible 10-Tool Annotation Floating Toolbar */}
      {!isEditing && (
        <AnnotationToolbar
          toolbarOpen={toolbarOpen}
          onToggleToolbar={() => {
            setToolbarOpen((prev) => !prev);
            setShowColorPanel(false);
          }}
          activeTool={activeTool}
          onToggleTool={handleToggleTool}
          activeColor={activeColor}
          onSelectColor={setActiveColor}
          thickness={thickness}
          onSelectThickness={setThickness}
          showColorPanel={showColorPanel}
          onToggleColorPanel={() => setShowColorPanel((p) => !p)}
          canUndo={canUndo}
          canRedo={canRedo}
          hasAnnotations={currentAnnotations.length > 0}
          onUndo={() => onUndoAnnotation(page.id)}
          onRedo={() => onRedoAnnotation(page.id)}
          onRequestClearAll={() => {
            setShowColorPanel(false);
            if (currentAnnotations.length > 0) setShowClearConfirm(true);
          }}
          side="right"
        />
      )}

      {/* Clear All Confirmation Modal */}
      {showClearConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-sm rounded-2xl border border-[#B58E3C]/40 bg-[#FAF8F2] p-6 text-[#1C2420] shadow-2xl">
            <h3 className="text-lg font-bold text-[#064E3B]">تمام نشانات صاف کریں؟</h3>
            <p className="mt-2 text-sm leading-relaxed text-[#4A5550]">
              کیا آپ واقعی صفحہ نمبر {page.pageNumber} ({page.title}) پر بنائے گئے تمام نشانات صاف کرنا چاہتے ہیں؟
            </p>
            <div className="mt-5 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setShowClearConfirm(false)}
                className="rounded-xl border border-[#064E3B]/20 bg-[#FFFFFF] px-4 py-2 text-sm font-medium text-[#1C2420] hover:bg-[#F4EFE6]"
              >
                منسوخ کریں
              </button>
              <button
                type="button"
                onClick={handleConfirmClearAll}
                className="rounded-xl bg-[#DC2626] px-4 py-2 text-sm font-semibold text-white hover:bg-[#B91C1C]"
              >
                جی ہاں، صاف کریں
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
