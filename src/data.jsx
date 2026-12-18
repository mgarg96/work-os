// Seed data + persistence layer for customprofile.work
// Everything is stored in localStorage under STORE_KEY.

const STORE_KEY = "cpw.state.v1";

// ---- Seed data ---------------------------------------------------

const SEED = () => {
  const now = Date.now();
  const m = (mins) => new Date(now - mins * 60000).toISOString();
  const h = (hours) => new Date(now - hours * 3600000).toISOString();
  const d = (days) => new Date(now - days * 86400000).toISOString();

  const profile = {
    personal: {
      fullName: "Madhur Garg",
      headline: "Head of Product, Datalabs · Inc42 · PLG SaaS, AI/RAG, founder-shaped",
      email: "madhur@madhurgarg.com",
      phone: "+91 98100 22221",
      location: "Delhi, India · Open to remote",
      links: [
        {label: "Portfolio", url: "https://madhurgarg.com"},
        {label: "LinkedIn", url: "linkedin.com/in/madhurgarg"},
        {label: "GitHub", url: "github.com/madhurgarg"},
        {label: "Read.cv", url: "read.cv/madhurgarg"},
      ],
    },
    experience: [
      {
        id: "inc42",
        role: "Head of Product, Datalabs",
        org: "Inc42 Media",
        location: "Delhi, India",
        from: "Jan 2024",
        to: "Present",
        summary: "Conceptualized, launched, and scaled Inc42 Datalabs — India's #1 Startup Intelligence Platform — from zero into a revenue-generating SaaS product. PLG-driven, AI-augmented (Ask Datalabs with GPT + RAG), zero ad spend.",
        bullets: [
          "Generated 50L+ ARR with 200K+ monthly visits and 50K+ MAU at 30% MoM retention — entirely PLG-driven, zero ad spend, within 2 years.",
          "Built and lead a 10-person cross-functional team across product, engineering (Go + Next.js), AI/data pipeline, QA, design, growth, and data.",
          "Architected the full stack: Next.js on Vercel, Go on Azure, MySQL + Elasticsearch (5 indices) + Redis, BigQuery → PySpark → PostgreSQL → Kafka data pipeline.",
          "Built Ask Datalabs AI — conversational intelligence using GPT-5.2 + Vector RAG + Elasticsearch + Perplexity Sonar for Scout Reports and cited Q&A.",
          "Designed PLG monetization (14-day reverse Pro trial, tiered credit system, Free/Pro/Team) and a 42-event analytics framework across PostHog, Customer.io, GA4.",
        ],
      },
      {
        id: "shopclips",
        role: "CEO, Co-founder",
        org: "ShopClips",
        location: "Gurgaon, India",
        from: "Dec 2022",
        to: "Dec 2023",
        summary: "Founded a Shopify app that brought short shoppable video to D2C product pages. 50 D2C brands, INR 50L raised. Ceased operations after one year when funded incumbents and the AI-driven shift in SaaS funding made venture-scale returns unviable.",
        bullets: [
          "Onboarded 50 D2C brands as customers — 20 in the first 3 months, 30 more in the next 2 (pre-Diwali surge).",
          "Secured INR 50L in funding from a BITS Pilani alum running a tech agency in Chennai who shared the product vision.",
          "Built a Shopify app with short shoppable clips + Instagram-style stories with near-zero additional page-load cost (progressive video loading on CloudFront CDN).",
          "Led full-stack founder execution: product architecture, GTM through D2C offline events, fundraising, hiring, sales, and the shutdown decision.",
        ],
      },
      {
        id: "sharechat",
        role: "Product Manager, Real Money Gaming (Jeet11)",
        org: "ShareChat",
        location: "Bangalore, India",
        from: "Oct 2020",
        to: "Oct 2022",
        summary: "Built and scaled Jeet11 — ShareChat's fantasy sports platform — from 1Cr to 30Cr monthly GMV through a 10,000+ retail outlet network across 50+ cities. Joined as Business Analyst, promoted to Product Manager skipping one level.",
        bullets: [
          "Scaled Jeet11 GMV from 1Cr to 30Cr/month (30× in 24 months) at sustained 20% MoM growth.",
          "Built and managed a 10,000+ retail-outlet network across 10+ states and 50+ cities — cracked a ~Rs 100 CAC, 5× cheaper than Dream11's digital acquisition.",
          "Enabled closed-rooms recharges for ShareChat's 160M+ MAU platform — making the RMG vertical a primary revenue lever for the parent company, not just a standalone P&L.",
          "Designed cross-platform distribution flows across ShareChat (160M+ MAU) and Moj, plus creator campaigns and ad integrations; co-led a 1,000–1,500 field force.",
          "Promoted from Business Analyst to Product Manager in ~1.5 years — skipping one level — on the back of unit-economics models and operational dashboards.",
        ],
      },
      {
        id: "viacom18",
        role: "Senior Business Analyst, Data Science & Product",
        org: "Viacom18",
        location: "Mumbai, India",
        from: "Jul 2018",
        to: "Oct 2020",
        summary: "First intern from BITS Pilani to receive a PPO. Built the foundational analytical rigor that underpins every later role, working with 50TB+ of viewership data across Colors TV, MTV India, and Voot.",
        bullets: [
          "Won 'Most Innovative Idea' award for an industry-first TV-digital audience overlap framework — a CEO-led initiative built solo, analyzing 50TB+ data.",
          "Contributed to the Voot Select launch (1L paying subscribers in week 1, 40% monthly renewal) through data-informed content strategy and localization.",
          "Drove 30% improvement in CTR conversion for brand campaigns; led content localization across multiple Indian languages for Tier-2/3 reach.",
          "Delivered content insight dashboards for Roadies, Love School, Splitsvilla, KKK — adopted across the org.",
        ],
      },
    ],
    education: [
      {
        id: "edu-bits",
        school: "BITS Pilani",
        degree: "B.E., Computer Science",
        from: "2014",
        to: "2018",
        notes: "First intern from the placement cohort to receive a PPO at Viacom18.",
      },
    ],
    skills: {
      "Product": ["Product strategy & roadmap", "PLG / reverse trials / freemium", "Zero-to-one", "B2B SaaS", "B2C marketplaces", "Subscription monetization"],
      "AI & Data": ["RAG / vector search", "GPT-class LLMs", "Elasticsearch", "BigQuery", "PySpark", "PostgreSQL", "Kafka", "Audience analytics", "Unit economics"],
      "Engineering": ["Go", "Next.js / React", "TypeScript", "MySQL", "Redis", "Vercel / Azure / GCP", "Shopify app dev", "CloudFront CDN"],
      "Growth & Ops": ["Offline distribution networks", "Founder-led GTM", "Sales & enterprise onboarding", "PostHog / GA4 / Customer.io", "OKRs / SLAs", "Field-force ops"],
      "Leadership": ["Cross-functional teams (10+)", "Hiring & onboarding", "Vendor / agency partnerships", "Investor relations"],
    },
    projects: [
      {
        id: "proj-datalabs",
        name: "Inc42 Datalabs — India's #1 Startup Intelligence Platform",
        url: "inc42.com/datalabs",
        summary: "73K+ companies, 4K+ investors, 23K+ funding rounds, 2K+ acquisitions. PLG, zero ad spend, 50L+ ARR in 2 years.",
      },
      {
        id: "proj-ask-datalabs",
        name: "Ask Datalabs (GPT + RAG)",
        url: "inc42.com/datalabs",
        summary: "Conversational intelligence over the Inc42 corpus — Scout Reports, sector analysis, cited Q&A, built on GPT-5.2 + Vector RAG + Elasticsearch + Perplexity Sonar.",
      },
    ],
    notes: `Open to senior product / Founder's Office / Head of Product roles in B2B SaaS, AI-augmented data products, or PLG companies. Particularly drawn to roles where product, data infra, and GTM are owned by the same person — that's where I'm sharpest.

Hands-on across the stack: comfortable scoping pipelines (BigQuery → PySpark → PostgreSQL → Kafka), shipping product (Next.js + Go), and running enterprise sales calls in the same week. Background spans India's largest platforms (ShareChat, Viacom18) and a founder chapter (ShopClips).

Killed ShopClips after a year — proud of the kill. Honest about what worked and what didn't; happy to walk through the Inc42 0→50L ARR path or the ShareChat 1Cr→30Cr GMV path in detail.

Targeting senior/Head-of-Product compensation; details flexible for the right team. Open to remote or Delhi-based; willing to travel for offline GTM if that's part of the role.`,
  };

  const applications = [
    {
      id: "app_anth",
      role: "Forward-Deployed Engineer",
      company: "Anthropic",
      location: "San Francisco · Remote OK",
      salary: "$210–280k",
      type: "Full-time · Senior",
      url: "https://www.linkedin.com/jobs/view/3987234112",
      source: "LinkedIn",
      stage: "drafting",
      fit: 94,
      createdAt: m(8),
      updatedAt: m(2),
      submittedAt: null,
      pinned: true,
      jobDescription: `We're hiring forward-deployed engineers to work directly with Anthropic's largest customers — embedded with their teams, owning the gap between "the model gives plausible answers" and "this is in production and shipping value every day."

You'll spend a lot of time on-site (or on Zoom) with customer engineers and operators. You'll write code. You'll also write a lot of internal memos. You'll bring back what you learn to the model team.

What we're looking for:
— 5+ years writing production Python (or equivalent).
— Customer-zero fluency: you can sit through a four-hour ride-along and come back with a list of three things to ship by Friday.
— Distributed systems experience — you've owned an on-call rotation.
— The judgment to say "this isn't ready."
— Comfort with ambiguity — many days you'll be the only Anthropic person in the room.

Bonus: experience with insurance, freight, healthcare, or other "messy enterprise" domains.`,
      requirements: [
        "5+ years production Python",
        "Customer-facing engineering experience",
        "On-call / distributed systems",
        "Comfort with ambiguity",
      ],
      cv: { docId: "doc_cv_anth" },
      coverLetter: { docId: "doc_cl_anth" },
    },
    {
      id: "app_linear",
      role: "Senior Product Designer, Editor",
      company: "Linear",
      location: "Remote (Americas / EU)",
      salary: "$180–220k",
      type: "Full-time · Senior",
      url: "https://www.linkedin.com/jobs/view/3982118099",
      source: "LinkedIn",
      stage: "drafting",
      fit: 88,
      createdAt: h(2),
      updatedAt: m(38),
      submittedAt: null,
      jobDescription: `Linear is looking for a senior product designer to own the editor experience — the surface where most Linear users spend most of their time. You'll work alongside the issues team and partner closely with engineering on a near-zero-defect bar.

You bring craft. You sweat the typography. You can build in Figma, prototype in Framer, and read enough TypeScript to push your own copy fixes. You have shipped a real product to real users. You disagree with us, gracefully, in writing.`,
      requirements: [
        "5+ years senior IC design",
        "Shipped editor / text-heavy interfaces",
        "Strong writing",
        "Reads code",
      ],
      cv: { docId: "doc_cv_linear" },
      coverLetter: { docId: "doc_cl_linear" },
    },
    {
      id: "app_granola",
      role: "Founding Designer",
      company: "Granola",
      location: "NYC · Hybrid (3 days)",
      salary: "$170–210k + 0.4–0.8%",
      type: "Full-time · Founding",
      url: "https://www.linkedin.com/jobs/view/3978899014",
      source: "LinkedIn",
      stage: "ready",
      fit: 91,
      createdAt: h(20),
      updatedAt: h(3),
      submittedAt: null,
      jobDescription: "Founding designer for an AI-native notetaker. You'll own the entire surface area of the product. Series A, 12 people, in NYC.",
      requirements: ["Founding / 0→1 experience", "Comfort with AI tooling", "NYC-based or willing to be there 3d/wk"],
      cv: { docId: "doc_cv_granola" },
      coverLetter: { docId: "doc_cl_granola" },
    },
    {
      id: "app_vercel",
      role: "Design Engineer",
      company: "Vercel",
      location: "Remote",
      salary: "$200–250k",
      type: "Full-time · Senior",
      url: "https://www.linkedin.com/jobs/view/3974012998",
      source: "LinkedIn",
      stage: "submitted",
      fit: 92,
      createdAt: d(2),
      updatedAt: d(2),
      submittedAt: d(2),
      jobDescription: "Design engineer for the dashboard team. You build it.",
      requirements: ["TypeScript + React", "Strong design taste", "Shipped in production"],
      cv: { docId: "doc_cv_vercel" },
      coverLetter: { docId: "doc_cl_vercel" },
    },
    {
      id: "app_notion",
      role: "Product Designer, Foundations",
      company: "Notion",
      location: "SF · Hybrid",
      salary: "$190–230k",
      type: "Full-time · Senior",
      url: "https://www.linkedin.com/jobs/view/3964001112",
      source: "LinkedIn",
      stage: "submitted",
      fit: 89,
      createdAt: d(3),
      updatedAt: d(3),
      submittedAt: d(3),
      jobDescription: "Foundations team owns Notion's design system, typography, and core building blocks.",
      requirements: ["Design systems experience", "5+ years senior IC"],
      cv: { docId: "doc_cv_notion" },
      coverLetter: { docId: "doc_cl_notion" },
    },
    {
      id: "app_figma",
      role: "Senior Designer, Dev Mode",
      company: "Figma",
      location: "SF / NYC · Hybrid",
      salary: "$210–250k",
      type: "Full-time · Senior",
      url: "https://www.linkedin.com/jobs/view/3950778821",
      source: "LinkedIn",
      stage: "interview",
      fit: 0,
      createdAt: d(8),
      updatedAt: d(1),
      submittedAt: d(7),
      interviewAt: d(-2), // 2 days from now
      jobDescription: "Dev Mode is the bridge between design and code. You'll work with the platform team on token sync, code generation, and inspect surfaces.",
      requirements: ["Design + engineering literacy", "Tooling product experience"],
      cv: { docId: "doc_cv_figma" },
      coverLetter: { docId: "doc_cl_figma" },
    },
    {
      id: "app_stripe",
      role: "Product Designer, Atlas",
      company: "Stripe",
      location: "Remote (US)",
      salary: "$200–240k",
      type: "Full-time · Senior",
      url: "https://www.linkedin.com/jobs/view/3942100918",
      source: "LinkedIn",
      stage: "interview",
      fit: 84,
      createdAt: d(14),
      updatedAt: d(2),
      submittedAt: d(11),
      cv: { docId: "doc_cv_stripe" },
      coverLetter: { docId: "doc_cl_stripe" },
    },
    {
      id: "app_replit",
      role: "Senior Product Designer",
      company: "Replit",
      location: "Remote",
      salary: "—",
      type: "Full-time",
      url: "https://www.linkedin.com/jobs/view/3920998100",
      source: "LinkedIn",
      stage: "closed",
      fit: 78,
      createdAt: d(22),
      updatedAt: d(5),
      submittedAt: d(20),
      closeReason: "Rejected · auto-reply",
      cv: { docId: "doc_cv_replit" },
      coverLetter: { docId: "doc_cl_replit" },
    },
    {
      id: "app_arc",
      role: "Product Designer (Browser)",
      company: "The Browser Company",
      location: "NYC · Hybrid",
      salary: "$180–220k",
      type: "Full-time · Senior",
      url: "https://www.linkedin.com/jobs/view/3899220011",
      source: "LinkedIn",
      stage: "closed",
      fit: 71,
      createdAt: d(28),
      updatedAt: d(10),
      submittedAt: d(26),
      closeReason: "Withdrew · NYC relocation off the table",
      cv: { docId: "doc_cv_arc" },
      coverLetter: { docId: "doc_cl_arc" },
    },
  ];

  // CV + cover letter documents per application — keyed by docId.
  // Cover-letter and CV bodies use a small "diff" markup: text wrapped in
  // [+ ... +] is a tailored insertion shown as a green highlight in the editor.

  const documents = {
    // ====== Anthropic ======
    "doc_cl_anth": {
      type: "cover-letter",
      appId: "app_anth",
      title: "Cover letter — Anthropic",
      addressee: "Anthropic Hiring · careers@anthropic.com",
      subject: "FDE application — Madhur Garg",
      body: [
        "Hi Anthropic team,",
        "Two weeks ago I helped a logistics customer go from \"the model gives plausible answers\" to \"the model is shipping invoices to the right warehouse\" — and what made the difference wasn't the model, it was [+the seven hours I spent in their warehouse with their dispatcher+]. That's the work I want to be doing full-time.",
        "I've been a [+forward-deployed-style engineer in everything but title+] at Postscript for the last two years: writing the integration code, sitting with the customer, owning the gap between their goal and our product. I've shipped to insurance, freight, and one very patient hospital network. [+The Anthropic posting reads like a description of the role I've been doing+], with a model I'd actually be proud to deploy.",
        "A few specifics from the posting:",
        "— Customer-zero fluency. I can sit through a four-hour ride-along and come back with a list of three things to ship by Friday.\n— Python + production muscle. [+Five years, mostly building the unsexy glue.+]\n— The judgment to say \"this isn't ready.\" I have killed two of my own projects in the last year. I think this is good.",
        "Happy to share the warehouse story in detail, or skip the call and just write code with you for a day.",
        "— Madhur",
      ].join("\n\n"),
      versions: [
        {id: "v3", label: "v3 — current", at: m(2), word: 312, note: "Tightened the warehouse opener; cut the 'I've always been curious' line."},
        {id: "v2", label: "v2", at: m(28), word: 348, note: "Generated draft with FDE-specific language."},
        {id: "v1", label: "v1 — initial", at: m(38), word: 286, note: "First pass from base context."},
      ],
    },
    "doc_cv_anth": {
      type: "cv",
      appId: "app_anth",
      title: "CV — Anthropic FDE",
      versions: [
        {id: "v2", label: "v2 — current", at: m(4), word: 612, note: "Rewrote Postscript bullet to lead with customer-deployment language."},
        {id: "v1", label: "v1 — generated", at: m(32), word: 588, note: "Initial tailoring."},
      ],
      // structured bullets with optional [+...+] tailored markers
      sections: [
        {
          id: "experience",
          name: "Experience",
          entries: [
            {
              role: "Senior Product Designer · [+Forward-deployed for enterprise customers+]",
              org: "Postscript",
              when: "Mar 2023 — Present",
              bullets: [
                "Lead designer for the Conversations workspace — agent inbox, automations, and analytics.",
                "[+Spent ~30% of every quarter on customer-zero deployments+] — embedded with logistics, insurance, and one hospital network.",
                "Drove the move from 12-column Bootstrap to a token-driven design system — adopted by 14 squads in 5 months.",
                "Owned an on-call rotation for the inbox surface (1.4M conversations/wk).",
              ],
            },
            {
              role: "Product Designer",
              org: "Razorpay",
              when: "Jul 2020 — Feb 2023",
              bullets: [
                "Took Rize (SMB payroll) from a Figma sketch to GA in 9 months; first 1,200 merchants in Q1.",
                "[+Killed two adjacent projects+] mid-build when discovery showed the win wasn't there. Both kills are on my one-pager if you'd like to see them.",
              ],
            },
          ],
        },
        {
          id: "skills",
          name: "Skills",
          entries: [{
            kvs: [
              ["Production languages", "[+Python (5y)+], TypeScript, Go-curious"],
              ["Tools", "Linear, Figma, Framer, Storybook, Playwright"],
              ["Methods", "Customer-zero deploys, JTBD, service blueprints"],
            ],
          }],
        },
      ],
    },

    // ====== Linear ======
    "doc_cl_linear": {
      type: "cover-letter",
      appId: "app_linear",
      title: "Cover letter — Linear",
      addressee: "Linear · jobs@linear.app",
      subject: "Senior Product Designer, Editor — Madhur Garg",
      body: [
        "Hi Linear,",
        "I have been [+a Linear power user since the closed beta+], and the editor is the surface I touch most days — issue body, doc, comment, all of it. The fact that you're hiring a designer specifically for the editor is the most interesting design role I have seen this year.",
        "I'm a senior IC designer who [+sweats the typography and reads enough TypeScript to push my own copy fixes+]. At Postscript I lead the Conversations workspace and ship into a near-zero-defect bar — that part of the brief I read three times and nodded at.",
        "Things I would want to talk about:",
        "— [+How block-edit affordances change at small widths.+] Linear's mobile editor is the one I use least, and I have opinions.\n— Token-driven type ramps for editor content vs. UI chrome.\n— The interplay of slash commands and selection menus.",
        "I disagree, gracefully, in writing. Happy to send a sample.",
        "— Madhur",
      ].join("\n\n"),
      versions: [
        {id: "v2", label: "v2 — current", at: m(38), word: 244, note: "Added the mobile-editor specific."},
        {id: "v1", label: "v1 — generated", at: h(2), word: 268, note: "Initial draft."},
      ],
    },
    "doc_cv_linear": {
      type: "cv",
      appId: "app_linear",
      title: "CV — Linear",
      versions: [{id: "v1", label: "v1 — current", at: h(2), word: 590, note: "Initial tailoring."}],
      sections: [
        {
          id: "experience",
          name: "Experience",
          entries: [
            {
              role: "Senior Product Designer",
              org: "Postscript",
              when: "Mar 2023 — Present",
              bullets: [
                "Lead designer for the Conversations workspace — [+text-heavy editor surfaces (composer, message body, internal notes)+].",
                "Drove the move from Bootstrap to a token-driven design system, adopted by 14 squads in 5 months.",
                "Hired and onboarded 3 product designers; ran a weekly critique that became a company ritual.",
              ],
            },
          ],
        },
      ],
    },

    // ====== Granola ======
    "doc_cl_granola": {
      type: "cover-letter",
      appId: "app_granola",
      title: "Cover letter — Granola",
      addressee: "Granola Hiring",
      subject: "Founding Designer — Madhur Garg",
      body: [
        "Hi team,",
        "I've been [+a daily Granola user since June+] — it's the only AI-notetaker I haven't quietly uninstalled after a fortnight. The fact that the editor is yours, not a wrapper around someone else's, is the reason.",
        "I've done [+founding / 0→1 work twice+] — once at Razorpay (Rize) and once at a smaller startup most people haven't heard of. I know what it feels like when the design surface is also the spec, and I know how to keep that loop tight without skipping research.",
        "I am Bengaluru-based but [+have been in NYC for ~6 weeks/year for the last three years+] and would happily formalize that. Let's talk.",
        "— Madhur",
      ].join("\n\n"),
      versions: [{id: "v1", label: "v1 — current", at: h(3), word: 198, note: "Initial draft."}],
    },
    "doc_cv_granola": {
      type: "cv", appId: "app_granola", title: "CV — Granola",
      versions: [{id: "v1", label: "v1 — current", at: h(3), word: 540}],
      sections: [{id: "experience", name: "Experience", entries: [{
        role: "Senior Product Designer", org: "Postscript", when: "Mar 2023 — Present",
        bullets: ["Lead designer; shipped the inbox v3.", "[+Built and killed two greenfield projects.+]"],
      }]}],
    },

    // Stub documents for the rest (read-only references)
    "doc_cl_vercel":  {type: "cover-letter", appId: "app_vercel",  title: "Cover letter — Vercel",  body: "Hi Vercel team,\n\nThe dashboard is the surface I look at most days when I am shipping…\n\n— Madhur", versions: [{id: "v2", label: "v2 — sent", at: d(2), word: 232}]},
    "doc_cv_vercel":  {type: "cv", appId: "app_vercel", title: "CV — Vercel", versions: [{id: "v2", label: "v2 — sent", at: d(2), word: 580}], sections: []},
    "doc_cl_notion":  {type: "cover-letter", appId: "app_notion", title: "Cover letter — Notion", body: "Hi Notion,\n\nFoundations is the team whose work I notice last…\n\n— Madhur", versions: [{id: "v1", label: "v1 — sent", at: d(3), word: 220}]},
    "doc_cv_notion":  {type: "cv", appId: "app_notion", title: "CV — Notion", versions: [{id: "v1", label: "v1 — sent", at: d(3), word: 590}], sections: []},
    "doc_cl_figma":   {type: "cover-letter", appId: "app_figma", title: "Cover letter — Figma", body: "Hi Figma,\n\nDev Mode is the bridge between design and code…\n\n— Madhur", versions: [{id: "v3", label: "v3 — sent", at: d(7), word: 248}, {id: "v2", at: d(7.5), word: 260}, {id: "v1", at: d(8), word: 240}]},
    "doc_cv_figma":   {type: "cv", appId: "app_figma", title: "CV — Figma", versions: [{id: "v2", at: d(7), word: 600}, {id: "v1", at: d(8), word: 580}], sections: []},
    "doc_cl_stripe":  {type: "cover-letter", appId: "app_stripe", title: "Cover letter — Stripe", body: "Hi Stripe,\n\nAtlas is the corner of Stripe I pay closest attention to…\n\n— Madhur", versions: [{id: "v1", at: d(11), word: 215}]},
    "doc_cv_stripe":  {type: "cv", appId: "app_stripe", title: "CV — Stripe", versions: [{id: "v1", at: d(11), word: 570}], sections: []},
    "doc_cl_replit":  {type: "cover-letter", appId: "app_replit", title: "Cover letter — Replit", body: "Hi Replit team,\n\n…\n\n— Madhur", versions: [{id: "v1", at: d(20), word: 198}]},
    "doc_cv_replit":  {type: "cv", appId: "app_replit", title: "CV — Replit", versions: [{id: "v1", at: d(20), word: 560}], sections: []},
    "doc_cl_arc":     {type: "cover-letter", appId: "app_arc", title: "Cover letter — TBC", body: "Hi The Browser Company,\n\n…\n\n— Madhur", versions: [{id: "v1", at: d(26), word: 188}]},
    "doc_cv_arc":     {type: "cv", appId: "app_arc", title: "CV — TBC", versions: [{id: "v1", at: d(26), word: 555}], sections: []},
  };

  const logs = [
    {id: "log-1", at: m(2), kind: "edit", appId: "app_anth", docId: "doc_cl_anth", from: "v2", to: "v3", title: "Edited cover letter", detail: "Cut 'always been curious'; tightened opener.", restorable: true},
    {id: "log-2", at: m(4), kind: "snapshot", appId: "app_anth", docId: "doc_cv_anth", from: "v1", to: "v2", title: "New CV snapshot", detail: "Promoted Postscript bullet to lead with customer-deployment language.", restorable: true},
    {id: "log-3", at: m(28), kind: "generate", appId: "app_anth", docId: "doc_cl_anth", to: "v2", title: "Re-drafted cover letter", detail: "Generated v2 from base context — 348 words.", restorable: true},
    {id: "log-4", at: m(38), kind: "create", appId: "app_anth", title: "Created application", detail: "Forward-Deployed Engineer · Anthropic — pasted from LinkedIn.", restorable: false},
    {id: "log-5", at: m(38), kind: "scrape", appId: "app_anth", title: "Scraped job posting", detail: "Extracted 4 requirements, salary, remote policy.", restorable: false},
    {id: "log-6", at: h(2), kind: "create", appId: "app_linear", title: "Created application", detail: "Senior Product Designer, Editor · Linear — pasted from LinkedIn.", restorable: false},
    {id: "log-7", at: h(3), kind: "edit", appId: "app_granola", docId: "doc_cl_granola", title: "Marked Ready to send", detail: "Moved Granola from Drafting → Ready.", restorable: true},
    {id: "log-8", at: h(8), kind: "profile", title: "Updated profile · Skills", detail: "Added 'Playwright' to Engineering skills.", restorable: true},
    {id: "log-9", at: d(2), kind: "submit", appId: "app_vercel", title: "Marked Submitted", detail: "Vercel · Design Engineer — moved Ready → Submitted.", restorable: false},
    {id: "log-10", at: d(2), kind: "export", appId: "app_vercel", docId: "doc_cl_vercel", title: "Exported PDF", detail: "vercel-cover-letter-v2.pdf · 1 page · 132 KB.", restorable: false},
    {id: "log-11", at: d(2), kind: "export", appId: "app_vercel", docId: "doc_cv_vercel", title: "Exported PDF", detail: "vercel-cv-v2.pdf · 2 pages · 184 KB.", restorable: false},
    {id: "log-12", at: d(3), kind: "submit", appId: "app_notion", title: "Marked Submitted", detail: "Notion · Foundations — moved Ready → Submitted.", restorable: false},
    {id: "log-13", at: d(5), kind: "edit", appId: "app_replit", title: "Marked Closed", detail: "Replit — auto-reply received, moved to Closed.", restorable: true},
    {id: "log-14", at: d(7), kind: "submit", appId: "app_figma", title: "Marked Submitted", detail: "Figma · Dev Mode — moved Ready → Submitted.", restorable: false},
    {id: "log-15", at: d(8), kind: "create", appId: "app_figma", title: "Created application", detail: "Figma — pasted from LinkedIn.", restorable: false},
    {id: "log-16", at: d(10), kind: "profile", title: "Updated profile · Personal", detail: "Updated headline + location.", restorable: true},
    {id: "log-17", at: d(14), kind: "create", appId: "app_stripe", title: "Created application", detail: "Stripe · Atlas — pasted from LinkedIn.", restorable: false},
  ];

  return {
    profile,
    applications,
    documents,
    logs,
    filters: DEFAULT_FILTERS(),
    settings: {
      density: "comfortable",
      lastSync: new Date().toISOString(),
    },
  };
};

// Role type of an application (server/role-type.mjs). Apps from before role
// types existed have no value and count as "product".
const ROLE_TYPE_OPTIONS = [
  {key: "product", label: "Product",                   short: "PM"},
  {key: "ds",      label: "Deployment Strategist",     short: "DS"},
  {key: "fde",     label: "Forward Deployed Engineer", short: "FDE"},
];
const roleTypeOf = (app) => (ROLE_TYPE_OPTIONS.some(o => o.key === app?.roleType) ? app.roleType : "product");

// Board-filter defaults — mirrored on the server in server/store.mjs.
// Returned as a fresh object every call so the reducer's immutability is safe.
const DEFAULT_FILTERS = () => ({
  stage: "all",
  companyStage: [],
  headcountBands: [],
  fitBands: [],
  sources: [],
  salaryBands: [],
  roleTypes: [],
  hqQuery: "",
  remoteOnly: false,
  search: "",
  // Sort preference — applies to both card and list views. Mirrored on the
  // server. `pinnedFirst` floats pinned apps to the top of every list/column,
  // applied as a primary key on top of the chosen sort.
  sortKey: "updatedAt",
  sortDir: "desc",
  pinnedFirst: true,
});

// ---- Persistence ------------------------------------------------
// Server is the source of truth. localStorage stays as offline cache.

const API_BASE = (typeof window !== "undefined" && window.location && window.location.origin)
  ? window.location.origin + "/api"
  : "http://127.0.0.1:8787/api";

async function apiFetch(path, opts = {}) {
  const url = path.startsWith("http") ? path : API_BASE + path;
  // Only send the JSON content-type header when we actually have a body —
  // Fastify's JSON parser returns 400 if it sees the header with an empty
  // body (e.g. on DELETE / no-body POST requests).
  const init = {method: opts.method || "GET", headers: {}};
  if (opts.body !== undefined) {
    // FormData uploads: let the browser set the multipart content-type+boundary
    // and pass the body through untouched.
    if (typeof FormData !== "undefined" && opts.body instanceof FormData) {
      init.body = opts.body;
    } else {
      init.body = JSON.stringify(opts.body);
      init.headers["content-type"] = "application/json";
    }
  }
  const r = await fetch(url, init);
  if (!r.ok) {
    let detail = ""; try { detail = await r.text(); } catch {}
    const err = new Error(`API ${init.method} ${path} failed (${r.status})`);
    err.status = r.status;
    err.detail = detail;
    // If the server returned JSON, expose it as err.serverError so callers
    // can show specific messages (e.g. {error, field}) instead of the generic
    // "API ... failed (400)".
    try { err.serverError = JSON.parse(detail); } catch {}
    throw err;
  }
  if (r.status === 204) return null;
  const ct = r.headers.get("content-type") || "";
  return ct.includes("application/json") ? r.json() : r.text();
}

// Async — used by the App's hydrate effect. Falls back to SEED() if the
// backend isn't running, so the UI still loads in pure-static mode.
async function loadState() {
  try {
    const s = await apiFetch("/state");
    if (s && s.profile && s.applications) {
      // Defensive: older servers / disk states won't carry `filters` —
      // initialize with defaults so the reducer never reads undefined.
      if (!s.filters) s.filters = DEFAULT_FILTERS();
      return s;
    }
  } catch (e) {
    console.warn("loadState: backend unreachable, using local seed", e?.status || e?.message || e);
  }
  // Cache fallback: previous localStorage state, if any (legacy cpw.state.v1).
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed.profile && parsed.applications) return parsed;
    }
  } catch {}
  return SEED();
}

// A background generation is "active" while it is queued, running, or has
// failed (failed runs stay visible in the tray for retry/dismiss). Such apps
// are shown in the progress tray and hidden from the board until they finish.
function isActiveGen(app) {
  const s = app && app.genStatus && app.genStatus.state;
  return s === "queued" || s === "running" || s === "failed";
}

// Persistence is per-action via the API now. Kept as a no-op for callers.
function saveState(_s) {}

async function resetState() {
  try { localStorage.removeItem(STORE_KEY); } catch {}
  try { await apiFetch("/state", {method: "DELETE"}); } catch {}
}

// Band helpers — used by both the sidebar filter rail and the cards. Pure
// functions so they can be called from any consumer without context. Bands
// are computed from the raw field, never persisted on the app record.
function headcountBand(n) {
  if (typeof n !== "number" || !isFinite(n) || n <= 0) return null;
  if (n <= 50)    return "1-50";
  if (n <= 200)   return "51-200";
  if (n <= 1000)  return "201-1000";
  return "1000+";
}
function fitBand(n) {
  if (typeof n !== "number" || !isFinite(n)) return null;
  if (n >= 90) return "90+";
  if (n >= 80) return "80-89";
  return "<80";
}
// Buckets a free-text salary string into one of the INR bands the sidebar
// Salary filter renders. Handles the three currency shapes the user's pipeline
// actually contains:
//
//   "₹ 20 to 25 LPA"            → 25 × 100,000 = ₹25,00,000  → "<25L" (top-end)
//   "₹40-60 LPA"                → ₹60,00,000                 → "50L-1Cr"
//   "₹1.5 Cr fixed"             → ₹1,50,00,000               → "1Cr+"
//   "$210–280k"                 → 280 × 1000 × 83 = ₹2.32 Cr → "1Cr+"
//   "$210,000"                  → 210000 × 83  ≈ ₹1.74 Cr    → "1Cr+"
//   "USD 95,000"                → 95,000 × 83  ≈ ₹78.85 LPA  → "50L-1Cr"
//
// USD→INR conversion is a fixed 83 — see plan; if the rate drifts materially,
// one constant edit moves every USD bucket together. Returns null if no usable
// number can be extracted so the app drops out of every salary filter.
const USD_TO_INR = 83;
function salaryBand(s) {
  if (!s || typeof s !== "string") return null;
  const lower = s.toLowerCase();

  // Pick the LARGEST number in the string and treat it as the top-end.
  const nums = (s.match(/\d[\d,.]*/g) || [])
    .map(x => Number(x.replace(/,/g, "")))
    .filter(x => isFinite(x) && x > 0);
  if (nums.length === 0) return null;
  let top = Math.max(...nums);

  // Currency detection. Rupee markers trump dollar markers (a JD that says
  // "₹40 LPA, equivalent to ~$48k" is still an INR posting).
  const hasRupee = /[₹]|\binr\b|\blpa\b|\blakh\b|\bcr\b|\bcrore\b/.test(lower);
  const hasUsd   = !hasRupee && (/[$]|\busd\b/.test(lower) || (/\bk\b/.test(lower)));

  // Scale into raw rupees.
  let rupees;
  if (hasRupee) {
    if (/\bcr\b|\bcrore\b/.test(lower)) rupees = top * 10_000_000;       // crores
    else if (/\blpa\b|\blakh\b/.test(lower)) rupees = top * 100_000;     // lakhs
    else rupees = top;                                                   // already raw ₹
  } else if (hasUsd) {
    // "$210k" → 210 × 1000 × 83; "$210,000" → 210000 × 83.
    const usd = (lower.includes("k") && top < 10_000) ? top * 1000 : top;
    rupees = usd * USD_TO_INR;
  } else {
    // No markers at all — best guess: a small number probably means LPA
    // (Indian JDs often write "20-25 fixed"), a large one is raw rupees.
    if (top < 500) rupees = top * 100_000;
    else rupees = top;
  }

  // Upper edges are inclusive — a salary that says "₹20-25 LPA" tops at 25 and
  // should land in "< ₹25 LPA", matching the label as a user reads it.
  if (rupees <=  2_500_000)  return "<25L";
  if (rupees <=  5_000_000)  return "25-50L";
  if (rupees <  10_000_000)  return "50L-1Cr";
  return "1Cr+";
}

// Ordered options shown in the sort menu + used by sortApps to dispatch on
// sortKey. `defaultDir` is what a fresh click on this option picks; a second
// click on the SAME key flips dir. `headerKey` (when set) is the matching
// list-view column header key — so list-head clicks reuse the same option.
const SORT_OPTIONS = [
  {key: "updatedAt",        label: "Updated",         defaultDir: "desc"},
  {key: "createdAt",        label: "Created",         defaultDir: "desc", headerKey: "created"},
  {key: "submittedAt",      label: "Submitted",       defaultDir: "desc"},
  {key: "fit",              label: "Fit score",       defaultDir: "desc", headerKey: "fit"},
  {key: "company",          label: "Company (A–Z)",   defaultDir: "asc",  headerKey: "company"},
  {key: "role",             label: "Role (A–Z)",      defaultDir: "asc"},
  {key: "stage",            label: "Pipeline stage",  defaultDir: "asc",  headerKey: "stage"},
  {key: "roleType",         label: "Role type",       defaultDir: "asc",  headerKey: "roleType"},
  {key: "companyStage",     label: "Company stage",   defaultDir: "asc"},
  {key: "companyHeadcount", label: "Headcount",       defaultDir: "desc"},
  {key: "salaryBand",       label: "Salary band",     defaultDir: "desc"},
];

// Pipeline order — mirrors STAGES in src/board.jsx. Duplicated here (rather
// than reaching across via window) so this helper has no load-order dependency.
// "ready" (Ready to send) was retired; kept in the order only for old records.
const _STAGE_ORDER = ["drafting", "ready", "submitted", "interview", "closed"];
const _COMPANY_STAGE_ORDER = ["early", "growth", "late", "enterprise", "mnc"];
const _SALARY_BAND_ORDER = ["<25L", "25-50L", "50L-1Cr", "1Cr+"];

// Extract a comparable value for app `a` under sortKey `k`. Missing values
// resolve to a sentinel that sinks them to the bottom of a desc sort and the
// top of an asc one — i.e. `-Infinity` for numerics, `""` for strings, -1 for
// ordered-enum indices.
function _sortValue(a, k) {
  switch (k) {
    case "updatedAt":
    case "createdAt":
    case "submittedAt":
      return Date.parse(a[k] || "") || -Infinity;
    case "fit":
      return (typeof a.fit === "number") ? a.fit : -Infinity;
    case "companyHeadcount":
      return (typeof a.companyHeadcount === "number") ? a.companyHeadcount : -Infinity;
    case "company": return (a.company || "").toLowerCase();
    case "role":    return (a.role    || "").toLowerCase();
    case "stage":   return _STAGE_ORDER.indexOf(a.stage || "");
    case "roleType": return ["product", "ds", "fde"].indexOf(roleTypeOf(a));
    case "companyStage": return _COMPANY_STAGE_ORDER.indexOf(a.companyStage || "");
    case "salaryBand":   return _SALARY_BAND_ORDER.indexOf(salaryBand(a.salary));
    default: return 0;
  }
}

// Pure stable sort over a copy of `apps`. When `pinnedFirst` is true, pinned
// apps form a primary group at the top (sort then orders within each group).
// Ties on the requested key fall back to `updatedAt desc` so the same-fit
// apps still surface the recently-touched one first.
function sortApps(apps, {sortKey = "updatedAt", sortDir = "desc", pinnedFirst = true} = {}) {
  const dirMul = sortDir === "asc" ? 1 : -1;
  const cmpValue = (a, b) => {
    const va = _sortValue(a, sortKey);
    const vb = _sortValue(b, sortKey);
    if (typeof va === "string" || typeof vb === "string") {
      return String(va).localeCompare(String(vb)) * dirMul;
    }
    if (va < vb) return -1 * dirMul;
    if (va > vb) return  1 * dirMul;
    return 0;
  };
  const cmpFallback = (a, b) => {
    // Always recently-updated-first as the tertiary tie-breaker.
    const ta = Date.parse(a.updatedAt || "") || 0;
    const tb = Date.parse(b.updatedAt || "") || 0;
    return tb - ta;
  };
  const cmpPinned = (a, b) => (!!b.pinned) - (!!a.pinned);  // true(1) before false(0)
  return [...apps].sort((a, b) => {
    if (pinnedFirst) {
      const p = cmpPinned(a, b);
      if (p !== 0) return p;
    }
    const v = cmpValue(a, b);
    if (v !== 0) return v;
    return cmpFallback(a, b);
  });
}

// Has the user changed sort away from the defaults? Used by the chip + the
// "Reset" link inside the menu.
function isDefaultSort(filters) {
  return (filters?.sortKey ?? "updatedAt") === "updatedAt"
      && (filters?.sortDir ?? "desc") === "desc"
      && (filters?.pinnedFirst ?? true) === true;
}

Object.assign(window, {SEED, STORE_KEY, loadState, saveState, resetState, apiFetch, API_BASE, DEFAULT_FILTERS, headcountBand, fitBand, salaryBand, SORT_OPTIONS, sortApps, isDefaultSort});
