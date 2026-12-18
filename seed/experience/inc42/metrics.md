---
experience_id: inc42
content_type: metrics
company: Inc42 Media
role: Head of Product, Datalabs
---

# Impact Metrics — Inc42 Media

## ARR: 50L+

**What it measures:** Annual Recurring Revenue from paid subscriptions to Inc42 Datalabs.

**Baseline:** Zero. No subscription product existed before Datalabs.

**How it was achieved:** PLG funnel converting Inc42's organic media traffic into Datalabs users. Conversion path: media article → data mention → free account signup → 14-day reverse Pro trial → value discovery → paid conversion (Pro Monthly Rs 10K/month, Pro Annual Rs 65K/year, Team Rs 2.5L+/year). No outbound sales team, no paid advertising. Enterprise deals with institutional investors, family offices and GTM teams added a high-value revenue layer on top of self-serve.

**Time to achieve:** Within 2 years of launch, starting from zero.

**Revenue model:** Tiered subscriptions + credit-based consumption (1/3/5 credits per action). Contacts as a separate add-on (Rs 20K/year for Pro, included in Team). Credit system designed for value-based pricing: basic data (1 credit), premium data + contacts + AI summaries (3 credits), AI reports + MCA documents (5 credits).

## Monthly Visits: 200k+

**What it measures:** Monthly visits to the Inc42 Datalabs platform.

**Baseline:** Zero.

**How it was achieved:** Entirely organic. Three growth channels: (1) Inc42 media articles referencing Datalabs data (content flywheel); (2) Programmatic SEO — 73K+ company pages, 4K+ investor pages, 400+ industry profile pages, each with FAQ sections targeting long-tail search queries; (3) Word-of-mouth and branded exports.

## Users: 50K+ MAU

**What it measures:** Monthly active users on the Datalabs platform.

**Baseline:** Zero.

**How it was achieved:** Frictionless registration (Auth0-powered), mandatory onboarding → 14-day reverse Pro trial. Registration rate is 3.28% of visitors (target: 5%). Key conversion surfaces: Freewall on profile pages (A/B testing short vs long copy with company-name personalization), Pro lock modals on advanced features.

## Retention: 30% MoM

**What it measures:** Month-over-month user retention.

**How it was achieved:** Product-driven engagement loops: My Feed (AI-summarized daily news digest), Saved Searches (auto-updating when new companies match filters), email alerts via Customer.io (funding events, acquisitions, headcount changes for watchlisted companies). Activation definition: 2 searches + 2 items added to a list — each step increases switching cost.

## Ad Spend: Zero

**What it measures:** Total paid acquisition spend since launch.

**Strategic rationale:** PLG-first requires the product to be the growth engine. Instead of buying traffic, invested in: data quality, SEO (programmatic pages for every entity), media integration (Inc42's traffic as the funnel), and product virality (branded exports, share buttons). The constraint forced every user to be earned through product value.

## Platform Scale: 73K+ Companies

**What it measures:** The size of the structured startup database.

**Breakdown:**
| Entity | Count |
|--------|-------|
| Companies | 73,385+ |
| Investors | 4,049+ |
| Funding Rounds | 23,477+ |
| Acquisitions | 2,060+ |
| Person Profiles | 23,000+ (target: 50K+ within 6 months) |
| Industries | 400+ (~20 top-level, 3-level hierarchy) |
| Inc42 Articles (RAG corpus) | 60,000+ |
| Research Reports | 200+ |

**Data depth per company:** Overview, financials (MCA P&L, Balance Sheet, Cash Flow, Ratios), funding history (all rounds with investor details), cap table (PAS-3 shareholding), investments, acquisitions, key people, latest news from Inc42. 50+ metrics per company profile.

**How it was achieved:** Multi-source data pipeline: BigQuery (warehouse) → PySpark processing → PostgreSQL → Kafka parallel sync → MySQL + Elasticsearch. Sources include: Inc42 proprietary data, MCA regulatory filings, web scraping, CRM sync, and AI-powered extraction from unstructured text.

## Team Size: 10

**What it measures:** Core Datalabs team.

**Composition:** Head of Product (Madhur), Tech Lead, Backend (Go), 2x Frontend (Next.js), QA, UI/UX Designer, Growth Manager, Data Lead, External DevOps. Reports to Utkarsh (Founder).

## AI Quality: 87/100 LLM Judge

**What it measures:** Ask Datalabs AI response quality.

**Current performance (v3.20.0, March 2026):**
- Eval pass rate: 100% (20/20 quick eval)
- LLM judge quality: 87/100 (target: 70+)
- Scout Report quality: 93-96/100
- P50 latency: ~32s cold, ~12s cached

**Target:** LLM judge score 70+ through: citation accuracy improvement, data freshness, India-specific knowledge (MCA terminology, Indian VC landscape), and latency reduction (<20s cold, <8s cached).

## Registration Rate: 3.28%

**What it measures:** Visitor-to-registration conversion rate.

**Current:** 3.28%. Company Profile pages underperform at 1.72%.

**Target:** 5%.

**Levers being tested:** Freewall A/B testing (short vs long copy), company-name-personalized CTAs, removing Trending sidebar for guests on profile pages, mandatory onboarding flow, reverse Pro trial positioning.
