export type LessonCategory =
  | 'huroof-mufradat'
  | 'murakkabat'
  | 'harakat-tanween'
  | 'maddah-leen'
  | 'sukoon-jazm'
  | 'tashdeed'
  | 'qawaid';

export interface TakhtiPage {
  id: string;
  /** Sequential 1..30 website order (independent of printed page numbers) */
  order: number;
  title: string;
  subtitle: string;
  category: LessonCategory;
  categoryLabel: string;
  /** Default path under /assets/aistudio/... or null if removed/missing */
  defaultImageUrl: string | null;
  /** Whether the user replaced/uploaded a custom image stored in IndexedDB */
  hasCustomImage?: boolean;
  /** Whether the user explicitly deleted the image for this slot */
  isImageDeleted?: boolean;
  keywords: string[];
}

export type AnnotationTool =
  | 'pen'
  | 'highlight'
  | 'circle'
  | 'rectangle'
  | 'underline'
  | 'eraser'
  | 'color'
  | 'clear';

export interface NormalizedPoint {
  x: number; // 0..1 relative to image width
  y: number; // 0..1 relative to image height
}

export interface AnnotationItem {
  id: string;
  type: 'pen' | 'highlight' | 'circle' | 'rectangle' | 'underline';
  color: string;
  thickness: number; // relative base width (e.g. 3, 6, 10)
  points?: NormalizedPoint[];
  start?: NormalizedPoint;
  end?: NormalizedPoint;
}

export interface AnnotationHistoryState {
  past: AnnotationItem[][];
  present: AnnotationItem[];
  future: AnnotationItem[][];
}

export interface QAItem {
  id: string;
  topic: 'huroof-harakat' | 'tajweed-madd' | 'noon-meem' | 'namaz-wudu';
  topicLabel: string;
  question: string;
  answer: string;
  arabicExample?: string;
}

export interface TakhtiQuestion {
  id: string;
  takhtiOrder: number;
  question: string;
  arabicPrompt?: string;
  options: string[];
  correctIndex: number;
  explanation?: string;
  isCustom?: boolean;
}

export interface ExplanationSection {
  id: string;
  heading: string;
  body: string;
  arabicSample?: string;
}

export interface NamazStep {
  id: string;
  stepNumber: number;
  title: string;
  urduExplanation: string;
  arabicText?: string;
  urduTranslation?: string;
}

export interface KalimaItem {
  id: string;
  number: number;
  title: string;
  subtitle: string;
  arabic: string;
  urduTranslation: string;
}

export interface DuaItem {
  id: string;
  category: 'daily' | 'namaz';
  title: string;
  arabic: string;
  urduTranslation: string;
}

export interface SurahVerse {
  number: number;
  arabic: string;
}

export interface SurahItem {
  id: string;
  number: number;
  nameArabic: string;
  nameUrdu: string;
  revelationType: string;
  verseCount: number;
  bismillah?: string;
  verses: SurahVerse[];
}

export interface EducationalPageData {
  pageNumber: number; // 31..36
  id: string;
  title: string;
  subtitle: string;
  type: 'qa-explanation' | 'namaz' | 'kalimas' | 'duas' | 'surahs';
  intro: string;
  sections?: ExplanationSection[];
  namazSteps?: NamazStep[];
}

export interface PdfBook {
  id: string;
  originalTitle: string;
  subtitle: string;
  description: string;
  pageCount: number;
  languageLabel: string;
  pdfUrl: string;
  downloadFilename: string;
  direction: 'rtl' | 'ltr';
}

export type AppView =
  | { kind: 'home' }
  | { kind: 'takhti'; takhtiOrder: number }
  | { kind: 'educational'; pageNumber: number }
  | { kind: 'surah'; surahId: string }
  | { kind: 'pdf'; bookId: string }
  | { kind: 'manage' };
