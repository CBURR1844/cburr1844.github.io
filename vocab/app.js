// What's that called? Search, the talking duck, "point at it", and my list.
// Everything runs in the browser. Nothing you type leaves this page.
import { card, pic, esc } from './card.js';

const root = document.documentElement, body = document.body, base = body.dataset.base, front = body.classList.contains('home');
const $ = (s, el = document) => el.querySelector(s), $$ = (s, el = document) => [...el.querySelectorAll(s)];
const store = { get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } } };
let sayT; const live = $('#live');
function say(t, wait = 0) { clearTimeout(sayT); sayT = setTimeout(() => { live.textContent = ''; requestAnimationFrame(() => { live.textContent = t; }); }, wait); }
const NOT_LOADED = 'The words did not load. Check your connection, then try again.';

/* ---- where you were, kept with the page so that Back brings you there ---- */
const was = () => (history.state && typeof history.state === 'object' ? history.state : {});
const keep = more => { try { history.replaceState({ ...was(), ...more }, ''); } catch { /* the browser wants a rest */ } };
document.addEventListener('click', e => { const a = e.target.closest('a[href]'); if (!front || !a || a.getAttribute('href').startsWith('#')) return; if (addrQ !== null) address(addrQ, true); keep({ y: scrollY, open: e.detail ? '' : a.getAttribute('href') }); }, true);

/* ---- motion: one switch for everything ---- */
const less = matchMedia('(prefers-reduced-motion: reduce)');
const calm = () => less.matches || root.classList.contains('calm');
function settle() {
  const off = root.classList.contains('calm'), c = calm();
  for (const i of $$('img[data-moves]')) { const s = i.getAttribute('src').replace(/(-still)?\.svg$/, c ? '-still.svg' : '.svg'); if (s !== i.getAttribute('src')) i.src = s; }
  for (const b of $$('[data-motion]')) { b.hidden = less.matches; ($('span', b) || b).textContent = off ? 'Play motion' : 'Pause motion'; }
}
less.addEventListener('change', () => settle());
document.addEventListener('click', e => {
  if (!e.target.closest('[data-motion]')) return;
  const off = root.classList.toggle('calm'); try { localStorage.setItem('vocab-motion', off ? 'off' : 'on'); } catch { /* fine */ }
  settle(); demo.check(); tour.check();
});

/* ---- menu ---- */
const menu = $('#menu');
$('.menu-btn')?.addEventListener('click', () => menu.showModal());
menu?.addEventListener('click', e => { if (e.target.closest('a')) return menu.close(); if (e.target !== menu) return; const r = menu.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) menu.close(); });

/* ---- the words, loaded when someone is about to search. The search has its own thread. ---- */
const book = (() => {
  let worker, here, n = 0; const waiting = new Map(), url = new URL(base + 'data/find.json', location).href;
  const onPage = ({ job, args }) => (here ??= import('./book.js').then(m => m.openBook(url)).catch(e => { here = undefined; throw e; })).then(b => job ? b[job](...args) : true);
  const toPage = () => { worker = null; for (const [k, w] of [...waiting]) { waiting.delete(k); onPage(w).then(w.yes, w.no); } };
  function start() {
    try { worker = new Worker(new URL('./brain.js', import.meta.url), { type: 'module' }); } catch { worker = null; return; }
    worker.addEventListener('message', ({ data }) => { const w = waiting.get(data.n); if (!w) return; waiting.delete(data.n); if (data.ok) w.yes(data.out); else w.no(new Error('no words')); });
    worker.addEventListener('error', toPage);
  }
  const call = (job, ...args) => { if (worker === undefined) start(); if (!worker) return onPage({ job, args }); return new Promise((yes, no) => { waiting.set(++n, { yes, no, job, args }); worker.postMessage({ n, url, job, args }); }); };
  return { warm: () => call('').catch(() => {}), ask: (q, limit) => call('ask', q, limit), get: ids => call('get', ids) };
})();

/* ---- my list ---- */
const readMine = () => { const l = store.get('vocab-list', []); return Array.isArray(l) ? [...new Set(l.filter(x => typeof x === 'string'))] : []; };
let mine = readMine(), redraw = () => {};
function marks(el = document) {
  for (const b of $$('[data-add]', el)) { const on = mine.includes(b.dataset.add); b.setAttribute('aria-pressed', on); const t = $('span', b); if (!t) continue; t.textContent = on ? 'On my list' : 'Add to my list'; const see = b.nextElementSibling?.matches('.see-list') ? b.nextElementSibling : null; if (on && !see) b.insertAdjacentHTML('afterend', `<a class="see-list" href="${base}list/">See my list</a>`); else if (!on) see?.remove(); }
  for (const c of $$('[data-count]')) { c.textContent = mine.length; c.hidden = !mine.length; }
}
const setMine = l => { const old = mine; mine = l = [...new Set(l)]; const ok = store.set('vocab-list', l); if (!ok) mine = old; marks(); return ok; };
const NO_SAVE = 'Your browser does not let this page save a list.';
function note(text) { let p = $('.flash'); if (!p) { p = document.createElement('p'); p.className = 'flash'; p.setAttribute('aria-hidden', 'true'); body.append(p); } p.textContent = text; p.hidden = false; clearTimeout(p.t); p.t = setTimeout(() => { p.hidden = true; }, 5000); say(text); }
document.addEventListener('click', e => {
  const b = e.target.closest('[data-add]'); if (!b) return;
  e.preventDefault(); const id = b.dataset.add; mine = readMine(); if (!setMine(mine.includes(id) ? mine.filter(x => x !== id) : [...mine, id])) return note(NO_SAVE);
  used(); if (!calm() && mine.includes(id)) { b.animate([{ transform: 'scale(.8)' }, { transform: 'scale(1.18)' }, { transform: 'none' }], { duration: 380, easing: 'ease-out' }); $('.mine')?.animate([{ transform: 'none' }, { transform: 'translateY(-5px)' }, { transform: 'none' }], { duration: 380, easing: 'ease-out' }); }
  say(mine.includes(id) ? 'Added to my list.' : 'Taken off my list.');
});
addEventListener('storage', e => { if (e.key === 'vocab-list' || e.key === null) { mine = readMine(); marks(); redraw(); } }); // changed in another tab
addEventListener('pageshow', e => { if (!e.persisted) return; let off = false; try { off = localStorage.getItem('vocab-motion') === 'off'; } catch { /* fine */ } root.classList.toggle('calm', off); mine = readMine(); marks(); settle(); redraw(); }); // Safari brings a page back the way it was left

/* ---- copy ---- */
document.addEventListener('click', async e => {
  const b = e.target.closest('[data-copy]'); if (!b) return;
  const src = $(b.dataset.copy), text = src.value ?? src.textContent, label = $('span', b) || b, before = b.dataset.was ||= label.textContent; let ok = true; used(); // before the wait: the next question can come right after
  try { await navigator.clipboard.writeText(text.trim()); } catch { const r = document.createRange(); r.selectNodeContents(src); const s = getSelection(); s.removeAllRanges(); s.addRange(r); ok = document.execCommand?.('copy'); }
  label.textContent = ok ? 'Copied' : 'Selected. Now copy it.'; b.classList.toggle('done', !!ok); say(label.textContent); clearTimeout(b.t); b.t = setTimeout(() => { label.textContent = before; b.classList.remove('done'); }, 2200);
});

// a link to the word on this page
document.addEventListener('click', async e => {
  const b = e.target.closest('[data-here]'); if (!b) return; const url = location.origin + location.pathname, s = $('span', b), was = b.dataset.was ||= s.textContent;
  try { await navigator.clipboard.writeText(url); s.textContent = 'Link copied'; say('Link copied'); clearTimeout(b.t); b.t = setTimeout(() => { s.textContent = was; }, 2200); } catch { prompt('Copy this link', url); }
});

/* ---- asking ---- */
const form = $('.say-bar'), box = $('#q'), wipe = $('.wipe'), quick = $('.quick'), out = $('#results'), rest = $('.browse'), bubble = $('.bubble'), duck = $('.pond .duck'), hintEl = $('#hint');
box?.addEventListener('focus', () => { book.warm(); demo.stop(); });
form?.addEventListener('pointerenter', () => book.warm(), { once: true });
if (front) (window.requestIdleCallback || setTimeout)(() => book.warm(), { timeout: 2500 });

const COPY = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 9V6A2 2 0 0 1 11 4H18A2 2 0 0 1 20 6V13A2 2 0 0 1 18 15H15M6 9H13A2 2 0 0 1 15 11V18A2 2 0 0 1 13 20H6A2 2 0 0 1 4 18V11A2 2 0 0 1 6 9Z"/></svg>', SHUT = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6L18 18M18 6L6 18"/></svg>';
const bestHtml = (e, certain, others) => `<article class="best w-${e.aisle}"><div class="best-a"><a class="best-pic" href="${base}${e.id}/" tabindex="-1" aria-hidden="true">${pic(e, base, { lazy: false, calm: calm() })}</a><div class="like"><img class="duck tiny" src="${base}duck.svg" alt="" width="320" height="270"><p>${esc(e.like)}</p></div></div>
<div class="best-b"><div class="best-name"><p>${certain ? 'That’s called' : 'I think that’s called'}</p>${others ? '<button type="button" class="not-it" data-close>Not it?<span> See close matches</span></button>' : ''}<h2><a href="${base}${e.id}/">${esc(e.name)}</a></h2></div><p class="what">${esc(e.what)}</p><section class="tell"><h3>Tell your AI</h3><button type="button" class="copy" data-copy="#best-ask">${COPY}<span>Copy</span></button><p id="best-ask">${esc(e.ask || `Use a ${e.name}.`)}</p><p class="tip">This is an example. Change the details to fit yours.</p></section><div class="do"><button type="button" class="keep" data-add="${e.id}" aria-pressed="false"><span>Add to my list</span></button><a class="all-of-it" href="${base}${e.id}/">When to use it, and look-alikes</a></div></div></article>`;
// the shelves that hold most of the answers, and the pictures: the way on when the word itself is not here
function nearShelves(list, lost) {
  const sum = new Map(); list.slice(0, 12).forEach((e, i) => { const s = sum.get(e.shelf) || { e, n: 0 }; s.n += 1 / (i + 2); sum.set(e.shelf, s); });
  const top = [...sum.values()].sort((a, b) => b.n - a.n).slice(0, 3).map(({ e }) => `<li><a class="w-${e.aisle}" href="${base}shelf/${e.shelf}/">${esc(e.shelfName)}</a></li>`), more = lost ? ['<li><a class="w-parts" href="./#point">Point at it in a picture</a></li>', ...(top.length ? [] : ['<li><a class="w-parts" href="./#look">Browse by topic</a></li>'])] : [];
  return `<nav class="near" aria-label="Other ways to find it"><h2>${lost ? 'Or find it with your eyes' : 'Or look through a whole topic'}</h2><ul>${[...more, ...top].join('')}</ul></nav>`;
}
const mail = q => `mailto:cramirez18444@gmail.com?subject=A%20word%20is%20missing&body=${encodeURIComponent('I was looking for: ' + q)}`;
const WAYS = [['What it looks like', 'gray boxes while it loads'], ['What it does', 'slides up from the bottom'], ['Where you saw it', 'the dots when a friend is typing']];
const tips = (q, strange) => `${strange ? '<p>Check the spelling, and use English if you can.</p>' : q.split(' ').length > 12 ? '<p>Try just the main part, in a few words.</p>' : ''}<ul class="ways">${WAYS.map(([t, e]) => `<li class="w-parts"><b>${t}</b><button type="button" data-try="${esc(e)}">“${esc(e)}”</button></li>`).join('')}</ul>`;
const missing = q => `<p class="missing">Still nothing? <a href="${esc(mail(q))}">Email me what you were looking for</a> and I can add it.</p>`;
let shown = '', turn = 0, asking = false, busy = null, more = false;
function talk(html, mood) { if (!bubble) return; bubble.innerHTML = html; duck.dataset.mood = mood; hop(mood); }
function hop(mood) { if (calm() || !duck) return; const k = mood === 'found' ? [{ transform: 'none' }, { transform: 'translateY(-22px) rotate(-5deg)' }, { transform: 'none' }] : mood === 'lost' ? [{ transform: 'none' }, { transform: 'rotate(9deg)' }, { transform: 'rotate(-9deg)' }, { transform: 'none' }] : [{ transform: 'none' }, { transform: 'rotate(-7deg)' }, { transform: 'none' }]; duck.animate(k, { duration: 520, easing: 'ease-out' }); }

async function ask(q, { quiet = false } = {}) {
  const t = ++turn; let got;
  const wait = setTimeout(() => { if (t !== turn) return; if (front) { mode(true); if (!out.innerHTML) { out.innerHTML = '<div class="wrap none" role="status"><p>One moment. Loading the words.</p></div>'; talk('<div class="word"><b>Let me look.</b></div>', 'unsure'); } } else if (quick.hidden) { quick.innerHTML = '<p>One moment. Loading the words.</p>'; quick.hidden = false; } }, 250);
  while (busy) { await busy; if (t !== turn) { clearTimeout(wait); return; } } // one question at a time, and always the newest
  const job = book.ask(q, 36); busy = job.catch(() => {}).then(() => { busy = null; });
  try { got = await job; } catch {
    clearTimeout(wait); if (t !== turn) return; const again = `<p>${NOT_LOADED}</p><p><button type="button" class="go" data-again>Try again</button></p>`;
    if (front) { mode(true); shown = ''; out.innerHTML = `<div class="wrap none">${again}</div>`; talk('<div class="word"><b>That did not load.</b></div>', 'lost'); } else { quick.innerHTML = again; quick.hidden = false; }
    say(NOT_LOADED); return;
  }
  clearTimeout(wait); if (t !== turn) return;
  const { sure, certain, weak, strange, vague, list } = got;
  if (!front) return drop(q, got);
  mode(true);
  const kind = !list.length ? 'none' : certain ? 'certain' : sure ? 'sure' : weak ? 'weak' : 'some', key = kind + (list.length ? '' : q) + (strange ? '?' : vague ? '…' : '') + list.map(e => e.id).join();
  seen(); if (key === shown) { $('.missing a', out)?.setAttribute('href', mail(q)); return true; } // the same answer: nothing jumps
  shown = key;
  const cards = l => `<div class="cards">${l.map(e => card(e, base, { calm: calm() })).join('')}</div>`;
  if (kind === 'none' || kind === 'weak') {
    const none = kind === 'none', words = vague ? 'Tell me a bit more.' : none ? 'I don’t know that one yet.' : 'I’m not sure.', ask2 = vague ? 'Any of these helps' : 'Say it another way';
    out.innerHTML = `<div class="wrap none">${none ? `<p class="sorry">${words}</p><h2>${ask2}</h2>${tips(q, strange)}` : `<h2>${list.length > 1 ? 'Is it one of these?' : 'Is it this one?'}</h2>${cards(list.slice(0, 8))}<h3>${list.length > 1 ? 'None of these?' : 'Not it?'} Say it another way</h3>${tips(q, strange)}`}${nearShelves(list, true)}${vague ? '' : missing(q)}</div>`;
    marks(out); talk(`<div class="word"><b>${words}</b></div>`, vague ? 'unsure' : 'lost'); if (!quiet) say(none ? `${words} ${ask2}.` : `${words} The closest is ${list[0].name}.`, 700); return true;
  }
  const [first, ...others] = list, tail = sure ? others : list, some = more ? tail.length : 12;
  out.innerHTML = `<div class="wrap">${sure ? bestHtml(first, certain, others.length) : ''}${tail.length ? `<h2 class="more${sure ? '' : ' first'}" id="close" tabindex="-1">${sure ? 'Not it? Maybe one of these' : 'Which one is yours?'}</h2>${cards(tail.slice(0, some))}${tail.length > some ? '<button type="button" class="more-btn">Show more</button>' : ''}` : ''}${nearShelves(list)}</div>`;
  $('.more-btn', out)?.addEventListener('click', ev => { const g = $('.cards', out), at = g.children.length; g.insertAdjacentHTML('beforeend', tail.slice(at).map(e => card(e, base, { calm: calm() })).join('')); ev.currentTarget.remove(); marks(out); more = true; keep({ more }); g.children[at]?.querySelector('a').focus(); });
  marks(out);
  if (sure) talk(`<div class="word"><b>${certain ? 'I know that one.' : 'I think it’s this one.'}</b></div>`, 'found'); else talk('<div class="word"><b>Which one is yours?</b></div>', 'unsure');
  if (!quiet) say(sure ? `${certain ? 'That’s called' : 'I think that’s called'} ${first.name}.${others.length ? ` ${others.length === 1 ? 'One other possible word' : `${others.length} other possible words`} below.` : ''}` : `${list.length} words could fit. The first is ${first.name}.`, 700);
  if (sure && !first.ask) book.get([first.id]).then(([w]) => { const p = $('#best-ask', out); if (p && w?.ask && $(`[data-add="${first.id}"]`, p.closest('.best'))) p.textContent = w.ask; }).catch(() => {}); // the sentence comes in its own file, sometimes a little later
  return true;
}
out?.addEventListener('click', e => { if (!e.target.closest('[data-close]')) return; const h = $('#close', out); h.scrollIntoView({ block: 'start', behavior: calm() ? 'instant' : 'smooth' }); h.focus({ preventScroll: true }); });
function mode(on) {
  if (!front || on === asking) return; asking = on;
  body.classList.toggle('asking', on); out.hidden = !on; rest.hidden = on; demo.check();
  if (on) scrollTo({ top: 0, behavior: 'instant' }); else { clearTimeout(settled); shown = ''; out.innerHTML = ''; delete duck.dataset.mood; demo.reset(); tour.again(); }
  grow();
}
function drop(q, { list, certain, weak, strange, vague }) { // the short list under the search box on inner pages
  if (!list.length) { const words = vague ? 'Tell me a bit more.' : 'I don’t know that one yet.'; quick.innerHTML = `<p>${words} ${strange ? 'Check the spelling, and use English if you can.' : 'Try what it looks like or what it does.'}</p>`; quick.hidden = false; say(words, 700); return; }
  const l = list.slice(0, 5);
  quick.innerHTML = (weak ? '<p>I’m not sure. Is it one of these?</p>' : '') + l.map(e => `<a href="${base}${e.id}/">${pic(e, base, { lazy: false, still: true })}<span class="q"><b>${esc(e.name)}</b><span>${esc(e.what)}</span></span></a>`).join('') + `<a class="full" href="${base}?q=${encodeURIComponent(q)}">See all answers</a>`; quick.hidden = false;
  say(`${certain ? `That’s called ${l[0].name}.` : `${l.length} words. The first is ${l[0].name}.`} Press the down arrow to go through them.`, 700);
}
function hint(text = '', button = null) {
  if (!hintEl) return; hintEl.textContent = text; hintEl.hidden = !text && !button; if (button) { const b = document.createElement('button'); b.type = 'button'; b.textContent = button.text; b.addEventListener('click', button.go); hintEl.append(b); } if (text) say(text);
}
// The address follows the question, a moment later: some browsers stop a page that changes it with every letter.
// A question you sent, used, or looked at for a moment keeps its own place in the history, so Back brings it up again.
let kept = true, addrT = 0, addrQ = null, settled = 0, looked = '', leaving = false;
const asked = () => new URLSearchParams(location.search).get('q') || '';
function used() { if (!front || !asking) return; if (addrQ !== null) address(addrQ, true); kept = true; }
function seen() { clearTimeout(settled); settled = setTimeout(() => { looked = tidy(); }, 2000); }
function address(q, now) {
  addrQ = q; clearTimeout(addrT);
  const go = () => {
    const next = addrQ.slice(0, 600); addrQ = null; if (next === asked()) return;
    if (!next && !kept && was().over === '' && !was().hash) { leaving = true; history.back(); return; } // typed and wiped out: the start page is one step back
    try { const url = next ? `?q=${encodeURIComponent(next)}` : location.pathname; if (kept) { keep({ y: scrollY }); history.pushState({ over: asked(), hash: location.hash }, '', url); kept = false; } else history.replaceState({ over: was().over, hash: was().hash }, '', url); } catch { /* the address can wait */ }
  };
  if (now) go(); else addrT = setTimeout(go, 300);
}
const tidy = () => box.value.replace(/\s+/g, ' ').trim();
const grow = () => { if (!box) return; box.style.height = ''; if (box.value) box.style.height = box.scrollHeight + 'px'; };
addEventListener('resize', () => { if (box?.value) grow(); }); document.fonts?.ready.then(grow);
function typed() {
  const q = tidy(); clearTimeout(settled); if (looked) { if (!q.startsWith(looked)) kept = true; looked = ''; } // a longer version of the same question takes its place
  wipe.hidden = !box.value; grow(); hint(); more = false;
  if (!q) { turn++; if (front) { mode(false); address(''); } else quick.hidden = true; return; }
  if (front) address(q);
  ask(box.value.replace(/\s+/g, ' '));
}
if (form) {
  box.addEventListener('input', typed);
  form.addEventListener('pointerdown', e => { if (e.target === form) { e.preventDefault(); box.focus(); } });
  wipe.addEventListener('click', () => { const old = tidy(); box.value = ''; typed(); box.focus(); if (old.length > 3) hint('', { text: 'Bring back my question', go: () => { box.value = old; typed(); box.focus(); } }); });
  form.addEventListener('submit', e => {
    const q = tidy(); if (!q) { e.preventDefault(); hint(`Type what it looks like first${front ? ', or tap an example below' : ''}.`); box.focus(); return; }
    box.value = q; if (!front) return; e.preventDefault(); typed(); address(q, true); kept = true; if (matchMedia('(pointer:coarse)').matches) box.blur();
  });
  box.addEventListener('keydown', e => {
    if (e.isComposing || e.keyCode === 229) return; // still choosing a letter, as in Japanese
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); if (form.requestSubmit) form.requestSubmit(); else $('[type=submit]', form).click(); }
    if (e.key === 'Escape' && !front) { quick.hidden = true; turn++; } // the question stays: it took work to type
    if (e.key === 'ArrowDown' && box.selectionEnd === box.value.length) { const p = front ? out : quick, a = $('a[href]:not([tabindex="-1"])', p); if (a && !p.hidden) { e.preventDefault(); a.focus(); } }
  });
  quick?.addEventListener('keydown', e => { const a = $$('a', quick), i = a.indexOf(document.activeElement); if (e.key === 'ArrowDown') { e.preventDefault(); a[Math.min(i + 1, a.length - 1)]?.focus(); } if (e.key === 'ArrowUp') { e.preventDefault(); (a[i - 1] || box).focus(); } if (e.key === 'Escape') { quick.hidden = true; turn++; box.focus(); } });
  document.addEventListener('click', e => { if (e.target.closest('[data-again]')) { ask(box.value); if (!e.detail) box.focus(); return; } if (quick && !quick.contains(e.target) && !form.contains(e.target)) { quick.hidden = true; turn++; } });
  document.addEventListener('keydown', e => { if (e.key === '/' && !e.metaKey && !e.ctrlKey && !e.altKey && !/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName) && !document.activeElement.isContentEditable) { e.preventDefault(); box.focus(); } });
  if (front) document.addEventListener('click', e => { const b = e.target.closest('[data-try]'); if (!b) return; if (asking) kept = true; box.value = b.dataset.try; typed(); address(tidy(), true); kept = true; if (!e.detail) box.focus(); }); // the button is gone now, so keyboard users land in the box
  for (const a of $$('a[href="#q"]')) a.addEventListener('click', e => { e.preventDefault(); if (menu?.open) menu.close(); box.focus(); box.scrollIntoView({ block: 'center', behavior: calm() ? 'instant' : 'smooth' }); });
  const sync = async () => { // open the page the way its address says
    if (!front) return; const q = asked(), s = was(); clearTimeout(addrT); clearTimeout(settled); addrQ = null; looked = ''; kept = true;
    if (leaving) { leaving = false; box.focus({ preventScroll: true }); if (tidy()) address(tidy()); return; }
    box.value = q; wipe.hidden = !q; grow(); hint(); more = !!s.more;
    if (!q) { turn++; mode(false); if (s.y) requestAnimationFrame(() => scrollTo({ top: s.y, behavior: 'instant' })); return; }
    if (!await ask(q, { quiet: true })) return; if (s.y) scrollTo({ top: s.y, behavior: 'instant' }); if (s.open) $$('a', out).find(a => a.getAttribute('href') === s.open && a.tabIndex >= 0)?.focus({ preventScroll: true });
  };
  addEventListener('popstate', sync); const early = box.value && document.activeElement === box && tidy() !== asked(); // typed before this file was here
  if (front && asked() && !early) sync(); else if (early) typed(); else if (box.value) grow();
}

/* ---- the duck shows how it works: someone types, the duck answers ---- */
const demo = (() => {
  const list = bubble ? JSON.parse(bubble.dataset.demo || '[]') : []; let i = 0, timer, running = false, over = false, held = false; const html = bubble?.innerHTML;
  const later = (f, ms) => { timer = setTimeout(f, ms); }, hintText = q => { box.placeholder = q === undefined ? 'Describe it here' : `Like: ${q}`; };
  const show = ([, id, name, moves]) => `<a href="${base}${id}/">${pic({ id, moves }, base, { lazy: false, calm: calm() })}<p><span>That’s called</span><b>${esc(name)}</b></p></a>`;
  function next() {
    if (!running || asking) return; i = (i + 1) % list.length; const [q, id] = list[i], img = new Image(); img.src = `${base}pic/${id}.svg`; let at = 0;
    const key = () => { if (!running) return; hintText(q.slice(0, ++at)); if (at < q.length) later(key, 34); else later(() => { if (!running || asking) return; bubble.innerHTML = show(list[i]); if (!calm()) bubble.animate([{ transform: 'scale(.86) rotate(-3deg)' }, { transform: 'none' }], { duration: 460, easing: 'cubic-bezier(.3,1.6,.5,1)' }); hop('found'); later(next, 4200); }, 420); };
    hintText(''); later(key, 260);
  }
  const seen = () => document.visibilityState === 'visible' && scrollY < innerHeight * .6;
  function check() { const go = list.length > 1 && !over && !held && !asking && !calm() && seen() && document.activeElement !== box; if (go === running) return; running = go; clearTimeout(timer); if (go) later(next, 2600); else if (box) hintText(over ? undefined : list[i]?.[0]); }
  const stop = () => { over = true; check(); if (box) hintText(); };
  if (list.length) {
    hintText(list[0][0]); addEventListener('scroll', check, { passive: true }); document.addEventListener('visibilitychange', check); less.addEventListener('change', check);
    bubble.addEventListener('focusin', () => { if (!asking) stop(); }); // what you are about to open must not change under you
    bubble.addEventListener('pointerenter', () => { held = true; check(); }); bubble.addEventListener('pointerleave', () => { held = false; check(); }); check();
  }
  return { check, stop, reset() { bubble.innerHTML = html; } };
})();

/* ---- point at it ---- */
const tour = (() => {
  const boxes = $$('[data-scene-box]'); if (!boxes.length) return { check() {}, again() {} };
  let touched = false, timer, step = 0, near = false;
  const now = () => boxes.find(b => !b.hidden), parts = b => $$('[data-part]', b);
  let flash; // a tap beside the parts lights all of them for a moment
  const showAll = b => { const back = $('.scene-list .on', b)?.dataset.part; for (const g of $$('.part', b)) g.classList.add('lit'); say('The parts that have a name are lit up now.'); clearTimeout(flash); flash = setTimeout(() => light(b, back, false), 900); };
  function light(b, id, tell = true) {
    clearTimeout(flash);
    for (const g of $$('.part', b)) g.classList.toggle('lit', g.dataset.term === id);
    for (const a of parts(b)) { const on = a.dataset.part === id; a.classList.toggle('on', on); a.tabIndex = on ? 0 : -1; } // one stop for the Tab key, arrow keys do the rest
    const tag = $('.tag', b), a = $(`[data-part="${id}"]`, b); if (!id || !a) { tag.hidden = true; return; }
    const stage = $('.scene-stage', b).getBoundingClientRect(), r = $(`.part[data-term="${id}"]`, b).getBoundingClientRect();
    tag.textContent = a.textContent; tag.hidden = false; const w = tag.offsetWidth / 2 + 8, x = Math.min(stage.width - w, Math.max(w, r.left - stage.left + r.width / 2)), y = r.top - stage.top - 10;
    tag.style.left = x + 'px'; tag.style.top = (y < 52 ? Math.min(stage.height - 8, r.bottom - stage.top + 58) : y) + 'px';
    if (tell) $('.scene-say', b).innerHTML = `<h3>${esc(a.textContent)}</h3><p>${esc(a.dataset.what)}</p><a class="go" href="${a.getAttribute('href')}">Open this word</a>`;
  }
  function hit(b, e) { // what is under the finger, or the nearest thing to it
    const g = e.target.closest?.('.part'); if (g) return g.dataset.term;
    let best = null, d = e.pointerType === 'mouse' ? 6 : 26; for (const p of $$('.part', b)) { const r = p.getBoundingClientRect(), dx = Math.max(r.left - e.clientX, 0, e.clientX - r.right), dy = Math.max(r.top - e.clientY, 0, e.clientY - r.bottom), m = Math.hypot(dx, dy); if (m < d) { d = m; best = p.dataset.term; } }
    return best;
  }
  function stop() { if (!touched) for (const s of $$('.scene-say')) s.setAttribute('aria-live', 'polite'); touched = true; clearTimeout(timer); } // the tour by itself is not read out
  function pick(b, id) { stop(); light(b, id); keep({ part: id }); }
  for (const b of boxes) {
    const stage = $('.scene-stage', b), l = parts(b);
    stage.addEventListener('pointermove', e => { if (e.pointerType !== 'mouse') return; const id = hit(b, e); if (id) { stop(); light(b, id); } });
    stage.addEventListener('click', e => { const id = hit(b, e); if (id) pick(b, id); else { stop(); showAll(b); } });
    b.addEventListener('focusin', e => { stop(); if (e.target.matches('a[data-part]:focus-visible')) for (const o of boxes) o.classList.add('keys'); });
    for (const a of l) { a.addEventListener('pointerenter', () => { stop(); light(b, a.dataset.part); }); a.addEventListener('focus', () => { stop(); light(b, a.dataset.part); }); }
    $('.scene-list', b).addEventListener('keydown', e => { const i = l.indexOf(document.activeElement), to = { ArrowRight: i + 1, ArrowDown: i + 1, ArrowLeft: i - 1, ArrowUp: i - 1, Home: 0, End: l.length - 1 }[e.key]; if (to === undefined || i < 0) return; e.preventDefault(); l[(to + l.length) % l.length].focus(); });
  }
  function open(id, part) {
    const t = $(`[data-scene="${id}"]`); if (!t) return; for (const o of $$('[data-scene]')) o.setAttribute('aria-pressed', o === t); for (const b of boxes) b.hidden = b.dataset.sceneBox !== id;
    const b = now(), w = t.dataset.world; b.closest('.point').className = `point w-${w}`; body.className = body.className.replace(/\bg-\S+/, `g-${w}`); light(b, (part && $(`[data-part="${part}"]`, b) || parts(b)[0]).dataset.part); step = 0;
  }
  for (const t of $$('[data-scene]')) t.addEventListener('click', () => { open(t.dataset.scene); keep({ scene: t.dataset.scene, part: '' }); });
  function go() { const b = now(), l = parts(b); light(b, l[step % l.length].dataset.part); if (++step < 7) timer = setTimeout(go, 2300); }
  function check() { clearTimeout(timer); if (near && !touched && !calm() && step < 7) go(); }
  new IntersectionObserver(([e]) => { near = e.isIntersecting; check(); }, { threshold: .45 }).observe($('.scene-stage', boxes[0]).parentElement);
  const s = was(); if (s.scene || s.part) { touched = true; open(s.scene || boxes[0].dataset.sceneBox, s.part); }
  requestAnimationFrame(() => { const b = now(), on = $('.scene-list .on', b); light(b, on?.dataset.part || parts(b)[0].dataset.part); });
  const again = () => { if (asking) return; const on = $('.scene-list .on', now()); if (on) light(now(), on.dataset.part, false); }; addEventListener('resize', again);
  return { check, again };
})();

/* ---- the picture you tapped grows into the page ---- */
const cardFor = url => { if (!url) return null; const u = new URL(url, location).pathname; const a = $$('.card a, .best a, .bubble a, .quick a').find(a => new URL(a.href).pathname === u && a.offsetParent); return a?.closest('.card, .best, .bubble, .quick a')?.querySelector('picture img'); };
addEventListener('pageswap', e => { const img = e.viewTransition && cardFor(e.activation?.entry?.url); if (!img) return; const big = $('.entry-pic img'); if (big) big.style.viewTransitionName = 'none'; img.style.viewTransitionName = 'word'; });
addEventListener('pagereveal', async e => { if (!e.viewTransition || !window.navigation?.activation?.from) return; const img = !$('.entry-pic') && cardFor(navigation.activation.from.url); if (!img) return; img.style.viewTransitionName = 'word'; await e.viewTransition.finished; img.style.viewTransitionName = ''; });

/* ---- the list page ---- */
const page = $('#mylist');
if (page) {
  const sent = [...new Set((new URLSearchParams(location.search).get('words') || '').split(',').map(s => s.trim()).filter(Boolean))], empty = page.innerHTML, title = $('.mylist h1'), lead = $('#mylist-lead'), leadWas = lead.textContent;
  let shared = sent.length > 0, making = store.get('vocab-making', ''), undo = null, turnL = 0; if (typeof making !== 'string') making = '';
  const plural = (k, one, many) => (k === 1 ? one : many.replace('#', k));
  const bar = () => (undo ? `<p class="undo-bar">${esc(undo.text)} <button type="button" data-undo>Undo</button></p>` : '');
  async function draw(focus) {
    const t = ++turnL, ids = shared ? sent : mine, words = ids.length ? await book.get(ids) : []; if (t !== turnL) return;
    const gone = shared ? 0 : ids.length - words.length, lost = gone ? `<p class="undo-bar">${plural(gone, 'One word on your list is not on this site any more.', '# words on your list are not on this site any more.')} <button type="button" data-prune>${plural(gone, 'Take it off', 'Take them off')}</button></p>` : '';
    if (shared && !words.length) { lead.textContent = 'None of the words in this link are on this site.'; page.innerHTML = '<p><a class="go" href="./">Open my own list</a></p>'; return; }
    lead.textContent = shared ? plural(words.length, 'Someone sent you this word.', 'Someone sent you these # words.') : leadWas;
    if (!words.length) { page.innerHTML = bar() + lost + (undo ? empty.replace('Your list is empty. ', '') : empty); if (focus) (title.focus(), 0); return; }
    const shelves = [...new Set(words.map(w => w.shelfName))], field = $('#making', page), typing = field?.value ?? making, spot = field && document.activeElement === field ? [field.selectionStart, field.selectionEnd] : null;
    page.innerHTML = `${shared ? `<p><button type="button" class="go" data-save>${plural(words.length, 'Save it to my list', 'Save them to my list')}</button></p>` : ''}${bar()}${lost}<div class="pack"><section class="tell"><h2>Your message</h2><label for="making">What are you making?</label><input id="making" type="text" autocomplete="off" placeholder="an online store for dog toys" value="${esc(typing)}"><pre id="message" tabindex="0" aria-label="The message"></pre><div class="tell-do"><button type="button" class="copy" data-copy="#message">${COPY}<span>Copy message</span></button><button type="button" class="keep" data-link><span>Copy a link to this list</span></button></div></section><ul class="picked">${words.map(w => `<li class="w-${w.aisle}"><a href="${base}${w.id}/">${pic(w, base, { still: true })}<span><b>${esc(w.name)}</b><span>${esc(w.what)}</span></span></a>${shared ? '' : `<button type="button" class="drop" data-drop="${w.id}" aria-label="Take ${esc(w.name)} off my list">${SHUT}</button>`}</li>`).join('')}</ul></div>${shared ? '' : '<p><button type="button" class="clear">Clear my list</button></p>'}`;
    const msg = $('#message', page), write = () => { msg.textContent = `${making ? `I am making ${making.replace(/\.$/, '')}.\n\n` : ''}Please use ${plural(words.length, 'this. It is the real name of what I mean.', 'these. They are the real names of what I mean.')} Where there is an example, change it to fit what I am making.\n${shelves.map(s => `\n${s}\n${words.filter(w => w.shelfName === s).map(w => `- ${w.name}: ${w.what}${w.odd || !w.ask ? '' : ` For example: ${w.ask}`}`).join('\n')}`).join('\n')}`.replace(/[‘’]/g, "'").replace(/[“”]/g, '"'); }; write();
    $('#making', page).addEventListener('input', e => { making = e.target.value.trim(); store.set('vocab-making', making); write(); });
    if (typeof focus === 'number') ($$('.drop', page)[Math.min(focus, words.length - 1)] || title).focus(); else if (spot) { const f = $('#making', page); f.focus({ preventScroll: true }); f.setSelectionRange(...spot); } else if (focus) $(focus, page)?.focus();
  }
  // one Undo brings back everything that was taken off since the bar came up
  const change = (next, text, focus) => { const old = undo?.list || mine; if (!setMine(next)) { note(NO_SAVE); return false; } undo = text ? { list: old, text: next.length && old.length - next.length > 1 ? `${old.length - next.length} words are off your list.` : text } : null; draw(focus).catch(failed); if (undo) say(undo.text); return true; };
  let last = 0; // a double tap takes off one word, not two
  const failed = () => { page.innerHTML = `<p class="empty">${NOT_LOADED}</p><p><button type="button" class="go" data-redraw>Try again</button></p>`; say(NOT_LOADED); };
  page.addEventListener('click', async e => {
    const b = e.target.closest('button'); if (!b) return;
    if (!b.dataset.drop) last = 0; if (b.dataset.drop) { if (e.timeStamp - last < 400) return; last = e.timeStamp; mine = readMine(); const at = $$('.drop', page).indexOf(b), name = $('b', b.closest('li')).textContent; change(mine.filter(x => x !== b.dataset.drop), `${name} is off your list.`, at); }
    else if (b.matches('.clear')) change([], 'List cleared.', '[data-undo]');
    else if ('prune' in b.dataset) { const real = (await book.get(readMine())).map(w => w.id); change(real, '', '.drop'); }
    else if ('undo' in b.dataset) { const back = undo.list; if (change(back, '', '.drop')) say('Your words are back.'); }
    else if ('save' in b.dataset) { const add = (await book.get(sent)).map(w => w.id); if (!shared) return; mine = readMine(); shared = false; if (!change([...mine, ...add], '', '.copy')) { shared = true; return; } try { history.replaceState(null, '', location.pathname); } catch { /* fine */ } say('Saved to your list.'); }
    else if ('link' in b.dataset) { const t = $('span', b), url = `${location.origin}${location.pathname}?words=${(shared ? sent : mine).join(',')}`; try { await navigator.clipboard.writeText(url); t.textContent = 'Link copied'; say('Link copied'); setTimeout(() => { t.textContent = 'Copy a link to this list'; }, 2200); } catch { prompt('Copy this link', url); } }
    else if ('redraw' in b.dataset) { draw().catch(failed); title.focus(); }
  });
  redraw = () => { if (!shared) { undo = null; draw().catch(failed); } };
  if (shared || mine.length) page.innerHTML = '<p class="empty">One moment. Loading the words.</p>';
  draw().catch(failed);
}

/* ---- a long page: when the row of links is out of sight, one line of it stays and shows where you are ---- */
const jump = $('.jump');
if (jump && 'IntersectionObserver' in window) {
  const bar = jump.cloneNode(true), links = $$('a', bar), parts = links.map(a => document.getElementById(decodeURIComponent(a.hash.slice(1)))); let at = -1, wait = false, want = -1;
  bar.className = 'jump stay'; bar.hidden = true; bar.setAttribute('aria-label', `${jump.getAttribute('aria-label')}, always in view`); jump.after(bar);
  const mark = () => {
    wait = false; if (bar.hidden) return; const line = bar.offsetHeight + 90; let i = 0; while (i + 1 < parts.length && parts[i + 1].getBoundingClientRect().top < line) i++; if (want > i && scrollY + innerHeight >= root.scrollHeight - 2) i = want; if (i === at) return; at = i; // the page can be too short to bring the last ones to the top
    links.forEach((a, k) => a.setAttribute('aria-current', k === i ? 'true' : 'false')); const a = links[i]; bar.scrollTo({ left: a.offsetLeft - bar.clientWidth / 2 + a.offsetWidth / 2, behavior: calm() ? 'instant' : 'smooth' });
  };
  for (const row of [jump, bar]) row.addEventListener('click', e => { const a = e.target.closest('a'); if (a) want = $$('a', row).indexOf(a); });
  for (const t of ['wheel', 'touchmove', 'keydown']) addEventListener(t, () => { want = -1; }, { passive: true });
  new IntersectionObserver(([e]) => { bar.hidden = e.isIntersecting || e.boundingClientRect.top > 0; at = -1; mark(); }).observe(jump);
  addEventListener('scroll', () => { if (!wait) { wait = true; requestAnimationFrame(mark); } }, { passive: true });
}

marks(); settle();
if ($('[data-demo].try')) import('./demos.js').then(m => m.start(base)).catch(() => {});
