import React, { useEffect, useMemo, useState } from 'react';
import {
  Atom,
  BookOpen,
  Users,
  Images,
  Award,
  Mail,
  Phone,
  MapPin,
  Search,
  ExternalLink,
  Copy,
  Check,
  Sparkles,
  GraduationCap,
  Settings,
  Layers,
  Zap,
  FlaskConical,
  Menu,
  X,
  FolderOpen,
} from 'lucide-react';
import { onAuthStateChanged } from 'firebase/auth';
import { auth, normalizeLocalhostRedirect } from './firebase.js';
import AdminDrawer from './components/AdminDrawer.jsx';

const RESEARCH_PILLARS = [
  {
    icon: Zap,
    titleEn: 'High-Entropy Perovskites & Electrocatalysis',
    titleZh: '高熵鈣鈦礦與電化學／壓電催化',
    desc: '探索高熵氧化物與鈣鈦礦材料之晶格應變、表面靜電調控與氧空缺機制，應用於高效水分解產氫（HER / OER）與環境有機污染物降解。',
    tags: ['High-Entropy Perovskites', 'Water Splitting', 'Piezocatalysis'],
  },
  {
    icon: Layers,
    titleEn: '2D Transition Metal Dichalcogenides & Heterojunctions',
    titleZh: '二維過渡金屬硫化物與異質結構',
    desc: '開發低維度過渡金屬化合物（TMDs）與二維異質接面材料，結合光電催化與自供電摩擦奈米發電機，拓展智慧感測與永續能源轉換應用。',
    tags: ['2D TMDs', 'Heterojunctions', 'Triboelectric Devices'],
  },
  {
    icon: FlaskConical,
    titleEn: 'Functional Oxide Thin Films & Synchrotron Analysis',
    titleZh: '可撓性功能氧化物薄膜與同步輻射結構分析',
    desc: '透過脈衝雷射沉積與磊晶成長製備可撓性功能性陶瓷與鐵電薄膜，結合國家同步輻射研究中心（NSRRC）X光吸收光譜與繞射技術解析晶體與電子結構。',
    tags: ['Flexible Oxides', 'Ferroelectrics', 'Synchrotron XAS/XRD'],
  },
];

const ROLE_LABELS = {
  PI: '指導教授 Principal Investigator',
  Postdoc: '博士後研究員 Postdoctoral Fellows',
  PhD: '博士班研究生 Ph.D. Students',
  Master: '碩士班研究生 Master Students',
  EMBA_Master: '碩士在職專班 Executive Master Students',
  Undergrad: '大學部專題生 Undergraduate Researchers',
  RA: '研究助理 Research Assistants',
};

function renderFormattedAuthors(authorsText) {
  if (!authorsText) return null;
  const parts = authorsText.split(/(Heng-Jui Liu\*?)/g);
  return parts.map((part, i) =>
    /^Heng-Jui Liu\*?$/.test(part) ? (
      <strong key={i} className="font-semibold text-slate-900 underline decoration-teal-500/40 underline-offset-2">
        {part}
      </strong>
    ) : (
      <React.Fragment key={i}>{part}</React.Fragment>
    )
  );
}

export default function App() {
  const [siteData, setSiteData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [user, setUser] = useState(null);
  const [adminOpen, setAdminOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Publications filter state
  const [pubSearch, setPubSearch] = useState('');
  const [selectedYear, setSelectedYear] = useState('ALL');
  const [onlyCorresponding, setOnlyCorresponding] = useState(false);
  const [onlyHighlight, setOnlyHighlight] = useState(false);
  const [copiedId, setCopiedId] = useState(null);

  // Members tab state
  const [memberView, setMemberView] = useState('Current');

  // News show all toggle
  const [showAllNews, setShowAllNews] = useState(false);

  async function fetchSiteData() {
    try {
      const res = await fetch('/api/public/site-data');
      if (!res.ok) throw new Error('無法載入實驗室網站資料');
      const data = await res.json();
      setSiteData(data);
      setLoadError('');
    } catch (err) {
      setLoadError(err.message || '載入資料發生錯誤');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    normalizeLocalhostRedirect();
    fetchSiteData();
    const unsub = onAuthStateChanged(auth, (u) => {
      setUser(u);
    });
    return () => unsub();
  }, []);

  const publications = siteData?.publications || [];
  const members = siteData?.members || [];
  const news = siteData?.news || [];
  const albums = siteData?.albums || [];
  const settings = siteData?.settings || {};

  const years = useMemo(() => {
    const set = new Set(publications.map((p) => p.year).filter(Boolean));
    return Array.from(set).sort((a, b) => b - a);
  }, [publications]);

  const filteredPublications = useMemo(() => {
    const q = pubSearch.trim().toLowerCase();
    return publications.filter((p) => {
      if (selectedYear !== 'ALL' && Number(p.year) !== Number(selectedYear)) return false;
      if (onlyCorresponding && !p.isCorresponding) return false;
      if (onlyHighlight && !p.isHighlight && (p.impactFactor || 0) < 12) return false;
      if (!q) return true;
      return (
        String(p.title || '').toLowerCase().includes(q) ||
        String(p.authors || '').toLowerCase().includes(q) ||
        String(p.journal || '').toLowerCase().includes(q) ||
        String(p.doi || '').toLowerCase().includes(q)
      );
    });
  }, [publications, pubSearch, selectedYear, onlyCorresponding, onlyHighlight]);

  const groupedPubs = useMemo(() => {
    const map = new Map();
    for (const p of filteredPublications) {
      const y = p.year || 'Other';
      if (!map.has(y)) map.set(y, []);
      map.get(y).push(p);
    }
    return Array.from(map.entries()).sort((a, b) => Number(b[0]) - Number(a[0]));
  }, [filteredPublications]);

  const piMember = useMemo(
    () => members.find((m) => m.role === 'PI') || null,
    [members]
  );

  const currentMembersByRole = useMemo(() => {
    const order = ['Postdoc', 'PhD', 'Master', 'EMBA_Master', 'Undergrad', 'RA'];
    const current = members.filter((m) => m.role !== 'PI' && m.status !== 'Alumni');
    return order
      .map((role) => ({
        role,
        label: ROLE_LABELS[role] || role,
        items: current.filter((m) => m.role === role),
      }))
      .filter((g) => g.items.length > 0);
  }, [members]);

  const alumniMembers = useMemo(
    () =>
      members
        .filter((m) => m.status === 'Alumni')
        .sort((a, b) =>
          String(b.graduationYear || '').localeCompare(String(a.graduationYear || ''))
        ),
    [members]
  );

  const maxIF = useMemo(() => {
    const vals = publications.map((p) => Number(p.impactFactor || 0));
    return vals.length ? Math.max(...vals) : 0;
  }, [publications]);

  function copyCitation(p) {
    const text = `${p.authors}, "${p.title}", ${p.journal}, ${p.year}${
      p.volumeIssue ? `, ${p.volumeIssue}` : ''
    }${p.pages ? `, ${p.pages}` : ''}.${p.doi ? ` https://doi.org/${p.doi}` : ''}`;
    navigator.clipboard?.writeText(text);
    setCopiedId(p.id);
    setTimeout(() => setCopiedId(null), 1800);
  }

  const navLinks = [
    { href: '#research', label: '研究領域' },
    { href: '#publications', label: '論文著作' },
    { href: '#members', label: '實驗室成員' },
    { href: '#gallery', label: '活動相簿' },
    { href: '#news', label: '最新消息' },
    { href: '#contact', label: '聯絡我們' },
  ];

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Top Navigation */}
      <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3.5 sm:px-6">
          <a href="#top" className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#0F2942] text-teal-300 shadow-xs">
              <Atom className="h-5 w-5" />
            </div>
            <div>
              <div className="text-sm font-bold tracking-tight text-[#0F2942]">
                AIMES Lab
              </div>
              <div className="text-[11px] text-slate-500">
                先進智慧能源永續材料實驗室 · 興大材料
              </div>
            </div>
          </a>

          <nav className="hidden items-center gap-6 md:flex">
            {navLinks.map((l) => (
              <a
                key={l.href}
                href={l.href}
                className="text-sm font-medium text-slate-600 transition hover:text-[#0F2942]"
              >
                {l.label}
              </a>
            ))}
            <button
              type="button"
              onClick={() => setAdminOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#0F2942] px-3.5 py-2 text-xs font-medium text-white shadow-xs transition hover:bg-slate-800"
            >
              <Settings className="h-3.5 w-3.5 text-teal-300" />
              {user ? '管理後台' : '管理登入'}
            </button>
          </nav>

          <div className="flex items-center gap-2 md:hidden">
            <button
              type="button"
              onClick={() => setAdminOpen(true)}
              className="rounded-lg bg-[#0F2942] px-3 py-1.5 text-xs font-medium text-white"
            >
              管理
            </button>
            <button
              type="button"
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="rounded-lg p-2 text-slate-700 hover:bg-slate-100"
              aria-label="選單"
            >
              {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>

        {mobileMenuOpen && (
          <div className="border-t border-slate-200 bg-white px-4 py-3 md:hidden">
            <div className="flex flex-col gap-2">
              {navLinks.map((l) => (
                <a
                  key={l.href}
                  href={l.href}
                  onClick={() => setMobileMenuOpen(false)}
                  className="rounded-lg px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100"
                >
                  {l.label}
                </a>
              ))}
            </div>
          </div>
        )}
      </header>

      {/* Hero Section */}
      <section
        id="top"
        className="relative overflow-hidden bg-gradient-to-br from-[#0B1F33] via-[#0F2942] to-[#134E4A] text-white"
      >
        <div className="pointer-events-none absolute inset-0 opacity-15">
          <div className="absolute -right-24 -top-24 h-96 w-96 rounded-full bg-teal-400 blur-3xl" />
          <div className="absolute -bottom-24 left-1/4 h-80 w-80 rounded-full bg-sky-400 blur-3xl" />
        </div>

        <div className="relative mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-24">
          <div className="inline-flex items-center gap-2 rounded-full border border-teal-400/30 bg-teal-500/10 px-3.5 py-1 text-xs font-medium text-teal-200">
            <span>國立中興大學 材料科學與工程學系</span>
            <span>·</span>
            <span>NCHU MSE</span>
          </div>

          <h1 className="font-serif-display mt-5 max-w-4xl text-3xl font-semibold leading-tight tracking-tight sm:text-5xl">
            Advanced Intelligent Materials for Energy and Sustainability Laboratory
          </h1>
          <p className="mt-3 text-lg font-medium text-teal-200 sm:text-xl">
            先進智慧能源永續材料實驗室（AIMES Lab）
          </p>
          <p className="mt-4 max-w-3xl text-sm leading-relaxed text-slate-200 sm:text-base">
            We are dedicated to developing advanced functional and low-dimensional transition metal compound &amp; ceramic materials for energy conversion and environmental sustainability applications, including catalytic hydrogen production, piezocatalysis, and organic degradation.
          </p>

          <div className="mt-8 flex flex-wrap items-center gap-3">
            <a
              href="#publications"
              className="inline-flex items-center gap-2 rounded-xl bg-teal-500 px-5 py-2.5 text-sm font-semibold text-slate-950 shadow-sm transition hover:bg-teal-400"
            >
              <BookOpen className="h-4 w-4" />
              瀏覽論文著作
            </a>
            <a
              href={`https://orcid.org/${settings.orcidId || '0000-0002-0745-9370'}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 rounded-xl border border-white/25 bg-white/10 px-4 py-2.5 text-sm font-medium text-white backdrop-blur-xs transition hover:bg-white/20"
            >
              ORCID: {settings.orcidId || '0000-0002-0745-9370'}
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
            <a
              href="#contact"
              className="inline-flex items-center gap-2 rounded-xl border border-white/20 px-4 py-2.5 text-sm font-medium text-slate-100 transition hover:bg-white/10"
            >
              加入實驗室／聯絡我們
            </a>
          </div>

          {/* Key Lab Metrics */}
          <div className="mt-12 grid grid-cols-2 gap-4 border-t border-white/15 pt-8 sm:grid-cols-4">
            <div>
              <div className="text-2xl font-bold text-white sm:text-3xl">
                {publications.length}
              </div>
              <div className="mt-1 text-xs text-slate-300">
                期刊論文收錄（2021–2026）
              </div>
            </div>
            <div>
              <div className="text-2xl font-bold text-teal-300 sm:text-3xl">
                {maxIF > 0 ? maxIF.toFixed(1) : '—'}
              </div>
              <div className="mt-1 text-xs text-slate-300">
                最高單篇期刊 Impact Factor
              </div>
            </div>
            <div>
              <div className="text-2xl font-bold text-white sm:text-3xl">
                {news.length}
              </div>
              <div className="mt-1 text-xs text-slate-300">
                近期師生得獎與榮譽
              </div>
            </div>
            <div>
              <div className="text-2xl font-bold text-white sm:text-3xl">
                {albums.length}
              </div>
              <div className="mt-1 text-xs text-slate-300">
                實驗室活動相簿紀錄
              </div>
            </div>
          </div>
        </div>
      </section>

      {loadError && (
        <div
          role="alert"
          className="mx-auto mt-6 max-w-6xl rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800"
        >
          {loadError}
        </div>
      )}

      {/* Research Section */}
      <section id="research" className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
        <div className="mb-10">
          <div className="text-xs font-semibold uppercase tracking-widest text-teal-700">
            Research Focus
          </div>
          <h2 className="font-serif-display mt-1 text-2xl font-semibold text-[#0F2942] sm:text-3xl">
            核心研究領域
          </h2>
        </div>

        <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
          {RESEARCH_PILLARS.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.titleEn}
                className="flex flex-col rounded-2xl border border-slate-200 bg-white p-6 shadow-xs transition hover:-translate-y-0.5 hover:shadow-md"
              >
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-teal-50 text-teal-700">
                  <Icon className="h-5 w-5" />
                </div>
                <h3 className="mt-4 text-base font-semibold text-[#0F2942]">
                  {item.titleZh}
                </h3>
                <p className="mt-0.5 text-xs font-medium text-slate-500">
                  {item.titleEn}
                </p>
                <p className="mt-3 flex-1 text-sm leading-relaxed text-slate-600">
                  {item.desc}
                </p>
                <div className="mt-4 flex flex-wrap gap-1.5">
                  {item.tags.map((t) => (
                    <span
                      key={t}
                      className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-medium text-slate-700"
                    >
                      {t}
                    </span>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Publications Section */}
      <section
        id="publications"
        className="border-y border-slate-200 bg-white py-16"
      >
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <div className="text-xs font-semibold uppercase tracking-widest text-teal-700">
                Publications · ORCID Synced
              </div>
              <h2 className="font-serif-display mt-1 text-2xl font-semibold text-[#0F2942] sm:text-3xl">
                期刊論文著作
              </h2>
            </div>
            <div className="text-xs text-slate-500">
              顯示 {filteredPublications.length} / {publications.length} 篇
            </div>
          </div>

          {/* Search & Filter Controls */}
          <div className="mt-6 flex flex-col gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-4">
            <div className="flex flex-wrap items-center gap-3">
              <div className="relative min-w-60 flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={pubSearch}
                  onChange={(e) => setPubSearch(e.target.value)}
                  placeholder="搜尋論文標題、作者、期刊名稱或 DOI..."
                  className="w-full rounded-xl border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm focus:border-teal-600 focus:outline-none"
                />
              </div>
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700">
                <input
                  type="checkbox"
                  checked={onlyCorresponding}
                  onChange={(e) => setOnlyCorresponding(e.target.checked)}
                />
                僅看通訊作者 (*)
              </label>
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700">
                <input
                  type="checkbox"
                  checked={onlyHighlight}
                  onChange={(e) => setOnlyHighlight(e.target.checked)}
                />
                精選高 IF（≥ 12）
              </label>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setSelectedYear('ALL')}
                className={`rounded-full px-3 py-1 text-xs font-medium transition ${
                  selectedYear === 'ALL'
                    ? 'bg-[#0F2942] text-white'
                    : 'bg-white text-slate-600 hover:bg-slate-200'
                }`}
              >
                全部年份
              </button>
              {years.map((y) => (
                <button
                  key={y}
                  type="button"
                  onClick={() => setSelectedYear(y)}
                  className={`rounded-full px-3 py-1 text-xs font-medium transition ${
                    Number(selectedYear) === Number(y)
                      ? 'bg-[#0F2942] text-white'
                      : 'bg-white text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {y}
                </button>
              ))}
            </div>
          </div>

          {/* Publication List */}
          {loading ? (
            <div className="py-12 text-center text-sm text-slate-500">
              正在載入論文清單...
            </div>
          ) : groupedPubs.length === 0 ? (
            <div className="py-12 text-center text-sm text-slate-500">
              查無符合條件的論文。
            </div>
          ) : (
            <div className="mt-8 space-y-10">
              {groupedPubs.map(([year, items]) => (
                <div key={year}>
                  <div className="mb-4 flex items-center gap-3">
                    <span className="font-serif-display text-2xl font-semibold text-[#0F2942]">
                      {year}
                    </span>
                    <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600">
                      {items.length} 篇
                    </span>
                    <div className="h-px flex-1 bg-slate-200" />
                  </div>

                  <ol className="space-y-3.5">
                    {items.map((p, index) => (
                      <li
                        key={p.id}
                        className="group rounded-2xl border border-slate-200 bg-slate-50/50 p-4 transition hover:border-teal-300 hover:bg-white sm:p-5"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="flex items-start gap-3">
                            <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#0F2942]/10 text-xs font-semibold text-[#0F2942]">
                              {index + 1}
                            </span>
                            <div>
                              <h3 className="text-sm font-semibold leading-snug text-slate-900 sm:text-base">
                                {p.title}
                              </h3>
                              <p className="mt-1.5 text-xs leading-relaxed text-slate-600 sm:text-sm">
                                {renderFormattedAuthors(p.authors)}
                              </p>
                              <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-slate-700">
                                <em className="font-medium text-[#0F2942]">
                                  {p.journal}
                                </em>
                                <span>{p.year}</span>
                                {p.volumeIssue && (
                                  <strong className="font-semibold">
                                    {p.volumeIssue}
                                  </strong>
                                )}
                                {p.pages && <span>{p.pages}</span>}
                                {p.impactFactor > 0 && (
                                  <span className="inline-flex items-center rounded-md bg-teal-50 px-2 py-0.5 font-semibold text-teal-800 ring-1 ring-teal-200">
                                    IF = {p.impactFactor}
                                  </span>
                                )}
                                {p.isCorresponding && (
                                  <span className="inline-flex items-center rounded-md bg-amber-50 px-2 py-0.5 font-medium text-amber-800 ring-1 ring-amber-200">
                                    Corresponding *
                                  </span>
                                )}
                                {p.isHighlight && (
                                  <span className="inline-flex items-center gap-0.5 rounded-md bg-indigo-50 px-2 py-0.5 font-medium text-indigo-800 ring-1 ring-indigo-200">
                                    <Sparkles className="h-3 w-3" />
                                    Highlight
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>

                          <div className="flex shrink-0 items-center gap-2 pl-9 sm:pl-0">
                            {p.doi && (
                              <a
                                href={`https://doi.org/${p.doi}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-teal-700 hover:bg-teal-50"
                              >
                                DOI
                                <ExternalLink className="h-3 w-3" />
                              </a>
                            )}
                            <button
                              type="button"
                              onClick={() => copyCitation(p)}
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-100"
                            >
                              {copiedId === p.id ? (
                                <>
                                  <Check className="h-3 w-3 text-emerald-600" />
                                  已複製
                                </>
                              ) : (
                                <>
                                  <Copy className="h-3 w-3" />
                                  引用
                                </>
                              )}
                            </button>
                          </div>
                        </div>
                      </li>
                    ))}
                  </ol>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Members Section */}
      <section id="members" className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <div className="text-xs font-semibold uppercase tracking-widest text-teal-700">
              People &amp; Alumni
            </div>
            <h2 className="font-serif-display mt-1 text-2xl font-semibold text-[#0F2942] sm:text-3xl">
              研究團隊與歷屆畢業生
            </h2>
          </div>

          <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1">
            <button
              type="button"
              onClick={() => setMemberView('Current')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-1.5 text-xs font-semibold transition ${
                memberView === 'Current'
                  ? 'bg-[#0F2942] text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Users className="h-3.5 w-3.5" />
              現任成員
            </button>
            <button
              type="button"
              onClick={() => setMemberView('Alumni')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-1.5 text-xs font-semibold transition ${
                memberView === 'Alumni'
                  ? 'bg-[#0F2942] text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <GraduationCap className="h-3.5 w-3.5" />
              歷屆畢業生（{alumniMembers.length}）
            </button>
          </div>
        </div>

        {/* PI Card */}
        {piMember && memberView === 'Current' && (
          <div className="mt-8 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs sm:p-8">
            <div className="flex flex-col gap-6 sm:flex-row sm:items-center">
              <div className="flex h-24 w-24 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-gradient-to-br from-[#0F2942] to-teal-700 text-2xl font-bold text-white shadow-sm">
                {piMember.photoUrl ? (
                  <img
                    src={piMember.photoUrl}
                    alt={piMember.nameEn}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  'HL'
                )}
              </div>
              <div className="flex-1">
                <div className="inline-flex items-center rounded-full bg-teal-50 px-3 py-0.5 text-xs font-semibold text-teal-800">
                  Principal Investigator · 實驗室主持人
                </div>
                <h3 className="mt-2 text-xl font-bold text-[#0F2942]">
                  {piMember.nameZh} 副教授{' '}
                  <span className="font-normal text-slate-600">
                    ({piMember.nameEn})
                  </span>
                </h3>
                <p className="mt-1 text-sm text-slate-600">
                  {piMember.destination ||
                    '國立中興大學 材料科學與工程學系 副教授'}
                </p>
                <p className="mt-3 text-sm leading-relaxed text-slate-700">
                  <strong>研究專長：</strong>
                  {piMember.researchTopic}
                </p>
                <div className="mt-3 flex flex-wrap items-center gap-4 text-xs text-slate-600">
                  <span className="inline-flex items-center gap-1">
                    <Mail className="h-3.5 w-3.5 text-teal-700" />
                    hengjui0109@dragon.nchu.edu.tw
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Phone className="h-3.5 w-3.5 text-teal-700" />
                    04-22840500 #801
                  </span>
                  {piMember.orcid && (
                    <a
                      href={`https://orcid.org/${piMember.orcid}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-medium text-teal-700 hover:underline"
                    >
                      ORCID: {piMember.orcid}
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Current Members Grid */}
        {memberView === 'Current' ? (
          currentMembersByRole.length > 0 ? (
            <div className="mt-8 space-y-8">
              {currentMembersByRole.map((group) => (
                <div key={group.role}>
                  <h3 className="mb-4 text-sm font-semibold uppercase tracking-wider text-slate-500">
                    {group.label}
                  </h3>
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    {group.items.map((m) => (
                      <div
                        key={m.id}
                        className="flex items-start gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs"
                      >
                        <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-slate-100 text-sm font-bold text-[#0F2942]">
                          {m.photoUrl ? (
                            <img
                              src={m.photoUrl}
                              alt={m.nameZh || m.nameEn}
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            (m.nameZh || m.nameEn || '?').slice(0, 2)
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="font-semibold text-slate-900">
                            {m.nameZh}
                            {m.nameEn && (
                              <span className="ml-1.5 text-xs font-normal text-slate-500">
                                {m.nameEn}
                              </span>
                            )}
                          </div>
                          {m.joinYear && (
                            <div className="mt-0.5 text-xs text-teal-700">
                              {m.joinYear} 年加入
                            </div>
                          )}
                          {m.researchTopic && (
                            <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                              {m.researchTopic}
                            </p>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="mt-6 rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center">
              <Users className="mx-auto h-8 w-8 text-slate-400" />
              <p className="mt-2 text-sm font-medium text-slate-700">
                研究團隊成員名錄已就緒
              </p>
              <p className="mt-1 text-xs text-slate-500">
                管理員可透過右上角「管理登入」直接新增研究生／專題生，或從 Google Sheet 匯入整批成員名單。
              </p>
            </div>
          )
        ) : alumniMembers.length > 0 ? (
          <div className="mt-8 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="px-5 py-3.5">畢業年份</th>
                    <th className="px-5 py-3.5">姓名</th>
                    <th className="px-5 py-3.5">學位／身分</th>
                    <th className="px-5 py-3.5">論文題目／研究主題</th>
                    <th className="px-5 py-3.5">畢業去向</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {alumniMembers.map((a) => (
                    <tr key={a.id} className="hover:bg-slate-50">
                      <td className="px-5 py-3.5 font-mono text-xs font-semibold text-amber-800">
                        {a.graduationYear || '—'}
                      </td>
                      <td className="px-5 py-3.5 font-medium text-slate-900">
                        {a.nameZh}{' '}
                        {a.nameEn && (
                          <span className="text-xs font-normal text-slate-500">
                            ({a.nameEn})
                          </span>
                        )}
                      </td>
                      <td className="px-5 py-3.5 text-xs text-slate-600">
                        {a.role}
                      </td>
                      <td className="px-5 py-3.5 text-xs text-slate-600">
                        {a.thesisTitle || a.researchTopic || '—'}
                      </td>
                      <td className="px-5 py-3.5 text-xs font-medium text-teal-800">
                        {a.destination || '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ) : (
          <div className="mt-6 rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center">
            <GraduationCap className="mx-auto h-8 w-8 text-slate-400" />
            <p className="mt-2 text-sm font-medium text-slate-700">
              尚無歷屆畢業生資料
            </p>
            <p className="mt-1 text-xs text-slate-500">
              學生畢業時，在管理後台點擊「設為已畢業」即可自動移至此區並記錄論文題目與去向。
            </p>
          </div>
        )}
      </section>

      {/* Gallery Section */}
      <section id="gallery" className="border-y border-slate-200 bg-white py-16">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <div className="text-xs font-semibold uppercase tracking-widest text-teal-700">
                Lab Life &amp; Gallery
              </div>
              <h2 className="font-serif-display mt-1 text-2xl font-semibold text-[#0F2942] sm:text-3xl">
                實驗室活動相簿
              </h2>
            </div>
            {settings.drivePhotosUrl && (
              <a
                href={settings.drivePhotosUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-700 hover:underline"
              >
                瀏覽全部活動照片資料夾
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            )}
          </div>

          <div className="mt-8 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {albums.map((album) => (
              <div
                key={album.id}
                className="group flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-slate-50 transition hover:border-teal-300 hover:shadow-md"
              >
                <div className="relative flex h-44 items-center justify-center overflow-hidden bg-gradient-to-br from-[#0F2942] via-slate-800 to-teal-900">
                  {album.coverUrl ? (
                    <img
                      src={album.coverUrl}
                      alt={album.title}
                      className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                    />
                  ) : (
                    <div className="flex flex-col items-center text-teal-200/80">
                      <Images className="h-9 w-9" />
                      <span className="mt-2 font-mono text-xs">{album.date}</span>
                    </div>
                  )}
                  <span className="absolute left-3 top-3 rounded-full bg-slate-950/70 px-2.5 py-0.5 font-mono text-[11px] font-medium text-white backdrop-blur-xs">
                    {album.date}
                  </span>
                </div>
                <div className="flex flex-1 flex-col p-5">
                  <h3 className="text-base font-semibold text-[#0F2942]">
                    {album.title}
                  </h3>
                  <p className="mt-1.5 flex-1 text-xs leading-relaxed text-slate-600">
                    {album.description}
                  </p>
                  {album.driveFolderUrl && (
                    <a
                      href={album.driveFolderUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold text-teal-700 hover:text-teal-900"
                    >
                      <FolderOpen className="h-3.5 w-3.5" />
                      開啟完整活動相簿
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* News Section */}
      <section id="news" className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
        <div className="mb-8 flex items-end justify-between">
          <div>
            <div className="text-xs font-semibold uppercase tracking-widest text-teal-700">
              Latest News &amp; Honors
            </div>
            <h2 className="font-serif-display mt-1 text-2xl font-semibold text-[#0F2942] sm:text-3xl">
              最新消息與獲獎榮譽
            </h2>
          </div>
        </div>

        <div className="space-y-3">
          {(showAllNews ? news : news.slice(0, 6)).map((item) => (
            <div
              key={item.id}
              className="flex flex-col gap-2 rounded-2xl border border-slate-200 bg-white px-5 py-4 shadow-xs sm:flex-row sm:items-center sm:gap-5"
            >
              <div className="flex shrink-0 items-center gap-2.5">
                <span className="font-mono text-xs font-semibold text-slate-500">
                  {item.date}
                </span>
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800 ring-1 ring-amber-200">
                  <Award className="h-3 w-3" />
                  {item.category}
                </span>
              </div>
              <p className="text-sm leading-relaxed text-slate-800">
                {item.title}
              </p>
            </div>
          ))}
        </div>

        {news.length > 6 && (
          <div className="mt-5 text-center">
            <button
              type="button"
              onClick={() => setShowAllNews(!showAllNews)}
              className="rounded-xl border border-slate-300 bg-white px-5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              {showAllNews ? '收合部分消息' : `檢視全部 ${news.length} 則消息`}
            </button>
          </div>
        )}
      </section>

      {/* Footer / Contact */}
      <footer
        id="contact"
        className="border-t border-slate-200 bg-[#0B1F33] text-slate-200"
      >
        <div className="mx-auto grid max-w-6xl grid-cols-1 gap-8 px-4 py-14 sm:px-6 md:grid-cols-2">
          <div>
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-teal-500/20 text-teal-300">
                <Atom className="h-5 w-5" />
              </div>
              <div>
                <div className="text-base font-bold text-white">AIMES Lab</div>
                <div className="text-xs text-slate-400">
                  先進智慧能源永續材料實驗室
                </div>
              </div>
            </div>
            <p className="mt-4 max-w-md text-xs leading-relaxed text-slate-300">
              歡迎對功能性陶瓷、高熵電催化材料、低維度過渡金屬硫化物及同步輻射結構分析有興趣的大學部專題生、碩博士生與研究人員加入我們！
            </p>
          </div>

          <div className="space-y-2.5 text-sm">
            <h3 className="text-xs font-semibold uppercase tracking-widest text-teal-300">
              Contact Information
            </h3>
            <p className="flex items-start gap-2.5 text-xs text-slate-300">
              <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-teal-400" />
              <span>
                402206 台中市南區興大路145號 國立中興大學 化工暨材料大樓 M801 室
                <br />
                Room M801, Chemical &amp; Materials Engineering Building, National Chung Hsing University, Taichung 402, Taiwan
              </span>
            </p>
            <p className="flex items-center gap-2.5 text-xs text-slate-300">
              <Phone className="h-4 w-4 shrink-0 text-teal-400" />
              <span>+886-4-22840500 #801</span>
            </p>
            <p className="flex items-center gap-2.5 text-xs text-slate-300">
              <Mail className="h-4 w-4 shrink-0 text-teal-400" />
              <a
                href="mailto:hengjui0109@dragon.nchu.edu.tw"
                className="hover:text-white hover:underline"
              >
                hengjui0109@dragon.nchu.edu.tw
              </a>
            </p>
          </div>
        </div>
        <div className="border-t border-white/10 py-4 text-center text-xs text-slate-400">
          © {new Date().getFullYear()} AIMES Lab · Department of Materials Science and Engineering, National Chung Hsing University.
        </div>
      </footer>

      {/* Admin Drawer */}
      <AdminDrawer
        open={adminOpen}
        onClose={() => setAdminOpen(false)}
        user={user}
        siteData={siteData}
        onRefresh={fetchSiteData}
      />
    </div>
  );
}
