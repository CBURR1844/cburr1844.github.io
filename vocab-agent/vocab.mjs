#!/usr/bin/env node
// What's that called? The picture dictionary, from a terminal.
// One file, nothing to install, no account, no key. Needs Node 18 or newer.
//
//   node vocab.mjs find "box that pops up in the middle"
//   node vocab.mjs show modal
//   node vocab.mjs pack modal toast        one message for your AI, from several words
//   node vocab.mjs check                   checks every word in the library
//   node vocab.mjs draft "Word name"       a blank form for a new word
//   node vocab.mjs add my-word.json        checks a new word and saves nothing
//   node vocab.mjs add my-word.json --save keeps it as a draft
//
// Two rules it never breaks: it does not change or delete a finished word,
// and it does not accept a new word without a source you can open.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const LIVE = 'https://cburr1844.github.io/vocab/';
const HERE = import.meta.dirname ?? path.dirname(fileURLToPath(import.meta.url));

/* ---- the library: the folder next door if it is there, the website if not ---- */
export async function open(from) {
  const near = from ?? path.join(HERE, '../vocab'), web = /^https?:/.test(near);
  if (!web && fs.existsSync(path.join(near, 'data/words.json'))) {
    const { makeSearch } = await import(pathToFileURL(path.resolve(near, 'search.js')).href);
    const read = f => fs.existsSync(path.join(near, f)) ? fs.readFileSync(path.join(near, f), 'utf8') : '';
    return library(read('data/words.json'), read('data/find.json'), makeSearch);
  }
  if (from && !web) throw new Error(`There is no library in ${from}.`);
  const get = async f => { const r = await fetch((web ? near.replace(/\/?$/, '/') : LIVE) + f); if (!r.ok) throw new Error(`Could not read ${r.url} (${r.status}).`); return r.text(); };
  const [data, code, extra] = await Promise.all([get('data/words.json'), get('search.js'), get('data/find.json').catch(() => '')]);
  const { makeSearch } = await import('data:text/javascript,' + encodeURIComponent(code));
  return library(data, extra, makeSearch);
}
// The website's search file holds more ways people describe each word. With them, this tool answers like the website.
function library(data, extra, makeSearch) {
  const { words } = JSON.parse(data), more = new Map(extra ? JSON.parse(extra).words.map(w => [w[0], w[9]]) : []);
  return { words, byId: new Map(words.map(w => [w.id, w])), find: makeSearch(words.map(w => ({ ...w, aka: w.also, pron: w.say_it, more: more.get(w.id) }))) };
}

/* ---- what a finished word must have ---- */
const key = s => String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
const KEPT = ['all', 'list', 'data', 'fonts', 'pic', 'shelf', 'og', 'scenes'];
const TEXT = { name: 60, what: 170, like: 240, ask: 420, use_when: 240, skip_when: 240 };
export function problems(w, words) {
  if (!w || typeof w !== 'object' || Array.isArray(w)) return ['the file must hold one word, like the form that "draft" prints'];
  const out = [], others = words.filter(o => o !== w);
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(w.id || '')) out.push('id: use small letters, numbers and dashes, like bottom-sheet');
  for (const [f, max] of Object.entries(TEXT)) { const v = w[f]; if (typeof v !== 'string' || !v.trim() || v.trim() === 'Like') out.push(`${f}: missing`); else if (v.length > max) out.push(`${f}: ${v.length} letters, ${max} at most`); }
  if (!Array.isArray(w.also)) out.push('also: use a list, even an empty one');
  const full = l => Array.isArray(l) ? l.filter(x => String(x).trim()).length : 0;
  if (full(w.say) < 4) out.push('say: write at least 4 ways a beginner would describe it');
  if (!full(w.seen)) out.push('seen: name at least one place where people meet it');
  if (!Array.isArray(w.sources)) return [...out, 'sources: use a list with at least one https address that explains the word'];
  const good = w.sources.filter(s => { try { const u = new URL(s); return u.protocol === 'https:' && u.hostname.includes('.') && !/(^|\.)example\.(com|org|net)$/.test(u.hostname); } catch { return false; } });
  if (!good.length) out.push('sources: at least one https address that explains the word');
  else if (good.length < w.sources.length) out.push('sources: every one must be a real https address');
  if (others.some(o => o.id === w.id)) out.push(`id: "${w.id}" is taken`);
  if (KEPT.includes(w.id)) out.push(`id: "${w.id}" is the name of a page or folder of the site`);
  const mine = new Set([w.name, ...(Array.isArray(w.also) ? w.also : [])].filter(Boolean).map(key)), me = key(w.name || '');
  for (const o of others) { if (mine.has(key(o.name))) out.push(`name: the library already has "${o.name}" (${o.id})`); else if (!words.includes(w) && (o.also || []).some(a => key(a) === me)) out.push(`name: "${w.name}" is already another name of "${o.name}" (${o.id})`); }
  for (const id of Object.keys(w.not_the_same_as || {})) if (id !== w.id && !words.some(o => o.id === id)) out.push(`not_the_same_as: there is no word "${id}"`);
  return out;
}

/* ---- the commands ---- */
const line = w => `${w.name}\n  ${w.what}\n  ${w.like}`;
const blank = name => ({ id: key(name).replace(/ /g, '-'), name, also: [], what: '', like: 'Like ', say: ['', '', '', ''], ask: '', use_when: '', skip_when: '', seen: [''], not_the_same_as: {}, sources: ['https://'] });

const DO = {
  find(lib, [...q], o) {
    const text = q.join(' '); if (!text) return fail('Say what it looks like or does: find "box that pops up"');
    const { hits, sure, certain, weak } = lib.find(text, 6), list = hits.map(h => lib.byId.get(h.id));
    if (o.json) { print(JSON.stringify({ query: text, sure, weak, words: list }, null, 2)); return list.length ? 0 : 1; }
    if (!list.length) return fail('Nothing fits. Try the shape, the place, or what it does.');
    const [best, ...rest] = list;
    print(certain ? "That's called" : sure ? "I think that's called" : weak ? "I'm not sure this one is in here. The closest word is" : 'The closest word is'); print(`\n${line(best)}\n\n  Tell your AI: ${best.ask}\n  ${LIVE}${best.id}/`);
    if (rest.length) print(`\nAlso close\n${rest.map(w => `  ${w.id.padEnd(26)} ${w.what}`).join('\n')}`);
    return 0;
  },
  show(lib, [id], o) {
    const w = lib.byId.get(id) ?? lib.words.find(x => [x.name, ...x.also].some(n => key(n) === key(id || ''))); if (!w) return fail(`There is no word "${id}". Try: find "${id}"`);
    if (o.json) { print(JSON.stringify(w, null, 2)); return 0; }
    print(`${line(w)}${w.good_to_know ? `\n  Good to know: ${w.good_to_know}` : ''}\n${w.say_it ? `\n  Say it: ${w.say_it}` : ''}${w.also.length ? `\n  Also called: ${w.also.join(', ')}` : ''}\n  Use it when: ${w.use_when}\n  Skip it when: ${w.skip_when}\n  Where to see it: ${w.seen.join('; ')}\n  Tell your AI: ${w.ask}\n  Check it: ${w.sources.join('  ')}\n  ${LIVE}${w.id}/`);
    return 0;
  },
  pack(lib, ids) {
    const list = ids.map(i => lib.byId.get(i)), gone = ids.filter((_, i) => !list[i]); if (!ids.length || gone.length) return fail(gone.length ? `There is no word "${gone[0]}".` : 'Name the words: pack modal toast');
    print(`I am making something and want these in it:\n\n${list.map(w => `- ${w.name}: ${w.what}${w.goes_wrong ? '' : ` For example: ${w.ask}`}`).join('\n')}`); return 0;
  },
  check(lib, _, o) {
    const bad = lib.words.map(w => [w.id, problems(w, lib.words)]).filter(([, p]) => p.length);
    if (o.json) print(JSON.stringify({ ok: !bad.length, words: lib.words.length, problems: Object.fromEntries(bad) }, null, 2));
    else print(bad.length ? bad.map(([id, p]) => `${id}\n  ${p.join('\n  ')}`).join('\n') : `All ${lib.words.length} words are complete, and every one has a source.`);
    return bad.length ? 1 : 0;
  },
  draft(lib, [...n]) { const name = n.join(' '); if (!name) return fail('Give it a name: draft "Bottom sheet"'); print(JSON.stringify(blank(name), null, 2)); return 0; },
  add(lib, [file], o) {
    if (!file) return fail('Name the file: add my-word.json');
    let w; try { w = JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '')); } catch (e) { return fail(`Could not read ${file}: ${e.message}`); }
    const p = problems(w, lib.words); if (p.length) return fail(`"${w?.name || file}" is not ready.\n  ${p.join('\n  ')}\nNothing was saved.`);
    if (!o.save) { print(`"${w.name}" is ready. This was only a check, so nothing was saved. Add --save to keep it as a draft.`); return 0; }
    const to = path.join(o.drafts ?? path.join(HERE, 'drafts'), `${w.id}.json`); if (fs.existsSync(to)) return fail(`There is already a draft at ${to}. Rename or remove it yourself first.`);
    fs.mkdirSync(path.dirname(to), { recursive: true }); fs.writeFileSync(to, JSON.stringify(w, null, 2) + '\n', { flag: 'wx' });
    print(`Saved as a draft: ${to}\nA person still has to read it, open its source and add it to the library.`); return 0;
  },
};
let print = s => console.log(s), complain = s => console.error(s);
const fail = s => { complain(s); return 1; };

export async function run(argv, out) {
  if (out) { print = out.print; complain = out.complain; }
  const o = {}, rest = [];
  for (let i = 0; i < argv.length; i++) { const a = argv[i]; if (a === '--json' || a === '--save') o[a.slice(2)] = true; else if (a === '--from' || a === '--drafts') o[a.slice(2)] = argv[++i]; else rest.push(a); }
  const [name, ...args] = rest;
  if (!Object.hasOwn(DO, name ?? '')) { complain(fs.readFileSync(new URL(import.meta.url), 'utf8').split('\n').filter(l => l.startsWith('//   node')).map(l => l.slice(5)).join('\n')); return name && name !== 'help' ? 1 : 0; }
  try { return DO[name](await open(o.from), args, o); } catch (e) { return fail(e.message); }
}
if (process.argv[1] && fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url))) process.exitCode = await run(process.argv.slice(2));
