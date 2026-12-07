// Menyn i mobilen, sidhuvudet när man scrollat, årtalet i sidfoten och föremålet i heron.
// Ingen inline-JS, eftersom CSP:n i _headers blockerar det.
const huvud = document.querySelector('.huvud');
const knapp = document.getElementById('menyKnapp');
const meny = document.getElementById('meny');
const lugn = matchMedia('(prefers-reduced-motion: reduce)').matches;

if (knapp && meny) {
  const satt = (oppen) => {
    meny.classList.toggle('is-oppen', oppen);
    knapp.setAttribute('aria-expanded', String(oppen));
    knapp.textContent = oppen ? 'Stäng' : 'Meny';
    document.documentElement.classList.toggle('meny-las', oppen);
  };
  knapp.addEventListener('click', () => satt(!meny.classList.contains('is-oppen')));
  meny.addEventListener('click', (e) => { if (e.target.closest('a')) satt(false); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && meny.classList.contains('is-oppen')) { satt(false); knapp.focus(); } });
  matchMedia('(min-width: 960px)').addEventListener('change', () => satt(false));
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

// Föremålen i heron följer scrollen lugnt, i olika takt så att det känns som djup:
// skålen lyfts och vrids mest, ljusstaken mindre, rubriken glider långsamt bakom.
// Ingen låsning av sidan. Med "Reducera rörelse" står allt still.
// Kommer det en skanning (.glb) läggs data-modell på [data-hero] och js/hero3d.js tar över.
const scen = document.querySelector('[data-hero]');
if (scen && !lugn) {
  const bild = (n) => scen.querySelector(`[data-hero-sak="${n}"] .hero__bild`);
  const sebra = bild('sebra'), klase = bild('klase');
  const rubrik = document.querySelector('[data-hero-rubrik]');
  const mal = { p: 0, x: 0, y: 0 }, nu = { p: 0, x: 0, y: 0 };
  const lerp = (a, b, t) => a + (b - a) * t;
  let raf = 0;
  const rita = () => {
    raf = 0;
    nu.p = lerp(nu.p, mal.p, 0.12);
    nu.x = lerp(nu.x, mal.x, 0.06);
    nu.y = lerp(nu.y, mal.y, 0.06);
    const { p, x, y } = nu;
    if (sebra) sebra.style.transform = `translate3d(${(x * 12).toFixed(2)}px, ${(-p * 140 + y * 8).toFixed(2)}px, 0) rotate(${(lerp(-1, 8, p) + x * 1.2).toFixed(3)}deg) scale(${lerp(1, 1.06, p).toFixed(4)})`;
    if (klase) klase.style.transform = `translate3d(${(x * 6).toFixed(2)}px, ${(-p * 70 + y * 4).toFixed(2)}px, 0) rotate(${(lerp(0, -5, p) + x * 0.6).toFixed(3)}deg)`;
    if (rubrik) rubrik.style.transform = `translate3d(0, ${(p * 60).toFixed(2)}px, 0)`;
    if (Math.abs(mal.p - nu.p) > 0.0005 || Math.abs(mal.x - nu.x) > 0.001 || Math.abs(mal.y - nu.y) > 0.001) be();
  };
  const be = () => { if (!raf) raf = requestAnimationFrame(rita); };
  const scroll = () => {
    // 0 högst upp på sidan, 1 när föremålen har lämnat skärmen upptill
    const botten = scen.offsetTop + scen.offsetHeight;
    mal.p = Math.min(1, Math.max(0, window.scrollY / botten));
    be();
  };
  window.addEventListener('scroll', scroll, { passive: true });
  window.addEventListener('resize', scroll);
  scroll();
  if (matchMedia('(hover: hover) and (pointer: fine)').matches) {
    window.addEventListener('pointermove', (e) => {
      mal.x = e.clientX / window.innerWidth * 2 - 1;
      mal.y = e.clientY / window.innerHeight * 2 - 1;
      be();
    }, { passive: true });
  }
  rita();
}
