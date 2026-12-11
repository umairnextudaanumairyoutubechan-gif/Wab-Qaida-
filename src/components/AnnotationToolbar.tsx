import React from 'react';
import {
  Circle,
  Eraser,
  Highlighter,
  Palette,
  PanelRightClose,
  PanelRightOpen,
  Pen,
  Redo2,
  Square,
  Trash2,
  Underline,
  Undo2,
} from 'lucide-react';
import { ANNOTATION_COLORS, DrawingTool, THICKNESS_OPTIONS } from '../utils/annotations';

interface AnnotationToolbarProps {
  toolbarOpen: boolean;
  onToggleToolbar: () => void;
  activeTool: DrawingTool;
  onToggleTool: (tool: Exclude<DrawingTool, null>) => void;
  activeColor: string;
  onSelectColor: (color: string) => void;
  thickness: number;
  onSelectThickness: (value: number) => void;
  showColorPanel: boolean;
  onToggleColorPanel: () => void;
  canUndo: boolean;
  canRedo: boolean;
  hasAnnotations: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onRequestClearAll: () => void;
  side?: 'right' | 'left';
}

export const AnnotationToolbar: React.FC<AnnotationToolbarProps> = ({
  toolbarOpen,
  onToggleToolbar,
  activeTool,
  onToggleTool,
  activeColor,
  onSelectColor,
  thickness,
  onSelectThickness,
  showColorPanel,
  onToggleColorPanel,
  canUndo,
  canRedo,
  hasAnnotations,
  onUndo,
  onRedo,
  onRequestClearAll,
  side = 'right',
}) => {
  const positionClass = side === 'left' ? 'left-3 items-start' : 'right-3 items-end';
  const popoverSideClass = side === 'left' ? 'left-14' : 'right-14';

  return (
    <aside
      dir="ltr"
      className={`fixed ${positionClass} top-1/2 z-40 -translate-y-1/2 flex flex-col gap-2`}
    >
      <button
        type="button"
        onClick={onToggleToolbar}
        aria-label={toolbarOpen ? 'ٹول بار چھپائیں' : 'ٹول بار دکھائیں'}
        title={toolbarOpen ? 'ٹول بار چھپائیں' : 'ٹول بار دکھائیں'}
        className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#D4AF5A]/50 bg-[#064E3B] text-[#FAF8F2] shadow-lg hover:bg-[#065F46] transition-colors"
      >
        {toolbarOpen ? (
          <PanelRightClose className="h-5 w-5" />
        ) : (
          <PanelRightOpen className="h-5 w-5" />
        )}
      </button>

      {toolbarOpen && (
        <div className="relative flex flex-col gap-1 rounded-2xl border border-[#D4AF5A]/35 bg-[#064E3B]/95 p-1.5 shadow-xl backdrop-blur-md max-h-[72dvh] overflow-y-auto">
          <button
            type="button"
            onClick={() => onToggleTool('pen')}
            title="قلم (Pen)"
            aria-label="Pen"
            className={`flex h-9 w-9 items-center justify-center rounded-xl transition-colors shrink-0 ${
              activeTool === 'pen'
                ? 'bg-[#D4AF5A] text-[#1C2420]'
                : 'text-[#FAF8F2] hover:bg-[#FAF8F2]/15'
            }`}
          >
            <Pen className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={() => onToggleTool('highlight')}
            title="ہائی لائٹ (Highlighter)"
            aria-label="Highlighter"
            className={`flex h-9 w-9 items-center justify-center rounded-xl transition-colors shrink-0 ${
              activeTool === 'highlight'
                ? 'bg-[#D4AF5A] text-[#1C2420]'
                : 'text-[#FAF8F2] hover:bg-[#FAF8F2]/15'
            }`}
          >
            <Highlighter className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={() => onToggleTool('circle')}
            title="دائرہ (Circle)"
            aria-label="Circle"
            className={`flex h-9 w-9 items-center justify-center rounded-xl transition-colors shrink-0 ${
              activeTool === 'circle'
                ? 'bg-[#D4AF5A] text-[#1C2420]'
                : 'text-[#FAF8F2] hover:bg-[#FAF8F2]/15'
            }`}
          >
            <Circle className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={() => onToggleTool('rectangle')}
            title="مستطیل (Rectangle)"
            aria-label="Rectangle"
            className={`flex h-9 w-9 items-center justify-center rounded-xl transition-colors shrink-0 ${
              activeTool === 'rectangle'
                ? 'bg-[#D4AF5A] text-[#1C2420]'
                : 'text-[#FAF8F2] hover:bg-[#FAF8F2]/15'
            }`}
          >
            <Square className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={() => onToggleTool('underline')}
            title="خط کشید (Underline)"
            aria-label="Underline"
            className={`flex h-9 w-9 items-center justify-center rounded-xl transition-colors shrink-0 ${
              activeTool === 'underline'
                ? 'bg-[#D4AF5A] text-[#1C2420]'
                : 'text-[#FAF8F2] hover:bg-[#FAF8F2]/15'
            }`}
          >
            <Underline className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={() => onToggleTool('eraser')}
            title="ربڑ (Eraser)"
            aria-label="Eraser"
            className={`flex h-9 w-9 items-center justify-center rounded-xl transition-colors shrink-0 ${
              activeTool === 'eraser'
                ? 'bg-[#D4AF5A] text-[#1C2420]'
                : 'text-[#FAF8F2] hover:bg-[#FAF8F2]/15'
            }`}
          >
            <Eraser className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={onToggleColorPanel}
            title="رنگ اور موٹائی (Color Picker)"
            aria-label="Color Picker"
            className="relative flex h-9 w-9 items-center justify-center rounded-xl text-[#FAF8F2] hover:bg-[#FAF8F2]/15 transition-colors shrink-0"
          >
            <Palette className="h-4 w-4" />
            <span
              className="absolute bottom-1 right-1 h-2.5 w-2.5 rounded-full border border-white"
              style={{ backgroundColor: activeColor }}
            />
          </button>

          <div className="my-0.5 h-px bg-[#FAF8F2]/15" />

          <button
            type="button"
            disabled={!canUndo}
            onClick={onUndo}
            title="واپس (Undo)"
            aria-label="Undo"
            className="flex h-9 w-9 items-center justify-center rounded-xl text-[#FAF8F2] hover:bg-[#FAF8F2]/15 disabled:opacity-30 disabled:pointer-events-none transition-colors shrink-0"
          >
            <Undo2 className="h-4 w-4" />
          </button>

          <button
            type="button"
            disabled={!canRedo}
            onClick={onRedo}
            title="دوبارہ (Redo)"
            aria-label="Redo"
            className="flex h-9 w-9 items-center justify-center rounded-xl text-[#FAF8F2] hover:bg-[#FAF8F2]/15 disabled:opacity-30 disabled:pointer-events-none transition-colors shrink-0"
          >
            <Redo2 className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={onRequestClearAll}
            disabled={!hasAnnotations}
            title="سب صاف کریں (Clear All)"
            aria-label="Clear All"
            className="flex h-9 w-9 items-center justify-center rounded-xl text-[#FCA5A5] hover:bg-[#DC2626]/25 disabled:opacity-30 disabled:pointer-events-none transition-colors shrink-0"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
      )}

      {toolbarOpen && showColorPanel && (
        <div
          dir="rtl"
          className={`absolute ${popoverSideClass} bottom-4 w-52 rounded-2xl border border-[#D4AF5A]/35 bg-[#FAF8F2] p-3.5 text-[#1C2420] shadow-2xl`}
        >
          <div className="text-xs font-bold text-[#064E3B] mb-2">قلم کا رنگ</div>
          <div className="grid grid-cols-6 gap-1.5">
            {ANNOTATION_COLORS.map((c) => (
              <button
                key={c.value}
                type="button"
                onClick={() => onSelectColor(c.value)}
                title={c.name}
                aria-label={c.name}
                className={`h-7 w-7 rounded-full border-2 transition-transform ${
                  activeColor === c.value
                    ? 'scale-110 border-[#064E3B] ring-2 ring-[#D4AF5A]'
                    : 'border-white hover:scale-105'
                }`}
                style={{ backgroundColor: c.value }}
              />
            ))}
          </div>

          <div className="mt-3 pt-2.5 border-t border-[#064E3B]/10">
            <div className="text-xs font-bold text-[#064E3B] mb-2">لکیر کی موٹائی</div>
            <div className="grid grid-cols-3 gap-1.5">
              {THICKNESS_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => onSelectThickness(opt.value)}
                  className={`rounded-lg border px-2 py-1 text-xs font-medium transition-colors ${
                    thickness === opt.value
                      ? 'border-[#064E3B] bg-[#064E3B] text-[#FAF8F2]'
                      : 'border-[#064E3B]/15 bg-[#FFFFFF] text-[#1C2420] hover:bg-[#F4EFE6]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </aside>
  );
};
