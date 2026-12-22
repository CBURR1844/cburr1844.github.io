// Finds the word for a messy description. No server, no tracking: everything runs on this page.
// Used by the site, the tests and the command line tool, so all three give the same answers.
//
//   const find = makeSearch(entries);          entries: [{ id, name, aka, say, more, what, like, rank }]
//   find('box that pops up')                   -> { hits: [{ id, score, share }], sure, weak }
//   sure: one clear answer.   weak: this is probably not in here, so the page says it is not sure.
//   vague: nothing but small words, like "the thing", so the page asks for a bit more.

// Small words count a little, because "pops up" and "slides out" still mean something here.
const FAINT = new Set(('a an the of to in on at for and or but is are was be it its this that these those there here they them he she his her you your i im my me we us our so as do does did dont when ' +
  'where which who what whats how why can could would will with from by if then than some any one ones thing things thingy thingie thingies thingamajig thingamabob whatsit doohickey stuff kind sort like looks look looking called call name word want need make makes made have has had get gets got goes go going ' +
  'just really very too also not no yes ok know when u ur em someone somebody anyone anybody everyone everybody nobody something anything everything nothing').split(' '));
const SOFT = new Set('up down out over off into through around behind under above below side next back front again more most all every each other another same small little big large tiny huge'.split(' '));

// Groups of words people swap for each other. The first group members are not special.
const SAME = `
picture photo image pic img photograph
popup pop popping pops
phone mobile iphone android cell smartphone
website site webpage web homepage
app application program
blurry blur blurred fuzzy unfocused hazy foggy
dark black dim darker night
bright light lit glowing glow shiny
box card panel square rectangle container tile window
letter font text type typeface lettering
word text copy wording
move slide glide moving sliding travel drift
circle round ring circular dot
line stripe streak stroke bar
color colour tint
gray grey
menu list options choices dropdown
button btn
click tap press push touch hit
scroll swipe
loading load wait waiting buffering spinner
error wrong broken fail failed mistake
picture drawing illustration art artwork
old vintage retro classic antique ancient
movie film cinema video clip footage
camera shot lens filming
fast quick speedy rapid
slow gradual gradually
bounce springy bouncy jump hop
fade dissolve disappear vanish
appear show shows arrive reveal
turn rotate spin spinning rotating
join connect link linked
price cost pay payment money buy checkout
login signin password account sign
message notification alert note notice
shop store ecommerce shopping
money cash dollar
background backdrop behind
corner edge border
cartoon comic anime animated
sketch drawing pencil doodle
seethrough transparent clear glass translucent opacity
shake wobble jiggle wiggle vibrate buzz
grid columns rows table
graph chart plot diagram
logo symbol icon emblem mark
gap space spacing distance room
fancy elegant luxury classy
sad moody gloomy
japan japanese
person man woman guy girl people face
enlarge bigger zoom magnify
smaller shrink
stop pause freeze
copy duplicate clone
delete remove trash erase
save saved store keep
find search look
choose pick select option choice
number count digits amount
sound audio noise music
talk speak voice speech talking
ai robot chatgpt claude bot chatbot
code coding programming developer
server hosting host online internet
forget forgot remember memory
sticker label tag
shadow shade
3d three dimensional
`.trim().split('\n').map(l => l.trim().split(/\s+/));

// People write these as one word or as two.
const JOIN = [[/\bpop(?:s|ped|ping)?[ -]?ups?\b/g, 'popup'], [/\bdrops?[ -]?downs?\b/g, 'dropdown'], [/\bsee(?:ing)?[ -]?(?:through|thru)\b/g, 'seethrough'], [/\b(?:log|sign)(?:s|ged|ging|ed|ing)?[ -]?(?:in|on)s?\b/g, 'login'], [/\bfull[ -]screen\b/g, 'fullscreen'], [/\bslow[ -]?mo(?:tions?)?\b/g, 'slowmotion'], [/\bblack (?:and|n|&) white\b/g, 'blackwhite'], [/\bthree[ -]?d(?:imensional)?\b/g, '3d'], [/\bwi[ -]?fi\b/g, 'wifi'], [/\be[ -]?mails?\b/g, 'email']];

// Signs people type or paste in place of a name.
const SIGNS = [[/(\S)\s*[>›»]\s*(?=\S)/g, '$1 trailarrow '], [/[☰≡]/g, ' three lines '], [/[⋮⋯…]|\.{3,}/g, ' three dots '], [/[×✕✖]/g, ' x '], [/[❤♥♡]/g, ' heart '], [/[★☆]/g, ' star '], [/#(?=\w)/g, ' hashtag '], [/[✓✔]/g, ' check mark '], [/¶/g, ' pilcrow '], [/‽/g, ' interrobang '], [/☞/g, ' manicule ']];

// One spelling for everyone: British words, common slips, and small numbers written as digits.
const PLAIN = new Map(Object.entries({ colour: 'color', colours: 'colors', coloured: 'colored', colouring: 'coloring', colourful: 'colorful', grey: 'gray', greys: 'grays', greyed: 'grayed', centre: 'center', centred: 'centered', theatre: 'theater', programme: 'program', programmes: 'programs', aeroplane: 'airplane', jewellery: 'jewelry', moustache: 'mustache', cosy: 'cozy', mould: 'mold', tyre: 'tire', tyres: 'tires', catalogue: 'catalog', favourite: 'favorite', telly: 'tv', television: 'tv', backround: 'background', strait: 'straight', menus: 'menu', submenus: 'submenu', emojis: 'emoji', wikis: 'wiki', apis: 'api', kpis: 'kpi', uis: 'ui', ais: 'ai', ads: 'ad', ins: 'in', ups: 'up', ons: 'on', quizzes: 'quiz', lenses: 'lens', canvases: 'canvas', heroes: 'hero', axes: 'axis', matrices: 'matrix', vertices: 'vertex', indices: 'index', leaves: 'leaf', shelves: 'shelf', children: 'child', mice: 'mouse', 1: 'one', 2: 'two', 3: 'three', 4: 'four', 5: 'five', 6: 'six', 7: 'seven', 8: 'eight', 9: 'nine', 10: 'ten' }));

const strip = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
// typing, typed and types must all meet at "type"
const SHORT_E = new Set('type fade move save hide wipe wave code time name note rate size tile tune vote wire dive bake race face pose page file date mute fold ride take make give live love care cure dye tape pile rise line wake hike bike joke poke zone tone'.split(' '));
export function stem(w) {
  if (w.length <= 3) return w;
  if (/(ss|us|is)$/.test(w)) return w;
  if (w.endsWith('ies') && w.length > 4) return w.slice(0, -3) + 'y';
  if (/(x|ch|sh|ss|zz)es$/.test(w)) return w.slice(0, -2);
  if (w.endsWith('s')) w = w.slice(0, -1);
  if (w.endsWith('ie') && w.length > 4) return w.slice(0, -2) + 'y';
  if (w.length > 5 && w.endsWith('ing')) { w = w.slice(0, -3); if (SHORT_E.has(w + 'e')) return w + 'e'; if (/([bdfgmnprt])\1$/.test(w)) w = w.slice(0, -1); else if (/[^aeiou][aeiou][cgkvz]$|[iau]d$|at$|ut$|ot$|in$|op$/.test(w) && !/[aeiou]{2}[a-z]$/.test(w)) return w; return w; }
  if (w.length > 4 && w.endsWith('ed')) { w = w.slice(0, -2); if (SHORT_E.has(w + 'e')) return w + 'e'; if (/([bdfgmnprt])\1$/.test(w)) w = w.slice(0, -1); return w; }
  if (w.length > 5 && w.endsWith('ly')) return w.slice(0, -2);
  if (w.length > 4 && w.endsWith('y') && !/[aeiou]y$/.test(w)) return w;
  if (w.length > 4 && w.endsWith('e')) return w.slice(0, -1);
  return w;
}
// Only the plural comes off, so "toolbars" is the same name as "toolbar" but "masking" is not "mask".
const single = w => w.length < 3 || /(ss|us|is)$/.test(w) ? w : /(x|ch|sh|ss|zz|us)es$/.test(w) ? w.slice(0, -2) : (w = w.replace(/s$/, ''), w.length > 3 ? w.replace(/ie$/, 'y').replace(/(x|ch|sh|ss|us)e$/, '$1') : w);
const many = q => q.split(' ').map(single).join(' ');
export const words = s => { let t = String(s).toLowerCase(); for (const [from, to] of SIGNS) t = t.replace(from, to); t = strip(t).replace(/['’‘`´]/g, ''); for (const [from, to] of JOIN) t = t.replace(from, to); return t.replace(/[^a-z0-9]+/g, ' ').trim().split(' ').filter(Boolean).map(w => PLAIN.get(w) || w); };
const flat = s => words(s).join(' ');
// The same phrase without the small words, for the file people download.
export const lean = s => words(s).filter(w => !FAINT.has(w)).join(' ');
// A phrase someone has used before: the very same words, or the same two or more big words.
const keysOf = s => { const all = words(s), big = all.filter(w => !FAINT.has(w)).map(stem); return [...(all.length > 1 ? ['=' + all.map(stem).join(' ')] : []), ...(big.length >= KNOBS.sameWords ? [big.join(' ')] : [])]; };

// How much each part counts. tests/tune.mjs tries other values on phrases the search has not seen.
export const KNOBS = { name: 5, aka: 4, say: 3, more: 3, what: 2, like: .7, k1: 1.4, faint: .12, soft: .5, swap: .5, tail: .35, start: .7, recall: .8, precise: .55, phrase: 1.25, asName: 1.05, asMore: 1, asWhat: .55, all: 2, contain: .9, kindOf: 1.35, sureMin: 1.15, sureGap: .85, sureAll: .5, sureWords: 2, sameWords: 2, after: .6, sound: 1.3, typoGap: .72, slip: 3, almost: 2.6, trust: [1.75, -6.13, 1.96, .71, 1.99, -.56, .43], trustMin: .87, trustHigh: .95, weakAll: .45, weakLost: 1, weakTrust: .36, noneAll: .36, rivals: 3, everyday: 90, fit2: .85, fit3: .6 };

const LOST = 5;
// Questions about something else: "what time is my appointment", "who won the game".
const ELSE = /^\s*(who|why|when|how (much|many|old|long|far)|what (time|day|year)|recipe)\b|\b(near me|get rid of|make money)\b/i;

function near(a, b, max) { // edit distance with swaps, stops early
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let p2 = null, p = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const c = [i]; let low = i;
    for (let j = 1; j <= b.length; j++) {
      c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (p2 && i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) c[j] = Math.min(c[j], p2[j - 2] + 1);
      if (c[j] < low) low = c[j];
    }
    if (low > max) return max + 1;
    p2 = p; p = c;
  }
  return p[b.length];
}

// What a word sounds like, very roughly: consonants only. "bokay" and "bokeh" both give "bk".
const once = s => s.replace(/(.)\1+/g, '$1');
export const sound = s => once(strip(String(s).toLowerCase()).replace(/[^a-z]+/g, '').replace(/^(kn|gn|pn)/, 'n').replace(/^wr/, 'r').replace(/^x/, 's').replace(/tch|ch|sh|sch|zh/g, 'j').replace(/ph/g, 'f').replace(/gh/g, '').replace(/ck|q|c(?![eiy])/g, 'k').replace(/c|z/g, 's').replace(/x/g, 'ks').replace(/dg|g(?=[eiy])/g, 'j').replace(/v/g, 'f').replace(/d/g, 't').replace(/b/g, 'p').replace(/g/g, 'k').replace(/(?!^)[aeiouyhw]/g, '').replace(/^[aeiouy]/, 'a'));

export function makeSearch(entries) {
  const N = entries.length, posts = new Map(), phrases = [], phrasePosts = new Map(), exact = new Map(), alike = new Map(), said = new Map(), heard = new Map(), spelt = [], solo = [], bare = n => n.replace(/\s*\(.*?\)/g, '');
  const K = KNOBS, heft = w => FAINT.has(w) ? K.faint : SOFT.has(w) ? K.soft : 1;
  entries.forEach((e, d) => {
    const tf = new Map();
    const add = (text, f, len) => { const ws = words(text); for (const w of ws) { const s = stem(w); tf.set(s, (tf.get(s) || 0) + K[f] / len); } };
    add(e.name, 'name', 1); for (const a of e.aka || []) add(a, 'aka', 1);
    const sayLen = Math.max(1, (e.say || []).length / 5);
    for (const s of e.say || []) add(s, 'say', sayLen);
    const moreLen = Math.max(1, (e.more || []).length / 5); for (const s of e.more || []) add(s, 'more', moreLen);
    add(e.what || '', 'what', 1); add(e.like || '', 'like', 1);
    for (const [s, v] of tf) { if (!posts.has(s)) posts.set(s, []); posts.get(s).push([d, v]); }
    const seen = (text, kind) => { const ws = [...new Set(words(text).map(stem))]; if (!ws.length) return; const p = phrases.push({ d, ws, kind }) - 1; for (const w of ws) { if (!phrasePosts.has(w)) phrasePosts.set(w, []); phrasePosts.get(w).push(p); } };
    seen(e.name, 'name'); for (const a of e.aka || []) seen(a, 'name'); for (const s of e.say || []) seen(s, 'say'); for (const s of e.more || []) seen(s, 'more'); seen(e.what || '', 'what');
    for (const p of [...(e.say || []), ...(e.more || [])]) for (const k of keysOf(p)) { if (!said.has(k)) said.set(k, new Set()); said.get(k).add(d); }
    for (const n of [bare(e.name), e.name, ...(e.aka || []).flatMap(a => [bare(a), a])]) { const k = flat(n), v = e.aka?.some(a => a === n || bare(a) === n) ? .8 : 1; if (k) for (const [m, key] of [[exact, k], [alike, many(k)]]) { if (!m.has(key)) m.set(key, []); if (!m.get(key).some(([o]) => o === d)) m.get(key).push([d, v]); } }
    { const own = words(bare(e.name)); solo.push(own.length === 1 ? stem(own[0]) : ''); }
    spelt.push([bare(e.name), e.pron || ''].map(n => strip(n.toLowerCase()).replace(/[^a-z0-9]+/g, '')).filter(Boolean));
    for (const n of [bare(e.name), e.pron || '']) { const k = sound(n); if (k.length < 2) continue; if (!heard.has(k)) heard.set(k, new Set()); heard.get(k).add(d); }
  });
  const idf = w => { const n = posts.get(w)?.length || 0; return Math.log(1 + (N - n + .5) / (n + .5)); };
  const below = (s, v) => Math.min(1, idf(s) / idf(v)); // a word that stands in for another never counts for more than the one that was typed
  const vocab = [...posts.keys()], swaps = new Map();
  for (const group of SAME) { const g = [...new Set(group.map(stem))]; for (const w of g) { if (!swaps.has(w)) swaps.set(w, new Set()); for (const o of g) if (o !== w) swaps.get(w).add(o); } }
  // names that sound like this, the closest spelling first: "bokay" gives bokeh
  const echoes = (text, max) => { const t = text.replace(/ /g, ''); return [...(heard.get(sound(text)) || [])].map(d => [d, Math.min(...spelt[d].map(n => near(t, n, 99))) / t.length]).filter(e => e[1] <= max).sort((a, b) => a[1] - b[1]); };
  const names = [...exact.keys()], inNames = new Set(names.flatMap(n => n.split(' ').map(stem))), kinds = new Map();
  for (const [n, l] of exact) if (n.includes(' ')) { const s = stem(n.split(' ').pop()); if (!kinds.has(s)) kinds.set(s, new Set()); for (const [d] of l) kinds.get(s).add(d); } // bar: progress bar, status bar, search bar
  // the name itself, also in the plural, with a small word in front, or as a job: "the toolbars", "make a logo for my bakery"
  const named = k => exact.get(k) || alike.get(many(k)), LEAD = /^(?:(?:i|we|want|need|me|make|design|create|build|draw|a|an|the|my|your|our|this|that|these|those|some|new|nice|good) )+(?=.)/;
  const nameIn = q => [q, q.replace(LEAD, ''), (/^(.+?) for (?:my|our) ./.exec(q)?.[1] || '').replace(LEAD, '')].find(k => k && named(k)) || '';

  return function find(query, limit = 24, tell = false) {
    const raw = words(query).map(w => w.length > 3 && /[iu]s$/.test(w) && !posts.has(w) && posts.has(stem(w.slice(0, -1))) ? w.slice(0, -1) : w), q = raw.join(' '); if (!raw.length) return { hits: [], sure: false, weak: true, strange: /[^\x00-\u024f\u2000-\u2bff]/.test(query) };
    const key = nameIn(q), own = key ? named(key) : undefined; if (raw.every(w => FAINT.has(w)) && !own && (/^(a|an|the|this|that|these|those|my|your|our|some|it|i)$/.test(q) || !names.some(n => n.startsWith(q + ' ')))) return { hits: [], sure: false, certain: false, weak: true, strange: false, vague: true };
    // every query word becomes a set of index words with weights
    const terms = []; let lost = 0, bigs = 0, known = 0, half = false; const fixes = []; // lost: weight of words nobody here has ever used
    const aside = raw.findIndex((w, i) => i > 1 && w === 'like' && !/^(look|looks|looked|looking|sound|sounds|feel|feels|shaped|seems|its|is|are|was)$/.test(raw[i - 1]));
    raw.forEach((w, i) => {
      const s = stem(w), alt = new Map(), base = heft(w) * (aside > 0 && i > aside ? K.after : 1), main = !FAINT.has(w) && !SOFT.has(w); let typo = false;
      if (posts.has(s)) alt.set(s, 1);
      const last = i === raw.length - 1 && !/\s$/.test(query);
      if (last && w.length >= 2 && main) { // maybe half a word: "heade" is most likely the start of the commonest one, header
        const ends = vocab.filter(v => v !== s && v.startsWith(w)).slice(0, 40), top = ends.reduce((a, v) => (posts.get(v).length > posts.get(a).length ? v : a), ends[0]);
        for (const v of ends) alt.set(v, Math.max(alt.get(v) || 0, posts.has(s) ? K.tail * below(s, v) : K.start * below(top, v)));
        half = ends.length > 0 && posts.has(s) && posts.get(top).length >= posts.get(s).length * 8;
      }
      if (main) for (const o of swaps.get(s) || []) if (posts.has(o)) alt.set(o, Math.max(alt.get(o) || 0, posts.has(s) ? K.swap * below(s, o) : K.swap));
      const few = posts.get(s)?.length || 0, slip = few > 0 && few <= K.slip && w.length >= 5; // hardly anyone writes it like this: maybe a slip
      if ((!few || slip) && w.length >= 4) { // misspelled: the closest known word, and of two equally close ones the more common
        const max = w.length >= 8 ? 2 : 1, close = []; for (const v of vocab) if (v !== s && v[0] === s[0] && v.length > 2 && (!slip || posts.get(v).length >= few * 8)) { const dist = near(s, v, max); if (dist <= max) close.push([v, dist - (once(v) === once(s) ? .5 : 0), posts.get(v).length]); }
        close.sort((a, b) => a[1] - b[1] || b[2] - a[2]); close.slice(0, 5).forEach(([v, dist], n) => alt.set(v, Math.max(alt.get(v) || 0, (dist < 1 ? .9 : dist === 1 ? .75 : .5) * (n ? .6 * below(close[0][0], v) : 1)))); typo = !few && close.length > 0; if (typo) fixes.push(...close.filter(c => c[1] <= close[0][1]).map(c => c[0]));
      }
      if (!few && main && w.length >= 4) for (const [d] of echoes(w, .5).filter(([d]) => solo[d]).slice(0, 2)) { alt.set(solo[d], Math.max(alt.get(solo[d]) || 0, .8)); typo = true; fixes.push(solo[d]); }
      if (main) { bigs++; if (alt.size) known++; }
      if (alt.size) terms.push({ s, w, main, typo, alt, base, idf: Math.max(...[...alt].map(([v, k]) => k * idf(v))) }); else if (main) lost += LOST;
    });
    const score = new Float64Array(N), has = new Float64Array(N); // has: how much of the question this word explains
    for (const { alt, base } of terms) {
      const best = new Map(), fit = new Map();
      for (const [v, k] of alt) { const gain = idf(v) * k * base; for (const [d, tf] of posts.get(v)) { const s = gain * tf * (K.k1 + 1) / (tf + K.k1); if (s > (best.get(d) || 0)) best.set(d, s); const f = k * idf(v) * base; if (f > (fit.get(d) || 0)) fit.set(d, f); } }
      for (const [d, s] of best) score[d] += s; for (const [d, f] of fit) has[d] += f;
    }
    // how well does one single phrase cover what was typed?
    const total = terms.reduce((s, t) => s + t.idf * t.base, 0) + lost || 1, cover = new Map();
    for (const { alt, base } of terms) {
      const best = new Map();
      for (const [v, k] of alt) for (const p of phrasePosts.get(v) || []) { const s = k * idf(v) * base; if (s > (best.get(p) || 0)) best.set(p, s); }
      for (const [p, s] of best) cover.set(p, (cover.get(p) || 0) + s);
    }
    const phrase = new Float64Array(N), inside = new Set(); // inside: words whose whole name is in the question, as in "bokeh effect"
    for (const [p, got] of cover) {
      const { d, ws, kind } = phrases[p]; const own = ws.reduce((s, w) => s + idf(w) * heft(w), 0) || 1;
      const recall = Math.min(1, got / total), precise = Math.min(1, got / own);
      const v = recall ** K.recall * precise ** K.precise * (kind === 'say' ? 1 : kind === 'more' ? K.asMore : kind === 'name' ? K.asName : K.asWhat); if (v > phrase[d]) phrase[d] = v; if (kind === 'name' && precise >= .75 && recall >= .5) inside.add(d);
    }
    const top = Math.max(...score, 1e-9);
    const out = [];
    for (let d = 0; d < N; d++) if (score[d] > 0) { let s = score[d] / top + K.phrase * phrase[d] + K.all * Math.min(1, has[d] / total); s *= entries[d].rank === 1 ? 1.04 : entries[d].rank === 3 ? .95 : 1; out.push([d, s]); }
    // someone typed the name itself, or the start of it
    const bump = new Map(), up = (d, v) => bump.set(d, (bump.get(d) || 0) + v);
    // "bar" is also a second name of the crossbar of a letter, but most people who type it mean one of the other bars
    const s1 = key.includes(' ') ? '' : stem(key), common = !!s1 && own.every(([d]) => many(flat(entries[d].name)) !== many(key)) && ([...(kinds.get(s1) || [])].filter(d => !own.some(([o]) => o === d)).length >= K.rivals || (posts.get(s1)?.length || 0) >= K.everyday);
    for (const [d, k] of own || []) bump.set(d, Math.max(bump.get(d) || 0, common && k < 1 ? K.kindOf * k : 3 * k));
    const slips = new Map(), tight = q.replace(/ /g, ''); if (raw.length < 5 && tight.length >= 5 && !own) { const max = tight.length >= 9 ? 2 : 1, plain = raw.every(w => (posts.get(stem(w))?.length || 0) > K.slip);
      for (const n of names) { const m = n.replace(/ /g, ''); if (Math.abs(m.length - tight.length) > max || m.length < 5) continue; const dist = m === tight ? 0 : plain || m[0] !== tight[0] ? 9 : near(tight, m, max); if (dist <= max) for (const [d, k] of exact.get(n)) { if (!(slips.get(d) <= dist)) slips.set(d, dist); bump.set(d, Math.max(bump.get(d) || 0, dist ? k * (K.almost - .4 * dist) : 5 * k)); } } }
    const joined = raw.length > 1 && !own ? names.filter(n => n.replace(/ /g, '') === tight).flatMap(n => exact.get(n)) : [];
    const whole = posts.has(stem(raw[raw.length - 1])); // a finished word: "light" should not bring up "lightbox" first
    if (q.length >= 2) for (const n of names) if (n !== q && n.startsWith(q)) for (const [d, k] of exact.get(n)) bump.set(d, Math.max(bump.get(d) || 0, k * (.5 + 1.1 * q.length / n.length) * (whole && n[q.length] !== ' ' ? .5 : 1)));
    if (raw.length > 1) for (const n of names) if (n.length > 3 && n !== q && ` ${q} `.includes(` ${n} `)) { const part = Math.min(1, n.split(' ').reduce((s, w) => s + idf(stem(w)) * heft(w), 0) / total); for (const [d, k] of exact.get(n)) bump.set(d, Math.max(bump.get(d) || 0, K.contain * k * part * part)); }
    // one plain word, like "button": the kinds of button come first
    const main = raw.filter(w => !FAINT.has(w));
    if (main.length === 1) { const s = stem(main[0]), also = kinds.get(s)?.size > 3 ? null : swaps.get(s);
      for (const n of names) { const last = stem(n.split(' ').pop()), k0 = last === s ? 1 : also?.has(last) ? K.swap : 0; if (k0 && n.includes(' ')) for (const [d, k] of exact.get(n)) bump.set(d, Math.max(bump.get(d) || 0, K.kindOf * k0 * k * (k < 1 ? .7 : 1) * (1.15 - .15 * (entries[d].rank || 2)))); } }
    // someone else has said exactly this, and only about one word
    const same = keysOf(query).map(k => said.get(k)).find(Boolean), only = same?.size === 1 ? [...same][0] : -1; if (only >= 0) bump.set(only, (bump.get(only) || 0) + .8);
    // nobody here knows this word, but it sounds like a name
    const guess = lost > 0 || terms.some(t => t.typo), echo = raw.length < 5 && !own && q.length > 3 ? echoes(q, guess ? .7 : .5).slice(0, 3) : [];
    echo.forEach(([d, far]) => up(d, K.sound * (far === 0 ? 3 : guess && echo.length === 1 ? 2.5 : far <= .4 ? 2 : 1)));
    for (const [d, b] of bump) { const hit = out.find(o => o[0] === d); if (hit) hit[1] += b; else out.push([d, b]); }
    out.sort((a, b) => b[1] - a[1]);
    const best = out[0]?.[1] || 0, second = out[1]?.[1] || 0;
    const hits = out.slice(0, limit).filter(([, s]) => s > best * .28).map(([d, s]) => ({ id: entries[d].id, score: s, share: s / best }));
    // "sure" means the duck may name it out loud
    const lead = out[0]?.[0], all = lead === undefined ? 0 : has[lead] / total, typos = terms.filter(t => t.main && t.typo).length, fits = t => [...t.alt].some(([v, k]) => k > .45 && posts.get(v).some(([d]) => d === lead)), solid = terms.some(t => t.main && !t.typo && fits(t)), enough = terms.filter(t => t.main && fits(t)).length >= Math.min(K.sureWords, bigs);
    const one = own?.length === 1 || joined.length === 1, rare = main.length > 1 || !half && lead !== undefined && [entries[lead].name, ...(entries[lead].aka || [])].some(n => words(n).some(w => stem(w) === stem(main[0] || raw[0]))) && (posts.get(stem(main[0] || raw[0]))?.length || 9) <= 3; // one word says enough only when it is in the name: "akira" is, "florida" is not
    // how much to trust the first answer: a formula fitted on 1,200 questions with known answers (tests/trust.mjs)
    const f = lead === undefined ? null : [phrase[lead] / Math.max(...phrase, 1e-9), second / best, all, Math.min(best, 4.5), Math.min(bigs, 10) / 10, typos ? 1 : 0, 1], trust = f ? 1 / (1 + Math.exp(-f.reduce((t, v, i) => t + v * K.trust[i], 0))) : 0;
    // a word nobody here has used, and one single name is a letter or two away: "carosel"
    const nearest = Math.min(...slips.values()), almost = typos > 0 && tight.length >= 6 && slips.get(lead) === nearest && [...slips.values()].filter(x => x === nearest).length === 1;
    // two or three words say little: "nail salon" is in what someone said about the ring light, but that is not what it means
    const given = (one && !common) || (only >= 0 && lead === only), fit = inside.has(lead) ? 1 : phrase[lead] || 0, sure = given || almost || (rare && fit >= (bigs === 2 ? K.fit2 : bigs === 3 ? K.fit3 : 0) && trust > K.trustMin && (!typos || solid) && enough && known >= bigs * .6 && !ELSE.test(query));
    // most of the question is about something else
    const strange = bigs > 1 && known < bigs * .4; // mostly words nobody here has ever used, maybe another language
    const big = raw.find(w => !FAINT.has(w) && !SOFT.has(w)), lone = bigs === 1 && !inNames.has(stem(big)) && !fixes.some(v => inNames.has(v)) && !names.some(n => ` ${n}`.includes(` ${big}`)); // "that football thing": one word, and nothing here is called that
    const weak = !sure && (known < bigs * K.weakLost || all < K.weakAll || trust < K.weakTrust || lone || ELSE.test(query));
    if (!echo.length && (strange || weak && lost && all < K.noneAll)) hits.length = 0; // hardly a word in it that we know: better no guess than a silly one
    return { hits, sure: sure && !strange, certain: sure && !strange && (given || trust > K.trustHigh && (bigs > 3 || bigs === 3 && fit >= K.fit3 + .15)), weak, strange, ...(tell ? { f, given, bigs, cover: phrase[lead], main: terms.filter(t => t.main).length, solid, lost } : {}) };
  };
}
