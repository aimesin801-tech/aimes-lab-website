import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import admin from 'firebase-admin';
import { getFirestore } from 'firebase-admin/firestore';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const firebaseConfig = JSON.parse(
  fs.readFileSync(path.join(__dirname, 'firebase-applet-config.json'), 'utf8')
);
const seedData = JSON.parse(
  fs.readFileSync(path.join(__dirname, 'seed-data.json'), 'utf8')
);

const ADMIN_EMAIL = 'abura15@gmail.com';
const DEFAULT_ORCID = '0000-0002-0745-9370';

const adminApp = admin.apps.length
  ? admin.app()
  : admin.initializeApp({ projectId: firebaseConfig.projectId });
const db = getFirestore(adminApp, firebaseConfig.firestoreDatabaseId);

let seedPromise = null;

async function ensureSeeded() {
  if (seedPromise) return seedPromise;
  seedPromise = (async () => {
    const settingsRef = db.collection('lab_settings').doc('main');
    const existing = await settingsRef.get();
    if (existing.exists) return;

    const collections = [
      'members',
      'journal_ifs',
      'publications',
      'news',
      'albums',
      'lab_settings',
    ];
    for (const colName of collections) {
      const items = seedData[colName] || [];
      const batch = db.batch();
      for (const item of items) {
        const { id, ...docData } = item;
        const ref = db.collection(colName).doc(id);
        batch.set(ref, docData, { merge: true });
      }
      await batch.commit();
    }
  })().catch((err) => {
    seedPromise = null;
    throw err;
  });
  return seedPromise;
}

function normalizeText(str) {
  return String(str || '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

function normalizeDoi(doi) {
  return String(doi || '')
    .trim()
    .replace(/^https?:\/\/(dx\.)?doi\.org\//i, '')
    .toLowerCase();
}

async function verifyAdmin(req, res, next) {
  try {
    const authHeader = req.headers.authorization || '';
    if (!authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ error: 'Authentication required' });
    }
    const idToken = authHeader.slice(7).trim();
    const decoded = await admin.auth().verifyIdToken(idToken);
    if (!decoded.email_verified || decoded.email !== ADMIN_EMAIL) {
      return res.status(403).json({ error: 'Admin privileges required' });
    }
    req.user = decoded;
    return next();
  } catch (err) {
    console.error('Auth verification error:', err.message);
    return res.status(401).json({ error: 'Invalid or expired sign-in token' });
  }
}

async function fetchCrossrefMetadata(doi) {
  try {
    const res = await fetch(
      `https://api.crossref.org/works/${encodeURIComponent(doi)}`,
      {
        headers: {
          Accept: 'application/json',
          'User-Agent': 'AIMES-Lab-Website/1.0 (mailto:hengjui0109@dragon.nchu.edu.tw)',
        },
        signal: AbortSignal.timeout(8000),
      }
    );
    if (!res.ok) return null;
    const json = await res.json();
    const msg = json?.message;
    if (!msg) return null;
    const authors = Array.isArray(msg.author)
      ? msg.author
          .map((a) => [a.given, a.family].filter(Boolean).join(' ').trim())
          .filter(Boolean)
          .join(', ')
      : '';
    const journal =
      (Array.isArray(msg['container-title']) && msg['container-title'][0]) || '';
    const volume = msg.volume || '';
    const issue = msg.issue || '';
    const volumeIssue = volume && issue ? `${volume}(${issue})` : volume || '';
    const pages = msg.page || msg['article-number'] || '';
    const yearParts =
      msg.published?.['date-parts']?.[0] ||
      msg['published-print']?.['date-parts']?.[0] ||
      msg['published-online']?.['date-parts']?.[0] ||
      msg.issued?.['date-parts']?.[0];
    const year = yearParts?.[0] ? Number(yearParts[0]) : null;
    return { authors, journal, volumeIssue, pages, year };
  } catch {
    return null;
  }
}

function lookupImpactFactor(journalName, jifMap) {
  const key = normalizeText(journalName);
  if (!key) return 0;
  if (jifMap.has(key)) return jifMap.get(key);
  for (const [k, val] of jifMap.entries()) {
    if (k.includes(key) || key.includes(k)) return val;
  }
  return 0;
}

const app = express();
app.use(express.json({ limit: '1mb' }));

app.get('/api/health', (_req, res) => {
  res.json({ ok: true });
});

app.get('/api/public/site-data', async (_req, res) => {
  try {
    await ensureSeeded();
    const [membersSnap, pubsSnap, jifSnap, newsSnap, albumsSnap, settingsSnap] =
      await Promise.all([
        db.collection('members').get(),
        db.collection('publications').get(),
        db.collection('journal_ifs').get(),
        db.collection('news').get(),
        db.collection('albums').get(),
        db.collection('lab_settings').doc('main').get(),
      ]);

    const stripPrivate = (d) => {
      const { ownerId: _ownerId, ...pub } = d.data();
      return { id: d.id, ...pub };
    };

    const members = membersSnap.docs
      .map(stripPrivate)
      .sort((a, b) => (a.displayOrder ?? 999) - (b.displayOrder ?? 999));

    const publications = pubsSnap.docs
      .map(stripPrivate)
      .sort((a, b) => (b.year - a.year) || ((b.impactFactor || 0) - (a.impactFactor || 0)));

    const journalIfs = jifSnap.docs
      .map(stripPrivate)
      .sort((a, b) => (b.impactFactor || 0) - (a.impactFactor || 0));

    const news = newsSnap.docs
      .map(stripPrivate)
      .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));

    const albums = albumsSnap.docs
      .map(stripPrivate)
      .filter((a) => a.visible !== false)
      .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));

    const rawSettings = settingsSnap.exists ? settingsSnap.data() : {};
    const settings = {
      orcidId: rawSettings.orcidId || DEFAULT_ORCID,
      drivePhotosUrl:
        rawSettings.drivePhotosUrl ||
        'https://drive.google.com/drive/folders/1hMrJGOSbR9CZ7dI29xQzvFItBbOV0I-c',
    };

    res.json({
      members,
      publications,
      journalIfs,
      news,
      albums,
      settings,
    });
  } catch (err) {
    console.error('Error loading public site data:', err);
    res.status(500).json({ error: '無法載入實驗室資料，請稍後再試' });
  }
});

app.post('/api/admin/sync-orcid', verifyAdmin, async (req, res) => {
  try {
    await ensureSeeded();
    const settingsRef = db.collection('lab_settings').doc('main');
    const settingsSnap = await settingsRef.get();
    const savedOrcid = settingsSnap.exists ? settingsSnap.data().orcidId : DEFAULT_ORCID;
    const orcidId = String(req.body?.orcidId || savedOrcid || DEFAULT_ORCID).trim();

    if (!/^\d{4}-\d{4}-\d{4}-\d{3}[\dX]$/.test(orcidId)) {
      return res.status(400).json({ error: 'ORCID 格式錯誤，應為 0000-0000-0000-0000' });
    }

    const orcidRes = await fetch(`https://pub.orcid.org/v3.0/${orcidId}/works`, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(15000),
    });
    if (!orcidRes.ok) {
      return res
        .status(502)
        .json({ error: `無法連線 ORCID API（HTTP ${orcidRes.status}）` });
    }
    const orcidJson = await orcidRes.json();
    const groups = Array.isArray(orcidJson?.group) ? orcidJson.group : [];

    const [pubsSnap, jifSnap] = await Promise.all([
      db.collection('publications').get(),
      db.collection('journal_ifs').get(),
    ]);

    const existingDois = new Set();
    const existingTitles = new Set();
    const existingTitleDocMap = new Map();

    for (const d of pubsSnap.docs) {
      const data = d.data();
      const nd = normalizeDoi(data.doi);
      const nt = normalizeText(data.title);
      if (nd) existingDois.add(nd);
      if (nt) {
        existingTitles.add(nt);
        existingTitleDocMap.set(nt, { id: d.id, data });
      }
    }

    const jifMap = new Map();
    for (const d of jifSnap.docs) {
      const data = d.data();
      jifMap.set(normalizeText(data.journalName), Number(data.impactFactor || 0));
    }

    const now = new Date().toISOString();
    let addedCount = 0;
    let enrichedCount = 0;
    let skippedCount = 0;
    const addedPapers = [];
    const maxNewPerRun = 30;

    for (const group of groups) {
      const summary = group?.['work-summary']?.[0];
      if (!summary) continue;

      const title = summary?.title?.title?.value?.trim() || '';
      if (!title) continue;

      const extIds = summary?.['external-ids']?.['external-id'] || [];
      const doiObj = extIds.find(
        (e) => String(e['external-id-type'] || '').toLowerCase() === 'doi'
      );
      const doi = normalizeDoi(doiObj?.['external-id-value'] || '');
      const normTitle = normalizeText(title);

      // If paper already exists by title but lacked DOI, backfill its DOI cleanly
      if (existingTitleDocMap.has(normTitle)) {
        const existing = existingTitleDocMap.get(normTitle);
        if (doi && !existing.data.doi) {
          await db.collection('publications').doc(existing.id).update({
            doi,
            url: `https://doi.org/${doi}`,
            updatedAt: now,
          });
          enrichedCount += 1;
        } else {
          skippedCount += 1;
        }
        continue;
      }

      if (doi && existingDois.has(doi)) {
        skippedCount += 1;
        continue;
      }

      if (addedCount >= maxNewPerRun) {
        skippedCount += 1;
        continue;
      }

      const yearVal = Number(summary?.['publication-date']?.year?.value || 0);
      let journal = summary?.['journal-title']?.value?.trim() || '';
      let authors = 'Heng-Jui Liu et al.';
      let volumeIssue = '';
      let pages = '';
      let year = yearVal || new Date().getFullYear();

      if (doi) {
        const cr = await fetchCrossrefMetadata(doi);
        if (cr) {
          if (cr.authors) authors = cr.authors;
          if (cr.journal) journal = cr.journal;
          if (cr.volumeIssue) volumeIssue = cr.volumeIssue;
          if (cr.pages) pages = cr.pages;
          if (cr.year && !yearVal) year = cr.year;
        }
      }

      const impactFactor = lookupImpactFactor(journal, jifMap);
      const safeJournal = (journal || 'Preprint / Unlisted Journal').slice(0, 200);
      const docData = {
        year,
        title: title.slice(0, 500),
        authors: authors.slice(0, 1500),
        journal: safeJournal,
        volumeIssue: volumeIssue.slice(0, 60),
        pages: pages.slice(0, 60),
        impactFactor,
        isCorresponding: false,
        isHighlight: impactFactor >= 12,
        doi: doi.slice(0, 200),
        url: doi ? `https://doi.org/${doi}` : (summary?.url?.value || '').slice(0, 1024),
        source: 'orcid',
        ownerId: req.user.uid,
        createdAt: now,
        updatedAt: now,
      };

      const docRef = await db.collection('publications').add(docData);
      if (doi) existingDois.add(doi);
      existingTitles.add(normTitle);
      addedCount += 1;
      addedPapers.push({ id: docRef.id, title: docData.title, year: docData.year, journal: docData.journal });
    }

    const summaryText = `已從 ORCID (${orcidId}) 掃描 ${groups.length} 筆著作：新增 ${addedCount} 篇、補齊 DOI ${enrichedCount} 篇、略過既有 ${skippedCount} 篇`;
    await settingsRef.set(
      {
        orcidId,
        lastOrcidSyncAt: now,
        lastSyncSummary: summaryText,
        updatedAt: now,
      },
      { merge: true }
    );

    res.json({
      orcidId,
      totalOrcidWorks: groups.length,
      addedCount,
      enrichedCount,
      skippedCount,
      addedPapers,
      lastOrcidSyncAt: now,
      summary: summaryText,
    });
  } catch (err) {
    console.error('ORCID sync failed:', err);
    res.status(500).json({ error: `ORCID 同步失敗：${err.message}` });
  }
});

app.post('/api/admin/recalculate-ifs', verifyAdmin, async (_req, res) => {
  try {
    await ensureSeeded();
    const [pubsSnap, jifSnap] = await Promise.all([
      db.collection('publications').get(),
      db.collection('journal_ifs').get(),
    ]);
    const jifMap = new Map();
    for (const d of jifSnap.docs) {
      const data = d.data();
      jifMap.set(normalizeText(data.journalName), Number(data.impactFactor || 0));
    }

    const now = new Date().toISOString();
    const batch = db.batch();
    let updatedCount = 0;
    for (const d of pubsSnap.docs) {
      const data = d.data();
      const matched = lookupImpactFactor(data.journal, jifMap);
      if (matched > 0 && matched !== Number(data.impactFactor || 0)) {
        batch.update(d.ref, { impactFactor: matched, updatedAt: now });
        updatedCount += 1;
      }
    }
    if (updatedCount > 0) {
      await batch.commit();
    }
    res.json({ updatedCount });
  } catch (err) {
    console.error('Recalculate IFs error:', err);
    res.status(500).json({ error: '重新計算 IF 失敗' });
  }
});

const distDir = path.join(__dirname, 'dist');
if (fs.existsSync(distDir)) {
  app.use(express.static(distDir));
  app.get('*', (_req, res) => {
    res.sendFile(path.join(distDir, 'index.html'));
  });
}

const port = Number(process.env.PORT || 8080);
const host = process.env.K_SERVICE ? '0.0.0.0' : '127.0.0.1';

app.listen(port, host, () => {
  console.log(`AIMES Lab server listening at http://localhost:${port}`);
});
