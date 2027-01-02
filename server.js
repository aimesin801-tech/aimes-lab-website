import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const firebaseConfig = JSON.parse(
  fs.readFileSync(path.join(__dirname, 'firebase-applet-config.json'), 'utf8')
);
const seedData = JSON.parse(
  fs.readFileSync(path.join(__dirname, 'seed-data.json'), 'utf8')
);

const PROJECT_ID = firebaseConfig.projectId;
const DATABASE_ID = firebaseConfig.firestoreDatabaseId;
const ADMIN_EMAIL = 'abura15@gmail.com';
const DEFAULT_ORCID = '0000-0002-0745-9370';
const PUBLIC_DIR = path.join(__dirname, 'public');
const FIRESTORE_BASE = `https://firestore.googleapis.com/v1/projects/${PROJECT_ID}/databases/${DATABASE_ID}/documents`;
const CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
};

// --- Authenticated Google Cloud Access Token (Cloud Run Metadata Server) ---
let cachedToken = null;
let tokenExpiresAt = 0;

async function getAccessToken() {
  const now = Date.now();
  if (cachedToken && now < tokenExpiresAt - 60_000) {
    return cachedToken;
  }
  const res = await fetch(
    'http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/token',
    {
      headers: { 'Metadata-Flavor': 'Google' },
      signal: AbortSignal.timeout(5000),
    }
  );
  if (!res.ok) {
    throw new Error(`Metadata token request failed: HTTP ${res.status}`);
  }
  const data = await res.json();
  cachedToken = data.access_token;
  tokenExpiresAt = now + (data.expires_in || 3000) * 1000;
  return cachedToken;
}

// --- Firestore REST Value Converters ---
function toFirestoreValue(val) {
  if (val === null || val === undefined) return { nullValue: null };
  if (typeof val === 'boolean') return { booleanValue: val };
  if (typeof val === 'number') {
    if (Number.isInteger(val)) return { integerValue: String(val) };
    return { doubleValue: val };
  }
  if (typeof val === 'string') return { stringValue: val };
  if (Array.isArray(val)) {
    return { arrayValue: { values: val.map(toFirestoreValue) } };
  }
  if (typeof val === 'object') {
    const fields = {};
    for (const [k, v] of Object.entries(val)) {
      fields[k] = toFirestoreValue(v);
    }
    return { mapValue: { fields } };
  }
  return { stringValue: String(val) };
}

function toFirestoreFields(obj) {
  const fields = {};
  for (const [k, v] of Object.entries(obj)) {
    fields[k] = toFirestoreValue(v);
  }
  return fields;
}

function fromFirestoreValue(v) {
  if (!v || typeof v !== 'object') return null;
  if ('stringValue' in v) return v.stringValue;
  if ('booleanValue' in v) return v.booleanValue;
  if ('integerValue' in v) return Number(v.integerValue);
  if ('doubleValue' in v) return Number(v.doubleValue);
  if ('nullValue' in v) return null;
  if ('timestampValue' in v) return v.timestampValue;
  if ('arrayValue' in v) {
    return (v.arrayValue.values || []).map(fromFirestoreValue);
  }
  if ('mapValue' in v) {
    const out = {};
    for (const [k, fv] of Object.entries(v.mapValue.fields || {})) {
      out[k] = fromFirestoreValue(fv);
    }
    return out;
  }
  return null;
}

function docFromFirestore(docObj) {
  const parts = String(docObj.name || '').split('/');
  const id = parts[parts.length - 1];
  const data = {};
  for (const [k, fv] of Object.entries(docObj.fields || {})) {
    data[k] = fromFirestoreValue(fv);
  }
  return { id, ...data };
}

async function fsRequest(subpath, options = {}) {
  const token = await getAccessToken();
  const url = subpath.startsWith('http')
    ? subpath
    : `${FIRESTORE_BASE}${subpath}`;
  const res = await fetch(url, {
    ...options,
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
    signal: AbortSignal.timeout(15000),
  });
  return res;
}

async function listCollection(colName) {
  const items = [];
  let pageToken = '';
  do {
    const qs = pageToken
      ? `?pageSize=300&pageToken=${encodeURIComponent(pageToken)}`
      : '?pageSize=300';
    const res = await fsRequest(`/${colName}${qs}`);
    if (res.status === 404) break;
    if (!res.ok) {
      const txt = await res.text();
      throw new Error(`Firestore list ${colName} failed (${res.status}): ${txt}`);
    }
    const json = await res.json();
    for (const d of json.documents || []) {
      items.push(docFromFirestore(d));
    }
    pageToken = json.nextPageToken || '';
  } while (pageToken);
  return items;
}

async function getDoc(colName, docId) {
  const res = await fsRequest(`/${colName}/${encodeURIComponent(docId)}`);
  if (res.status === 404) return null;
  if (!res.ok) {
    const txt = await res.text();
    throw new Error(`Firestore get ${colName}/${docId} failed (${res.status}): ${txt}`);
  }
  return docFromFirestore(await res.json());
}

async function setDoc(colName, docId, data) {
  const res = await fsRequest(`/${colName}/${encodeURIComponent(docId)}`, {
    method: 'PATCH',
    body: JSON.stringify({ fields: toFirestoreFields(data) }),
  });
  if (!res.ok) {
    const txt = await res.text();
    throw new Error(`Firestore set ${colName}/${docId} failed (${res.status}): ${txt}`);
  }
  return docFromFirestore(await res.json());
}

async function addDoc(colName, data) {
  const res = await fsRequest(`/${colName}`, {
    method: 'POST',
    body: JSON.stringify({ fields: toFirestoreFields(data) }),
  });
  if (!res.ok) {
    const txt = await res.text();
    throw new Error(`Firestore add ${colName} failed (${res.status}): ${txt}`);
  }
  return docFromFirestore(await res.json());
}

async function patchDocFields(colName, docId, fieldsObj) {
  const maskParams = Object.keys(fieldsObj)
    .map((k) => `updateMask.fieldPaths=${encodeURIComponent(k)}`)
    .join('&');
  const res = await fsRequest(
    `/${colName}/${encodeURIComponent(docId)}?${maskParams}`,
    {
      method: 'PATCH',
      body: JSON.stringify({ fields: toFirestoreFields(fieldsObj) }),
    }
  );
  if (!res.ok) {
    const txt = await res.text();
    throw new Error(`Firestore patch ${colName}/${docId} failed (${res.status}): ${txt}`);
  }
  return docFromFirestore(await res.json());
}

// --- Auto-seed Firestore once on first boot if empty ---
let seedPromise = null;

async function ensureSeeded() {
  if (seedPromise) return seedPromise;
  seedPromise = (async () => {
    const existing = await getDoc('lab_settings', 'main');
    if (!existing) {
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
        for (const item of items) {
          const { id, ...docData } = item;
          await setDoc(colName, id, docData);
        }
      }
      return;
    }

    // Idempotent backfill for previously seeded albums lacking cover/preview photos
    const existingAlbums = await listCollection('albums');
    const byId = new Map(existingAlbums.map((a) => [a.id, a]));
    for (const seedAlbum of seedData.albums || []) {
      const cur = byId.get(seedAlbum.id);
      if (
        cur &&
        !cur.coverUrl &&
        seedAlbum.coverUrl &&
        Array.isArray(seedAlbum.photos) &&
        seedAlbum.photos.length > 0
      ) {
        await patchDocFields('albums', seedAlbum.id, {
          coverUrl: seedAlbum.coverUrl,
          photos: seedAlbum.photos,
          updatedAt: new Date().toISOString(),
        });
      }
    }
  })().catch((err) => {
    seedPromise = null;
    throw err;
  });
  return seedPromise;
}

// --- Cryptographic Firebase ID Token Verification (RS256 against Google X.509 Certs) ---
let cachedCerts = null;
let certsExpiresAt = 0;

async function getGooglePublicCerts() {
  const now = Date.now();
  if (cachedCerts && now < certsExpiresAt) return cachedCerts;
  const res = await fetch(CERTS_URL, { signal: AbortSignal.timeout(8000) });
  if (!res.ok) throw new Error(`Failed to fetch Firebase certs: HTTP ${res.status}`);
  const cc = res.headers.get('cache-control') || '';
  const m = cc.match(/max-age=(\d+)/);
  const maxAgeMs = m ? Number(m[1]) * 1000 : 3600_000;
  cachedCerts = await res.json();
  certsExpiresAt = now + maxAgeMs;
  return cachedCerts;
}

function base64UrlDecode(str) {
  const pad = '='.repeat((4 - (str.length % 4)) % 4);
  return Buffer.from(str.replace(/-/g, '+').replace(/_/g, '/') + pad, 'base64');
}

async function verifyFirebaseIdToken(idToken) {
  const parts = String(idToken || '').split('.');
  if (parts.length !== 3) throw new Error('Malformed JWT');
  const [headerB64, payloadB64, sigB64] = parts;
  const header = JSON.parse(base64UrlDecode(headerB64).toString('utf8'));
  const payload = JSON.parse(base64UrlDecode(payloadB64).toString('utf8'));

  if (header.alg !== 'RS256' || !header.kid) {
    throw new Error('Invalid token algorithm or key ID');
  }
  const certs = await getGooglePublicCerts();
  const certPem = certs[header.kid];
  if (!certPem) {
    throw new Error('Unknown signing key ID');
  }
  const verifier = crypto.createVerify('RSA-SHA256');
  verifier.update(`${headerB64}.${payloadB64}`);
  verifier.end();
  const valid = verifier.verify(certPem, base64UrlDecode(sigB64));
  if (!valid) {
    throw new Error('Invalid token signature');
  }

  const nowSec = Math.floor(Date.now() / 1000);
  if (payload.aud !== PROJECT_ID) throw new Error('Invalid audience');
  if (payload.iss !== `https://securetoken.google.com/${PROJECT_ID}`) {
    throw new Error('Invalid issuer');
  }
  if (!payload.sub || typeof payload.sub !== 'string') {
    throw new Error('Missing subject');
  }
  if (typeof payload.exp !== 'number' || payload.exp <= nowSec) {
    throw new Error('Token expired');
  }
  if (typeof payload.iat !== 'number' || payload.iat > nowSec + 300) {
    throw new Error('Token issued in the future');
  }
  return {
    uid: payload.sub,
    email: payload.email || '',
    email_verified: Boolean(payload.email_verified),
  };
}

async function requireAdmin(req) {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) {
    const err = new Error('請先登入管理員帳號');
    err.status = 401;
    throw err;
  }
  const decoded = await verifyFirebaseIdToken(authHeader.slice(7).trim()).catch((e) => {
    const err = new Error(`登入憑證驗證失敗：${e.message}`);
    err.status = 401;
    throw err;
  });
  if (!decoded.email_verified || decoded.email !== ADMIN_EMAIL) {
    const err = new Error('此帳號無管理員權限');
    err.status = 403;
    throw err;
  }
  return decoded;
}

// --- ORCID + Crossref Sync Helpers ---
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

function lookupImpactFactor(journalName, jifMap) {
  const key = normalizeText(journalName);
  if (!key) return 0;
  if (jifMap.has(key)) return jifMap.get(key);
  for (const [k, val] of jifMap.entries()) {
    if (k.includes(key) || key.includes(k)) return val;
  }
  return 0;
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

// --- HTTP Utilities ---
function sendJson(res, status, data) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

async function readJsonBody(req) {
  const chunks = [];
  let total = 0;
  for await (const chunk of req) {
    total += chunk.length;
    if (total > 1024 * 1024) throw new Error('Request payload too large');
    chunks.push(chunk);
  }
  if (!chunks.length) return {};
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}

function serveStaticFile(res, filePath) {
  const ext = path.extname(filePath).toLowerCase();
  const mime = MIME_TYPES[ext] || 'application/octet-stream';
  fs.readFile(filePath, (err, buf) => {
    if (err) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not found');
      return;
    }
    res.writeHead(200, {
      'Content-Type': mime,
      'Cache-Control': ext === '.html' ? 'no-cache' : 'public, max-age=300',
    });
    res.end(buf);
  });
}

// --- HTTP Server ---
const server = http.createServer(async (req, res) => {
  try {
    const urlObj = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
    const pathname = urlObj.pathname;

    if (req.method === 'GET' && pathname === '/api/health') {
      return sendJson(res, 200, { ok: true });
    }

    if (req.method === 'GET' && pathname === '/firebase-applet-config.json') {
      return sendJson(res, 200, firebaseConfig);
    }

    if (req.method === 'GET' && pathname === '/api/public/site-data') {
      await ensureSeeded();
      const [membersRaw, pubsRaw, jifRaw, newsRaw, albumsRaw, settingsDoc] =
        await Promise.all([
          listCollection('members'),
          listCollection('publications'),
          listCollection('journal_ifs'),
          listCollection('news'),
          listCollection('albums'),
          getDoc('lab_settings', 'main'),
        ]);

      const stripPrivate = (item) => {
        const { ownerId: _o, ...pub } = item;
        return pub;
      };

      const members = membersRaw
        .map(stripPrivate)
        .sort((a, b) => (a.displayOrder ?? 999) - (b.displayOrder ?? 999));

      const publications = pubsRaw
        .map(stripPrivate)
        .sort((a, b) => (b.year - a.year) || ((b.impactFactor || 0) - (a.impactFactor || 0)));

      const journalIfs = jifRaw
        .map(stripPrivate)
        .sort((a, b) => (b.impactFactor || 0) - (a.impactFactor || 0));

      const news = newsRaw
        .map(stripPrivate)
        .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));

      const albums = albumsRaw
        .map(stripPrivate)
        .filter((a) => a.visible !== false)
        .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));

      const settings = {
        orcidId: settingsDoc?.orcidId || DEFAULT_ORCID,
        drivePhotosUrl:
          settingsDoc?.drivePhotosUrl ||
          'https://drive.google.com/drive/folders/1hMrJGOSbR9CZ7dI29xQzvFItBbOV0I-c',
      };

      return sendJson(res, 200, {
        members,
        publications,
        journalIfs,
        news,
        albums,
        settings,
      });
    }

    if (req.method === 'POST' && pathname === '/api/admin/sync-orcid') {
      const user = await requireAdmin(req);
      await ensureSeeded();
      const body = await readJsonBody(req);
      const settingsDoc = await getDoc('lab_settings', 'main');
      const orcidId = String(body.orcidId || settingsDoc?.orcidId || DEFAULT_ORCID).trim();

      if (!/^\d{4}-\d{4}-\d{4}-\d{3}[\dX]$/.test(orcidId)) {
        return sendJson(res, 400, { error: 'ORCID 格式錯誤，應為 0000-0000-0000-0000' });
      }

      const orcidRes = await fetch(`https://pub.orcid.org/v3.0/${orcidId}/works`, {
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(15000),
      });
      if (!orcidRes.ok) {
        return sendJson(res, 502, {
          error: `無法連線 ORCID API（HTTP ${orcidRes.status}）`,
        });
      }
      const orcidJson = await orcidRes.json();
      const groups = Array.isArray(orcidJson?.group) ? orcidJson.group : [];

      const [existingPubs, jifList] = await Promise.all([
        listCollection('publications'),
        listCollection('journal_ifs'),
      ]);

      const existingDois = new Set();
      const existingTitleDocMap = new Map();
      for (const p of existingPubs) {
        const nd = normalizeDoi(p.doi);
        const nt = normalizeText(p.title);
        if (nd) existingDois.add(nd);
        if (nt) existingTitleDocMap.set(nt, p);
      }

      const jifMap = new Map();
      for (const j of jifList) {
        jifMap.set(normalizeText(j.journalName), Number(j.impactFactor || 0));
      }

      const now = new Date().toISOString();
      let addedCount = 0;
      let enrichedCount = 0;
      let skippedCount = 0;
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

        if (existingTitleDocMap.has(normTitle)) {
          const existing = existingTitleDocMap.get(normTitle);
          if (doi && !existing.doi) {
            await patchDocFields('publications', existing.id, {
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
        await addDoc('publications', {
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
          url: doi
            ? `https://doi.org/${doi}`
            : (summary?.url?.value || '').slice(0, 1024),
          source: 'orcid',
          ownerId: user.uid,
          createdAt: now,
          updatedAt: now,
        });

        if (doi) existingDois.add(doi);
        addedCount += 1;
      }

      const summaryText = `已從 ORCID (${orcidId}) 掃描 ${groups.length} 筆著作：新增 ${addedCount} 篇、補齊 DOI ${enrichedCount} 篇、略過既有 ${skippedCount} 篇`;
      await patchDocFields('lab_settings', 'main', {
        orcidId,
        lastOrcidSyncAt: now,
        lastSyncSummary: summaryText,
        updatedAt: now,
      });

      return sendJson(res, 200, {
        orcidId,
        totalOrcidWorks: groups.length,
        addedCount,
        enrichedCount,
        skippedCount,
        lastOrcidSyncAt: now,
        summary: summaryText,
      });
    }

    if (req.method === 'POST' && pathname === '/api/admin/recalculate-ifs') {
      await requireAdmin(req);
      await ensureSeeded();
      const [pubs, jifList] = await Promise.all([
        listCollection('publications'),
        listCollection('journal_ifs'),
      ]);
      const jifMap = new Map();
      for (const j of jifList) {
        jifMap.set(normalizeText(j.journalName), Number(j.impactFactor || 0));
      }
      const now = new Date().toISOString();
      let updatedCount = 0;
      for (const p of pubs) {
        const matched = lookupImpactFactor(p.journal, jifMap);
        if (matched > 0 && matched !== Number(p.impactFactor || 0)) {
          await patchDocFields('publications', p.id, {
            impactFactor: matched,
            updatedAt: now,
          });
          updatedCount += 1;
        }
      }
      return sendJson(res, 200, { updatedCount });
    }

    // Static files from ./public
    const safeRel = path.normalize(pathname).replace(/^(\.\.[/\\])+/, '');
    let targetPath = path.join(PUBLIC_DIR, safeRel === '/' ? 'index.html' : safeRel);
    if (!targetPath.startsWith(PUBLIC_DIR) || !fs.existsSync(targetPath) || fs.statSync(targetPath).isDirectory()) {
      targetPath = path.join(PUBLIC_DIR, 'index.html');
    }
    return serveStaticFile(res, targetPath);
  } catch (err) {
    console.error('Request error:', err);
    const status = err.status || 500;
    return sendJson(res, status, { error: err.message || '伺服器發生錯誤' });
  }
});

const port = Number(process.env.PORT || 8080);
const host = process.env.K_SERVICE ? '0.0.0.0' : '127.0.0.1';

server.listen(port, host, () => {
  console.log(`AIMES Lab server listening at http://localhost:${port}`);
});
