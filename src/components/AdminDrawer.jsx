import React, { useEffect, useState } from 'react';
import {
  X,
  RefreshCw,
  Users,
  BookOpen,
  Award,
  Images,
  BarChart3,
  Plus,
  Trash2,
  GraduationCap,
  ExternalLink,
  Upload,
  CheckCircle2,
  AlertCircle,
  LogOut,
  ShieldCheck,
  Edit3,
  Save,
} from 'lucide-react';
import {
  collection,
  addDoc,
  updateDoc,
  deleteDoc,
  doc,
  getDoc,
  setDoc,
} from 'firebase/firestore';
import {
  db,
  auth,
  ADMIN_EMAIL,
  OperationType,
  handleFirestoreError,
  signInWithGooglePopup,
  signOutUser,
} from '../firebase.js';

const ROLES = ['PI', 'Postdoc', 'PhD', 'Master', 'EMBA_Master', 'Undergrad', 'RA'];
const NEWS_CATEGORIES = ['Award', 'Publication', 'Activity', 'Recruitment', 'Announcement'];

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

export default function AdminDrawer({
  open,
  onClose,
  user,
  siteData,
  onRefresh,
}) {
  const [activeTab, setActiveTab] = useState('orcid');
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState(null);
  const [authError, setAuthError] = useState('');
  const [adminSettings, setAdminSettings] = useState(null);
  const [orcidInput, setOrcidInput] = useState(
    siteData?.settings?.orcidId || '0000-0002-0745-9370'
  );

  const isAdminUser =
    Boolean(user) && user.emailVerified && user.email === ADMIN_EMAIL;

  useEffect(() => {
    if (!open || !isAdminUser) return;
    let active = true;
    (async () => {
      try {
        const snap = await getDoc(doc(db, 'lab_settings', 'main'));
        if (active && snap.exists()) {
          const data = snap.data();
          setAdminSettings(data);
          if (data.orcidId) setOrcidInput(data.orcidId);
        }
      } catch (err) {
        try {
          handleFirestoreError(err, OperationType.GET, 'lab_settings/main');
        } catch {
          // logged via structured FirestoreErrorInfo
        }
      }
    })();
    return () => {
      active = false;
    };
  }, [open, isAdminUser, siteData]);

  // Member form state
  const [memberForm, setMemberForm] = useState({
    nameZh: '',
    nameEn: '',
    role: 'Master',
    status: 'Current',
    joinYear: String(new Date().getFullYear()),
    graduationYear: '',
    researchTopic: '',
    orcid: '',
    photoUrl: '',
    thesisTitle: '',
    destination: '',
    displayOrder: 20,
  });
  const [graduatingMember, setGraduatingMember] = useState(null);
  const [gradForm, setGradForm] = useState({
    graduationYear: String(new Date().getFullYear()),
    thesisTitle: '',
    destination: '',
  });

  // Publication manual add form
  const [pubForm, setPubForm] = useState({
    year: new Date().getFullYear(),
    title: '',
    authors: '',
    journal: '',
    volumeIssue: '',
    pages: '',
    impactFactor: '',
    isCorresponding: true,
    isHighlight: false,
    doi: '',
  });

  // Journal IF form
  const [jifForm, setJifForm] = useState({
    journalName: '',
    impactFactor: '',
    jcrYear: 2026,
  });
  const [editingJifId, setEditingJifId] = useState(null);
  const [editingJifValue, setEditingJifValue] = useState('');

  // News form
  const [newsForm, setNewsForm] = useState({
    date: new Date().toISOString().slice(0, 10),
    category: 'Award',
    title: '',
    highlight: true,
    photoUrl: '',
  });

  // Album form
  const [albumForm, setAlbumForm] = useState({
    date: new Date().toISOString().slice(0, 10),
    title: '',
    description: '',
    driveFolderUrl: '',
    coverUrl: '',
    photosText: '',
  });

  if (!open) return null;

  const isAdmin =
    Boolean(user) && user.emailVerified && user.email === ADMIN_EMAIL;
  const isInIframe = typeof window !== 'undefined' && window.self !== window.top;
  const standaloneUrl =
    typeof window !== 'undefined' ? window.location.href : '';

  const showToast = (type, message) => {
    setFeedback({ type, message });
  };

  async function ensureAdminSignedIn() {
    if (!auth.currentUser) {
      const cred = await signInWithGooglePopup();
      if (!cred?.user) return null;
      return cred.user;
    }
    return auth.currentUser;
  }

  async function handleSignIn() {
    setAuthError('');
    try {
      await signInWithGooglePopup();
    } catch (err) {
      const code = err?.code || '';
      if (
        code === 'auth/popup-blocked' ||
        code === 'auth/popup-closed-by-user' ||
        code === 'auth/cancelled-popup-request' ||
        code === 'auth/unauthorized-domain'
      ) {
        setAuthError(
          `登入視窗未能開啟（${code}）。請點選下方「在新視窗開啟登入」按鈕於瀏覽器完成登入。`
        );
      } else {
        setAuthError(err?.message || 'Google 登入失敗，請稍後再試。');
      }
    }
  }

  async function handleSyncOrcid() {
    setBusy(true);
    setFeedback(null);
    try {
      const currentUser = await ensureAdminSignedIn();
      if (!currentUser) return;
      const idToken = await currentUser.getIdToken();
      const res = await fetch('/api/admin/sync-orcid', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({ orcidId: orcidInput.trim() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'ORCID 同步失敗');
      showToast('success', data.summary);
      await onRefresh();
    } catch (err) {
      showToast('error', err.message || 'ORCID 同步發生錯誤');
    } finally {
      setBusy(false);
    }
  }

  async function handleRecalculateIfs() {
    setBusy(true);
    setFeedback(null);
    try {
      const currentUser = await ensureAdminSignedIn();
      if (!currentUser) return;
      const idToken = await currentUser.getIdToken();
      const res = await fetch('/api/admin/recalculate-ifs', {
        method: 'POST',
        headers: { Authorization: `Bearer ${idToken}` },
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || '更新 IF 失敗');
      showToast('success', `已完成對照，共更新 ${data.updatedCount} 篇論文的最新 IF！`);
      await onRefresh();
    } catch (err) {
      showToast('error', err.message || '重新計算 IF 失敗');
    } finally {
      setBusy(false);
    }
  }

  async function handleAddMember(e) {
    e.preventDefault();
    if (!memberForm.nameZh.trim() && !memberForm.nameEn.trim()) return;
    setBusy(true);
    setFeedback(null);
    try {
      const currentUser = await ensureAdminSignedIn();
      if (!currentUser) return;
      const now = new Date().toISOString();
      await addDoc(collection(db, 'members'), {
        nameZh: memberForm.nameZh.trim().slice(0, 80),
        nameEn: memberForm.nameEn.trim().slice(0, 120),
        role: memberForm.role,
        status: memberForm.status,
        joinYear: String(memberForm.joinYear || '').trim().slice(0, 10),
        graduationYear: String(memberForm.graduationYear || '').trim().slice(0, 10),
        researchTopic: memberForm.researchTopic.trim().slice(0, 400),
        orcid: memberForm.orcid.trim().slice(0, 30),
        photoUrl: memberForm.photoUrl.trim().slice(0, 1024),
        thesisTitle: memberForm.thesisTitle.trim().slice(0, 300),
        destination: memberForm.destination.trim().slice(0, 200),
        displayOrder: Number(memberForm.displayOrder) || 20,
        ownerId: currentUser.uid,
        createdAt: now,
        updatedAt: now,
      });
      setMemberForm({
        nameZh: '',
        nameEn: '',
        role: 'Master',
        status: 'Current',
        joinYear: String(new Date().getFullYear()),
        graduationYear: '',
        researchTopic: '',
        orcid: '',
        photoUrl: '',
        thesisTitle: '',
        destination: '',
        displayOrder: 20,
      });
      showToast('success', '已新增實驗室成員！');
      await onRefresh();
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.CREATE, 'members');
      } catch {
        showToast('error', `新增成員失敗：${err.message}`);
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleConfirmGraduate(e) {
    e.preventDefault();
    if (!graduatingMember) return;
    setBusy(true);
    setFeedback(null);
    try {
      await ensureAdminSignedIn();
      const now = new Date().toISOString();
      await updateDoc(doc(db, 'members', graduatingMember.id), {
        status: 'Alumni',
        graduationYear: gradForm.graduationYear.trim().slice(0, 10),
        thesisTitle: gradForm.thesisTitle.trim().slice(0, 300),
        destination: gradForm.destination.trim().slice(0, 200),
        updatedAt: now,
      });
      showToast('success', `已將 ${graduatingMember.nameZh || graduatingMember.nameEn} 移至歷屆畢業生 (Alumni)！`);
      setGraduatingMember(null);
      await onRefresh();
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.UPDATE, `members/${graduatingMember.id}`);
      } catch {
        showToast('error', `更新成員狀態失敗：${err.message}`);
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleMembersCsvImport(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusy(true);
    setFeedback(null);
    try {
      const currentUser = await ensureAdminSignedIn();
      if (!currentUser) return;
      const text = await file.text();
      const rows = parseCsvRows(text);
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
        const statusRaw = getVal(r, ['status', '狀態']) || 'Current';
        const status = statusRaw === 'Alumni' ? 'Alumni' : 'Current';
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
          ownerId: currentUser.uid,
          createdAt: now,
          updatedAt: now,
        };
        const existingMember = (siteData?.members || []).find((m) => m.id === customId);
        if (existingMember) {
          const { ownerId: _o, createdAt: _c, ...updatePayload } = payload;
          await updateDoc(doc(db, 'members', customId), updatePayload);
        } else if (customId && /^[a-zA-Z0-9_-]{2,64}$/.test(customId)) {
          await setDoc(doc(db, 'members', customId), payload);
        } else {
          await addDoc(collection(db, 'members'), payload);
        }
        imported += 1;
      }
      showToast('success', `已從 Google Sheet CSV 成功匯入 ${imported} 位成員！`);
      await onRefresh();
    } catch (err) {
      showToast('error', `CSV 匯入失敗：${err.message}`);
    } finally {
      e.target.value = '';
      setBusy(false);
    }
  }

  async function handleDeleteDoc(colName, id, label) {
    if (!window.confirm(`確定要刪除「${label}」嗎？`)) return;
    setBusy(true);
    setFeedback(null);
    try {
      await ensureAdminSignedIn();
      await deleteDoc(doc(db, colName, id));
      showToast('success', `已刪除「${label}」`);
      await onRefresh();
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.DELETE, `${colName}/${id}`);
      } catch {
        showToast('error', `刪除失敗：${err.message}`);
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleAddPublication(e) {
    e.preventDefault();
    if (!pubForm.title.trim() || !pubForm.journal.trim()) return;
    setBusy(true);
    setFeedback(null);
    try {
      const currentUser = await ensureAdminSignedIn();
      if (!currentUser) return;
      const now = new Date().toISOString();
      const doiClean = pubForm.doi.trim().replace(/^https?:\/\/(dx\.)?doi\.org\//i, '');
      await addDoc(collection(db, 'publications'), {
        year: Number(pubForm.year) || new Date().getFullYear(),
        title: pubForm.title.trim().slice(0, 500),
        authors: (pubForm.authors.trim() || 'Heng-Jui Liu*').slice(0, 1500),
        journal: pubForm.journal.trim().slice(0, 200),
        volumeIssue: pubForm.volumeIssue.trim().slice(0, 60),
        pages: pubForm.pages.trim().slice(0, 60),
        impactFactor: Number(pubForm.impactFactor) || 0,
        isCorresponding: Boolean(pubForm.isCorresponding),
        isHighlight: Boolean(pubForm.isHighlight),
        doi: doiClean.slice(0, 200),
        url: doiClean ? `https://doi.org/${doiClean}` : '',
        source: 'manual',
        ownerId: currentUser.uid,
        createdAt: now,
        updatedAt: now,
      });
      setPubForm({
        year: new Date().getFullYear(),
        title: '',
        authors: '',
        journal: '',
        volumeIssue: '',
        pages: '',
        impactFactor: '',
        isCorresponding: true,
        isHighlight: false,
        doi: '',
      });
      showToast('success', '已手動新增論文！');
      await onRefresh();
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.CREATE, 'publications');
      } catch {
        showToast('error', `新增論文失敗：${err.message}`);
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleAddJif(e) {
    e.preventDefault();
    if (!jifForm.journalName.trim()) return;
    setBusy(true);
    setFeedback(null);
    try {
      const currentUser = await ensureAdminSignedIn();
      if (!currentUser) return;
      const now = new Date().toISOString();
      await addDoc(collection(db, 'journal_ifs'), {
        journalName: jifForm.journalName.trim().slice(0, 200),
        impactFactor: Number(jifForm.impactFactor) || 0,
        jcrYear: Number(jifForm.jcrYear) || 2026,
        ownerId: currentUser.uid,
        createdAt: now,
        updatedAt: now,
      });
      setJifForm({ journalName: '', impactFactor: '', jcrYear: 2026 });
      showToast('success', '已新增期刊 IF 紀錄！可點選「套用最新 IF 至所有論文」同步刷新。');
      await onRefresh();
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.CREATE, 'journal_ifs');
      } catch {
        showToast('error', `新增期刊 IF 失敗：${err.message}`);
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveJifEdit(jif) {
    setBusy(true);
    setFeedback(null);
    try {
      await ensureAdminSignedIn();
      const now = new Date().toISOString();
      await updateDoc(doc(db, 'journal_ifs', jif.id), {
        impactFactor: Number(editingJifValue) || 0,
        jcrYear: new Date().getFullYear(),
        updatedAt: now,
      });
      setEditingJifId(null);
      showToast('success', `已更新 ${jif.journalName} 的 IF 為 ${editingJifValue}`);
      await onRefresh();
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.UPDATE, `journal_ifs/${jif.id}`);
      } catch {
        showToast('error', `更新 IF 失敗：${err.message}`);
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleAddNews(e) {
    e.preventDefault();
    if (!newsForm.title.trim()) return;
    setBusy(true);
    setFeedback(null);
    try {
      const currentUser = await ensureAdminSignedIn();
      if (!currentUser) return;
      const now = new Date().toISOString();
      await addDoc(collection(db, 'news'), {
        date: newsForm.date.slice(0, 20),
        category: newsForm.category,
        title: newsForm.title.trim().slice(0, 400),
        highlight: Boolean(newsForm.highlight),
        photoUrl: newsForm.photoUrl.trim().slice(0, 1024),
        ownerId: currentUser.uid,
        createdAt: now,
        updatedAt: now,
      });
      setNewsForm({
        date: new Date().toISOString().slice(0, 10),
        category: 'Award',
        title: '',
        highlight: true,
        photoUrl: '',
      });
      showToast('success', '已發佈最新消息！');
      await onRefresh();
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.CREATE, 'news');
      } catch {
        showToast('error', `發佈失敗：${err.message}`);
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleAddAlbum(e) {
    e.preventDefault();
    if (!albumForm.title.trim()) return;
    setBusy(true);
    setFeedback(null);
    try {
      const currentUser = await ensureAdminSignedIn();
      if (!currentUser) return;
      const now = new Date().toISOString();
      const photos = albumForm.photosText
        .split('\n')
        .map((s) => s.trim())
        .filter((s) => /^https?:\/\//i.test(s))
        .slice(0, 30);
      await addDoc(collection(db, 'albums'), {
        date: albumForm.date.slice(0, 20),
        title: albumForm.title.trim().slice(0, 200),
        description: albumForm.description.trim().slice(0, 500),
        driveFolderUrl: albumForm.driveFolderUrl.trim().slice(0, 1024),
        coverUrl: (albumForm.coverUrl.trim() || photos[0] || '').slice(0, 1024),
        photos,
        visible: true,
        ownerId: currentUser.uid,
        createdAt: now,
        updatedAt: now,
      });
      setAlbumForm({
        date: new Date().toISOString().slice(0, 10),
        title: '',
        description: '',
        driveFolderUrl: '',
        coverUrl: '',
        photosText: '',
      });
      showToast('success', '已新增實驗室活動相簿！');
      await onRefresh();
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.CREATE, 'albums');
      } catch {
        showToast('error', `新增相簿失敗：${err.message}`);
      }
    } finally {
      setBusy(false);
    }
  }

  const tabs = [
    { id: 'orcid', label: 'ORCID 論文同步', icon: BookOpen },
    { id: 'members', label: '成員與畢業管理', icon: Users },
    { id: 'jif', label: '期刊 IF 表', icon: BarChart3 },
    { id: 'albums', label: '活動相簿', icon: Images },
    { id: 'news', label: '最新消息', icon: Award },
  ];

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/50 backdrop-blur-xs">
      <div className="flex h-full w-full max-w-3xl flex-col bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 bg-slate-900 px-6 py-4 text-white">
          <div className="flex items-center gap-3">
            <ShieldCheck className="h-5 w-5 text-teal-400" />
            <div>
              <h2 className="text-base font-semibold">AIMES Lab 網站管理後台</h2>
              <p className="text-xs text-slate-300">
                同步 ORCID 著作、管理成員升遷／畢業與活動相簿
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            {user && (
              <button
                type="button"
                onClick={signOutUser}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 px-3 py-1.5 text-xs text-slate-200 hover:bg-slate-800"
              >
                <LogOut className="h-3.5 w-3.5" />
                登出
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-slate-300 hover:bg-slate-800 hover:text-white"
              aria-label="關閉管理後台"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Auth Gate */}
        {!user ? (
          <div className="flex flex-1 flex-col items-center justify-center p-8 text-center">
            <div className="mb-4 rounded-2xl bg-slate-100 p-4 text-slate-700">
              <ShieldCheck className="h-10 w-10 text-teal-700" />
            </div>
            <h3 className="text-xl font-semibold text-slate-900">
              請登入管理員帳號
            </h3>
            <p className="mt-2 max-w-md text-sm text-slate-600">
              使用授權的實驗室管理員 Google 帳號登入後，即可一鍵同步 ORCID 論文、更新期刊 IF、管理新生加入與畢業生名單，以及新增活動相簿與最新消息。
            </p>
            <button
              type="button"
              onClick={handleSignIn}
              className="mt-6 inline-flex items-center gap-2 rounded-xl bg-slate-900 px-6 py-3 text-sm font-medium text-white shadow-sm hover:bg-slate-800"
            >
              Sign in with Google
            </button>
            {(isInIframe || authError) && (
              <div className="mt-5 max-w-md rounded-xl border border-amber-200 bg-amber-50 p-4 text-left text-xs text-amber-900">
                {authError && <p className="mb-2 font-medium">{authError}</p>}
                <p className="mb-2">
                  若內嵌預覽視窗阻擋登入彈窗，請直接於獨立瀏覽器分頁開啟後登入：
                </p>
                <a
                  href={standaloneUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-semibold text-teal-800 underline"
                >
                  Open in Browser to Sign In
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              </div>
            )}
          </div>
        ) : !isAdmin ? (
          <div className="flex flex-1 flex-col items-center justify-center p-8 text-center">
            <AlertCircle className="h-10 w-10 text-amber-600" />
            <h3 className="mt-3 text-lg font-semibold text-slate-900">
              此帳號目前無管理權限
            </h3>
            <p className="mt-2 max-w-md text-sm text-slate-600">
              您目前登入的是 <span className="font-mono font-medium">{user.email}</span>。請改用授權的實驗室管理員帳號登入後進行網站維護。
            </p>
            <button
              type="button"
              onClick={signOutUser}
              className="mt-5 rounded-xl border border-slate-300 px-5 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              切換 Google 帳號
            </button>
          </div>
        ) : (
          <>
            {/* Quick External Links Bar */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-6 py-2.5 text-xs">
              <span className="text-slate-600">
                已登入：<strong className="text-slate-900">{user.email}</strong>
              </span>
              <div className="flex items-center gap-3">
                {adminSettings?.googleSheetUrl && (
                  <a
                    href={adminSettings.googleSheetUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-medium text-teal-700 hover:underline"
                  >
                    開啟 Google Sheet 資料庫
                    <ExternalLink className="h-3 w-3" />
                  </a>
                )}
                {(adminSettings?.drivePhotosUrl || siteData?.settings?.drivePhotosUrl) && (
                  <a
                    href={adminSettings?.drivePhotosUrl || siteData?.settings?.drivePhotosUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-medium text-slate-700 hover:underline"
                  >
                    開啟 Drive 活動照片夾
                    <ExternalLink className="h-3 w-3" />
                  </a>
                )}
              </div>
            </div>

            {/* Tabs */}
            <div className="flex overflow-x-auto border-b border-slate-200 px-4">
              {tabs.map((tab) => {
                const Icon = tab.icon;
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(tab.id);
                      setFeedback(null);
                    }}
                    className={`flex shrink-0 items-center gap-1.5 border-b-2 px-4 py-3 text-xs font-medium transition ${
                      active
                        ? 'border-teal-600 text-teal-700'
                        : 'border-transparent text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    {tab.label}
                  </button>
                );
              })}
            </div>

            {/* Feedback Banner */}
            {feedback && (
              <div
                role="alert"
                className={`mx-6 mt-4 flex items-center gap-2 rounded-xl px-4 py-3 text-xs font-medium ${
                  feedback.type === 'success'
                    ? 'border border-emerald-200 bg-emerald-50 text-emerald-900'
                    : 'border border-rose-200 bg-rose-50 text-rose-900'
                }`}
              >
                {feedback.type === 'success' ? (
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                ) : (
                  <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
                )}
                <span>{feedback.message}</span>
              </div>
            )}

            {/* Tab Body */}
            <div className="flex-1 overflow-y-auto p-6">
              {activeTab === 'orcid' && (
                <div className="space-y-6">
                  <div className="rounded-2xl border border-teal-200 bg-teal-50/60 p-5">
                    <h3 className="text-sm font-semibold text-slate-900">
                      ORCID 自動同步著作（整合 Web of Science → ORCID）
                    </h3>
                    <p className="mt-1 text-xs leading-relaxed text-slate-600">
                      點擊同步後，系統會連線 ORCID Public API 與 Crossref 補齊作者、卷期頁碼與 DOI，自動去重並依「期刊 IF 表」帶入 Impact Factor。
                    </p>
                    <div className="mt-4 flex flex-wrap items-center gap-3">
                      <input
                        type="text"
                        value={orcidInput}
                        onChange={(e) => setOrcidInput(e.target.value)}
                        placeholder="0000-0002-0745-9370"
                        className="w-56 rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm"
                      />
                      <button
                        type="button"
                        disabled={busy}
                        onClick={handleSyncOrcid}
                        className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
                      >
                        <RefreshCw className={`h-3.5 w-3.5 ${busy ? 'animate-spin' : ''}`} />
                        {busy ? '同步中...' : '立即從 ORCID 同步最新論文'}
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={handleRecalculateIfs}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                      >
                        依期刊 IF 表重新計算所有論文
                      </button>
                    </div>
                    {adminSettings?.lastSyncSummary && (
                      <p className="mt-3 text-xs text-slate-600">
                        上次狀態：{adminSettings.lastSyncSummary}
                      </p>
                    )}
                  </div>

                  {/* Manual add publication */}
                  <form
                    onSubmit={handleAddPublication}
                    className="rounded-2xl border border-slate-200 p-5"
                  >
                    <h4 className="mb-3 flex items-center gap-1.5 text-sm font-semibold text-slate-900">
                      <Plus className="h-4 w-4 text-teal-600" />
                      手動補登論文（如剛接受尚未入庫之稿件）
                    </h4>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <input
                        required
                        type="text"
                        placeholder="論文標題 *"
                        value={pubForm.title}
                        onChange={(e) => setPubForm({ ...pubForm, title: e.target.value })}
                        className="sm:col-span-2 rounded-lg border border-slate-300 px-3 py-2 text-xs"
                      />
                      <input
                        type="text"
                        placeholder="作者清單（通訊作者請加 *，如 Heng-Jui Liu*）"
                        value={pubForm.authors}
                        onChange={(e) => setPubForm({ ...pubForm, authors: e.target.value })}
                        className="sm:col-span-2 rounded-lg border border-slate-300 px-3 py-2 text-xs"
                      />
                      <input
                        required
                        type="text"
                        placeholder="期刊名稱 *"
                        value={pubForm.journal}
                        onChange={(e) => setPubForm({ ...pubForm, journal: e.target.value })}
                        className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
                      />
                      <input
                        type="number"
                        placeholder="年份"
                        value={pubForm.year}
                        onChange={(e) => setPubForm({ ...pubForm, year: e.target.value })}
                        className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
                      />
                      <input
                        type="text"
                        placeholder="卷(期) 如 150 或 17(14)"
                        value={pubForm.volumeIssue}
                        onChange={(e) => setPubForm({ ...pubForm, volumeIssue: e.target.value })}
                        className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
                      />
                      <input
                        type="text"
                        placeholder="頁碼或文章編號"
                        value={pubForm.pages}
                        onChange={(e) => setPubForm({ ...pubForm, pages: e.target.value })}
                        className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
                      />
                      <input
                        type="number"
                        step="0.1"
                        placeholder="Impact Factor (選填)"
                        value={pubForm.impactFactor}
                        onChange={(e) => setPubForm({ ...pubForm, impactFactor: e.target.value })}
                        className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
                      />
                      <input
                        type="text"
                        placeholder="DOI (如 10.1016/j.nanoen.2026.111756)"
                        value={pubForm.doi}
                        onChange={(e) => setPubForm({ ...pubForm, doi: e.target.value })}
                        className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
                      />
                    </div>
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-4 text-xs text-slate-700">
                        <label className="flex items-center gap-1.5">
                          <input
                            type="checkbox"
                            checked={pubForm.isCorresponding}
                            onChange={(e) =>
                              setPubForm({ ...pubForm, isCorresponding: e.target.checked })
                            }
                          />
                          通訊作者
                        </label>
                        <label className="flex items-center gap-1.5">
                          <input
                            type="checkbox"
                            checked={pubForm.isHighlight}
                            onChange={(e) =>
                              setPubForm({ ...pubForm, isHighlight: e.target.checked })
                            }
                          />
                          標記為精選論文
                        </label>
                      </div>
                      <button
                        type="submit"
                        disabled={busy}
                        className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50"
                      >
                        新增論文
                      </button>
                    </div>
                  </form>

                  {/* Existing publications list with quick delete */}
                  <div>
                    <h4 className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
                      現有論文（共 {siteData?.publications?.length || 0} 篇）
                    </h4>
                    <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
                      {(siteData?.publications || []).map((p) => (
                        <div
                          key={p.id}
                          className="flex items-start justify-between gap-3 rounded-xl border border-slate-200 p-3 text-xs"
                        >
                          <div>
                            <div className="font-medium text-slate-900">
                              [{p.year}] {p.title}
                            </div>
                            <div className="mt-0.5 text-slate-500">
                              <em>{p.journal}</em>
                              {p.impactFactor > 0 ? ` · IF ${p.impactFactor}` : ''}
                              {p.source === 'orcid' ? ' · ORCID 同步' : ''}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleDeleteDoc('publications', p.id, p.title)}
                            className="shrink-0 rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                            title="刪除論文"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {activeTab === 'members' && (
                <div className="space-y-6">
                  {/* CSV Import from Google Sheet */}
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-4">
                    <div>
                      <h4 className="text-xs font-semibold text-slate-900">
                        從 Google Sheet 批次匯入成員
                      </h4>
                      <p className="mt-0.5 text-xs text-slate-500">
                        將試算表的 <code className="rounded bg-white px-1">Members</code> 分頁下載為 CSV 後，直接在此一鍵批次匯入。
                      </p>
                    </div>
                    <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100">
                      <Upload className="h-3.5 w-3.5" />
                      選擇 CSV 檔案
                      <input
                        type="file"
                        accept=".csv,text/csv"
                        onChange={handleMembersCsvImport}
                        className="hidden"
                      />
                    </label>
                  </div>

                  {/* Add Member Form */}
                  <form
                    onSubmit={handleAddMember}
                    className="rounded-2xl border border-slate-200 p-5"
                  >
                    <h4 className="mb-3 flex items-center gap-1.5 text-sm font-semibold text-slate-900">
                      <Plus className="h-4 w-4 text-teal-600" />
                      新增成員（新生報到或補登畢業生）
                    </h4>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <input
                        required
                        type="text"
                        placeholder="中文姓名 *"
                        value={memberForm.nameZh}
                        onChange={(e) => setMemberForm({ ...memberForm, nameZh: e.target.value })}
                        className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
                      />
                      <input
                        type="text"
                        placeholder="英文姓名（如 Yun-Wei Tsai）"
                        value={memberForm.nameEn}
                        onChange={(e) => setMemberForm({ ...memberForm, nameEn: e.target.value })}
                        className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
                      />
                      <select
                        value={memberForm.role}
                        onChange={(e) => setMemberForm({ ...memberForm, role: e.target.value })}
                        className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
                      >
                        {ROLES.map((r) => (
                          <option key={r} value={r}>
                            身分：{r}
                          </option>
                        ))}
                      </select>
                      <select
                        value={memberForm.status}
                        onChange={(e) => setMemberForm({ ...memberForm, status: e.target.value })}
                        className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
                      >
                        <option value="Current">狀態：現任成員 (Current)</option>
                        <option value="Alumni">狀態：歷屆畢業生 (Alumni)</option>
                      </select>
                      <input
                        type="text"
                        placeholder="入學年份（如 2025）"
                        value={memberForm.joinYear}
                        onChange={(e) => setMemberForm({ ...memberForm, joinYear: e.target.value })}
                        className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
                      />
                      <input
                        type="text"
                        placeholder="畢業年份（現任可留空）"
                        value={memberForm.graduationYear}
                        onChange={(e) =>
                          setMemberForm({ ...memberForm, graduationYear: e.target.value })
                        }
                        className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
                      />
                      <input
                        type="text"
                        placeholder="研究主題"
                        value={memberForm.researchTopic}
                        onChange={(e) =>
                          setMemberForm({ ...memberForm, researchTopic: e.target.value })
                        }
                        className="sm:col-span-2 rounded-lg border border-slate-300 px-3 py-2 text-xs"
                      />
                      <input
                        type="url"
                        placeholder="個人照片公開連結 URL (選填)"
                        value={memberForm.photoUrl}
                        onChange={(e) => setMemberForm({ ...memberForm, photoUrl: e.target.value })}
                        className="sm:col-span-2 rounded-lg border border-slate-300 px-3 py-2 text-xs"
                      />
                      {memberForm.status === 'Alumni' && (
                        <>
                          <input
                            type="text"
                            placeholder="碩／博士論文題目"
                            value={memberForm.thesisTitle}
                            onChange={(e) =>
                              setMemberForm({ ...memberForm, thesisTitle: e.target.value })
                            }
                            className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
                          />
                          <input
                            type="text"
                            placeholder="畢業去向（如 台積電／攻讀博士）"
                            value={memberForm.destination}
                            onChange={(e) =>
                              setMemberForm({ ...memberForm, destination: e.target.value })
                            }
                            className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
                          />
                        </>
                      )}
                    </div>
                    <div className="mt-3 flex justify-end">
                      <button
                        type="submit"
                        disabled={busy}
                        className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50"
                      >
                        儲存成員
                      </button>
                    </div>
                  </form>

                  {/* Graduate Modal Inline */}
                  {graduatingMember && (
                    <form
                      onSubmit={handleConfirmGraduate}
                      className="rounded-2xl border-2 border-amber-300 bg-amber-50 p-4"
                    >
                      <h4 className="flex items-center gap-1.5 text-sm font-semibold text-amber-950">
                        <GraduationCap className="h-4 w-4" />
                        辦理畢業轉入 Alumni：{graduatingMember.nameZh || graduatingMember.nameEn}
                      </h4>
                      <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                        <input
                          required
                          type="text"
                          placeholder="畢業年份 (如 2026)"
                          value={gradForm.graduationYear}
                          onChange={(e) =>
                            setGradForm({ ...gradForm, graduationYear: e.target.value })
                          }
                          className="rounded-lg border border-amber-300 bg-white px-3 py-2 text-xs"
                        />
                        <input
                          type="text"
                          placeholder="畢業去向（任職公司／深造）"
                          value={gradForm.destination}
                          onChange={(e) =>
                            setGradForm({ ...gradForm, destination: e.target.value })
                          }
                          className="sm:col-span-2 rounded-lg border border-amber-300 bg-white px-3 py-2 text-xs"
                        />
                        <input
                          type="text"
                          placeholder="碩博士論文題目 (選填)"
                          value={gradForm.thesisTitle}
                          onChange={(e) =>
                            setGradForm({ ...gradForm, thesisTitle: e.target.value })
                          }
                          className="sm:col-span-3 rounded-lg border border-amber-300 bg-white px-3 py-2 text-xs"
                        />
                      </div>
                      <div className="mt-3 flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setGraduatingMember(null)}
                          className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
                        >
                          取消
                        </button>
                        <button
                          type="submit"
                          disabled={busy}
                          className="rounded-lg bg-amber-700 px-4 py-1.5 text-xs font-semibold text-white hover:bg-amber-800"
                        >
                          確認轉入畢業生名單
                        </button>
                      </div>
                    </form>
                  )}

                  {/* Members List */}
                  <div className="space-y-2">
                    <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                      全部成員（{siteData?.members?.length || 0} 位）
                    </h4>
                    {(siteData?.members || []).map((m) => (
                      <div
                        key={m.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 p-3 text-xs"
                      >
                        <div>
                          <span className="font-semibold text-slate-900">
                            {m.nameZh} {m.nameEn ? `(${m.nameEn})` : ''}
                          </span>
                          <span className="ml-2 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] text-slate-700">
                            {m.role}
                          </span>
                          <span
                            className={`ml-1.5 rounded-full px-2 py-0.5 text-[11px] font-medium ${
                              m.status === 'Alumni'
                                ? 'bg-amber-100 text-amber-800'
                                : 'bg-teal-100 text-teal-800'
                            }`}
                          >
                            {m.status === 'Alumni'
                              ? `Alumni ${m.graduationYear || ''}`
                              : `Current · ${m.joinYear || ''}`}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          {m.status === 'Current' && m.role !== 'PI' && (
                            <button
                              type="button"
                              onClick={() => {
                                setGraduatingMember(m);
                                setGradForm({
                                  graduationYear: String(new Date().getFullYear()),
                                  thesisTitle: m.thesisTitle || '',
                                  destination: m.destination || '',
                                });
                              }}
                              className="inline-flex items-center gap-1 rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1 text-[11px] font-medium text-amber-900 hover:bg-amber-100"
                            >
                              <GraduationCap className="h-3.5 w-3.5" />
                              設為已畢業
                            </button>
                          )}
                          {m.role !== 'PI' && (
                            <button
                              type="button"
                              onClick={() =>
                                handleDeleteDoc('members', m.id, m.nameZh || m.nameEn)
                              }
                              className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                              title="刪除成員"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {activeTab === 'jif' && (
                <div className="space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-slate-50 p-4">
                    <p className="text-xs text-slate-600">
                      每年 6 月 JCR 公布新 IF 後，在此修改對應期刊的 IF 並點擊套用，全站論文將自動更新。
                    </p>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={handleRecalculateIfs}
                      className="rounded-lg bg-teal-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
                    >
                      套用最新 IF 至所有論文
                    </button>
                  </div>

                  <form
                    onSubmit={handleAddJif}
                    className="grid grid-cols-1 gap-2.5 rounded-2xl border border-slate-200 p-4 sm:grid-cols-4"
                  >
                    <input
                      required
                      type="text"
                      placeholder="期刊完整名稱"
                      value={jifForm.journalName}
                      onChange={(e) => setJifForm({ ...jifForm, journalName: e.target.value })}
                      className="sm:col-span-2 rounded-lg border border-slate-300 px-3 py-2 text-xs"
                    />
                    <input
                      required
                      type="number"
                      step="0.1"
                      placeholder="IF（如 17.1）"
                      value={jifForm.impactFactor}
                      onChange={(e) => setJifForm({ ...jifForm, impactFactor: e.target.value })}
                      className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
                    />
                    <button
                      type="submit"
                      disabled={busy}
                      className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800"
                    >
                      新增期刊
                    </button>
                  </form>

                  <div className="space-y-1.5">
                    {(siteData?.journalIfs || []).map((j) => (
                      <div
                        key={j.id}
                        className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 px-3.5 py-2.5 text-xs"
                      >
                        <span className="font-medium text-slate-900">{j.journalName}</span>
                        <div className="flex items-center gap-2">
                          {editingJifId === j.id ? (
                            <>
                              <input
                                type="number"
                                step="0.1"
                                value={editingJifValue}
                                onChange={(e) => setEditingJifValue(e.target.value)}
                                className="w-20 rounded border border-teal-500 px-2 py-1 text-xs"
                              />
                              <button
                                type="button"
                                onClick={() => handleSaveJifEdit(j)}
                                className="rounded-lg bg-teal-700 p-1.5 text-white"
                              >
                                <Save className="h-3.5 w-3.5" />
                              </button>
                            </>
                          ) : (
                            <>
                              <span className="rounded-md bg-teal-50 px-2 py-0.5 font-semibold text-teal-800">
                                IF {j.impactFactor}
                              </span>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingJifId(j.id);
                                  setEditingJifValue(String(j.impactFactor));
                                }}
                                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                                title="編輯 IF"
                              >
                                <Edit3 className="h-3.5 w-3.5" />
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {activeTab === 'albums' && (
                <div className="space-y-5">
                  <form
                    onSubmit={handleAddAlbum}
                    className="space-y-3 rounded-2xl border border-slate-200 p-5"
                  >
                    <h4 className="flex items-center gap-1.5 text-sm font-semibold text-slate-900">
                      <Plus className="h-4 w-4 text-teal-600" />
                      新增活動相簿（連結 Google Drive 資料夾）
                    </h4>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <input
                        required
                        type="date"
                        value={albumForm.date}
                        onChange={(e) => setAlbumForm({ ...albumForm, date: e.target.value })}
                        className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
                      />
                      <input
                        required
                        type="text"
                        placeholder="活動標題（如 2026 暑假出遊）*"
                        value={albumForm.title}
                        onChange={(e) => setAlbumForm({ ...albumForm, title: e.target.value })}
                        className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
                      />
                      <input
                        type="url"
                        placeholder="Google Drive 活動資料夾連結 URL"
                        value={albumForm.driveFolderUrl}
                        onChange={(e) =>
                          setAlbumForm({ ...albumForm, driveFolderUrl: e.target.value })
                        }
                        className="sm:col-span-2 rounded-lg border border-slate-300 px-3 py-2 text-xs"
                      />
                      <input
                        type="text"
                        placeholder="簡短說明"
                        value={albumForm.description}
                        onChange={(e) =>
                          setAlbumForm({ ...albumForm, description: e.target.value })
                        }
                        className="sm:col-span-2 rounded-lg border border-slate-300 px-3 py-2 text-xs"
                      />
                      <input
                        type="url"
                        placeholder="封面照片網址 URL (選填)"
                        value={albumForm.coverUrl}
                        onChange={(e) => setAlbumForm({ ...albumForm, coverUrl: e.target.value })}
                        className="sm:col-span-2 rounded-lg border border-slate-300 px-3 py-2 text-xs"
                      />
                      <textarea
                        rows={3}
                        placeholder="精選照片公開網址（每行一張，選填）"
                        value={albumForm.photosText}
                        onChange={(e) =>
                          setAlbumForm({ ...albumForm, photosText: e.target.value })
                        }
                        className="sm:col-span-2 rounded-lg border border-slate-300 px-3 py-2 text-xs"
                      />
                    </div>
                    <div className="flex justify-end">
                      <button
                        type="submit"
                        disabled={busy}
                        className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800"
                      >
                        建立活動相簿
                      </button>
                    </div>
                  </form>

                  <div className="space-y-2">
                    {(siteData?.albums || []).map((a) => (
                      <div
                        key={a.id}
                        className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 p-3 text-xs"
                      >
                        <div>
                          <div className="font-semibold text-slate-900">
                            [{a.date}] {a.title}
                          </div>
                          {a.driveFolderUrl && (
                            <a
                              href={a.driveFolderUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-[11px] text-teal-700 hover:underline"
                            >
                              開啟 Drive 資料夾
                            </a>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => handleDeleteDoc('albums', a.id, a.title)}
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {activeTab === 'news' && (
                <div className="space-y-5">
                  <form
                    onSubmit={handleAddNews}
                    className="space-y-3 rounded-2xl border border-slate-200 p-5"
                  >
                    <h4 className="flex items-center gap-1.5 text-sm font-semibold text-slate-900">
                      <Plus className="h-4 w-4 text-teal-600" />
                      發佈最新消息／得獎榮譽
                    </h4>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <input
                        required
                        type="date"
                        value={newsForm.date}
                        onChange={(e) => setNewsForm({ ...newsForm, date: e.target.value })}
                        className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
                      />
                      <select
                        value={newsForm.category}
                        onChange={(e) => setNewsForm({ ...newsForm, category: e.target.value })}
                        className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
                      >
                        {NEWS_CATEGORIES.map((c) => (
                          <option key={c} value={c}>
                            分類：{c}
                          </option>
                        ))}
                      </select>
                      <input
                        required
                        type="text"
                        placeholder="公告內容（如 恭賀研究生...獲得佳作獎）*"
                        value={newsForm.title}
                        onChange={(e) => setNewsForm({ ...newsForm, title: e.target.value })}
                        className="sm:col-span-2 rounded-lg border border-slate-300 px-3 py-2 text-xs"
                      />
                    </div>
                    <div className="flex items-center justify-between">
                      <label className="flex items-center gap-1.5 text-xs text-slate-700">
                        <input
                          type="checkbox"
                          checked={newsForm.highlight}
                          onChange={(e) =>
                            setNewsForm({ ...newsForm, highlight: e.target.checked })
                          }
                        />
                        置頂精選標記
                      </label>
                      <button
                        type="submit"
                        disabled={busy}
                        className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800"
                      >
                        發佈消息
                      </button>
                    </div>
                  </form>

                  <div className="space-y-2">
                    {(siteData?.news || []).map((n) => (
                      <div
                        key={n.id}
                        className="flex items-start justify-between gap-3 rounded-xl border border-slate-200 p-3 text-xs"
                      >
                        <div>
                          <span className="font-mono text-slate-500">{n.date}</span>
                          <span className="ml-2 rounded bg-slate-100 px-1.5 py-0.5 text-[11px] text-slate-700">
                            {n.category}
                          </span>
                          <p className="mt-1 text-slate-900">{n.title}</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleDeleteDoc('news', n.id, n.title)}
                          className="shrink-0 rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
