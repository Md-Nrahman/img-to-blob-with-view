# img-to-blob-with-view

Turn a picked, dropped or pasted image into a checked `Blob`, and show a preview.

```sh
npm install img-to-blob-with-view
```

```js
import { imgToBlob } from 'img-to-blob-with-view';

input.addEventListener('change', async (event) => {
  const image = await imgToBlob(event, { view: document.querySelector('img') });
  if (image) await fetch('/upload', { method: 'POST', body: image.blob });
});
```

- **Checks the real content.** A text file renamed to `photo.png` is refused, and so is a damaged image.
- **Frees old previews.** Each new preview in the same `<img>` releases the memory of the one before.
- **Keeps the newest choice.** If someone picks two images quickly, the preview always shows the last one.
- **Small.** One file with no dependencies, and TypeScript types are included.

## React

```jsx
import { useRef, useState } from 'react';
import { imgToBlob } from 'img-to-blob-with-view';

const messages = {
  'wrong-type': 'Please choose a JPEG, PNG, GIF, WebP or AVIF image.',
  'too-large': 'Please choose an image under 5 MB.',
  broken: 'This image seems to be damaged.',
};

export function ImagePicker({ onPick }) {
  const view = useRef(null);
  const [error, setError] = useState('');

  async function handleChange(event) {
    setError('');
    try {
      const image = await imgToBlob(event, { view: view.current, maxSize: 5_000_000 });
      if (image) onPick(image.blob);
    } catch (error) {
      setError(messages[error.code] ?? 'Something went wrong.');
    }
  }

  return (
    <>
      <input type="file" accept="image/*" onChange={handleChange} />
      <img ref={view} alt="" />
      <p role="alert">{error}</p>
    </>
  );
}
```

## `imgToBlob(source, options?)`

**`source`** can be:

- a `change`, `drop` or `paste` event
- a file input, a `FileList`, a `File` or a `Blob`
- an `<img>` element or an address (`https:`, `data:` or `blob:`)

If there are several files, the first one is used.

| Option | What it does |
| --- | --- |
| `types` | Allowed types. Default: `image/jpeg`, `image/png`, `image/gif`, `image/webp` and `image/avif`. `image/bmp` can be added. |
| `maxSize` | The largest allowed size in bytes. |
| `view` | An `<img>` that shows the preview. |

It resolves to `null` if no file was chosen, and otherwise to:

| Property | |
| --- | --- |
| `blob` | The image as a `Blob`, or a `File` if it had a name. |
| `url` | An object URL for `<img src>`. |
| `type` | The real type, such as `image/png`. |
| `width`, `height` | The size in pixels. |
| `revoke()` | Frees the memory of `url`. |

If you don't use `view`, call `revoke()` when you no longer show the image. With `view`, call it when you remove the `<img>`.

## Errors

If something is wrong with the image, it throws an `ImageError` with a `code`:

| Code | Meaning |
| --- | --- |
| `wrong-type` | Not an image, or a type that isn't allowed. |
| `too-large` | Larger than `maxSize`. |
| `broken` | The browser can't open the image. |
| `not-loaded` | The address could not be loaded. |

## Good to know

- It runs in browsers only, but importing it on a server is safe.
- Images from another website only load if that website allows it with CORS.
- SVG isn't supported, because SVG files can contain scripts.
- Checks in the browser are for your users' convenience. Always check uploads on your server too.

## Coming from version 1

Version 1 exported nothing because of a typo, so there is nothing to migrate. Use `imgToBlob` as shown above.

## License

ISC
