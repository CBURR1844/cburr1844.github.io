// The one place that draws a word as a card. The build script and the page both use it.
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// base is the way back to the library's front folder: '' on the front page, '../' on a word page
// still: this place never shows it moving. calm: it stands still for now, and the motion button can start it again
export function pic(e, base, { alt = '', lazy = true, still = false, calm = false, cls = 'pic' } = {}) {
  const quiet = e.moves && (still || calm), src = `${base}pic/${e.id}${quiet ? '-still' : ''}.svg`;
  return `<picture class="${cls}">${e.moves && !quiet ? `<source media="(prefers-reduced-motion: reduce)" srcset="${base}pic/${e.id}-still.svg">` : ''}<img src="${src}"${e.moves && !still ? ' data-moves' : ''} alt="${esc(alt)}" width="320" height="240"${lazy ? ' loading="lazy"' : ''} decoding="async"></picture>`;
}
export const addButton = e => `<button type="button" class="add" data-add="${e.id}" aria-pressed="false" aria-label="Add ${esc(e.name)} to my list"><svg viewBox="0 0 24 24" aria-hidden="true"><path class="plus" d="M12 5V19M5 12H19"/><path class="tick" d="M5 12.500L10 17.500L19 7"/></svg></button>`;
export function card(e, base, { level = 3, note = e.what, calm = false } = {}) {
  return `<article class="card w-${e.aisle}">${pic(e, base, { calm })}<div class="card-in"><h${level}><a href="${base}${e.id}/">${esc(e.name)}</a></h${level}><p>${esc(note)}</p></div>${addButton(e)}</article>`;
}
