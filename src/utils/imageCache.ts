export interface CachedImageMeta {
  width: number;
  height: number;
}

const decodedMetaCache = new Map<string, CachedImageMeta>();
const retainedImageNodes = new Map<string, HTMLImageElement>();
const inFlightLoads = new Map<string, Promise<CachedImageMeta>>();

const MAX_RETAINED_IMAGES = 30;

export function getCachedImageMeta(url: string | null | undefined): CachedImageMeta | null {
  if (!url) return null;
  return decodedMetaCache.get(url) || null;
}

export function isImageReady(url: string | null | undefined): boolean {
  return Boolean(url && decodedMetaCache.has(url));
}

/**
 * Loads and decodes an image into memory once, returning its natural dimensions.
 * Deduplicates concurrent requests and uses browser caching naturally.
 */
export function preloadTakhtiImage(
  url: string,
  options?: { forceReload?: boolean; priority?: 'high' | 'low' }
): Promise<CachedImageMeta> {
  if (!url) {
    return Promise.reject(new Error('Missing image URL'));
  }

  if (!options?.forceReload) {
    const cached = decodedMetaCache.get(url);
    if (cached) {
      return Promise.resolve(cached);
    }
    const existing = inFlightLoads.get(url);
    if (existing) {
      return existing;
    }
  } else {
    decodedMetaCache.delete(url);
    inFlightLoads.delete(url);
    retainedImageNodes.delete(url);
  }

  const promise = new Promise<CachedImageMeta>((resolve, reject) => {
    const img = new Image();
    img.decoding = 'async';
    if (options?.priority === 'high' && 'fetchPriority' in img) {
      (img as HTMLImageElement & { fetchPriority?: string }).fetchPriority = 'high';
    } else if (options?.priority === 'low' && 'fetchPriority' in img) {
      (img as HTMLImageElement & { fetchPriority?: string }).fetchPriority = 'low';
    }

    const finalize = () => {
      const meta: CachedImageMeta = {
        width: img.naturalWidth > 0 ? img.naturalWidth : 1000,
        height: img.naturalHeight > 0 ? img.naturalHeight : 1414,
      };
      decodedMetaCache.set(url, meta);

      // Keep strong reference to decoded Image objects (bounded) so browser keeps decoded bitmap hot
      if (!retainedImageNodes.has(url)) {
        if (retainedImageNodes.size >= MAX_RETAINED_IMAGES) {
          const oldestKey = retainedImageNodes.keys().next().value;
          if (oldestKey) retainedImageNodes.delete(oldestKey);
        }
        retainedImageNodes.set(url, img);
      }

      inFlightLoads.delete(url);
      resolve(meta);
    };

    img.onload = () => {
      if (typeof img.decode === 'function') {
        img
          .decode()
          .then(finalize)
          .catch(finalize);
      } else {
        finalize();
      }
    };

    img.onerror = () => {
      inFlightLoads.delete(url);
      reject(new Error(`Failed to load image: ${url}`));
    };

    img.src = url;
  });

  inFlightLoads.set(url, promise);
  return promise;
}
