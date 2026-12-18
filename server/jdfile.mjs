// Text extraction for locally-supplied JD files: .txt, .md, .pdf, .docx.
// Feeds the same `extractPosting` pipeline as scrape + manual paste.
import path from "node:path";

// pdf-parse's index.js runs a debug self-test on import; import the lib directly.
import pdfParse from "pdf-parse/lib/pdf-parse.js";
import mammoth from "mammoth";

const TEXT_EXT = new Set([".txt", ".md", ".markdown"]);

export async function extractTextFromFile({ filename, buffer }) {
  const ext = path.extname(filename || "").toLowerCase();
  let raw;
  if (TEXT_EXT.has(ext)) {
    raw = buffer.toString("utf8");
  } else if (ext === ".pdf") {
    const out = await pdfParse(buffer);
    raw = out?.text || "";
  } else if (ext === ".docx") {
    const out = await mammoth.extractRawText({ buffer });
    raw = out?.value || "";
  } else {
    throw new Error(`unsupported file type "${ext || filename}" — use .txt, .md, .pdf, or .docx`);
  }
  return normalize(raw);
}

function normalize(s) {
  if (!s) return "";
  return s
    .replace(/\r\n?/g, "\n")
    .replace(/ /g, " ")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
