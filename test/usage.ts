import { imgToBlob, ImageError, type ImageResult } from 'img-to-blob-with-view';

const input = document.querySelector<HTMLInputElement>('input')!;
input.addEventListener('change', async (event) => {
  const image: ImageResult | null = await imgToBlob(event, {
    types: ['image/png'],
    maxSize: 5_000_000,
    view: document.querySelector('img'),
  });
  image?.blob.arrayBuffer();
  // @ts-expect-error It can be null.
  image.url;
});
document.addEventListener('drop', (event) => imgToBlob(event));
document.addEventListener('paste', (event) => imgToBlob(event));
imgToBlob(input);
imgToBlob(input.files!);
imgToBlob('https://example.com/a.png').catch((error) => {
  if (error instanceof ImageError && error.code === 'too-large') return;
});
// @ts-expect-error SVG is not supported.
imgToBlob(input, { types: ['image/svg+xml'] });
// @ts-expect-error
imgToBlob(5);
