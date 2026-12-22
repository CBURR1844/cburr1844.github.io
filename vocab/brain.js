// Runs the search in its own thread, so typing never stutters, also on a slow phone.
import { openBook } from './book.js';
let book;
addEventListener('message', async ({ data: { n, url, job, args } }) => {
  try {
    book ??= openBook(url);
    const b = await book; postMessage({ n, ok: true, out: job ? await b[job](...args) : true });
  } catch { book = undefined; postMessage({ n, ok: false }); }
});
