import React, { useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  Download,
  Home,
  ImageOff,
  Images,
  Info,
  RotateCcw,
  Trash2,
  Upload,
} from 'lucide-react';
import { CATEGORY_OPTIONS } from '../data/defaultTakhtis';
import { LessonCategory, TakhtiPage } from '../types/qaida';

interface PageManagerProps {
  takhtis: TakhtiPage[];
  customImages: Record<string, string>;
  onGoHome: () => void;
  onOpenTakhti: (order: number) => void;
  onUpdateTakhtiMeta: (
    takhtiId: string,
    patch: Partial<Pick<TakhtiPage, 'title' | 'subtitle' | 'category' | 'categoryLabel' | 'keywords'>>
  ) => void;
  onReorderTakhti: (index: number, direction: 'up' | 'down') => void;
  onUploadTakhtiImage: (takhtiId: string, file: File) => Promise<void>;
  onBatchUploadImages: (files: File[], startSlotOrder: number) => Promise<number>;
  onDeleteTakhtiImage: (takhtiId: string) => Promise<void>;
  onRestoreOriginalImage: (takhtiId: string) => Promise<void>;
  onExportBackup: () => void;
  onImportBackup: (file: File) => Promise<void>;
  onResetAllOrderAndTitles: () => Promise<void>;
}

export const PageManager: React.FC<PageManagerProps> = ({
  takhtis,
  customImages,
  onGoHome,
  onOpenTakhti,
  onUpdateTakhtiMeta,
  onReorderTakhti,
  onUploadTakhtiImage,
  onBatchUploadImages,
  onDeleteTakhtiImage,
  onRestoreOriginalImage,
  onExportBackup,
  onImportBackup,
  onResetAllOrderAndTitles,
}) => {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editSubtitle, setEditSubtitle] = useState('');
  const [editCategory, setEditCategory] = useState<LessonCategory>('huroof-mufradat');
  const [editKeywords, setEditKeywords] = useState('');

  const [batchStartOrder, setBatchStartOrder] = useState<number>(1);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [confirmResetAll, setConfirmResetAll] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const backupInputRef = useRef<HTMLInputElement>(null);
  const batchUploadRef = useRef<HTMLInputElement>(null);

  const getImageUrl = (t: TakhtiPage): string | null => {
    if (t.isImageDeleted) return null;
    if (t.hasCustomImage && customImages[t.id]) return customImages[t.id];
    return t.defaultImageUrl;
  };

  const missingCount = takhtis.filter((t) => !getImageUrl(t)).length;

  const startEdit = (t: TakhtiPage) => {
    setEditingId(t.id);
    setEditTitle(t.title);
    setEditSubtitle(t.subtitle);
    setEditCategory(t.category);
    setEditKeywords(t.keywords.join('، '));
  };

  const saveEdit = (t: TakhtiPage) => {
    const catObj = CATEGORY_OPTIONS.find((c) => c.id === editCategory);
    const parsedKeywords = editKeywords
      .split(/[،,]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    onUpdateTakhtiMeta(t.id, {
      title: editTitle.trim() || t.title,
      subtitle: editSubtitle.trim() || t.subtitle,
      category: editCategory,
      categoryLabel: catObj ? catObj.label : t.categoryLabel,
      keywords: parsedKeywords.length > 0 ? parsedKeywords : t.keywords,
    });
    setEditingId(null);
    setStatusMessage(`تختی نمبر ${t.order} کی تفصیلات محفوظ ہو گئیں۔`);
  };

  const handleFileChange = async (
    takhtiId: string,
    order: number,
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    await onUploadTakhtiImage(takhtiId, file);
    setStatusMessage(`تختی نمبر ${order} کی تصویر کامیابی سے محفوظ ہو گئی۔`);
    e.target.value = '';
  };

  const handleBatchFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = e.target.files;
    if (!fileList || fileList.length === 0) return;
    const files = Array.from(fileList);
    const uploadedCount = await onBatchUploadImages(files, batchStartOrder);
    setStatusMessage(
      `تختی نمبر ${batchStartOrder} سے ترتیب وار ${uploadedCount} تصاویر کامیابی سے اپ لوڈ کر دی گئیں۔`
    );
    e.target.value = '';
  };

  const handleBackupFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      await onImportBackup(file);
      setStatusMessage('بیک اپ فائل کامیابی سے بحال کر دی گئی ہے۔');
    } catch {
      setStatusMessage('بیک اپ فائل پڑھنے میں خرابی پیش آئی۔ براہ کرم درست JSON فائل منتخب کریں۔');
    }
    e.target.value = '';
  };

  return (
    <div className="islamic-lattice-bg min-h-screen pb-16">
      {/* Top Bar */}
      <div className="sticky top-0 z-30 border-b border-[#D4AF5A]/25 bg-[#064E3B] text-[#FAF8F2] shadow-md">
        <div className="mx-auto flex max-w-[1280px] items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <button
            type="button"
            onClick={onGoHome}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#FAF8F2]/25 bg-[#FAF8F2]/10 px-3 py-1.5 text-xs sm:text-sm font-semibold hover:bg-[#FAF8F2]/20 whitespace-nowrap"
          >
            <Home className="h-4 w-4" />
            <span>صفحہ اول</span>
          </button>

          <h1 className="text-sm sm:text-base font-bold text-[#FAF8F2] truncate">
            تختیوں کی ترتیب، تصاویر کا انتظام اور بیک اپ
          </h1>

          <button
            type="button"
            onClick={onExportBackup}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#D4AF5A] px-3 py-1.5 text-xs font-bold text-[#1C2420] hover:bg-[#C9A44C] whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">بیک اپ ڈاؤن لوڈ</span>
          </button>
        </div>
      </div>

      <div className="mx-auto max-w-[1280px] px-4 pt-8 sm:px-6 space-y-6">
        {/* Local Storage Notice, Multi-Image Upload & Backup Panel */}
        <div className="rounded-2xl border border-[#B58E3C]/35 bg-[#FFFFFF] p-5 sm:p-6 shadow-sm space-y-5">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex items-start gap-3">
              <Info className="h-5 w-5 text-[#064E3B] shrink-0 mt-0.5" />
              <div>
                <h2 className="text-base font-bold text-[#064E3B]">
                  مقامی اسٹوریج اور بیک اپ کی وضاحت
                </h2>
                <p className="mt-1 text-xs sm:text-sm leading-relaxed text-[#4A5550]">
                  اصل ۳۰ تختیاں ویب سائٹ میں شامل ہیں۔ اگر آپ نئی تصاویر (JPG, JPEG, PNG, WebP) اپ لوڈ کریں، عنوان بدلیں یا نشانات بنائیں تو وہ آپ کے اسی براؤزر کی مقامی میموری (LocalStorage اور IndexedDB) میں محفوظ ہوتے ہیں، مستقل سرور پر نہیں۔ مستقل حفاظت یا دوسرے آلے پر منتقلی کے لیے JSON بیک اپ محفوظ کریں۔
                </p>
                <p className="mt-1.5 text-xs font-semibold text-[#064E3B] tabular-nums">
                  موجودہ صورتحال: {takhtis.length - missingCount} / {takhtis.length} صفحات کی تصاویر دستیاب ہیں
                  {missingCount > 0 ? ` (${missingCount} صفحات کی تصویر غائب ہے)` : ''}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={onExportBackup}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#064E3B] px-4 py-2 text-xs font-semibold text-[#FAF8F2] hover:bg-[#065F46]"
              >
                <Download className="h-4 w-4" />
                <span>بیک اپ محفوظ کریں (JSON)</span>
              </button>

              <button
                type="button"
                onClick={() => backupInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#064E3B]/25 bg-[#FAF8F2] px-4 py-2 text-xs font-semibold text-[#064E3B] hover:bg-[#F4EFE6]"
              >
                <Upload className="h-4 w-4" />
                <span>بیک اپ بحال کریں</span>
              </button>
              <input
                ref={backupInputRef}
                type="file"
                accept="application/json,.json"
                onChange={handleBackupFile}
                className="hidden"
              />

              <button
                type="button"
                onClick={() => setConfirmResetAll(true)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#DC2626]/30 bg-[#FAF8F2] px-3.5 py-2 text-xs font-semibold text-[#DC2626] hover:bg-[#DC2626]/10"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>تمام ترتیب بحال کریں</span>
              </button>
            </div>
          </div>

          {/* Batch Multi-Image Upload Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#064E3B]/15 bg-[#FAF8F2] p-4">
            <div className="flex items-center gap-2.5">
              <Images className="h-5 w-5 text-[#B58E3C] shrink-0" />
              <div>
                <div className="text-sm font-bold text-[#064E3B]">
                  متعدد تصاویر ایک ساتھ اپ لوڈ کریں
                </div>
                <div className="text-xs text-[#4A5550]">
                  ایک سے زیادہ تصاویر منتخب کریں — فائل نام کی ترتیب سے خودکار طور پر تختیوں میں لگ جائیں گی (JPG, JPEG, PNG, WebP)۔
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <label className="text-xs font-medium text-[#37413C]">
                ابتدائی تختی:
                <select
                  value={batchStartOrder}
                  onChange={(e) => setBatchStartOrder(Number(e.target.value))}
                  className="mr-1.5 rounded-lg border border-[#064E3B]/20 bg-white px-2.5 py-1.5 text-xs font-bold text-[#064E3B]"
                >
                  {takhtis.map((t) => (
                    <option key={t.id} value={t.order}>
                      تختی {t.order}
                    </option>
                  ))}
                </select>
              </label>

              <button
                type="button"
                onClick={() => batchUploadRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#B58E3C] px-4 py-2 text-xs font-bold text-[#1C2420] hover:bg-[#C9A44C]"
              >
                <Upload className="h-4 w-4" />
                <span>متعدد تصاویر منتخب کریں</span>
              </button>
              <input
                ref={batchUploadRef}
                type="file"
                multiple
                accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                onChange={handleBatchFiles}
                className="hidden"
              />
            </div>
          </div>

          {statusMessage && (
            <div className="rounded-xl border border-[#047857]/25 bg-[#047857]/10 px-4 py-2.5 text-xs sm:text-sm font-medium text-[#064E3B]">
              {statusMessage}
            </div>
          )}
        </div>

        {/* 30 Takhti Slots */}
        <div className="space-y-4">
          {takhtis.map((takhti, index) => {
            const imgUrl = getImageUrl(takhti);
            const isEditingThis = editingId === takhti.id;

            return (
              <div
                key={takhti.id}
                className={`rounded-2xl border bg-[#FFFFFF] p-4 sm:p-5 shadow-xs ${
                  !imgUrl ? 'border-[#DC2626]/40' : 'border-[#064E3B]/15'
                }`}
              >
                <div className="flex flex-col gap-4 md:flex-row md:items-start">
                  {/* Preview Thumbnail (Preview inside Manager only, NEVER inside Homepage cards) */}
                  <div className="flex h-36 w-full md:w-28 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-[#064E3B]/15 bg-[#FAF8F2] p-1.5">
                    {imgUrl ? (
                      <img
                        src={imgUrl}
                        alt={`تختی ${takhti.order}`}
                        className="h-full w-full object-contain"
                      />
                    ) : (
                      <div className="flex flex-col items-center justify-center text-center text-[#DC2626]">
                        <ImageOff className="h-6 w-6" />
                        <span className="mt-1 text-[11px] font-semibold">تصویر غائب</span>
                      </div>
                    )}
                  </div>

                  {/* Metadata & Edit Form */}
                  <div className="flex-1 min-w-0">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-xs font-semibold">
                        <span className="text-[#064E3B] text-sm font-bold tabular-nums">
                          تختی نمبر {takhti.order}
                        </span>
                        <span className="text-[#4A5550]">·</span>
                        <span className="text-[#B58E3C]">{takhti.categoryLabel}</span>
                        {takhti.hasCustomImage && !takhti.isImageDeleted && (
                          <>
                            <span className="text-[#4A5550]">·</span>
                            <span className="text-[#047857]">تبدیل شدہ تصویر</span>
                          </>
                        )}
                      </div>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          disabled={index === 0}
                          onClick={() => onReorderTakhti(index, 'up')}
                          title="اوپر لے جائیں"
                          aria-label="اوپر لے جائیں"
                          className="rounded-lg border border-[#064E3B]/15 p-1.5 text-[#064E3B] hover:bg-[#FAF8F2] disabled:opacity-35"
                        >
                          <ArrowUp className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          disabled={index === takhtis.length - 1}
                          onClick={() => onReorderTakhti(index, 'down')}
                          title="نیچے لے جائیں"
                          aria-label="نیچے لے جائیں"
                          className="rounded-lg border border-[#064E3B]/15 p-1.5 text-[#064E3B] hover:bg-[#FAF8F2] disabled:opacity-35"
                        >
                          <ArrowDown className="h-4 w-4" />
                        </button>
                      </div>
                    </div>

                    {isEditingThis ? (
                      <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <div>
                          <label className="block text-xs font-medium text-[#4A5550] mb-1">
                            سبق کا عنوان
                          </label>
                          <input
                            type="text"
                            value={editTitle}
                            onChange={(e) => setEditTitle(e.target.value)}
                            className="w-full rounded-lg border border-[#064E3B]/25 bg-[#FAF8F2] px-3 py-2 text-sm font-bold text-[#1C2420]"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-[#4A5550] mb-1">
                            زمرہ
                          </label>
                          <select
                            value={editCategory}
                            onChange={(e) => setEditCategory(e.target.value as LessonCategory)}
                            className="w-full rounded-lg border border-[#064E3B]/25 bg-[#FAF8F2] px-3 py-2 text-sm text-[#1C2420]"
                          >
                            {CATEGORY_OPTIONS.filter((c) => c.id !== 'all').map((c) => (
                              <option key={c.id} value={c.id}>
                                {c.label}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div className="sm:col-span-2">
                          <label className="block text-xs font-medium text-[#4A5550] mb-1">
                            ذیلی تفصیل
                          </label>
                          <input
                            type="text"
                            value={editSubtitle}
                            onChange={(e) => setEditSubtitle(e.target.value)}
                            className="w-full rounded-lg border border-[#064E3B]/25 bg-[#FAF8F2] px-3 py-2 text-sm text-[#1C2420]"
                          />
                        </div>
                        <div className="sm:col-span-2">
                          <label className="block text-xs font-medium text-[#4A5550] mb-1">
                            تلاش کے الفاظ (کاما سے الگ کریں)
                          </label>
                          <input
                            type="text"
                            value={editKeywords}
                            onChange={(e) => setEditKeywords(e.target.value)}
                            className="w-full rounded-lg border border-[#064E3B]/25 bg-[#FAF8F2] px-3 py-2 text-sm text-[#1C2420]"
                          />
                        </div>
                        <div className="sm:col-span-2 flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => saveEdit(takhti)}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-[#064E3B] px-4 py-2 text-xs font-semibold text-[#FAF8F2] hover:bg-[#065F46]"
                          >
                            <Check className="h-3.5 w-3.5" />
                            <span>محفوظ کریں</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingId(null)}
                            className="rounded-lg border border-[#064E3B]/20 px-4 py-2 text-xs font-medium text-[#4A5550] hover:bg-[#FAF8F2]"
                          >
                            منسوخ
                          </button>
                        </div>
                      </div>
                    ) : (
                      <>
                        <h3 className="mt-1.5 text-base font-bold text-[#1C2420]">{takhti.title}</h3>
                        <p className="mt-0.5 text-xs text-[#4A5550]">{takhti.subtitle}</p>

                        <div className="mt-4 flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => onOpenTakhti(takhti.order)}
                            className="rounded-lg bg-[#064E3B] px-3 py-1.5 text-xs font-semibold text-[#FAF8F2] hover:bg-[#065F46]"
                          >
                            صفحہ کھولیں
                          </button>

                          <button
                            type="button"
                            onClick={() => startEdit(takhti)}
                            className="rounded-lg border border-[#064E3B]/25 bg-[#FAF8F2] px-3 py-1.5 text-xs font-medium text-[#064E3B] hover:bg-[#F4EFE6]"
                          >
                            عنوان تبدیل کریں
                          </button>

                          <label className="cursor-pointer rounded-lg border border-[#B58E3C]/45 bg-[#FAF8F2] px-3 py-1.5 text-xs font-medium text-[#1C2420] hover:bg-[#F4EFE6]">
                            <span>تصویر تبدیل / اپ لوڈ کریں</span>
                            <input
                              type="file"
                              accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                              onChange={(e) => handleFileChange(takhti.id, takhti.order, e)}
                              className="hidden"
                            />
                          </label>

                          {(takhti.hasCustomImage || takhti.isImageDeleted) &&
                            takhti.defaultImageUrl && (
                              <button
                                type="button"
                                onClick={async () => {
                                  await onRestoreOriginalImage(takhti.id);
                                  setStatusMessage(
                                    `تختی نمبر ${takhti.order} کی اصل تصویر بحال کر دی گئی۔`
                                  );
                                }}
                                className="rounded-lg border border-[#064E3B]/20 px-3 py-1.5 text-xs font-medium text-[#047857] hover:bg-[#047857]/10"
                              >
                                اصل تصویر بحال کریں
                              </button>
                            )}

                          {imgUrl && (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(takhti.id)}
                              className="inline-flex items-center gap-1 rounded-lg border border-[#DC2626]/25 px-3 py-1.5 text-xs font-medium text-[#DC2626] hover:bg-[#DC2626]/10"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              <span>تصویر حذف کریں</span>
                            </button>
                          )}
                        </div>
                      </>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Delete Image Confirmation Modal */}
      {confirmDeleteId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4">
          <div className="w-full max-w-sm rounded-2xl border border-[#B58E3C]/40 bg-[#FAF8F2] p-6 shadow-2xl">
            <h3 className="text-lg font-bold text-[#064E3B]">تصویر حذف کریں؟</h3>
            <p className="mt-2 text-sm text-[#4A5550]">
              تصویر حذف کرنے کے بعد اس تختی کی جگہ خالی نشان دکھائی دے گا جب تک آپ نئی تصویر اپ لوڈ یا اصل تصویر بحال نہ کریں۔
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteId(null)}
                className="rounded-xl border border-[#064E3B]/20 bg-white px-4 py-2 text-xs font-medium text-[#1C2420]"
              >
                منسوخ کریں
              </button>
              <button
                type="button"
                onClick={async () => {
                  await onDeleteTakhtiImage(confirmDeleteId);
                  setConfirmDeleteId(null);
                  setStatusMessage('منتخب تختی کی تصویر حذف کر دی گئی۔');
                }}
                className="rounded-xl bg-[#DC2626] px-4 py-2 text-xs font-semibold text-white"
              >
                حذف کریں
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Reset All Confirmation Modal */}
      {confirmResetAll && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4">
          <div className="w-full max-w-sm rounded-2xl border border-[#B58E3C]/40 bg-[#FAF8F2] p-6 shadow-2xl">
            <h3 className="text-lg font-bold text-[#064E3B]">تمام ترتیب اور عنوانات بحال کریں؟</h3>
            <p className="mt-2 text-sm text-[#4A5550]">
              اس سے تمام ۳۰ تختیوں کی ترتیب، عنوانات اور اصل تصاویر ابتدائی حالت پر واپس آ جائیں گی۔
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmResetAll(false)}
                className="rounded-xl border border-[#064E3B]/20 bg-white px-4 py-2 text-xs font-medium text-[#1C2420]"
              >
                منسوخ کریں
              </button>
              <button
                type="button"
                onClick={async () => {
                  await onResetAllOrderAndTitles();
                  setConfirmResetAll(false);
                  setStatusMessage('تمام ۳۰ تختیوں کی اصل ترتیب اور تصاویر بحال کر دی گئیں۔');
                }}
                className="rounded-xl bg-[#DC2626] px-4 py-2 text-xs font-semibold text-white"
              >
                جی ہاں، بحال کریں
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
