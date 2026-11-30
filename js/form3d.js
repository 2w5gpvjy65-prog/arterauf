// 3D: skålen Sebra och ljusstaken Klase, byggda i Three.js efter tjejernas egna foton.
// Sebra: en kavlad platta med tjocklek som formats till en femflikig skål med vågig kant. Ränderna är
// genererade så att de följer formen som de handmålade (img/sebra-rander.png, R = insidan, G = utsidan).
// Klase: en ljushållare omgiven av blanka lerkulor i tre varv.
// Sidan visar en stillbild (img/3d/*.webp) tills 3D:n är igång, och behåller den om WebGL saknas.
import {
  WebGLRenderer, Scene, PerspectiveCamera, Group, Mesh, BufferGeometry, BufferAttribute, MeshPhysicalMaterial,
  MeshStandardMaterial, MeshBasicMaterial, ShadowMaterial, PlaneGeometry, BoxGeometry, LatheGeometry, DirectionalLight, PointLight, Color, Vector2,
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
function glasyr(color, rough = 0.2) {
  return new MeshPhysicalMaterial({
    color, roughness: LOWQ ? rough - 0.04 : rough, metalness: 0,
    clearcoat: LOWQ ? 0 : 1, clearcoatRoughness: 0.08, envMapIntensity: 1,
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
// Efter fotona: en låg, bred "puck" av lerkulor som smält ihop (ungefär 3:1). Två varv kulor bildar en nästan
// lodrät sida, två varv till ligger ovanpå runt ett brett hål för ljuset. Kulorna är ungefär lika stora,
// lite tillplattade och knöliga. Formen räknas fram som ett avståndsfält där kulorna smälter ihop mjukt
// (som lera som tryckts ihop), och ytan plockas ut med "surface nets".
function brus(x, y, z) { // mjukt värdebrus i [-1, 1]
  const fl = Math.floor, i = fl(x), j = fl(y), k = fl(z), u = x - i, v = y - j, w = z - k;
  const hs = (a, b, c) => { let t = Math.imul(a, 374761393) + Math.imul(b, 668265263) + Math.imul(c, 2147483647); t = Math.imul(t ^ t >>> 13, 1274126177); return ((t ^ t >>> 16) >>> 0) / 2147483648 - 1; };
  const su = u * u * (3 - 2 * u), sv = v * v * (3 - 2 * v), sw = w * w * (3 - 2 * w);
  return lerp(lerp(lerp(hs(i, j, k), hs(i + 1, j, k), su), lerp(hs(i, j + 1, k), hs(i + 1, j + 1, k), su), sv), lerp(lerp(hs(i, j, k + 1), hs(i + 1, j, k + 1), su), lerp(hs(i, j + 1, k + 1), hs(i + 1, j + 1, k + 1), su), sv), sw);
}
// Kärnan: en låg, rundad kaka av lera. Kulorna trycks fast på den och sitter till en tredjedel inne i den,
// så att glasyren fyller springorna, som på den riktiga ljusstaken.
const KARNA = { R: 0.64, H: 0.5, e: 0.2 };
function karna(x, y, z) {
  const { R, H, e } = KARNA, qx = Math.hypot(x, z) - (R - e), qy = Math.abs(y - H / 2) - (H / 2 - e);
  return Math.min(Math.max(qx, qy), 0) + Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) - e;
}
function klaseKulor() {
  const r = rng(23), kulor = [];
  const grad = (x, y, z) => {
    const e = 0.002, gx = karna(x + e, y, z) - karna(x - e, y, z), gy = karna(x, y + e, z) - karna(x, y - e, z), gz = karna(x, y, z + e) - karna(x, y, z - e);
    const l = Math.hypot(gx, gy, gz) || 1; return [gx / l, gy / l, gz / l];
  };
  // Kulorna läggs ut en i taget där det finns plats: stora nertill på sidan, mindre ovanpå och närmast hålet.
  // Andra omgången fyller luckorna med små kulor.
  const lagg = (forsok, skala, tat) => {
    for (let t = 0; t < forsok; t++) {
      const a = r() * TAU, rad = 0.2 + r() * 0.6;
      let x = Math.cos(a) * rad, y = r() * 0.6, z = Math.sin(a) * rad;
      for (let s = 0; s < 5; s++) { const d = karna(x, y, z), g = grad(x, y, z); x -= g[0] * d; y -= g[1] * d; z -= g[2] * d; }
      const rr = Math.hypot(x, z), g = grad(x, y, z);
      if (y < 0.07 || rr < 0.31) continue;
      const rb = lerp(0.178, 0.138, clamp(g[1], 0, 1)) * lerp(0.82, 1, clamp((rr - 0.33) / 0.3, 0, 1)) * (0.86 + 0.28 * r()) * skala;
      const c = [x + g[0] * rb * 0.12, y + g[1] * rb * 0.12, z + g[2] * rb * 0.12];
      if (kulor.some((k) => Math.hypot(k.c[0] - c[0], k.c[1] - c[1], k.c[2] - c[2]) < tat * (k.r + rb))) continue;
      kulor.push({ c, r: rb, sy: 0.88 + r() * 0.12, sx: 1 + (r() - 0.5) * 0.22, sz: 1 + (r() - 0.5) * 0.22, f: r() * TAU });
    }
  };
  lagg(2500, 1, 0.97);
  lagg(2500, 0.72, 0.93);
  return kulor;
}

function klaseGeometri() {
  const kulor = klaseKulor();
  const h = LOWQ ? 0.028 : 0.018, K = 0.022;
  const X0 = -1.15, Y0 = -0.04, Z0 = -1.15;
  const nx = Math.ceil(2.3 / h) + 1, ny = Math.ceil(0.95 / h) + 1, nz = nx;
  const id = (i, j, k) => (k * ny + j) * nx + i;
  const S = new Float32Array(nx * ny * nz);
  // mjuk union av kulorna: summan av exp(-d/K)
  for (const b of kulor) {
    const m = b.r * 1.15 + 9 * K;
    const i0 = Math.max(0, Math.floor((b.c[0] - m - X0) / h)), i1 = Math.min(nx - 1, Math.ceil((b.c[0] + m - X0) / h));
    const j0 = Math.max(0, Math.floor((b.c[1] - m - Y0) / h)), j1 = Math.min(ny - 1, Math.ceil((b.c[1] + m - Y0) / h));
    const k0 = Math.max(0, Math.floor((b.c[2] - m - Z0) / h)), k1 = Math.min(nz - 1, Math.ceil((b.c[2] + m - Z0) / h));
    for (let k = k0; k <= k1; k++) for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const dx = (X0 + i * h - b.c[0]) / b.sx, dy = (Y0 + j * h - b.c[1]) / b.sy, dz = (Z0 + k * h - b.c[2]) / b.sz;
      const l = Math.hypot(dx, dy, dz) || 1e-6, knol = 1 + 0.06 * Math.sin(2.1 * dx / l + b.f) * Math.sin(1.7 * dz / l + b.f * 1.3) + 0.04 * Math.sin(2.9 * dy / l + b.f * 0.7);
      S[id(i, j, k)] += Math.exp(-(l - b.r * knol) / K);
    }
  }
  const holR = 0.222;
  const smax = (a, b, k) => { const t = clamp(0.5 + 0.5 * (a - b) / k, 0, 1); return lerp(b, a, t) + k * t * (1 - t); };
  const D = new Float32Array(nx * ny * nz);
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const x = X0 + i * h, y = Y0 + j * h, z = Z0 + k * h, rr = Math.hypot(x, z);
    const v = S[id(i, j, k)];
    // kärnan smälter ihop med kulorna på samma mjuka sätt, så att springorna fylls
    const vk = v + Math.exp(-karna(x, y, z) / K);
    let d = vk > 1e-30 ? -K * Math.log(vk) : 1;
    // knöligt, som för hand
    d += 0.003 * Math.sin(13 * x + 1.3) * Math.sin(11 * y + 0.7) * Math.sin(15 * z + 2.1);
    // hålet för ljuset (rundad kant) och platt botten
    d = smax(d, -Math.max(rr - holR, 0.13 - y), 0.05);
    d = smax(d, -y, 0.02);
    D[id(i, j, k)] = d;
  }
  const las = (x, y, z) => { // trilinjär avläsning
    const fx = clamp((x - X0) / h, 0, nx - 1.001), fy = clamp((y - Y0) / h, 0, ny - 1.001), fz = clamp((z - Z0) / h, 0, nz - 1.001);
    const i = fx | 0, j = fy | 0, k = fz | 0, u = fx - i, v = fy - j, w = fz - k;
    const c = (a, b, e) => D[id(i + a, j + b, k + e)];
    return lerp(lerp(lerp(c(0, 0, 0), c(1, 0, 0), u), lerp(c(0, 1, 0), c(1, 1, 0), u), v), lerp(lerp(c(0, 0, 1), c(1, 0, 1), u), lerp(c(0, 1, 1), c(1, 1, 1), u), v), w);
  };
  // surface nets: en punkt i varje cell som ytan går igenom
  const cid = (i, j, k) => (k * (ny - 1) + j) * (nx - 1) + i;
  const cell = new Int32Array((nx - 1) * (ny - 1) * (nz - 1)).fill(-1);
  const P = [], Nn = [], A = [], I = [];
  const kanter = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  const hx = [0, 1, 0, 1, 0, 1, 0, 1], hy = [0, 0, 1, 1, 0, 0, 1, 1], hz = [0, 0, 0, 0, 1, 1, 1, 1];
  const vals = new Float32Array(8);
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let inne = 0;
    for (let c = 0; c < 8; c++) { vals[c] = D[id(i + hx[c], j + hy[c], k + hz[c])]; if (vals[c] < 0) inne++; }
    if (inne === 0 || inne === 8) continue;
    let sx = 0, sy = 0, sz = 0, n = 0;
    for (const [a, b] of kanter) {
      const va = vals[a], vb = vals[b];
      if ((va < 0) === (vb < 0)) continue;
      const t = va / (va - vb);
      sx += hx[a] + (hx[b] - hx[a]) * t; sy += hy[a] + (hy[b] - hy[a]) * t; sz += hz[a] + (hz[b] - hz[a]) * t; n++;
    }
    const x = X0 + (i + sx / n) * h, y = Y0 + (j + sy / n) * h, z = Z0 + (k + sz / n) * h, e = h * 0.5;
    let gx = las(x + e, y, z) - las(x - e, y, z), gy = las(x, y + e, z) - las(x, y - e, z), gz = las(x, y, z + e) - las(x, y, z - e);
    let gl = Math.hypot(gx, gy, gz) || 1; gx /= gl; gy /= gl; gz /= gl;
    // glasyren är inte spegelslät: små ojämnheter bryter upp reflexerna
    gx += 0.08 * brus(x * 26, y * 26, z * 26) + 0.06 * brus(x * 90, y * 90, z * 90); gy += 0.08 * brus(x * 26 + 40, y * 26, z * 26) + 0.06 * brus(x * 90 + 9, y * 90, z * 90); gz += 0.08 * brus(x * 26, y * 26 + 40, z * 26) + 0.06 * brus(x * 90, y * 90 + 9, z * 90);
    gl = Math.hypot(gx, gy, gz) || 1; gx /= gl; gy /= gl; gz /= gl;
    // AO ur avståndsfältet: hur nära annan lera punkten ligger längs normalen
    let occ = 0;
    for (let s = 1; s <= 5; s++) { const dd = s * 0.035; occ += (dd - las(x + gx * dd, y + gy * dd, z + gz * dd)) / Math.pow(2, s); }
    let ao = clamp(1 - occ * 7, 0.12, 1) * lerp(0.4, 1, smooth(0, 0.12, y));
    if (Math.hypot(x, z) < holR + 0.01 && y < 0.5) ao *= lerp(0.25, 1, smooth(0.13, 0.5, y));
    cell[cid(i, j, k)] = P.length / 3;
    P.push(x, y, z); Nn.push(gx, gy, gz); A.push(ao);
  }
  // en fyrhörning för varje gallerkant som ytan korsar
  const quad = (a, b, c, d, fram) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; if (fram) I.push(a, b, c, a, c, d); else I.push(a, c, b, a, d, c); };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const v0 = D[id(i, j, k)] < 0;
    if (v0 !== (D[id(i + 1, j, k)] < 0)) quad(cell[cid(i, j - 1, k - 1)], cell[cid(i, j, k - 1)], cell[cid(i, j, k)], cell[cid(i, j - 1, k)], v0);
    if (v0 !== (D[id(i, j + 1, k)] < 0)) quad(cell[cid(i - 1, j, k - 1)], cell[cid(i - 1, j, k)], cell[cid(i, j, k)], cell[cid(i, j, k - 1)], v0);
    if (v0 !== (D[id(i, j, k + 1)] < 0)) quad(cell[cid(i - 1, j - 1, k)], cell[cid(i, j - 1, k)], cell[cid(i, j, k)], cell[cid(i - 1, j, k)], v0);
  }
  orientera(I, P, Nn);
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
function studio(golvFarg = [0.78, 0.76, 0.72]) {
  const s = new Scene();
  const ruta = (w, h, c, pos, mot) => { const m = new Mesh(new PlaneGeometry(w, h), new MeshBasicMaterial({ color: new Color(c, c * 0.99, c * 0.97) })); m.position.set(...pos); m.lookAt(...mot); s.add(m); };
  const rum = new Mesh(new BoxGeometry(20, 12, 20), new MeshBasicMaterial({ color: new Color(0.42, 0.41, 0.4), side: BackSide }));
  rum.position.y = 4; s.add(rum);
  ruta(9, 6, 7, [0, 9.8, 0], [0, 0, 0]);          // tak-softbox
  ruta(2.2, 7, 11, [-8, 4, 3], [0, 1, 0]);        // smal list till vänster
  ruta(6, 5, 2.4, [8, 3.5, -2], [0, 1, 0]);       // dämpad skärm till höger
  ruta(4, 2, 4, [1, 3, 9], [0, 1, 0]);            // liten framifrån
  const golv = new Mesh(new PlaneGeometry(20, 20), new MeshBasicMaterial({ color: new Color(...golvFarg) }));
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

// Ett kronljus som brunnit en bit, med en låga som fladdrar och lyser upp glasyren
function ljus(botten) {
  const grp = new Group();
  const R = 0.2, H = 1.45, topp = botten + H;
  const prof = [new Vector2(0.001, botten), new Vector2(R, botten), new Vector2(R, topp - 0.05)];
  for (let k = 1; k <= 6; k++) { const a = k / 6 * Math.PI / 2; prof.push(new Vector2(R - 0.05 + Math.cos(a) * 0.05, topp - 0.05 + Math.sin(a) * 0.05)); }
  prof.push(new Vector2(R * 0.6, topp - 0.004), new Vector2(0.001, topp - 0.035));
  const stearin = new Mesh(new LatheGeometry(prof, LOWQ ? 32 : 56), new MeshStandardMaterial({ color: 0xf1ebe2, roughness: 0.85, envMapIntensity: 0.55, emissive: 0xff9a3c, emissiveIntensity: 0.04 }));
  stearin.castShadow = true;
  const vek = new Mesh(new BoxGeometry(0.016, 0.1, 0.016), new MeshBasicMaterial({ color: 0x1b130d }));
  vek.position.y = topp + 0.02;
  // lågan: en droppe med en ljusare kärna
  const droppe = (hojd, bredd) => {
    const q = [];
    for (let k = 0; k <= 14; k++) { const t = k / 14; q.push(new Vector2(Math.max(0.0005, bredd * Math.pow(Math.sin(Math.PI * Math.pow(t, 0.72)), 0.85) * (1 - 0.25 * t)), t * hojd)); }
    return new LatheGeometry(q, 24);
  };
  const add = (c, o) => new MeshBasicMaterial({ color: c, transparent: true, opacity: o, blending: 2, depthWrite: false });
  const laga = new Group();
  const yttre = new Mesh(droppe(0.36, 0.062), add(0xff9a3a, 0.85));
  const inre = new Mesh(droppe(0.22, 0.036), add(0xfff0d0, 0.95));
  inre.position.y = 0.025;
  laga.add(yttre, inre);
  laga.position.y = topp + 0.045;
  // ljusskenet runt lågan (vänds mot kameran)
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const x = c.getContext('2d'), gr = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, 'rgba(255,190,110,0.55)'); gr.addColorStop(0.25, 'rgba(255,150,70,0.18)'); gr.addColorStop(1, 'rgba(255,120,40,0)');
  x.fillStyle = gr; x.fillRect(0, 0, 128, 128);
  const sken = new Mesh(new PlaneGeometry(1.5, 1.5), new MeshBasicMaterial({ map: new CanvasTexture(c), transparent: true, blending: 2, depthWrite: false, depthTest: false }));
  sken.renderOrder = 10; // ovanpå allt, annars skär skenet genom ljuset
  sken.position.y = topp + 0.17;
  const lampa = new PointLight(0xffa456, 2.6, 0, 1.6);
  lampa.position.y = topp + 0.2;
  grp.add(stearin, vek, laga, sken, lampa);
  return { grupp: grp, laga, sken, lampa, topp: topp + 0.42 };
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
// lage: 'hero' (Klase med ett tänt ljus på en röd duk), 'sebra' eller 'klase'
async function bygg(renderer, lage) {
  const scen = new Scene();
  const pm = new PMREMGenerator(renderer);
  scen.environment = pm.fromScene(lage === 'hero' ? studio([0.62, 0.12, 0.13]) : studio(), 0.02).texture;
  pm.dispose();
  const sol = new DirectionalLight(0xffffff, 1.5);
  sol.position.set(-3, 6, 3.5);
  sol.castShadow = true;
  sol.shadow.mapSize.set(LOWQ ? 512 : 1024, LOWQ ? 512 : 1024);
  Object.assign(sol.shadow.camera, { left: -2.4, right: 2.4, top: 2.4, bottom: -2.4, near: 1, far: 16 });
  sol.shadow.radius = 10; sol.shadow.blurSamples = 16; sol.shadow.bias = -0.0005;
  scen.add(sol, sol.target);
  const golv = new Mesh(new PlaneGeometry(14, 14), new ShadowMaterial({ opacity: lage === 'hero' ? 0.24 : 0.16 }));
  golv.rotation.x = -Math.PI / 2; golv.receiveShadow = true;
  scen.add(golv);

  const foremal = {};
  if (lage === 'sebra') {
    const rander = await laddaRander();
    const { g, radie, hojd } = sebraGeometri(LOWQ ? 150 : 240, LOWQ ? 34 : 52);
    const m = new Mesh(g, medAO(glasyr(0xffffff), rander));
    m.castShadow = true;
    const grp = new Group(); grp.add(m, kontaktskugga(radie * 1.5, 0.32));
    foremal.sebra = { grupp: grp, mesh: m, radie, hojd };
  }
  if (lage !== 'sebra') {
    const { g, radie, hojd } = klaseGeometri();
    const m = new Mesh(g, medAO(glasyr(0x080706, 0.24)));
    m.castShadow = true;
    const grp = new Group(); grp.add(m, kontaktskugga(radie * 1.9, 0.5));
    foremal.klase = { grupp: grp, mesh: m, radie, hojd, kropp: hojd };
    if (lage === 'hero') {
      const l = ljus(0.13);
      grp.add(l.grupp);
      foremal.klase.hojd = l.topp;
      foremal.klase.ljus = l;
      sol.intensity = 0.9;
    }
  }
  // placering: i toppen står ljusstaken snett bakom skålen till vänster
  foremal[lage === 'hero' ? 'klase' : lage].grupp.rotation.y = lage === 'sebra' ? 0.5 : 0.3;
  for (const f of Object.values(foremal)) scen.add(f.grupp);
  return { scen, foremal, sol };
}

// Kameran: snett ovanifrån, så att allt ryms med lite luft
// Föremålen räknas som cylindrar (samma hur de än är vridna). Kameran flyttas tills de fyller
// en viss del av bilden och ligger mitt i den.
function rama(kamera, lage, aspekt, foremal, fyll) {
  const hero = lage === 'hero';
  fyll = fyll || (hero ? 0.8 : 0.8);
  const pts = [];
  for (const [k, f] of Object.entries(foremal)) {
    if (k !== (hero ? 'klase' : lage)) continue;
    const s = f.grupp.scale.x, r = f.radie * s, h = f.hojd * s, o = f.grupp.position;
    for (let i = 0; i < 16; i++) { const a = i / 16 * TAU; for (const y of [0, h]) pts.push(new Vector3(o.x + Math.cos(a) * r, y, o.z + Math.sin(a) * r)); }
  }
  const el = hero ? 0.42 : (lage === 'sebra' ? 0.66 : 0.6), az = 0;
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
      const s = f.grupp.scale.y, r = f.radie * s;
      if (el.dataset.sida) { // till höger om föremålet, i höjd med ovansidan
        let xm = -Infinity, ym = -Infinity;
        for (let i = 0; i < 24; i++) { const a = i / 24 * TAU; v3.set(Math.cos(a) * r, (f.kropp || f.hojd) * s * 0.7, Math.sin(a) * r).add(f.grupp.position).project(kamera); xm = Math.max(xm, v3.x); }
        v3.set(0, (f.kropp || f.hojd) * s, 0).add(f.grupp.position).project(kamera); ym = v3.y;
        el.style.left = ((xm + 1) / 2 * 100).toFixed(2) + '%';
        el.style.top = ((1 - ym) / 2 * 100).toFixed(2) + '%';
        el.classList.add('is-placerad');
        return;
      }
      v3.set(0, 0, 0).add(f.grupp.position).project(kamera);
      const x = v3.x;
      let y = -Infinity;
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
    const l = foremal.klase && foremal.klase.ljus;
    if (l) {
      l.sken.quaternion.copy(kamera.quaternion);
      if (!still) {
        const t = nu / 1000, f = 1 + 0.07 * Math.sin(t * 9.3) + 0.045 * Math.sin(t * 15.7 + 1.1) + 0.03 * Math.sin(t * 27.1 + 2.3);
        l.laga.scale.set(1 / Math.sqrt(f), f, 1 / Math.sqrt(f));
        l.laga.rotation.z = 0.05 * Math.sin(t * 2.7) + 0.03 * Math.sin(t * 6.1 + 0.5);
        l.lampa.intensity = 2.6 * (0.86 + 0.14 * f);
        l.sken.scale.setScalar(0.94 + 0.06 * f);
        behov = true;
      }
    }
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
    if (foremal.klase && foremal.klase.ljus) foremal.klase.ljus.sken.quaternion.copy(k.quaternion);
    r.render(scen, k);
    const url = c.toDataURL('image/png');
    r.dispose();
    return url;
  };
  // Jämför med ett foto: samma vinkel (el = höjd över bordet i grader), vridning rot (radianer)
  window.prov = async (lage, b, h, el, rot = 0) => {
    const c = document.createElement('canvas'); c.width = b; c.height = h;
    const r = nyRenderare(c, true);
    r.setPixelRatio(1); r.setSize(b, h, false);
    const { scen, foremal } = await bygg(r, lage);
    foremal[lage].grupp.rotation.y = rot;
    const k = new PerspectiveCamera(26, b / h, 0.1, 100);
    const f = foremal[lage], e = el * Math.PI / 180, mitt = new Vector3(0, f.hojd * 0.4, 0);
    const d = f.radie * 2 / Math.tan(13 * Math.PI / 180) * 0.62;
    k.position.set(0, Math.sin(e) * d, Math.cos(e) * d).add(mitt); k.lookAt(mitt); k.updateProjectionMatrix();
    r.render(scen, k);
    const url = c.toDataURL('image/png');
    r.dispose();
    return url;
  };
}
