import { auth, onAuthStateChanged, normalizeLocalhostRedirect } from './firebase.js';
import { createAdminController } from './admin.js';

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

function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatAuthorsHtml(authorsText) {
  return esc(authorsText || '').replace(
    /(Heng-Jui Liu\*?)/g,
    '<strong>$1</strong>'
  );
}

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

  document.getElementById('metricPubs').textContent = String(pubs.length);
  document.getElementById('metricMaxIf').textContent = maxIf > 0 ? maxIf.toFixed(1) : '—';
  document.getElementById('metricNews').textContent = String(news.length);
  document.getElementById('metricAlbums').textContent = String(albums.length);

  const orcid = siteData?.settings?.orcidId || '0000-0002-0745-9370';
  const orcidLink = document.getElementById('heroOrcidLink');
  orcidLink.href = `https://orcid.org/${orcid}`;
  orcidLink.textContent = `ORCID: ${orcid} ↗`;

  const driveRoot = siteData?.settings?.drivePhotosUrl;
  if (driveRoot) {
    document.getElementById('drivePhotosRootLink').href = driveRoot;
  }
}

function renderYearPills() {
  const pubs = siteData?.publications || [];
  const years = Array.from(new Set(pubs.map((p) => p.year).filter(Boolean))).sort((a, b) => b - a);
  const el = document.getElementById('pubYearPills');
  el.innerHTML = [
    `<button type="button" class="year-pill ${selectedYear === 'ALL' ? 'active' : ''}" data-year="ALL">全部年份</button>`,
    ...years.map(
      (y) =>
        `<button type="button" class="year-pill ${String(selectedYear) === String(y) ? 'active' : ''}" data-year="${y}">${y}</button>`
    ),
  ].join('');
  el.querySelectorAll('[data-year]').forEach((btn) => {
    btn.addEventListener('click', () => {
      selectedYear = btn.dataset.year;
      renderYearPills();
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
                    ${p.isHighlight ? `<span class="badge-hl">★ Highlight</span>` : ''}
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
    .map(
      (a) => `
      <article class="album-card">
        <div class="album-cover">
          ${
            a.coverUrl
              ? `<img src="${esc(a.coverUrl)}" alt="${esc(a.title)}" />`
              : `<div style="font-size:32px">📷</div><div style="font-size:12px;margin-top:6px">${esc(a.date)}</div>`
          }
          <span class="album-date">${esc(a.date)}</span>
        </div>
        <div class="album-body">
          <h3>${esc(a.title)}</h3>
          <p>${esc(a.description)}</p>
          ${
            a.driveFolderUrl
              ? `<a href="${esc(a.driveFolderUrl)}" target="_blank" rel="noopener noreferrer" class="link-accent">開啟完整活動相簿 ↗</a>`
              : ''
          }
        </div>
      </article>
    `
    )
    .join('');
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
  renderYearPills();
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
document.getElementById('mobileMenuBtn').addEventListener('click', () => {
  document.getElementById('mobileDrawer').classList.toggle('hidden');
});
document.querySelectorAll('#mobileDrawer a').forEach((a) => {
  a.addEventListener('click', () => document.getElementById('mobileDrawer').classList.add('hidden'));
});

document.getElementById('pubSearchInput').addEventListener('input', renderPublications);
document.getElementById('pubCorrCheck').addEventListener('change', renderPublications);
document.getElementById('pubHighIfCheck').addEventListener('change', renderPublications);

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

// Boot
normalizeLocalhostRedirect();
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
