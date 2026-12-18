// Role type: what kind of job an application is for. One of
//   "product" — Product Manager / product leadership (the default)
//   "ds"      — Deployment Strategist (business/product-minded, technical
//               enough that engineers trust them; owns a client's AI go-live)
//   "fde"     — Forward Deployed Engineer (engineering-minded, writes the
//               code at the client, with a product lens)
//
// Detected by the extractor (prompts/extract-posting.md → posting.roleType),
// confirmed or changed by the user in the wizard / editor, stored on the app
// record as `app.roleType`. The app's value wins over the cached posting's.
// Every generation prompt gets a "## Role type" block; the lens for each type
// lives in prompts/role-lens.md (included by every prompt that writes or
// scores against the posting).

export const ROLE_TYPES = ["product", "ds", "fde"];

export const ROLE_TYPE_LABEL = {
  product: "Product",
  ds: "Deployment Strategist",
  fde: "Forward Deployed Engineer",
};

export function normalizeRoleType(v) {
  const s = String(v || "").trim().toLowerCase();
  if (ROLE_TYPES.includes(s)) return s;
  if (/forward|fde|engineer/.test(s)) return "fde";
  if (/deploy|strateg|\bds\b/.test(s)) return "ds";
  return "";
}

// Title-only fallback for when the extractor gave nothing usable. Kept
// deliberately narrow: only titles that name the role outright.
export function roleTypeFromTitle(title) {
  const t = String(title || "").toLowerCase();
  if (/forward[\s-]*deployed[\s\w-]*engineer|\bfde\b|deployed (software )?engineer/.test(t)) return "fde";
  if (/deployment strateg|forward[\s-]*deployed|deployment lead|deployment manager|\bds\b/.test(t)) return "ds";
  return "";
}

// The role type an application should be written for.
export function resolveRoleType(posting, app) {
  return normalizeRoleType(app?.roleType)
    || normalizeRoleType(posting?.roleType)
    || roleTypeFromTitle(posting?.title || app?.role)
    || "product";
}

// Posting with the resolved role type stamped on, so every prompt that sees
// the posting JSON sees the same value as the block below.
export function withRoleType(posting, app) {
  if (!posting) return posting;
  return { ...posting, roleType: resolveRoleType(posting, app) };
}

export function pushRoleTypeBlock(lines, posting) {
  const rt = resolveRoleType(posting);
  lines.push(
    `## Role type: ${ROLE_TYPE_LABEL[rt]} (\`${rt}\`)`,
    "",
    rt === "product"
      ? "Apply the default rules. The Role-type lens adds nothing for `product`."
      : `Apply the \`${rt}\` section of the Role-type lens in the system prompt. Where it conflicts with a default rule, the lens wins; the truthfulness rules always win.`,
    "",
  );
}
