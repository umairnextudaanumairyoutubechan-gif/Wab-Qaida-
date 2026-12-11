import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ClipboardCheck,
  Download,
  Home,
  ImageOff,
  Loader2,
  Maximize2,
  Minimize2,
  Plus,
  PlusCircle,
  RefreshCw,
  RotateCcw,
  Trash2,
  XCircle,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { DEFAULT_TAKHTI_QUESTIONS } from '../data/takhtiQuestions';
import {
  AnnotationHistoryState,
  AnnotationItem,
  NormalizedPoint,
  TakhtiPage,
  TakhtiQuestion,
} from '../types/qaida';
import {
  ANNOTATION_COLORS,
  clamp,
  DrawingTool,
  isPointNearAnnotation,
} from '../utils/annotations';
import {
  getCachedImageMeta,
  isImageReady,
  preloadTakhtiImage,
} from '../utils/imageCache';
import { AnnotationToolbar } from './AnnotationToolbar';

interface TakhtiViewerProps {
  takhtis: TakhtiPage[];
  currentOrder: number;
  customImages: Record<string, string>;
  historyByTakhtiId: Record<string, AnnotationHistoryState>;
  completedIds: string[];
  customQuestionsByOrder: Record<number, TakhtiQuestion[]>;
  onGoHome: () => void;
  onSelectOrder: (order: number) => void;
  onToggleComplete: (takhtiId: string) => void;
  onCommitAnnotations: (takhtiId: string, nextItems: AnnotationItem[]) => void;
  onUndoAnnotation: (takhtiId: string) => void;
  onRedoAnnotation: (takhtiId: string) => void;
  onClearAnnotations: (takhtiId: string) => void;
  onAddCustomQuestion: (takhtiOrder: number, question: TakhtiQuestion) => void;
  onDeleteCustomQuestion: (takhtiOrder: number, questionId: string) => void;
  onOpenManage: () => void;
}

// Minimum zoom equals initial fit-to-screen scale (1.0)
const MIN_ZOOM = 1.0;
const MAX_ZOOM = 4.0;
const ZOOM_STEP = 0.25;

export const TakhtiViewer: React.FC<TakhtiViewerProps> = ({
  takhtis,
  currentOrder,
  customImages,
  historyByTakhtiId,
  completedIds,
  customQuestionsByOrder,
  onGoHome,
  onSelectOrder,
  onToggleComplete,
  onCommitAnnotations,
  onUndoAnnotation,
  onRedoAnnotation,
  onClearAnnotations,
  onAddCustomQuestion,
  onDeleteCustomQuestion,
  onOpenManage,
}) => {
  const viewerContainerRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);

  const takhti = useMemo(
    () => takhtis.find((t) => t.order === currentOrder) || takhtis[0],
    [takhtis, currentOrder]
  );

  const totalTakhtis = takhtis.length;
  const isCompleted = completedIds.includes(takhti.id);

  const resolveTakhtiImageUrl = useCallback(
    (item: TakhtiPage | undefined): string | null => {
      if (!item || item.isImageDeleted) return null;
      if (item.hasCustomImage && customImages[item.id]) {
        return customImages[item.id];
      }
      return item.defaultImageUrl;
    },
    [customImages]
  );

  const imageUrl = useMemo(() => resolveTakhtiImageUrl(takhti), [resolveTakhtiImageUrl, takhti]);

  const [stageSize, setStageSize] = useState({ width: 800, height: 600 });
  const [naturalSize, setNaturalSize] = useState({ width: 1000, height: 1414 });
  const [loadedUrl, setLoadedUrl] = useState<string | null>(() =>
    imageUrl && isImageReady(imageUrl) ? imageUrl : null
  );
  const [errorUrl, setErrorUrl] = useState<string | null>(null);
  const [isTimedOut, setIsTimedOut] = useState(false);
  const [retryNonce, setRetryNonce] = useState(0);
  const [isDownloading, setIsDownloading] = useState(false);

  // Zoom & Pan (MIN_ZOOM === 1.0 fit-to-screen)
  const [zoom, setZoom] = useState(MIN_ZOOM);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [isFullscreen, setIsFullscreen] = useState(false);

  // Annotation Toolbar state
  const [toolbarOpen, setToolbarOpen] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 768 : true
  );
  const [activeTool, setActiveTool] = useState<DrawingTool>(null);
  const [activeColor, setActiveColor] = useState<string>(ANNOTATION_COLORS[1].value);
  const [thickness, setThickness] = useState<number>(6);
  const [showColorPanel, setShowColorPanel] = useState(false);
  const [showClearConfirm, setShowClearConfirm] = useState(false);
  const [draftAnnotation, setDraftAnnotation] = useState<AnnotationItem | null>(null);

  // Per-Takhti Practice Test & Custom Question Builder state
  const [isTestPanelOpen, setIsTestPanelOpen] = useState(false);
  const [testTab, setTestTab] = useState<'quiz' | 'builder'>('quiz');
  const [selectedAnswers, setSelectedAnswers] = useState<Record<string, number>>({});

  // Custom question form state
  const [newQuestionText, setNewQuestionText] = useState('');
  const [newArabicPrompt, setNewArabicPrompt] = useState('');
  const [newOptions, setNewOptions] = useState<string[]>(['', '', '']);
  const [newCorrectIndex, setNewCorrectIndex] = useState(0);
  const [newExplanation, setNewExplanation] = useState('');
  const [formFeedback, setFormFeedback] = useState<string | null>(null);

  const pointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const pinchStartRef = useRef<{ dist: number; zoom: number } | null>(null);
  const panDragRef = useRef<{
    startX: number;
    startY: number;
    origPanX: number;
    origPanY: number;
  } | null>(null);
  const isDrawingRef = useRef(false);

  const pageHistory = historyByTakhtiId[takhti.id] || {
    past: [],
    present: [],
    future: [],
  };
  const currentAnnotations = pageHistory.present;
  const canUndo = pageHistory.past.length > 0;
  const canRedo = pageHistory.future.length > 0;

  // Combined questions for the current Takhti (built-in + custom)
  const takhtiQuestions = useMemo(() => {
    const builtIn = DEFAULT_TAKHTI_QUESTIONS.filter((q) => q.takhtiOrder === takhti.order);
    const custom = customQuestionsByOrder[takhti.order] || [];
    return [...builtIn, ...custom];
  }, [takhti.order, customQuestionsByOrder]);

  const quizScore = useMemo(() => {
    let answered = 0;
    let correct = 0;
    for (const q of takhtiQuestions) {
      const sel = selectedAnswers[q.id];
      if (typeof sel === 'number') {
        answered += 1;
        if (sel === q.correctIndex) correct += 1;
      }
    }
    return { answered, correct, total: takhtiQuestions.length };
  }, [takhtiQuestions, selectedAnswers]);

  // Observe stage container size for automatic fit-to-screen recalculation on resize/rotation
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const updateSize = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setStageSize({ width: rect.width, height: rect.height });
      }
    };
    updateSize();
    const ro = new ResizeObserver(updateSize);
    ro.observe(el);
    return () => ro.disconnect();
  }, [isTestPanelOpen]);

  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  // Reset transient state when changing Takhti pages
  useEffect(() => {
    setZoom(MIN_ZOOM);
    setPan({ x: 0, y: 0 });
    setDraftAnnotation(null);
    setShowClearConfirm(false);
    setShowColorPanel(false);
    setSelectedAnswers({});
    setFormFeedback(null);
    setIsTimedOut(false);
    setErrorUrl(null);
    setRetryNonce(0);
  }, [takhti.id]);

  // Synchronize image load state, timeout fallback, and nearby page preloading (current, +1, -1, +2)
  useEffect(() => {
    if (!imageUrl) return;
    let cancelled = false;
    setIsTimedOut(false);

    const nextPage = takhtis.find((t) => t.order === takhti.order + 1);
    const prevPage = takhtis.find((t) => t.order === takhti.order - 1);
    const nextNextPage = takhtis.find((t) => t.order === takhti.order + 2);

    const nextUrl = resolveTakhtiImageUrl(nextPage);
    const prevUrl = resolveTakhtiImageUrl(prevPage);
    const nextNextUrl = resolveTakhtiImageUrl(nextNextPage);

    const preloadNearby = () => {
      if (cancelled) return;
      if (nextUrl) {
        preloadTakhtiImage(nextUrl, { priority: 'high' })
          .then(() => {
            if (!cancelled && nextNextUrl) {
              preloadTakhtiImage(nextNextUrl, { priority: 'low' }).catch(() => {});
            }
          })
          .catch(() => {});
      }
      if (prevUrl) {
        preloadTakhtiImage(prevUrl, { priority: 'low' }).catch(() => {});
      }
    };

    if (isImageReady(imageUrl) && retryNonce === 0) {
      const cached = getCachedImageMeta(imageUrl);
      if (cached) {
        setNaturalSize(cached);
      }
      setLoadedUrl(imageUrl);
      setErrorUrl(null);
      preloadNearby();
      return () => {
        cancelled = true;
      };
    }

    const timeoutId = window.setTimeout(() => {
      if (!cancelled) {
        setIsTimedOut(true);
      }
    }, 10000);

    preloadTakhtiImage(imageUrl, {
      forceReload: retryNonce > 0,
      priority: 'high',
    })
      .then((meta) => {
        if (cancelled) return;
        window.clearTimeout(timeoutId);
        setNaturalSize(meta);
        setLoadedUrl(imageUrl);
        setErrorUrl(null);
        setIsTimedOut(false);
        preloadNearby();
      })
      .catch(() => {
        if (cancelled) return;
        window.clearTimeout(timeoutId);
        setErrorUrl(imageUrl);
        setIsTimedOut(false);
      });

    return () => {
      cancelled = true;
      window.clearTimeout(timeoutId);
    };
  }, [imageUrl, takhti.order, takhtis, resolveTakhtiImageUrl, retryNonce]);

  const effectiveNaturalSize = useMemo(() => {
    return getCachedImageMeta(imageUrl) || naturalSize;
  }, [imageUrl, naturalSize]);

  const isCurrentReady =
    !imageUrl || (retryNonce === 0 && isImageReady(imageUrl)) || loadedUrl === imageUrl;
  const hasLoadError = Boolean(imageUrl) && errorUrl === imageUrl && !isCurrentReady;
  const isImageLoading = Boolean(imageUrl) && !isCurrentReady && !hasLoadError;

  // Keyboard shortcuts including Undo/Redo & Zoom (skip while typing in inputs)
  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (
        document.activeElement instanceof HTMLInputElement ||
        document.activeElement instanceof HTMLTextAreaElement
      ) {
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) {
          onRedoAnnotation(takhti.id);
        } else {
          onUndoAnnotation(takhti.id);
        }
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        onRedoAnnotation(takhti.id);
        return;
      }
      if (e.key === 'Escape') {
        setShowClearConfirm(false);
        setShowColorPanel(false);
        setActiveTool(null);
      } else if (e.key === '+' || e.key === '=') {
        setZoom((z) => clamp(Number((z + ZOOM_STEP).toFixed(2)), MIN_ZOOM, MAX_ZOOM));
      } else if (e.key === '-') {
        setZoom((z) => {
          const next = clamp(Number((z - ZOOM_STEP).toFixed(2)), MIN_ZOOM, MAX_ZOOM);
          if (next <= MIN_ZOOM) setPan({ x: 0, y: 0 });
          return next;
        });
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [takhti.id, onUndoAnnotation, onRedoAnnotation]);

  // Fit-to-screen dimensions inside available stage
  const fittedSize = useMemo(() => {
    const padX = 16;
    const padY = 12;
    const availW = Math.max(120, stageSize.width - padX);
    const availH = Math.max(120, stageSize.height - padY);
    const imgRatio = effectiveNaturalSize.width / Math.max(1, effectiveNaturalSize.height);
    const stageRatio = availW / availH;

    if (imgRatio > stageRatio) {
      return { width: availW, height: availW / imgRatio };
    }
    return { width: availH * imgRatio, height: availH };
  }, [stageSize, effectiveNaturalSize]);

  const svgViewBoxHeight = useMemo(() => {
    return 1000 * (effectiveNaturalSize.height / Math.max(1, effectiveNaturalSize.width));
  }, [effectiveNaturalSize]);

  const handleZoomIn = () => {
    setZoom((z) => clamp(Number((z + ZOOM_STEP).toFixed(2)), MIN_ZOOM, MAX_ZOOM));
  };

  const handleZoomOut = () => {
    setZoom((z) => {
      const next = clamp(Number((z - ZOOM_STEP).toFixed(2)), MIN_ZOOM, MAX_ZOOM);
      if (next <= MIN_ZOOM) setPan({ x: 0, y: 0 });
      return next;
    });
  };

  const handleResetZoom = () => {
    setZoom(MIN_ZOOM);
    setPan({ x: 0, y: 0 });
  };

  const handleToggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement && viewerContainerRef.current) {
        await viewerContainerRef.current.requestFullscreen();
      } else if (document.fullscreenElement) {
        await document.exitFullscreen();
      }
    } catch {
      // Ignore if sandbox blocks fullscreen API
    }
  };

  const getOriginalDownloadFilename = useCallback((order: number, url: string): string => {
    const paddedOrder = String(order).padStart(2, '0');
    if (url.startsWith('data:image/png')) return `Takhti-${paddedOrder}.png`;
    if (url.startsWith('data:image/webp')) return `Takhti-${paddedOrder}.webp`;
    if (url.startsWith('data:image/jpeg') || url.startsWith('data:image/jpg')) {
      return `Takhti-${paddedOrder}.jpg`;
    }
    const cleanPath = url.split('?')[0].toLowerCase();
    if (cleanPath.endsWith('.png')) return `Takhti-${paddedOrder}.png`;
    if (cleanPath.endsWith('.webp')) return `Takhti-${paddedOrder}.webp`;
    return `Takhti-${paddedOrder}.jpg`;
  }, []);

  const handleDownloadOriginalImage = useCallback(async () => {
    if (!imageUrl || isDownloading) return;
    const filename = getOriginalDownloadFilename(takhti.order, imageUrl);

    if (imageUrl.startsWith('data:')) {
      const a = document.createElement('a');
      a.href = imageUrl;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      return;
    }

    setIsDownloading(true);
    try {
      const response = await fetch(imageUrl, { cache: 'force-cache' });
      if (!response.ok) throw new Error('Download fetch failed');
      const blob = await response.blob();
      const objectUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = objectUrl;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);
    } catch {
      const a = document.createElement('a');
      a.href = imageUrl;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
    } finally {
      setIsDownloading(false);
    }
  }, [imageUrl, isDownloading, getOriginalDownloadFilename, takhti.order]);

  const handleRetryImageLoad = useCallback(() => {
    setErrorUrl(null);
    setIsTimedOut(false);
    setRetryNonce((n) => n + 1);
  }, []);

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    e.preventDefault();
    const delta = e.deltaY < 0 ? 0.15 : -0.15;
    setZoom((prev) => {
      const next = clamp(Number((prev + delta).toFixed(2)), MIN_ZOOM, MAX_ZOOM);
      if (next <= MIN_ZOOM) setPan({ x: 0, y: 0 });
      return next;
    });
  };

  const getNormalizedPoint = useCallback((clientX: number, clientY: number): NormalizedPoint => {
    const svg = svgRef.current;
    if (!svg) return { x: 0.5, y: 0.5 };
    const rect = svg.getBoundingClientRect();
    const x = clamp((clientX - rect.left) / Math.max(1, rect.width), 0, 1);
    const y = clamp((clientY - rect.top) / Math.max(1, rect.height), 0, 1);
    return { x, y };
  }, []);

  const eraseAtPoint = useCallback(
    (pt: NormalizedPoint) => {
      const filtered = currentAnnotations.filter((ann) => !isPointNearAnnotation(pt, ann));
      if (filtered.length !== currentAnnotations.length) {
        onCommitAnnotations(takhti.id, filtered);
      }
    },
    [currentAnnotations, onCommitAnnotations, takhti.id]
  );

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (showColorPanel) setShowColorPanel(false);
    e.currentTarget.setPointerCapture(e.pointerId);
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (pointersRef.current.size === 2) {
      const pts = Array.from(pointersRef.current.values());
      const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      pinchStartRef.current = { dist, zoom };
      isDrawingRef.current = false;
      setDraftAnnotation(null);
      panDragRef.current = null;
      return;
    }

    if (!activeTool || e.button === 1) {
      if (zoom > MIN_ZOOM || pan.x !== 0 || pan.y !== 0) {
        panDragRef.current = {
          startX: e.clientX,
          startY: e.clientY,
          origPanX: pan.x,
          origPanY: pan.y,
        };
      }
      return;
    }

    if (!imageUrl) return;

    const pt = getNormalizedPoint(e.clientX, e.clientY);

    if (activeTool === 'eraser') {
      isDrawingRef.current = true;
      eraseAtPoint(pt);
      return;
    }

    isDrawingRef.current = true;
    const id = `ann-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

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
    if (pointersRef.current.has(e.pointerId)) {
      pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    }

    if (pointersRef.current.size === 2 && pinchStartRef.current) {
      const pts = Array.from(pointersRef.current.values());
      const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      const scaleRatio = dist / Math.max(10, pinchStartRef.current.dist);
      const nextZoom = clamp(
        Number((pinchStartRef.current.zoom * scaleRatio).toFixed(2)),
        MIN_ZOOM,
        MAX_ZOOM
      );
      setZoom(nextZoom);
      if (nextZoom <= MIN_ZOOM) setPan({ x: 0, y: 0 });
      return;
    }

    if (panDragRef.current) {
      const dx = e.clientX - panDragRef.current.startX;
      const dy = e.clientY - panDragRef.current.startY;
      setPan({
        x: panDragRef.current.origPanX + dx,
        y: panDragRef.current.origPanY + dy,
      });
      return;
    }

    if (!isDrawingRef.current || !activeTool) return;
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
    pointersRef.current.delete(e.pointerId);
    if (pointersRef.current.size < 2) {
      pinchStartRef.current = null;
    }
    panDragRef.current = null;

    if (isDrawingRef.current && draftAnnotation) {
      onCommitAnnotations(takhti.id, [...currentAnnotations, draftAnnotation]);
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

  const toggleTool = (tool: Exclude<DrawingTool, null>) => {
    setShowColorPanel(false);
    setActiveTool((prev) => (prev === tool ? null : tool));
  };

  const handleConfirmClearAll = () => {
    onClearAnnotations(takhti.id);
    setShowClearConfirm(false);
  };

  const handleSaveCustomQuestion = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedQuestion = newQuestionText.trim();
    const cleanedOptions = newOptions.map((o) => o.trim()).filter(Boolean);
    if (!cleanedQuestion) {
      setFormFeedback('براہِ کرم سوال درج کریں۔');
      return;
    }
    if (cleanedOptions.length < 2) {
      setFormFeedback('کم از کم دو ممکنہ جوابات درج کریں۔');
      return;
    }
    const validCorrectIndex = Math.min(newCorrectIndex, cleanedOptions.length - 1);
    const created: TakhtiQuestion = {
      id: `custom-tq-${takhti.order}-${Date.now()}`,
      takhtiOrder: takhti.order,
      question: cleanedQuestion,
      arabicPrompt: newArabicPrompt.trim() || undefined,
      options: cleanedOptions,
      correctIndex: validCorrectIndex,
      explanation: newExplanation.trim() || undefined,
      isCustom: true,
    };
    onAddCustomQuestion(takhti.order, created);
    setNewQuestionText('');
    setNewArabicPrompt('');
    setNewOptions(['', '', '']);
    setNewCorrectIndex(0);
    setNewExplanation('');
    setFormFeedback('سوال کامیابی سے اس تختی کے ٹیسٹ میں شامل ہو گیا۔');
    setTestTab('quiz');
  };

  return (
    <div
      ref={viewerContainerRef}
      className="fixed inset-0 z-50 flex h-[100dvh] w-full flex-col overflow-hidden bg-[#141A17] text-[#FAF8F2]"
    >
      {/* Fixed Compact Top Toolbar */}
      <header className="z-30 flex flex-wrap items-center justify-between gap-2 border-b border-[#D4AF5A]/25 bg-[#064E3B] px-3 py-2 sm:px-5 shadow-md shrink-0">
        <div className="flex items-center gap-2 sm:gap-3">
          <button
            type="button"
            onClick={onGoHome}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#FAF8F2]/25 bg-[#FAF8F2]/10 px-3 py-1.5 text-xs sm:text-sm font-semibold text-[#FAF8F2] hover:bg-[#FAF8F2]/20 transition-colors whitespace-nowrap"
          >
            <Home className="h-4 w-4" aria-hidden="true" />
            <span>صفحہ اول</span>
          </button>

          <div className="flex items-center gap-2 rounded-lg border border-[#D4AF5A]/40 bg-[#053D2E] px-3 py-1.5 text-xs sm:text-sm font-bold text-[#FAF8F2] tabular-nums whitespace-nowrap">
            <span>
              تختی {takhti.order} / {totalTakhtis}
            </span>
          </div>

          <span className="hidden lg:inline text-xs font-medium text-[#FAF8F2]/85 truncate max-w-[260px]">
            {takhti.title}
          </span>
        </div>

        {/* Download, Completion Toggle, Zoom Controls & Full Screen */}
        <div className="flex items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={handleDownloadOriginalImage}
            disabled={!imageUrl || isDownloading}
            aria-label={`تختی ${takhti.order} کی اصل تصویر ڈاؤن لوڈ کریں`}
            title="اصل تختی تصویر ڈاؤن لوڈ کریں"
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#D4AF5A]/55 bg-[#D4AF5A] px-2.5 py-1.5 text-xs font-bold text-[#1C2420] hover:bg-[#E2C16E] disabled:opacity-40 disabled:pointer-events-none transition-colors whitespace-nowrap"
          >
            {isDownloading ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span className="hidden sm:inline">ڈاؤن لوڈ</span>
          </button>

          <button
            type="button"
            onClick={() => onToggleComplete(takhti.id)}
            title="سبق مکمل ہونے کا اندراج"
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
              isCompleted
                ? 'border-[#D4AF5A] bg-[#D4AF5A] text-[#1C2420]'
                : 'border-[#FAF8F2]/25 bg-[#FAF8F2]/10 text-[#FAF8F2] hover:bg-[#FAF8F2]/20'
            }`}
          >
            <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
            <span className="hidden md:inline">{isCompleted ? 'مکمل شدہ' : 'مکمل کریں'}</span>
          </button>

          <div className="flex items-center rounded-lg border border-[#FAF8F2]/20 bg-[#053D2E] p-0.5">
            <button
              type="button"
              onClick={handleZoomOut}
              disabled={zoom <= MIN_ZOOM}
              aria-label="زوم کم کریں"
              title="زوم آؤٹ (-)"
              className="flex h-7 w-7 items-center justify-center rounded-md hover:bg-[#FAF8F2]/15 disabled:opacity-35 disabled:pointer-events-none"
            >
              <ZoomOut className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={handleResetZoom}
              title="اصل فٹ سائز (Reset Zoom)"
              className="px-2 text-xs font-latin font-semibold tabular-nums hover:text-[#D4AF5A]"
            >
              {Math.round(zoom * 100)}%
            </button>
            <button
              type="button"
              onClick={handleZoomIn}
              disabled={zoom >= MAX_ZOOM}
              aria-label="زوم بڑھائیں"
              title="زوم ان (+)"
              className="flex h-7 w-7 items-center justify-center rounded-md hover:bg-[#FAF8F2]/15 disabled:opacity-35 disabled:pointer-events-none"
            >
              <ZoomIn className="h-3.5 w-3.5" />
            </button>
          </div>

          <button
            type="button"
            onClick={handleResetZoom}
            disabled={zoom <= MIN_ZOOM && pan.x === 0 && pan.y === 0}
            aria-label="زوم ری سیٹ کریں"
            title="ری سیٹ زوم"
            className="hidden sm:inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#FAF8F2]/20 bg-[#053D2E] hover:bg-[#FAF8F2]/15 disabled:opacity-35 disabled:pointer-events-none"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={handleToggleFullscreen}
            aria-label={isFullscreen ? 'فل اسکرین بند کریں' : 'فل اسکرین موڈ'}
            title={isFullscreen ? 'فل اسکرین بند کریں' : 'فل اسکرین موڈ'}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#FAF8F2]/20 bg-[#053D2E] hover:bg-[#FAF8F2]/15"
          >
            {isFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
          </button>
        </div>
      </header>

      {/* Main Stage */}
      <div className="relative flex flex-1 min-h-0 overflow-hidden">
        <div
          ref={stageRef}
          onWheel={handleWheel}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          className={`relative flex flex-1 items-center justify-center overflow-hidden touch-none select-none ${
            activeTool === 'eraser'
              ? 'cursor-cell'
              : activeTool
              ? 'cursor-crosshair'
              : zoom > MIN_ZOOM
              ? 'cursor-grab active:cursor-grabbing'
              : 'cursor-default'
          }`}
        >
          {imageUrl ? (
            <>
              <div
                style={{
                  width: `${fittedSize.width}px`,
                  height: `${fittedSize.height}px`,
                  transform: `translate3d(${pan.x}px, ${pan.y}px, 0) scale(${zoom})`,
                  transformOrigin: 'center center',
                }}
                className={`relative shadow-2xl transition-transform duration-75 ease-out will-change-transform ${
                  isCurrentReady ? 'opacity-100' : 'opacity-0'
                }`}
              >
                <img
                  key={`${takhti.id}-${retryNonce}`}
                  src={imageUrl}
                  alt={`نورانی قاعدہ تختی نمبر ${takhti.order} — ${takhti.title}`}
                  loading="eager"
                  decoding="async"
                  draggable={false}
                  onLoad={(e) => {
                    const img = e.currentTarget;
                    if (img.naturalWidth > 0 && img.naturalHeight > 0) {
                      setNaturalSize({ width: img.naturalWidth, height: img.naturalHeight });
                    }
                    setLoadedUrl(imageUrl);
                    setErrorUrl(null);
                    setIsTimedOut(false);
                  }}
                  onError={() => {
                    setErrorUrl(imageUrl);
                    setIsTimedOut(false);
                  }}
                  className="h-full w-full object-contain select-none pointer-events-none rounded-sm bg-[#FAF8F2]"
                />

                {/* Image-Relative SVG Annotation Layer */}
                <svg
                  ref={svgRef}
                  viewBox={`0 0 1000 ${svgViewBoxHeight}`}
                  preserveAspectRatio="none"
                  className="absolute inset-0 h-full w-full pointer-events-none"
                >
                  {currentAnnotations.map(renderAnnotationSvg)}
                  {draftAnnotation && renderAnnotationSvg(draftAnnotation)}
                </svg>
              </div>

              {/* Non-Blocking Loading Indicator & Slow-Load Retry */}
              {isImageLoading && (
                <div className="pointer-events-auto absolute inset-0 z-20 flex items-center justify-center p-4">
                  <div className="flex max-w-xs flex-col items-center gap-3 rounded-2xl border border-[#D4AF5A]/40 bg-[#064E3B]/95 px-6 py-4 text-center text-[#FAF8F2] shadow-2xl backdrop-blur-md">
                    <Loader2 className="h-7 w-7 animate-spin text-[#D4AF5A]" aria-hidden="true" />
                    <p className="text-sm font-semibold">صفحہ لوڈ ہو رہا ہے...</p>
                    {isTimedOut && (
                      <div className="space-y-2 border-t border-[#FAF8F2]/15 pt-2.5">
                        <p className="text-xs text-[#FAF8F2]/80">
                          صفحہ لوڈ ہونے میں معمول سے زیادہ وقت لگ رہا ہے۔
                        </p>
                        <button
                          type="button"
                          onClick={handleRetryImageLoad}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-[#D4AF5A] px-4 py-1.5 text-xs font-bold text-[#1C2420] hover:bg-[#E2C16E]"
                        >
                          <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>دوبارہ کوشش کریں</span>
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Image Load Error Retry Card */}
              {hasLoadError && (
                <div className="pointer-events-auto absolute inset-0 z-20 flex items-center justify-center p-4">
                  <div className="flex max-w-sm flex-col items-center gap-3 rounded-2xl border border-[#D4AF5A]/40 bg-[#1F2823] p-6 text-center shadow-2xl">
                    <ImageOff className="h-10 w-10 text-[#D4AF5A]" aria-hidden="true" />
                    <h2 className="text-base font-bold text-[#FAF8F2]">
                      تختی نمبر {takhti.order} لوڈ نہیں ہو سکی
                    </h2>
                    <p className="text-xs leading-relaxed text-[#FAF8F2]/80">
                      انٹرنیٹ سست ہونے یا عارضی خرابی کی وجہ سے صفحہ کھلنے میں رکاوٹ پیش آئی۔
                    </p>
                    <button
                      type="button"
                      onClick={handleRetryImageLoad}
                      className="inline-flex items-center gap-2 rounded-xl bg-[#D4AF5A] px-5 py-2 text-xs font-bold text-[#1C2420] hover:bg-[#E2C16E]"
                    >
                      <RefreshCw className="h-4 w-4" aria-hidden="true" />
                      <span>دوبارہ کوشش کریں</span>
                    </button>
                  </div>
                </div>
              )}
            </>
          ) : (
            <div className="flex max-w-md flex-col items-center justify-center rounded-2xl border border-[#D4AF5A]/30 bg-[#1F2823] p-8 text-center">
              <ImageOff className="h-12 w-12 text-[#D4AF5A]" />
              <h2 className="mt-4 text-lg font-bold text-[#FAF8F2]">
                تختی نمبر {takhti.order} کی تصویر موجود نہیں ہے
              </h2>
              <p className="mt-2 text-sm text-[#FAF8F2]/75">
                اس تختی کے لیے تصویر حذف کر دی گئی ہے یا ابھی اپ لوڈ نہیں ہوئی۔ آپ صفحات کے انتظام میں جا کر اصل تصویر شامل کر سکتے ہیں۔
              </p>
              <button
                type="button"
                onClick={onOpenManage}
                className="mt-5 rounded-xl bg-[#B58E3C] px-5 py-2.5 text-sm font-semibold text-[#1C2420] hover:bg-[#C9A44C]"
              >
                تصویر اپ لوڈ کریں
              </button>
            </div>
          )}

          {/* Subtle Mode Hint */}
          <div className="pointer-events-none absolute bottom-2 left-3 z-10 rounded-lg border border-[#FAF8F2]/15 bg-[#064E3B]/90 px-2.5 py-1 text-[11px] text-[#FAF8F2]/90 shadow">
            {activeTool ? (
              <span>
                فعال آلہ:{' '}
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
                    ? 'انڈرلائن'
                    : 'ربڑ'}
                </strong>{' '}
                (بند کرنے کے لیے دوبارہ کلک کریں)
              </span>
            ) : (
              <span>مطالعہ موڈ · زوم کے لیے + / - یا ماؤس وہیل استعمال کریں</span>
            )}
          </div>
        </div>

        {/* Collapsible 10-Tool Annotation Toolbar */}
        <AnnotationToolbar
          toolbarOpen={toolbarOpen}
          onToggleToolbar={() => {
            setToolbarOpen((prev) => !prev);
            setShowColorPanel(false);
          }}
          activeTool={activeTool}
          onToggleTool={toggleTool}
          activeColor={activeColor}
          onSelectColor={setActiveColor}
          thickness={thickness}
          onSelectThickness={setThickness}
          showColorPanel={showColorPanel}
          onToggleColorPanel={() => setShowColorPanel((p) => !p)}
          canUndo={canUndo}
          canRedo={canRedo}
          hasAnnotations={currentAnnotations.length > 0}
          onUndo={() => onUndoAnnotation(takhti.id)}
          onRedo={() => onRedoAnnotation(takhti.id)}
          onRequestClearAll={() => {
            setShowColorPanel(false);
            if (currentAnnotations.length > 0) setShowClearConfirm(true);
          }}
          side="right"
        />
      </div>

      {/* Practice Test & Custom Question Builder Drawer Underneath the Takhti */}
      <section className="z-30 border-t border-[#D4AF5A]/30 bg-[#0F241D] text-[#FAF8F2] shrink-0">
        {/* Compact Toggle Bar Under Takhti */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 sm:px-6">
          <button
            type="button"
            onClick={() => setIsTestPanelOpen((prev) => !prev)}
            className="inline-flex items-center gap-2 rounded-lg bg-[#064E3B] border border-[#D4AF5A]/40 px-3 py-1.5 text-xs font-bold text-[#FAF8F2] hover:bg-[#065F46] transition-colors"
          >
            <ClipboardCheck className="h-4 w-4 text-[#D4AF5A]" />
            <span>مشق و ٹیسٹ — تختی {takhti.order}</span>
            <span className="rounded-md bg-[#D4AF5A]/20 px-1.5 py-0.5 text-[11px] text-[#D4AF5A] tabular-nums">
              {takhtiQuestions.length} سوالات
            </span>
            {isTestPanelOpen ? (
              <ChevronDown className="h-4 w-4 text-[#D4AF5A]" />
            ) : (
              <ChevronUp className="h-4 w-4 text-[#D4AF5A]" />
            )}
          </button>

          <div className="flex items-center gap-2">
            {isTestPanelOpen && (
              <>
                <button
                  type="button"
                  onClick={() => setTestTab('quiz')}
                  className={`rounded-lg px-3 py-1 text-xs font-semibold transition-colors ${
                    testTab === 'quiz'
                      ? 'bg-[#D4AF5A] text-[#1C2420]'
                      : 'border border-[#FAF8F2]/20 text-[#FAF8F2]/85 hover:bg-[#FAF8F2]/10'
                  }`}
                >
                  ٹیسٹ دیں
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setTestTab('builder');
                    setFormFeedback(null);
                  }}
                  className={`inline-flex items-center gap-1 rounded-lg px-3 py-1 text-xs font-semibold transition-colors ${
                    testTab === 'builder'
                      ? 'bg-[#D4AF5A] text-[#1C2420]'
                      : 'border border-[#FAF8F2]/20 text-[#FAF8F2]/85 hover:bg-[#FAF8F2]/10'
                  }`}
                >
                  <PlusCircle className="h-3.5 w-3.5" />
                  <span>نیا سوال بنائیں</span>
                </button>
              </>
            )}
            {!isTestPanelOpen && (
              <button
                type="button"
                onClick={() => {
                  setIsTestPanelOpen(true);
                  setTestTab('builder');
                  setFormFeedback(null);
                }}
                className="inline-flex items-center gap-1 rounded-lg border border-[#D4AF5A]/40 bg-[#D4AF5A]/15 px-2.5 py-1 text-xs font-semibold text-[#D4AF5A] hover:bg-[#D4AF5A]/25 transition-colors"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>سوال بنائیں</span>
              </button>
            )}
          </div>
        </div>

        {/* Expanded Practice Quiz / Custom Question Builder Content */}
        {isTestPanelOpen && (
          <div className="max-h-[52dvh] overflow-y-auto border-t border-[#D4AF5A]/20 bg-[#FAF8F2] px-3 py-4 sm:px-6 text-[#1C2420]">
            <div className="mx-auto max-w-[960px]">
              {testTab === 'quiz' ? (
                <div className="space-y-4">
                  {/* Score & Reset Header */}
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#064E3B]/15 bg-[#FFFFFF] px-4 py-2.5">
                    <div className="text-xs sm:text-sm font-bold text-[#064E3B]">
                      تختی نمبر {takhti.order} کی مشق — کل سوالات: {quizScore.total} · درست جوابات:{' '}
                      <span className="text-[#B58E3C] tabular-nums">
                        {quizScore.correct} / {quizScore.answered}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      {quizScore.answered > 0 && (
                        <button
                          type="button"
                          onClick={() => setSelectedAnswers({})}
                          className="inline-flex items-center gap-1 rounded-lg border border-[#064E3B]/20 bg-[#FAF8F2] px-2.5 py-1 text-xs font-semibold text-[#064E3B] hover:bg-[#F4EFE6]"
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                          <span>دوبارہ مشق کریں</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setTestTab('builder');
                          setFormFeedback(null);
                        }}
                        className="inline-flex items-center gap-1 rounded-lg bg-[#064E3B] px-3 py-1 text-xs font-semibold text-[#FAF8F2] hover:bg-[#065F46]"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        <span>سوال شامل کریں</span>
                      </button>
                    </div>
                  </div>

                  {takhtiQuestions.map((q, qIdx) => {
                    const picked = selectedAnswers[q.id];
                    const hasPicked = typeof picked === 'number';
                    const isCorrect = hasPicked && picked === q.correctIndex;

                    return (
                      <div
                        key={q.id}
                        className="rounded-2xl border border-[#064E3B]/15 bg-[#FFFFFF] p-4 shadow-xs"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <span className="text-[11px] font-bold text-[#B58E3C]">
                              سوال {qIdx + 1} {q.isCustom ? '· آپ کا بنایا ہوا سوال' : ''}
                            </span>
                            <h3 className="mt-0.5 text-sm sm:text-base font-bold text-[#064E3B]">
                              {q.question}
                            </h3>
                          </div>
                          {q.isCustom && (
                            <button
                              type="button"
                              onClick={() => onDeleteCustomQuestion(takhti.order, q.id)}
                              title="یہ سوال حذف کریں"
                              className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs text-[#DC2626] hover:bg-[#DC2626]/10 shrink-0"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              <span>حذف</span>
                            </button>
                          )}
                        </div>

                        {q.arabicPrompt && (
                          <p
                            dir="rtl"
                            className="font-arabic mt-2.5 rounded-xl border border-[#B58E3C]/25 bg-[#FAF8F2] px-3 py-2 text-center text-2xl text-[#064E3B]"
                          >
                            {q.arabicPrompt}
                          </p>
                        )}

                        <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                          {q.options.map((opt, optIdx) => {
                            const isSelected = picked === optIdx;
                            const isRightOpt = optIdx === q.correctIndex;

                            let optionStyle =
                              'border-[#064E3B]/15 bg-[#FAF8F2] text-[#1C2420] hover:border-[#064E3B]/45';
                            if (hasPicked) {
                              if (isRightOpt) {
                                optionStyle =
                                  'border-[#047857] bg-[#ECFDF5] text-[#064E3B] font-bold';
                              } else if (isSelected) {
                                optionStyle =
                                  'border-[#DC2626] bg-[#FEF2F2] text-[#991B1B] font-semibold';
                              } else {
                                optionStyle = 'border-[#064E3B]/10 bg-[#FAF8F2]/60 text-[#4A5550]';
                              }
                            }

                            return (
                              <button
                                key={`${q.id}-opt-${optIdx}`}
                                type="button"
                                onClick={() =>
                                  setSelectedAnswers((prev) => ({ ...prev, [q.id]: optIdx }))
                                }
                                className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-right text-xs sm:text-sm transition-colors ${optionStyle}`}
                              >
                                <span>{opt}</span>
                                {hasPicked && isRightOpt && (
                                  <CheckCircle2 className="h-4 w-4 text-[#047857] shrink-0" />
                                )}
                                {hasPicked && isSelected && !isRightOpt && (
                                  <XCircle className="h-4 w-4 text-[#DC2626] shrink-0" />
                                )}
                              </button>
                            );
                          })}
                        </div>

                        {hasPicked && (
                          <div
                            className={`mt-3 rounded-xl px-3 py-2 text-xs leading-relaxed ${
                              isCorrect
                                ? 'bg-[#ECFDF5] text-[#064E3B]'
                                : 'bg-[#FEF2F2] text-[#991B1B]'
                            }`}
                          >
                            <strong>{isCorrect ? 'درست جواب!' : 'غلط جواب — درست جواب نشان زد کر دیا گیا ہے۔'}</strong>
                            {q.explanation ? ` ${q.explanation}` : ''}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              ) : (
                /* Custom Question Builder Form */
                <form
                  onSubmit={handleSaveCustomQuestion}
                  className="rounded-2xl border border-[#B58E3C]/35 bg-[#FFFFFF] p-4 sm:p-5 space-y-3.5"
                >
                  <div className="flex items-center justify-between border-b border-[#064E3B]/10 pb-2.5">
                    <h3 className="text-sm sm:text-base font-bold text-[#064E3B]">
                      تختی نمبر {takhti.order} کے لیے نیا سوال بنائیں
                    </h3>
                    <button
                      type="button"
                      onClick={() => setTestTab('quiz')}
                      className="text-xs font-semibold text-[#064E3B] hover:underline"
                    >
                      ٹیسٹ پر واپس جائیں
                    </button>
                  </div>

                  {formFeedback && (
                    <div className="rounded-xl border border-[#B58E3C]/40 bg-[#FAF8F2] px-3 py-2 text-xs font-semibold text-[#064E3B]">
                      {formFeedback}
                    </div>
                  )}

                  <div>
                    <label className="block text-xs font-bold text-[#064E3B] mb-1">
                      سوال لکھیں *
                    </label>
                    <input
                      type="text"
                      value={newQuestionText}
                      onChange={(e) => setNewQuestionText(e.target.value)}
                      placeholder="مثلاً: اس لفظ میں کون سا قاعدہ لاگو ہوتا ہے؟"
                      className="w-full rounded-xl border border-[#064E3B]/20 bg-[#FAF8F2] px-3 py-2 text-sm text-[#1C2420]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-[#064E3B] mb-1">
                      عربی مثال (اختیاری)
                    </label>
                    <input
                      type="text"
                      dir="rtl"
                      value={newArabicPrompt}
                      onChange={(e) => setNewArabicPrompt(e.target.value)}
                      placeholder="مثلاً: مِنۡ خَوۡفٍ"
                      className="font-arabic w-full rounded-xl border border-[#064E3B]/20 bg-[#FAF8F2] px-3 py-2 text-xl text-[#064E3B]"
                    />
                  </div>

                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-[#064E3B]">
                        ممکنہ جوابات (درست جواب پر نشان لگائیں) *
                      </span>
                      {newOptions.length < 4 && (
                        <button
                          type="button"
                          onClick={() => setNewOptions([...newOptions, ''])}
                          className="text-xs font-semibold text-[#B58E3C] hover:underline"
                        >
                          + چوتھا آپشن شامل کریں
                        </button>
                      )}
                    </div>

                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {newOptions.map((opt, idx) => (
                        <div
                          key={`builder-opt-${idx}`}
                          className="flex items-center gap-2 rounded-xl border border-[#064E3B]/15 bg-[#FAF8F2] px-2.5 py-1.5"
                        >
                          <input
                            type="radio"
                            name="correctOption"
                            checked={newCorrectIndex === idx}
                            onChange={() => setNewCorrectIndex(idx)}
                            aria-label={`جواب ${idx + 1} درست ہے`}
                            className="accent-[#064E3B] h-4 w-4 shrink-0"
                          />
                          <input
                            type="text"
                            value={opt}
                            onChange={(e) => {
                              const copy = [...newOptions];
                              copy[idx] = e.target.value;
                              setNewOptions(copy);
                            }}
                            placeholder={`آپشن ${idx + 1}`}
                            className="w-full bg-transparent text-sm text-[#1C2420] focus:outline-none"
                          />
                        </div>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-[#064E3B] mb-1">
                      وضاحت (اختیاری — جواب دینے کے بعد ظاہر ہوگی)
                    </label>
                    <input
                      type="text"
                      value={newExplanation}
                      onChange={(e) => setNewExplanation(e.target.value)}
                      placeholder="مختصر وضاحت لکھیں..."
                      className="w-full rounded-xl border border-[#064E3B]/20 bg-[#FAF8F2] px-3 py-2 text-sm text-[#1C2420]"
                    />
                  </div>

                  <div className="flex justify-end gap-2 pt-1">
                    <button
                      type="submit"
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#064E3B] px-5 py-2 text-xs sm:text-sm font-bold text-[#FAF8F2] hover:bg-[#065F46]"
                    >
                      <PlusCircle className="h-4 w-4 text-[#D4AF5A]" />
                      <span>سوال محفوظ کریں</span>
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>
        )}
      </section>

      {/* Fixed Bottom Navigation Controls: PREVIOUS / NEXT */}
      <footer className="z-30 flex items-center justify-between gap-3 border-t border-[#D4AF5A]/25 bg-[#064E3B] px-3 py-2 sm:px-6 shadow-md shrink-0">
        <button
          type="button"
          disabled={takhti.order <= 1}
          onPointerEnter={() => {
            const prevUrl = resolveTakhtiImageUrl(
              takhtis.find((t) => t.order === takhti.order - 1)
            );
            if (prevUrl) preloadTakhtiImage(prevUrl, { priority: 'high' }).catch(() => {});
          }}
          onClick={() => onSelectOrder(takhti.order - 1)}
          className="inline-flex items-center gap-2 rounded-xl border border-[#FAF8F2]/25 bg-[#053D2E] px-4 py-2 text-xs sm:text-sm font-semibold text-[#FAF8F2] hover:bg-[#047857] disabled:opacity-40 disabled:pointer-events-none transition-colors whitespace-nowrap"
        >
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
          <span>پچھلی تختی</span>
        </button>

        <div className="text-center min-w-0">
          <div className="text-xs sm:text-sm font-bold text-[#FAF8F2] truncate">{takhti.title}</div>
          <div className="text-[11px] text-[#D4AF5A] tabular-nums">
            صفحہ {takhti.order} از {totalTakhtis}
          </div>
        </div>

        <button
          type="button"
          disabled={takhti.order >= totalTakhtis}
          onPointerEnter={() => {
            const nextUrl = resolveTakhtiImageUrl(
              takhtis.find((t) => t.order === takhti.order + 1)
            );
            if (nextUrl) preloadTakhtiImage(nextUrl, { priority: 'high' }).catch(() => {});
          }}
          onClick={() => onSelectOrder(takhti.order + 1)}
          className="inline-flex items-center gap-2 rounded-xl border border-[#D4AF5A]/50 bg-[#B58E3C] px-4 py-2 text-xs sm:text-sm font-semibold text-[#1C2420] hover:bg-[#C9A44C] disabled:opacity-40 disabled:pointer-events-none transition-colors whitespace-nowrap"
        >
          <span>اگلی تختی</span>
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        </button>
      </footer>

      {/* Clear All Confirmation Modal */}
      {showClearConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-sm rounded-2xl border border-[#B58E3C]/40 bg-[#FAF8F2] p-6 text-[#1C2420] shadow-2xl">
            <h3 className="text-lg font-bold text-[#064E3B]">تمام نشانات صاف کریں؟</h3>
            <p className="mt-2 text-sm leading-relaxed text-[#4A5550]">
              کیا آپ واقعی تختی نمبر {takhti.order} پر بنائے گئے تمام نشانات (قلم، ہائی لائٹ، دائرے وغیرہ) صاف کرنا چاہتے ہیں؟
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
