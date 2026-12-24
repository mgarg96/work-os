// templates/render.js — browser-side renderer used by preview-cv.html / preview-cl.html.
//
// IMPORTANT: this file has a Node-side twin at server/render.mjs. If you change the
// output HTML / placeholder substitution / Phase 14-15 invariants here, mirror the
// change there.
//
// Public API (set on globalThis.TailorRender):
//   renderCV(tplString, profile, doc) → html string
//   renderCL(tplString, profile, doc) → html string
//   escapeHtml(str), stripMarkers(str)
//
// Profile shape: { name, headline?, contacts: [{label, value, href?}] }
// Doc CV shape:  { title, sections: [{id, name, entries: [Entry]}] }
// Doc CL shape:  { title, addressee, subject, body }

(function (root, factory) {
  const api = factory();
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else if (typeof window !== "undefined") root.TailorRender = api;
  else if (typeof globalThis !== "undefined") globalThis.TailorRender = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {

  function escapeHtml(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function stripMarkers(s) {
    if (!s) return "";
    return String(s).replace(/\[\+\s?/g, "").replace(/\s?\+\]/g, "");
  }

  function htmlText(s) { return escapeHtml(stripMarkers(s)); }

  function renderContacts(profile) {
    const contacts = (profile && profile.contacts) || [];
    return contacts.map(c => {
      const v = escapeHtml(c.value || "");
      return c.href
        ? '<a class="contact-item" href="' + escapeHtml(c.href) + '" target="_blank" rel="noreferrer">' + v + '</a>'
        : '<span class="contact-item">' + v + '</span>';
    }).join("");
  }

  function renderJobEntry(e, isProjects) {
    const role = htmlText(e.role || "");
    const org  = escapeHtml(e.org || "");
    const when = escapeHtml(e.when || "");
    const bullets = (e.bullets || []).map(b => '<li>' + htmlText(b) + '</li>').join("");
    const orgHtml = org ? ' <span class="entry-org">· ' + org + '</span>' : "";
    const whenHtml = isProjects || !when ? "" : '<div class="entry-when">' + when + '</div>';
    return ''
      + '<div class="entry">'
      +   '<div class="entry-head">'
      +     '<div><span class="entry-role">' + role + '</span>' + orgHtml + '</div>'
      +     whenHtml
      +   '</div>'
      +   (bullets ? '<ul class="bullets">' + bullets + '</ul>' : "")
      + '</div>';
  }

  function renderKvEntry(e, isSummary) {
    if (isSummary) {
      const v = (e.kvs && e.kvs[0] && e.kvs[0][1]) || "";
      return '<p class="summary">' + htmlText(v) + '</p>';
    }
    const rows = (e.kvs || []).map(function (pair) {
      return '<dt>' + escapeHtml(pair[0]) + '</dt><dd>' + htmlText(pair[1]) + '</dd>';
    }).join("");
    return '<dl class="kvs">' + rows + '</dl>';
  }

  function renderCvBody(profile, doc) {
    const sections = (doc && doc.sections) || [];
    const headline = (profile && profile.headline) || "";
    return sections.map(function (sec) {
      const isSummary = sec.id === "summary";
      const isProjects = sec.id === "projects";
      const entries = (sec.entries || []).map(function (e) {
        if (e.kvs) return renderKvEntry(e, isSummary);
        return renderJobEntry(e, isProjects);
      }).join("");
      // Summary section is always titled "About" — plain, body-styled.
      const title = isSummary ? "About" : (sec.name || sec.id);
      // Total experience beside the Experience heading (mirrors render.mjs;
      // the server computes profile.totalExperience from the profile).
      const meta = sec.id === "experience" && profile && profile.totalExperience
        ? ' <span class="sec-h-meta">' + escapeHtml(profile.totalExperience) + '</span>' : "";
      return '<section class="sec"><h2 class="sec-h">' + escapeHtml(title) + meta + '</h2>' + entries + '</section>';
    }).join("\n");
  }

  function renderClBody(doc) {
    const body = (doc && doc.body) || "";
    const paras = body.split(/\n{2,}/).map(function (s) { return s.trim(); }).filter(Boolean);
    return paras.map(function (p, i) {
      const cls = (i === paras.length - 1) ? "para signoff" : "para";
      return '<p class="' + cls + '">' + htmlText(p) + '</p>';
    }).join("\n");
  }

  function renderCV(tpl, profile, doc) {
    const headline = (profile && profile.headline) || (doc && doc.headline) || "";
    return String(tpl)
      .replace(/\{\{TITLE\}\}/g,    escapeHtml((doc && doc.title) || "CV"))
      .replace(/\{\{NAME\}\}/g,     escapeHtml((profile && profile.name) || ""))
      .replace(/\{\{HEADLINE\}\}/g, escapeHtml(headline))
      .replace(/\{\{CONTACTS\}\}/g, renderContacts(profile))
      .replace(/\{\{BODY\}\}/g,     renderCvBody(profile, doc));
  }

  function renderCL(tpl, profile, doc) {
    return String(tpl)
      .replace(/\{\{TITLE\}\}/g,     escapeHtml((doc && doc.title) || "Cover letter"))
      .replace(/\{\{NAME\}\}/g,      escapeHtml((profile && profile.name) || ""))
      .replace(/\{\{CONTACTS\}\}/g,  renderContacts(profile))
      .replace(/\{\{ADDRESSEE\}\}/g, escapeHtml((doc && doc.addressee) || ""))
      .replace(/\{\{SUBJECT\}\}/g,   escapeHtml((doc && doc.subject) || ""))
      .replace(/\{\{BODY\}\}/g,      renderClBody(doc));
  }

  return { renderCV, renderCL, escapeHtml, stripMarkers };
});
