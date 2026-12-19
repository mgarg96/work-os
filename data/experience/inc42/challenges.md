---
experience_id: inc42
content_type: challenges
company: Inc42 Media
role: Head of Product, Datalabs
---

# Challenges & Learnings — Inc42 Media

## Challenge: Competing Against Tracxn with 100x Less Data Volume

**The difficulty:** Tracxn has 7.5M+ companies, 55K+ taxonomy nodes, 5 alert systems, cap tables from 28+ countries, analyst support, LiveDeals marketplace, and $5K–$30K+/year pricing. Datalabs has 73K companies, India-only coverage, a small team, and a fraction of the budget. On raw data volume, Datalabs will never win.

**How it was navigated:** Reframed the competitive position entirely. Instead of competing on breadth, compete on three moats that Tracxn cannot replicate:
1. **India Regulatory Data Depth** — MCA filings (revenue, P&L, financials), PAS-3 cap tables, director filings. This is India-specific government data that no global player invests in deeply.
2. **Editorial Intelligence** — 60K+ Inc42 articles integrated into the AI/RAG pipeline. No competitor has a startup newsroom feeding their data product.
3. **AI Synthesis Maturity** — Ask Datalabs produces cited, synthesized intelligence, not just database queries. Tracxn's AI is nascent (no synthesis).

The positioning became: "Datalabs gives you 70% of what Tracxn does for a fraction of the cost, with India depth and AI intelligence that Tracxn can't match." The target ICP shifted from competing for Tracxn's enterprise customers to serving the 500+ underserved mid-tier Indian VC firms, angel networks, and corporate strategy teams who can't justify Tracxn's pricing.

## Challenge: Building a Product Business Inside a Media Company

**The difficulty:** Inc42 is a media company — its culture, processes, and metrics are built around editorial output, page views, and ad revenue. Building a SaaS product means operating with fundamentally different values: subscription revenue over page views, product quality over content velocity, retention over reach. Every resource request competed with media business needs.

**How it was navigated:** Instead of fighting the media model, made it the growth engine. Inc42's organic traffic is Datalabs' acquisition funnel. The media team isn't a competitor for resources — it's the distribution channel. 60K+ articles feed into the AI RAG pipeline, making the editorial team an asset that strengthens the data product. The content flywheel: better data → more media references → more readers → more Datalabs users → better data quality signal.

## Challenge: Zero-Alert Architecture vs 5-System Competitors

**The difficulty:** Alerts are the single largest product gap vs competitors. Tracxn has 5 alert systems. Harmonic's case studies cite alerts in 18 of 26 customer stories. Datalabs had zero alerts — no saved search alerts, no watchlist alerts, no funding round alerts, no in-app notifications. This means users must manually check the platform for updates, which is a fundamental retention weakness.

**How it was navigated:** Acknowledged this as the #1 priority in the Vision V3 roadmap. Designed a comprehensive alert architecture: (1) Saved Search Alerts — email digests when new companies match saved search criteria; (2) Watchlist Alerts — notifications when watchlisted companies have events (funding, acquisitions, MCA filings, leadership changes, news); (3) Funding Round Alerts — sector/stage/amount criteria for investors; (4) In-App Notification Center; (5) Slack integration for team workflows. Leveraging existing infrastructure: Saved Searches, Kafka sync, Customer.io for email delivery.

## Challenge: AI Quality — Reaching 87/100 LLM Judge Score

**The difficulty:** Ask Datalabs started with significant quality gaps in the general Q&A mode: citation accuracy (traceable to source), data freshness (latest available data), India-specific knowledge (MCA terminology, Indian VC landscape, local industry jargon), and latency (~32s cold start). Scout Reports scored 93-96/100 early on, but the conversational Q&A mode lagged behind.

**How it was navigated:** Systematic improvement through: (1) Better citation enforcement — every claim must link to a specific company, article, or data point; (2) Data freshness guarantees — the AI knows which data is current vs stale; (3) India-specific prompt engineering for MCA terminology, Indian VC landscape nuances, regional business context; (4) Latency reduction targeting <20s cold, <8s cached through pipeline optimization. The LLM judge score now stands at 87/100, with continued work on latency and citation quality.

## Challenge: PLG in a Market That Defaults to Sales-Led

**The difficulty:** Indian B2B SaaS overwhelmingly follows a sales-led model. Choosing PLG was contrarian — no Indian precedent for self-serve enterprise data products. This meant: no playbook, skepticism from stakeholders who expected a sales team, and pressure to "just hire salespeople" whenever growth plateaued.

**How it was navigated:** Committed to PLG as primary motion, let metrics speak. The reverse-trial model (14 days free Pro, then convert or downgrade) proved the product could self-sell. When enterprise customers like PeakXV and Accel started converting organically, it validated the approach. The enterprise sales layer was added on top of PLG (Team tier at Rs 2.5L+/year), not as replacement.

## Challenge: Registration Rate Optimization

**The difficulty:** Registration rate is 3.28% — meaning 96.7% of visitors leave without creating an account. Company Profile pages (the highest-value pages) convert even worse at 1.72%. The freewall and Pro lock placement was inconsistent: below fold or triggered late, causing value leakage. The reverse Pro trial wasn't fully self-serve with clear AHA-moment guidance.

**How it was navigated:** Systematic conversion optimization: (1) A/B testing freewall copy (short vs long); (2) Company-name-personalized CTAs on profile pages; (3) Removing Trending sidebar for guests on profile pages to reduce distraction; (4) Mandatory onboarding flow before trial start; (5) Contextual Pro lock popups per feature cluster (data consumption, MCA, downloads, advanced filters); (6) In-app pricing modal overlaying current page (reducing redirects to pricing page). Target: 5%.

## Challenge: Data Quality as Product Quality

**The difficulty:** When your product is data, every data quality issue is a product bug. Sources include: web scraping (messy, duplicates), MCA filings (delayed, inconsistent formats), CRM data (manual entry errors), and AI extraction (hallucination risk). Acquisition amounts are mostly undisclosed, financial data has gaps, and entity resolution across sources is an ongoing challenge.

**How it was navigated:** Multi-layer quality approach: automated validation rules in the pipeline, deduplication (URL SHA-256 + MinHash title similarity + embedding cosine >0.92), entity linking (Aho-Corasick + fuzzy matching + LLM fallback for ambiguous cases), tiered freshness guarantees (Tier 1 daily, Tier 2 every 3 days, Tier 3 weekly), and data team review for high-stakes records.

## Key Learnings

- **Compete on intelligence, not information.** With 73K companies vs Tracxn's 7.5M, Datalabs can never win on volume. But AI synthesis + India regulatory depth + editorial intelligence creates a moat that raw data volume cannot replicate.
- **The media company is the growth engine, not the constraint.** Inc42's traffic, articles, and brand are the acquisition funnel — turning an organizational challenge into the primary competitive advantage.
- **Measure before you build.** Building the 42-event analytics framework before most features meant every product decision was data-grounded from day one.
- **PLG works in India B2B when the product is genuinely good.** The reverse-trial model proved that enterprise buyers will self-serve if the product delivers clear value — you don't always need a sales team first.
- **Alerts are the retention product.** Discovery brings users in; alerts bring them back. This was the biggest learning from competitor analysis (Tracxn and Harmonic both cite alerts as their stickiest feature).
