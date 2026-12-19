---
experience_id: inc42
content_type: tools-and-stack
company: Inc42 Media
role: Head of Product, Datalabs
---

# Tools & Technology Stack — Inc42 Media

Inc42 Datalabs runs a multi-cloud, multi-database architecture spanning GCP (data team) and Azure (application), with a sophisticated data pipeline and AI system.

## Frontend

### Next.js on Vercel
Primary web application framework. Server-side rendered React application deployed on Vercel with auto-deployments from GitHub (github.com/Inc42/Datalabs-Frontend).

### Material UI (@mui)
React component library for the UI. Combined with Tailwind CSS for styling. Design system uses Geist (body) and Switzer (display) fonts, brand red #d92d20, 8px grid spacing system.

### Auth0
Central authentication service shared across Inc42 and Datalabs. Backed by WordPress user database. Handles registration, login, SSO, and session management.

### Cloudflare Worker
Reverse proxy sitting in front of Vercel. Handles DNS, SSL, CDN, and security layer.

### Google Tag Manager (GTM)
Event tracking and tag management. Routes analytics events to multiple destinations.

## Backend

### Go (Golang) on Azure VMs
Primary backend language and runtime. Application servers deployed on Azure Virtual Machines (github.com/Inc42/Datalabs-Backend). Handles API requests, business logic, authentication, and payment processing.

### MySQL
Primary application database. Structured tables for: companies (73K+), funding_rounds (23K+), investors (4K+), people, people_contact, financials, acquisitions (2K+), investments, reports, user data, captable (in development from MCA PAS-3 filings).

### Elasticsearch
Search engine powering all discovery features. **5 separate indices**: company, investor, person, funding, acquisition. Powers the global search (Cmd+K), Company Search (30+ filters), Investor Search, Funding Rounds search, and Acquisitions search. Also serves as the vector store for AI embeddings (migrating from PGVector to ES with HNSW + BM25 hybrid search).

### Redis
In-memory caching layer for performance optimization. Caches frequently accessed data and search results.

### WordPress DB
Legacy data source for articles, reports, and user personal information/metadata. Shared across Inc42 media and Datalabs products. Data synced to MySQL.

## Data Pipeline

### BigQuery (Google Cloud)
Central data warehouse where the data team ingests all raw data. Source of truth for the processing pipeline.

### Cloud Functions + PySpark
Data processing and enrichment layer. Cloud Functions trigger PySpark processing jobs that transform raw BigQuery data into structured, enriched formats.

### PostgreSQL (GCP)
Data team's processed/enriched output database. Receives PySpark output. Source for Kafka sync to application databases.

### Kafka
Parallel sync pipelines that push processed data from PostgreSQL to both MySQL (structured tables) and Elasticsearch (search indices). Replaced earlier Hightouch + Make setup.

### Data Scraping Pipeline (in development)
New pipeline for external signals: Google News scraping via 30-50 parallel Cloud Run jobs (10.7K searches/day), Crawl4AI website crawling, LinkedIn job postings. Article content extraction: trafilatura → newspaper3k → BeautifulSoup fallback chain. Entity linking: Aho-Corasick + fuzzy matching, LLM fallback. Deduplication: URL SHA-256 + MinHash title similarity + embedding cosine similarity >0.92. Tiered freshness: Tier 1 (2-5K top companies, daily), Tier 2 (20K, every 3 days), Tier 3 (50K, weekly).

## AI System — Ask Datalabs

### n8n (hosted on automations.inc42.com)
Workflow automation platform orchestrating the Ask Datalabs AI pipeline. 69-node workflow handling input validation, cache checks, parallel data fetching, synthesis, citation enforcement, and output streaming.

### OpenAI GPT-5.2 / GPT-5-mini
Primary LLM powering Ask Datalabs. Used for conversational Q&A, Scout Reports (12-section IC-style investment memos), Sector Reports, Comparison Reports, and Quick Snapshots.

### PostgreSQL Vector Store (GCP)
Vector embeddings of 60K+ Inc42 articles for RAG (Retrieval-Augmented Generation). Migrating to Elasticsearch with 1536-dimensional dense vectors, upgrading from text-embedding-ada-002 to text-embedding-3-small (5x cheaper, better quality).

### Perplexity Sonar
Real-time web intelligence integrated into the AI pipeline. Provides current web context that supplements the structured database and article corpus.

### LangChain
Framework for LLM orchestration within the n8n pipeline. Manages the agent-as-synthesizer pattern with parallel pre-fetch branches.

## Analytics & Experimentation

### PostHog
Primary product analytics platform. Event tracking, session replay, feature flags, funnel analysis, cohort retention. 42 events tracked across the platform.

### Customer.io
Lifecycle campaign and email notification platform. Handles: welcome sequences, trial reminders (Day 10, Day 12), usage alerts, saved search notifications, watchlist updates. Receives identify calls for user profiles.

### GA4 (Google Analytics 4)
Secondary web analytics. Acquisition channel attribution, organic traffic monitoring, SEO performance tracking.

### Statsig
A/B testing and experimentation platform. Feature flags and controlled experiment framework for product launches, pricing changes, and UX variations.

### Mixpanel (legacy)
Legacy analytics tool, being phased in favor of PostHog.

### UserGuiding
Product onboarding and in-app guidance. Interactive tours, tooltips, and contextual help triggered by user behavior and onboarding state. Powers the guided tour experience after registration.

## Payments

### Razorpay
Payment processing for India. Handles Pro Monthly (Rs 10K), Pro Annual (Rs 65K), Team (Rs 2.5L+) subscriptions and credit purchases. Auto-renewal billing.

### Stripe
International payment processing. Handles non-India subscriptions.

## Monitoring & DevOps

### Datadog
Application Performance Monitoring (APM) and LLM monitoring. Tracks backend performance, API latency, error rates, and AI system quality metrics.

### Cloudflare
CDN, DNS, SSL, and security. Workers reverse proxy in front of Vercel.

### AWS S3
Static asset storage — company logos, social images, generated factsheets.

### GitHub
Source control. Separate frontend and backend repositories with CI/CD pipelines.

### Azure CI/CD
Deployment pipeline managed by external DevOps team.

## Third-Party Data & Enrichment

### Fullenrich API
Contact enrichment and email/phone reveals. Powers the Contacts feature. Each reveal costs 3 credits. Integrated with opt-out/suppression list for DPDP Act compliance.

### MCA / ROC Data
Ministry of Corporate Affairs regulatory filings — financial statements (P&L, Balance Sheet, Cash Flow), PAS-3 cap table/shareholding data, director filings. Unique India-specific data moat that competitors like Crunchbase cannot replicate.

## Design

### Figma
UI/UX design and prototyping. Comprehensive design system with foundations (colors, typography, spacing, elevation, icons), components (navigation, forms, data display, visualization, search), and patterns (page layouts, responsive rules, interactions). Cross-referenced with MUI + Tailwind implementation.

## Marketing & Growth

### Semrush
SEO and competitive analysis. Organic search performance monitoring, keyword research, and competitor visibility tracking.

### MoEngage
Marketing engagement platform. Push notifications and in-app messaging.

### Meta/Google/LinkedIn Ads
Conversion tracking and ROAS calculation via server-side tracking. Event data routed from analytics pipeline.

### HubSpot
CRM for managing enterprise relationships, sales pipeline, and partner communications.
