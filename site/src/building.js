/* UMG Uralsk | public architectural interpretation. See SOURCES.md.
 * The exterior and interior shell share a single set of local coordinates. */
import { drum, streetElevation, vestibuleShell, porch } from './architectural.js';
import * as THREE from 'three';
import { Batch, DEG, LAYOUT, FLOOR, ROOF, ATTIC, PODIUM, polar, clamp, mulberry32, cachedMaterial, addRotundaRing } from './core.js';

const R = LAYOUT.rotunda;
const B = LAYOUT.block;
const W = LAYOUT.wing;
const G = LAYOUT.gallery;

/* ---------------------------------------------------------------- helpers */
function frame(x0, z0, x1, z1) {
  const dx = x1 - x0, dz = z1 - z0;
  const len = Math.hypot(dx, dz);
  const ux = dx / len, uz = dz / len;
  return { x0, z0, ux, uz, nx: -uz, nz: ux, len };
}

function inFrame(f, u, v) {
  return { x: f.x0 + f.ux * u + f.nx * v, z: f.z0 + f.uz * u + f.nz * v, ry: Math.atan2(-f.uz, f.ux) };
}

/* --------------------------------------------------------------- windows */
/* Tall arched window pair for the wings — 3-storey height with bronze glass */
function tallArchedVitrage(batch, M, f, u, baseY, w, totalH) {
  const p = inFrame(f, u, 0.02);
  const pg = inFrame(f, u, 0.08);
  const ry = p.ry;
  // Hollow 4-side dark frame (so glass is transparent from inside too)
  const ft = 0.08;
  for (const sgn of [-1, 1]) {
    const q = inFrame(f, u + sgn * (w / 2 + ft / 2), 0.02);
    batch.box(M.metalDark, ft, totalH, 0.32, q.x, baseY + totalH / 2, q.z, ry);
  }
  batch.box(M.metalDark, w + ft * 2, ft, 0.32, p.x, baseY + ft / 2, p.z, ry);
  batch.box(M.metalDark, w + ft * 2, ft, 0.32, p.x, baseY + totalH - ft / 2, p.z, ry);
  // Bronze tinted glass — reflective, NOT black holes
  batch.box(M.glassBronze, w - 0.04, totalH - 0.12, 0.04, pg.x, baseY + totalH / 2, pg.z, ry);
  // Mullion grid (horizontal transom bars every floor height)
  for (let lv = 0; lv < 3; lv++) {
    const q = inFrame(f, u, 0.11);
    batch.box(M.metalWhite, w + 0.06, 0.08, 0.1, q.x, baseY + lv * 3.6, q.z, ry);
  }
  // Vertical mullions
  const nMull = 3;
  for (let k = 0; k <= nMull; k++) {
    const mu = u + (k / nMull - 0.5) * w;
    const q = inFrame(f, mu, 0.11);
    batch.box(M.metalWhite, 0.06, totalH - 0.1, 0.08, q.x, baseY + totalH / 2, q.z, ry);
  }
  // White column surrounds on each side
  for (const sgn of [-1, 1]) {
    const cu = u + sgn * (w / 2 + 0.22);
    const q = inFrame(f, cu, 0.14);
    batch.cyl(M.stone, 0.14, 0.16, totalH + 0.2, 10, q.x, baseY + totalH / 2, q.z);
    // Capital
    batch.box(M.stone, 0.42, 0.18, 0.42, q.x, baseY + totalH + 0.1, q.z, ry);
    // Base
    batch.box(M.stone, 0.4, 0.2, 0.4, q.x, baseY + 0.1, q.z, ry);
  }
  // Arch head
  const archRad = w / 2 + 0.1;
  const arc = new THREE.TorusGeometry(archRad, 0.1, 6, 18, Math.PI);
  const pa = inFrame(f, u, 0.12);
  const m = new THREE.Matrix4().compose(
    new THREE.Vector3(pa.x, baseY + totalH, pa.z),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, 0)),
    new THREE.Vector3(1, 1, 1));
  batch.add(arc, M.stone, m);
  // Arch glass fill
  const headGeo = new THREE.CylinderGeometry(w / 2 - 0.03, w / 2 - 0.03, 0.05, 20, 1, false, 0, Math.PI);
  const qHead = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, 0))
    .multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2, 0, 0)));
  const hm = new THREE.Matrix4().compose(
    new THREE.Vector3(pg.x, baseY + totalH, pg.z), qHead, new THREE.Vector3(1, 1, 1));
  batch.add(headGeo, M.glassBronze, hm);
}

/* Regular window with hollow frame, reflective glass, sill, and visible white crossbars */
function rectWindow(batch, M, f, u, y0, w, h, opts = {}) {
  const { depth = 0.26, glassMat = M.glassTint, frameMat = M.stone } = opts;
  const p = inFrame(f, u, -0.04);
  const pg = inFrame(f, u, 0.04);
  const ft = 0.055;
  // Hollow 4-side dark sash frame (clear opening for glass — visible from both sides)
  for (const sgn of [-1, 1]) {
    const qj = inFrame(f, u + sgn * (w / 2 - ft / 2), -0.04);
    batch.box(M.metalDark, ft, h, depth, qj.x, y0 + h / 2, qj.z, p.ry);
  }
  batch.box(M.metalDark, w, ft, depth, p.x, y0 + ft / 2, p.z, p.ry);
  batch.box(M.metalDark, w, ft, depth, p.x, y0 + h - ft / 2, p.z, p.ry);
  // Reflective tinted glass pane
  batch.box(glassMat, w - ft * 2, h - ft * 2, 0.03, pg.x, y0 + h / 2, pg.z, p.ry);
  // Window frame / nalichnik (exterior)
  const sw = 0.12;
  for (const sgn of [-1, 1]) {
    const q = inFrame(f, u + sgn * (w / 2 + sw / 2), 0.10);
    batch.box(frameMat, sw, h + sw * 2, 0.2, q.x, y0 + h / 2, q.z, q.ry);
  }
  for (const yy of [y0 - sw / 2, y0 + h + sw / 2]) {
    const q = inFrame(f, u, 0.10);
    batch.box(frameMat, w + sw * 2, sw, 0.2, q.x, yy, q.z, q.ry);
  }
  // Exterior sill
  const q = inFrame(f, u, 0.14);
  batch.box(M.stone, w + 0.34, 0.12, 0.3, q.x, y0 - 0.06, q.z, q.ry);
  // Interior white window sill
  const qi = inFrame(f, u, -0.22);
  batch.box(M.stone, w + 0.18, 0.06, 0.22, qi.x, y0 - 0.03, qi.z, qi.ry);
  // White crossbars (horizontal transom + vertical mullion, proud of glass on both sides)
  batch.box(M.metalWhite, w - 0.08, 0.055, 0.08, pg.x, y0 + h * 0.56, pg.z, p.ry);
  batch.box(M.metalWhite, 0.055, h - 0.08, 0.08, pg.x, y0 + h / 2, pg.z, p.ry);
}

/* ------------------------------------------------------------ wall panel */
function facade(batch, M, f, opts = {}) {
  const {
    levels = 4, height = 3.6,
    bay = 3.6, winW = 1.55, winH = 2.15, sillH = 0.95,
    pilaster = true, tallArch = false, tallArchBays = [],
    cornice = true, parapet = true, trim = true, baseY = 0, plinth = true,
    skipBays = [], buildWalls = true, buildInnerLining = true,
  } = opts;

  const L = f.len;
  const bays = Math.max(1, Math.round(L / bay));
  const step = L / bays;

  // Perimeter-only Plinth (never fills interior!)
  if (plinth) {
    const q = inFrame(f, L / 2, 0.04);
    batch.box(M.graniteDark, L + 0.16, 0.62, 0.34, q.x, baseY + 0.31, q.z, q.ry);
  }

  // Perimeter-only String courses between levels (never fills interior!)
  if (trim) {
    for (let i = 1; i < levels; i++) {
      const q = inFrame(f, L / 2, 0.06);
      batch.box(M.stone, L + 0.16, 0.22, 0.36, q.x, baseY + i * height, q.z, q.ry);
    }
  }

  // Helper to stamp wall pier/spandrel for both exterior M.plaster and interior M.plasterWall
  const wallBox = (uCenter, yCenter, bw, bh) => {
    if (bw <= 0.01 || bh <= 0.01) return;
    if (buildWalls) {
      const qe = inFrame(f, uCenter, -0.09);
      batch.box(M.plaster, bw, bh, 0.18, qe.x, yCenter, qe.z, qe.ry);
    }
    if (buildInnerLining) {
      const qi = inFrame(f, uCenter, -0.25);
      batch.box(M.plasterWall, bw, bh, 0.12, qi.x, yCenter, qi.z, qi.ry);
    }
  };

  // Window bays + perforated exterior & interior wall shells
  for (let i = 0; i < bays; i++) {
    const u = step * (i + 0.5);
    if (skipBays.includes(i)) {
      if (buildWalls || buildInnerLining) {
        wallBox(u, baseY + (levels * height) / 2, step + 0.02, levels * height);
      }
      continue;
    }
    if (tallArch && tallArchBays.includes(i)) {
      const aw = winW + 0.6;
      const totalH = (levels - 1) * height + winH;
      const pierW = Math.max(0, (step - aw) / 2);
      // Piers flanking the tall arched vitrage (all levels)
      if (pierW > 0.02) {
        const fullH = levels * height;
        wallBox(u - aw / 2 - pierW / 2, baseY + fullH / 2, pierW + 0.02, fullH);
        wallBox(u + aw / 2 + pierW / 2, baseY + fullH / 2, pierW + 0.02, fullH);
      }
      // Spandrel below ground sill
      wallBox(u, baseY + sillH / 2, aw + 0.02, sillH);
      // Spandrel above top of arch
      const topH = levels * height - (sillH + totalH);
      if (topH > 0.02) {
        wallBox(u, baseY + sillH + totalH + topH / 2, aw + 0.02, topH);
      }
      // Full 3-storey arched vitrage
      tallArchedVitrage(batch, M, f, u, baseY + sillH, aw, totalH);
    } else {
      const pierW = Math.max(0, (step - winW) / 2);
      const lintelH = height - sillH - winH;
      for (let lv = 0; lv < levels; lv++) {
        const ly = baseY + lv * height;
        const y0 = ly + sillH;
        // Left & right piers
        if (pierW > 0.02) {
          wallBox(u - winW / 2 - pierW / 2, ly + height / 2, pierW + 0.02, height);
          wallBox(u + winW / 2 + pierW / 2, ly + height / 2, pierW + 0.02, height);
        }
        // Spandrel below sill
        wallBox(u, ly + sillH / 2, winW + 0.04, sillH);
        // Spandrel above window
        if (lintelH > 0.02) {
          wallBox(u, y0 + winH + lintelH / 2, winW + 0.04, lintelH);
        }
        rectWindow(batch, M, f, u, y0, winW, winH);
      }
    }
  }

  // Pilasters between the bays (white rusticated pilasters)
  if (pilaster) {
    for (let i = 0; i <= bays; i++) {
      const u = i * step;
      const q = inFrame(f, u, 0.13);
      batch.box(M.stone, 0.46, levels * height - 0.3, 0.3, q.x, baseY + (levels * height) / 2, q.z, q.ry);
      // Rustication strips
      for (let r = 0; r < Math.floor(levels * height / 0.65); r++) {
        const ry2 = baseY + 0.4 + r * 0.65;
        if (ry2 > baseY + levels * height - 0.5) break;
        const qr = inFrame(f, u, 0.17);
        batch.box(M.stone, 0.5, 0.06, 0.08, qr.x, ry2, qr.z, qr.ry);
      }
      // Capital and base blocks
      batch.box(M.stone, 0.56, 0.2, 0.36, q.x, baseY + levels * height - 0.35, q.z, q.ry);
      batch.box(M.stone, 0.54, 0.26, 0.34, q.x, baseY + 0.78, q.z, q.ry);
    }
  }

  // Cornice + parapet (perimeter only)
  if (cornice) {
    const q = inFrame(f, L / 2, 0.08);
    const top = baseY + levels * height;
    batch.box(M.stone, L + 0.36, 0.32, 0.55, q.x, top + 0.08, q.z, q.ry);
    batch.box(M.stone, L + 0.24, 0.16, 0.44, q.x, top - 0.12, q.z, q.ry);
  }
  if (parapet) {
    const q = inFrame(f, L / 2, 0.02);
    const top = baseY + levels * height + 0.2;
    batch.box(M.plasterWarm, L + 0.08, 0.95, 0.34, q.x, top + 0.48, q.z, q.ry);
    batch.box(M.stone, L + 0.22, 0.16, 0.46, q.x, top + 1.0, q.z, q.ry);
  }
}

// A distant red and white mast is part of the silhouette of the public photo.
// Its scale is illustrative; no equipment or operational detail is represented.
function skylineAccent(batch) {
  const shades = [0xb54840,0xe0dfd9].map(color=>cachedMaterial({color,roughness:.63,metalness:.15}));
  const a = new THREE.Vector3(0,1,0);
  const line=(mat,p,q,r)=>{
    const d=q.clone().sub(p);
    batch.add(new THREE.CylinderGeometry(r,r,d.length(),6),mat,new THREE.Matrix4().compose(
      p.clone().lerp(q,.5),new THREE.Quaternion().setFromUnitVectors(a,d.normalize()),new THREE.Vector3(1,1,1)));
  };
  function point(n,i){
    const t=n/10,theta=i*2*Math.PI/3,rad=.8-.40*t;
    return new THREE.Vector3(1.5+rad*Math.sin(theta),15.55+t*10.3,-5.7+rad*Math.cos(theta));
  }
  for(let i=0;i<3;i++){
    for(let j=0;j<10;j++){
      const m=shades[Math.floor((9-j)/2)%2];
      line(m,point(j,i),point(j+1,i),.039);
      line(m,point(j+1,i),point(j+1,i+1),.028);
      line(m,point(j,i+(j%2)),point(j+1,i+1-j%2),.023);
    }
  }
}

/* --------------------------------------------------------------- masses */
function blockMass(batch, M) {
  const x0 = B.x0, x1 = B.x1, z0 = B.z0, z1 = B.z1;
  const w = x1 - x0, d = z1 - z0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
  const levels = 4, h = 3.6;

  // Hollow perimeter facades with aligned exterior plaster + interior white plaster lining
  // South elevation — with tall arched vitrages + regular windows
  const south = frame(x0, z1, x1, z1);
  streetElevation(batch, M, south);
  // North elevation
  const north = frame(x1, z0, x0, z0);
  streetElevation(batch,M,north,true);
  // West end — exterior windows outside; interior lined solid in buildInteriorShell for gallery & ICA banner walls
  const west = frame(x0, z0, x0, z1);
  facade(batch, M, west, {
    levels, bay: 3.6, winW: 1.4, winH: 2.0,
    plinth: true, cornice: true, parapet: true, trim: true, pilaster: true,
    buildInnerLining: false,
  });
  // East end (meets rotunda): leave central corridor passage (z = -2.2..+1.2) WIDE OPEN on all floors!
  const eastSouth = frame(x1, z1, x1, 1.2);
  facade(batch, M, eastSouth, {
    levels, bay: 3.4, winW: 1.3, winH: 1.9, skipBays: [0, 1],
    plinth: true, cornice: true, parapet: true, trim: true, pilaster: false,
  });
  const eastNorth = frame(x1, -2.2, x1, z0);
  facade(batch, M, eastNorth, {
    levels, bay: 3.4, winW: 1.3, winH: 1.9, skipBays: [0, 1],
    plinth: true, cornice: true, parapet: true, trim: true, pilaster: false,
  });

  // Roof slab + parapet top
  batch.box(M.roof, w, 0.2, d, cx, ROOF + 0.02, cz);
}

function wingMass(batch, M) {
  const a = W.az;
  const ax = Math.sin(a), az = -Math.cos(a);
  const nx = Math.cos(a), nz = Math.sin(a);
  const half = W.half;
  // Start exterior wing walls tangent to rotunda cylinder (sqrt(10.3^2 - 7.15^2) ≈ 7.41) so wing never pokes into atrium!
  const s0 = 7.4, s1 = W.s1;
  const cx = ax * (s0 + s1) / 2, cz = az * (s0 + s1) / 2;
  const len = s1 - s0, ry = Math.atan2(ax, az);

  const levels = 4, h = 3.6;

  // Four corners at s0..s1, ±half
  const p0 = { x: ax * s0 + nx * half, z: az * s0 + nz * half }; // SE inner
  const p1 = { x: ax * s1 + nx * half, z: az * s1 + nz * half }; // SE outer
  const p2 = { x: ax * s1 - nx * half, z: az * s1 - nz * half }; // NW outer
  const p3 = { x: ax * s0 - nx * half, z: az * s0 - nz * half }; // NW inner

  // South-East front elevation (facing viewer! Correct outward normal = +nx, +nz)
  const longFrame1 = frame(p0.x, p0.z, p1.x, p1.z);
  streetElevation(batch, M, longFrame1, true);

  // North-West back elevation (outward normal = -nx, -nz)
  const longFrame2 = frame(p2.x, p2.z, p3.x, p3.z);
  streetElevation(batch, M, longFrame2);

  // Far North-East end elevation (outward normal = +ax, +az)
  facade(batch, M, frame(p1.x, p1.z, p2.x, p2.z), {
    levels, bay: 3.5, winW: 1.35, winH: 1.95, pilaster: true,
    plinth: true, cornice: true, parapet: true, trim: true,
  });

  // Roof slab
  batch.box(M.roof, half * 2, 0.2, len, cx, ROOF + 0.02, cz, ry);
}

function galleryMass(batch, M) {
  vestibuleShell(batch,M);
  const h=G.h;
  const vestW=2.60;
  const vestZOut=G.r1-.30;
  const vestZIn=vestZOut-2.32;
  const doorClearW=1.35;
  const doorH = 2.86;
  const soffitY = h - 0.34;
  const doorGlass = M.entryGlass;
  const frameMat = M.metalDark;
  const steelMat = M.brushedSteel || M.chrome;
  const sensorMat = cachedMaterial({ color: 0x101318, roughness: 0.35, metalness: 0.4 });
  const sensorLedMat = cachedMaterial({ color: 0x00e68a, emissive: 0x00e68a, emissiveIntensity: 0.75 });
  const matCarpet = cachedMaterial({ color: 0x1f2228, roughness: 0.95, metalness: 0.02 });

  // Outer & inner automatic sliding glass door portals
  for (const pz of [vestZOut, vestZIn]) {
    // Full-width dark anodized transom beam & upper glazed fanlight
    batch.box(frameMat, vestW * 2 + 0.16, 0.16, 0.18, 0, doorH + 0.08, pz);
    batch.box(frameMat, vestW * 2 + 0.16, 0.10, 0.16, 0, soffitY - 0.05, pz);
    batch.plane(doorGlass, vestW*2-.12,soffitY-doorH-.22,0,(doorH+.16+soffitY-.10)/2,pz);
    // Overhead automatic radar motion sensor + status indicator
    batch.box(sensorMat, 0.28, 0.075, 0.095, 0, doorH + 0.19, pz + (pz === vestZOut ? 0.09 : -0.09));
    batch.box(sensorLedMat, 0.022, 0.012, 0.01, 0, doorH + 0.19, pz + (pz === vestZOut ? 0.14 : -0.14));
    // Stainless steel floor sliding guide rail
    batch.box(steelMat, vestW * 2, 0.012, 0.06, 0, 0.006, pz);

    for (const sgn of [-1, 1]) {
      // Main portal jambs & outer corner posts
      batch.box(frameMat, 0.10, soffitY, 0.14, sgn * doorClearW, soffitY / 2, pz);
      batch.box(frameMat, 0.12, soffitY, 0.14, sgn * vestW, soffitY / 2, pz);
      // Fixed glazed sidelights (|x| = 1.35..2.60)
      const sideW = vestW - doorClearW - 0.10;
      const sideX = sgn * ((doorClearW + vestW) / 2);
      batch.plane(doorGlass,sideW,doorH-.12,sideX,(doorH-.06)/2,pz);
      // A pair of small information placards on the sidelights. There are no
      // fabricated office hours, contacts or operational notices.
      if(pz===vestZOut) {
        batch.box(M.enamel,.45,.57,.025,sideX,1.65,pz+.03);
        batch.box(M.limestone,.407,.53,.022,sideX,1.65,pz+.049);
        for(const [dy,width] of [[.149,.24],[.061,.32],[-.015,.29],[-.089,.27],[-.158,.18]])
          batch.box(M.sash,width,dy>.1?.032:.012,.006,sideX,1.65+dy,pz+.063);
      }
      batch.box(frameMat, sideW, 0.08, 0.10, sideX, 0.04, pz);

      // Open automatic sliding glass double-door leaf parked neatly in front of sidelight
      const leafX = sgn * (doorClearW + 0.56);
      const leafZ = pz + (pz === vestZOut ? -0.055 : 0.055);
      batch.plane(doorGlass,1.24,doorH-.08,leafX,doorH/2,leafZ);
      batch.box(frameMat, 1.26, 0.05, 0.05, leafX, 0.025, leafZ);
      batch.box(frameMat, 1.26, 0.05, 0.05, leafX, doorH - 0.04, leafZ);
      batch.box(frameMat, 0.045, doorH, 0.05, leafX - sgn * 0.61, doorH / 2, leafZ);
      batch.box(frameMat, 0.045, doorH, 0.05, leafX + sgn * 0.61, doorH / 2, leafZ);
      // Brushed stainless vertical pull handle
      batch.cyl(M.chrome, 0.016, 0.016, 0.92, 10, leafX - sgn * 0.48, 1.18, leafZ + (pz === vestZOut ? 0.05 : -0.05));
    }
  }

  // Vestibule glazed side enclosure walls (connecting outer & inner portals)
  const vestLen = vestZOut - vestZIn;
  const vestMidZ = (vestZOut + vestZIn) / 2;
  for (const sgn of [-1, 1]) {
    batch.box(doorGlass, 0.04, soffitY - 0.14, vestLen - 0.12, sgn * vestW, soffitY / 2, vestMidZ);
    batch.box(frameMat, 0.10, 0.09, vestLen, sgn * vestW, 0.045, vestMidZ);
    batch.box(frameMat, 0.10, 0.10, vestLen, sgn * vestW, soffitY - 0.05, vestMidZ);
    for (const mz of [vestZIn + vestLen * 0.34, vestZIn + vestLen * 0.67]) {
      batch.box(frameMat, 0.07, soffitY, 0.07, sgn * vestW, soffitY / 2, mz);
    }
  }

  // Recessed ribbed entrance floor mat (грязезащитный ковёр) inset in brushed-steel frame
  batch.box(steelMat, 4.48, 0.014, 2.12, 0, 0.007, vestMidZ);
  batch.box(matCarpet, 4.32, 0.016, 2.05, 0, 0.008, vestMidZ);
  for (let r = -4; r <= 4; r++) {
    batch.box(steelMat, 4.24, 0.004, 0.018, 0, 0.017, vestMidZ + r * 0.21);
  }

  // Vestibule ceiling LED soffit downlights
  const downlightMat = M.lampPanel || M.lampGlow;
  for (const dx of [-1.25, 1.25]) {
    for (const dz of [vestZIn + 0.95, vestZOut - 0.95]) {
      batch.cyl(steelMat, 0.14, 0.15, 0.02, 16, dx, soffitY - 0.01, dz);
      batch.cyl(downlightMat, 0.11, 0.11, 0.025, 16, dx, soffitY - 0.018, dz);
    }
  }
}

/* ------------------------------------------------------------ assemble */
export function buildBuilding(scene, M, colliders) {
  const group = new THREE.Group();
  group.name = 'building';
  const batch = new Batch();

  drum(batch, M);
  skylineAccent(batch);
  blockMass(batch, M);
  wingMass(batch, M);
  galleryMass(batch, M);

  batch.build(group, { cast: true, receive: true, name: 'facade' });

  // Plinth skirt from forecourt (y=0) up to just below entrance floor slab (no Z-fight with marble!)
  const skirtGroup = new THREE.Group();
  skirtGroup.name = 'skirt';
  const skirt = new Batch();
  const skirtH = PODIUM - 0.095;
  skirt.add(new THREE.CylinderGeometry(R.r + 0.15, R.r + 0.25, skirtH, 64), M.graniteDark, new THREE.Matrix4().makeTranslation(0, skirtH / 2, 0));
  skirt.box(M.graniteDark, B.x1 - B.x0 + 1.0, skirtH, B.z1 - B.z0 + 1.0, (B.x0 + B.x1) / 2, skirtH / 2, (B.z0 + B.z1) / 2);
  {
    const a = W.az, aax = Math.sin(a), aaz = -Math.cos(a);
    skirt.box(M.graniteDark, (W.half + 0.4) * 2, skirtH, W.s1 - W.s0 + 0.8, aax * (W.s0 + W.s1) / 2, skirtH / 2, aaz * (W.s0 + W.s1) / 2, Math.atan2(aax, aaz));
  }
  skirt.build(skirtGroup, { cast: false, receive: true, name: 'skirt' });
  scene.add(skirtGroup);

  // Entrance stair
  const stairGroup = new THREE.Group();
  stairGroup.name = 'stair';
  const sb = new Batch();
  porch(sb, M, colliders);
  sb.build(stairGroup, { cast: true, receive: true, name: 'stair' });
  scene.add(stairGroup);

  group.position.y = PODIUM;

  // Walkable floor regions
  colliders.push({ type: 'floorCircle', x: 0, z: 0, r: R.r, y: PODIUM });
  const galleryX = G.r1*Math.sin(G.a0*DEG);
  const galleryZ = -G.r1*Math.cos(G.a0*DEG);
  const shoulderZ = Math.sqrt(R.r*R.r-galleryX*galleryX)-.05;
  colliders.push({type:'floorRect',x0:-galleryX,x1:galleryX,z0:shoulderZ,z1:galleryZ,y:PODIUM});
  colliders.push({type:'floorSector',r:G.r1+.06,a0:G.a0,a1:G.a1,y:PODIUM});
  for (const side of [-1,1]) {
    colliders.push({type:'rect',x0:galleryX*side-.045,x1:galleryX*side+.045,z0:shoulderZ,z1:galleryZ,y0:0,y1:PODIUM+G.h});
  }
  colliders.push({ type: 'floorRect', x0: B.x0, x1: B.x1, z0: B.z0, z1: B.z1, y: PODIUM });

  // Shell wall colliders WITH OPEN PASSAGES
  const wallSegs = 36;
  for (let i = 0; i < wallSegs; i++) {
    const mid = ((i + 0.5) / wallSegs) * 360;
    // Leave south entry, west passage (block) and wing passage open!
    if (Math.abs(mid - 180) < 38) continue;  // South entry
    if (Math.abs(mid - 270) < 15) continue;  // West -> block
    if (Math.abs(mid - 41) < 15) continue;   // NE -> wing
    const p = polar(mid * DEG, R.r - 0.35);
    colliders.push({ type: 'circle', x: p.x, z: p.z, r: 1.2, y0: PODIUM, y1: ROOF + PODIUM });
  }

  // Gallery curved storefront wall colliders (keep central entrance portal 180° ± 12° open)
  const galSegs = 20;
  for (let i = 0; i < galSegs; i++) {
    const deg = G.a0 + ((G.a1 - G.a0) * (i + 0.5)) / galSegs;
    if (Math.abs(deg - 180) <= 9.6) continue;
    const p = polar(deg * DEG, G.r1 - 0.18);
    colliders.push({ type: 'circle', x: p.x, z: p.z, r: 0.54, y0: 0, y1: G.h + PODIUM });
  }
  const zOut=G.r1-.30,zIn=zOut-2.32;
  for(const side of [-1,1]){
    const x=side*2.60;
    colliders.push({type:'rect',x0:x-.08,x1:x+.08,z0:zIn-.08,z1:zOut+.08,y0:PODIUM,y1:PODIUM+G.h});
    for(const z of [zIn,zOut])colliders.push({type:'rect',x0:side<0?-2.65:1.35,x1:side<0?-1.35:2.65,z0:z-.05,z1:z+.05,y0:PODIUM,y1:PODIUM+G.h});
  }

  // Block wing exterior wall box colliders (preserving central east corridor z = -2.2..1.2)
  const wallTop = ROOF + PODIUM;
  colliders.push({ type: 'rect', x0: B.x0 - 0.25, x1: B.x1 + 0.25, z0: B.z0 - 0.35, z1: B.z0 + 0.25, y0: 0, y1: wallTop });
  colliders.push({ type: 'rect', x0: B.x0 - 0.25, x1: B.x1 + 0.25, z0: B.z1 - 0.25, z1: B.z1 + 0.35, y0: 0, y1: wallTop });
  colliders.push({ type: 'rect', x0: B.x0 - 0.35, x1: B.x0 + 0.25, z0: B.z0 - 0.25, z1: B.z1 + 0.25, y0: 0, y1: wallTop });
  colliders.push({ type: 'rect', x0: B.x1 - 0.25, x1: B.x1 + 0.25, z0: B.z0, z1: -2.2, y0: 0, y1: wallTop });
  colliders.push({ type: 'rect', x0: B.x1 - 0.25, x1: B.x1 + 0.25, z0: 1.2, z1: B.z1, y0: 0, y1: wallTop });

  // Angled NE wing exterior wall colliders (OBB, leaving rotunda SW passage open)
  {
    const a = W.az, ax = Math.sin(a), az = -Math.cos(a);
    const nx = Math.cos(a), nz = Math.sin(a);
    const ws0 = 7.4, ws1 = W.s1;
    const sMid = (ws0 + ws1) / 2;
    const halfLen = (ws1 - ws0) / 2;
    for (const side of [-1, 1]) {
      const cx = ax * sMid + nx * (side * W.half);
      const cz = az * sMid + nz * (side * W.half);
      colliders.push({ type: 'obb', cx, cz, ux: ax, uz: az, halfW: halfLen, halfD: 0.28, y0: 0, y1: wallTop });
    }
    const endCx = ax * ws1, endCz = az * ws1;
    colliders.push({ type: 'obb', cx: endCx, cz: endCz, ux: ax, uz: az, halfW: 0.28, halfD: W.half + 0.25, y0: 0, y1: wallTop });
  }

  scene.add(group);
  return group;
}

/* ------------------------------------------------------------ interiors shell */
export function buildInteriorShell(scene, M) {
  const group = new THREE.Group();
  group.name = 'interior-shell';
  group.position.y = PODIUM;
  const batch = new Batch();

  const levels = [0, 3.6, 7.2, 10.8];
  const a = W.az, ax = Math.sin(a), az = -Math.cos(a);
  const wS0 = 8.4; // starts cleanly outside rotunda hall (8.55) without poking into atrium
  const wRy = Math.atan2(ax, az);

  for (let i = 0; i < levels.length; i++) {
    const y = levels[i];
    // 0.16m floor slabs: top flush at y, underside at y - 0.16 (safely ABOVE lower floor ceiling at y - 0.22!)
    // Block floor — warm light oak laminate
    batch.box(M.oakLaminate, B.x1 - B.x0, 0.16, B.z1 - B.z0, (B.x0 + B.x1) / 2, y - 0.08, (B.z0 + B.z1) / 2);
    // Corridor threshold bridge connecting block (-9.4) to rotunda hall (-8.4)
    batch.box(M.oakLaminate, 1.4, 0.16, 3.6, -8.8, y - 0.08, -0.5);

    if (i === 0) {
      // Ground floor rotunda — polished marble disc
      const disc = new THREE.CylinderGeometry(R.hall, R.hall, 0.16, 64);
      batch.add(disc, M.marbleFloor, new THREE.Matrix4().makeTranslation(0, y - 0.08, 0));
    } else {
      // Upper rotunda levels — annular marble gallery leaving elevator shaft & grand stairwells open
      addRotundaRing(batch, M.marbleFloor, R.core + 0.04, R.hall, y, false, i >= 1);
    }
    // Wing floor — warm light oak laminate
    batch.box(M.oakLaminate, W.half * 2 - 0.2, 0.16, W.s1 - wS0, ax * (wS0 + W.s1) / 2, y - 0.08, az * (wS0 + W.s1) / 2, wRy);
  }

  // Basement
  batch.box(M.concrete, B.x1 - B.x0, 0.3, B.z1 - B.z0, (B.x0 + B.x1) / 2, -3.3, (B.z0 + B.z1) / 2);
  batch.add(new THREE.CylinderGeometry(R.hall, R.hall, 0.3, 48), M.concrete, new THREE.Matrix4().makeTranslation(0, -3.3, 0));

  // Ceilings — bright white Armstrong ceiling panels on EVERY floor, placed at y + 3.38 (BELOW next floor slab at y + 3.44!)
  for (let i = 0; i < 4; i++) {
    const cy = levels[i] + 3.38;
    batch.box(M.ceiling, B.x1 - B.x0 - 0.2, 0.04, B.z1 - B.z0 - 0.2, (B.x0 + B.x1) / 2, cy, (B.z0 + B.z1) / 2);
    batch.box(M.ceiling, 1.4, 0.04, 3.6, -8.8, cy, -0.5);
    batch.box(M.ceiling, W.half * 2 - 0.3, 0.04, W.s1 - wS0, ax * (wS0 + W.s1) / 2, cy, az * (wS0 + W.s1) / 2, wRy);
    // Rotunda ceiling (white Armstrong ring on every floor, open above grand stairwells on levels 0, 1 & 2)
    addRotundaRing(batch, M.ceiling, R.core + 0.04, R.hall, cy, true, i < 3);
  }
  // Rotunda roof cap
  batch.add(new THREE.CylinderGeometry(R.hall, R.hall, 0.06, 64), M.ceiling, new THREE.Matrix4().makeTranslation(0, ROOF - 0.08, 0));

  // Solid interior white plaster lining for block west end wall (supports gallery video wall & Assembly Hall ICA banner)
  const wallMat = M.plasterWall;
  for (let lv = 0; lv < 3; lv++) {
    const y = levels[lv];
    batch.box(wallMat, 0.14, 3.42, B.z1 - B.z0 - 0.4, B.x0 + 0.30, y + 1.71, (B.z0 + B.z1) / 2);
  }

  batch.build(group, { cast: false, receive: true, name: 'shell' });
  scene.add(group);
  return group;
}
