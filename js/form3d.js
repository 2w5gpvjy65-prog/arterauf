// 3D: skålen Sebra och ljusstaken Klase, byggda i Three.js efter tjejernas egna foton.
// Sebra: en kavlad platta med tjocklek som formats till en femflikig skål med vågig kant. Ränderna är
// genererade så att de följer formen som de handmålade (img/sebra-rander.png, R = insidan, G = utsidan).
// Klase: en ljushållare omgiven av blanka lerkulor i tre varv.
// Sidan visar en stillbild (img/3d/*.webp) tills 3D:n är igång, och behåller den om WebGL saknas.
import {
  WebGLRenderer, Scene, PerspectiveCamera, Group, Mesh, BufferGeometry, BufferAttribute, MeshPhysicalMaterial,
  MeshBasicMaterial, ShadowMaterial, PlaneGeometry, BoxGeometry, LatheGeometry, DirectionalLight, Color, Vector2,
  Vector3, PMREMGenerator, CanvasTexture, NeutralToneMapping, PCFShadowMap, BackSide,
} from './vendor/three.js';

const TAU = Math.PI * 2;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
function rng(seed) {
  let a = seed >>> 0;
  return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}

const MOBIL = matchMedia('(pointer: coarse)').matches || window.innerWidth < 700;
const LOWQ = MOBIL; // telefoner: lägre upplösning, enklare glasyr, mindre skuggkarta
const STILL = matchMedia('(prefers-reduced-motion: reduce)');

// ---------- Glasyrerna ----------
// Blank glasyr. Telefoner får ingen clearcoat (ett extra ljuslager som kostar mycket på äldre iPhones).
function glasyr(color) {
  return new MeshPhysicalMaterial({
    color, roughness: LOWQ ? 0.16 : 0.2, metalness: 0,
    clearcoat: LOWQ ? 0 : 1, clearcoatRoughness: 0.05, envMapIntensity: 1,
  });
}
// Ambient occlusion per hörn (aAO): veck, insidan av skålen och springorna mellan kulorna blir mörkare,
// även i reflexerna. Ränderna (uRander) läses i plattans koordinater och skärps i shadern.
function medAO(mat, rander) {
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aAO;\nvarying float vAO;' + (rander ? '\nattribute float aSida;\nattribute vec2 aPlatta;\nvarying float vSida;\nvarying vec2 vPlatta;' : ''))
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvAO = aAO;' + (rander ? '\nvSida = aSida;\nvPlatta = aPlatta;' : ''));
    let f = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vAO;' + (rander ? '\nvarying float vSida;\nvarying vec2 vPlatta;\nuniform sampler2D uRander;' : ''))
      .replace('#include <aomap_fragment>', `
        float ambientOcclusion = vAO;
        reflectedLight.indirectDiffuse *= ambientOcclusion;
        reflectedLight.indirectSpecular *= mix(ambientOcclusion, 1.0, 0.25) * ambientOcclusion;
        #ifdef USE_CLEARCOAT
          clearcoatSpecularIndirect *= ambientOcclusion;
        #endif
        reflectedLight.directDiffuse *= mix(0.6, 1.0, ambientOcclusion);`);
    if (rander) {
      sh.uniforms.uRander = { value: rander };
      f = f.replace('#include <color_fragment>', `#include <color_fragment>
        vec2 rf = texture2D(uRander, vPlatta).rg;
        float fz = mix(rf.r, rf.g, step(0.5, vSida));
        float w = fwidth(fz) * 0.85 + 0.006;
        diffuseColor.rgb = mix(vec3(0.016, 0.015, 0.014), vec3(0.86, 0.84, 0.8), smoothstep(0.5 - w, 0.5 + w, fz));`);
    }
    sh.fragmentShader = f;
  };
  mat.customProgramCacheKey = () => 'ao' + (rander ? 'r' : '');
  return mat;
}

// ---------- Sebra ----------
const SPAN = 2.7; // ränderbilden täcker plattan x, z i [-1.35, 1.35]
function sebraKontur(th) { // den utskurna plattans radie: fem breda flikar, smala dalar och lite handgjord ojämnhet
  const g = Math.pow((Math.cos(5 * th) + 1) / 2, 0.7);
  return 0.8 + 0.34 * g + 0.03 * Math.cos(2 * th + 1.1) + 0.025 * Math.cos(3 * th + 0.4) + 0.02 * Math.cos(7 * th + 2);
}
function flik(th) { // 1 mitt på en flik, 0 i dalen mellan två flikar
  const w = Math.pow((Math.cos(5 * th) + 1) / 2, 0.6);
  return clamp(w * (1 + 0.14 * Math.cos(th + 0.7) + 0.08 * Math.cos(2 * th + 2.3)), 0, 1.12);
}

function sebraGeometri(nTh, nS) {
  const T = 0.055, half = T / 2, s0 = 0.36;
  // mittytan: plattan ligger platt i botten och viks sedan upp; flikarna står brantare och vänder ut i toppen
  const P = [];
  for (let i = 0; i < nTh; i++) {
    const th = i / nTh * TAU, R = sebraKontur(th), w = flik(th), c = Math.cos(th), s = Math.sin(th);
    const alfa = lerp(1.2, 1.32, Math.min(1, w)), ut = lerp(0.12, 0.62, Math.min(1, w) ** 1.2);
    const col = [];
    let rho = 0, y = 0, L = 0;
    for (let j = 0; j < nS; j++) {
      const sj = (j / (nS - 1)) ** 0.85;
      const r0 = Math.min(sj, s0) * R;
      if (sj <= s0) { rho = r0; y = 0; L = 0; }
      else {
        const Lt = (sj - s0) * R, steg = 8, d = (Lt - L) / steg;
        for (let k = 0; k < steg; k++) {
          const Lm = L + d * (k + 0.5);
          const phi = alfa * smooth(0, 0.15, Lm) - ut * smooth(0.32, 0.8, Lm);
          rho += Math.cos(phi) * d; y += Math.sin(phi) * d;
        }
        L = Lt;
      }
      // dalarna veks lite inåt, och ytan är inte helt slät
      const nyp = 1 - 0.05 * (1 - Math.min(1, w)) * smooth(0.25, 0.55, L);
      const knyck = 0.01 * Math.sin(3 * th + 1.7) * smooth(0.1, 0.5, L) + 0.006 * Math.sin(7 * th + 0.3) * smooth(0.3, 0.6, L);
      col.push({ p: [c * rho * nyp, y + knyck, s * rho * nyp], slab: [c * sj * R, s * sj * R] });
    }
    P.push(col);
  }
  // normaler på mittytan (uppåt/inåt i skålen)
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const norm = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
  const N = P.map((col, i) => col.map((v, j) => {
    if (j === 0) return [0, 1, 0];
    const dTh = sub(P[(i + 1) % nTh][j].p, P[(i - 1 + nTh) % nTh][j].p);
    const dS = sub(col[Math.min(nS - 1, j + 1)].p, col[j - 1].p);
    let n = norm(cross(dS, dTh));
    if (j < 3 && n[1] < 0) n = n.map(x => -x);
    return n;
  }));
  // profilen: insidan från mitten ut, runt den rundade kanten, utsidan tillbaka in
  const prof = [];
  for (let j = 0; j < nS; j++) prof.push({ k: 'in', j });
  const nE = LOWQ ? 6 : 10;
  for (let k = 1; k < nE; k++) prof.push({ k: 'kant', psi: k / nE * Math.PI });
  for (let j = nS - 1; j >= 0; j--) prof.push({ k: 'ut', j });
  const M = prof.length, V = M * nTh;
  const pos = new Float32Array(V * 3), nor = new Float32Array(V * 3), plat = new Float32Array(V * 2), sida = new Float32Array(V), ao = new Float32Array(V);
  for (let i = 0; i < nTh; i++) {
    const th = i / nTh * TAU, tj = 1 + 0.1 * Math.sin(3 * th + 0.8);
    const rim = P[i][nS - 1], Nr = N[i][nS - 1];
    let E = sub(rim.p, P[i][nS - 2].p);
    const dd = E[0] * Nr[0] + E[1] * Nr[1] + E[2] * Nr[2];
    E = norm([E[0] - Nr[0] * dd, E[1] - Nr[1] * dd, E[2] - Nr[2] * dd]);
    prof.forEach((q, r) => {
      const v = r * nTh + i;
      let p, n, sl, sd;
      if (q.k === 'kant') {
        const c = Math.cos(q.psi), s = Math.sin(q.psi);
        p = [0, 1, 2].map(a => rim.p[a] + Nr[a] * half * tj * c + E[a] * half * tj * s);
        n = norm([0, 1, 2].map(a => Nr[a] * c + E[a] * s));
        sl = [rim.slab[0] * 1.01, rim.slab[1] * 1.01];
        sd = q.psi < Math.PI * 0.85 ? 0 : 1;
      } else {
        const m = P[i][q.j], nn = N[i][q.j], sg = q.k === 'in' ? 1 : -1;
        p = [0, 1, 2].map(a => m.p[a] + nn[a] * half * tj * sg);
        n = nn.map(x => x * sg);
        sl = m.slab; sd = sg > 0 ? 0 : 1;
      }
      pos.set(p, v * 3); nor.set(n, v * 3);
      plat.set([sl[0] / SPAN + 0.5, sl[1] / SPAN + 0.5], v * 2);
      sida[v] = sd;
    });
  }
  // skålen vilar på bordet
  let minY = Infinity, maxY = -Infinity, maxR = 0;
  for (let v = 0; v < V; v++) minY = Math.min(minY, pos[v * 3 + 1]);
  for (let v = 0; v < V; v++) { pos[v * 3 + 1] -= minY; maxY = Math.max(maxY, pos[v * 3 + 1]); maxR = Math.max(maxR, Math.hypot(pos[v * 3], pos[v * 3 + 2])); }
  for (let v = 0; v < V; v++) {
    const y = pos[v * 3 + 1], up = nor[v * 3 + 1];
    // insidan: mörkare nere i skålen; utsidan: mörkare nära bordet
    ao[v] = sida[v] < 0.5 ? lerp(0.62, 1, smooth(0.02, 0.42, y)) : lerp(0.35, 1, smooth(0.0, 0.16, y)) * (up < -0.6 ? 0.5 : 1);
  }
  const idx = [];
  for (let r = 0; r < M - 1; r++) for (let i = 0; i < nTh; i++) {
    const a = r * nTh + i, b = r * nTh + (i + 1) % nTh, c = (r + 1) * nTh + i, d = (r + 1) * nTh + (i + 1) % nTh;
    idx.push(a, b, c, b, d, c);
  }
  orientera(idx, pos, nor);
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(pos, 3));
  g.setAttribute('normal', new BufferAttribute(nor, 3));
  g.setAttribute('aPlatta', new BufferAttribute(plat, 2));
  g.setAttribute('aSida', new BufferAttribute(sida, 1));
  g.setAttribute('aAO', new BufferAttribute(ao, 1));
  g.setIndex(idx);
  g.computeBoundingSphere();
  return { g, radie: maxR, hojd: maxY };
}

// Vänder trianglarna så att framsidan pekar åt samma håll som normalerna
function orientera(idx, pos, nor) {
  let ja = 0, nej = 0;
  for (let t = 0; t < idx.length; t += 3 * 97) {
    const [a, b, c] = [idx[t], idx[t + 1], idx[t + 2]];
    const e1 = [0, 1, 2].map(k => pos[b * 3 + k] - pos[a * 3 + k]), e2 = [0, 1, 2].map(k => pos[c * 3 + k] - pos[a * 3 + k]);
    const n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
    const d = n[0] * nor[a * 3] + n[1] * nor[a * 3 + 1] + n[2] * nor[a * 3 + 2];
    if (d > 0) ja++; else if (d < 0) nej++;
  }
  if (nej > ja) for (let t = 0; t < idx.length; t += 3) { const x = idx[t + 1]; idx[t + 1] = idx[t + 2]; idx[t + 2] = x; }
}

// ---------- Klase ----------
function klot(r, sx, sy, sz, cx, cy, cz, seg, fas) { // en lite tillplattad och knölig kula, rullad för hand
  const W = seg, H = Math.round(seg * 0.62), p = [], n = [], idx = [];
  for (let y = 0; y <= H; y++) {
    const v = y / H, ph = v * Math.PI;
    for (let x = 0; x <= W; x++) {
      const th = x / W * TAU, nx = Math.sin(ph) * Math.cos(th), ny = Math.cos(ph), nz = Math.sin(ph) * Math.sin(th);
      const k = 1 + 0.035 * Math.sin(2.3 * nx + fas) * Math.sin(1.9 * ny + fas * 1.7) + 0.02 * Math.sin(3.1 * nz + fas * 0.6);
      p.push(cx + r * sx * nx * k, cy + r * sy * ny * k, cz + r * sz * nz * k);
      const l = Math.hypot(nx / sx, ny / sy, nz / sz);
      n.push(nx / sx / l, ny / sy / l, nz / sz / l);
    }
  }
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const a = y * (W + 1) + x, b = a + W + 1;
    if (y > 0) idx.push(a, b, a + 1);
    if (y < H - 1) idx.push(a + 1, b, b + 1);
  }
  return { p, n, idx };
}

function klaseGeometri() {
  const r = rng(7), seg = LOWQ ? 18 : 30;
  const kulor = [];
  const varv = (antal, ring, y0, rMin, rMax, fas) => {
    for (let k = 0; k < antal; k++) {
      const a = fas + k / antal * TAU + (r() - 0.5) * 0.22, rr = lerp(rMin, rMax, r());
      const R = ring + (r() - 0.5) * 0.05;
      kulor.push({ c: [Math.cos(a) * R, y0 === null ? rr * 0.92 : y0 + (r() - 0.5) * 0.04, Math.sin(a) * R], r: rr });
    }
  };
  varv(10, 0.56, null, 0.19, 0.25, 0);      // nedersta varvet, störst
  varv(10, 0.66, 0.24, 0.085, 0.12, 0.31);  // mindre kulor i springorna, en bit upp
  varv(10, 0.41, 0.33, 0.15, 0.19, 0.33);   // mellanvarvet
  varv(12, 0.3, 0.52, 0.085, 0.115, 0.1);   // runt ljushållaren
  varv(7, 0.5, 0.47, 0.07, 0.095, 0.9);     // fyllnad högst upp
  const P = [], Nn = [], I = [], A = [];
  const holR = 0.17, hylsR = 0.26, topp = 0.62;
  const aoVid = (p) => { // hur instängd en punkt är bland grannkulorna
    let occ = 0;
    for (const k of kulor) { const d = Math.hypot(p[0] - k.c[0], p[1] - k.c[1], p[2] - k.c[2]) - k.r; if (d > -0.003) occ += smooth(0.1, 0.0, d) * 0.55; }
    const rr = Math.hypot(p[0], p[2]);
    if (rr < hylsR + 0.06 && p[1] < topp) occ += smooth(hylsR + 0.06, hylsR, rr) * 0.4;
    return clamp(1 - occ, 0.18, 1) * lerp(0.45, 1, smooth(0, 0.12, p[1]));
  };
  const lagg = (p, n, idx, aoFn) => {
    orientera(idx, p, n);
    const o = P.length / 3;
    for (let v = 0; v < p.length / 3; v++) {
      const q = [p[v * 3], p[v * 3 + 1], p[v * 3 + 2]];
      P.push(...q); Nn.push(n[v * 3], n[v * 3 + 1], n[v * 3 + 2]); A.push(aoFn(q));
    }
    for (const i of idx) I.push(i + o);
  };
  for (const k of kulor) {
    const s = klot(k.r, 1 + (r() - 0.5) * 0.1, 0.88 + r() * 0.08, 1 + (r() - 0.5) * 0.1, ...k.c, seg, r() * 6);
    lagg(s.p, s.n, s.idx, (q) => {
      // bortse från den egna kulan
      let occ = 0;
      for (const j of kulor) { if (j === k) continue; const d = Math.hypot(q[0] - j.c[0], q[1] - j.c[1], q[2] - j.c[2]) - j.r; occ += smooth(0.1, 0.0, d) * 0.55; }
      const rr = Math.hypot(q[0], q[2]);
      if (rr < hylsR + 0.08 && q[1] < topp) occ += smooth(hylsR + 0.08, hylsR, rr) * 0.35;
      return clamp(1 - occ, 0.16, 1) * lerp(0.4, 1, smooth(0, 0.1, q[1]));
    });
  }
  // ljushållaren i mitten (svarvad profil) och en platt fot under
  const prof = [];
  const n = LOWQ ? 5 : 8;
  prof.push(new Vector2(0.001, 0.2));
  prof.push(new Vector2(holR - 0.02, 0.2));
  for (let k = 0; k <= n; k++) { const a = k / n * Math.PI / 2; prof.push(new Vector2(holR - 0.02 + Math.sin(a) * 0.02, 0.22 - Math.cos(a) * 0.02 + 0.0)); }
  prof.push(new Vector2(holR, topp - 0.03));
  for (let k = 0; k <= n * 2; k++) { const a = k / (n * 2) * Math.PI; prof.push(new Vector2((holR + hylsR) / 2 - Math.cos(a) * (hylsR - holR) / 2, topp - 0.03 + Math.sin(a) * 0.04)); }
  prof.push(new Vector2(hylsR, 0.05));
  prof.push(new Vector2(0.48, 0.04));
  prof.push(new Vector2(0.5, 0.015));
  prof.push(new Vector2(0.48, 0.0));
  prof.push(new Vector2(0.001, 0.0));
  prof.reverse(); // utsidan uppåt, så att Three.js normaler pekar ut ur leran
  const lathe = new LatheGeometry(prof, LOWQ ? 40 : 64);
  const lp = lathe.getAttribute('position').array, ln = lathe.getAttribute('normal').array;
  lagg(Array.from(lp), Array.from(ln), Array.from(lathe.index.array), (q) => {
    const rr = Math.hypot(q[0], q[2]);
    if (rr < holR + 0.005 && q[1] < topp - 0.03) return lerp(0.08, 0.5, smooth(0.2, topp - 0.03, q[1]));
    return aoVid(q);
  });
  lathe.dispose();
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(P), 3));
  g.setAttribute('normal', new BufferAttribute(new Float32Array(Nn), 3));
  g.setAttribute('aAO', new BufferAttribute(new Float32Array(A), 1));
  g.setIndex(I);
  g.computeBoundingSphere();
  let maxY = 0, maxR = 0;
  for (let v = 0; v < P.length / 3; v++) { maxY = Math.max(maxY, P[v * 3 + 1]); maxR = Math.max(maxR, Math.hypot(P[v * 3], P[v * 3 + 2])); }
  return { g, radie: maxR, hojd: maxY };
}

// ---------- Ljus och studio ----------
// En grå studio med stora ljusa skärmar, så att den blanka glasyren får tydliga reflexer (som på fotona).
function studio() {
  const s = new Scene();
  const ruta = (w, h, c, pos, mot) => { const m = new Mesh(new PlaneGeometry(w, h), new MeshBasicMaterial({ color: new Color(c, c * 0.99, c * 0.97) })); m.position.set(...pos); m.lookAt(...mot); s.add(m); };
  const rum = new Mesh(new BoxGeometry(20, 12, 20), new MeshBasicMaterial({ color: new Color(0.42, 0.41, 0.4), side: BackSide }));
  rum.position.y = 4; s.add(rum);
  ruta(9, 6, 7, [0, 9.8, 0], [0, 0, 0]);          // tak-softbox
  ruta(2.2, 7, 11, [-8, 4, 3], [0, 1, 0]);        // smal list till vänster
  ruta(6, 5, 2.4, [8, 3.5, -2], [0, 1, 0]);       // dämpad skärm till höger
  ruta(4, 2, 4, [1, 3, 9], [0, 1, 0]);            // liten framifrån
  const golv = new Mesh(new PlaneGeometry(20, 20), new MeshBasicMaterial({ color: new Color(0.78, 0.76, 0.72) }));
  golv.rotation.x = -Math.PI / 2; golv.position.y = -0.01; s.add(golv);
  return s;
}

function kontaktskugga(storlek, styrka) { // mjuk mörk fläck precis under föremålet
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const x = c.getContext('2d'), gr = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, `rgba(0,0,0,${styrka})`); gr.addColorStop(0.45, `rgba(0,0,0,${styrka * 0.55})`); gr.addColorStop(1, 'rgba(0,0,0,0)');
  x.fillStyle = gr; x.fillRect(0, 0, 128, 128);
  const m = new Mesh(new PlaneGeometry(storlek, storlek), new MeshBasicMaterial({ map: new CanvasTexture(c), transparent: true, depthWrite: false, color: 0x000000 }));
  m.rotation.x = -Math.PI / 2; m.position.y = 0.002;
  return m;
}

function laddaRander() {
  return new Promise((res, rej) => {
    const img = new Image();
    img.onload = () => { const t = new CanvasTexture(img); t.anisotropy = 4; res(t); };
    img.onerror = rej;
    img.src = '/img/sebra-rander.png?v=3';
  });
}

// ---------- Scenen ----------
// lage: 'hero' (båda), 'sebra' eller 'klase'
async function bygg(renderer, lage) {
  const scen = new Scene();
  const pm = new PMREMGenerator(renderer);
  scen.environment = pm.fromScene(studio(), 0.02).texture;
  pm.dispose();
  const sol = new DirectionalLight(0xffffff, 1.5);
  sol.position.set(-3, 6, 3.5);
  sol.castShadow = true;
  sol.shadow.mapSize.set(LOWQ ? 512 : 1024, LOWQ ? 512 : 1024);
  Object.assign(sol.shadow.camera, { left: -2.4, right: 2.4, top: 2.4, bottom: -2.4, near: 1, far: 16 });
  sol.shadow.radius = 10; sol.shadow.blurSamples = 16; sol.shadow.bias = -0.0005;
  scen.add(sol, sol.target);
  const golv = new Mesh(new PlaneGeometry(14, 14), new ShadowMaterial({ opacity: 0.16 }));
  golv.rotation.x = -Math.PI / 2; golv.receiveShadow = true;
  scen.add(golv);

  const foremal = {};
  if (lage !== 'klase') {
    const rander = await laddaRander();
    const { g, radie, hojd } = sebraGeometri(LOWQ ? 150 : 240, LOWQ ? 34 : 52);
    const m = new Mesh(g, medAO(glasyr(0xffffff), rander));
    m.castShadow = true;
    const grp = new Group(); grp.add(m, kontaktskugga(radie * 1.5, 0.32));
    foremal.sebra = { grupp: grp, mesh: m, radie, hojd };
  }
  if (lage !== 'sebra') {
    const { g, radie, hojd } = klaseGeometri();
    const m = new Mesh(g, medAO(glasyr(0x0d0c0b)));
    m.castShadow = true;
    const grp = new Group(); grp.add(m, kontaktskugga(radie * 1.9, 0.5));
    foremal.klase = { grupp: grp, mesh: m, radie, hojd };
  }
  // placering: i toppen står ljusstaken snett bakom skålen till vänster
  if (lage === 'hero') {
    foremal.sebra.grupp.position.set(0.42, 0, 0.18);
    foremal.klase.grupp.position.set(-1.2, 0, -0.45);
    foremal.klase.grupp.scale.setScalar(0.86);
    foremal.sebra.grupp.rotation.y = 0.5; foremal.klase.grupp.rotation.y = 1.2;
  } else {
    const f = foremal[lage];
    f.grupp.rotation.y = lage === 'sebra' ? 0.5 : 0.3;
  }
  for (const f of Object.values(foremal)) scen.add(f.grupp);
  return { scen, foremal, sol };
}

// Kameran: snett ovanifrån, så att allt ryms med lite luft
// Föremålen räknas som cylindrar (samma hur de än är vridna). Kameran flyttas tills de fyller
// en viss del av bilden och ligger mitt i den.
function rama(kamera, lage, aspekt, foremal, fyll) {
  const hero = lage === 'hero';
  // smal bild (mobilen): ljusstaken står längre bak, så att paret blir högre och kan visas större
  if (hero) foremal.klase.grupp.position.set(aspekt < 1.25 ? -0.8 : -1.2, 0, aspekt < 1.25 ? -1.15 : -0.45);
  fyll = fyll || (hero ? 0.86 : 0.8);
  const pts = [];
  for (const [k, f] of Object.entries(foremal)) {
    if (!hero && k !== lage) continue;
    const s = f.grupp.scale.x, r = f.radie * s, h = f.hojd * s, o = f.grupp.position;
    for (let i = 0; i < 16; i++) { const a = i / 16 * TAU; for (const y of [0, h]) pts.push(new Vector3(o.x + Math.cos(a) * r, y, o.z + Math.sin(a) * r)); }
  }
  const el = hero ? 0.52 : (lage === 'sebra' ? 0.66 : 0.6), az = hero ? 0.1 : 0;
  const dir = new Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
  const mitt = new Vector3();
  pts.forEach(p => mitt.add(p)); mitt.multiplyScalar(1 / pts.length);
  let d = 6;
  kamera.aspect = aspekt;
  const hogra = new Vector3(), upp = new Vector3(), q = new Vector3();
  for (let it = 0; it < 6; it++) {
    kamera.position.copy(mitt).addScaledVector(dir, d);
    kamera.near = d * 0.2; kamera.far = d * 4;
    kamera.lookAt(mitt); kamera.updateProjectionMatrix(); kamera.updateMatrixWorld();
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (const p of pts) { q.copy(p).project(kamera); x0 = Math.min(x0, q.x); x1 = Math.max(x1, q.x); y0 = Math.min(y0, q.y); y1 = Math.max(y1, q.y); }
    // flytta mitten så att bilden blir centrerad, och avståndet så att den fyller rätt mycket
    const halvH = Math.tan(kamera.fov * Math.PI / 360) * d, halvB = halvH * aspekt;
    hogra.setFromMatrixColumn(kamera.matrixWorld, 0); upp.setFromMatrixColumn(kamera.matrixWorld, 1);
    mitt.addScaledVector(hogra, (x0 + x1) / 2 * halvB).addScaledVector(upp, (y0 + y1) / 2 * halvH);
    d *= Math.max((x1 - x0) / 2, (y1 - y0) / 2) / fyll;
  }
  if (hero) mitt.addScaledVector(upp, Math.tan(kamera.fov * Math.PI / 360) * d * 0.07);
  kamera.position.copy(mitt).addScaledVector(dir, d);
  kamera.lookAt(mitt); kamera.updateProjectionMatrix();
}

function nyRenderare(canvas, bevara = false) {
  const r = new WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance', preserveDrawingBuffer: bevara });
  r.toneMapping = NeutralToneMapping;
  r.toneMappingExposure = 1.05;
  r.shadowMap.enabled = true;
  r.shadowMap.type = PCFShadowMap;
  r.setClearColor(0x000000, 0);
  return r;
}

// ---------- Live på sidan ----------
async function starta(stage) {
  const lage = stage.dataset.stage;
  const canvas = document.createElement('canvas');
  canvas.className = 'stage__canvas';
  canvas.setAttribute('aria-hidden', 'true');
  let renderer;
  try { renderer = nyRenderare(canvas); } catch (e) { return; } // ingen WebGL: stillbilden får stå kvar
  const { scen, foremal, sol } = await bygg(renderer, lage);
  const kamera = new PerspectiveCamera(26, 1, 0.1, 100);
  stage.appendChild(canvas);

  let bredd = 0, hojd = 0;
  const storlek = () => {
    const b = stage.clientWidth, h = stage.clientHeight;
    if (!b || !h) return false;
    // i mobilen ändras höjden när adressfältet visas och döljs; bygg inte om för det
    if (b === bredd && Math.abs(h - hojd) < 2) return true;
    bredd = b; hojd = h;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, MOBIL ? 1.6 : 1.75));
    renderer.setSize(b, h, false);
    rama(kamera, lage, b / h, foremal);
    etiketter();
    return true;
  };
  // etiketterna i toppen (namn och pris) placeras vid föremålen
  const v3 = new Vector3();
  function etiketter() {
    document.querySelectorAll('[data-etikett]').forEach(el => {
      const f = foremal[el.dataset.etikett];
      if (!f) return;
      // ovanför föremålets högsta punkt i bild (bakre kanten), mitt över föremålet
      v3.set(0, 0, 0).add(f.grupp.position).project(kamera);
      const x = v3.x;
      let y = -Infinity;
      const s = f.grupp.scale.y, r = f.radie * s;
      for (let i = 0; i < 24; i++) {
        const a = i / 24 * TAU;
        v3.set(Math.cos(a) * r * 0.8, f.hojd * s, Math.sin(a) * r * 0.8).add(f.grupp.position).project(kamera);
        y = Math.max(y, v3.y);
      }
      el.style.left = ((x + 1) / 2 * 100).toFixed(2) + '%';
      el.style.top = ((1 - y) / 2 * 100).toFixed(2) + '%';
      el.classList.add('is-placerad');
    });
  }

  // rörelse: långsamt snurr, scroll vrider lite till, och man kan dra
  let snurr = 0, drag = 0, fart = 0, dra = null, synlig = true, tid = performance.now(), behov = true;
  const bas = Object.fromEntries(Object.entries(foremal).map(([k, f]) => [k, f.grupp.rotation.y]));
  canvas.addEventListener('pointerdown', (e) => { dra = { x: e.clientX, id: e.pointerId }; fart = 0; stage.classList.add('is-dras'); });
  window.addEventListener('pointermove', (e) => {
    if (!dra || e.pointerId !== dra.id) return;
    const dx = e.clientX - dra.x; dra.x = e.clientX;
    drag += dx * 0.009; fart = dx * 0.009; behov = true;
  });
  const slapp = (e) => { if (dra && e.pointerId === dra.id) { dra = null; stage.classList.remove('is-dras'); } };
  window.addEventListener('pointerup', slapp);
  window.addEventListener('pointercancel', slapp);
  window.addEventListener('scroll', () => { behov = true; }, { passive: true });
  new IntersectionObserver(([e]) => { synlig = e.isIntersecting; if (synlig) behov = true; }, { rootMargin: '120px' }).observe(stage);
  new ResizeObserver(() => { if (storlek()) behov = true; }).observe(stage);

  let forsta = true, udda = false;
  function ruta(nu) {
    requestAnimationFrame(ruta);
    const dt = Math.min(0.05, (nu - tid) / 1000); tid = nu;
    if (!synlig || document.hidden || !stage.offsetParent) return;
    const still = STILL.matches;
    if (!still) { snurr += dt * 0.14; behov = true; }
    if (!dra && fart && !still) { drag += fart; fart *= 0.93; if (Math.abs(fart) < 1e-4) fart = 0; behov = true; }
    if (!behov) return;
    // telefoner: halv bildfrekvens när ingen rör sidan (snurret är långsamt nog)
    udda = !udda;
    if (MOBIL && !dra && !fart && udda && !forsta) return;
    behov = false;
    const sc = lage === 'hero' ? clamp(window.scrollY / Math.max(1, stage.offsetHeight), 0, 1.5) : 0;
    for (const [k, f] of Object.entries(foremal)) {
      const riktning = k === 'klase' && lage === 'hero' ? -0.7 : 1;
      f.grupp.rotation.y = bas[k] + (snurr + sc * 1.1) * riktning + drag;
    }
    if (!bredd && !storlek()) return;
    renderer.render(scen, kamera);
    if (forsta) { forsta = false; stage.classList.add('is-live'); }
  }
  sol.target.position.set(0, 0, 0);
  storlek();
  requestAnimationFrame(ruta);
}

document.querySelectorAll('[data-stage]').forEach(s => { starta(s).catch((e) => console.warn('3D kunde inte starta', e)); });

// Stillbilderna i img/3d/ tas fram härifrån (lokalt, med ?stillbild i adressen): window.stillbild('hero', 1600, 1200)
if (new URLSearchParams(location.search).has('stillbild')) {
  window.stillbild = async (lage, b, h) => {
    const c = document.createElement('canvas'); c.width = b; c.height = h;
    const r = nyRenderare(c, true);
    r.setPixelRatio(1); r.setSize(b, h, false);
    const { scen, foremal } = await bygg(r, lage);
    const k = new PerspectiveCamera(26, b / h, 0.1, 100);
    rama(k, lage, b / h, foremal);
    r.render(scen, k);
    const url = c.toDataURL('image/png');
    r.dispose();
    return url;
  };
}
