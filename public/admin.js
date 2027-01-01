import {
  db,
  auth,
  ADMIN_EMAIL,
  OperationType,
  handleFirestoreError,
  signInWithGooglePopup,
  signOutUser,
  collection,
  addDoc,
  updateDoc,
  deleteDoc,
  doc,
  getDoc,
  setDoc,
} from './firebase.js';

const ROLES = ['PI', 'Postdoc', 'PhD', 'Master', 'EMBA_Master', 'Undergrad', 'RA'];
const NEWS_CATEGORIES = ['Award', 'Publication', 'Activity', 'Recruitment', 'Announcement'];

function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function parseCsvRows(csvText) {
  const rows = [];
  let row = [];
  let cell = '';
  let inQuotes = false;
  for (let i = 0; i < csvText.length; i += 1) {
    const ch = csvText[i];
    if (inQuotes) {
      if (ch === '"' && csvText[i + 1] === '"') {
        cell += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(cell.trim());
      cell = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && csvText[i + 1] === '\n') i += 1;
      row.push(cell.trim());
      if (row.some((v) => v !== '')) rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }
  if (cell.length > 0 || row.length > 0) {
    row.push(cell.trim());
    if (row.some((v) => v !== '')) rows.push(row);
  }
  return rows;
}

export function createAdminController({ getSiteData, getUser, onRefresh }) {
  const backdrop = document.getElementById('adminBackdrop');
  const bodyEl = document.getElementById('adminBody');
  const signOutBtn = document.getElementById('adminSignOutBtn');
  const closeBtn = document.getElementById('closeAdminBtn');

  let activeTab = 'orcid';
  let busy = false;
  let toast = null;
  let authError = '';
  let adminSettings = null;
  let graduatingMember = null;

  closeBtn.addEventListener('click', close);
  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop) close();
  });
  signOutBtn.addEventListener('click', async () => {
    await signOutUser();
    adminSettings = null;
    toast = null;
    render();
  });

  async function loadAdminSettings() {
    const u = getUser();
    if (!u || !u.emailVerified || u.email !== ADMIN_EMAIL) return;
    try {
      const snap = await getDoc(doc(db, 'lab_settings', 'main'));
      if (snap.exists()) {
        adminSettings = snap.data();
      }
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.GET, 'lab_settings/main');
      } catch {
        // structured FirestoreErrorInfo logged
      }
    }
  }

  function open() {
    backdrop.classList.remove('hidden');
    loadAdminSettings().then(render);
    render();
  }

  function close() {
    backdrop.classList.add('hidden');
  }

  async function ensureAdminUser() {
    if (!auth.currentUser) {
      const cred = await signInWithGooglePopup();
      if (!cred?.user) return null;
      return cred.user;
    }
    return auth.currentUser;
  }

  function render() {
    if (backdrop.classList.contains('hidden')) return;
    const user = getUser();
    const siteData = getSiteData() || {};
    const isAdmin = Boolean(user) && user.emailVerified && user.email === ADMIN_EMAIL;
    const isInIframe = window.self !== window.top;

    signOutBtn.classList.toggle('hidden', !user);

    if (!user) {
      bodyEl.innerHTML = `
        <div class="admin-gate">
          <div class="icon-badge">🛡</div>
          <h3>請登入實驗室管理員帳號</h3>
          <p>使用授權的 Google 帳號登入後，即可一鍵同步 ORCID 論文、維護期刊 IF 對照表、管理新生加入與畢業生名單，以及新增活動相簿與最新消息。</p>
          <button type="button" id="googleSignInBtn" class="btn-google">Sign in with Google</button>
          ${
            isInIframe || authError
              ? `<div class="iframe-notice">
                  ${authError ? `<p style="margin:0 0 8px;font-weight:600">${esc(authError)}</p>` : ''}
                  <p style="margin:0 0 6px">若內嵌預覽視窗阻擋登入彈窗，請於獨立瀏覽器分頁開啟後登入：</p>
                  <a href="${esc(window.location.href)}" target="_blank" rel="noopener noreferrer">Open in Browser to Sign In ↗</a>
                </div>`
              : ''
          }
        </div>
      `;
      bodyEl.querySelector('#googleSignInBtn')?.addEventListener('click', async () => {
        authError = '';
        try {
          await signInWithGooglePopup();
          await loadAdminSettings();
        } catch (err) {
          const code = err?.code || '';
          authError = `登入彈窗未能完成（${code || err.message}），請點擊下方連結在瀏覽器開啟。`;
        }
        render();
      });
      return;
    }

    if (!isAdmin) {
      bodyEl.innerHTML = `
        <div class="admin-gate">
          <h3>此帳號目前無管理權限</h3>
          <p>目前登入帳號為 <strong>${esc(user.email)}</strong>。請改用授權的實驗室管理員 Google 帳號登入。</p>
          <button type="button" id="switchAccountBtn" class="btn-secondary" style="margin-top:16px">切換 Google 帳號</button>
        </div>
      `;
      bodyEl.querySelector('#switchAccountBtn')?.addEventListener('click', async () => {
        await signOutUser();
        render();
      });
      return;
    }

    const tabs = [
      { id: 'orcid', label: 'ORCID 論文同步' },
      { id: 'members', label: '成員與畢業管理' },
      { id: 'jif', label: '期刊 IF 表' },
      { id: 'albums', label: '活動相簿' },
      { id: 'news', label: '最新消息' },
    ];

    const sheetLink = adminSettings?.googleSheetUrl
      ? `<a href="${esc(adminSettings.googleSheetUrl)}" target="_blank" rel="noopener noreferrer">Google Sheet 資料庫 ↗</a>`
      : '';
    const driveLink =
      adminSettings?.drivePhotosUrl || siteData.settings?.drivePhotosUrl
        ? `<a href="${esc(adminSettings?.drivePhotosUrl || siteData.settings?.drivePhotosUrl)}" target="_blank" rel="noopener noreferrer">Drive 活動照片夾 ↗</a>`
        : '';

    bodyEl.innerHTML = `
      <div class="admin-bar">
        <span>已登入：<strong>${esc(user.email)}</strong></span>
        <div>${sheetLink}${driveLink}</div>
      </div>
      <div class="admin-tabs">
        ${tabs
          .map(
            (t) =>
              `<button type="button" class="admin-tab ${activeTab === t.id ? 'active' : ''}" data-admin-tab="${t.id}">${t.label}</button>`
          )
          .join('')}
      </div>
      ${
        toast
          ? `<div role="alert" class="toast ${toast.type}">${esc(toast.message)}</div>`
          : ''
      }
      <div class="admin-content" id="adminTabPanel"></div>
    `;

    bodyEl.querySelectorAll('[data-admin-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeTab = btn.dataset.adminTab;
        toast = null;
        render();
      });
    });

    const panel = bodyEl.querySelector('#adminTabPanel');
    if (activeTab === 'orcid') renderOrcidTab(panel, siteData);
    else if (activeTab === 'members') renderMembersTab(panel, siteData);
    else if (activeTab === 'jif') renderJifTab(panel, siteData);
    else if (activeTab === 'albums') renderAlbumsTab(panel, siteData);
    else if (activeTab === 'news') renderNewsTab(panel, siteData);
  }

  function renderOrcidTab(panel, siteData) {
    const orcidVal = adminSettings?.orcidId || siteData.settings?.orcidId || '0000-0002-0745-9370';
    const pubs = siteData.publications || [];
    panel.innerHTML = `
      <div class="panel-box teal">
        <h4>ORCID 自動同步著作（整合 Web of Science → ORCID）</h4>
        <p style="margin:0 0 12px;font-size:12px;color:#475569">點擊同步後，後端將自動連線 ORCID Public API 與 Crossref 補齊作者、卷期頁碼與 DOI，自動去重並套用「期刊 IF 表」。</p>
        <div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center">
          <input id="orcidInput" class="field-input" style="width:210px;font-family:monospace" value="${esc(orcidVal)}" />
          <button type="button" id="syncOrcidBtn" class="btn-teal" ${busy ? 'disabled' : ''}>${busy ? '同步中...' : '立即從 ORCID 同步最新論文'}</button>
          <button type="button" id="recalcIfBtn" class="btn-secondary" ${busy ? 'disabled' : ''}>依期刊 IF 表重新計算所有論文</button>
        </div>
        ${
          adminSettings?.lastSyncSummary
            ? `<p style="margin:10px 0 0;font-size:12px;color:#334155">上次狀態：${esc(adminSettings.lastSyncSummary)}</p>`
            : ''
        }
      </div>

      <form id="addPubForm" class="panel-box">
        <h4>手動補登論文（如剛接受尚未入庫之稿件）</h4>
        <div class="form-grid">
          <input name="title" required placeholder="論文標題 *" class="field-input span-2" />
          <input name="authors" placeholder="作者清單（通訊作者加 *，如 Heng-Jui Liu*）" class="field-input span-2" />
          <input name="journal" required placeholder="期刊名稱 *" class="field-input" />
          <input name="year" type="number" value="${new Date().getFullYear()}" placeholder="年份" class="field-input" />
          <input name="volumeIssue" placeholder="卷(期) 如 150 或 17(14)" class="field-input" />
          <input name="pages" placeholder="頁碼或文章編號" class="field-input" />
          <input name="impactFactor" type="number" step="0.1" placeholder="Impact Factor（選填）" class="field-input" />
          <input name="doi" placeholder="DOI（如 10.1016/j.nanoen.2026.111756）" class="field-input" />
        </div>
        <div class="form-actions">
          <div style="display:flex;gap:14px;font-size:12px">
            <label><input type="checkbox" name="isCorresponding" checked /> 通訊作者</label>
            <label><input type="checkbox" name="isHighlight" /> 精選論文</label>
          </div>
          <button type="submit" class="btn-dark" ${busy ? 'disabled' : ''}>新增論文</button>
        </div>
      </form>

      <div>
        <div class="muted-meta" style="margin-bottom:8px">現有論文（共 ${pubs.length} 篇）</div>
        <div class="admin-list">
          ${pubs
            .map(
              (p) => `
            <div class="admin-row">
              <div>
                <strong>[${p.year}]</strong> ${esc(p.title)}
                <div style="color:#64748b;margin-top:2px"><em>${esc(p.journal)}</em>${p.impactFactor > 0 ? ` · IF ${p.impactFactor}` : ''}${p.source === 'orcid' ? ' · ORCID 同步' : ''}</div>
              </div>
              <button type="button" class="btn-danger-ghost" data-del-pub="${esc(p.id)}" data-del-title="${esc(p.title)}">刪除</button>
            </div>
          `
            )
            .join('')}
        </div>
      </div>
    `;

    panel.querySelector('#syncOrcidBtn')?.addEventListener('click', async () => {
      busy = true;
      toast = null;
      render();
      try {
        const u = await ensureAdminUser();
        if (!u) return;
        const token = await u.getIdToken();
        const orcidId = panel.querySelector('#orcidInput')?.value?.trim() || orcidVal;
        const res = await fetch('/api/admin/sync-orcid', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ orcidId }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'ORCID 同步失敗');
        toast = { type: 'success', message: data.summary };
        await onRefresh();
        await loadAdminSettings();
      } catch (err) {
        toast = { type: 'error', message: err.message };
      } finally {
        busy = false;
        render();
      }
    });

    panel.querySelector('#recalcIfBtn')?.addEventListener('click', async () => {
      busy = true;
      toast = null;
      render();
      try {
        const u = await ensureAdminUser();
        if (!u) return;
        const token = await u.getIdToken();
        const res = await fetch('/api/admin/recalculate-ifs', {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` },
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || '重新計算 IF 失敗');
        toast = { type: 'success', message: `已完成對照，共更新 ${data.updatedCount} 篇論文的最新 IF！` };
        await onRefresh();
      } catch (err) {
        toast = { type: 'error', message: err.message };
      } finally {
        busy = false;
        render();
      }
    });

    panel.querySelector('#addPubForm')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      busy = true;
      toast = null;
      render();
      try {
        const u = await ensureAdminUser();
        if (!u) return;
        const now = new Date().toISOString();
        const doi = String(fd.get('doi') || '')
          .trim()
          .replace(/^https?:\/\/(dx\.)?doi\.org\//i, '');
        await addDoc(collection(db, 'publications'), {
          year: Number(fd.get('year')) || new Date().getFullYear(),
          title: String(fd.get('title') || '').trim().slice(0, 500),
          authors: (String(fd.get('authors') || '').trim() || 'Heng-Jui Liu*').slice(0, 1500),
          journal: String(fd.get('journal') || '').trim().slice(0, 200),
          volumeIssue: String(fd.get('volumeIssue') || '').trim().slice(0, 60),
          pages: String(fd.get('pages') || '').trim().slice(0, 60),
          impactFactor: Number(fd.get('impactFactor')) || 0,
          isCorresponding: fd.get('isCorresponding') === 'on',
          isHighlight: fd.get('isHighlight') === 'on',
          doi: doi.slice(0, 200),
          url: doi ? `https://doi.org/${doi}` : '',
          source: 'manual',
          ownerId: u.uid,
          createdAt: now,
          updatedAt: now,
        });
        toast = { type: 'success', message: '已手動新增論文！' };
        await onRefresh();
      } catch (err) {
        try {
          handleFirestoreError(err, OperationType.CREATE, 'publications');
        } catch {
          toast = { type: 'error', message: `新增論文失敗：${err.message}` };
        }
      } finally {
        busy = false;
        render();
      }
    });

    panel.querySelectorAll('[data-del-pub]').forEach((btn) => {
      btn.addEventListener('click', () =>
        deleteItem('publications', btn.dataset.delPub, btn.dataset.delTitle)
      );
    });
  }

  function renderMembersTab(panel, siteData) {
    const members = siteData.members || [];
    panel.innerHTML = `
      <div class="panel-box" style="background:#f8fafc;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px">
        <div>
          <h4 style="margin:0">從 Google Sheet 批次匯入成員</h4>
          <p style="margin:4px 0 0;font-size:12px;color:#64748b">將試算表 <code>Members</code> 分頁下載為 CSV 後，直接在此批次匯入。</p>
        </div>
        <label class="btn-secondary" style="cursor:pointer">
          選擇 CSV 檔案
          <input type="file" id="csvMembersInput" accept=".csv,text/csv" class="hidden" />
        </label>
      </div>

      <form id="addMemberForm" class="panel-box">
        <h4>新增成員（新生報到或補登畢業生）</h4>
        <div class="form-grid">
          <input name="nameZh" required placeholder="中文姓名 *" class="field-input" />
          <input name="nameEn" placeholder="英文姓名（如 Yun-Wei Tsai）" class="field-input" />
          <select name="role" class="field-input">
            ${ROLES.map((r) => `<option value="${r}" ${r === 'Master' ? 'selected' : ''}>身分：${r}</option>`).join('')}
          </select>
          <select name="status" class="field-input">
            <option value="Current">狀態：現任成員 (Current)</option>
            <option value="Alumni">狀態：歷屆畢業生 (Alumni)</option>
          </select>
          <input name="joinYear" value="${new Date().getFullYear()}" placeholder="入學年份" class="field-input" />
          <input name="graduationYear" placeholder="畢業年份（現任留空）" class="field-input" />
          <input name="researchTopic" placeholder="研究主題" class="field-input span-2" />
          <input name="photoUrl" type="url" placeholder="個人照片公開 URL（選填）" class="field-input span-2" />
          <input name="thesisTitle" placeholder="碩博士論文題目（畢業生填寫）" class="field-input" />
          <input name="destination" placeholder="畢業去向（如 台積電／攻讀博士）" class="field-input" />
        </div>
        <div class="form-actions" style="justify-content:flex-end">
          <button type="submit" class="btn-dark" ${busy ? 'disabled' : ''}>儲存成員</button>
        </div>
      </form>

      ${
        graduatingMember
          ? `<form id="gradForm" class="panel-box amber">
              <h4>🎓 辦理畢業轉入 Alumni：${esc(graduatingMember.nameZh || graduatingMember.nameEn)}</h4>
              <div class="form-grid">
                <input name="graduationYear" required value="${new Date().getFullYear()}" placeholder="畢業年份 *" class="field-input" />
                <input name="destination" value="${esc(graduatingMember.destination || '')}" placeholder="畢業去向（任職公司／深造）" class="field-input" />
                <input name="thesisTitle" value="${esc(graduatingMember.thesisTitle || '')}" placeholder="碩博士論文題目（選填）" class="field-input span-2" />
              </div>
              <div class="form-actions" style="justify-content:flex-end">
                <button type="button" id="cancelGradBtn" class="btn-secondary">取消</button>
                <button type="submit" class="btn-dark" ${busy ? 'disabled' : ''}>確認轉入畢業生名單</button>
              </div>
            </form>`
          : ''
      }

      <div>
        <div class="muted-meta" style="margin-bottom:8px">全部成員（共 ${members.length} 位）</div>
        <div class="admin-list">
          ${members
            .map(
              (m) => `
            <div class="admin-row">
              <div>
                <strong>${esc(m.nameZh)}</strong> ${m.nameEn ? `(${esc(m.nameEn)})` : ''}
                <span class="tag">${esc(m.role)}</span>
                <span class="tag" style="${
                  m.status === 'Alumni'
                    ? 'background:#fffbeb;color:#92400e'
                    : 'background:#f0fdfa;color:#0f766e'
                }">${m.status === 'Alumni' ? `Alumni ${esc(m.graduationYear)}` : `Current · ${esc(m.joinYear)}`}</span>
              </div>
              <div style="display:flex;gap:6px">
                ${
                  m.status === 'Current' && m.role !== 'PI'
                    ? `<button type="button" class="btn-amber" data-grad-id="${esc(m.id)}">🎓 設為已畢業</button>`
                    : ''
                }
                ${
                  m.role !== 'PI'
                    ? `<button type="button" class="btn-danger-ghost" data-del-member="${esc(m.id)}" data-del-title="${esc(m.nameZh || m.nameEn)}">刪除</button>`
                    : ''
                }
              </div>
            </div>
          `
            )
            .join('')}
        </div>
      </div>
    `;

    panel.querySelector('#addMemberForm')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      busy = true;
      toast = null;
      render();
      try {
        const u = await ensureAdminUser();
        if (!u) return;
        const now = new Date().toISOString();
        await addDoc(collection(db, 'members'), {
          nameZh: String(fd.get('nameZh') || '').trim().slice(0, 80),
          nameEn: String(fd.get('nameEn') || '').trim().slice(0, 120),
          role: String(fd.get('role') || 'Master'),
          status: String(fd.get('status') || 'Current'),
          joinYear: String(fd.get('joinYear') || '').trim().slice(0, 10),
          graduationYear: String(fd.get('graduationYear') || '').trim().slice(0, 10),
          researchTopic: String(fd.get('researchTopic') || '').trim().slice(0, 400),
          orcid: '',
          photoUrl: String(fd.get('photoUrl') || '').trim().slice(0, 1024),
          thesisTitle: String(fd.get('thesisTitle') || '').trim().slice(0, 300),
          destination: String(fd.get('destination') || '').trim().slice(0, 200),
          displayOrder: 20,
          ownerId: u.uid,
          createdAt: now,
          updatedAt: now,
        });
        toast = { type: 'success', message: '已新增實驗室成員！' };
        await onRefresh();
      } catch (err) {
        try {
          handleFirestoreError(err, OperationType.CREATE, 'members');
        } catch {
          toast = { type: 'error', message: `新增成員失敗：${err.message}` };
        }
      } finally {
        busy = false;
        render();
      }
    });

    panel.querySelector('#csvMembersInput')?.addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      busy = true;
      toast = null;
      render();
      try {
        const u = await ensureAdminUser();
        if (!u) return;
        const rows = parseCsvRows(await file.text());
        if (rows.length < 2) throw new Error('CSV 內容空白或缺少標題列');
        const headers = rows[0].map((h) => h.toLowerCase().trim());
        const getVal = (r, keys) => {
          for (const k of keys) {
            const idx = headers.indexOf(k);
            if (idx >= 0 && r[idx] !== undefined) return r[idx];
          }
          return '';
        };
        const now = new Date().toISOString();
        let imported = 0;
        for (const r of rows.slice(1)) {
          const nameZh = getVal(r, ['name_zh', 'namezh', '中文姓名']);
          const nameEn = getVal(r, ['name_en', 'nameen', '英文姓名']);
          if (!nameZh && !nameEn) continue;
          const roleRaw = getVal(r, ['role', '身分']) || 'Master';
          const role = ROLES.includes(roleRaw) ? roleRaw : 'Master';
          const status = getVal(r, ['status', '狀態']) === 'Alumni' ? 'Alumni' : 'Current';
          const customId = getVal(r, ['id']);
          const payload = {
            nameZh: nameZh.slice(0, 80),
            nameEn: nameEn.slice(0, 120),
            role,
            status,
            joinYear: getVal(r, ['join_year', 'joinyear', '入學年份']).slice(0, 10),
            graduationYear: getVal(r, ['graduation_year', 'graduationyear', '畢業年份']).slice(0, 10),
            researchTopic: getVal(r, ['research_topic', 'researchtopic', '研究主題']).slice(0, 400),
            orcid: getVal(r, ['orcid']).slice(0, 30),
            photoUrl: getVal(r, ['photo_url', 'photourl', '照片連結']).slice(0, 1024),
            thesisTitle: getVal(r, ['thesis_title', 'thesistitle', '論文題目']).slice(0, 300),
            destination: getVal(r, ['destination', '畢業去向']).slice(0, 200),
            displayOrder: Number(getVal(r, ['display_order', 'displayorder'])) || 20,
            ownerId: u.uid,
            createdAt: now,
            updatedAt: now,
          };
          const existing = members.find((m) => m.id === customId);
          if (existing) {
            const { ownerId: _o, createdAt: _c, ...upd } = payload;
            await updateDoc(doc(db, 'members', customId), upd);
          } else if (customId && /^[a-zA-Z0-9_-]{2,64}$/.test(customId)) {
            await setDoc(doc(db, 'members', customId), payload);
          } else {
            await addDoc(collection(db, 'members'), payload);
          }
          imported += 1;
        }
        toast = { type: 'success', message: `已從 CSV 成功匯入 ${imported} 位成員！` };
        await onRefresh();
      } catch (err) {
        toast = { type: 'error', message: `CSV 匯入失敗：${err.message}` };
      } finally {
        busy = false;
        render();
      }
    });

    panel.querySelectorAll('[data-grad-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        graduatingMember = members.find((m) => m.id === btn.dataset.gradId) || null;
        render();
      });
    });

    panel.querySelector('#cancelGradBtn')?.addEventListener('click', () => {
      graduatingMember = null;
      render();
    });

    panel.querySelector('#gradForm')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!graduatingMember) return;
      const fd = new FormData(e.target);
      busy = true;
      toast = null;
      render();
      try {
        await ensureAdminUser();
        await updateDoc(doc(db, 'members', graduatingMember.id), {
          status: 'Alumni',
          graduationYear: String(fd.get('graduationYear') || '').trim().slice(0, 10),
          thesisTitle: String(fd.get('thesisTitle') || '').trim().slice(0, 300),
          destination: String(fd.get('destination') || '').trim().slice(0, 200),
          updatedAt: new Date().toISOString(),
        });
        toast = {
          type: 'success',
          message: `已將 ${graduatingMember.nameZh || graduatingMember.nameEn} 移至歷屆畢業生！`,
        };
        graduatingMember = null;
        await onRefresh();
      } catch (err) {
        try {
          handleFirestoreError(err, OperationType.UPDATE, `members/${graduatingMember.id}`);
        } catch {
          toast = { type: 'error', message: `更新失敗：${err.message}` };
        }
      } finally {
        busy = false;
        render();
      }
    });

    panel.querySelectorAll('[data-del-member]').forEach((btn) => {
      btn.addEventListener('click', () =>
        deleteItem('members', btn.dataset.delMember, btn.dataset.delTitle)
      );
    });
  }

  function renderJifTab(panel, siteData) {
    const jifs = siteData.journalIfs || [];
    panel.innerHTML = `
      <div class="panel-box" style="background:#f8fafc;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px">
        <span style="font-size:12px;color:#475569">每年 6 月 JCR 更新後，修改期刊 IF 並套用即可全站刷新。</span>
        <button type="button" id="jifRecalcBtn" class="btn-teal" ${busy ? 'disabled' : ''}>套用最新 IF 至所有論文</button>
      </div>
      <form id="addJifForm" class="panel-box">
        <h4>新增期刊 IF 對照</h4>
        <div class="form-grid">
          <input name="journalName" required placeholder="期刊完整名稱 *" class="field-input" />
          <input name="impactFactor" required type="number" step="0.1" placeholder="IF（如 17.1）*" class="field-input" />
        </div>
        <div class="form-actions" style="justify-content:flex-end">
          <button type="submit" class="btn-dark" ${busy ? 'disabled' : ''}>新增期刊</button>
        </div>
      </form>
      <div class="admin-list">
        ${jifs
          .map(
            (j) => `
          <div class="admin-row">
            <strong>${esc(j.journalName)}</strong>
            <div style="display:flex;align-items:center;gap:8px">
              <input type="number" step="0.1" value="${j.impactFactor}" data-jif-input="${esc(j.id)}" class="field-input" style="width:82px;padding:4px 8px" />
              <button type="button" class="btn-teal" data-save-jif="${esc(j.id)}" data-jif-name="${esc(j.journalName)}">儲存</button>
            </div>
          </div>
        `
          )
          .join('')}
      </div>
    `;

    panel.querySelector('#jifRecalcBtn')?.addEventListener('click', async () => {
      busy = true;
      toast = null;
      render();
      try {
        const u = await ensureAdminUser();
        if (!u) return;
        const token = await u.getIdToken();
        const res = await fetch('/api/admin/recalculate-ifs', {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` },
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || '更新失敗');
        toast = { type: 'success', message: `已更新 ${data.updatedCount} 篇論文的最新 IF！` };
        await onRefresh();
      } catch (err) {
        toast = { type: 'error', message: err.message };
      } finally {
        busy = false;
        render();
      }
    });

    panel.querySelector('#addJifForm')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      busy = true;
      toast = null;
      render();
      try {
        const u = await ensureAdminUser();
        if (!u) return;
        const now = new Date().toISOString();
        await addDoc(collection(db, 'journal_ifs'), {
          journalName: String(fd.get('journalName') || '').trim().slice(0, 200),
          impactFactor: Number(fd.get('impactFactor')) || 0,
          jcrYear: new Date().getFullYear(),
          ownerId: u.uid,
          createdAt: now,
          updatedAt: now,
        });
        toast = { type: 'success', message: '已新增期刊 IF！' };
        await onRefresh();
      } catch (err) {
        try {
          handleFirestoreError(err, OperationType.CREATE, 'journal_ifs');
        } catch {
          toast = { type: 'error', message: `新增失敗：${err.message}` };
        }
      } finally {
        busy = false;
        render();
      }
    });

    panel.querySelectorAll('[data-save-jif]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = btn.dataset.saveJif;
        const val = panel.querySelector(`[data-jif-input="${id}"]`)?.value;
        busy = true;
        toast = null;
        render();
        try {
          await ensureAdminUser();
          await updateDoc(doc(db, 'journal_ifs', id), {
            impactFactor: Number(val) || 0,
            jcrYear: new Date().getFullYear(),
            updatedAt: new Date().toISOString(),
          });
          toast = { type: 'success', message: `已更新 ${btn.dataset.jifName} 的 IF 為 ${val}` };
          await onRefresh();
        } catch (err) {
          try {
            handleFirestoreError(err, OperationType.UPDATE, `journal_ifs/${id}`);
          } catch {
            toast = { type: 'error', message: `更新失敗：${err.message}` };
          }
        } finally {
          busy = false;
          render();
        }
      });
    });
  }

  function renderAlbumsTab(panel, siteData) {
    const albums = siteData.albums || [];
    panel.innerHTML = `
      <form id="addAlbumForm" class="panel-box">
        <h4>新增活動相簿（連結 Google Drive 資料夾）</h4>
        <div class="form-grid">
          <input name="date" type="date" required value="${new Date().toISOString().slice(0, 10)}" class="field-input" />
          <input name="title" required placeholder="活動標題（如 2026 暑假出遊）*" class="field-input" />
          <input name="driveFolderUrl" type="url" placeholder="Google Drive 資料夾連結 URL" class="field-input span-2" />
          <input name="description" placeholder="簡短活動說明" class="field-input span-2" />
          <input name="coverUrl" type="url" placeholder="封面圖片公開 URL（選填）" class="field-input span-2" />
        </div>
        <div class="form-actions" style="justify-content:flex-end">
          <button type="submit" class="btn-dark" ${busy ? 'disabled' : ''}>建立活動相簿</button>
        </div>
      </form>
      <div class="admin-list">
        ${albums
          .map(
            (a) => `
          <div class="admin-row">
            <div>
              <strong>[${esc(a.date)}]</strong> ${esc(a.title)}
            </div>
            <button type="button" class="btn-danger-ghost" data-del-album="${esc(a.id)}" data-del-title="${esc(a.title)}">刪除</button>
          </div>
        `
          )
          .join('')}
      </div>
    `;

    panel.querySelector('#addAlbumForm')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      busy = true;
      toast = null;
      render();
      try {
        const u = await ensureAdminUser();
        if (!u) return;
        const now = new Date().toISOString();
        await addDoc(collection(db, 'albums'), {
          date: String(fd.get('date') || '').slice(0, 10),
          title: String(fd.get('title') || '').trim().slice(0, 200),
          description: String(fd.get('description') || '').trim().slice(0, 500),
          driveFolderUrl: String(fd.get('driveFolderUrl') || '').trim().slice(0, 1024),
          coverUrl: String(fd.get('coverUrl') || '').trim().slice(0, 1024),
          photos: [],
          visible: true,
          ownerId: u.uid,
          createdAt: now,
          updatedAt: now,
        });
        toast = { type: 'success', message: '已新增活動相簿！' };
        await onRefresh();
      } catch (err) {
        try {
          handleFirestoreError(err, OperationType.CREATE, 'albums');
        } catch {
          toast = { type: 'error', message: `新增相簿失敗：${err.message}` };
        }
      } finally {
        busy = false;
        render();
      }
    });

    panel.querySelectorAll('[data-del-album]').forEach((btn) => {
      btn.addEventListener('click', () =>
        deleteItem('albums', btn.dataset.delAlbum, btn.dataset.delTitle)
      );
    });
  }

  function renderNewsTab(panel, siteData) {
    const news = siteData.news || [];
    panel.innerHTML = `
      <form id="addNewsForm" class="panel-box">
        <h4>發佈最新消息／獲獎榮譽</h4>
        <div class="form-grid">
          <input name="date" type="date" required value="${new Date().toISOString().slice(0, 10)}" class="field-input" />
          <select name="category" class="field-input">
            ${NEWS_CATEGORIES.map((c) => `<option value="${c}">${c}</option>`).join('')}
          </select>
          <input name="title" required placeholder="公告內容 *" class="field-input span-2" />
        </div>
        <div class="form-actions">
          <label style="font-size:12px"><input type="checkbox" name="highlight" checked /> 置頂精選</label>
          <button type="submit" class="btn-dark" ${busy ? 'disabled' : ''}>發佈消息</button>
        </div>
      </form>
      <div class="admin-list">
        ${news
          .map(
            (n) => `
          <div class="admin-row">
            <div><strong>${esc(n.date)}</strong> [${esc(n.category)}] ${esc(n.title)}</div>
            <button type="button" class="btn-danger-ghost" data-del-news="${esc(n.id)}" data-del-title="${esc(n.title)}">刪除</button>
          </div>
        `
          )
          .join('')}
      </div>
    `;

    panel.querySelector('#addNewsForm')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      busy = true;
      toast = null;
      render();
      try {
        const u = await ensureAdminUser();
        if (!u) return;
        const now = new Date().toISOString();
        await addDoc(collection(db, 'news'), {
          date: String(fd.get('date') || '').slice(0, 10),
          category: String(fd.get('category') || 'Award'),
          title: String(fd.get('title') || '').trim().slice(0, 400),
          highlight: fd.get('highlight') === 'on',
          photoUrl: '',
          ownerId: u.uid,
          createdAt: now,
          updatedAt: now,
        });
        toast = { type: 'success', message: '已發佈最新消息！' };
        await onRefresh();
      } catch (err) {
        try {
          handleFirestoreError(err, OperationType.CREATE, 'news');
        } catch {
          toast = { type: 'error', message: `發佈失敗：${err.message}` };
        }
      } finally {
        busy = false;
        render();
      }
    });

    panel.querySelectorAll('[data-del-news]').forEach((btn) => {
      btn.addEventListener('click', () =>
        deleteItem('news', btn.dataset.delNews, btn.dataset.delTitle)
      );
    });
  }

  async function deleteItem(colName, id, label) {
    if (!window.confirm(`確定要刪除「${label}」嗎？`)) return;
    busy = true;
    toast = null;
    render();
    try {
      await ensureAdminUser();
      await deleteDoc(doc(db, colName, id));
      toast = { type: 'success', message: `已刪除「${label}」` };
      await onRefresh();
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.DELETE, `${colName}/${id}`);
      } catch {
        toast = { type: 'error', message: `刪除失敗：${err.message}` };
      }
    } finally {
      busy = false;
      render();
    }
  }

  return { open, close, render, loadAdminSettings };
}
