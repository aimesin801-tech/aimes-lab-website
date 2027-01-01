#!/usr/bin/env node
/**
 * Standalone ORCID + Crossref publication fetcher for AIMES Lab.
 * Can be run locally or via GitHub Actions to export publications JSON/CSV.
 * Usage: ORCID_ID=0000-0002-0745-9370 node scripts/sync-orcid.mjs
 */
import fs from 'node:fs';
import path from 'node:path';

const ORCID_ID = process.env.ORCID_ID || '0000-0002-0745-9370';

async function main() {
  const res = await fetch(`https://pub.orcid.org/v3.0/${ORCID_ID}/works`, {
    headers: { Accept: 'application/json' },
  });
  if (!res.ok) {
    throw new Error(`ORCID API error: HTTP ${res.status}`);
  }
  const data = await res.json();
  const groups = data.group || [];
  const works = groups.map((g) => {
    const s = g['work-summary']?.[0] || {};
    const ext = s['external-ids']?.['external-id'] || [];
    const doi =
      ext.find((e) => String(e['external-id-type']).toLowerCase() === 'doi')?.[
        'external-id-value'
      ] || '';
    return {
      year: Number(s['publication-date']?.year?.value || 0),
      title: s.title?.title?.value || '',
      journal: s['journal-title']?.value || '',
      doi,
      url: doi ? `https://doi.org/${doi}` : s.url?.value || '',
    };
  });
  const outPath = path.resolve(process.cwd(), 'orcid-works-export.json');
  fs.writeFileSync(outPath, JSON.stringify({ orcidId: ORCID_ID, syncedAt: new Date().toISOString(), count: works.length, works }, null, 2));
  console.log(`Synced ${works.length} works for ORCID ${ORCID_ID} -> ${outPath}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
