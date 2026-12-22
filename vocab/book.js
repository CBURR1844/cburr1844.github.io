// The book of words: loads the word file once and answers questions about it.
// brain.js runs this away from the page. Old browsers run it on the page.
import { makeSearch, words } from './search.js';

const file = async url => { const r = await fetch(url, { signal: AbortSignal.timeout?.(60000) }); if (!r.ok) throw new Error('no word file'); return r.json(); };
const wait = ms => new Promise(ok => setTimeout(ok, ms, {}));

// a style or a mood is a matter of taste: only its own name makes the duck sure about it
const TASTE = new Set(['art', 'moods', 'drawing']), same = s => words(s).join(' '), isName = (q, e) => [e.name, e.name.replace(/\s*\(.*?\)/g, ''), ...e.aka].some(n => same(n) === same(q));

export async function openBook(url) {
  const { shelves, words: rows } = await file(url);
  const list = rows.map(([id, name, aka, say, what, like, s, rank, marks, more, pron]) => ({ id, name, aka, say, more, what, like, pron, shelf: shelves[s][0], shelfName: shelves[s][1], aisle: shelves[s][2], rank, moves: marks & 1, odd: marks & 2 })); // marks: 1 the picture moves, 2 a word for something that goes wrong
  const find = makeSearch(list), byId = new Map(list.map(e => [e.id, e]));
  // the sentences for your AI are a second file: only a clear answer and the list page need them
  let asks; const askFor = async () => { try { return await (asks ??= file(new URL('ask.json', url))); } catch { asks = undefined; return {}; } }; askFor();
  const slim = ({ id, name, what, like, shelf, shelfName, aisle, moves, odd }, ask) => ({ id, name, what, like, shelf, shelfName, aisle, moves, odd, ...(ask ? { ask } : {}) });
  return {
    async ask(q, limit) {
      const { hits, sure, certain, weak, strange, vague } = find(q, limit), few = hits.length > 0 && hits.length < 4, a = sure || few ? await Promise.race([askFor(), wait(500)]) : {}, e = h => byId.get(h.id); let found = hits.map(e); const first = found[0];
      // under a clear answer, or when there is hardly any: the words that fit nearly as well, then the ones people mix it up with, then the rest
      if (sure || few) found = [...new Set([first, ...hits.filter(h => h.share > .6).map(e), ...(a.near?.[first.id] || []).map(i => byId.get(i)).filter(Boolean), ...found])];
      return { sure, certain: certain && (!TASTE.has(first.shelf) || isName(q, first)), weak, strange, vague, list: found.map((w, i) => slim(w, i === 0 && a.ask?.[w.id])) };
    },
    async get(ids) { const { ask = {} } = await askFor(); return ids.map(i => byId.get(i)).filter(Boolean).map(e => slim(e, ask[e.id])); },
  };
}
