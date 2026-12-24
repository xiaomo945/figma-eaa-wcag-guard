// EAA WCAG 2.2 AA & DE/JA 135% Overflow Guard - Figma Sandbox Controller (Zero Dependencies)
// 100% Local execution inside Figma QuickJS sandbox. Zero network requests.

(function () {
  var PRO_STORAGE_KEY = 'tryouraitools_eaa_guard_pro_v1';
  var cachedPreviewBackups = new Map();
  var lastReport = null;

  function clamp01(v) {
    return Math.max(0, Math.min(1, Number(v) || 0));
  }
  function srgbToLinear(c) {
    var v = clamp01(c);
    return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  }
  function relativeLuminance(rgb) {
    return 0.2126 * srgbToLinear(rgb.r) + 0.7152 * srgbToLinear(rgb.g) + 0.0722 * srgbToLinear(rgb.b);
  }
  function contrastRatio(fg, bg) {
    var l1 = relativeLuminance(fg);
    var l2 = relativeLuminance(bg);
    return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
  }
  function compositeOver(fg, alpha, bg) {
    var a = clamp01(alpha);
    return {
      r: fg.r * a + bg.r * (1 - a),
      g: fg.g * a + bg.g * (1 - a),
      b: fg.b * a + bg.b * (1 - a),
    };
  }
  function rgbToHex(rgb) {
    function h(v) {
      var s = Math.round(clamp01(v) * 255).toString(16);
      return s.length < 2 ? '0' + s : s;
    }
    return ('#' + h(rgb.r) + h(rgb.g) + h(rgb.b)).toUpperCase();
  }
  function isLargeText(fontSize, fontWeight) {
    var sz = Number(fontSize) || 14;
    var wt = Number(fontWeight) || 400;
    return sz >= 24 || (sz >= 18.66 && wt >= 700);
  }
  function requiredContrastAA(fontSize, fontWeight) {
    return isLargeText(fontSize, fontWeight) ? 3.0 : 4.5;
  }
  function solveNearestPassingColor(fg, bg, targetRatio) {
    var cur = contrastRatio(fg, bg);
    if (cur >= targetRatio) return { color: fg, ratio: cur };
    var bgLum = relativeLuminance(bg);
    var darkTarget = { r: 0, g: 0, b: 0 };
    var lightTarget = { r: 1, g: 1, b: 1 };
    function search(target) {
      if (contrastRatio(target, bg) < targetRatio) return null;
      var lo = 0, hi = 1, best = target;
      for (var i = 0; i < 18; i++) {
        var mid = (lo + hi) / 2;
        var cand = {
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
    var preferDark = bgLum > 0.35;
    var first = search(preferDark ? darkTarget : lightTarget);
    var second = search(preferDark ? lightTarget : darkTarget);
    if (first && second) return first.dist <= second.dist ? first : second;
    return first || second || { color: preferDark ? darkTarget : lightTarget, ratio: contrastRatio(preferDark ? darkTarget : lightTarget, bg) };
  }

  function firstVisibleSolidPaint(fills) {
    if (!Array.isArray(fills)) return null;
    for (var i = fills.length - 1; i >= 0; i--) {
      var p = fills[i];
      if (p && p.visible !== false && p.type === 'SOLID' && p.color) {
        return { color: p.color, opacity: p.opacity == null ? 1 : p.opacity };
      }
    }
    return null;
  }

  function resolveEffectiveBackground(node) {
    var chain = [];
    var cur = node.parent;
    while (cur && cur.type !== 'DOCUMENT') {
      var solid = firstVisibleSolidPaint(cur.fills);
      if (solid) {
        chain.push({ color: solid.color, opacity: solid.opacity * (cur.opacity == null ? 1 : cur.opacity) });
      } else if (cur.type === 'PAGE' && Array.isArray(cur.backgrounds)) {
        var pg = firstVisibleSolidPaint(cur.backgrounds);
        if (pg) chain.push({ color: pg.color, opacity: pg.opacity });
      }
      cur = cur.parent;
    }
    var acc = { r: 1, g: 1, b: 1 };
    for (var i = chain.length - 1; i >= 0; i--) {
      acc = compositeOver(chain[i].color, chain[i].opacity, acc);
    }
    return acc;
  }

  function getFontWeight(node) {
    if (typeof node.fontWeight === 'number') return node.fontWeight;
    var fn = node.fontName;
    if (fn && typeof fn === 'object' && fn.style) {
      if (/black|heavy/i.test(fn.style)) return 900;
      if (/extrabold|ultrabold/i.test(fn.style)) return 800;
      if (/bold/i.test(fn.style)) return 700;
      if (/semibold|demibold/i.test(fn.style)) return 600;
      if (/medium/i.test(fn.style)) return 500;
    }
    return 400;
  }

  function getLineHeightPx(node, fontSize) {
    var lh = node.lineHeight;
    if (lh && typeof lh === 'object') {
      if (lh.unit === 'PIXELS' && lh.value > 0) return lh.value;
      if (lh.unit === 'PERCENT' && lh.value > 0) return (fontSize * lh.value) / 100;
    }
    return Math.round(fontSize * 1.35);
  }

  function analyzeOverflow(node, fontSize) {
    var text = String(node.characters || '').trim();
    if (!text) return null;
    var boxW = Number(node.width) || 0;
    var boxH = Number(node.height) || 0;
    var parent = node.parent;
    var parentW = parent && typeof parent.width === 'number' ? parent.width : 0;
    var clipsParent = Boolean(parent && parent.clipsContent);
    var autoResize = String(node.textAutoResize || 'NONE');
    var lineHeight = getLineHeightPx(node, fontSize);

    var cjkCount = (text.match(/[\u3000-\u9fff\uff00-\uffef]/g) || []).length;
    var latinCount = text.length - cjkCount;
    var estNaturalWidth = (latinCount * 0.56 + cjkCount * 1.0) * fontSize;
    var projectedWidth = Math.ceil(Math.max(boxW, estNaturalWidth) * 1.35);
    var isSingleLine = boxH <= lineHeight * 1.65;
    var isFixedOrTruncated = autoResize === 'NONE' || autoResize === 'TRUNCATE';

    if (isFixedOrTruncated && boxW > 0) {
      var linesAvail = Math.max(1, Math.floor((boxH + 2) / lineHeight));
      var capacityPx = boxW * linesAvail;
      var projectedNeed = Math.ceil(estNaturalWidth * 1.35);
      if (projectedNeed > capacityPx * 1.02) {
        var overflowPx = Math.ceil(projectedNeed - capacityPx);
        return {
          severity: 'error',
          overflowPx: overflowPx,
          currentMetric: Math.round(boxW) + 'px box',
          threshold: projectedWidth + 'px (DE/JA 135%)',
          reason: isSingleLine
            ? 'Single-line fixed box (' + Math.round(boxW) + 'px) will clip +' + overflowPx + 'px under 135% DE/JA expansion.'
            : 'Fixed frame (' + Math.round(boxW) + 'x' + Math.round(boxH) + 'px) overflows +' + overflowPx + 'px at 135% expansion.',
          suggestedFix: 'Enable auto-height wrap or widen container by +' + Math.max(24, overflowPx) + 'px.',
        };
      }
    }

    if (autoResize === 'WIDTH_AND_HEIGHT' && parentW > 0 && projectedWidth > parentW - 8) {
      var diff = Math.ceil(projectedWidth - (parentW - 8));
      if (diff >= 6) {
        return {
          severity: clipsParent ? 'error' : 'warning',
          overflowPx: diff,
          currentMetric: Math.round(boxW) + 'px in ' + Math.round(parentW) + 'px',
          threshold: projectedWidth + 'px (DE/JA 135%)',
          reason: clipsParent
            ? 'Expands to ~' + projectedWidth + 'px and clips inside ' + Math.round(parentW) + 'px parent.'
            : 'Auto-width label (~' + projectedWidth + 'px at 135%) exceeds ' + Math.round(parentW) + 'px parent.',
          suggestedFix: 'Set Fill Container width with wrap or add +35% horizontal buffer.',
        };
      }
    }
    return null;
  }

  function walkNodes(roots) {
    var all = [];
    function visit(n) {
      if (!n || n.visible === false) return;
      all.push(n);
      if (Array.isArray(n.children)) {
        for (var i = 0; i < n.children.length; i++) visit(n.children[i]);
      }
    }
    for (var i = 0; i < roots.length; i++) visit(roots[i]);
    return all;
  }

  function runScan() {
    var sel = figma.currentPage.selection || [];
    var usingPageFallback = sel.length === 0;
    var roots = usingPageFallback ? (figma.currentPage.children || []) : sel;
    var scopeName = usingPageFallback
      ? 'Current Page: ' + (figma.currentPage.name || 'Page 1')
      : (sel.length === 1 ? sel[0].name : sel.length + ' Selected Layers');

    var nodes = walkNodes(roots);
    var issues = [];
    var scannedTextNodes = 0;
    var contrastFails = 0;
    var overflowFails = 0;
    var targetFails = 0;

    for (var i = 0; i < nodes.length; i++) {
      var n = nodes[i];
      if (n.type === 'TEXT') {
        scannedTextNodes++;
        var fontSize = typeof n.fontSize === 'number' ? n.fontSize : 14;
        var fontWeight = getFontWeight(n);
        var fgPaint = firstVisibleSolidPaint(n.fills);
        if (fgPaint) {
          var bg = resolveEffectiveBackground(n);
          var effFg = compositeOver(fgPaint.color, fgPaint.opacity * (n.opacity == null ? 1 : n.opacity), bg);
          var ratio = contrastRatio(effFg, bg);
          var req = requiredContrastAA(fontSize, fontWeight);
          if (ratio < req) {
            contrastFails++;
            var solved = solveNearestPassingColor(effFg, bg, req + 0.08);
            issues.push({
              id: n.id + ':contrast',
              nodeId: n.id,
              nodeName: n.name || (n.characters || 'Text').slice(0, 24),
              category: 'contrast',
              standard: isLargeText(fontSize, fontWeight) ? 'WCAG 2.2 AA (Large)' : 'WCAG 2.2 AA (Normal)',
              severity: 'error',
              currentMetric: ratio.toFixed(2) + ':1',
              threshold: req.toFixed(1) + ':1',
              fgHex: rgbToHex(effFg),
              bgHex: rgbToHex(bg),
              fixHex: rgbToHex(solved.color),
              fixRgb: solved.color,
              reason: 'Text contrast ' + ratio.toFixed(2) + ':1 (' + rgbToHex(effFg) + ' on ' + rgbToHex(bg) + ') fails EU EAA WCAG 2.2 AA (' + req.toFixed(1) + ':1).',
              suggestedFix: 'Adjust text fill to ' + rgbToHex(solved.color) + ' (' + solved.ratio.toFixed(2) + ':1).',
              autoFixable: true,
            });
          }
        }

        var ov = analyzeOverflow(n, fontSize);
        if (ov) {
          overflowFails++;
          issues.push({
            id: n.id + ':overflow',
            nodeId: n.id,
            nodeName: n.name || (n.characters || 'Text').slice(0, 24),
            category: 'overflow',
            standard: 'L10n DE/JA 135%',
            severity: ov.severity,
            currentMetric: ov.currentMetric,
            threshold: ov.threshold,
            reason: ov.reason,
            suggestedFix: ov.suggestedFix,
            autoFixable: n.textAutoResize === 'NONE' || n.textAutoResize === 'TRUNCATE',
          });
        }
      } else if (n.type === 'FRAME' || n.type === 'COMPONENT' || n.type === 'INSTANCE') {
        if (/\b(btn|button|cta|chip|tab|icon|close|toggle|checkbox|radio|switch|link|input)\b/i.test(n.name || '')) {
          var w = Math.round(Number(n.width) || 0);
          var h = Math.round(Number(n.height) || 0);
          if (w > 0 && h > 0 && (w < 24 || h < 24)) {
            targetFails++;
            issues.push({
              id: n.id + ':target',
              nodeId: n.id,
              nodeName: n.name,
              category: 'target',
              standard: 'WCAG 2.2 SC 2.5.8',
              severity: 'warning',
              currentMetric: w + 'x' + h + 'px',
              threshold: '>= 24x24px',
              reason: 'Interactive layer "' + n.name + '" is ' + w + 'x' + h + 'px (below 24x24px minimum target).',
              suggestedFix: 'Increase bounding box or padding to at least 24x24px.',
              autoFixable: false,
            });
          }
        }
      }
    }

    var penalty = contrastFails * 12 + overflowFails * 8 + targetFails * 5;
    var score = scannedTextNodes === 0 ? 100 : Math.max(12, 100 - Math.min(88, penalty));

    lastReport = {
      scopeName: scopeName,
      usingPageFallback: usingPageFallback,
      auditedAt: new Date().toISOString().replace('T', ' ').slice(0, 19) + ' UTC',
      score: score,
      scannedTextNodes: scannedTextNodes,
      contrastFails: contrastFails,
      overflowFails: overflowFails,
      targetFails: targetFails,
      issues: issues,
    };
    return lastReport;
  }

  async function loadNodeFonts(node) {
    if (typeof figma.loadFontAsync !== 'function') return;
    if (node.fontName && node.fontName !== figma.mixed) {
      await figma.loadFontAsync(node.fontName);
    } else if (typeof node.getRangeAllFontNames === 'function') {
      var fonts = node.getRangeAllFontNames(0, (node.characters || '').length);
      for (var i = 0; i < fonts.length; i++) {
        await figma.loadFontAsync(fonts[i]);
      }
    }
  }

  async function applyFix(issue) {
    var node = typeof figma.getNodeByIdAsync === 'function'
      ? await figma.getNodeByIdAsync(issue.nodeId)
      : figma.getNodeById(issue.nodeId);
    if (!node || node.type !== 'TEXT') return false;
    if (issue.category === 'contrast' && issue.fixRgb) {
      node.fills = [{ type: 'SOLID', color: { r: issue.fixRgb.r, g: issue.fixRgb.g, b: issue.fixRgb.b } }];
      return true;
    }
    if (issue.category === 'overflow') {
      await loadNodeFonts(node);
      if (node.textAutoResize === 'NONE' || node.textAutoResize === 'TRUNCATE') {
        node.textAutoResize = 'HEIGHT';
        return true;
      }
    }
    return false;
  }

  function expandGerman135Text(str) {
    var s = String(str || '');
    if (!s.trim()) return s;
    var targetExtra = Math.max(3, Math.ceil(s.length * 0.35));
    var suffix = ' [DE+35% ' + 'x'.repeat(Math.max(1, targetExtra - 9)) + ']';
    return s + suffix;
  }

  async function toggleGermanPreview(enable) {
    if (enable) {
      var sel = figma.currentPage.selection || [];
      var roots = sel.length ? sel : (figma.currentPage.children || []);
      var nodes = walkNodes(roots);
      var count = 0;
      for (var i = 0; i < nodes.length; i++) {
        var n = nodes[i];
        if (n.type === 'TEXT' && n.characters && !cachedPreviewBackups.has(n.id)) {
          try {
            await loadNodeFonts(n);
            cachedPreviewBackups.set(n.id, n.characters);
            n.characters = expandGerman135Text(n.characters);
            count++;
          } catch (_e) {}
        }
      }
      return { active: true, count: count };
    } else {
      var restored = 0;
      for (var entry of cachedPreviewBackups.entries()) {
        var id = entry[0], orig = entry[1];
        var node = typeof figma.getNodeByIdAsync === 'function'
          ? await figma.getNodeByIdAsync(id)
          : figma.getNodeById(id);
        if (node && node.type === 'TEXT') {
          try {
            await loadNodeFonts(node);
            node.characters = orig;
            restored++;
          } catch (_e) {}
        }
      }
      cachedPreviewBackups.clear();
      return { active: false, count: restored };
    }
  }

  function validateKey(raw) {
    var k = String(raw || '').trim().toUpperCase();
    if (/^(EAA1|FG1|BP1)[.-][A-Z0-9]{4,}[.-][A-Z0-9]{4,}/.test(k) && k.length >= 14) {
      var tier = k.indexOf('BP1') === 0 ? 'All-Access Suite (BP1)' : k.indexOf('FG1') === 0 ? 'Figma A11y Pro (FG1)' : 'EAA Guard Pro';
      return { valid: true, tier: tier, key: k };
    }
    return { valid: false, tier: 'free', key: '' };
  }

  if (typeof figma !== 'undefined' && figma.showUI) {
    figma.showUI(__html__, { width: 380, height: 600, themeColors: true });

    figma.clientStorage.getAsync(PRO_STORAGE_KEY).then(function (saved) {
      var v = validateKey(saved || '');
      figma.ui.postMessage({ type: 'init-state', pro: v.valid, tier: v.tier });
    }).catch(function () {
      figma.ui.postMessage({ type: 'init-state', pro: false, tier: 'free' });
    });

    figma.ui.onmessage = async function (msg) {
      if (!msg || !msg.type) return;

      if (msg.type === 'scan') {
        var rep = runScan();
        figma.ui.postMessage({ type: 'scan-result', report: rep });
        return;
      }

      if (msg.type === 'focus-node' && msg.nodeId) {
        var target = typeof figma.getNodeByIdAsync === 'function'
          ? await figma.getNodeByIdAsync(msg.nodeId)
          : figma.getNodeById(msg.nodeId);
        if (target) {
          figma.currentPage.selection = [target];
          figma.viewport.scrollAndZoomIntoView([target]);
        }
        return;
      }

      if (msg.type === 'fix-single' && msg.issueId && lastReport) {
        var found = lastReport.issues.find(function (x) { return x.id === msg.issueId; });
        if (found) {
          var ok = await applyFix(found);
          var updated = runScan();
          figma.ui.postMessage({ type: 'fix-done', fixedCount: ok ? 1 : 0, report: updated });
        }
        return;
      }

      if (msg.type === 'fix-all' && lastReport) {
        var savedKey = await figma.clientStorage.getAsync(PRO_STORAGE_KEY).catch(function () { return ''; });
        if (!validateKey(savedKey).valid) {
          figma.ui.postMessage({ type: 'pro-required', feature: 'Batch Auto-Fix All' });
          return;
        }
        var fixed = 0;
        for (var i = 0; i < lastReport.issues.length; i++) {
          if (lastReport.issues[i].autoFixable) {
            if (await applyFix(lastReport.issues[i])) fixed++;
          }
        }
        var fresh = runScan();
        figma.ui.postMessage({ type: 'fix-done', fixedCount: fixed, report: fresh });
        return;
      }

      if (msg.type === 'toggle-de-preview') {
        var res = await toggleGermanPreview(Boolean(msg.enable));
        figma.ui.postMessage({ type: 'de-preview-state', active: res.active, count: res.count });
        return;
      }

      if (msg.type === 'activate-license') {
        var v = validateKey(msg.key || '');
        if (v.valid) {
          await figma.clientStorage.setAsync(PRO_STORAGE_KEY, v.key);
          figma.ui.postMessage({ type: 'license-status', pro: true, tier: v.tier, message: 'Unlocked: ' + v.tier });
        } else {
          figma.ui.postMessage({ type: 'license-status', pro: false, tier: 'free', message: 'Invalid key format. Use EAA1-..., FG1...., or BP1....' });
        }
        return;
      }

      if (msg.type === 'clear-license') {
        await figma.clientStorage.deleteAsync(PRO_STORAGE_KEY);
        figma.ui.postMessage({ type: 'license-status', pro: false, tier: 'free', message: 'License cleared.' });
      }
    };
  }
})();
