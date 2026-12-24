import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import {
  contrastRatio,
  compositeOver,
  rgbToHex,
  isLargeText,
  requiredContrastAA,
  solveNearestPassingColor,
  analyzeMultilingualOverflow,
  checkTargetSize,
  validateOfflineLicenseKey,
  generateAuditCsv,
  generateAuditHtmlReport,
} from '../core.js';

const ROOT = 'E:/hippo-next-venture/figma-eaa-plugin';
let passed = 0;

function test(name, fn) {
  return Promise.resolve()
    .then(fn)
    .then(() => {
      passed++;
      console.log('PASS:', name);
    });
}

await test('WCAG 2.2 AA contrast ratio & thresholds', () => {
  const black = { r: 0, g: 0, b: 0 };
  const white = { r: 1, g: 1, b: 1 };
  assert.ok(Math.abs(contrastRatio(black, white) - 21) < 0.01);

  const grayPass = { r: 0x76 / 255, g: 0x76 / 255, b: 0x76 / 255 };
  assert.ok(contrastRatio(grayPass, white) >= 4.5);

  const grayFail = { r: 0x94 / 255, g: 0xa3 / 255, b: 0xb8 / 255 };
  assert.ok(contrastRatio(grayFail, white) < 4.5);

  assert.equal(isLargeText(24, 400), true);
  assert.equal(isLargeText(19, 700), true);
  assert.equal(isLargeText(16, 400), false);
  assert.equal(requiredContrastAA(24, 400), 3.0);
  assert.equal(requiredContrastAA(14, 400), 4.5);

  const blended = compositeOver({ r: 0, g: 0, b: 0 }, 0.5, white);
  assert.equal(rgbToHex(blended), '#808080');
});

await test('Nearest passing AA auto-fix solver reaches >= 4.5:1', () => {
  const white = { r: 1, g: 1, b: 1 };
  const lightBlue = { r: 0.45, g: 0.72, b: 0.98 };
  assert.ok(contrastRatio(lightBlue, white) < 4.5);
  const solved = solveNearestPassingColor(lightBlue, white, 4.55);
  assert.ok(solved.ratio >= 4.5, `Expected >=4.5, got ${solved.ratio}`);
});

await test('DE/JA 135% overflow detection catches fixed box and parent clip', () => {
  const fixedOv = analyzeMultilingualOverflow({
    characters: 'Checkout Now',
    fontSize: 14,
    width: 96,
    height: 20,
    parentWidth: 112,
    parentClipsContent: true,
    textAutoResize: 'NONE',
  });
  assert.ok(fixedOv && fixedOv.severity === 'error' && fixedOv.overflowPx > 0);

  const parentOv = analyzeMultilingualOverflow({
    characters: 'Confirm Subscription',
    fontSize: 15,
    width: 155,
    height: 22,
    parentWidth: 170,
    parentClipsContent: true,
    textAutoResize: 'WIDTH_AND_HEIGHT',
  });
  assert.ok(parentOv && parentOv.severity === 'error');
});

await test('WCAG 2.2 SC 2.5.8 target size check flags <24px interactive controls', () => {
  const smallBtn = checkTargetSize({ name: 'Close Icon Button', width: 18, height: 18 });
  assert.ok(smallBtn && smallBtn.severity === 'warning');
  const okBtn = checkTargetSize({ name: 'Submit CTA Button', width: 120, height: 44 });
  assert.equal(okBtn, null);
});

await test('Offline license format verification & CSV/HTML export', () => {
  assert.equal(validateOfflineLicenseKey('EAA1-DEMO-2027-TEST').valid, true);
  assert.equal(validateOfflineLicenseKey('BP1.ABCD1234.WXYZ5678').valid, true);
  assert.equal(validateOfflineLicenseKey('invalid-key').valid, false);

  const sampleReport = {
    scopeName: 'Checkout Frame',
    auditedAt: '2026-12-24 11:00:00 UTC',
    score: 68,
    scannedTextNodes: 6,
    contrastFails: 2,
    overflowFails: 1,
    targetFails: 1,
    issues: [
      {
        nodeId: '1:2',
        nodeName: 'Muted Hint',
        category: 'contrast',
        standard: 'WCAG 2.2 AA (Normal)',
        severity: 'error',
        currentMetric: '2.65:1',
        threshold: '4.5:1',
        reason: 'Fails contrast',
        suggestedFix: 'Use #475569',
      },
    ],
  };
  const csv = generateAuditCsv(sampleReport);
  assert.ok(csv.startsWith('\uFEFFNode ID,Layer Name'));
  assert.ok(csv.includes('Muted Hint'));
  const html = generateAuditHtmlReport(sampleReport);
  assert.ok(html.includes('EU EAA WCAG 2.2 AA'));
  assert.ok(html.includes('Muted Hint'));
});

await test('Mock Figma sandbox end-to-end execution of code.js', async () => {
  const posted = [];
  const storage = new Map();
  const textLowContrast = {
    id: '10:1',
    type: 'TEXT',
    name: 'Subtitle Copy',
    visible: true,
    characters: 'Proceed to Payment',
    fontSize: 14,
    fontWeight: 400,
    fontName: { family: 'Inter', style: 'Regular' },
    width: 118,
    height: 18,
    textAutoResize: 'NONE',
    fills: [{ type: 'SOLID', color: { r: 0.65, g: 0.7, b: 0.76 }, opacity: 1 }],
    opacity: 1,
    parent: null,
  };
  const tinyCloseBtn = {
    id: '10:2',
    type: 'FRAME',
    name: 'Close Button',
    visible: true,
    width: 16,
    height: 16,
    fills: [],
    children: [],
    parent: null,
  };
  const rootFrame = {
    id: '10:0',
    type: 'FRAME',
    name: 'Checkout Modal',
    visible: true,
    width: 320,
    height: 400,
    clipsContent: true,
    fills: [{ type: 'SOLID', color: { r: 1, g: 1, b: 1 }, opacity: 1 }],
    opacity: 1,
    children: [textLowContrast, tinyCloseBtn],
    parent: { type: 'PAGE', name: 'Page 1', backgrounds: [], parent: { type: 'DOCUMENT' } },
  };
  textLowContrast.parent = rootFrame;
  tinyCloseBtn.parent = rootFrame;

  const nodeMap = new Map([
    ['10:0', rootFrame],
    ['10:1', textLowContrast],
    ['10:2', tinyCloseBtn],
  ]);

  let scrolled = null;
  const mockFigma = {
    mixed: Symbol('mixed'),
    showUI: () => {},
    loadFontAsync: async () => {},
    getNodeByIdAsync: async (id) => nodeMap.get(id) || null,
    getNodeById: (id) => nodeMap.get(id) || null,
    currentPage: { name: 'Page 1', selection: [rootFrame], children: [rootFrame] },
    viewport: { scrollAndZoomIntoView: (arr) => { scrolled = arr; } },
    clientStorage: {
      getAsync: async (k) => storage.get(k),
      setAsync: async (k, v) => { storage.set(k, v); },
      deleteAsync: async (k) => { storage.delete(k); },
    },
    ui: {
      onmessage: null,
      postMessage: (m) => posted.push(m),
    },
  };

  const codeSrc = fs.readFileSync(path.join(ROOT, 'code.js'), 'utf8');
  vm.runInNewContext(codeSrc, { figma: mockFigma, __html__: '<html/>', console, Map, Date, Math, Number, String, Array, Boolean });

  // 1. Scan
  await mockFigma.ui.onmessage({ type: 'scan' });
  const scanMsg = posted.find((m) => m.type === 'scan-result');
  assert.ok(scanMsg, 'Expected scan-result');
  assert.equal(scanMsg.report.contrastFails, 1);
  assert.equal(scanMsg.report.overflowFails, 1);
  assert.equal(scanMsg.report.targetFails, 1);

  // 2. Focus node
  await mockFigma.ui.onmessage({ type: 'focus-node', nodeId: '10:1' });
  assert.equal(scrolled[0].id, '10:1');

  // 3. Batch Fix All blocked before Pro key
  await mockFigma.ui.onmessage({ type: 'fix-all' });
  assert.ok(posted.some((m) => m.type === 'pro-required'));

  // 4. Activate Pro key + Batch Fix All succeeds
  await mockFigma.ui.onmessage({ type: 'activate-license', key: 'EAA1-DEMO-2027-TEST' });
  assert.ok(posted.some((m) => m.type === 'license-status' && m.pro === true));
  await mockFigma.ui.onmessage({ type: 'fix-all' });
  const fixMsg = posted.find((m) => m.type === 'fix-done');
  assert.ok(fixMsg && fixMsg.fixedCount >= 2, 'Expected contrast + overflow auto-fixed');
  assert.equal(fixMsg.report.contrastFails, 0);
  assert.equal(textLowContrast.textAutoResize, 'HEIGHT');

  // 5. DE 135% Preview toggle & clean restore
  const origText = textLowContrast.characters;
  await mockFigma.ui.onmessage({ type: 'toggle-de-preview', enable: true });
  assert.ok(textLowContrast.characters.length > origText.length);
  await mockFigma.ui.onmessage({ type: 'toggle-de-preview', enable: false });
  assert.equal(textLowContrast.characters, origText);
});

await test('Static manifest & strict Track B compliance check', () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'manifest.json'), 'utf8'));
  assert.equal(manifest.api, '1.0.0');
  assert.equal(manifest.main, 'code.js');
  assert.equal(manifest.ui, 'ui.html');
  assert.deepEqual(manifest.networkAccess.allowedDomains, ['none']);

  const files = ['manifest.json', 'core.js', 'code.js', 'ui.html'];
  for (const f of files) {
    const raw = fs.readFileSync(path.join(ROOT, f), 'utf8');
    assert.equal(/useaitools/i.test(raw), false, `${f} must not reference Track A`);
    assert.equal(/permanent|lifetime|forever/i.test(raw), false, `${f} must not contain perpetual claims`);
    assert.equal(raw.includes('\u2014'), false, `${f} must not contain em-dash`);
    assert.equal(/sk_live_|creem_live_|BEGIN PRIVATE KEY/i.test(raw), false, `${f} must not contain real secrets`);
  }
});

console.log(`ALL ${passed} TESTS PASSED`);
