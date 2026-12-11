import { AnnotationItem, NormalizedPoint } from '../types/qaida';

export type DrawingTool =
  | 'pen'
  | 'highlight'
  | 'circle'
  | 'rectangle'
  | 'underline'
  | 'eraser'
  | null;

export const ANNOTATION_COLORS = [
  { name: 'گہرا سبز', value: '#064E3B' },
  { name: 'سرخ', value: '#DC2626' },
  { name: 'نیلا', value: '#1D4ED8' },
  { name: 'سنہری نارنجی', value: '#D97706' },
  { name: 'سیاہ', value: '#1C2420' },
  { name: 'بنفشی', value: '#7C3AED' },
];

export const THICKNESS_OPTIONS = [
  { label: 'باریک', value: 3 },
  { label: 'درمیانہ', value: 6 },
  { label: 'موٹا', value: 10 },
];

export function clamp(val: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, val));
}

function distancePointToSegment(
  p: NormalizedPoint,
  a: NormalizedPoint,
  b: NormalizedPoint
): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return Math.hypot(p.x - a.x, p.y - a.y);
  const t = clamp(((p.x - a.x) * dx + (p.y - a.y) * dy) / lenSq, 0, 1);
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

export function isPointNearAnnotation(
  pt: NormalizedPoint,
  ann: AnnotationItem,
  threshold = 0.025
): boolean {
  if ((ann.type === 'pen' || ann.type === 'highlight') && ann.points && ann.points.length > 0) {
    if (ann.points.length === 1) {
      return Math.hypot(pt.x - ann.points[0].x, pt.y - ann.points[0].y) < threshold;
    }
    for (let i = 0; i < ann.points.length - 1; i++) {
      if (distancePointToSegment(pt, ann.points[i], ann.points[i + 1]) < threshold) {
        return true;
      }
    }
    return false;
  }

  if (ann.start && ann.end) {
    if (ann.type === 'underline') {
      const endPt = { x: ann.end.x, y: ann.start.y };
      return distancePointToSegment(pt, ann.start, endPt) < threshold;
    }
    if (ann.type === 'rectangle') {
      const minX = Math.min(ann.start.x, ann.end.x) - threshold;
      const maxX = Math.max(ann.start.x, ann.end.x) + threshold;
      const minY = Math.min(ann.start.y, ann.end.y) - threshold;
      const maxY = Math.max(ann.start.y, ann.end.y) + threshold;
      const insideOuter = pt.x >= minX && pt.x <= maxX && pt.y >= minY && pt.y <= maxY;
      const insideInner =
        pt.x >= Math.min(ann.start.x, ann.end.x) + threshold &&
        pt.x <= Math.max(ann.start.x, ann.end.x) - threshold &&
        pt.y >= Math.min(ann.start.y, ann.end.y) + threshold &&
        pt.y <= Math.max(ann.start.y, ann.end.y) - threshold;
      return insideOuter && !insideInner;
    }
    if (ann.type === 'circle') {
      const cx = (ann.start.x + ann.end.x) / 2;
      const cy = (ann.start.y + ann.end.y) / 2;
      const rx = Math.max(0.005, Math.abs(ann.end.x - ann.start.x) / 2);
      const ry = Math.max(0.005, Math.abs(ann.end.y - ann.start.y) / 2);
      const normDist = Math.hypot((pt.x - cx) / rx, (pt.y - cy) / ry);
      return (
        Math.abs(normDist - 1) < 0.25 ||
        (rx < 0.04 && Math.hypot(pt.x - cx, pt.y - cy) < threshold)
      );
    }
  }
  return false;
}
