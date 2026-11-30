// Menyn i mobilen, sidhuvudet när man scrollat, årtalet i sidfoten och 3D:n (laddas när sidan är klar).
// Ingen inline-JS, eftersom CSP:n i _headers blockerar det.
const huvud = document.querySelector('.huvud');
const knapp = document.getElementById('menyKnapp');
const meny = document.getElementById('meny');
if (knapp && meny) {
  const satt = (oppen) => {
    meny.classList.toggle('is-oppen', oppen);
    knapp.setAttribute('aria-expanded', String(oppen));
    knapp.textContent = oppen ? 'Stäng' : 'Meny';
    document.documentElement.classList.toggle('meny-las', oppen);
  };
  knapp.addEventListener('click', () => satt(!meny.classList.contains('is-oppen')));
  meny.addEventListener('click', (e) => { if (e.target.closest('a, [data-kv-oppna]')) satt(false); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && meny.classList.contains('is-oppen')) { satt(false); knapp.focus(); } });
  matchMedia('(min-width: 900px)').addEventListener('change', () => satt(false));
}

if (huvud) {
  const kolla = () => huvud.classList.toggle('is-scrollad', window.scrollY > 8);
  kolla();
  window.addEventListener('scroll', kolla, { passive: true });
}

const ar = document.getElementById('ar');
if (ar) ar.textContent = new Date().getFullYear();

// Köpet är klart (kop-klart.html): töm kundvagnen
if (document.body.hasAttribute('data-rensa-kundvagn')) {
  try { localStorage.removeItem('artera-kundvagn'); } catch (e) { /* privat läge */ }
}

// 3D laddas efter att sidan visats, så att text och bilder kommer först
if (document.querySelector('[data-stage]:not([data-stage-vanta])')) {
  const ladda = () => import('./form3d.js?v=3').catch(() => {});
  if (document.readyState === 'complete') setTimeout(ladda, 60);
  else window.addEventListener('load', () => setTimeout(ladda, 60), { once: true });
}
