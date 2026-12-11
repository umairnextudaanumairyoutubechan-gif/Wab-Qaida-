import { PdfBook } from '../types/qaida';

export const PDF_BOOKS: PdfBook[] = [
  {
    id: 'noorani-qaida-pdf',
    originalTitle: 'رنگین تجویدی نورانی قاعدہ',
    subtitle: 'Color-Coded Tajweed Noorani Qaida',
    description:
      'مکمل رنگین تجویدی نورانی قاعدہ (۳۱ صفحات) — حروفِ مفردات، مرکبات، حرکات، تنوین، مد و لین، سکون، تشدید اور قواعدِ تجوید کے ساتھ اصل پی ڈی ایف کتاب۔',
    pageCount: 31,
    languageLabel: 'Urdu & Arabic',
    pdfUrl: '/assets/aistudio/_noorani_qaida_ba8f9629.pdf',
    downloadFilename: 'Rangin-Tajweedi-Noorani-Qaida.pdf',
    direction: 'rtl',
  },
  {
    id: 'madani-qaida-pdf',
    originalTitle: 'Madani Qaida',
    subtitle: 'Majlis Madrasa-tul-Madina · English Edition',
    description:
      'Complete original Madani Qaida (40 pages) with structured Arabic letter pronunciation, Makharij, Madd, Sukoon, Tashdeed, and essential Tajweed rules.',
    pageCount: 40,
    languageLabel: 'English & Arabic',
    pdfUrl: '/assets/aistudio/Madani-Qaida_29c96ba4.pdf',
    downloadFilename: 'Madani-Qaida.pdf',
    direction: 'ltr',
  },
];
