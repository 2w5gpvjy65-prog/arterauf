// En 3D-skanning av ett föremål i heron, i stället för fotot.
// Används bara när en figur i heron har data-modell, till exempel:
//   <figure class="hero__sak hero__sak--selja" data-hero-sak="selja" data-modell="/img/3d/selja.glb">
// Skanna föremålet med Polycam eller Scaniverse i telefonen och exportera som .glb utan komprimering
// (ingen Draco eller Meshopt). Lägg filen i img/3d/. Fotot syns tills modellen är klar och blir kvar
// om WebGL saknas. Samma studioljus och lugna rörelse som heron på elevorauf.se:
// föremålet vrider sig långsamt när man scrollar och står still med "Reducera rörelse".
import * as THREE from './vendor/three.module.min.js';
import { RoomEnvironment } from './vendor/RoomEnvironment.js';
import { GLTFLoader } from './vendor/GLTFLoader.js';

const lugn = matchMedia('(prefers-reduced-motion: reduce)').matches;
const liten = matchMedia('(max-width: 699px), (pointer: coarse)').matches;

function harWebGL() {
  try { return !!document.createElement('canvas').getContext('webgl2'); } catch (e) { return false; }
}

// Mjuk skugga under föremålet, ritad på en canvas
function skuggTextur() {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 256;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  grad.addColorStop(0, 'rgba(60,20,12,0.42)');
  grad.addColorStop(0.45, 'rgba(60,20,12,0.16)');
  grad.addColorStop(1, 'rgba(60,20,12,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 256, 256);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

async function starta(figur) {
  const ruta = figur.querySelector('.hero__bild');
  const foto = ruta.querySelector('img');
  const canvas = document.createElement('canvas');
  canvas.className = 'hero__3d';
  canvas.setAttribute('aria-hidden', 'true');

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, liten ? 1.6 : 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  const nyckel = new THREE.DirectionalLight(0xfff1e6, 1.4);
  nyckel.position.set(-2, 3, 2.5);
  scene.add(nyckel);

  const camera = new THREE.PerspectiveCamera(30, 1, 0.01, 100);
  camera.position.set(0, 1.0, 3.9);
  camera.lookAt(0, 0, 0);

  const gltf = await new GLTFLoader().loadAsync(figur.dataset.modell);
  const modell = gltf.scene;
  // Centrera och skala så att föremålet är ungefär 1,6 enheter brett
  const box = new THREE.Box3().setFromObject(modell);
  const storlek = box.getSize(new THREE.Vector3());
  const mitt = box.getCenter(new THREE.Vector3());
  const s = 1.6 / Math.max(storlek.x, storlek.z, storlek.y * 0.8);
  modell.position.sub(mitt).multiplyScalar(s);
  modell.scale.setScalar(s);
  const pivot = new THREE.Group();
  pivot.add(modell);
  scene.add(pivot);

  const skugga = new THREE.Mesh(
    new THREE.PlaneGeometry(1.9, 1.9),
    new THREE.MeshBasicMaterial({ map: skuggTextur(), transparent: true, depthWrite: false, toneMapped: false })
  );
  skugga.rotation.x = -Math.PI / 2;
  skugga.position.y = -(storlek.y * s) / 2 - 0.005;
  scene.add(skugga);

  function anpassa() {
    const w = ruta.clientWidth, h = ruta.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }

  // p = scroll 0..1, intro 0..1
  const mal = { p: 0 }, nu = { p: 0 };
  const lage = { intro: lugn ? 1 : 0 };
  const lerp = (a, b, t) => a + (b - a) * t;
  let raf = 0, synlig = true, tid = 0;

  function rita(t) {
    raf = 0;
    const dt = tid ? Math.min(0.05, (t - tid) / 1000) : 0;
    tid = t;
    nu.p = lerp(nu.p, mal.p, 0.12);
    if (lage.intro < 1) lage.intro = Math.min(1, lage.intro + dt / 1.8);
    const e = 1 - Math.pow(1 - lage.intro, 4);
    pivot.rotation.y = lerp(-0.5, 0.6, nu.p) - (1 - e) * 1.1;
    pivot.rotation.x = lerp(0.05, -0.08, nu.p);
    pivot.position.y = (1 - e) * -0.3;
    skugga.material.opacity = e;
    renderer.render(scene, camera);
    if (!lugn && (lage.intro < 1 || Math.abs(mal.p - nu.p) > 0.0005)) be();
  }
  function be() { if (!raf && synlig) raf = requestAnimationFrame(rita); }

  ruta.appendChild(canvas);
  anpassa();
  rita(performance.now());
  ruta.classList.add('har-3d');
  foto.setAttribute('aria-hidden', 'true');
  be();

  new ResizeObserver(() => { anpassa(); be(); }).observe(ruta);
  new IntersectionObserver((e) => { synlig = e[0].isIntersecting; if (synlig) be(); }).observe(ruta);
  if (!lugn) {
    const scroll = () => {
      const scen = figur.closest('[data-hero]');
      const botten = scen.offsetTop + scen.offsetHeight;
      mal.p = Math.min(1, Math.max(0, window.scrollY / botten));
      be();
    };
    window.addEventListener('scroll', scroll, { passive: true });
    scroll();
  }
}

if (harWebGL()) {
  document.querySelectorAll('[data-hero] [data-modell]').forEach((f) => {
    starta(f).catch((err) => { console.warn('3D-modellen kunde inte laddas, fotot visas i stället.', err); });
  });
}
