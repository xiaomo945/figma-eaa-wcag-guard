// EAA WCAG 2.2 AA & DE/JA 135% Multilingual Overflow Pure Engine
// 100% browser-local, zero external dependencies, zero network calls.

export function clamp01(v) {
  return Math.max(0, Math.min(1, Number(v) || 0));
}

export function srgbToLinear(c) {
  const v = clamp01(c);
  return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
}

export function relativeLuminance(rgb) {
  const r = srgbToLinear(rgb.r);
  const g = srgbToLinear(rgb.g);
  const b = srgbToLinear(rgb.b);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrastRatio(fg, bg) {
  const l1 = relativeLuminance(fg);
  const l2 = relativeLuminance(bg);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

export function compositeOver(fg, alpha, bg) {
  const a = clamp01(alpha);
  return {
    r: fg.r * a + bg.r * (1 - a),
    g: fg.g * a + bg.g * (1 - a),
    b: fg.b * a + bg.b * (1 - a),
  };
}

export function rgbToHex(rgb) {
  const toHex = (v) => Math.round(clamp01(v) * 255).toString(16).padStart(2, '0');
  return `#${toHex(rgb.r)}${toHex(rgb.g)}${toHex(rgb.b)}`.toUpperCase();
}

export function isLargeText(fontSize, fontWeight = 400) {
  const sz = Number(fontSize) || 14;
  const wt = Number(fontWeight) || 400;
  return sz >= 24 || (sz >= 18.66 && wt >= 700);
}

export function requiredContrastAA(fontSize, fontWeight = 400) {
  return isLargeText(fontSize, fontWeight) ? 3.0 : 4.5;
}

// Find nearest passing WCAG 2.2 AA color by adjusting luminance toward black or white
export function solveNearestPassingColor(fg, bg, targetRatio) {
  const current = contrastRatio(fg, bg);
  if (current >= targetRatio) return { color: { ...fg }, ratio: current };

  const bgLum = relativeLuminance(bg);
  const darkTarget = { r: 0, g: 0, b: 0 };
  const lightTarget = { r: 1, g: 1, b: 1 };

  function searchToward(target) {
    if (contrastRatio(target, bg) < targetRatio) return null;
    let lo = 0;
    let hi = 1;
    let best = target;
    for (let i = 0; i < 18; i++) {
      const mid = (lo + hi) / 2;
      const cand = {
        r: fg.r + (target.r - fg.r) * mid,
        g: fg.g + (target.g - fg.g) * mid,
        b: fg.b + (target.b - fg.b) * mid,
      };
      if (contrastRatio(cand, bg) >= targetRatio) {
        best = cand;
        hi = mid;
      } else {
        lo = mid;
      }
    }
    return { color: best, ratio: contrastRatio(best, bg), dist: hi };
  }

  const preferDark = bgLum > 0.35;
  const first = searchToward(preferDark ? darkTarget : lightTarget);
  const second = searchToward(preferDark ? lightTarget : darkTarget);
  if (first && second) {
    return first.dist <= second.dist ? first : second;
  }
  return first || second || { color: preferDark ? darkTarget : lightTarget, ratio: contrastRatio(preferDark ? darkTarget : lightTarget, bg) };
}

// Estimate 135% German (DE) and Japanese (JA) text expansion overflow risk
export function analyzeMultilingualOverflow(item) {
  const text = String(item.characters || '').trim();
  if (!text) return null;

  const fontSize = Number(item.fontSize) || 14;
  const boxW = Number(item.width) || 0;
  const boxH = Number(item.height) || 0;
  const parentW = Number(item.parentWidth) || 0;
  const parentH = Number(item.parentHeight) || 0;
  const clipsParent = Boolean(item.parentClipsContent);
  const autoResize = String(item.textAutoResize || 'NONE');
  const lineHeight = Number(item.lineHeightPx) || Math.round(fontSize * 1.35);

  // Average character width approximation (Latin ~0.56em, CJK ~1.0em)
  const cjkCount = (text.match(/[\u3000-\u9fff\uff00-\uffef]/g) || []).length;
  const latinCount = text.length - cjkCount;
  const estNaturalWidth = (latinCount * 0.56 + cjkCount * 1.0) * fontSize;
  const deProjectedWidth = Math.ceil(Math.max(boxW, estNaturalWidth) * 1.35);
  const jaProjectedWidth = Math.ceil(Math.max(boxW, estNaturalWidth) * 1.35);

  const availW = parentW > 0 ? parentW : boxW;
  const isSingleLine = boxH <= lineHeight * 1.65;
  const isFixedOrTruncated = autoResize === 'NONE' || autoResize === 'TRUNCATE';

  // Case 1: Fixed box or truncated text that overflows under 135% DE/JA expansion
  if (isFixedOrTruncated && boxW > 0) {
    const linesAvail = Math.max(1, Math.floor((boxH + 2) / lineHeight));
    const capacityPx = boxW * linesAvail;
    const projectedNeed = Math.ceil(estNaturalWidth * 1.35);
    if (projectedNeed > capacityPx * 1.02) {
      const overflowPx = Math.ceil(projectedNeed - capacityPx);
      return {
        locale: 'DE / JA 135%',
        severity: 'error',
        overflowPx,
        currentWidth: Math.round(boxW),
        projectedWidth: Math.round(deProjectedWidth),
        reason: isSingleLine
          ? `Single-line fixed box (${Math.round(boxW)}px) will clip +${overflowPx}px under 135% German/Japanese expansion.`
          : `Fixed text frame (${Math.round(boxW)}x${Math.round(boxH)}px) needs +${overflowPx}px linear space at 135% expansion.`,
        suggestedFix: autoResize === 'NONE'
          ? 'Switch text auto-resize to HEIGHT or widen container by at least 35%.'
          : 'Remove truncation or enable multi-line wrap with +35% horizontal buffer.',
      };
    }
  }

  // Case 2: Auto-width text inside a clipping or tight button/card parent
  if (autoResize === 'WIDTH_AND_HEIGHT' && availW > 0 && deProjectedWidth > availW - 8) {
    const overflowPx = Math.ceil(deProjectedWidth - (availW - 8));
    if (overflowPx >= 6) {
      return {
        locale: 'DE / JA 135%',
        severity: clipsParent ? 'error' : 'warning',
        overflowPx,
        currentWidth: Math.round(boxW),
        projectedWidth: Math.round(jaProjectedWidth),
        reason: clipsParent
          ? `Text expands to ~${jaProjectedWidth}px and clips inside ${Math.round(availW)}px parent frame.`
          : `Auto-width label (~${jaProjectedWidth}px at 135%) exceeds ${Math.round(availW)}px parent width (+${overflowPx}px).`,
        suggestedFix: 'Enable Fill Container width with wrap or reserve +35% horizontal padding.',
      };
    }
  }

  return null;
}

// Check WCAG 2.2 SC 2.5.8 Target Size (Minimum) 24x24px for interactive controls
export function checkTargetSize(node) {
  const name = String(node.name || '');
  const interactiveRe = /\b(btn|button|cta|chip|tab|icon|close|toggle|checkbox|radio|switch|link|badge-btn|input)\b/i;
  if (!interactiveRe.test(name)) return null;
  const w = Math.round(Number(node.width) || 0);
  const h = Math.round(Number(node.height) || 0);
  if (w > 0 && h > 0 && (w < 24 || h < 24)) {
    return {
      width: w,
      height: h,
      severity: 'warning',
      reason: `Interactive layer "${name}" is ${w}x${h}px (below WCAG 2.2 SC 2.5.8 minimum 24x24px target size).`,
      suggestedFix: 'Expand touch/click frame or padding to at least 24x24px (44x44px recommended for mobile).',
    };
  }
  return null;
}

// Offline format verification (zero secrets, zero network calls)
export function validateOfflineLicenseKey(raw) {
  const k = String(raw || '').trim().toUpperCase();
  if (!k) return { valid: false, tier: 'free', message: 'Enter your license key.' };
  // Supported offline license prefixes issued by TryOurAITools / Creem fulfillment
  if (/^(EAA1|FG1|BP1)[.-][A-Z0-9]{4,}[.-][A-Z0-9]{4,}/.test(k) && k.length >= 14) {
    const tier = k.startsWith('BP1') ? 'All-Access Suite (BP1)' : k.startsWith('FG1') ? 'Figma A11y Pro (FG1)' : 'EAA Guard Pro';
    return { valid: true, tier, message: `Activated: ${tier}` };
  }
  return { valid: false, tier: 'free', message: 'Unrecognized key format. Expected EAA1-..., FG1...., or BP1....' };
}

export function csvEscape(v) {
  const s = String(v == null ? '' : v);
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function generateAuditCsv(report) {
  const headers = [
    'Node ID',
    'Layer Name',
    'Category',
    'Standard',
    'Severity',
    'Current Metric',
    'Required Threshold',
    'Details',
    'Recommended Fix',
  ];
  const rows = (report.issues || []).map((it) => [
    it.nodeId,
    it.nodeName,
    it.category,
    it.standard,
    it.severity.toUpperCase(),
    it.currentMetric,
    it.threshold,
    it.reason,
    it.suggestedFix,
  ]);
  const lines = [headers.map(csvEscape).join(','), ...rows.map((r) => r.map(csvEscape).join(','))];
  return '\uFEFF' + lines.join('\r\n');
}

export function generateAuditHtmlReport(report) {
  const esc = (s) => String(s == null ? '' : s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
  const rows = (report.issues || []).map((it) => `<tr>
    <td><code>${esc(it.nodeName)}</code></td>
    <td>${esc(it.standard)}</td>
    <td><span class="sev sev-${esc(it.severity)}">${esc(it.severity.toUpperCase())}</span></td>
    <td>${esc(it.currentMetric)}</td>
    <td>${esc(it.threshold)}</td>
    <td>${esc(it.suggestedFix)}</td>
  </tr>`).join('');
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<title>EU EAA WCAG 2.2 &amp; L10n Audit Report</title>
<style>
  body { font-family: -apple-system, BlinkMacSystemFont, "Inter", "Segoe UI", sans-serif; color: #0f172a; margin: 32px; line-height: 1.5; }
  h1 { font-size: 22px; margin: 0 0 6px; }
  .meta { color: #475569; font-size: 13px; margin-bottom: 20px; }
  .kpis { display: flex; gap: 14px; margin-bottom: 22px; flex-wrap: wrap; }
  .kpi { border: 1px solid #e2e8f0; border-radius: 10px; padding: 12px 16px; min-width: 140px; }
  .kpi strong { display: block; font-size: 22px; }
  table { width: 100%; border-collapse: collapse; font-size: 12.5px; }
  th, td { border-bottom: 1px solid #e2e8f0; padding: 8px 10px; text-align: left; vertical-align: top; }
  th { background: #f8fafc; font-size: 11px; text-transform: uppercase; letter-spacing: 0.04em; color: #475569; }
  .sev { display: inline-block; padding: 2px 7px; border-radius: 999px; font-weight: 700; font-size: 10.5px; }
  .sev-error { background: #fee2e2; color: #991b1b; }
  .sev-warning { background: #fef3c7; color: #92400e; }
  .foot { margin-top: 24px; font-size: 12px; color: #64748b; }
</style>
</head>
<body>
  <h1>EU EAA WCAG 2.2 AA &amp; DE/JA 135% Compliance Audit Report</h1>
  <div class="meta">Scope: ${esc(report.scopeName || 'Selected Frame')} | Audited: ${esc(report.auditedAt || '')} | Engine: TryOurAITools EAA Guard (100% Local)</div>
  <div class="kpis">
    <div class="kpi"><span>Readiness Score</span><strong>${esc(report.score)}/100</strong></div>
    <div class="kpi"><span>Text Layers Scanned</span><strong>${esc(report.scannedTextNodes)}</strong></div>
    <div class="kpi"><span>WCAG 2.2 Contrast Fails</span><strong>${esc(report.contrastFails)}</strong></div>
    <div class="kpi"><span>DE/JA 135% Overflows</span><strong>${esc(report.overflowFails)}</strong></div>
    <div class="kpi"><span>Target Size &lt;24px</span><strong>${esc(report.targetFails)}</strong></div>
  </div>
  <table>
    <thead><tr><th>Layer</th><th>Standard</th><th>Severity</th><th>Current</th><th>Required</th><th>Recommended Fix</th></tr></thead>
    <tbody>${rows || '<tr><td colspan="6">Zero compliance issues detected in scanned scope.</td></tr>'}</tbody>
  </table>
  <div class="foot">Generated offline in Figma via TryOurAITools EAA &amp; L10n Guard (https://tryouraitools.com/kit/). Use browser Print -> Save as PDF for stakeholder sign-off.</div>
</body>
</html>`;
}
