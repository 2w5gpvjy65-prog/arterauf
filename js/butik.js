// Butiken: kundvagnen, antal och galleriet på produktsidorna.
// Kundvagnen sparas i webbläsaren (localStorage). "Till kassan" skickar den till /api/kassa (worker/index.js),
// som skapar en betalning hos Stripe och skickar köparen dit. Priserna kommer från js/katalog.js.
import { KATALOG, FRAKT } from './katalog.js';

const NYCKEL = 'artera-kundvagn';
const kr = (n) => n.toLocaleString('sv-SE') + ' kr';

// ---------- Kundvagnen ----------
function las() {
  try {
    const v = JSON.parse(localStorage.getItem(NYCKEL) || '[]');
    if (!Array.isArray(v)) return [];
    const ut = [];
    for (const r of v) {
      if (!r || !Object.prototype.hasOwnProperty.call(KATALOG, r.id) || !(r.antal >= 1) || ut.some(x => x.id === r.id)) continue;
      ut.push({ id: r.id, antal: Math.min(10, Math.round(r.antal)) });
    }
    return ut;
  } catch (e) { return []; }
}
let vagn = las();
function spara() {
  try { localStorage.setItem(NYCKEL, JSON.stringify(vagn)); } catch (e) { /* privat läge: kundvagnen gäller bara den här sidan */ }
  rita();
}
function lagg(id, antal) {
  const r = vagn.find(x => x.id === id);
  if (r) r.antal = Math.min(10, r.antal + antal); else vagn.push({ id, antal: Math.min(10, antal) });
  spara();
}
const antalVaror = () => vagn.reduce((s, r) => s + r.antal, 0);

// Panelen läggs in här i stället för i varje HTML-fil
const kv = document.createElement('div');
kv.className = 'kv';
kv.id = 'kundvagn';
kv.hidden = true;
kv.innerHTML = `
  <div class="kv__skugga" data-kv-stang></div>
  <aside class="kv__panel" role="dialog" aria-modal="true" aria-labelledby="kv-rubrik">
    <div class="kv__topp">
      <h2 id="kv-rubrik">Kundvagn</h2>
      <button type="button" class="kv__stang" data-kv-stang>Stäng</button>
    </div>
    <div class="kv__tom">
      <p>Kundvagnen är tom.</p>
      <a class="lank" href="/#butik" data-kv-stang>Till butiken</a>
    </div>
    <ul class="kv__lista"></ul>
    <div class="kv__fot">
      <dl class="kv__summa">
        <div><dt>Varor</dt><dd data-kv="delsumma"></dd></div>
        <div><dt>Frakt med PostNord</dt><dd>${kr(FRAKT)}</dd></div>
        <div class="kv__total"><dt>Totalt</dt><dd data-kv="total"></dd></div>
      </dl>
      <button type="button" class="knapp knapp--hel kv__kassa">Till kassan</button>
      <p class="kv__fel" role="alert" hidden></p>
      <p class="kv__info">Du betalar med kort, Klarna eller Swish hos Stripe. Vi skickar inom 2 vardagar.</p>
    </div>
  </aside>`;
document.body.appendChild(kv);
const panel = kv.querySelector('.kv__panel'), lista = kv.querySelector('.kv__lista'), kassaKnapp = kv.querySelector('.kv__kassa'), fel = kv.querySelector('.kv__fel');

function rad(r) {
  const p = KATALOG[r.id];
  const li = document.createElement('li');
  li.className = 'kv__rad';
  li.innerHTML = `
    <a class="kv__bild" href="${p.sida}" tabindex="-1" aria-hidden="true"><img src="${p.bild}" alt="" width="480" height="600"></a>
    <div class="kv__mitt">
      <p class="kv__namn"><a href="${p.sida}">${p.namn}</a></p>
      <p class="kv__typ">${p.typ}</p>
      <div class="antal antal--liten">
        <button type="button" data-kv-steg="-1" aria-label="En ${p.namn} färre">−</button>
        <span aria-live="polite">${r.antal}</span>
        <button type="button" data-kv-steg="1" aria-label="En ${p.namn} till"${r.antal >= 10 ? ' disabled' : ''}>+</button>
      </div>
    </div>
    <div class="kv__hoger">
      <p class="kv__pris">${kr(p.pris * r.antal)}</p>
      <button type="button" class="kv__bort" data-kv-bort>Ta bort</button>
    </div>`;
  li.querySelectorAll('[data-kv-steg]').forEach(k => k.addEventListener('click', () => {
    r.antal += +k.dataset.kvSteg;
    if (r.antal < 1) vagn = vagn.filter(x => x !== r);
    spara();
    const i = vagn.indexOf(r);
    (i >= 0 ? kv.querySelector(`.kv__rad:nth-child(${i + 1}) [data-kv-steg="${k.dataset.kvSteg}"]`) : panel.querySelector('.kv__stang'))?.focus();
  }));
  li.querySelector('[data-kv-bort]').addEventListener('click', () => { vagn = vagn.filter(x => x !== r); spara(); panel.querySelector('.kv__stang').focus(); });
  return li;
}

function rita() {
  const n = antalVaror();
  document.querySelectorAll('[data-kv-antal]').forEach(e => { e.textContent = n ? `(${n})` : ''; });
  document.querySelectorAll('[data-kv-oppna]').forEach(e => e.setAttribute('aria-label', n ? `Kundvagn, ${n} ${n === 1 ? 'vara' : 'varor'}` : 'Kundvagn, tom'));
  lista.replaceChildren(...vagn.map(rad));
  const sum = vagn.reduce((s, r) => s + KATALOG[r.id].pris * r.antal, 0);
  kv.querySelector('[data-kv="delsumma"]').textContent = kr(sum);
  kv.querySelector('[data-kv="total"]').textContent = kr(sum + FRAKT);
  kv.classList.toggle('kv--tom', n === 0);
  fel.hidden = true;
}

let tillbakaFokus = null, stangTimer = 0;
function oppna() {
  clearTimeout(stangTimer);
  tillbakaFokus = document.activeElement;
  kv.hidden = false;
  document.documentElement.classList.add('kv-las');
  requestAnimationFrame(() => requestAnimationFrame(() => kv.classList.add('is-open')));
  panel.querySelector('.kv__stang').focus({ preventScroll: true });
}
function stang() {
  kv.classList.remove('is-open');
  document.documentElement.classList.remove('kv-las');
  stangTimer = setTimeout(() => { kv.hidden = true; }, 320);
  if (tillbakaFokus && tillbakaFokus.focus) tillbakaFokus.focus({ preventScroll: true });
}
kv.addEventListener('click', (e) => { if (e.target.closest('[data-kv-stang]')) stang(); });
document.addEventListener('keydown', (e) => {
  if (kv.hidden) return;
  if (e.key === 'Escape') { stang(); return; }
  if (e.key !== 'Tab') return;
  // fokus stannar i panelen medan den är öppen
  const f = [...panel.querySelectorAll('a[href], button:not([disabled])')].filter(x => x.offsetParent !== null);
  if (!f.length) return;
  if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
  else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
});
document.querySelectorAll('[data-kv-oppna]').forEach(k => k.addEventListener('click', oppna));
// kundvagnen ändrad i en annan flik
window.addEventListener('storage', (e) => { if (e.key === NYCKEL) { vagn = las(); rita(); } });

kassaKnapp.addEventListener('click', async () => {
  if (!vagn.length) return;
  kassaKnapp.disabled = true;
  kassaKnapp.textContent = 'Öppnar kassan …';
  fel.hidden = true;
  let msg = 'Ingen kontakt med kassan. Kontrollera internet och försök igen.';
  try {
    const res = await fetch('/api/kassa', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ rader: vagn, tillbaka: location.pathname }),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok && data.url) { location.href = data.url; return; }
    msg = data.fel || 'Något gick fel. Försök igen om en stund.';
  } catch (e) { /* nätverksfel */ }
  fel.textContent = msg;
  fel.hidden = false;
  kassaKnapp.disabled = false;
  kassaKnapp.textContent = 'Till kassan';
});
// tillbaka från kassan med bakåtknappen: knappen ska gå att trycka på igen
window.addEventListener('pageshow', () => { kassaKnapp.disabled = false; kassaKnapp.textContent = 'Till kassan'; vagn = las(); rita(); });

// ---------- Antal på produktsidan ----------
document.querySelectorAll('[data-antal-val]').forEach(a => {
  const inp = a.querySelector('input');
  const satt = (v) => { inp.value = Math.min(10, Math.max(1, Math.round(+v) || 1)); a.querySelector('[data-steg="-1"]').disabled = +inp.value <= 1; a.querySelector('[data-steg="1"]').disabled = +inp.value >= 10; };
  a.querySelectorAll('[data-steg]').forEach(k => k.addEventListener('click', () => satt(+inp.value + +k.dataset.steg)));
  inp.addEventListener('change', () => satt(inp.value));
  satt(inp.value);
});

// ---------- Lägg i kundvagnen ----------
document.querySelectorAll('[data-lagg-i]').forEach(k => k.addEventListener('click', () => {
  const id = k.dataset.laggI;
  if (!KATALOG[id]) return;
  const inp = k.closest('[data-vara]')?.querySelector('[data-antal-val] input');
  lagg(id, inp ? Math.max(1, Math.min(10, +inp.value || 1)) : 1);
  oppna();
}));

// ---------- Galleriet på produktsidan ----------
// Tryck på en liten bild så blir den den stora. "3D" visar den levande modellen (js/form3d.js) i stället.
document.querySelectorAll('.galleri').forEach(gal => {
  const stor = gal.querySelector('.galleri__foto'), stage = gal.querySelector('.galleri__3d');
  const knappar = [...gal.querySelectorAll('[data-vy]')];
  knappar.forEach(k => k.addEventListener('click', () => {
    knappar.forEach(x => x.setAttribute('aria-pressed', String(x === k)));
    const tre = k.dataset.vy === '3d';
    stage.hidden = !tre;
    stor.hidden = tre;
    // 3D-modellen laddas först när någon vill se den
    if (tre && !stage.dataset.laddad) { stage.dataset.laddad = '1'; import('./form3d.js?v=2').catch(() => {}); }
    if (!tre) {
      stor.src = k.dataset.vy;
      stor.alt = k.querySelector('img')?.alt || '';
    }
  }));
});

// Tillbaka från kassan (Avbryt hos Stripe): öppna kundvagnen igen
if (new URLSearchParams(location.search).has('kundvagn')) {
  const u = new URL(location.href);
  u.searchParams.delete('kundvagn');
  history.replaceState(null, '', u.pathname + u.search + u.hash);
  if (vagn.length) oppna();
}
rita();
