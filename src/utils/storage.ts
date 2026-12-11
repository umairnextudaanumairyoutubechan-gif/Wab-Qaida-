import { DEFAULT_TAKHTIS } from '../data/defaultTakhtis';
import { DEFAULT_EDUCATIONAL_PAGES, DEFAULT_QA_ITEMS } from '../data/educationalPages';
import {
  AnnotationHistoryState,
  AnnotationItem,
  EducationalPageData,
  QAItem,
  TakhtiPage,
  TakhtiQuestion,
} from '../types/qaida';

const KEYS = {
  TAKHTIS: 'nq_takhtis_v1',
  ANNOTATIONS: 'nq_annotations_v1',
  ANNOTATION_HISTORY: 'nq_annotation_history_v1',
  COMPLETED: 'nq_completed_v1',
  LAST_VISITED: 'nq_last_visited_v1',
  EDU_PAGES: 'nq_edu_pages_v4',
  QA_ITEMS: 'nq_qa_items_v2',
  EDU_ANNOTATION_HISTORY: 'nq_edu_annotation_history_v1',
  PDF_ANNOTATION_HISTORY: 'nq_pdf_annotation_history_v1',
  TAKHTI_QUESTIONS: 'nq_takhti_questions_v1',
};

const IDB_NAME = 'NooraniQaidaMediaDB';
const IDB_STORE = 'customImages';

function openMediaDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(IDB_STORE)) {
        db.createObjectStore(IDB_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function saveCustomImage(takhtiId: string, dataUrl: string): Promise<void> {
  const db = await openMediaDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(IDB_STORE, 'readwrite');
    tx.objectStore(IDB_STORE).put(dataUrl, takhtiId);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function loadAllCustomImages(): Promise<Record<string, string>> {
  try {
    const db = await openMediaDB();
    return await new Promise((resolve) => {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const store = tx.objectStore(IDB_STORE);
      const result: Record<string, string> = {};
      const cursorReq = store.openCursor();
      cursorReq.onsuccess = () => {
        const cursor = cursorReq.result;
        if (cursor) {
          result[String(cursor.key)] = String(cursor.value);
          cursor.continue();
        } else {
          resolve(result);
        }
      };
      cursorReq.onerror = () => resolve({});
    });
  } catch {
    return {};
  }
}

export async function deleteCustomImage(takhtiId: string): Promise<void> {
  try {
    const db = await openMediaDB();
    return await new Promise((resolve) => {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).delete(takhtiId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {
    // Ignore IDB deletion errors
  }
}

export function loadTakhtis(): TakhtiPage[] {
  try {
    const raw = localStorage.getItem(KEYS.TAKHTIS);
    if (!raw) return DEFAULT_TAKHTIS;
    const parsed = JSON.parse(raw) as TakhtiPage[];
    if (!Array.isArray(parsed) || parsed.length === 0) return DEFAULT_TAKHTIS;
    return parsed
      .slice()
      .sort((a, b) => a.order - b.order)
      .map((item, idx) => ({ ...item, order: idx + 1 }));
  } catch {
    return DEFAULT_TAKHTIS;
  }
}

export function saveTakhtis(takhtis: TakhtiPage[]): void {
  try {
    const normalized = takhtis.map((t, idx) => ({ ...t, order: idx + 1 }));
    localStorage.setItem(KEYS.TAKHTIS, JSON.stringify(normalized));
  } catch {
    // Ignore storage errors
  }
}

export function loadAnnotationHistory(): Record<string, AnnotationHistoryState> {
  try {
    const rawHist = localStorage.getItem(KEYS.ANNOTATION_HISTORY);
    if (rawHist) {
      const parsed = JSON.parse(rawHist);
      if (parsed && typeof parsed === 'object') return parsed;
    }
    // Migrate legacy flat annotations if present
    const legacyRaw = localStorage.getItem(KEYS.ANNOTATIONS);
    if (legacyRaw) {
      const legacyParsed = JSON.parse(legacyRaw) as Record<string, AnnotationItem[]>;
      const migrated: Record<string, AnnotationHistoryState> = {};
      for (const [id, items] of Object.entries(legacyParsed || {})) {
        if (Array.isArray(items)) {
          migrated[id] = { past: [], present: items, future: [] };
        }
      }
      return migrated;
    }
    return {};
  } catch {
    return {};
  }
}

export function saveAnnotationHistory(history: Record<string, AnnotationHistoryState>): void {
  try {
    // Cap per-page history stack at 30 steps to stay well inside localStorage quota
    const bounded: Record<string, AnnotationHistoryState> = {};
    for (const [id, state] of Object.entries(history)) {
      bounded[id] = {
        past: state.past.slice(-30),
        present: state.present,
        future: state.future.slice(0, 30),
      };
    }
    localStorage.setItem(KEYS.ANNOTATION_HISTORY, JSON.stringify(bounded));
  } catch {
    // Ignore storage errors
  }
}

export function loadCompletedTakhtiIds(): string[] {
  try {
    const raw = localStorage.getItem(KEYS.COMPLETED);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveCompletedTakhtiIds(ids: string[]): void {
  try {
    localStorage.setItem(KEYS.COMPLETED, JSON.stringify(ids));
  } catch {
    // Ignore storage errors
  }
}

export function loadLastVisitedTakhtiOrder(): number {
  try {
    const raw = localStorage.getItem(KEYS.LAST_VISITED);
    const num = raw ? parseInt(raw, 10) : 1;
    return Number.isFinite(num) && num >= 1 ? num : 1;
  } catch {
    return 1;
  }
}

export function saveLastVisitedTakhtiOrder(order: number): void {
  try {
    localStorage.setItem(KEYS.LAST_VISITED, String(order));
  } catch {
    // Ignore storage errors
  }
}

export function loadEducationalPages(): EducationalPageData[] {
  try {
    const raw = localStorage.getItem(KEYS.EDU_PAGES);
    if (!raw) return DEFAULT_EDUCATIONAL_PAGES;
    const parsed = JSON.parse(raw) as EducationalPageData[];
    if (!Array.isArray(parsed) || parsed.length !== 6) return DEFAULT_EDUCATIONAL_PAGES;
    return parsed;
  } catch {
    return DEFAULT_EDUCATIONAL_PAGES;
  }
}

export function saveEducationalPages(pages: EducationalPageData[]): void {
  try {
    localStorage.setItem(KEYS.EDU_PAGES, JSON.stringify(pages));
  } catch {
    // Ignore storage errors
  }
}

export function loadQAItems(): QAItem[] {
  try {
    const raw = localStorage.getItem(KEYS.QA_ITEMS);
    if (!raw) return DEFAULT_QA_ITEMS;
    const parsed = JSON.parse(raw) as QAItem[];
    if (!Array.isArray(parsed) || parsed.length === 0) return DEFAULT_QA_ITEMS;
    return parsed;
  } catch {
    return DEFAULT_QA_ITEMS;
  }
}

export function saveQAItems(items: QAItem[]): void {
  try {
    localStorage.setItem(KEYS.QA_ITEMS, JSON.stringify(items));
  } catch {
    // Ignore storage errors
  }
}

export function loadEduAnnotationHistory(): Record<string, AnnotationHistoryState> {
  try {
    const raw = localStorage.getItem(KEYS.EDU_ANNOTATION_HISTORY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function saveEduAnnotationHistory(history: Record<string, AnnotationHistoryState>): void {
  try {
    const bounded: Record<string, AnnotationHistoryState> = {};
    for (const [id, state] of Object.entries(history)) {
      bounded[id] = {
        past: state.past.slice(-30),
        present: state.present,
        future: state.future.slice(0, 30),
      };
    }
    localStorage.setItem(KEYS.EDU_ANNOTATION_HISTORY, JSON.stringify(bounded));
  } catch {
    // Ignore storage errors
  }
}

export function loadPdfAnnotationHistory(): Record<string, AnnotationHistoryState> {
  try {
    const raw = localStorage.getItem(KEYS.PDF_ANNOTATION_HISTORY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function savePdfAnnotationHistory(history: Record<string, AnnotationHistoryState>): void {
  try {
    const bounded: Record<string, AnnotationHistoryState> = {};
    for (const [id, state] of Object.entries(history)) {
      bounded[id] = {
        past: state.past.slice(-30),
        present: state.present,
        future: state.future.slice(0, 30),
      };
    }
    localStorage.setItem(KEYS.PDF_ANNOTATION_HISTORY, JSON.stringify(bounded));
  } catch {
    // Ignore storage errors
  }
}

export function loadCustomTakhtiQuestions(): Record<number, TakhtiQuestion[]> {
  try {
    const raw = localStorage.getItem(KEYS.TAKHTI_QUESTIONS);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function saveCustomTakhtiQuestions(
  questionsByOrder: Record<number, TakhtiQuestion[]>
): void {
  try {
    localStorage.setItem(KEYS.TAKHTI_QUESTIONS, JSON.stringify(questionsByOrder));
  } catch {
    // Ignore storage errors
  }
}

