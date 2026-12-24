// server/render.mjs — Node-side renderer used by the PDF flow (server/pdf.mjs).
//
// IMPORTANT: this file has a browser twin at templates/render.js. If you change the
// output HTML / placeholder substitution / Phase 14-15 invariants here, mirror the
// change there (and vice versa). Logic is small and pure-string; duplication is
// cheaper than cross-environment ESM gymnastics.
//
// Public API (kept stable so server/routes/docs.mjs doesn't change):
//   renderCv(doc, profile, app)  → html string
//   renderCl(doc, profile, app)  → html string
//   stripMarkers(s)              → s   (also re-exported for tailor.mjs)
//
// Internally maps our YAML profile shape:
//   { personal: { fullName, headline, email, phone, location, links: [{label, url}] } }
// to the renderer's contract:
//   { name, headline, contacts: [{label, value, href?}] }
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "..");
const templatesDir = path.join(repoRoot, "templates");

// Templates are tiny (~3 KB each) and only re-read on approve; skip the cache
// so editing templates/*.html on a running dev server takes effect immediately.
async function loadTemplate(filename) {
  return readFile(path.join(templatesDir, filename), "utf8");
}

// ---- Pure helpers (must match templates/render.js verbatim) ----

export function stripMarkers(s) {
  if (!s) return "";
  return String(s).replace(/\[\+\s?/g, "").replace(/\s?\+\]/g, "");
}

function escapeHtml(s) {
  return String(s == null ? "" : s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function htmlText(s) { return escapeHtml(stripMarkers(s)); }

// ---- Profile adapter (Node-only — the browser previews build contacts inline) ----

function profileToTplProfile(profile) {
  const p = (profile && profile.personal) || {};
  const contacts = [];
  if (p.location) contacts.push({ label: "Location", value: p.location });
  if (p.email)    contacts.push({ label: "Email",    value: p.email, href: "mailto:" + p.email });
  if (p.phone)    contacts.push({ label: "Phone",    value: p.phone });
  for (const l of (p.links || [])) {
    if (!l || !l.url) continue;
    const display = String(l.url).replace(/^https?:\/\//, "");
    const href = /^https?:\/\//.test(l.url) ? l.url : "https://" + l.url;
    contacts.push({ label: l.label || "Link", value: display, href });
  }
  return {
    name: p.fullName || "",
    headline: p.headline || "",
    contacts,
    totalExperience: totalExperienceLabel(profile && profile.experience),
  };
}

// "8+ years": whole years since the earliest role in the profile started
// (every role, not only those on this CV). Shown beside the Experience
// heading. Empty when no start date can be read.
export function totalExperienceLabel(experience, now = new Date()) {
  let first = Infinity;
  for (const e of (experience || [])) {
    const t = Date.parse("1 " + String((e && e.from) || "").trim());
    if (!Number.isNaN(t)) first = Math.min(first, t);
  }
  if (!Number.isFinite(first)) return "";
  const years = Math.floor((now.getTime() - first) / (365.25 * 24 * 3600 * 1000));
  return years >= 1 ? years + "+ years" : "";
}

// ---- Body composers (mirror templates/render.js) ----

function renderContacts(tplProfile) {
  return (tplProfile.contacts || []).map(c => {
    const v = escapeHtml(c.value || "");
    return c.href
      ? `<a class="contact-item" href="${escapeHtml(c.href)}" target="_blank" rel="noreferrer">${v}</a>`
      : `<span class="contact-item">${v}</span>`;
  }).join("");
}

function renderJobEntry(e, isProjects) {
  const role = htmlText(e.role || "");
  const org  = escapeHtml(e.org || "");
  const when = escapeHtml(e.when || "");
  const bullets = (e.bullets || []).map(b => `<li>${htmlText(b)}</li>`).join("");
  const orgHtml = org ? ` <span class="entry-org">· ${org}</span>` : "";
  const whenHtml = isProjects || !when ? "" : `<div class="entry-when">${when}</div>`;
  return `
    <div class="entry">
      <div class="entry-head">
        <div><span class="entry-role">${role}</span>${orgHtml}</div>
        ${whenHtml}
      </div>
      ${bullets ? `<ul class="bullets">${bullets}</ul>` : ""}
    </div>`;
}

function renderKvEntry(e, isSummary) {
  if (isSummary) {
    const v = e.kvs?.[0]?.[1] || "";
    return `<p class="summary">${htmlText(v)}</p>`;
  }
  const rows = (e.kvs || []).map(([k, v]) => `<dt>${escapeHtml(k)}</dt><dd>${htmlText(v)}</dd>`).join("");
  return `<dl class="kvs">${rows}</dl>`;
}

function renderCvBody(tplProfile, doc) {
  const sections = doc.sections || [];
  const headline = tplProfile.headline || "";
  return sections.map(sec => {
    const isSummary = sec.id === "summary";
    const isProjects = sec.id === "projects";
    const entries = (sec.entries || []).map(e => {
      if (e.kvs) return renderKvEntry(e, isSummary);
      return renderJobEntry(e, isProjects);
    }).join("");
    const title = isSummary ? "About" : (sec.name || sec.id);
    const meta = sec.id === "experience" && tplProfile.totalExperience
      ? ` <span class="sec-h-meta">${escapeHtml(tplProfile.totalExperience)}</span>` : "";
    return `<section class="sec"><h2 class="sec-h">${escapeHtml(title)}${meta}</h2>${entries}</section>`;
  }).join("\n");
}

function renderClBody(doc) {
  const paras = String(doc.body || "").split(/\n{2,}/).map(s => s.trim()).filter(Boolean);
  return paras.map((p, i) => {
    const cls = i === paras.length - 1 ? "para signoff" : "para";
    return `<p class="${cls}">${htmlText(p)}</p>`;
  }).join("\n");
}

// ---- Public API ----

export async function renderCv(doc, profile, _app) {
  const tpl = await loadTemplate("cv-template.html");
  const tplProfile = profileToTplProfile(profile);
  return tpl
    .replace(/\{\{TITLE\}\}/g,    escapeHtml(doc.title || "CV"))
    .replace(/\{\{NAME\}\}/g,     escapeHtml(tplProfile.name))
    .replace(/\{\{HEADLINE\}\}/g, escapeHtml(tplProfile.headline))
    .replace(/\{\{CONTACTS\}\}/g, renderContacts(tplProfile))
    .replace(/\{\{BODY\}\}/g,     renderCvBody(tplProfile, doc));
}

export async function renderCl(doc, profile, _app) {
  const tpl = await loadTemplate("cl-template.html");
  const tplProfile = profileToTplProfile(profile);
  return tpl
    .replace(/\{\{TITLE\}\}/g,     escapeHtml(doc.title || "Cover letter"))
    .replace(/\{\{NAME\}\}/g,      escapeHtml(tplProfile.name))
    .replace(/\{\{CONTACTS\}\}/g,  renderContacts(tplProfile))
    .replace(/\{\{ADDRESSEE\}\}/g, escapeHtml(doc.addressee || ""))
    .replace(/\{\{SUBJECT\}\}/g,   escapeHtml(doc.subject || ""))
    .replace(/\{\{BODY\}\}/g,      renderClBody(doc));
}
