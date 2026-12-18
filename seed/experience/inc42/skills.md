---
experience_id: inc42
content_type: skills
company: Inc42 Media
role: Head of Product, Datalabs
---

# Skills Applied at Inc42 Media

Inc42 Datalabs is where the broadest set of skills converged. As Head of Product, Data, Growth, Sales & Marketing — leading a 10-person cross-functional team building India's #1 Startup Intelligence Platform (73K+ companies, 4K+ investors, 23K+ funding rounds) — the role demands product strategy, deep technical execution across data infrastructure and AI (GPT-5.2 + RAG), PLG monetization design, analytics architecture (42 events, 136 properties), competitive strategy (vs Tracxn, Crunchbase, Harmonic), and business-building capabilities — all simultaneously. 37 skills from the taxonomy map to this role.

## Product Skills

### Product Strategy & Roadmapping [core]
Built the Inc42 Datalabs product roadmap from zero, making all prioritization decisions about what to build, in what order, and why. Authored the 6-month strategic vision (Vision V3) transforming Datalabs from "India's Startup Database" to "India's Deal Intelligence Platform" with 7 strategic principles. The roadmap balances four competing demands: data infrastructure (pipelines, scraping, MCA ingestion), user features (search, profiles, AI), monetization (credit system, trial, pricing tiers), and competitive response (closing gaps vs Tracxn: alerts, taxonomy, People Search, API). Navigated these to generate 50L+ ARR with zero ad spend.

### Agile & Scrum Methodologies [strong]
Ran agile sprints to ship Datalabs features iteratively, using data-driven prioritization to decide what to build next. Sprint planning was informed by product analytics (what features are users engaging with?), support signals (what are users asking for?), and business metrics (what moves ARR?).

### Product Management & Lifecycle [core]
End-to-end product ownership — from conception through build, launch, and scale to 50L+ ARR. This wasn't managing an existing product; it was creating every aspect of the product lifecycle from scratch: defining the product vision, writing specs, working with engineering, launching features, measuring impact, and iterating.

### Backlog & Requirements Management [strong]
Managed the product backlog and feature prioritization, translating business goals and user needs into actionable engineering requirements. The challenge was maintaining focus in a 0-to-1 environment where everything feels urgent.

### A/B Testing & Experimentation [strong]
Designed event schemas for A/B testing using Statsig. Built the experimentation infrastructure from the ground up so that product decisions could be validated with data before full rollout. This included defining the event taxonomy, setting up experiment frameworks, and establishing statistical rigor for decision-making.

### User Research & UX [strong]
Conducted user research to shape Datalabs' product features and information architecture. The primary users — investors, founders, and analysts — have very specific data consumption patterns. Understanding how they search for data, what formats they prefer, and what workflows they use was critical for product design.

### Product-Led Growth (PLG) [core]
Built Inc42 Datalabs entirely PLG — 50L+ ARR, 200k monthly visits, 50K+ monthly active users, zero ad spend. Designed the complete PLG architecture: reverse Pro trial (14-day free access, no CC, auto-downgrade), mandatory onboarding with AHA moment targeting (2 searches + 2 list adds), tiered credit system (1/3/5), freewall A/B testing (short vs long copy, company-name personalization), contextual Pro lock popups per feature cluster, and guided tours via UserGuiding. Registration rate 3.28% (target 5%). Retention via My Feed, Saved Searches, and email alerts (Customer.io).

### 0-to-1 Product Launches [core]
Conceived, launched, and scaled Inc42 Datalabs from nothing. There was no existing product, no codebase, no user base. Every decision — from the technology stack to the pricing model to the data architecture — was a first-principles choice.

### Asana [working]
Used project management tools for sprint planning and backlog management across the product development process.

### Prototyping & Design Tools [working]
Uses Figma for product design and prototyping, creating wireframes and high-fidelity mocks before engineering implementation.

### Product Analytics Tools [core]
Designed the entire analytics framework: 42 events, 136 properties across 8 property groups, routed to 9 destinations (PostHog, Customer.io, GA4, Statsig, Mixpanel, UserGuiding, Meta Ads, Google Ads, LinkedIn Ads). PostHog is primary (event tracking, session replay, feature flags, funnel analysis). Created a standardized implementation guide with 8-step checklist for instrumenting new features. Global properties (12 page + 4 user + 2 device) fire on every event ensuring consistent context.

## Technical Skills

### AI/ML & LLM Integration [strong]
Built Ask Datalabs — a full AI intelligence system using n8n orchestration (69-node workflow), GPT-5.2 as synthesizer, PostgreSQL vector RAG over 60K+ Inc42 articles, Elasticsearch for structured data, and Perplexity Sonar for real-time web context. The system produces Scout Reports (12-section IC-style investment memos, quality 93-96/100), sector analysis, competitive comparisons, and cited Q&A. Also integrated AI summarization into the data pipeline for processing unstructured text (press releases, regulatory filings, news articles) into structured intelligence. LLM judge quality at 87/100, Scout Reports at 93-96/100.

### Data-Driven Decision Making & Analytics [core]
Designed the analytics event schema that serves triple duty: data-driven marketing (attribution, funnel analysis), product analytics (feature usage, engagement patterns), and A/B testing. Every product decision at Datalabs is grounded in data.

### API Design & Integrations [working]
Built and integrated APIs for data pipelines, CRM sync, and ETL flows. The platform connects to multiple external data sources and internal systems through APIs.

### SQL & Data Querying [core]
Used SQL/BigQuery extensively for data pipeline queries, analytics, and reporting. SQL is the daily language for understanding product metrics, debugging data issues, and building reports.

### Python [strong]
Used Python for data pipelines, web scraping, and ETL automation. Python is the backbone of the data infrastructure — from scraping scripts to transformation logic to integration glue code.

### Data Pipelines & ETL [core]
Built robust data pipelines: BigQuery (warehouse) → Cloud Functions → PySpark processing → PostgreSQL (enriched data) → Kafka parallel sync → MySQL + Elasticsearch (5 indices). Originally used Hightouch for Reverse ETL and Make for automation, now replaced with Kafka. Building a new scraping pipeline: Google News via 30-50 parallel Cloud Run jobs (10.7K searches/day), Crawl4AI, LinkedIn jobs. Entity linking: Aho-Corasick + fuzzy matching + LLM fallback. Vector embeddings migrating from PGVector to Elasticsearch HNSW + BM25 hybrid. Tiered freshness: Tier 1 (2-5K companies, daily), Tier 2 (20K, every 3 days), Tier 3 (50K, weekly).

### Platform Architecture & Engineering [strong]
Architected Inc42 Datalabs as a self-serve platform with data ingestion, processing, and analytics layers. The platform architecture had to support: high-frequency data updates, complex search queries, tiered access control, and real-time analytics.

### Cloud Platforms (AWS/GCP/Azure) [working]
Deployed data pipelines and platform infrastructure on cloud services.

### RAG & Agentic AI Architectures [working]
Applied AI/LLM integration for data summarization — foundational exposure to retrieval-augmented workflows that process large document sets into structured outputs.

### Prompt Engineering [working]
Used prompt engineering for AI summarization features in the data pipeline — crafting prompts that reliably extract structured information from unstructured text sources.

### Data Governance & Quality [working]
Managed data quality and integrity across web-scraped datasets, CRM sync, and ETL flows. When your product is data, data quality is product quality.

### Data Warehousing & BI Tools [strong]
Built the analytics architecture and reporting infrastructure at Datalabs. Designed dashboards and reporting systems for both internal decision-making and customer-facing data products.

### Web Scraping & Data Collection [core]
Built comprehensive web scraping infrastructure for startup intelligence data collection. This is the primary data acquisition method — automated, scalable collection of startup data from public sources across the web.

### NLP & Text Analytics [working]
Applied AI summarization (NLP-adjacent) for startup data extraction — processing natural language from press releases, articles, and filings into structured data fields.

## Leadership Skills

### Cross-Functional Leadership [core]
Drove cross-team collaboration between data engineering, marketing, and product at Inc42. As the sole product leader, every initiative required coordinating across functions that had never worked together on a data product before.

### Team Leadership & People Management [core]
Built and leads a 10-person cross-functional team: Tech Lead, Backend engineer (Go), 2 Frontend engineers (Next.js), QA/Tester, UI/UX Designer, Growth Manager, Data Lead, and External DevOps. Reports to the Founder (Utkarsh). Built the team from scratch, hiring across functions and developing people who could operate in a fast-paced, ambiguity-heavy environment.

### Stakeholder Management [core]
Onboarded leading investors (PeakXV, Accel, Blume, Titan Capital) as customers. Managed relationships with Inc42's leadership, enterprise clients, and the broader ecosystem of users who depend on the platform.

### Strategic Planning & Consulting [strong]
Drove the strategic pivot at Inc42 from pure media to data product revenue. This required convincing stakeholders that the company's future lay in building a SaaS product, not just publishing articles.

## Business Skills

### B2B SaaS [core]
Built Inc42 Datalabs as a PLG SaaS platform generating 50L+ ARR. Experience across the full SaaS lifecycle: product, pricing, GTM, retention, and scale.

### Go-to-Market Strategy [core]
Drove GTM for Inc42 Datalabs with a PLG-first approach, achieving 200k monthly visits with zero ad spend. The GTM strategy was unconventional: use the existing media audience as a funnel into the data product.

### Revenue Growth & Monetization [core]
Generated 50L+ ARR through PLG monetization with zero ad spend. Designed the complete pricing architecture: Free (25 views/month, 50 credits), Pro Trial (14-day reverse trial), Pro Monthly (Rs 10K), Pro Annual (Rs 65K, 46% savings), Team (Rs 2.5L+/year, 5+ seats). Created the tiered credit system (1/3/5) with Contacts as separate add-on (Rs 20K/year), separating ICPs: researchers need data, sales teams need contacts. Payment processing via Razorpay (India) + Stripe (international).

### P&L Ownership & Business Metrics [core]
Owned revenue targets and cost structure at Inc42 Datalabs. Responsible for the business outcomes, not just the product metrics.

### Digital Transformation [strong]
Transformed Inc42's media-only business into a data product revenue stream. This is a textbook digital transformation: taking a traditional business model and adding a technology-driven revenue line.

### OKR & KPI Management [strong]
Defined and tracked KPIs at Inc42 — ARR, monthly visits, retention, user growth. These metrics drove all product and business decisions.

### Sales & Business Development [core]
Onboarded top-tier VC firms as paying customers. While the primary motion is PLG, enterprise relationships required direct engagement, demos, and consultative selling.
