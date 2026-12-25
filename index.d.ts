export type ImageType =
  | 'image/jpeg'
  | 'image/png'
  | 'image/gif'
  | 'image/webp'
  | 'image/avif'
  | 'image/bmp';

export type ImageSource =
  | Blob
  | FileList
  | readonly File[]
  | HTMLInputElement
  | HTMLImageElement
  /** An address: `https:`, `data:` or `blob:`. */
  | string
  /** A `change`, `drop` or `paste` event, also from React. */
  | { readonly target: EventTarget | null };

export interface Options {
  /** Allowed types. Default: JPEG, PNG, GIF, WebP and AVIF. */
  types?: readonly ImageType[];
  /** The largest allowed size in bytes. Default: no limit. */
  maxSize?: number;
  /** An `<img>` that shows the preview. Its previous preview is freed. */
  view?: HTMLImageElement | null;
}

export interface ImageResult {
  /** The image. This is a `File` if the source had a file name. */
  blob: Blob;
  /** An object URL for `<img src>`. */
  url: string;
  /** The real type, read from the image itself. */
  type: ImageType;
  width: number;
  height: number;
  /** Frees the memory of `url`. Safe to call twice. */
  revoke(): void;
}

export type ImageErrorCode = 'wrong-type' | 'too-large' | 'broken' | 'not-loaded';

export class ImageError extends Error {
  readonly code: ImageErrorCode;
}

/**
 * Turns an image into a checked Blob with a preview URL.
 * Resolves to `null` if no file was chosen.
 */
export function imgToBlob(source: ImageSource, options?: Options): Promise<ImageResult | null>;
