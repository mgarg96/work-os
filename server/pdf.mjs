// HTML → PDF via Playwright Chromium. ATS normalization runs before render.
// Modeled on career-ops-new/scripts/generate-pdf.mjs but slimmed.
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { mkdir } from "node:fs/promises";

import { chromium } from "playwright";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "..");
const fontsDir = path.join(repoRoot, "fonts");

// Resolve relative ./fonts/ URLs to absolute file:// — Playwright won't
// fetch over the network for setContent() pages.
export function resolveFontUrls(html) {
  const baseUrl = pathToFileURL(fontsDir + path.sep).toString();
  return html
    .replace(/url\((['"]?)\.\/fonts\//g, (_, q) => `url(${q}${baseUrl}`)
    .replace(/url\((['"]?)fonts\//g, (_, q) => `url(${q}${baseUrl}`);
}

// ATS-safe character normalization: replaces typography that can break
// keyword scanners. Always operates on text outside <style>/<script>.
const REPLACEMENTS = [
  [/—/g, "-"],          // em-dash
  [/–/g, "-"],          // en-dash
  [/[“”]/g, '"'],  // smart double quotes
  [/[‘’]/g, "'"],  // smart single quotes
  [/…/g, "..."],        // horizontal ellipsis
  [/[​-‍﻿]/g, ""], // zero-widths + BOM
  [/ /g, " "],          // non-breaking space
];

export function atsNormalize(html) {
  // Mask <style> and <script> blocks so we don't replace inside them.
  const masks = [];
  let out = html.replace(/<(style|script)\b[^>]*>[\s\S]*?<\/\1>/gi, m => {
    masks.push(m);
    return `__MASK_${masks.length - 1}__`;
  });
  for (const [rx, val] of REPLACEMENTS) out = out.replace(rx, val);
  out = out.replace(/__MASK_(\d+)__/g, (_, i) => masks[Number(i)]);
  return out;
}

/**
 * Render an HTML string to a PDF file.
 * @param {string} html
 * @param {string} outPath - absolute path to write to
 * @param {object} [opts]
 * @param {"Letter"|"A4"} [opts.format]
 */
export async function renderPdf(html, outPath, opts = {}) {
  const format = opts.format || "Letter";
  await mkdir(path.dirname(outPath), { recursive: true });
  const normalized = atsNormalize(resolveFontUrls(html));
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1024, height: 1400 } });
    await page.setContent(normalized, { waitUntil: "networkidle" });
    await page.emulateMedia({ media: "screen" });
    await page.pdf({
      path: outPath,
      format,
      printBackground: true,
      margin: { top: "0.6in", right: "0.6in", bottom: "0.6in", left: "0.6in" },
    });
    return outPath;
  } finally {
    await browser.close();
  }
}
