import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Download,
  FileText,
  Home,
  ImageDown,
  Loader2,
  Maximize2,
  Minimize2,
  PenTool,
  RotateCcw,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import * as pdfjsLib from 'pdfjs-dist';
import type { PDFDocumentProxy, RenderTask } from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import {
  AnnotationHistoryState,
  AnnotationItem,
  NormalizedPoint,
  PdfBook,
} from '../types/qaida';
import {
  ANNOTATION_COLORS,
  clamp,
  DrawingTool,
  isPointNearAnnotation,
} from '../utils/annotations';
import { AnnotationToolbar } from './AnnotationToolbar';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

interface PdfBookReaderProps {
  books: PdfBook[];
  activeBookId: string;
  historyByPdfPageKey: Record<string, AnnotationHistoryState>;
  onSelectBook: (bookId: string) => void;
  onGoHome: () => void;
  onCommitAnnotations: (pageKey: string, nextItems: AnnotationItem[]) => void;
  onUndoAnnotation: (pageKey: string) => void;
  onRedoAnnotation: (pageKey: string) => void;
  onClearAnnotations: (pageKey: string) => void;
}

const MIN_ZOOM = 0.35;
const MAX_ZOOM = 4.0;
const ZOOM_STEP = 0.25;
const DEFAULT_ZOOM = 1.0;

export const PdfBookReader: React.FC<PdfBookReaderProps> = ({
  books,
  activeBookId,
  historyByPdfPageKey,
  onSelectBook,
  onGoHome,
  onCommitAnnotations,
  onUndoAnnotation,
  onRedoAnnotation,
  onClearAnnotations,
}) => {
  const book = useMemo(
    () => books.find((b) => b.id === activeBookId) || books[0],
    [books, activeBookId]
  );

  const containerRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const renderTaskRef = useRef<RenderTask | null>(null);
  const isDrawingRef = useRef(false);

  const [pdfDoc, setPdfDoc] = useState<PDFDocumentProxy | null>(null);
  const [totalPages, setTotalPages] = useState<number>(book.pageCount);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [pageInput, setPageInput] = useState<string>('1');
  const [zoom, setZoom] = useState<number>(DEFAULT_ZOOM);
  const [stageSize, setStageSize] = useState<{ width: number; height: number }>({
    width: 900,
    height: 700,
  });
  const [canvasCssSize, setCanvasCssSize] = useState<{ width: number; height: number }>({
    width: 600,
    height: 850,
  });
  const [isLoadingDoc, setIsLoadingDoc] = useState<boolean>(true);
  const [isRenderingPage, setIsRenderingPage] = useState<boolean>(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Hybrid fullscreen: browser Fullscreen API + full-bleed expanded viewport fallback
  const [isNativeFullscreen, setIsNativeFullscreen] = useState<boolean>(false);
  const [isExpandedView, setIsExpandedView] = useState<boolean>(false);
  const isFullscreen = isNativeFullscreen || isExpandedView;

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

  const zoomRef = useRef(zoom);
  zoomRef.current = zoom;

  const pageKey = `${book.id}::page-${currentPage}`;
  const pageHistory = historyByPdfPageKey[pageKey] || {
    past: [],
    present: [],
    future: [],
  };
  const currentAnnotations = pageHistory.present;
  const canUndo = pageHistory.past.length > 0;
  const canRedo = pageHistory.future.length > 0;

  const svgViewBoxHeight = useMemo(() => {
    return 1000 * (canvasCssSize.height / Math.max(1, canvasCssSize.width));
  }, [canvasCssSize]);

  // Measure reading stage dimensions so zoom = 1.0 (100%) fills the viewport cleanly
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
  }, [isFullscreen]);

  // Sync native fullscreen changes
  useEffect(() => {
    const handleFsChange = () => {
      const active = Boolean(document.fullscreenElement);
      setIsNativeFullscreen(active);
      if (!active) {
        setIsExpandedView(false);
      }
    };
    document.addEventListener('fullscreenchange', handleFsChange);
    return () => document.removeEventListener('fullscreenchange', handleFsChange);
  }, []);

  // Load original unmodified PDF document when selected book changes
  useEffect(() => {
    let cancelled = false;
    setIsLoadingDoc(true);
    setLoadError(null);
    setPdfDoc(null);
    setCurrentPage(1);
    setPageInput('1');
    setTotalPages(book.pageCount);
    setZoom(DEFAULT_ZOOM);
    setDraftAnnotation(null);
    setShowClearConfirm(false);

    const loadingTask = pdfjsLib.getDocument({
      url: book.pdfUrl,
      withCredentials: false,
    });

    loadingTask.promise
      .then((doc) => {
        if (cancelled) {
          doc.cleanup(false).catch(() => {});
          return;
        }
        setPdfDoc(doc);
        setTotalPages(doc.numPages);
        setIsLoadingDoc(false);
      })
      .catch((err) => {
        if (cancelled) return;
        console.error('Failed to load PDF:', err);
        setLoadError(
          'Unable to load the PDF preview in this browser. You can download the original PDF below.'
        );
        setIsLoadingDoc(false);
      });

    return () => {
      cancelled = true;
      loadingTask.destroy().catch(() => {});
    };
  }, [book.pdfUrl, book.pageCount]);

  // Clean up cached page resources when switching documents or unmounting
  useEffect(() => {
    return () => {
      if (pdfDoc) {
        pdfDoc.cleanup(false).catch(() => {});
      }
    };
  }, [pdfDoc]);

  // Render active page at responsive fit scale * user zoom with HiDPI crispness
  useEffect(() => {
    if (!pdfDoc || !canvasRef.current) return;

    let cancelled = false;
    setIsRenderingPage(true);

    const renderPage = async () => {
      try {
        if (renderTaskRef.current) {
          try {
            renderTaskRef.current.cancel();
          } catch {
            // Ignore cancellation errors
          }
          renderTaskRef.current = null;
        }

        const page = await pdfDoc.getPage(currentPage);
        if (cancelled || !canvasRef.current) return;

        const baseViewport = page.getViewport({ scale: 1 });
        const padX = isFullscreen ? 6 : stageSize.width < 640 ? 8 : 24;
        const padY = isFullscreen ? 6 : stageSize.width < 640 ? 8 : 16;
        const availW = Math.max(220, stageSize.width - padX);
        const availH = Math.max(240, stageSize.height - padY);

        const fitScale = Math.min(availW / baseViewport.width, availH / baseViewport.height);
        const effectiveScale = Math.max(0.2, fitScale * zoom);
        const cssViewport = page.getViewport({ scale: effectiveScale });

        const canvas = canvasRef.current;
        const outputScale = Math.min(window.devicePixelRatio || 1, 2.5);

        const cssW = Math.floor(cssViewport.width);
        const cssH = Math.floor(cssViewport.height);

        canvas.width = Math.max(1, Math.floor(cssViewport.width * outputScale));
        canvas.height = Math.max(1, Math.floor(cssViewport.height * outputScale));
        canvas.style.width = `${cssW}px`;
        canvas.style.height = `${cssH}px`;

        setCanvasCssSize({ width: cssW, height: cssH });

        const transform =
          outputScale !== 1 ? [outputScale, 0, 0, outputScale, 0, 0] : undefined;

        const task = page.render({
          canvas,
          viewport: cssViewport,
          transform,
        });
        renderTaskRef.current = task;

        await task.promise;
        if (!cancelled) {
          setIsRenderingPage(false);
        }
      } catch (err: unknown) {
        const name =
          err && typeof err === 'object' && 'name' in err
            ? String((err as { name?: string }).name)
            : '';
        if (name === 'RenderingCancelledException' || cancelled) {
          return;
        }
        console.error('Error rendering PDF page:', err);
        setIsRenderingPage(false);
      }
    };

    renderPage();

    return () => {
      cancelled = true;
      if (renderTaskRef.current) {
        try {
          renderTaskRef.current.cancel();
        } catch {
          // Ignore cancellation errors
        }
      }
    };
  }, [pdfDoc, currentPage, zoom, stageSize, isFullscreen]);

  // Keep page input synchronized with currentPage & clear draft strokes on page change
  useEffect(() => {
    setPageInput(String(currentPage));
    setDraftAnnotation(null);
    setShowClearConfirm(false);
    isDrawingRef.current = false;
  }, [currentPage]);

  // Reset scroll to top-center when changing pages
  useEffect(() => {
    if (stageRef.current) {
      stageRef.current.scrollTop = 0;
    }
  }, [currentPage, book.id]);

  // Mobile two-finger pinch-to-zoom support on the stage (when not drawing)
  useEffect(() => {
    const stageEl = stageRef.current;
    if (!stageEl) return;

    let pinchStartDist: number | null = null;
    let pinchStartZoom = DEFAULT_ZOOM;

    const getTouchDist = (t1: Touch, t2: Touch) =>
      Math.hypot(t1.clientX - t2.clientX, t1.clientY - t2.clientY);

    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length === 2) {
        pinchStartDist = getTouchDist(e.touches[0], e.touches[1]);
        pinchStartZoom = zoomRef.current;
      } else {
        pinchStartDist = null;
      }
    };

    const onTouchMove = (e: TouchEvent) => {
      if (e.touches.length === 2 && pinchStartDist !== null) {
        e.preventDefault();
        const dist = getTouchDist(e.touches[0], e.touches[1]);
        const ratio = dist / Math.max(12, pinchStartDist);
        const nextZoom = clamp(Number((pinchStartZoom * ratio).toFixed(2)), MIN_ZOOM, MAX_ZOOM);
        setZoom(nextZoom);
      }
    };

    const onTouchEnd = (e: TouchEvent) => {
      if (e.touches.length < 2) {
        pinchStartDist = null;
      }
    };

    stageEl.addEventListener('touchstart', onTouchStart, { passive: true });
    stageEl.addEventListener('touchmove', onTouchMove, { passive: false });
    stageEl.addEventListener('touchend', onTouchEnd, { passive: true });
    stageEl.addEventListener('touchcancel', onTouchEnd, { passive: true });

    return () => {
      stageEl.removeEventListener('touchstart', onTouchStart);
      stageEl.removeEventListener('touchmove', onTouchMove);
      stageEl.removeEventListener('touchend', onTouchEnd);
      stageEl.removeEventListener('touchcancel', onTouchEnd);
    };
  }, []);

  const handleZoomIn = useCallback(() => {
    setZoom((z) => clamp(Number((z + ZOOM_STEP).toFixed(2)), MIN_ZOOM, MAX_ZOOM));
  }, []);

  // Zoom Out is NEVER disabled and works repeatedly down to MIN_ZOOM
  const handleZoomOut = useCallback(() => {
    setZoom((z) => clamp(Number((z - ZOOM_STEP).toFixed(2)), MIN_ZOOM, MAX_ZOOM));
  }, []);

  const handleResetZoom = useCallback(() => {
    setZoom(DEFAULT_ZOOM);
    if (stageRef.current) {
      stageRef.current.scrollTo({ top: 0, left: 0, behavior: 'smooth' });
    }
  }, []);

  const handlePrevPage = useCallback(() => {
    setCurrentPage((p) => Math.max(1, p - 1));
  }, []);

  const handleNextPage = useCallback(() => {
    setCurrentPage((p) => Math.min(totalPages, p + 1));
  }, [totalPages]);

  // Hybrid Full Screen toggle: works inside sandboxed iframes AND standalone browsers
  const handleToggleFullscreen = useCallback(async () => {
    const nextExpanded = !isFullscreen;
    setIsExpandedView(nextExpanded);

    try {
      if (nextExpanded && !document.fullscreenElement && containerRef.current) {
        await containerRef.current.requestFullscreen();
      } else if (!nextExpanded && document.fullscreenElement) {
        await document.exitFullscreen();
      }
    } catch {
      // Fallback edge-to-edge expanded view remains active even if native API is blocked
    }
  }, [isFullscreen]);

  const handlePageJumpSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseInt(pageInput, 10);
    if (!Number.isNaN(parsed)) {
      setCurrentPage(clamp(parsed, 1, totalPages));
    } else {
      setPageInput(String(currentPage));
    }
  };

  // Keyboard shortcuts (Zoom, Navigation, Undo/Redo, Escape)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        document.activeElement instanceof HTMLInputElement ||
        document.activeElement instanceof HTMLTextAreaElement
      ) {
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) {
          onRedoAnnotation(pageKey);
        } else {
          onUndoAnnotation(pageKey);
        }
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        onRedoAnnotation(pageKey);
        return;
      }
      if (e.key === 'Escape') {
        if (showClearConfirm) {
          setShowClearConfirm(false);
        } else if (showColorPanel) {
          setShowColorPanel(false);
        } else if (activeTool) {
          setActiveTool(null);
        } else if (isExpandedView && !document.fullscreenElement) {
          setIsExpandedView(false);
        }
        return;
      }
      if (e.key === '+' || e.key === '=') {
        e.preventDefault();
        handleZoomIn();
      } else if (e.key === '-' || e.key === '_') {
        e.preventDefault();
        handleZoomOut();
      } else if (e.key === '0') {
        e.preventDefault();
        handleResetZoom();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        handleNextPage();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        handlePrevPage();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    pageKey,
    onUndoAnnotation,
    onRedoAnnotation,
    showClearConfirm,
    showColorPanel,
    activeTool,
    isExpandedView,
    handleZoomIn,
    handleZoomOut,
    handleResetZoom,
    handleNextPage,
    handlePrevPage,
  ]);

  // Ctrl+Wheel / Trackpad pinch zoom
  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (e.ctrlKey || e.metaKey) {
      e.preventDefault();
      const delta = e.deltaY < 0 ? 0.15 : -0.15;
      setZoom((z) => clamp(Number((z + delta).toFixed(2)), MIN_ZOOM, MAX_ZOOM));
    }
  };

  // Drawing handlers anchored to SVG overlay over PDF canvas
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
        onCommitAnnotations(pageKey, filtered);
      }
    },
    [currentAnnotations, onCommitAnnotations, pageKey]
  );

  const handleSurfacePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!activeTool) return;
    if (showColorPanel) setShowColorPanel(false);
    e.currentTarget.setPointerCapture(e.pointerId);

    const pt = getNormalizedPoint(e.clientX, e.clientY);

    if (activeTool === 'eraser') {
      isDrawingRef.current = true;
      eraseAtPoint(pt);
      return;
    }

    isDrawingRef.current = true;
    const id = `pdf-ann-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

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

  const handleSurfacePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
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

  const handleSurfacePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    if (isDrawingRef.current && draftAnnotation) {
      onCommitAnnotations(pageKey, [...currentAnnotations, draftAnnotation]);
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

  // Export current page + annotations as PNG image without ever modifying original PDF
  const handleSaveAnnotatedPage = () => {
    const pdfCanvas = canvasRef.current;
    if (!pdfCanvas) return;

    const exportCanvas = document.createElement('canvas');
    exportCanvas.width = pdfCanvas.width;
    exportCanvas.height = pdfCanvas.height;
    const ctx = exportCanvas.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, exportCanvas.width, exportCanvas.height);
    ctx.drawImage(pdfCanvas, 0, 0);

    const w = exportCanvas.width;
    const h = exportCanvas.height;
    const scaleFactor = w / 1000;

    for (const ann of currentAnnotations) {
      ctx.save();
      ctx.strokeStyle = ann.color;
      ctx.lineWidth = ann.thickness * scaleFactor;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.globalAlpha = ann.type === 'highlight' ? 0.35 : 0.95;

      if ((ann.type === 'pen' || ann.type === 'highlight') && ann.points && ann.points.length > 0) {
        ctx.beginPath();
        ann.points.forEach((pt, idx) => {
          const px = pt.x * w;
          const py = pt.y * h;
          if (idx === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        });
        if (ann.points.length === 1) {
          ctx.lineTo(ann.points[0].x * w + 0.5, ann.points[0].y * h + 0.5);
        }
        ctx.stroke();
      } else if (ann.start && ann.end) {
        const x1 = ann.start.x * w;
        const y1 = ann.start.y * h;
        const x2 = ann.end.x * w;
        const y2 = ann.end.y * h;

        if (ann.type === 'circle') {
          ctx.beginPath();
          ctx.ellipse(
            (x1 + x2) / 2,
            (y1 + y2) / 2,
            Math.max(2, Math.abs(x2 - x1) / 2),
            Math.max(2, Math.abs(y2 - y1) / 2),
            0,
            0,
            Math.PI * 2
          );
          ctx.stroke();
        } else if (ann.type === 'rectangle') {
          ctx.strokeRect(
            Math.min(x1, x2),
            Math.min(y1, y2),
            Math.max(2, Math.abs(x2 - x1)),
            Math.max(2, Math.abs(y2 - y1))
          );
        } else if (ann.type === 'underline') {
          ctx.beginPath();
          ctx.moveTo(x1, y1);
          ctx.lineTo(x2, y1);
          ctx.stroke();
        }
      }
      ctx.restore();
    }

    const url = exportCanvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = url;
    a.download = `${book.id}-page-${currentPage}-annotated.png`;
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  const handleToggleTool = (tool: Exclude<DrawingTool, null>) => {
    setShowColorPanel(false);
    setActiveTool((prev) => (prev === tool ? null : tool));
  };

  return (
    <div
      ref={containerRef}
      dir="ltr"
      className="fixed inset-0 z-50 flex h-[100dvh] w-full flex-col overflow-hidden bg-[#141A17] text-[#FAF8F2] font-latin"
    >
      {/* Top Reader Toolbar (Hidden in Full-Screen mode to maximize canvas) */}
      {!isFullscreen && (
        <header className="z-30 flex flex-wrap items-center justify-between gap-2 border-b border-[#D4AF5A]/30 bg-[#064E3B] px-3 py-2 sm:px-5 shadow-md shrink-0">
          {/* Left: Back Home + Book Title */}
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <button
              type="button"
              onClick={onGoHome}
              className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-[#FAF8F2]/25 bg-[#FAF8F2]/10 px-3 text-xs sm:text-sm font-semibold text-[#FAF8F2] hover:bg-[#FAF8F2]/20 transition-colors whitespace-nowrap shrink-0"
            >
              <Home className="h-4 w-4" aria-hidden="true" />
              <span>Back</span>
            </button>

            <div className="flex items-center gap-2 min-w-0">
              <FileText className="hidden sm:block h-4 w-4 text-[#D4AF5A] shrink-0" aria-hidden="true" />
              <h1
                dir={book.direction}
                className={`truncate text-sm sm:text-base font-bold text-[#FAF8F2] max-w-[140px] sm:max-w-[260px] md:max-w-none ${
                  book.direction === 'rtl' ? 'font-urdu-ui' : ''
                }`}
                title={book.originalTitle}
              >
                {book.originalTitle}
              </h1>
            </div>

            {/* Quick Book Switcher (Desktop) */}
            {books.length > 1 && (
              <div className="hidden xl:flex items-center gap-1 rounded-lg border border-[#FAF8F2]/15 bg-[#053D2E] p-1">
                {books.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onSelectBook(item.id)}
                    className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                      item.id === book.id
                        ? 'bg-[#D4AF5A] text-[#1C2420] font-semibold'
                        : 'text-[#FAF8F2]/80 hover:text-[#FAF8F2] hover:bg-[#FAF8F2]/10'
                    }`}
                  >
                    {item.originalTitle}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Right: Zoom, Annotation Toggle, Reset, Full-Screen, Download */}
          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
            {/* Zoom Out (-), Current %, Zoom In (+) */}
            <div className="flex items-center rounded-lg border border-[#FAF8F2]/25 bg-[#053D2E] p-0.5">
              <button
                type="button"
                onClick={handleZoomOut}
                aria-label="Zoom Out"
                title="Zoom Out (-)"
                className="flex h-9 w-9 items-center justify-center rounded-md text-[#FAF8F2] hover:bg-[#FAF8F2]/15 active:bg-[#FAF8F2]/25 transition-colors cursor-pointer"
              >
                <ZoomOut className="h-4 w-4" aria-hidden="true" />
              </button>

              <span
                className="min-w-[46px] px-1 text-center text-xs sm:text-sm font-semibold text-[#D4AF5A] tabular-nums select-none"
                aria-live="polite"
              >
                {Math.round(zoom * 100)}%
              </span>

              <button
                type="button"
                onClick={handleZoomIn}
                aria-label="Zoom In"
                title="Zoom In (+)"
                className="flex h-9 w-9 items-center justify-center rounded-md text-[#FAF8F2] hover:bg-[#FAF8F2]/15 active:bg-[#FAF8F2]/25 transition-colors cursor-pointer"
              >
                <ZoomIn className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            {/* Reset Zoom */}
            <button
              type="button"
              onClick={handleResetZoom}
              aria-label="Reset Zoom"
              title="Reset Zoom (100%)"
              className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-[#FAF8F2]/25 bg-[#053D2E] px-2.5 sm:px-3 text-xs font-semibold text-[#FAF8F2] hover:bg-[#FAF8F2]/15 transition-colors whitespace-nowrap"
            >
              <RotateCcw className="h-3.5 w-3.5 text-[#D4AF5A]" aria-hidden="true" />
              <span className="hidden sm:inline">Reset Zoom</span>
            </button>

            {/* Toggle Annotation Tools */}
            <button
              type="button"
              onClick={() => {
                setToolbarOpen((p) => !p);
                setShowColorPanel(false);
              }}
              aria-label="Toggle Annotation Tools"
              title="Annotation & Highlight Tools"
              className={`inline-flex h-10 items-center gap-1.5 rounded-lg border px-2.5 sm:px-3 text-xs font-semibold transition-colors whitespace-nowrap ${
                activeTool || toolbarOpen
                  ? 'border-[#D4AF5A] bg-[#D4AF5A] text-[#1C2420]'
                  : 'border-[#FAF8F2]/25 bg-[#053D2E] text-[#FAF8F2] hover:bg-[#FAF8F2]/15'
              }`}
            >
              <PenTool className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden md:inline">Tools</span>
            </button>

            {/* Full-Screen Reading */}
            <button
              type="button"
              onClick={handleToggleFullscreen}
              aria-label="Full-Screen Reading"
              title="Full-Screen Reading"
              className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-[#FAF8F2]/25 bg-[#053D2E] px-2.5 sm:px-3 text-xs font-semibold text-[#FAF8F2] hover:bg-[#FAF8F2]/15 transition-colors whitespace-nowrap"
            >
              <Maximize2 className="h-4 w-4 text-[#D4AF5A]" aria-hidden="true" />
              <span className="hidden md:inline">Full Screen</span>
            </button>

            {/* Save Annotated Page PNG (only when annotations exist) */}
            {currentAnnotations.length > 0 && (
              <button
                type="button"
                onClick={handleSaveAnnotatedPage}
                title="Download current annotated page as PNG"
                className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-[#D4AF5A]/50 bg-[#053D2E] px-2.5 sm:px-3 text-xs font-semibold text-[#D4AF5A] hover:bg-[#FAF8F2]/15 transition-colors whitespace-nowrap"
              >
                <ImageDown className="h-4 w-4" aria-hidden="true" />
                <span className="hidden lg:inline">Save Annotated Page</span>
              </button>
            )}

            {/* Original Unmodified PDF Download Button */}
            <a
              href={book.pdfUrl}
              download={book.downloadFilename}
              className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-[#D4AF5A] px-3 sm:px-3.5 text-xs font-bold text-[#1C2420] hover:bg-[#E2C16E] transition-colors whitespace-nowrap shadow-xs"
              title={`Download ${book.originalTitle}`}
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              <span className="hidden sm:inline">Download PDF</span>
            </a>
          </div>
        </header>
      )}

      {/* Compact Floating Controls in Full-Screen Mode */}
      {isFullscreen && (
        <div className="fixed top-3 left-1/2 z-40 -translate-x-1/2 flex items-center gap-1.5 rounded-2xl border border-[#D4AF5A]/45 bg-[#064E3B]/92 px-2.5 py-1.5 shadow-2xl backdrop-blur-md">
          <button
            type="button"
            onClick={handlePrevPage}
            disabled={currentPage <= 1}
            aria-label="Previous Page"
            className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#053D2E] text-[#FAF8F2] hover:bg-[#047857] disabled:opacity-35"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <span className="px-1.5 text-xs font-bold text-[#FAF8F2] tabular-nums whitespace-nowrap">
            {currentPage} / {totalPages}
          </span>
          <button
            type="button"
            onClick={handleNextPage}
            disabled={currentPage >= totalPages}
            aria-label="Next Page"
            className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#053D2E] text-[#FAF8F2] hover:bg-[#047857] disabled:opacity-35"
          >
            <ChevronRight className="h-4 w-4" />
          </button>

          <div className="mx-0.5 h-5 w-px bg-[#FAF8F2]/20" />

          <button
            type="button"
            onClick={handleZoomOut}
            aria-label="Zoom Out"
            className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#053D2E] text-[#FAF8F2] hover:bg-[#FAF8F2]/15"
          >
            <ZoomOut className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={handleResetZoom}
            title="Reset Zoom"
            className="px-1 text-xs font-semibold text-[#D4AF5A] tabular-nums"
          >
            {Math.round(zoom * 100)}%
          </button>
          <button
            type="button"
            onClick={handleZoomIn}
            aria-label="Zoom In"
            className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#053D2E] text-[#FAF8F2] hover:bg-[#FAF8F2]/15"
          >
            <ZoomIn className="h-3.5 w-3.5" />
          </button>

          <div className="mx-0.5 h-5 w-px bg-[#FAF8F2]/20" />

          <button
            type="button"
            onClick={handleToggleFullscreen}
            aria-label="Exit Full Screen"
            className="inline-flex h-8 items-center gap-1 rounded-lg bg-[#D4AF5A] px-2.5 text-xs font-bold text-[#1C2420] hover:bg-[#E2C16E] whitespace-nowrap"
          >
            <Minimize2 className="h-3.5 w-3.5" />
            <span>Exit Full Screen</span>
          </button>
        </div>
      )}

      {/* Center Scrollable PDF Page Canvas Stage */}
      <div
        ref={stageRef}
        onWheel={handleWheel}
        className={`relative flex-1 overflow-auto bg-[#141A17] ${
          activeTool ? 'touch-none' : ''
        }`}
      >
        {isLoadingDoc ? (
          <div className="flex h-full min-h-[300px] flex-col items-center justify-center gap-3 p-6 text-center">
            <Loader2 className="h-8 w-8 animate-spin text-[#D4AF5A]" aria-hidden="true" />
            <p className="text-sm font-medium text-[#FAF8F2]/90">Loading PDF book...</p>
          </div>
        ) : loadError ? (
          <div className="flex h-full min-h-[300px] items-center justify-center p-6">
            <div className="max-w-md rounded-2xl border border-[#D4AF5A]/35 bg-[#1F2823] p-6 text-center shadow-xl">
              <FileText className="mx-auto h-10 w-10 text-[#D4AF5A]" aria-hidden="true" />
              <h2 className="mt-3 text-base font-bold text-[#FAF8F2]">{book.originalTitle}</h2>
              <p className="mt-2 text-sm text-[#FAF8F2]/80">{loadError}</p>
              <a
                href={book.pdfUrl}
                download={book.downloadFilename}
                className="mt-5 inline-flex items-center gap-2 rounded-xl bg-[#D4AF5A] px-5 py-2.5 text-sm font-bold text-[#1C2420] hover:bg-[#E2C16E]"
              >
                <Download className="h-4 w-4" aria-hidden="true" />
                <span>Download Original PDF</span>
              </a>
            </div>
          </div>
        ) : (
          <div
            className={`flex min-h-full min-w-full ${
              isFullscreen ? 'p-0.5 sm:p-1' : 'p-1 sm:p-3'
            }`}
          >
            <div
              onPointerDown={handleSurfacePointerDown}
              onPointerMove={handleSurfacePointerMove}
              onPointerUp={handleSurfacePointerUp}
              onPointerCancel={handleSurfacePointerUp}
              className={`m-auto relative rounded-sm bg-[#FFFFFF] shadow-2xl ring-1 ring-[#D4AF5A]/25 ${
                activeTool === 'eraser'
                  ? 'cursor-cell touch-none select-none'
                  : activeTool
                  ? 'cursor-crosshair touch-none select-none'
                  : ''
              }`}
            >
              <canvas
                ref={canvasRef}
                aria-label={`${book.originalTitle} — Page ${currentPage} of ${totalPages}`}
                className="block rounded-sm pointer-events-none"
              />

              {/* Pixel-Locked SVG Annotation Layer Over PDF Canvas */}
              <svg
                ref={svgRef}
                viewBox={`0 0 1000 ${svgViewBoxHeight}`}
                preserveAspectRatio="none"
                className="pointer-events-none absolute inset-0 z-10 h-full w-full"
              >
                {currentAnnotations.map(renderAnnotationSvg)}
                {draftAnnotation && renderAnnotationSvg(draftAnnotation)}
              </svg>

              {isRenderingPage && (
                <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center bg-black/10">
                  <div className="rounded-lg bg-[#064E3B]/90 p-2 shadow-md">
                    <Loader2 className="h-5 w-5 animate-spin text-[#D4AF5A]" aria-hidden="true" />
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Active Tool Hint Pill */}
        {activeTool && !isLoadingDoc && !loadError && (
          <div className="fixed bottom-14 left-3 z-30 flex items-center gap-2 rounded-lg border border-[#D4AF5A]/45 bg-[#064E3B]/95 px-2.5 py-1 text-[11px] text-[#FAF8F2] shadow-lg">
            <span>Drawing mode active</span>
            <button
              type="button"
              onClick={() => setActiveTool(null)}
              className="rounded bg-[#D4AF5A] px-1.5 py-0.5 text-[10px] font-bold text-[#1C2420]"
            >
              Done
            </button>
          </div>
        )}
      </div>

      {/* Collapsible 10-Tool Annotation Toolbar */}
      <AnnotationToolbar
        toolbarOpen={toolbarOpen}
        onToggleToolbar={() => {
          setToolbarOpen((p) => !p);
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
        onUndo={() => onUndoAnnotation(pageKey)}
        onRedo={() => onRedoAnnotation(pageKey)}
        onRequestClearAll={() => {
          setShowColorPanel(false);
          if (currentAnnotations.length > 0) setShowClearConfirm(true);
        }}
        side="right"
      />

      {/* Bottom Page Navigation Bar (Hidden in Full-Screen mode to maximize screen space) */}
      {!isFullscreen && (
        <footer className="z-30 flex items-center justify-between gap-2 border-t border-[#D4AF5A]/30 bg-[#064E3B] px-3 py-2 sm:px-6 shadow-md shrink-0">
          <button
            type="button"
            onClick={handlePrevPage}
            disabled={currentPage <= 1 || isLoadingDoc}
            className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-[#FAF8F2]/25 bg-[#053D2E] px-3.5 sm:px-4 text-xs sm:text-sm font-semibold text-[#FAF8F2] hover:bg-[#047857] disabled:opacity-40 disabled:pointer-events-none transition-colors whitespace-nowrap"
          >
            <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            <span>Previous Page</span>
          </button>

          {/* Current Page Number & Direct Jump */}
          <form
            onSubmit={handlePageJumpSubmit}
            className="flex items-center gap-2 text-xs sm:text-sm font-medium text-[#FAF8F2]"
          >
            <span className="text-[#FAF8F2]/80 hidden xs:inline">Page</span>
            <input
              type="number"
              min={1}
              max={totalPages}
              value={pageInput}
              onChange={(e) => setPageInput(e.target.value)}
              onBlur={handlePageJumpSubmit}
              aria-label="Current Page Number"
              className="h-9 w-14 rounded-lg border border-[#D4AF5A]/45 bg-[#053D2E] px-2 text-center text-sm font-bold text-[#FAF8F2] tabular-nums focus:border-[#D4AF5A] focus:outline-none"
            />
            <span className="text-[#D4AF5A] font-semibold tabular-nums whitespace-nowrap">
              of {totalPages}
            </span>
          </form>

          <button
            type="button"
            onClick={handleNextPage}
            disabled={currentPage >= totalPages || isLoadingDoc}
            className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-[#D4AF5A]/50 bg-[#B58E3C] px-3.5 sm:px-4 text-xs sm:text-sm font-bold text-[#1C2420] hover:bg-[#C9A44C] disabled:opacity-40 disabled:pointer-events-none transition-colors whitespace-nowrap"
          >
            <span>Next Page</span>
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </footer>
      )}

      {/* Clear All Confirmation Modal */}
      {showClearConfirm && (
        <div
          dir="rtl"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-sm rounded-2xl border border-[#B58E3C]/40 bg-[#FAF8F2] p-6 text-[#1C2420] shadow-2xl">
            <h3 className="text-lg font-bold text-[#064E3B]">تمام نشانات صاف کریں؟</h3>
            <p className="mt-2 text-sm leading-relaxed text-[#4A5550]">
              کیا آپ واقعی اس پی ڈی ایف صفحہ نمبر {currentPage} پر بنائے گئے تمام نشانات صاف کرنا چاہتے ہیں؟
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
                onClick={() => {
                  onClearAnnotations(pageKey);
                  setShowClearConfirm(false);
                }}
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
