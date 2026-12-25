const DEFAULT_TYPES = ['image/jpeg', 'image/png', 'image/gif', 'image/webp', 'image/avif'];

export class ImageError extends Error {
  constructor(code, message, options) {
    super(message, options);
    this.name = 'ImageError';
    this.code = code;
  }
}

// For each <img> that shows a preview: the number of the newest call, and how to free its URL.
const views = new WeakMap();

export async function imgToBlob(source, options = {}) {
  const { types = DEFAULT_TYPES, maxSize = Infinity, view } = options;
  // Files have to be read before the first await, because browsers empty the list later.
  const input = pick(source);
  if (!input) return null;

  const turn = {};
  const previous = view && views.get(view);
  if (view) views.set(view, { ...previous, turn });

  const original = typeof input === 'string' ? await download(input) : input;
  if (original.size > maxSize) {
    throw new ImageError('too-large', `The image is ${original.size} bytes, but the limit is ${maxSize}.`);
  }
  const type = await detectType(original);
  if (!types.includes(type)) {
    throw new ImageError('wrong-type', `Expected ${types.join(', ')}, but got ${type ?? 'something else'}.`);
  }
  // The type a browser reports comes from the file name, so it can be wrong.
  const blob = original.type === type ? original : withType(original, type);

  const url = URL.createObjectURL(blob);
  let open = true;
  const revoke = () => {
    if (open) URL.revokeObjectURL(url);
    open = false;
  };
  try {
    const { width, height } = await measure(url);
    // If a newer image was chosen for the same view in the meantime, that one stays.
    if (view && views.get(view).turn === turn) {
      views.get(view).revoke?.();
      views.set(view, { turn, revoke });
      view.src = url;
    }
    return { blob, url, type, width, height, revoke };
  } catch (error) {
    revoke();
    throw error;
  }
}

/** Returns a Blob, an address, or null if nothing was chosen. */
function pick(source) {
  if (typeof source === 'string') return source;
  if (typeof source?.arrayBuffer === 'function') return source;
  if (source?.tagName === 'IMG') return source.currentSrc || source.src || null;
  const holder = source?.dataTransfer ?? source?.clipboardData ?? source?.target ?? source;
  const files = holder?.files ?? holder;
  if (typeof files?.length !== 'number') {
    throw new TypeError('imgToBlob needs an event, a file input, a File, a Blob, an <img> or an address.');
  }
  return files[0] ?? null;
}

async function download(address) {
  try {
    const response = await fetch(address);
    if (response.ok) return await response.blob();
    throw new Error(`The server answered with status ${response.status}.`);
  } catch (cause) {
    throw new ImageError('not-loaded', 'The image could not be loaded.', { cause });
  }
}

/** Looks at the first bytes, because a file name can say anything. */
async function detectType(blob) {
  const bytes = new Uint8Array(await blob.slice(0, 12).arrayBuffer());
  const text = String.fromCharCode(...bytes);
  if (text.startsWith('\xff\xd8\xff')) return 'image/jpeg';
  if (text.startsWith('\x89PNG\r\n\x1a\n')) return 'image/png';
  if (/^GIF8[79]a/.test(text)) return 'image/gif';
  if (/^RIFF[^]{4}WEBP/.test(text)) return 'image/webp';
  if (/^[^]{4}ftypavi[fs]/.test(text)) return 'image/avif';
  if (text.startsWith('BM')) return 'image/bmp';
  return null;
}

function withType(blob, type) {
  return blob.name === undefined
    ? new Blob([blob], { type })
    : new File([blob], blob.name, { type, lastModified: blob.lastModified });
}

/** Makes sure the browser can really show the image. */
function measure(url) {
  return new Promise((done, fail) => {
    const image = new Image();
    image.onload = () => done({ width: image.naturalWidth, height: image.naturalHeight });
    image.onerror = () => fail(new ImageError('broken', 'The browser could not open this image.'));
    image.src = url;
  });
}
