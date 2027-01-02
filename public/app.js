import { auth, onAuthStateChanged, normalizeLocalhostRedirect } from './firebase.js';
import { createAdminController } from './admin.js';

const HIGHLIGHTS = [
  {
    img: '/images/highlights/hl1_nano_energy.webp',
    journal: 'Nano Energy · 2026 · Vol. 150, 111756',
    ifVal: '17.1',
    year: '2026',
    titleZh: '透過調控高熵鈣鈦礦表面靜電特性揭示機械驅動催化的機制',
    titleEn: 'Mechanistic insight into mechanically-driven catalysis through modulation of surface electrostatics in high-entropy perovskites',
    summary: '系統性解析高熵鈣鈦礦於機械應力驅動下表面靜電場與自由基生成的催化機制，展現優異環境降解與能源轉換潛力。',
  },
  {
    img: '/images/highlights/hl2.webp',
    journal: 'Phys. Chem. Chem. Phys. · 2025 · 27(44), 23789',
    ifVal: '2.9',
    year: '2025',
    titleZh: '正交接合二維過渡金屬雙硫族化合物異質結構與光電化學水還原',
    titleEn: 'Design of orthogonally jointed 2D transition metal dichalcogenide heterojunctions for enhanced photoelectrochemical water reduction',
    summary: '突破傳統平面堆疊，開發垂直正交接合 WS₂/MoS₂ 異質結構，大幅暴露催化邊緣活性位點並提升光電流密度。',
  },
  {
    img: '/images/highlights/hl3.webp',
    journal: 'Materials Chemistry and Physics · 2025 · 334, 130467',
    ifVal: '4.7',
    year: '2025',
    titleZh: '高熵鈣鈦礦壓電催化劑之壓電電位對染料降解效率機制研究',
    titleEn: 'Unraveling the role of piezopotential on dye degradation efficiency using high entropy perovskite piezocatalysts',
    summary: '釐清高熵鈣鈦礦之能隙、壓電係數 d₃₃ 與表面屏蔽電荷間的定量關聯，建立高效壓電催化淨水設計準則。',
  },
  {
    img: '/images/highlights/hl4.webp',
    journal: 'ACS Nano · 2023 · 17(16), 16274–16286',
    ifVal: '16.1',
    year: '2023',
    titleZh: '電解質極化鐵電催化劑誘導水電解自增強機制',
    titleEn: 'Self-Enhancement of Water Electrolysis by Electrolyte-Poled Ferroelectric Catalyst',
    summary: '揭示 BiFeO₃ 鐵電電極在鹼性電解質接觸時自發形成向上極化，降低反應中間體吸附能，實現高效穩定綠氫產製。',
  },
  {
    img: '/images/highlights/hl5.webp',
    journal: 'Adv. Energy Sustain. Res. · 2023 · 4(12), 2300100',
    ifVal: '5.7',
    year: '2023',
    titleZh: '鉀氧化物修飾高熵弛豫鐵電體之吸附－催化協同高效染料去除',
    titleEn: 'Synergetic Adsorption-Catalysis in Potassium Oxide Modified High-Entropy Relaxor Ferroelectrics for Efficient Dye Removal Strategy',
    summary: '結合表面暗吸附與光壓電協同催化機制，於 30 分鐘內達成 80–90% 工業染料高效去除，提供永續廢水處理新策略。',
  },
];

const RESEARCH_FIELDS = [
  {
    id: 'heps',
    tabLabel: '高熵氧化物 (HEPs)',
    en: 'High-Entropy Perovskites & Electrocatalysis',
    zh: '高熵鈣鈦礦氧化物與電化學／壓電催化',
    img: '/images/research/heps.webp',
    desc: '透過多主元高熵組成設計（如 Sr(Ti,Zr,Hf,Sn,Nb)O₃）調控晶格畸變、表面靜電與氧空缺濃度，克服傳統催化劑活性與穩定性難以兼得的瓶頸。',
    bullets: [
      'HRTEM 原子級晶格解析（d = 2.88 Å）與 SAED 單相結晶驗證',
      '多元素均勻分佈 EDS Mapping（Sr, Ti, Zr, Hf, Sn, Nb, O）',
      '應用於鹼性水分解產氫（HER / OER）與壓電／光催化有機染料降解',
    ],
    tags: ['High-Entropy Oxides', 'Piezocatalysis', 'Water Splitting', 'EDS Mapping'],
  },
  {
    id: 'tmds',
    tabLabel: '二維硫化物 (2D TMDs)',
    en: '2D Transition Metal Dichalcogenide Heterostructures',
    zh: '二維過渡金屬雙硫族化合物異質結構',
    img: '/images/research/tmds.webp',
    desc: '精準控制射頻磁控濺鍍製程，在層狀 MoS₂ 基底上成長垂直站立的 WS₂ 奈米片，構築高活性邊緣暴露的「正交接合」二維異質結構。',
    bullets: [
      '橫截面 HRTEM 精確觀測 ~8.3 nm MoS₂/SiOₓ 介面與垂直 WS₂ 結構',
      'W / Mo / S 元素分佈確認清晰異質介面與交錯能帶對齊',
      '顯著促進光生載子分離與光電化學產氫動力學表現',
    ],
    tags: ['MoS₂ / WS₂', 'Orthogonal Heterojunction', 'PEC Water Reduction', 'Sputtering'],
  },
  {
    id: 'lowd',
    tabLabel: '低維度氧化物 (Low-D)',
    en: 'Low-Dimensional Oxide Heterostructures & Synchrotron Analysis',
    zh: '低維度功能氧化物異質結構與同步輻射分析',
    img: '/images/research/lowd.webp',
    desc: '涵蓋 0D 奈米晶體、1D 奈米柱／奈米線至 2D 單層／多層薄膜，探索 Wurtzite、Rutile、Perovskite、Spinel 與 Rock-salt 等晶體結構之新穎物理特性。',
    bullets: [
      '自組裝 SRO–CFO 奈米柱與原子級平整 SRO/LSMO 異質介面',
      '結合國家同步輻射研究中心（NSRRC）XAS / XRD 解析電子與晶體結構',
      '開發鐵電、多鐵性、二維室溫鐵磁性與可撓性光電功能元件',
    ],
    tags: ['0D / 1D / 2D Oxides', 'Ferroelectrics', 'Synchrotron XAS/XRD', 'Epitaxial Thin Films'],
  },
];

const NEWS_PHOTOS = [
  { url: '/images/news/news3.webp', caption: '實驗室團隊研討會獲獎合影' },
  { url: '/images/news/news1.webp', caption: '研究生學術年會發表與獲獎紀錄' },
  { url: '/images/news/news2.webp', caption: '學生論文競賽榮譽留影' },
];

const ROLE_LABELS = {
  Postdoc: '博士後研究員 Postdoctoral Fellows',
  PhD: '博士班研究生 Ph.D. Students',
  Master: '碩士班研究生 Master Students',
  EMBA_Master: '碩士在職專班 Executive Master Students',
  Undergrad: '大學部專題生 Undergraduate Researchers',
  RA: '研究助理 Research Assistants',
};

let siteData = null;
let currentUser = null;
let selectedYear = 'ALL';
let memberView = 'Current';
let showAllNews = false;
let hlIndex = 0;
let hlTimer = null;
let researchIndex = 0;

function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatAuthorsHtml(authorsText) {
  return esc(authorsText || '').replace(/(Heng-Jui Liu\*?)/g, '<strong>$1</strong>');
}

// =========================================================================
// 1. Interactive 3D High-Entropy Perovskite (ABO3) Crystal Lattice Engine
// =========================================================================
function initCrystalLattice() {
  const canvas = document.getElementById('crystalCanvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');

  // Build 2x2x2 Perovskite-inspired unit cell cluster
  const nodes = [];
  const bonds = [];
  const bColors = ['#14b8a6', '#f59e0b', '#38bdf8', '#f472b6', '#a3e635']; // High-entropy B-site cations!
  let bIdx = 0;

  // A-site corners (Sr - soft silver-blue)
  const corners = [-1, 1];
  for (const x of corners) {
    for (const y of corners) {
      for (const z of corners) {
        nodes.push({ x, y, z, kind: 'A', r: 10.5, color: '#cbd5e1', highlight: '#ffffff' });
      }
    }
  }
  // B-site center + 6 face-centered oxygen octahedron
  nodes.push({ x: 0, y: 0, z: 0, kind: 'B', r: 14, color: '#14b8a6', highlight: '#99f6e4' });
  const oPositions = [
    [1, 0, 0], [-1, 0, 0],
    [0, 1, 0], [0, -1, 0],
    [0, 0, 1], [0, 0, -1],
  ];
  const oStartIdx = nodes.length;
  for (const [ox, oy, oz] of oPositions) {
    nodes.push({
      x: ox * 0.92,
      y: oy * 0.92,
      z: oz * 0.92,
      kind: 'O',
      r: 7.2,
      color: '#ef4444',
      highlight: '#fca5a5',
    });
  }
  // Outer high-entropy satellite B-cations on edges for rich 3D visual depth
  const edgePts = [
    [1, 1, 0], [-1, 1, 0], [1, -1, 0], [-1, -1, 0],
    [0, 1, 1], [0, -1, 1], [0, 1, -1], [0, -1, -1],
  ];
  for (const [ex, ey, ez] of edgePts) {
    const col = bColors[bIdx % bColors.length];
    bIdx += 1;
    nodes.push({ x: ex * 0.85, y: ey * 0.85, z: ez * 0.85, kind: 'HE', r: 6.2, color: col, highlight: '#ffffff' });
  }

  // Cube frame bonds (A-site corners)
  for (let i = 0; i < 8; i += 1) {
    for (let j = i + 1; j < 8; j += 1) {
      const dx = Math.abs(nodes[i].x - nodes[j].x);
      const dy = Math.abs(nodes[i].y - nodes[j].y);
      const dz = Math.abs(nodes[i].z - nodes[j].z);
      if (dx + dy + dz === 2) {
        bonds.push([i, j, 'rgba(148,163,184,0.28)', 1.2]);
      }
    }
  }
  // Octahedron bonds (B-site index 8 to O atoms + O-O octahedron edges)
  for (let i = 0; i < 6; i += 1) {
    bonds.push([8, oStartIdx + i, 'rgba(94,234,212,0.55)', 2]);
    for (let j = i + 1; j < 6; j += 1) {
      const a = oPositions[i];
      const b = oPositions[j];
      const dot = a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
      if (dot === 0) {
        bonds.push([oStartIdx + i, oStartIdx + j, 'rgba(20,184,166,0.34)', 1.2]);
      }
    }
  }

  let rotX = 0.42;
  let rotY = 0.58;
  let velX = 0;
  let velY = 0.0055;
  let dragging = false;
  let lastX = 0;
  let lastY = 0;
  let pulse = 0;

  function triggerPulse() {
    pulse = 1;
    velY += 0.035;
  }

  document.getElementById('pulseLatticeBtn')?.addEventListener('click', triggerPulse);

  function pointerDown(clientX, clientY) {
    dragging = true;
    lastX = clientX;
    lastY = clientY;
  }
  function pointerMove(clientX, clientY) {
    if (!dragging) return;
    const dx = clientX - lastX;
    const dy = clientY - lastY;
    rotY += dx * 0.011;
    rotX += dy * 0.011;
    velY = dx * 0.002;
    velX = dy * 0.002;
    lastX = clientX;
    lastY = clientY;
  }
  function pointerUp() {
    dragging = false;
  }

  canvas.addEventListener('pointerdown', (e) => {
    canvas.setPointerCapture(e.pointerId);
    pointerDown(e.clientX, e.clientY);
  });
  canvas.addEventListener('pointermove', (e) => pointerMove(e.clientX, e.clientY));
  canvas.addEventListener('pointerup', pointerUp);
  canvas.addEventListener('pointercancel', pointerUp);
  canvas.addEventListener('click', () => {
    if (Math.abs(velX) < 0.005 && Math.abs(velY) < 0.01) triggerPulse();
  });

  function drawFrame() {
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    if (!dragging) {
      rotY += velY;
      rotX += velX;
      velY = velY * 0.96 + 0.0045 * 0.04;
      velX *= 0.92;
    }
    if (pulse > 0.002) pulse *= 0.94;
    else pulse = 0;

    const cosY = Math.cos(rotY);
    const sinY = Math.sin(rotY);
    const cosX = Math.cos(rotX);
    const sinX = Math.sin(rotX);
    const scale = Math.min(w, h) * 0.285;
    const fov = 4.6;

    // Piezoelectric pulse ring
    if (pulse > 0.02) {
      const ringR = scale * (0.4 + (1 - pulse) * 1.45);
      ctx.beginPath();
      ctx.arc(w / 2, h / 2, ringR, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(94, 234, 212, ${pulse * 0.6})`;
      ctx.lineWidth = 2.5;
      ctx.stroke();
    }

    const projected = nodes.map((n, idx) => {
      // B-site cation displaces along polarization axis during piezo pulse!
      const dyPulse = n.kind === 'B' ? Math.sin(pulse * Math.PI * 3) * 0.22 * pulse : 0;
      const expand = 1 + pulse * 0.08;
      const px = n.x * expand;
      const py = (n.y + dyPulse) * expand;
      const pz = n.z * expand;

      const x1 = px * cosY - pz * sinY;
      const z1 = px * sinY + pz * cosY;
      const y2 = py * cosX - z1 * sinX;
      const z2 = py * sinX + z1 * cosX;
      const persp = fov / (fov - z2);
      return {
        idx,
        sx: w / 2 + x1 * scale * persp,
        sy: h / 2 + y2 * scale * persp,
        z: z2,
        r: n.r * persp,
        node: n,
      };
    });

    // Draw octahedron subtle fill
    const bNode = projected[8];
    const grd = ctx.createRadialGradient(bNode.sx, bNode.sy, 4, bNode.sx, bNode.sy, scale * 0.85);
    grd.addColorStop(0, `rgba(20, 184, 166, ${0.22 + pulse * 0.22})`);
    grd.addColorStop(1, 'rgba(20, 184, 166, 0)');
    ctx.fillStyle = grd;
    ctx.beginPath();
    ctx.arc(bNode.sx, bNode.sy, scale * 0.85, 0, Math.PI * 2);
    ctx.fill();

    // Draw bonds
    for (const [i, j, stroke, lw] of bonds) {
      const a = projected[i];
      const b = projected[j];
      ctx.beginPath();
      ctx.moveTo(a.sx, a.sy);
      ctx.lineTo(b.sx, b.sy);
      ctx.strokeStyle = stroke;
      ctx.lineWidth = lw;
      ctx.stroke();
    }

    // Painter's algorithm depth-sorted atoms
    const sorted = [...projected].sort((a, b) => a.z - b.z);
    for (const p of sorted) {
      const rad = Math.max(2, p.r);
      const grad = ctx.createRadialGradient(
        p.sx - rad * 0.32,
        p.sy - rad * 0.32,
        rad * 0.12,
        p.sx,
        p.sy,
        rad
      );
      grad.addColorStop(0, p.node.highlight);
      grad.addColorStop(0.55, p.node.color);
      grad.addColorStop(1, '#081524');
      ctx.beginPath();
      ctx.arc(p.sx, p.sy, rad, 0, Math.PI * 2);
      ctx.fillStyle = grad;
      ctx.fill();
    }

    requestAnimationFrame(drawFrame);
  }

  requestAnimationFrame(drawFrame);
}

// =========================================================================
// 2. Fullscreen Swipeable Lightbox
// =========================================================================
let lbItems = [];
let lbIdx = 0;

function openLightbox(items, startIdx = 0, { title = '', externalUrl = '' } = {}) {
  lbItems = items;
  lbIdx = startIdx;
  const backdrop = document.getElementById('lightboxBackdrop');
  const titleEl = document.getElementById('lbTitle');
  const extLink = document.getElementById('lbExternalLink');

  titleEl.textContent = title;
  if (externalUrl) {
    extLink.href = externalUrl;
    extLink.classList.remove('hidden');
  } else {
    extLink.classList.add('hidden');
  }
  backdrop.classList.remove('hidden');
  document.body.style.overflow = 'hidden';
  renderLightboxFrame();
}

function closeLightbox() {
  document.getElementById('lightboxBackdrop').classList.add('hidden');
  document.body.style.overflow = '';
}

function renderLightboxFrame() {
  if (!lbItems.length) return;
  const item = lbItems[lbIdx];
  document.getElementById('lbImg').src = item.url;
  document.getElementById('lbImg').alt = item.caption || '';
  document.getElementById('lbCaption').textContent = item.caption || '';
  document.getElementById('lbCounter').textContent = `${lbIdx + 1} / ${lbItems.length}`;
  const multi = lbItems.length > 1;
  document.getElementById('lbPrevBtn').classList.toggle('hidden', !multi);
  document.getElementById('lbNextBtn').classList.toggle('hidden', !multi);
}

function stepLightbox(delta) {
  if (lbItems.length <= 1) return;
  lbIdx = (lbIdx + delta + lbItems.length) % lbItems.length;
  renderLightboxFrame();
}

function initLightboxEvents() {
  const backdrop = document.getElementById('lightboxBackdrop');
  const stage = document.getElementById('lbStage');
  document.getElementById('lbCloseBtn').addEventListener('click', closeLightbox);
  document.getElementById('lbPrevBtn').addEventListener('click', () => stepLightbox(-1));
  document.getElementById('lbNextBtn').addEventListener('click', () => stepLightbox(1));
  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop || e.target === stage) closeLightbox();
  });
  window.addEventListener('keydown', (e) => {
    if (backdrop.classList.contains('hidden')) return;
    if (e.key === 'Escape') closeLightbox();
    if (e.key === 'ArrowLeft') stepLightbox(-1);
    if (e.key === 'ArrowRight') stepLightbox(1);
  });

  // Mobile touch swipe
  let startX = 0;
  stage.addEventListener('touchstart', (e) => {
    startX = e.touches[0].clientX;
  }, { passive: true });
  stage.addEventListener('touchend', (e) => {
    const dx = e.changedTouches[0].clientX - startX;
    if (Math.abs(dx) > 45) stepLightbox(dx > 0 ? -1 : 1);
  }, { passive: true });
}

// =========================================================================
// 3. Research Highlights Interactive Carousel
// =========================================================================
function renderHighlight(idx) {
  hlIndex = (idx + HIGHLIGHTS.length) % HIGHLIGHTS.length;
  const h = HIGHLIGHTS[hlIndex];
  const img = document.getElementById('hlImage');
  img.style.opacity = '0.25';
  setTimeout(() => {
    img.src = h.img;
    img.alt = h.titleZh;
    img.style.opacity = '1';
  }, 110);

  document.getElementById('hlCounter').textContent = `${hlIndex + 1} / ${HIGHLIGHTS.length}`;
  document.getElementById('hlTitleZh').textContent = h.titleZh;
  document.getElementById('hlTitleEn').textContent = h.titleEn;
  document.getElementById('hlSummary').textContent = h.summary;
  document.getElementById('hlJournal').textContent = h.journal;
  document.getElementById('hlBadges').innerHTML = `
    <span class="badge-if">IF = ${esc(h.ifVal)}</span>
    <span class="badge-corr">${esc(h.year)} Highlight</span>
  `;

  document.querySelectorAll('.hl-thumb').forEach((btn, i) => {
    btn.classList.toggle('active', i === hlIndex);
  });
}

function initHighlights() {
  const thumbs = document.getElementById('hlThumbs');
  thumbs.innerHTML = HIGHLIGHTS.map(
    (h, i) => `
    <button type="button" class="hl-thumb ${i === 0 ? 'active' : ''}" data-hl-idx="${i}">
      <img src="${esc(h.img)}" alt="${esc(h.titleZh)}" loading="lazy" />
      <span>${esc(h.journal.split('·')[0].trim())} (${esc(h.year)})</span>
    </button>
  `
  ).join('');

  thumbs.querySelectorAll('[data-hl-idx]').forEach((btn) => {
    btn.addEventListener('click', () => {
      renderHighlight(Number(btn.dataset.hlIdx));
      resetHlAutoplay();
    });
  });

  document.getElementById('hlPrevBtn').addEventListener('click', () => {
    renderHighlight(hlIndex - 1);
    resetHlAutoplay();
  });
  document.getElementById('hlNextBtn').addEventListener('click', () => {
    renderHighlight(hlIndex + 1);
    resetHlAutoplay();
  });

  document.getElementById('highlightMediaBtn').addEventListener('click', () => {
    openLightbox(
      HIGHLIGHTS.map((h) => ({ url: h.img, caption: `${h.titleZh} — ${h.journal} (IF ${h.ifVal})` })),
      hlIndex,
      { title: 'AIMES Lab Research Highlights' }
    );
  });

  // Touch swipe on highlight stage
  const stage = document.getElementById('highlightStage');
  let sx = 0;
  stage.addEventListener('touchstart', (e) => {
    sx = e.touches[0].clientX;
    clearInterval(hlTimer);
  }, { passive: true });
  stage.addEventListener('touchend', (e) => {
    const dx = e.changedTouches[0].clientX - sx;
    if (Math.abs(dx) > 45) renderHighlight(hlIndex + (dx > 0 ? -1 : 1));
    resetHlAutoplay();
  }, { passive: true });

  renderHighlight(0);
  resetHlAutoplay();
}

function resetHlAutoplay() {
  clearInterval(hlTimer);
  hlTimer = setInterval(() => {
    if (!document.hidden && document.getElementById('lightboxBackdrop').classList.contains('hidden')) {
      renderHighlight(hlIndex + 1);
    }
  }, 6500);
}

// =========================================================================
// 4. Interactive Research Field Explorer
// =========================================================================
function renderResearchField(idx) {
  researchIndex = idx;
  const rf = RESEARCH_FIELDS[idx];
  document.getElementById('researchImg').src = rf.img;
  document.getElementById('researchImg').alt = rf.en;
  document.getElementById('researchEn').textContent = rf.en;
  document.getElementById('researchZh').textContent = rf.zh;
  document.getElementById('researchDesc').textContent = rf.desc;
  document.getElementById('researchBullets').innerHTML = rf.bullets
    .map((b) => `<li>${esc(b)}</li>`)
    .join('');
  document.getElementById('researchTags').innerHTML = rf.tags
    .map((t) => `<span class="tag">${esc(t)}</span>`)
    .join('');
  document.querySelectorAll('.research-tab').forEach((btn, i) => {
    btn.classList.toggle('active', i === idx);
  });
}

function initResearchFields() {
  const tabs = document.getElementById('researchTabs');
  tabs.innerHTML = RESEARCH_FIELDS.map(
    (rf, i) =>
      `<button type="button" class="research-tab ${i === 0 ? 'active' : ''}" data-rf-idx="${i}">${esc(rf.tabLabel)}</button>`
  ).join('');
  tabs.querySelectorAll('[data-rf-idx]').forEach((btn) => {
    btn.addEventListener('click', () => renderResearchField(Number(btn.dataset.rfIdx)));
  });
  document.getElementById('researchFigureBtn').addEventListener('click', () => {
    openLightbox(
      RESEARCH_FIELDS.map((r) => ({ url: r.img, caption: `${r.zh} (${r.en})` })),
      researchIndex,
      { title: '核心研究領域微結構圖' }
    );
  });
  renderResearchField(0);
}

// =========================================================================
// 5. Animated Metric Counters & Scroll Choreography
// =========================================================================
function animateNumber(el, target, decimals = 0) {
  const duration = 850;
  const start = performance.now();
  function tick(now) {
    const p = Math.min(1, (now - start) / duration);
    const eased = 1 - Math.pow(1 - p, 3);
    const val = target * eased;
    el.textContent = decimals > 0 ? val.toFixed(decimals) : String(Math.round(val));
    if (p < 1) requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
}

function initScrollEffects() {
  const progress = document.getElementById('scrollProgress');
  const header = document.getElementById('siteHeader');
  const sections = Array.from(document.querySelectorAll('[data-section]'));
  const navItems = Array.from(document.querySelectorAll('[data-nav-section]'));
  const dockItems = Array.from(document.querySelectorAll('[data-dock-section]'));

  const revealObs = new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        if (e.isIntersecting) {
          e.target.classList.add('visible');
          revealObs.unobserve(e.target);
        }
      }
    },
    { threshold: 0.08 }
  );
  document.querySelectorAll('.reveal').forEach((el) => revealObs.observe(el));

  function onScroll() {
    const scrollTop = window.scrollY;
    const docH = document.documentElement.scrollHeight - window.innerHeight;
    const pct = docH > 0 ? Math.min(100, (scrollTop / docH) * 100) : 0;
    progress.style.width = `${pct}%`;
    header.classList.toggle('scrolled', scrollTop > 20);

    let activeId = 'top';
    for (const s of sections) {
      if (s.getBoundingClientRect().top <= 160) {
        activeId = s.dataset.section;
      }
    }
    navItems.forEach((a) => a.classList.toggle('active', a.dataset.navSection === activeId));
    dockItems.forEach((a) => a.classList.toggle('active', a.dataset.dockSection === activeId));
  }

  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();
}

// =========================================================================
// 6. Site Data Rendering (Publications Chart, List, Members, Gallery, News)
// =========================================================================
const adminCtrl = createAdminController({
  getSiteData: () => siteData,
  getUser: () => currentUser,
  onRefresh: loadSiteData,
});

async function loadSiteData() {
  const errEl = document.getElementById('globalError');
  try {
    const res = await fetch('/api/public/site-data');
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    siteData = await res.json();
    errEl.classList.add('hidden');
    renderAll();
  } catch (err) {
    errEl.textContent = `無法載入實驗室網站資料：${err.message}`;
    errEl.classList.remove('hidden');
  }
}

function renderMetrics() {
  const pubs = siteData?.publications || [];
  const news = siteData?.news || [];
  const albums = siteData?.albums || [];
  const maxIf = pubs.reduce((acc, p) => Math.max(acc, Number(p.impactFactor || 0)), 0);

  animateNumber(document.getElementById('metricPubs'), pubs.length, 0);
  animateNumber(document.getElementById('metricMaxIf'), maxIf, 1);
  animateNumber(document.getElementById('metricNews'), news.length, 0);
  animateNumber(document.getElementById('metricAlbums'), albums.length, 0);

  const orcid = siteData?.settings?.orcidId || '0000-0002-0745-9370';
  const orcidLink = document.getElementById('heroOrcidLink');
  orcidLink.href = `https://orcid.org/${orcid}`;
  orcidLink.textContent = `ORCID: ${orcid} ↗`;

  const driveRoot = siteData?.settings?.drivePhotosUrl;
  if (driveRoot) {
    document.getElementById('drivePhotosRootLink').href = driveRoot;
  }
}

function renderYearChartAndPills() {
  const pubs = siteData?.publications || [];
  const counts = new Map();
  for (const p of pubs) {
    if (!p.year) continue;
    counts.set(p.year, (counts.get(p.year) || 0) + 1);
  }
  const yearsAsc = Array.from(counts.keys()).sort((a, b) => a - b);
  const yearsDesc = [...yearsAsc].reverse();
  const maxCount = Math.max(1, ...counts.values());

  const resetBtn = document.getElementById('resetYearChartBtn');
  resetBtn.classList.toggle('hidden', selectedYear === 'ALL');

  const barsEl = document.getElementById('pubChartBars');
  barsEl.innerHTML = yearsAsc
    .map((y) => {
      const c = counts.get(y);
      const pct = Math.max(16, Math.round((c / maxCount) * 100));
      const isAct = String(selectedYear) === String(y);
      const isDim = selectedYear !== 'ALL' && !isAct;
      return `
        <button type="button" class="chart-col ${isAct ? 'active' : ''} ${isDim ? 'dim' : ''}" data-chart-year="${y}" title="篩選 ${y} 年論文（${c} 篇）">
          <div class="chart-bar-wrap">
            <div class="chart-bar" style="height:${pct}%"><span class="chart-val">${c}</span></div>
          </div>
          <span class="chart-yr">${y}</span>
        </button>
      `;
    })
    .join('');

  barsEl.querySelectorAll('[data-chart-year]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const yr = btn.dataset.chartYear;
      selectedYear = String(selectedYear) === String(yr) ? 'ALL' : yr;
      renderYearChartAndPills();
      renderPublications();
    });
  });

  const pillsEl = document.getElementById('pubYearPills');
  pillsEl.innerHTML = [
    `<button type="button" class="year-pill ${selectedYear === 'ALL' ? 'active' : ''}" data-year="ALL">全部年份</button>`,
    ...yearsDesc.map(
      (y) =>
        `<button type="button" class="year-pill ${String(selectedYear) === String(y) ? 'active' : ''}" data-year="${y}">${y}</button>`
    ),
  ].join('');
  pillsEl.querySelectorAll('[data-year]').forEach((btn) => {
    btn.addEventListener('click', () => {
      selectedYear = btn.dataset.year;
      renderYearChartAndPills();
      renderPublications();
    });
  });
}

function renderPublications() {
  const pubs = siteData?.publications || [];
  const q = (document.getElementById('pubSearchInput')?.value || '').trim().toLowerCase();
  const onlyCorr = Boolean(document.getElementById('pubCorrCheck')?.checked);
  const onlyHigh = Boolean(document.getElementById('pubHighIfCheck')?.checked);

  const filtered = pubs.filter((p) => {
    if (selectedYear !== 'ALL' && Number(p.year) !== Number(selectedYear)) return false;
    if (onlyCorr && !p.isCorresponding) return false;
    if (onlyHigh && !p.isHighlight && Number(p.impactFactor || 0) < 12) return false;
    if (!q) return true;
    return (
      String(p.title || '').toLowerCase().includes(q) ||
      String(p.authors || '').toLowerCase().includes(q) ||
      String(p.journal || '').toLowerCase().includes(q) ||
      String(p.doi || '').toLowerCase().includes(q)
    );
  });

  document.getElementById('pubCountMeta').textContent = `顯示 ${filtered.length} / ${pubs.length} 篇`;
  const container = document.getElementById('pubListContainer');
  if (!filtered.length) {
    container.innerHTML = `<div class="empty-state">查無符合條件的論文。</div>`;
    return;
  }

  const byYear = new Map();
  for (const p of filtered) {
    const y = p.year || 'Other';
    if (!byYear.has(y)) byYear.set(y, []);
    byYear.get(y).push(p);
  }
  const sortedYears = Array.from(byYear.entries()).sort((a, b) => Number(b[0]) - Number(a[0]));

  container.innerHTML = sortedYears
    .map(
      ([year, items]) => `
      <div class="pub-year-block">
        <div class="pub-year-head">
          <span class="pub-year-num">${esc(year)}</span>
          <span class="tag">${items.length} 篇</span>
          <div class="pub-year-line"></div>
        </div>
        <ol class="pub-list">
          ${items
            .map(
              (p, idx) => `
            <li class="pub-item">
              <div class="pub-left">
                <span class="pub-idx">${idx + 1}</span>
                <div>
                  <h3 class="pub-title">${esc(p.title)}</h3>
                  <p class="pub-authors">${formatAuthorsHtml(p.authors)}</p>
                  <div class="pub-meta">
                    <span class="pub-journal">${esc(p.journal)}</span>
                    <span>${esc(p.year)}</span>
                    ${p.volumeIssue ? `<strong>${esc(p.volumeIssue)}</strong>` : ''}
                    ${p.pages ? `<span>${esc(p.pages)}</span>` : ''}
                    ${Number(p.impactFactor) > 0 ? `<span class="badge-if">IF = ${esc(p.impactFactor)}</span>` : ''}
                    ${p.isCorresponding ? `<span class="badge-corr">Corresponding *</span>` : ''}
                    ${p.isHighlight ? `<span class="badge-hl">Highlight</span>` : ''}
                  </div>
                </div>
              </div>
              <div class="pub-actions">
                ${
                  p.doi
                    ? `<a href="https://doi.org/${esc(p.doi)}" target="_blank" rel="noopener noreferrer" class="btn-chip teal">DOI ↗</a>`
                    : ''
                }
                <button type="button" class="btn-chip" data-copy-pub="${esc(p.id)}">複製引用</button>
              </div>
            </li>
          `
            )
            .join('')}
        </ol>
      </div>
    `
    )
    .join('');

  container.querySelectorAll('[data-copy-pub]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const p = filtered.find((x) => x.id === btn.dataset.copyPub);
      if (!p) return;
      const citation = `${p.authors}, "${p.title}", ${p.journal}, ${p.year}${
        p.volumeIssue ? `, ${p.volumeIssue}` : ''
      }${p.pages ? `, ${p.pages}` : ''}.${p.doi ? ` https://doi.org/${p.doi}` : ''}`;
      navigator.clipboard?.writeText(citation);
      btn.textContent = '已複製 ✓';
      setTimeout(() => {
        btn.textContent = '複製引用';
      }, 1600);
    });
  });
}

function renderMembers() {
  const members = siteData?.members || [];
  const pi = members.find((m) => m.role === 'PI');
  const current = members.filter((m) => m.role !== 'PI' && m.status !== 'Alumni');
  const alumni = members
    .filter((m) => m.status === 'Alumni')
    .sort((a, b) => String(b.graduationYear || '').localeCompare(String(a.graduationYear || '')));

  document.getElementById('alumniTabBtn').textContent = `歷屆畢業生（${alumni.length}）`;

  const piEl = document.getElementById('piSpotlight');
  if (pi && memberView === 'Current') {
    piEl.innerHTML = `
      <div class="pi-card">
        <div class="pi-avatar">
          ${pi.photoUrl ? `<img src="${esc(pi.photoUrl)}" alt="${esc(pi.nameEn)}" />` : 'HL'}
        </div>
        <div>
          <span class="pi-badge">Principal Investigator · 實驗室主持人</span>
          <h3 class="pi-name">${esc(pi.nameZh)} 副教授 <span>(${esc(pi.nameEn)})</span></h3>
          <p class="pi-info">${esc(pi.destination || '國立中興大學 材料科學與工程學系 副教授')}</p>
          <p class="pi-info"><strong>研究專長：</strong>${esc(pi.researchTopic)}</p>
          <div class="pi-contacts">
            <span>✉ hengjui0109@dragon.nchu.edu.tw</span>
            <span>☎ 04-22840500 #801</span>
            ${
              pi.orcid
                ? `<a href="https://orcid.org/${esc(pi.orcid)}" target="_blank" rel="noopener noreferrer" class="link-accent">ORCID: ${esc(pi.orcid)} ↗</a>`
                : ''
            }
          </div>
        </div>
      </div>
    `;
  } else {
    piEl.innerHTML = '';
  }

  const container = document.getElementById('membersContainer');
  if (memberView === 'Current') {
    const roleOrder = ['Postdoc', 'PhD', 'Master', 'EMBA_Master', 'Undergrad', 'RA'];
    const groups = roleOrder
      .map((r) => ({ role: r, label: ROLE_LABELS[r] || r, items: current.filter((m) => m.role === r) }))
      .filter((g) => g.items.length > 0);

    if (!groups.length) {
      container.innerHTML = `
        <div class="empty-state">
          <strong>研究團隊成員名錄已就緒</strong>
          <p style="margin:6px 0 0;font-size:13px">管理員可點選右上角「管理登入」新增成員，或直接匯入 Google Sheet 的 <code>Members</code> CSV。</p>
        </div>
      `;
      return;
    }

    container.innerHTML = groups
      .map(
        (g) => `
        <div class="role-heading">${esc(g.label)}</div>
        <div class="grid-3">
          ${g.items
            .map(
              (m) => `
            <div class="member-card">
              <div class="member-avatar">
                ${
                  m.photoUrl
                    ? `<img src="${esc(m.photoUrl)}" alt="${esc(m.nameZh || m.nameEn)}" />`
                    : esc((m.nameZh || m.nameEn || '?').slice(0, 2))
                }
              </div>
              <div>
                <div class="member-name">${esc(m.nameZh)}<span class="member-en">${esc(m.nameEn)}</span></div>
                ${m.joinYear ? `<div class="member-year">${esc(m.joinYear)} 年加入</div>` : ''}
                ${m.researchTopic ? `<p class="member-topic">${esc(m.researchTopic)}</p>` : ''}
              </div>
            </div>
          `
            )
            .join('')}
        </div>
      `
      )
      .join('');
  } else if (!alumni.length) {
    container.innerHTML = `
      <div class="empty-state">
        <strong>尚無歷屆畢業生資料</strong>
        <p style="margin:6px 0 0;font-size:13px">學生畢業時，管理員於後台點擊「設為已畢業」即可自動移至此區並記錄論文題目與去向。</p>
      </div>
    `;
  } else {
    container.innerHTML = `
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>畢業年份</th>
              <th>姓名</th>
              <th>身分</th>
              <th>論文題目／研究主題</th>
              <th>畢業去向</th>
            </tr>
          </thead>
          <tbody>
            ${alumni
              .map(
                (a) => `
              <tr>
                <td><strong>${esc(a.graduationYear || '—')}</strong></td>
                <td>${esc(a.nameZh)} ${a.nameEn ? `<span style="color:#64748b">(${esc(a.nameEn)})</span>` : ''}</td>
                <td>${esc(a.role)}</td>
                <td>${esc(a.thesisTitle || a.researchTopic || '—')}</td>
                <td style="color:#0f766e;font-weight:600">${esc(a.destination || '—')}</td>
              </tr>
            `
              )
              .join('')}
          </tbody>
        </table>
      </div>
    `;
  }
}

function renderGallery() {
  const albums = siteData?.albums || [];
  const grid = document.getElementById('galleryGrid');
  if (!albums.length) {
    grid.innerHTML = `<div class="empty-state">尚無活動相簿。</div>`;
    return;
  }
  grid.innerHTML = albums
    .map((a, idx) => {
      const photos = Array.isArray(a.photos) && a.photos.length ? a.photos : a.coverUrl ? [a.coverUrl] : [];
      const cover = a.coverUrl || photos[0] || '';
      return `
      <article class="album-card" data-album-idx="${idx}" role="button" tabindex="0">
        <div class="album-cover">
          ${
            cover
              ? `<img src="${esc(cover)}" alt="${esc(a.title)}" loading="lazy" />`
              : `<div style="height:100%;display:grid;place-items:center;color:#99f6e4;font-size:13px">${esc(a.date)}</div>`
          }
          <span class="album-date">${esc(a.date)}</span>
          ${photos.length ? `<span class="album-count">${photos.length} 張實景預覽</span>` : ''}
        </div>
        <div class="album-body">
          <h3>${esc(a.title)}</h3>
          <p>${esc(a.description)}</p>
          <div class="album-actions">
            <span class="album-preview-cta">${photos.length ? '點擊滑動看照片 →' : '檢視活動'}</span>
            ${
              a.driveFolderUrl
                ? `<a href="${esc(a.driveFolderUrl)}" target="_blank" rel="noopener noreferrer" class="link-accent" data-stop-prop="1">Drive ↗</a>`
                : ''
            }
          </div>
        </div>
      </article>
    `;
    })
    .join('');

  grid.querySelectorAll('[data-stop-prop]').forEach((a) => {
    a.addEventListener('click', (e) => e.stopPropagation());
  });
  grid.querySelectorAll('[data-album-idx]').forEach((card) => {
    card.addEventListener('click', () => {
      const a = albums[Number(card.dataset.albumIdx)];
      if (!a) return;
      const photos = Array.isArray(a.photos) && a.photos.length ? a.photos : a.coverUrl ? [a.coverUrl] : [];
      if (photos.length) {
        openLightbox(
          photos.map((url, i) => ({ url, caption: `${a.title}（${a.date}）— 精選實景 ${i + 1}` })),
          0,
          { title: a.title, externalUrl: a.driveFolderUrl || '' }
        );
      } else if (a.driveFolderUrl) {
        window.open(a.driveFolderUrl, '_blank', 'noopener,noreferrer');
      }
    });
  });
}

function renderNews() {
  const news = siteData?.news || [];
  const listEl = document.getElementById('newsList');
  const toggleBtn = document.getElementById('toggleNewsBtn');
  const visible = showAllNews ? news : news.slice(0, 6);

  listEl.innerHTML = visible
    .map(
      (n) => `
      <div class="news-row">
        <span class="news-date">${esc(n.date)}</span>
        <span class="news-cat">${esc(n.category)}</span>
        <p class="news-title">${esc(n.title)}</p>
      </div>
    `
    )
    .join('');

  if (news.length > 6) {
    toggleBtn.classList.remove('hidden');
    toggleBtn.textContent = showAllNews ? '收合部分消息' : `檢視全部 ${news.length} 則消息`;
  } else {
    toggleBtn.classList.add('hidden');
  }
}

function renderAll() {
  renderMetrics();
  renderYearChartAndPills();
  renderPublications();
  renderMembers();
  renderGallery();
  renderNews();
  adminCtrl.render();
}

// Event bindings
document.getElementById('footerYear').textContent = String(new Date().getFullYear());
document.getElementById('openAdminBtn').addEventListener('click', () => adminCtrl.open());
document.getElementById('openAdminBtnMobile').addEventListener('click', () => adminCtrl.open());
document.getElementById('pubSearchInput').addEventListener('input', renderPublications);
document.getElementById('pubCorrCheck').addEventListener('change', renderPublications);
document.getElementById('pubHighIfCheck').addEventListener('change', renderPublications);
document.getElementById('resetYearChartBtn').addEventListener('click', () => {
  selectedYear = 'ALL';
  renderYearChartAndPills();
  renderPublications();
});

document.querySelectorAll('[data-member-tab]').forEach((btn) => {
  btn.addEventListener('click', () => {
    memberView = btn.dataset.memberTab;
    document.querySelectorAll('[data-member-tab]').forEach((b) => {
      b.classList.toggle('active', b.dataset.memberTab === memberView);
    });
    renderMembers();
  });
});

document.getElementById('toggleNewsBtn').addEventListener('click', () => {
  showAllNews = !showAllNews;
  renderNews();
});

document.querySelectorAll('[data-news-photo]').forEach((card) => {
  card.addEventListener('click', () => {
    openLightbox(NEWS_PHOTOS, Number(card.dataset.newsPhoto), {
      title: 'AIMES Lab 獲獎與活動剪影',
    });
  });
});

// Boot interactive modules
normalizeLocalhostRedirect();
initCrystalLattice();
initLightboxEvents();
initHighlights();
initResearchFields();
initScrollEffects();
loadSiteData();

onAuthStateChanged(auth, (u) => {
  currentUser = u;
  const label = u ? '管理後台' : '管理登入';
  document.getElementById('openAdminBtn').textContent = label;
  if (u) {
    adminCtrl.loadAdminSettings().then(() => adminCtrl.render());
  } else {
    adminCtrl.render();
  }
});
