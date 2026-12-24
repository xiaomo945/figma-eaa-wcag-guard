# Figma Community Submission Checklist - EXP-002 (`EAA WCAG 2.2 & DE/JA 135% Overflow Guard`)

- **Project Path**: `E:\hippo-next-venture\figma-eaa-plugin\`
- **Track**: Track B (`tryouraitools.com`, 100% isolated, zero Track A references)
- **Privacy Tier**: `networkAccess.allowedDomains = ["none"]` (100% offline inside Figma QuickJS sandbox)

## 1. Ready-to-Paste Figma Community Listing Copy

- **Plugin Name**: `EAA WCAG 2.2 & DE/JA 135% Overflow Guard`
- **Tagline (<= 100 chars)**: `1-click EU 2027 EAA WCAG 2.2 AA contrast audit + 135% German/Japanese overflow detector (100% local)`
- **Category**: `Accessibility` / `Design Systems`
- **Tags**: `accessibility`, `wcag`, `eaa`, `contrast`, `localization`
- **Support Contact**: `support@tryouraitools.com`
- **Website / Pro Upgrade Hub**: `https://tryouraitools.com/kit/`
- **Direct Creem Pro Checkout**: `https://www.creem.io/product/prod_4dHUsHsq5H4NTXwuCHl3T4`

### Description (Copy-Paste Ready)
Prepare your Figma frames for the European Accessibility Act (EAA) and European/Asian localization in one click, with zero cloud uploads.

**Free Features (100% Offline):**
- **WCAG 2.2 AA Text Contrast Audit**: Automatically resolves layered parent fill opacity and checks normal (`4.5:1`) and large/bold (`3.0:1`) thresholds.
- **135% German & Japanese Overflow Detector**: Flags fixed-width text frames, single-line buttons, and clipping containers that break when localized to German (+35%) or Japanese CJK layouts.
- **Non-Destructive DE 135% Canvas Stress Preview**: Toggle +35% expansion directly on canvas and restore original copy in 1 click.
- **WCAG 2.2 SC 2.5.8 Target Size Check**: Flags interactive buttons/icons smaller than `24x24px`.
- **1-Click Layer Locate & Single-Layer Auto-Fix**: Jump directly to failing layers and test automatic nearest-AA color fixes.

**Pro Features ($69 one-time, Commercial Agency License via Creem `FG1` / TryOurAITools.com):**
- **1-Click Batch Auto-Fix All**: Automatically repairs all failing text contrast colors and clipped fixed-width boxes across your selection.
- **Executive Compliance Export (CSV + Printable PDF Report)**: Export full UTF-8 BOM CSV for Jira/Excel and stakeholder-ready EU EAA audit reports.

**Privacy & Security:**
Runs 100% locally in Figma with `allowedDomains: ["none"]`. Zero telemetry, zero external API calls, zero design files leave your device.

## 2. Included Files & Assets
- [x] `manifest.json` (Figma Plugin API `1.0.0`, `documentAccess: "dynamic-page"`, `allowedDomains: ["none"]`)
- [x] `code.js` (Zero-dependency QuickJS sandbox controller)
- [x] `ui.html` (Stripe x Linear `380x600` Figma theme-aware UI)
- [x] `core.js` & `tests/core.test.mjs` (Automated unit + mock Figma sandbox test suite)
- [x] `assets/icon-128.png` (`128x128` Figma Community plugin icon)
- [x] `assets/cover-1920x960.png` (`1920x960` Figma Community cover banner)

## 3. Manual Publishing Steps in Figma Desktop (3 Minutes)
1. Open **Figma Desktop** -> `Plugins` -> `Development` -> `Import plugin from manifest...` -> select `E:\hippo-next-venture\figma-eaa-plugin\manifest.json`.
2. Run plugin on any sample frame, verify 1-click Scan, Locate, DE 135% toggle, and Free sample CSV export.
3. Click `Plugins` -> `Development` -> `Manage plugins in development` -> `...` -> `Publish`.
4. Upload `assets/icon-128.png` and `assets/cover-1920x960.png`, paste metadata above, set Support Email `support@tryouraitools.com`, and submit for Figma Community review.
