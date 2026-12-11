import React, { useCallback, useEffect, useState } from 'react';
import { EducationalPageView } from './components/EducationalPageView';
import { Header } from './components/Header';
import { Homepage } from './components/Homepage';
import { PageManager } from './components/PageManager';
import { PdfBookReader } from './components/PdfBookReader';
import { SurahReaderView } from './components/SurahReaderView';
import { TakhtiViewer } from './components/TakhtiViewer';
import { DEFAULT_TAKHTIS } from './data/defaultTakhtis';
import {
  DEFAULT_EDUCATIONAL_PAGES,
  DEFAULT_QA_ITEMS,
  VERIFIED_SURAHS,
} from './data/educationalPages';
import { PDF_BOOKS } from './data/pdfBooks';
import {
  AnnotationHistoryState,
  AnnotationItem,
  AppView,
  EducationalPageData,
  QAItem,
  TakhtiPage,
  TakhtiQuestion,
} from './types/qaida';
import {
  deleteCustomImage,
  loadAllCustomImages,
  loadAnnotationHistory,
  loadCompletedTakhtiIds,
  loadCustomTakhtiQuestions,
  loadEduAnnotationHistory,
  loadEducationalPages,
  loadLastVisitedTakhtiOrder,
  loadPdfAnnotationHistory,
  loadQAItems,
  loadTakhtis,
  saveAnnotationHistory,
  saveCompletedTakhtiIds,
  saveCustomImage,
  saveCustomTakhtiQuestions,
  saveEduAnnotationHistory,
  saveEducationalPages,
  saveLastVisitedTakhtiOrder,
  savePdfAnnotationHistory,
  saveQAItems,
  saveTakhtis,
} from './utils/storage';

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

function parseViewFromLocation(): AppView {
  if (typeof window === 'undefined') return { kind: 'home' };
  const rawHash = window.location.hash.replace(/^#/, '').trim();
  const rawPath = window.location.pathname.replace(/^\/+|\/+$/g, '').trim();
  const route = rawHash || rawPath;
  if (!route || route === 'home') return { kind: 'home' };

  const takhtiMatch = route.match(/^takhti[-/](\d+)$/i);
  if (takhtiMatch) {
    const order = parseInt(takhtiMatch[1], 10);
    if (order >= 1 && order <= 30) {
      return { kind: 'takhti', takhtiOrder: order };
    }
  }

  const eduMatch = route.match(/^edu[-/](\d+)$/i);
  if (eduMatch) {
    const pageNumber = parseInt(eduMatch[1], 10);
    if (pageNumber >= 31 && pageNumber <= 36) {
      return { kind: 'educational', pageNumber };
    }
  }

  if (route === 'manage') {
    return { kind: 'manage' };
  }

  const pdfMatch = route.match(/^pdf[-/](.+)$/i);
  if (pdfMatch) {
    const foundBook = PDF_BOOKS.find((b) => b.id === pdfMatch[1]);
    if (foundBook) {
      return { kind: 'pdf', bookId: foundBook.id };
    }
  }

  const foundSurah = VERIFIED_SURAHS.find((s) => s.id === route);
  if (foundSurah) {
    return { kind: 'surah', surahId: foundSurah.id };
  }

  return { kind: 'home' };
}

export default function App() {
  const [view, setView] = useState<AppView>(() => parseViewFromLocation());
  const [takhtis, setTakhtis] = useState<TakhtiPage[]>(() => loadTakhtis());
  const [customImages, setCustomImages] = useState<Record<string, string>>({});
  const [historyByTakhtiId, setHistoryByTakhtiId] = useState<
    Record<string, AnnotationHistoryState>
  >(() => loadAnnotationHistory());
  const [historyByEduPageId, setHistoryByEduPageId] = useState<
    Record<string, AnnotationHistoryState>
  >(() => loadEduAnnotationHistory());
  const [historyByPdfPageKey, setHistoryByPdfPageKey] = useState<
    Record<string, AnnotationHistoryState>
  >(() => loadPdfAnnotationHistory());
  const [customTakhtiQuestions, setCustomTakhtiQuestions] = useState<
    Record<number, TakhtiQuestion[]>
  >(() => loadCustomTakhtiQuestions());
  const [completedIds, setCompletedIds] = useState<string[]>(() => loadCompletedTakhtiIds());
  const [lastVisitedOrder, setLastVisitedOrder] = useState<number>(() =>
    loadLastVisitedTakhtiOrder()
  );
  const [educationalPages, setEducationalPages] = useState<EducationalPageData[]>(() =>
    loadEducationalPages()
  );
  const [qaItems, setQaItems] = useState<QAItem[]>(() => loadQAItems());

  useEffect(() => {
    loadAllCustomImages().then((imgs) => {
      setCustomImages(imgs);
    });
  }, []);

  // Sync browser history / hash navigation (Back/Forward & deep-link refreshes on Netlify)
  useEffect(() => {
    const syncFromLocation = () => {
      setView(parseViewFromLocation());
    };
    window.addEventListener('hashchange', syncFromLocation);
    window.addEventListener('popstate', syncFromLocation);
    return () => {
      window.removeEventListener('hashchange', syncFromLocation);
      window.removeEventListener('popstate', syncFromLocation);
    };
  }, []);

  // Update SEO document title and clean URL hash per active view
  useEffect(() => {
    if (view.kind === 'home') {
      document.title =
        'Noorani Qaida Online | نورانی قاعدہ اکیڈمی — Urdu & Arabic Letters Learning';
      if ((window.location.hash && window.location.hash !== '#home') || window.location.pathname !== '/') {
        window.history.replaceState(null, '', '/#home');
      }
    } else if (view.kind === 'takhti') {
      const current = takhtis.find((t) => t.order === view.takhtiOrder);
      document.title = current
        ? `تختی نمبر ${current.order}: ${current.title} | Noorani Qaida Online`
        : `تختی نمبر ${view.takhtiOrder} | Noorani Qaida Online`;
      window.history.replaceState(null, '', `/#takhti-${view.takhtiOrder}`);
    } else if (view.kind === 'educational') {
      const page = educationalPages.find((p) => p.pageNumber === view.pageNumber);
      document.title = page
        ? `${page.title} | نورانی قاعدہ اکیڈمی`
        : `تعلیمی صفحہ ${view.pageNumber} | نورانی قاعدہ اکیڈمی`;
      window.history.replaceState(null, '', `/#edu-${view.pageNumber}`);
    } else if (view.kind === 'surah') {
      document.title = `قرآنی سورتیں | نورانی قاعدہ اکیڈمی`;
      window.history.replaceState(null, '', `/#${view.surahId}`);
    } else if (view.kind === 'pdf') {
      const book = PDF_BOOKS.find((b) => b.id === view.bookId);
      document.title = book
        ? `${book.originalTitle} | Noorani Qaida Online`
        : `PDF Book Reader | Noorani Qaida Online`;
      window.history.replaceState(null, '', `/#pdf-${view.bookId}`);
    } else if (view.kind === 'manage') {
      document.title = `ترتیب و انتظام | نورانی قاعدہ اکیڈمی`;
      window.history.replaceState(null, '', '/#manage');
    }
  }, [view, takhtis, educationalPages]);

  const handleNavigate = useCallback((nextView: AppView) => {
    setView(nextView);
    if (nextView.kind === 'takhti') {
      setLastVisitedOrder(nextView.takhtiOrder);
      saveLastVisitedTakhtiOrder(nextView.takhtiOrder);
    }
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, []);

  const handleScrollToSection = useCallback((sectionId: string) => {
    const el = document.getElementById(sectionId);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth' });
    }
  }, []);

  const handleToggleComplete = useCallback((takhtiId: string) => {
    setCompletedIds((prev) => {
      const next = prev.includes(takhtiId)
        ? prev.filter((id) => id !== takhtiId)
        : [...prev, takhtiId];
      saveCompletedTakhtiIds(next);
      return next;
    });
  }, []);

  const handleResetProgress = useCallback(() => {
    setCompletedIds([]);
    saveCompletedTakhtiIds([]);
    setLastVisitedOrder(1);
    saveLastVisitedTakhtiOrder(1);
  }, []);

  const handleCommitAnnotations = useCallback(
    (takhtiId: string, nextItems: AnnotationItem[]) => {
      setHistoryByTakhtiId((prev) => {
        const cur = prev[takhtiId] || { past: [], present: [], future: [] };
        const nextState: AnnotationHistoryState = {
          past: [...cur.past, cur.present],
          present: nextItems,
          future: [],
        };
        const updated = { ...prev, [takhtiId]: nextState };
        saveAnnotationHistory(updated);
        return updated;
      });
    },
    []
  );

  const handleUndoAnnotation = useCallback((takhtiId: string) => {
    setHistoryByTakhtiId((prev) => {
      const cur = prev[takhtiId];
      if (!cur || cur.past.length === 0) return prev;
      const previous = cur.past[cur.past.length - 1];
      const newPast = cur.past.slice(0, -1);
      const nextState: AnnotationHistoryState = {
        past: newPast,
        present: previous,
        future: [cur.present, ...cur.future],
      };
      const updated = { ...prev, [takhtiId]: nextState };
      saveAnnotationHistory(updated);
      return updated;
    });
  }, []);

  const handleRedoAnnotation = useCallback((takhtiId: string) => {
    setHistoryByTakhtiId((prev) => {
      const cur = prev[takhtiId];
      if (!cur || cur.future.length === 0) return prev;
      const nextPresent = cur.future[0];
      const newFuture = cur.future.slice(1);
      const nextState: AnnotationHistoryState = {
        past: [...cur.past, cur.present],
        present: nextPresent,
        future: newFuture,
      };
      const updated = { ...prev, [takhtiId]: nextState };
      saveAnnotationHistory(updated);
      return updated;
    });
  }, []);

  const handleClearAnnotations = useCallback((takhtiId: string) => {
    setHistoryByTakhtiId((prev) => {
      const cur = prev[takhtiId] || { past: [], present: [], future: [] };
      if (cur.present.length === 0) return prev;
      const nextState: AnnotationHistoryState = {
        past: [...cur.past, cur.present],
        present: [],
        future: [],
      };
      const updated = { ...prev, [takhtiId]: nextState };
      saveAnnotationHistory(updated);
      return updated;
    });
  }, []);

  // Educational page annotation handlers
  const handleCommitEduAnnotations = useCallback(
    (pageId: string, nextItems: AnnotationItem[]) => {
      setHistoryByEduPageId((prev) => {
        const cur = prev[pageId] || { past: [], present: [], future: [] };
        const nextState: AnnotationHistoryState = {
          past: [...cur.past, cur.present],
          present: nextItems,
          future: [],
        };
        const updated = { ...prev, [pageId]: nextState };
        saveEduAnnotationHistory(updated);
        return updated;
      });
    },
    []
  );

  const handleUndoEduAnnotation = useCallback((pageId: string) => {
    setHistoryByEduPageId((prev) => {
      const cur = prev[pageId];
      if (!cur || cur.past.length === 0) return prev;
      const previous = cur.past[cur.past.length - 1];
      const nextState: AnnotationHistoryState = {
        past: cur.past.slice(0, -1),
        present: previous,
        future: [cur.present, ...cur.future],
      };
      const updated = { ...prev, [pageId]: nextState };
      saveEduAnnotationHistory(updated);
      return updated;
    });
  }, []);

  const handleRedoEduAnnotation = useCallback((pageId: string) => {
    setHistoryByEduPageId((prev) => {
      const cur = prev[pageId];
      if (!cur || cur.future.length === 0) return prev;
      const nextState: AnnotationHistoryState = {
        past: [...cur.past, cur.present],
        present: cur.future[0],
        future: cur.future.slice(1),
      };
      const updated = { ...prev, [pageId]: nextState };
      saveEduAnnotationHistory(updated);
      return updated;
    });
  }, []);

  const handleClearEduAnnotations = useCallback((pageId: string) => {
    setHistoryByEduPageId((prev) => {
      const cur = prev[pageId] || { past: [], present: [], future: [] };
      if (cur.present.length === 0) return prev;
      const nextState: AnnotationHistoryState = {
        past: [...cur.past, cur.present],
        present: [],
        future: [],
      };
      const updated = { ...prev, [pageId]: nextState };
      saveEduAnnotationHistory(updated);
      return updated;
    });
  }, []);

  // PDF book page annotation handlers
  const handleCommitPdfAnnotations = useCallback(
    (pageKey: string, nextItems: AnnotationItem[]) => {
      setHistoryByPdfPageKey((prev) => {
        const cur = prev[pageKey] || { past: [], present: [], future: [] };
        const nextState: AnnotationHistoryState = {
          past: [...cur.past, cur.present],
          present: nextItems,
          future: [],
        };
        const updated = { ...prev, [pageKey]: nextState };
        savePdfAnnotationHistory(updated);
        return updated;
      });
    },
    []
  );

  const handleUndoPdfAnnotation = useCallback((pageKey: string) => {
    setHistoryByPdfPageKey((prev) => {
      const cur = prev[pageKey];
      if (!cur || cur.past.length === 0) return prev;
      const nextState: AnnotationHistoryState = {
        past: cur.past.slice(0, -1),
        present: cur.past[cur.past.length - 1],
        future: [cur.present, ...cur.future],
      };
      const updated = { ...prev, [pageKey]: nextState };
      savePdfAnnotationHistory(updated);
      return updated;
    });
  }, []);

  const handleRedoPdfAnnotation = useCallback((pageKey: string) => {
    setHistoryByPdfPageKey((prev) => {
      const cur = prev[pageKey];
      if (!cur || cur.future.length === 0) return prev;
      const nextState: AnnotationHistoryState = {
        past: [...cur.past, cur.present],
        present: cur.future[0],
        future: cur.future.slice(1),
      };
      const updated = { ...prev, [pageKey]: nextState };
      savePdfAnnotationHistory(updated);
      return updated;
    });
  }, []);

  const handleClearPdfAnnotations = useCallback((pageKey: string) => {
    setHistoryByPdfPageKey((prev) => {
      const cur = prev[pageKey] || { past: [], present: [], future: [] };
      if (cur.present.length === 0) return prev;
      const nextState: AnnotationHistoryState = {
        past: [...cur.past, cur.present],
        present: [],
        future: [],
      };
      const updated = { ...prev, [pageKey]: nextState };
      savePdfAnnotationHistory(updated);
      return updated;
    });
  }, []);

  // Custom Takhti question builder handlers
  const handleAddCustomQuestion = useCallback(
    (takhtiOrder: number, question: TakhtiQuestion) => {
      setCustomTakhtiQuestions((prev) => {
        const existing = prev[takhtiOrder] || [];
        const updated = { ...prev, [takhtiOrder]: [...existing, question] };
        saveCustomTakhtiQuestions(updated);
        return updated;
      });
    },
    []
  );

  const handleDeleteCustomQuestion = useCallback((takhtiOrder: number, questionId: string) => {
    setCustomTakhtiQuestions((prev) => {
      const existing = prev[takhtiOrder] || [];
      const updated = {
        ...prev,
        [takhtiOrder]: existing.filter((q) => q.id !== questionId),
      };
      saveCustomTakhtiQuestions(updated);
      return updated;
    });
  }, []);

  const handleUpdateTakhtiMeta = useCallback(
    (
      takhtiId: string,
      patch: Partial<
        Pick<TakhtiPage, 'title' | 'subtitle' | 'category' | 'categoryLabel' | 'keywords'>
      >
    ) => {
      setTakhtis((prev) => {
        const next = prev.map((t) => (t.id === takhtiId ? { ...t, ...patch } : t));
        saveTakhtis(next);
        return next;
      });
    },
    []
  );

  const handleReorderTakhti = useCallback((index: number, direction: 'up' | 'down') => {
    setTakhtis((prev) => {
      const targetIndex = direction === 'up' ? index - 1 : index + 1;
      if (targetIndex < 0 || targetIndex >= prev.length) return prev;
      const copy = [...prev];
      const temp = copy[index];
      copy[index] = copy[targetIndex];
      copy[targetIndex] = temp;
      const renumbered = copy.map((item, idx) => ({ ...item, order: idx + 1 }));
      saveTakhtis(renumbered);
      return renumbered;
    });
  }, []);

  const handleUploadTakhtiImage = useCallback(async (takhtiId: string, file: File) => {
    const dataUrl = await readFileAsDataUrl(file);
    await saveCustomImage(takhtiId, dataUrl);
    setCustomImages((prev) => ({ ...prev, [takhtiId]: dataUrl }));
    setTakhtis((prev) => {
      const next = prev.map((t) =>
        t.id === takhtiId ? { ...t, hasCustomImage: true, isImageDeleted: false } : t
      );
      saveTakhtis(next);
      return next;
    });
  }, []);

  const handleBatchUploadImages = useCallback(
    async (files: File[], startSlotOrder: number): Promise<number> => {
      const sorted = files
        .slice()
        .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
      const startIndex = Math.max(0, startSlotOrder - 1);
      const updates: Record<string, string> = {};
      const affectedIds = new Set<string>();

      for (let i = 0; i < sorted.length; i++) {
        const targetSlot = takhtis[startIndex + i];
        if (!targetSlot) break;
        const dataUrl = await readFileAsDataUrl(sorted[i]);
        await saveCustomImage(targetSlot.id, dataUrl);
        updates[targetSlot.id] = dataUrl;
        affectedIds.add(targetSlot.id);
      }

      if (affectedIds.size > 0) {
        setCustomImages((prev) => ({ ...prev, ...updates }));
        setTakhtis((prev) => {
          const next = prev.map((t) =>
            affectedIds.has(t.id) ? { ...t, hasCustomImage: true, isImageDeleted: false } : t
          );
          saveTakhtis(next);
          return next;
        });
      }
      return affectedIds.size;
    },
    [takhtis]
  );

  const handleDeleteTakhtiImage = useCallback(async (takhtiId: string) => {
    await deleteCustomImage(takhtiId);
    setCustomImages((prev) => {
      const copy = { ...prev };
      delete copy[takhtiId];
      return copy;
    });
    setTakhtis((prev) => {
      const next = prev.map((t) =>
        t.id === takhtiId ? { ...t, hasCustomImage: false, isImageDeleted: true } : t
      );
      saveTakhtis(next);
      return next;
    });
  }, []);

  const handleRestoreOriginalImage = useCallback(async (takhtiId: string) => {
    await deleteCustomImage(takhtiId);
    setCustomImages((prev) => {
      const copy = { ...prev };
      delete copy[takhtiId];
      return copy;
    });
    setTakhtis((prev) => {
      const next = prev.map((t) =>
        t.id === takhtiId ? { ...t, hasCustomImage: false, isImageDeleted: false } : t
      );
      saveTakhtis(next);
      return next;
    });
  }, []);

  const handleUpdateEducationalPage = useCallback((updated: EducationalPageData) => {
    setEducationalPages((prev) => {
      const next = prev.map((p) => (p.pageNumber === updated.pageNumber ? updated : p));
      saveEducationalPages(next);
      return next;
    });
  }, []);

  const handleResetEducationalPages = useCallback(() => {
    setEducationalPages(DEFAULT_EDUCATIONAL_PAGES);
    saveEducationalPages(DEFAULT_EDUCATIONAL_PAGES);
  }, []);

  const handleUpdateQAItems = useCallback((items: QAItem[]) => {
    setQaItems(items);
    saveQAItems(items);
  }, []);

  const handleResetQAItems = useCallback(() => {
    setQaItems(DEFAULT_QA_ITEMS);
    saveQAItems(DEFAULT_QA_ITEMS);
  }, []);

  const handleExportBackup = useCallback(() => {
    const payload = {
      version: 3,
      exportedAt: new Date().toISOString(),
      takhtis,
      historyByTakhtiId,
      historyByEduPageId,
      historyByPdfPageKey,
      customTakhtiQuestions,
      completedIds,
      lastVisitedOrder,
      educationalPages,
      qaItems,
      customImages,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `noorani-qaida-backup-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }, [
    takhtis,
    historyByTakhtiId,
    historyByEduPageId,
    historyByPdfPageKey,
    customTakhtiQuestions,
    completedIds,
    lastVisitedOrder,
    educationalPages,
    qaItems,
    customImages,
  ]);

  const handleImportBackup = useCallback(async (file: File) => {
    const text = await file.text();
    const parsed = JSON.parse(text);
    if (!parsed || !Array.isArray(parsed.takhtis)) {
      throw new Error('Invalid backup file');
    }
    const normalizedTakhtis: TakhtiPage[] = parsed.takhtis.map((t: TakhtiPage, idx: number) => ({
      ...t,
      order: idx + 1,
    }));
    setTakhtis(normalizedTakhtis);
    saveTakhtis(normalizedTakhtis);

    if (parsed.historyByTakhtiId && typeof parsed.historyByTakhtiId === 'object') {
      setHistoryByTakhtiId(parsed.historyByTakhtiId);
      saveAnnotationHistory(parsed.historyByTakhtiId);
    } else if (parsed.annotationsByTakhtiId && typeof parsed.annotationsByTakhtiId === 'object') {
      const migrated: Record<string, AnnotationHistoryState> = {};
      for (const [id, items] of Object.entries(parsed.annotationsByTakhtiId)) {
        if (Array.isArray(items)) {
          migrated[id] = { past: [], present: items as AnnotationItem[], future: [] };
        }
      }
      setHistoryByTakhtiId(migrated);
      saveAnnotationHistory(migrated);
    }

    if (parsed.historyByEduPageId && typeof parsed.historyByEduPageId === 'object') {
      setHistoryByEduPageId(parsed.historyByEduPageId);
      saveEduAnnotationHistory(parsed.historyByEduPageId);
    }
    if (parsed.historyByPdfPageKey && typeof parsed.historyByPdfPageKey === 'object') {
      setHistoryByPdfPageKey(parsed.historyByPdfPageKey);
      savePdfAnnotationHistory(parsed.historyByPdfPageKey);
    }
    if (parsed.customTakhtiQuestions && typeof parsed.customTakhtiQuestions === 'object') {
      setCustomTakhtiQuestions(parsed.customTakhtiQuestions);
      saveCustomTakhtiQuestions(parsed.customTakhtiQuestions);
    }

    if (Array.isArray(parsed.completedIds)) {
      setCompletedIds(parsed.completedIds);
      saveCompletedTakhtiIds(parsed.completedIds);
    }
    if (typeof parsed.lastVisitedOrder === 'number') {
      setLastVisitedOrder(parsed.lastVisitedOrder);
      saveLastVisitedTakhtiOrder(parsed.lastVisitedOrder);
    }
    if (Array.isArray(parsed.educationalPages) && parsed.educationalPages.length === 6) {
      setEducationalPages(parsed.educationalPages);
      saveEducationalPages(parsed.educationalPages);
    }
    if (Array.isArray(parsed.qaItems) && parsed.qaItems.length > 0) {
      setQaItems(parsed.qaItems);
      saveQAItems(parsed.qaItems);
    }
    if (parsed.customImages && typeof parsed.customImages === 'object') {
      for (const [id, dataUrl] of Object.entries(parsed.customImages)) {
        if (typeof dataUrl === 'string') {
          await saveCustomImage(id, dataUrl);
        }
      }
      setCustomImages(parsed.customImages);
    }
  }, []);

  const handleResetAllOrderAndTitles = useCallback(async () => {
    for (const t of takhtis) {
      await deleteCustomImage(t.id);
    }
    setCustomImages({});
    setTakhtis(DEFAULT_TAKHTIS);
    saveTakhtis(DEFAULT_TAKHTIS);
  }, [takhtis]);

  if (view.kind === 'takhti') {
    return (
      <TakhtiViewer
        takhtis={takhtis}
        currentOrder={view.takhtiOrder}
        customImages={customImages}
        historyByTakhtiId={historyByTakhtiId}
        completedIds={completedIds}
        customQuestionsByOrder={customTakhtiQuestions}
        onGoHome={() => handleNavigate({ kind: 'home' })}
        onSelectOrder={(order) => handleNavigate({ kind: 'takhti', takhtiOrder: order })}
        onToggleComplete={handleToggleComplete}
        onCommitAnnotations={handleCommitAnnotations}
        onUndoAnnotation={handleUndoAnnotation}
        onRedoAnnotation={handleRedoAnnotation}
        onClearAnnotations={handleClearAnnotations}
        onAddCustomQuestion={handleAddCustomQuestion}
        onDeleteCustomQuestion={handleDeleteCustomQuestion}
        onOpenManage={() => handleNavigate({ kind: 'manage' })}
      />
    );
  }

  if (view.kind === 'educational') {
    return (
      <EducationalPageView
        pages={educationalPages}
        currentPageNumber={view.pageNumber}
        historyByEduPageId={historyByEduPageId}
        onGoHome={() => handleNavigate({ kind: 'home' })}
        onSelectPage={(pageNumber) => handleNavigate({ kind: 'educational', pageNumber })}
        onUpdatePage={handleUpdateEducationalPage}
        onResetPages={handleResetEducationalPages}
        onCommitAnnotations={handleCommitEduAnnotations}
        onUndoAnnotation={handleUndoEduAnnotation}
        onRedoAnnotation={handleRedoEduAnnotation}
        onClearAnnotations={handleClearEduAnnotations}
      />
    );
  }

  if (view.kind === 'surah') {
    return (
      <SurahReaderView
        surahId={view.surahId}
        onGoHome={() => handleNavigate({ kind: 'home' })}
        onSelectSurah={(surahId) => handleNavigate({ kind: 'surah', surahId })}
      />
    );
  }

  if (view.kind === 'pdf') {
    return (
      <PdfBookReader
        books={PDF_BOOKS}
        activeBookId={view.bookId}
        historyByPdfPageKey={historyByPdfPageKey}
        onSelectBook={(bookId) => handleNavigate({ kind: 'pdf', bookId })}
        onGoHome={() => handleNavigate({ kind: 'home' })}
        onCommitAnnotations={handleCommitPdfAnnotations}
        onUndoAnnotation={handleUndoPdfAnnotation}
        onRedoAnnotation={handleRedoPdfAnnotation}
        onClearAnnotations={handleClearPdfAnnotations}
      />
    );
  }

  if (view.kind === 'manage') {
    return (
      <PageManager
        takhtis={takhtis}
        customImages={customImages}
        onGoHome={() => handleNavigate({ kind: 'home' })}
        onOpenTakhti={(order) => handleNavigate({ kind: 'takhti', takhtiOrder: order })}
        onUpdateTakhtiMeta={handleUpdateTakhtiMeta}
        onReorderTakhti={handleReorderTakhti}
        onUploadTakhtiImage={handleUploadTakhtiImage}
        onBatchUploadImages={handleBatchUploadImages}
        onDeleteTakhtiImage={handleDeleteTakhtiImage}
        onRestoreOriginalImage={handleRestoreOriginalImage}
        onExportBackup={handleExportBackup}
        onImportBackup={handleImportBackup}
        onResetAllOrderAndTitles={handleResetAllOrderAndTitles}
      />
    );
  }

  return (
    <div className="min-h-screen flex flex-col">
      <Header
        currentView={view}
        lastVisitedOrder={lastVisitedOrder}
        onNavigate={handleNavigate}
        onScrollToSection={handleScrollToSection}
      />
      <Homepage
        takhtis={takhtis}
        completedIds={completedIds}
        lastVisitedOrder={lastVisitedOrder}
        educationalPages={educationalPages}
        qaItems={qaItems}
        onNavigate={handleNavigate}
        onResetProgress={handleResetProgress}
        onUpdateQAItems={handleUpdateQAItems}
        onResetQAItems={handleResetQAItems}
      />
    </div>
  );
}
