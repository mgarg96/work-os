---
experience_id: inc42
content_type: projects
company: Inc42 Media
role: Head of Product, Datalabs
---

# Key Projects at Inc42 Media

## 1. Inc42 Datalabs Platform — 0-to-1 Launch

**What:** Conceptualized and built Inc42 Datalabs — India's #1 Startup Intelligence Platform — from scratch inside an established media company. A searchable, filterable database of 73K+ companies, 4K+ investors, 23K+ funding rounds, and 2K+ acquisitions.

**Problem:** Inc42 had massive organic traffic and proprietary startup data but zero product revenue. The data was scattered across editorial workflows and unstructured databases.

**What Madhur did:** Defined the product vision, designed the information architecture, built the first product roadmap, hired the team, and led end-to-end execution. Made every foundational decision: the tech stack (Next.js + Go + MySQL + Elasticsearch), the data model (companies, investors, funding rounds, acquisitions as interconnected entities), the filter architecture (30+ company filters across 6 categories, 9 investor filters, cross-entity search), and the PLG monetization model.

**Product features built:**
- **Company Search** — 30+ advanced filters across 6 categories (Suggested Searches, Signals, Overview, Funding, Financials, Investments & Acquisitions), card and list views, save, export
- **Company Profile** — 7 sub-tabs: Overview, Financials (P&L, Balance Sheet, Cash Flow, Ratios from MCA filings), Funding, Cap Table (in development from PAS-3 data), Investments, Acquisitions, Key People, Latest News. 50+ metrics per company.
- **Investor Search & Profile** — 9 filters, portfolio tracking, co-investor network, deal history
- **Funding Rounds** — Deal-level search with 9 cross-entity filters (company + investor + deal attributes)
- **Acquisitions** — 11 cross-entity filters
- **Person Profiles** — Job timeline, education, investments, credit-gated contact reveals
- **Industry & Location Profiles** — 3-level industry taxonomy (~20 → 400+ industries), geographic analysis, sector analytics with funding/investment charts
- **My Lists** — Manual curated lists with default Watchlist, auto-updating descriptions
- **Saved Searches** — Dynamic filter-based lists with auto-updating entry counts
- **My Feed** — AI-summarized personalized news digest with 9 topic filters
- **Research Reports** — Downloadable PDF library, filtered by industry, type, year
- **Global Search** — Cmd+K modal with Elasticsearch instant results across all entity types

**Outcome:** 50L+ ARR, 200k+ monthly visits, 50K+ monthly active users, 30% MoM retention — all with zero ad spend.

## 2. Ask Datalabs — AI Intelligence System

**What:** Built an AI-powered conversational intelligence system that lets users query 73K+ companies and 60K+ Inc42 articles using natural language. Produces Scout Reports (12-section IC-style investment memos), sector analysis, competitive comparisons, and cited Q&A.

**Technical architecture:** n8n workflow automation (69 nodes) orchestrating: GPT-5.2 as synthesizer, PostgreSQL vector store (60K+ article embeddings for RAG), Elasticsearch structured data, Perplexity Sonar for real-time web context. Pipeline: Input Validation → Cache Check → Decomposer Bypass (80%+ queries skip) → Parallel Pre-Fetch (3 branches: Inc42 Context + News + Datalabs Data + Perplexity) → Agent Synthesis → Citation Enforcement → NDJSON Streaming.

**Products:**
- **Ask Mode** — Conversational Q&A with cited responses linking to specific companies and articles
- **Scout Reports** — 12-section IC-style investment memos (the hero AI product). Quality: 93-96/100
- **Sector Reports** — Industry landscape analysis with market sizing and key players
- **Comparison Reports** — Side-by-side company analysis across financials, funding, team
- **Quick Snapshots** — 1-page company summaries generated in ~16 seconds

**Quality metrics (v3.20.0):** Eval pass rate 100% (20/20), LLM judge quality 87/100, Scout Report quality 93-96/100, P50 latency ~32s cold / ~12s cached.

**Credit integration:** Simple Ask Mode queries are free (drives activation). Complex multi-turn queries cost 3 credits. AI reports cost 5 credits.

## 3. Data Pipeline Architecture

**What:** Built the end-to-end data pipeline from raw data sources to searchable, queryable product data.

**Architecture:** BigQuery (data warehouse, GCP) → Cloud Functions trigger PySpark processing → PostgreSQL (enriched data, GCP) → Kafka sync pipelines push in parallel to MySQL (structured tables) + Elasticsearch (5 search indices: company, investor, person, funding, acquisition).

**Key sub-systems:**
- **Web scraping infrastructure** — Automated collection of startup data from public sources (company websites, regulatory filings, news)
- **MCA/ROC data processing** — Financial statements (P&L, Balance Sheet, Cash Flow) and PAS-3 cap table/shareholding data from Ministry of Corporate Affairs filings — a unique India-specific data moat
- **CRM sync** — Integration with internal sales and editorial data
- **ETL/Reverse-ETL** — Originally built with Hightouch (Reverse ETL) and Make (automation), now replaced with Kafka parallel sync
- **AI summarization** — LLM-powered processing of unstructured text (press releases, filings, articles) into structured data fields

**New scraping pipeline (in development):** Google News scraping via 30-50 parallel Cloud Run jobs (10.7K searches/day), Crawl4AI website crawling, LinkedIn job postings. Article extraction: trafilatura → newspaper3k → BeautifulSoup fallback chain. Entity linking: Aho-Corasick + fuzzy matching with LLM fallback. Vector embeddings migrating from PGVector (text-embedding-ada-002) to Elasticsearch HNSW + BM25 hybrid search (text-embedding-3-small, 5x cheaper). Tiered freshness: Tier 1 (2-5K top companies, daily), Tier 2 (20K, every 3 days), Tier 3 (50K, weekly).

## 4. PLG Monetization & Credit System

**What:** Designed the complete monetization model — from pricing tiers to credit system to conversion funnel.

**Monetization model:**
- **Reverse Pro Trial (14 days)** — Every new registrant completes mandatory onboarding → "Start Pro Trial" button → 14 days of full Pro access, no credit card required. Auto-downgrades to Free on Day 14. Reminders on Day 10 and Day 12. One-time per email. Activation definition: 2 searches + 2 items added to list.
- **Free Tier** — 25 unique company/investor views/month, 2 search result pages, some advanced filters locked, 50 credits/month
- **Pro Monthly** — Rs 10,000/month + GST, unlimited access, 400 credits
- **Pro Annual** — Rs 65,000/year (46% savings), 5,000 credits
- **Team** — Rs 2,50,000+/year (5+ seats), shared credit pool, Contacts included

**Credit System V2 (tiered 1/3/5):**
- **1 credit** — Basic company/investor profile view, simple Ask Mode queries, alert subscriptions
- **3 credits** — Full profile (financials, key people), contact email reveal (via Fullenrich), AI company summary, complex Ask Mode, MCA document download
- **5 credits** — AI competitor analysis report, AI investment memo (Scout Report), MCA full document packages

**Contacts as separate add-on** — Separates ICPs (sales teams need contacts; researchers don't). Pro: Rs 20K/year add-on. Team: included. Each reveal costs 3 credits.

## 5. Analytics Event Framework

**What:** Designed the complete analytics event schema from scratch — 42 events across 136 properties, routed to 9 destinations.

**Stack:** PostHog (primary product analytics, session replay, feature flags), Customer.io (lifecycle campaigns, user profiles), GA4 (acquisition attribution), Statsig (experimentation), Mixpanel (legacy), UserGuiding (onboarding tours), Meta/Google/LinkedIn Ads (conversion tracking), MoEngage (push notifications).

**Design decisions:**
- **Global properties fire on every event** — 12 page properties + 4 user properties + 2 device properties ensure consistent context
- **8 property groups** (~136 total properties) for modular, reusable instrumentation
- **Event naming convention** — `[Noun] [Action]` pattern (e.g., "Company Viewed", "Search Executed")
- **All events route to all 9 destinations by default** — exceptions noted per event
- **Implementation guide** — 8-step checklist for instrumenting new features, ensuring every product launch has analytics from day one

**35 live events + 5 upcoming (People Search) + 2 backlog.** Events cover: search execution, profile views, list management, saved searches, exports, AI interactions, credit consumption, authentication, onboarding, payment, and report access.

## 6. Growth Loops & Conversion Optimization

**What:** Designed the complete user lifecycle — from first visit through activation, retention, monetization, and referral.

**Activation funnel (4 steps):**
1. First Search — user performs company, investor, or industry search
2. Second Search — follow-up search demonstrating intent
3. First List Add — user adds entity to personal list
4. Second List Add — completing activation threshold

**Retention loops:**
- **My Feed** — Personalized activity feed with AI-summarized news, topic filters, watchlist badges. Creates a daily return habit.
- **Saved Searches** — Auto-updating filter-based lists that surface new companies as the dataset refreshes
- **Email Alerts** — Customer.io lifecycle campaigns triggered by tracked entity events (funding, acquisitions, headcount changes)

**Conversion architecture:**
- **Freewall (Guest → Registration)** — A/B testing short vs long copy. Company-name-personalized CTAs. Registration rate: 3.28% (target 5%)
- **Pro Lock (Free → Pro)** — Contextual upgrade modals per feature cluster: data consumption, MCA/financials, downloads/exports, advanced filters
- **Guided Tours** — UserGuiding-powered interactive guides triggered by user behavior and onboarding state

**Referral:**
- Share buttons on profiles and list views
- Branded exports (PDF, Excel) carry Datalabs branding, turning shared artifacts into referral touchpoints

## 7. Enterprise Sales — Institutional Investor Onboarding

**What:** Selectively onboarded top-tier institutional investors as paying enterprise customers.

**Approach:** Identified institutional investors already using the free product through analytics. Approached with enterprise proposals (Team tier: Rs 2.5L+/year, 5+ seats, shared credit pool, Contacts included). The conversations were warm — these investors were already deriving value from the platform.

**Enterprise customers include:** PeakXV, Accel, Blume, Titan Capital — top-tier VC firms in India.

## 8. Strategic Vision — Deal Intelligence Platform

**What:** Authored the 6-month strategic vision (Vision V3: April–October 2026) transforming Datalabs from a static database into an active Deal Intelligence Platform.

**7 Strategic Principles:**
1. India-deep, not global-wide
2. Push beats pull (alerts and signals over manual search)
3. AI is the analyst, not the feature (woven into every surface)
4. Workflow over data (integrations matter more than raw volume)
5. Earn the right to charge (every paid feature must deliver measurable time savings)
6. Inc42 powers, Datalabs delivers (editorial is the engine)
7. Compete on intelligence, not information (AI synthesis, not data volume)

**Competitive positioning triangle** — three moats:
1. **India Regulatory Data Depth** — MCA filings (revenue, P&L, financials), PAS-3 cap tables, director filings
2. **Editorial Intelligence** — 60K+ Inc42 articles integrated into AI/RAG pipeline
3. **AI Synthesis Maturity** — Ask Datalabs with GPT-5.2 + vector RAG + structured data + real-time web context

**Key planned capabilities:** Datalabs Score (0-100 percentile), Saved Search Alerts, Watchlist Alerts, People Search, expanded taxonomy (20 → 100+ sectors), REST API, CRM push (HubSpot/Salesforce/Affinity), Chrome extension, Slack integration, Investment Trends dashboard, sector benchmarking.

## 9. Policy & Compliance — DPDP Act 2023

**What:** Drafted all platform policies for India's Digital Personal Data Protection Act 2023 compliance (partial effect Nov 2025, full effect May 2027).

**Documents authored:**
- **Privacy Policy** — 17 sections covering dual applicability (platform users + listed individuals), legal basis table, service provider disclosure, data retention schedule, data subject rights, opt-out/suppression mechanism for listed individuals
- **Terms of Use** — 33 sections including subscription terms, credit system, anti-AI-training clause (prohibiting use of Datalabs data for ML/LLM training), contact data restrictions, data attribution requirements, pricing confidentiality
- **Contact Data Policy** — Required for the contact reveal feature. Opt-out process: request → verification → removal within 30 days → permanent suppression → Fullenrich notified
- **Cookie Policy** — Extracted from privacy policy per DPDP requirements
- **Data Attribution Guidelines** — Mandatory attribution requirements for external use of Datalabs data

**Benchmarked against:** Tracxn, Crunchbase, Apollo.io policies. Competitive analysis of 19 policy files across 3 competitors.
