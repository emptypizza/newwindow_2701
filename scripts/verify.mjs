import assert from 'node:assert/strict';
import { readFile, access } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const html = await readFile(path.join(root, 'index.html'), 'utf8');
const css = await readFile(path.join(root, 'styles.css'), 'utf8');
const appJs = await readFile(path.join(root, 'app.js'), 'utf8');
const readme = await readFile(path.join(root, 'README.md'), 'utf8');
const heroSvg = await readFile(path.join(root, 'assets/saechang-circulation.svg'), 'utf8');
const faviconSvg = await readFile(path.join(root, 'assets/favicon.svg'), 'utf8');
const rawJson = await readFile(path.join(root, 'content/research-data.json'), 'utf8');
const data = JSON.parse(rawJson);

// 1. HTML IDs, anchors, ARIA references, and local asset references
const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]);
const idSet = new Set(ids);
assert.equal(idSet.size, ids.length, 'HTML IDs must be unique');

for (const match of html.matchAll(/\bhref="#([^"]+)"/g)) {
  assert(idSet.has(match[1]), `Missing anchor target: #${match[1]}`);
}
for (const match of html.matchAll(/\baria-(?:controls|labelledby)="([^"]+)"/g)) {
  for (const refId of match[1].trim().split(/\s+/)) {
    assert(idSet.has(refId), `Missing ARIA target ID: #${refId}`);
  }
}
for (const match of html.matchAll(/\b(?:src|href)="((?:assets|content)\/[^"#]+|styles\.css|app\.js)"/g)) {
  await access(path.join(root, match[1]));
}

// 2. HTML data-* keys resolve cleanly in JSON
const validYears = new Set(data.financials.years.map((y) => String(y.year)));
const validTracks = new Set(data.tracks.map((t) => t.id));
const validGroups = new Set(data.explorerGroups.map((g) => g.id));
const validSgaIds = new Set(data.financials.sga2023Breakdown.map((s) => s.id));
const validPartners = new Set(data.scrapOperations.juneReconciliation.partners.map((p) => p.id));

for (const m of html.matchAll(/\bdata-year="([^"]+)"/g)) {
  assert(validYears.has(m[1]), `Invalid data-year in HTML: ${m[1]}`);
}
for (const m of html.matchAll(/\bdata-track="([^"]+)"/g)) {
  assert(validTracks.has(m[1]), `Invalid data-track in HTML: ${m[1]}`);
}
for (const m of html.matchAll(/\bdata-(?:group|target-group)="([^"]+)"/g)) {
  assert(validGroups.has(m[1]), `Invalid explorer group in HTML: ${m[1]}`);
}
for (const m of html.matchAll(/\bdata-sga-id="([^"]+)"/g)) {
  assert(validSgaIds.has(m[1]), `Invalid data-sga-id in HTML: ${m[1]}`);
}
for (const m of html.matchAll(/\bdata-partner="([^"]+)"/g)) {
  assert(validPartners.has(m[1]), `Invalid data-partner in HTML: ${m[1]}`);
}

// 3. (주)새창 2020-2023 financial accounting identities
assert.equal(data.financials.years.length, 4, 'Expected 4 years of financial statements');
for (const y of data.financials.years) {
  assert.equal(y.revenue - y.cogs, y.grossProfit, `Gross profit mismatch for ${y.year}`);
  assert.equal(y.grossProfit - y.sga, y.operatingProfit, `Operating profit mismatch for ${y.year}`);
  assert.equal(y.liabilities + y.equity, y.assets, `Balance sheet mismatch for ${y.year}`);
}
const sgaSum = data.financials.sga2023Breakdown.reduce((acc, item) => acc + item.amountKrw, 0);
assert.equal(sgaSum, data.financials.sga2023Total, '2023 SGA breakdown must equal total');
const yr2023 = data.financials.years.find((y) => y.year === 2023);
assert.equal(sgaSum, yr2023.sga, '2023 SGA total must match income statement');

// 4. Q2 tonnage & June 2024 scrap + freight = tax invoice 1-KRW reconciliation
const q2WeightKg = data.scrapOperations.monthlyPurchases.reduce((s, m) => s + m.weightKg, 0);
assert.equal(q2WeightKg, 892050, 'Q2 total weight must equal 892,050 kg');
const jun = data.scrapOperations.monthlyPurchases.find((m) => m.id === 'jun');
const rec = data.scrapOperations.juneReconciliation;
assert.equal(jun.scrapSupplyKrw, rec.scrapSupplyKrw, 'June scrap supply mismatch');
assert.equal(jun.freightSupplyKrw, rec.freightSupplyKrw, 'June freight supply mismatch');
assert.equal(jun.scrapSupplyKrw + jun.freightSupplyKrw, rec.totalSupplyKrw, 'June scrap + freight must equal tax invoice supply');
assert.equal(jun.totalReconciledSupplyKrw, rec.totalSupplyKrw, 'June reconciled supply mismatch');
assert.equal(rec.partners.reduce((s, p) => s + p.invoices, 0), rec.invoiceCount, 'June invoice count mismatch');
assert.equal(rec.partners.reduce((s, p) => s + p.supplyKrw, 0), rec.totalSupplyKrw, 'Partner supply sum mismatch');
assert.equal(rec.partners.reduce((s, p) => s + p.grossKrw, 0), rec.totalGrossKrw, 'Partner gross sum mismatch');
assert.equal(rec.totalSupplyKrw + rec.totalVatKrw, rec.totalGrossKrw, 'Supply + VAT must equal gross');

const sales = data.scrapOperations.salesShipment;
assert.equal(sales.weightKg * sales.unitPriceKrw, sales.supplyKrw, 'Sales shipment math mismatch');

// 5. Explorer groups, R&D 52M budget, and scale metadata validation
const rndGroup = data.explorerGroups.find((g) => g.id === 'rnd_dx_budget');
const rndSum = rndGroup.items.filter((i) => i.isRndBudget).reduce((s, i) => s + i.amount, 0);
assert.equal(rndSum, rndGroup.rndTotalKrw, 'R&D budget items must sum to rndTotalKrw');

for (const group of data.explorerGroups) {
  assert.equal(group.items.length, group.sampleCount, `Sample count mismatch in ${group.id}`);
  assert.equal(Math.min(...group.items.map((i) => i.amount)), group.rangeMin, `Min mismatch in ${group.id}`);
  assert.equal(Math.max(...group.items.map((i) => i.amount)), group.rangeMax, `Max mismatch in ${group.id}`);
  for (const item of group.items) {
    assert(item.barPercent > 0 && item.barPercent <= 100, `barPercent out of bounds in ${group.id}: ${item.name}`);
    assert(typeof item.scaleType === 'string' && item.scaleType.length > 0, `Missing scaleType in ${group.id}: ${item.name}`);
    assert(typeof item.scaleLabel === 'string' && item.scaleLabel.length > 0, `Missing scaleLabel in ${group.id}: ${item.name}`);
  }
}

// 6. New strategy structure integrity
assert.equal(data.youthTimeline.length, 4, 'Expected 4 steps in youthTimeline');
assert.equal(data.portfolio3Axis.length, 3, 'Expected 3 entities in portfolio3Axis');
assert.equal(data.validation90d.length, 3, 'Expected 3 phases in validation90d');
assert.equal(data.crossCheckNotes.length, 6, 'Expected 6 crossCheckNotes');
assert.equal(data.meeting1Round.stressTests.length, 6, 'Expected 6 stressTests');
assert.equal(data.meeting1Round.bannedClaims.length, 5, 'Expected 5 bannedClaims');
assert.equal(data.meeting1Round.doTop3.length, 3, 'Expected 3 doTop3');
assert.equal(data.meeting1Round.dontTop3.length, 3, 'Expected 3 dontTop3');
assert.equal(data.meeting1Round.safeTemplates.length, 3, 'Expected 3 safeTemplates');

// 7. HTML & SVG fallback headline parity derived from JSON
const nf = new Intl.NumberFormat('ko-KR');
const yr2022 = data.financials.years.find((y) => y.year === 2022);
const expectedHtmlLiterals = [
  data.asOfDate.replaceAll('-', '.'),
  nf.format(rec.totalSupplyKrw),
  nf.format(rec.totalVatKrw + rec.totalSupplyKrw),
  nf.format(rec.scrapSupplyKrw),
  nf.format(rec.freightSupplyKrw),
  nf.format(sales.supplyKrw),
  nf.format(yr2023.sga),
  `${(yr2022.revenue / 1e8).toFixed(1)}억`,
  `${(yr2023.revenue / 1e8).toFixed(2)}억`,
  `${(yr2023.sga / 1e8).toFixed(2)}억`,
  '5,200만',
  '2027.05.11',
  '2027.01.18',
  '제57조의2',
  '7년 미만',
  ...rec.partners.map((p) => nf.format(p.supplyKrw)),
];
for (const expectedLiteral of expectedHtmlLiterals) {
  assert(html.includes(expectedLiteral), `Missing synchronized figure in HTML: ${expectedLiteral}`);
}
for (const expectedSvgLiteral of [nf.format(rec.totalSupplyKrw), '5,200만', '2027.05.11', '6.02억']) {
  assert(heroSvg.includes(expectedSvgLiteral), `Missing synchronized figure in hero SVG: ${expectedSvgLiteral}`);
}

// 8. All sourceIds resolve, sources numbered sequentially, URLs valid, DOM fallback exists
const sourceIds = new Set();
data.sources.forEach((s, idx) => {
  assert(!sourceIds.has(s.id), `Duplicate source id: ${s.id}`);
  sourceIds.add(s.id);
  assert.equal(s.number, String(idx + 1).padStart(2, '0'), `Source number mismatch at index ${idx}: ${s.id}`);
  assert(
    s.url.startsWith('https://') || (s.url.startsWith('#') && idSet.has(s.url.slice(1))),
    `Invalid source URL for ${s.id}: ${s.url}`
  );
  assert(idSet.has(`source-${s.id}`), `Missing fallback DOM element #source-${s.id} in HTML`);
});

function checkSources(node) {
  if (!node || typeof node !== 'object') return;
  if (Array.isArray(node.sourceIds)) {
    for (const sid of node.sourceIds) assert(sourceIds.has(sid), `Missing sourceId: ${sid}`);
  }
  if (typeof node.sourceId === 'string') {
    assert(sourceIds.has(node.sourceId), `Missing sourceId: ${node.sourceId}`);
  }
  Object.values(node).forEach(checkSources);
}
checkSources(data);

// 9. Strict PII / redaction guard across ALL public-facing text and SVG files
const combined = [html, css, appJs, rawJson, readme, heroSvg, faviconSvg].join('\n');
const forbiddenPatterns = [
  { name: 'Mobile phone', re: /010[-.\s]?\d{3,4}[-.\s]?\d{4}/ },
  { name: 'Landline phone', re: /031-94[48]-\d{4}/ },
  { name: 'Exact birth dates', re: /02월\s*0[59]일|1996년\s*0?2월\s*0?5일|1987년\s*0?2월\s*0?9일/ },
  { name: 'Personal emails', re: /(seongjinchoi|reborn_0205|anatmanchoi|team\.gghf)@/i },
  { name: 'Unmasked BRN', re: /138-11-36963|705-36-00782/ },
  { name: '24-digit tax approval number', re: /202406\d{2}-\d{8}-\d{8}/ },
  { name: 'Raw scrap partner names (full/partial)', re: /현대폐차|제왕|도나폐차|선진폐차|은포산업|한국ARC|철강산업|주식회사 알엠/ },
  { name: 'Removed internal label', re: /성진엑셀과외/ },
];
for (const rule of forbiddenPatterns) {
  assert(!rule.re.test(combined), `PII/redaction violation detected (${rule.name})`);
}

console.log(
  `Verified ${ids.length} unique HTML IDs, ARIA/data refs, 4-year financials, Q2 892.05t & June 38,192,900 KRW reconciliation, 52M R&D budget, ${data.explorerGroups.length} explorer groups, ${data.sources.length} sources, and 0 redaction leaks across 7 files.`
);
