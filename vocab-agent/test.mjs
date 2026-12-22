// node --test vocab-agent/test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { open, problems, run } from './vocab.mjs';

const lib = await open(), box = fs.mkdtempSync(path.join(os.tmpdir(), 'vocab-'));
const call = async (...argv) => { const got = { out: '', err: '' }, code = await run(argv, { print: s => { got.out += s + '\n'; }, complain: s => { got.err += s + '\n'; } }); return { code, ...got }; };
const file = (name, w) => { const f = path.join(box, name); fs.writeFileSync(f, JSON.stringify(w)); return f; };
const fresh = { id: 'duck-counter', name: 'Duck counter', also: [], what: 'A number that shows how many ducks are on the pond.', like: 'Like a turnstile for ducks.', say: ['how many ducks', 'number of ducks', 'counts the ducks', 'duck number'], ask: 'Show a live number of ducks in the top corner.', use_when: 'The number of ducks matters.', skip_when: 'There is no pond.', seen: ['at the park'], not_the_same_as: {}, sources: ['https://en.wikipedia.org/wiki/Duck'] };

test('finds the word for a messy description', async () => {
  for (const [q, id] of [['popup box', 'modal'], ['90s rustic matted color cartoon', 'retro-anime'], ['make lighting look real', 'global-illumination'], ['dark shade behind text', 'scrim'], ['three lines menu', 'hamburger-menu']]) {
    const r = await call('find', q, '--json'); assert.equal(r.code, 0); assert.ok(JSON.parse(r.out).words.slice(0, 3).some(w => w.id === id), `${q} should give ${id}, got ${JSON.parse(r.out).words.map(w => w.id)}`);
  }
});
test('shows one word by its id or by another name for it', async () => { assert.match((await call('show', 'modal')).out, /^Modal\n/); assert.match((await call('show', 'modal dialog')).out, /^Modal\n/); assert.equal((await call('show', 'no-such-word')).code, 1); });
test('packs several words into one message', async () => { const r = await call('pack', 'modal', 'toast'); assert.match(r.out, /- Modal:/); assert.match(r.out, /- Toast:/); assert.equal((await call('pack', 'modal', 'nope')).code, 1); });
test('every word in the library is complete and has a source', async () => { const r = await call('check'); assert.equal(r.code, 0, r.out); });
test('a complete new word passes', () => assert.deepEqual(problems(fresh, [...lib.words, fresh]), []));
test('a word without a source is turned away', () => { for (const sources of [[], ['http://en.wikipedia.org/wiki/Duck'], ['https://example.com/duck'], ['https://en.wikipedia.org/wiki/Duck', 'trust me']]) { const w = { ...fresh, sources }; assert.ok(problems(w, [...lib.words, w]).some(p => p.startsWith('sources')), String(sources)); } });
test('a finished word is never replaced', async () => {
  const before = JSON.stringify(lib.byId.get('modal'));
  for (const w of [{ ...fresh, id: 'modal' }, { ...fresh, name: 'Modal' }, { ...fresh, also: ['MODAL'] }]) { const r = await call('add', file('again.json', w), '--save', '--drafts', path.join(box, 'drafts')); assert.equal(r.code, 1); assert.match(r.err, /Nothing was saved/); }
  assert.equal(JSON.stringify((await open()).byId.get('modal')), before); assert.ok(!fs.existsSync(path.join(box, 'drafts')));
});
test('add only checks, until you say --save, and never writes over a draft', async () => {
  const f = file('new.json', fresh), drafts = path.join(box, 'drafts'), to = path.join(drafts, 'duck-counter.json');
  assert.match((await call('add', f, '--drafts', drafts)).out, /nothing was saved/); assert.ok(!fs.existsSync(to));
  assert.equal((await call('add', f, '--save', '--drafts', drafts)).code, 0); assert.ok(fs.existsSync(to));
  assert.equal((await call('add', f, '--save', '--drafts', drafts)).code, 1);
});
test('a new word can not take the name of a page or folder of the site', () => { for (const id of ['all', 'list', 'shelf', 'data', 'pic', 'og']) { const w = { ...fresh, id }; assert.ok(problems(w, [...lib.words, w]).some(p => p.startsWith('id')), id); } });
test('a new word can not be another name of a word that is here', () => { const old = lib.byId.get('modal').also[0], w = { ...fresh, name: old }; assert.ok(problems(w, lib.words).some(p => p.includes('already another name of "Modal"')), old); });
test('"also" that is not a list is named, not crashed on', () => { for (const also of ['duck tally', null, 7, undefined]) { const w = { ...fresh, also }; assert.ok(problems(w, [...lib.words, w]).some(p => p.startsWith('also')), String(also)); } });
test('a file saved by Notepad (with a hidden mark at the start) can be read', async () => { const f = path.join(box, 'notepad.json'); fs.writeFileSync(f, '\ufeff' + JSON.stringify({ ...fresh, id: 'duck-tally', name: 'Duck tally' })); const r = await call('add', f, '--drafts', path.join(box, 'drafts')); assert.equal(r.code, 0, r.err); });
test('a word for something that goes wrong is packed without an example to ask for', async () => { const w = lib.words.find(x => x.goes_wrong), r = await call('pack', w.id); assert.equal(r.code, 0); assert.ok(r.out.includes(w.what)); assert.ok(!r.out.includes(w.ask)); });
test('a blank form is not a finished word', async () => { const w = JSON.parse((await call('draft', 'Duck counter')).out); assert.equal(w.id, 'duck-counter'); assert.ok(problems(w, [...lib.words, w]).length > 5); });
test('an unknown command explains the real ones', async () => { const r = await call('explode'); assert.equal(r.code, 1); assert.match(r.err, /vocab\.mjs find/); });
test('an empty or broken file gets a clear message, not a crash', async () => {
  for (const [name, text] of [['null.json', 'null'], ['list.json', '[]'], ['cut-off.json', '{"id":'], ['empty.json', '']]) { const f = path.join(box, name); fs.writeFileSync(f, text); const r = await call('add', f); assert.equal(r.code, 1, name); assert.match(r.err, /not ready|Could not read/, name); }
});
test('works from a folder with a space in its name', () => {
  const here = path.join(box, 'my tools'), at = path.join(here, 'vocab-agent'); fs.cpSync(import.meta.dirname, at, { recursive: true }); fs.cpSync(path.join(import.meta.dirname, '../vocab/data'), path.join(here, 'vocab/data'), { recursive: true }); fs.copyFileSync(path.join(import.meta.dirname, '../vocab/search.js'), path.join(here, 'vocab/search.js'));
  const r = spawnSync(process.execPath, [path.join(at, 'vocab.mjs'), 'show', 'modal'], { encoding: 'utf8' }); assert.equal(r.status, 0, r.stderr); assert.match(r.stdout, /^Modal\n/);
});
