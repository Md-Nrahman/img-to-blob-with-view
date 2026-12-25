import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, beforeEach, test } from 'node:test';
import puppeteer from 'puppeteer-core';

const library = await readFile(new URL('../index.js', import.meta.url));
let server, browser, page, dir, origin;

before(async () => {
  dir = await mkdtemp(join(tmpdir(), 'img-to-blob-'));
  server = createServer((request, response) => {
    if (request.url === '/index.js') {
      response.writeHead(200, { 'content-type': 'text/javascript' }).end(library);
    } else if (request.url === '/') {
      response
        .writeHead(200, { 'content-type': 'text/html' })
        .end('<!doctype html><input type="file"><img id="view">');
    } else {
      response.writeHead(404).end();
    }
  }).listen(0, '127.0.0.1');
  await new Promise((done) => server.once('listening', done));
  origin = `http://127.0.0.1:${server.address().port}`;
  browser = await puppeteer.launch({ channel: 'chrome' });
});

after(async () => {
  await browser?.close();
  server?.close();
  await rm(dir, { recursive: true, force: true, maxRetries: 5 });
});

beforeEach(async () => {
  await page?.close();
  page = await browser.newPage();
  await page.goto(origin);
  await page.evaluate(async () => {
    Object.assign(window, await import('/index.js'));
    window.draw = (type, width = 4, height = 3) => {
      const canvas = Object.assign(document.createElement('canvas'), { width, height });
      canvas.getContext('2d').fillRect(0, 0, 2, 2);
      return new Promise((done) => canvas.toBlob(done, type));
    };
    window.view = document.querySelector('#view');
    window.fails = (promise) => promise.then(() => 'it worked', (error) => error.code ?? error.name);
    window.isOpen = (url) => fetch(url).then(() => true, () => false);
  });
});

test('turns a picked file into a blob and shows it', async () => {
  const bytes = await page.evaluate(async () => [...new Uint8Array(await (await draw('image/png')).arrayBuffer())]);
  // An upper case extension was refused by version 1.
  const path = join(dir, 'PHOTO.PNG');
  await writeFile(path, Buffer.from(bytes));
  await page.evaluate(() => {
    document.querySelector('input').addEventListener('change', (event) => {
      window.result = imgToBlob(event, { view });
      event.target.value = '';
    });
  });
  await (await page.$('input')).uploadFile(path);
  await page.waitForFunction(() => window.result);
  const result = await page.evaluate(async () => {
    const { blob, url, type, width, height } = await window.result;
    return { name: blob.name, size: blob.size, type, width, height, shown: view.src === url };
  });
  assert.deepEqual(result, {
    name: 'PHOTO.PNG', size: bytes.length, type: 'image/png', width: 4, height: 3, shown: true,
  });
});

test('accepts files, blobs, events, <img> elements and addresses', async () => {
  const types = await page.evaluate(async () => {
    const blob = await draw('image/jpeg');
    const file = new File([blob], 'a.jpg', { type: 'image/jpeg' });
    const transfer = new DataTransfer();
    transfer.items.add(file);
    const input = document.querySelector('input');
    input.files = transfer.files;
    view.src = URL.createObjectURL(blob);
    const sources = [
      blob, file, transfer.files, [file], input, view, view.src,
      { target: input },
      new DragEvent('drop', { dataTransfer: transfer }),
      new ClipboardEvent('paste', { clipboardData: transfer }),
      'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==',
    ];
    return Promise.all(sources.map(async (source) => (await imgToBlob(source)).type));
  });
  assert.deepEqual(types, [...Array(10).fill('image/jpeg'), 'image/gif']);
});

test('resolves to null if nothing was chosen', async () => {
  const result = await page.evaluate(() =>
    Promise.all([imgToBlob(document.querySelector('input')), imgToBlob([]), imgToBlob(new DragEvent('drop', { dataTransfer: new DataTransfer() }))]),
  );
  assert.deepEqual(result, [null, null, null]);
});

test('goes by the content, not by the name', async () => {
  const result = await page.evaluate(async () => {
    const webp = await draw('image/webp');
    const { blob, type } = await imgToBlob(new File([webp], 'a.jpg', { type: 'image/jpeg', lastModified: 5 }));
    return {
      type, blob: blob.type, name: blob.name, lastModified: blob.lastModified,
      html: await fails(imgToBlob(new File(['<script>'], 'a.png', { type: 'image/png' }))),
      svg: await fails(imgToBlob(new Blob(['<svg xmlns="http://www.w3.org/2000/svg"/>'], { type: 'image/svg+xml' }))),
      empty: await fails(imgToBlob(new Blob([]))),
    };
  });
  assert.deepEqual(result, {
    type: 'image/webp', blob: 'image/webp', name: 'a.jpg', lastModified: 5,
    html: 'wrong-type', svg: 'wrong-type', empty: 'wrong-type',
  });
});

test('explains every kind of failure with a code', async () => {
  const result = await page.evaluate(async () => {
    const png = await draw('image/png');
    return [
      await fails(imgToBlob(png, { types: ['image/jpeg'] })),
      await fails(imgToBlob(png, { maxSize: 10 })),
      await fails(imgToBlob(png.slice(0, 20))),
      await fails(imgToBlob('/missing.png')),
      await fails(imgToBlob(undefined)),
      await fails(imgToBlob({})),
      await fails(imgToBlob(png, { maxSize: png.size })),
    ];
  });
  assert.deepEqual(result, [
    'wrong-type', 'too-large', 'broken', 'not-loaded', 'TypeError', 'TypeError', 'it worked',
  ]);
});

test('frees preview URLs', async () => {
  const result = await page.evaluate(async () => {
    const first = await imgToBlob(await draw('image/png'), { view });
    const second = await imgToBlob(await draw('image/png'), { view });
    const failed = await fails(imgToBlob(new Blob(['x']), { view }));
    const states = [await isOpen(first.url), await isOpen(second.url), view.src === second.url, failed];
    second.revoke();
    second.revoke();
    return [...states, await isOpen(second.url)];
  });
  assert.deepEqual(result, [false, true, true, 'wrong-type', false]);
});

test('frees the URL of a broken image', async () => {
  const open = await page.evaluate(async () => {
    const urls = [];
    const create = URL.createObjectURL;
    URL.createObjectURL = (blob) => (urls.push(create.call(URL, blob)), urls.at(-1));
    await fails(imgToBlob((await draw('image/png')).slice(0, 20)));
    return Promise.all(urls.map(isOpen));
  });
  assert.deepEqual(open, [false]);
});

test('keeps the newest image if an older one finishes later', async () => {
  const result = await page.evaluate(async () => {
    const [slow, fast] = [await draw('image/png'), await draw('image/png')];
    const read = slow.arrayBuffer;
    const slice = slow.slice;
    slow.slice = (...range) => {
      const part = slice.apply(slow, range);
      part.arrayBuffer = () => new Promise((done) => setTimeout(done, 200)).then(() => read.call(part));
      return part;
    };
    const [older, newer] = await Promise.all([imgToBlob(slow, { view }), imgToBlob(fast, { view })]);
    return [view.src === newer.url, view.src === older.url, await isOpen(newer.url)];
  });
  assert.deepEqual(result, [true, false, true]);
});
