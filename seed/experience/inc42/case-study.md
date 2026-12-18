---
experience_id: inc42
content_type: case-study
company: Inc42 Media
role: Head of Product, Datalabs
---

# Building India's Deal Intelligence Platform from Zero Inside a Media Company

## The Problem

Inc42 had built India's most-read startup media platform with massive organic traffic and 60K+ articles — but all of it was monetized through advertising. The company sat on a goldmine of proprietary startup data: funding rounds, investor activity, company profiles, MCA regulatory filings, market trends — data that investors, founders, corporate strategy teams, and analysts would pay for. But none of it was structured, none was productized, and there was no subscription revenue.

The competitive landscape was dominated by expensive incumbents: Tracxn ($5K–$30K+/year, 7.5M companies but nascent AI, complex UI, no India-specific advantages), Crunchbase (global but shallow in India), PitchBook (enterprise-only, US-focused), and CB Insights (high price, limited India depth). A significant market gap existed: mid-tier Indian VC firms (<$100M AUM), angel networks, corporate strategy teams, and founders who couldn't justify Tracxn's pricing but needed more than Crunchbase's free tier. An estimated 500+ Indian investment firms were underserved.

The media business model is inherently fragile: depends on ad cycles, vulnerable to platform changes, thin margins. Building a data product was an existential bet — could Inc42 transform from a media company into a data intelligence company?

## The Bet

Bet on a PLG-first approach with a positioning that no competitor could replicate: the intersection of India's deepest regulatory data (MCA filings, PAS-3 cap tables), editorial intelligence (60K+ Inc42 articles integrated via AI/RAG), and AI synthesis maturity (conversational intelligence, not just database queries).

The positioning statement: "Datalabs is India's Deal Intelligence Platform — the only platform that combines India's deepest regulatory financial data, professional editorial intelligence from India's largest startup newsroom, and AI-powered synthesis to help investors and corporate teams discover, evaluate, and act on opportunities in the Indian startup ecosystem."

This was contrarian in multiple ways: PLG in a market that defaults to sales-led, building a product inside a media company, and betting on AI synthesis over raw data volume when competitors like Tracxn had 7.5M+ companies to Datalabs' 73K. The conviction was that 73K deeply-enriched Indian companies with MCA financials, editorial context, and AI intelligence would beat 7.5M shallow global records.

## The Approach

Built everything from scratch with a 10-person team, zero marketing budget, and full ownership across product, engineering, data, AI, growth, marketing, and sales.

**Platform Architecture:** Designed and built a multi-database, multi-cloud architecture: Next.js on Vercel (frontend), Go on Azure VMs (backend), MySQL + Elasticsearch (5 indices) + Redis (application layer), BigQuery → PySpark → PostgreSQL → Kafka (data pipeline). The architecture handles 73K+ companies, 4K+ investors, 23K+ funding rounds, 2K+ acquisitions as interconnected entities with 30+ company filters, cross-entity search, and real-time indexing.

**Data Moat:** Built pipeline infrastructure for India's unique regulatory data: MCA financial statements (P&L, Balance Sheet, Cash Flow, Ratios), PAS-3 cap table/shareholding data, and director filings. This data is publicly available from government sources but requires significant engineering to scrape, parse, normalize, and connect to company entities. No global competitor (Crunchbase, PitchBook) invests in this; Tracxn does it partially. Datalabs does it comprehensively.

**AI Intelligence Layer:** Built Ask Datalabs — a conversational AI system using n8n orchestration (69 nodes), GPT-5.2 as synthesizer, PostgreSQL vector RAG over 60K+ Inc42 articles, Elasticsearch for structured data, and Perplexity Sonar for real-time web context. The system produces Scout Reports (12-section IC-ready investment memos), sector analysis, competitive comparisons, and cited Q&A. Quality: 87/100 automated, Scout Reports 93-96/100.

**PLG Monetization:** Designed a reverse-trial-led PLG model: every new registrant completes mandatory onboarding, gets 14 days of full Pro access (no credit card), then auto-downgrades to Free or converts to paid. Tiered credit system (1/3/5) maps to data value: basic profiles (1), full profiles + contacts + AI summaries (3), AI reports + MCA documents (5). Pricing: Free (25 views/month), Pro (Rs 10K/month or Rs 65K/year), Team (Rs 2.5L+/year, 5+ seats).

**Analytics-First:** Before building most features, built the measurement system: 42 events across 136 properties, routed to 9 destinations (PostHog, Customer.io, GA4, Statsig, etc.). This meant every product decision from day one was grounded in data, not assumptions. Activation was precisely defined (2 searches + 2 list adds) and every step in the funnel was instrumented.

**Organic Growth Engine:** Used Inc42's existing media traffic as the acquisition funnel. My Feed (AI-summarized personalized news), SEO-optimized profile pages (73K+ company pages, 4K+ investor pages, 400+ industry pages), and editorial integration (Datalabs surfaces Inc42 content; Inc42 articles link to Datalabs data) created a content flywheel with zero paid acquisition.

## The Outcome

50L+ ARR within 2 years, 200k monthly visits, 50K+ monthly active users, 30% MoM retention — all with zero ad spend. Top-tier investors, family offices and GTM teams became paying customers. The platform became India's #1 Startup Intelligence Platform by establishing three moats that no competitor can replicate: India regulatory data depth, editorial intelligence, and AI synthesis.

The strategic vision evolved from "Database" to "Deal Intelligence Platform" — a 6-month roadmap: Datalabs Score (0-100 percentile scoring), saved search and watchlist alerts (the single largest gap vs Tracxn), People Search as a first-class entity, REST API, CRM integrations (HubSpot/Salesforce/Affinity), Chrome extension, and Investment Trends dashboards. The goal: "5-person VC firm replaces manual sourcing with Datalabs and says this gives us 70% of what Tracxn does for a fraction of the cost."
