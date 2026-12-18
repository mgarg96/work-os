---
experience_id: alation
content_type: projects
company: Alation
role: Senior Product Manager, Lineage
---

# Key Projects at Alation

## 1. Lineage Strategy & Supportability — Case-Analysis-Driven Roadmap

**What:** A ground-up strategy document reframing Lineage from reactive case-driven engineering into a prioritized, evidence-backed roadmap.

**Problem:** No defined Lineage roadmap had existed since February 2025; engineering followed the loudest support ticket rather than a strategy.

**What Madhur did:** Read and classified 319 Salesforce cases across 129 accounts (6 months of data) into 37 raw buckets, consolidated into 10 strategic problem spaces (QLI Reliability, Lineage Observability & Trust, Cross-System Stitching, Lineage Lifecycle, SQL Parsing Coverage, BI Connector Lineage, Native Modern-Stack Lineage, Lineage-via-API, Graph Scale, Self-Service Config). For each space, built the full chain: Problem → Evidence → Root Cause → Product Gap → Customer Impact → Strategic Opportunity. Consolidated into 10 product bets (B1–B10) with priority, pillar mapping, and dependencies, and identified the keystone bet (B1: Lineage Health & Diagnostics).

**Outcome:** Confirmed 53% of recent cases already mapped to a shipped bet (Apr–Aug 2026), validating the foundational burn-down and justifying a shift to strategic investment. Report became "the single reference point for the Lineage roadmap," prepared for Product Leadership (Aug 30, 2026).

## 2. Q4'26 Product Vision & North Star Metric

**What:** The strategic vision document defining Lineage's North Star Metric and the Epic/Story framework the team plans against.

**What Madhur did:** Defined NSM = Lineage Consumption × Trust Score, with Trust Score = (Coverage × Correctness × Freshness)^(1/3) — each sub-metric instrumentable from existing telemetry (consumption events, user pushback/audit sampling, QLI/MDE SLA adherence). Built a 15-story roadmap framework: 10 Consumption stories (Q1 "what's upstream" through Q10 "headless, agent-consumed lineage") and 5 Creation stories (C1 Complete through C5 Application-grouped lineage), each tagged table-stakes / emerging / differentiation / north-star. Analyzed Lineage Co-Pilot conversation data (72 baseline, 69 follow-up conversations across 9 production clusters) to validate that Consumption demand was real and rising (24%→45% of conversations).

**Outcome:** Gave the Lineage Pod a single metric that forces Creation and Consumption investment to move together rather than trade off, and a roadmap bucket structure (A. Chat with Lineage, B. Alation 2.0 Connectivity, C. Ingestion & Core Hardening) mapped to Revelation (Alation's internal conference) framing.

## 3. Alation Lineage Feature/Gap/Competitive Map

**What:** A living reference document mapping current lineage capabilities, deployment status, internal gaps, connector status, and competitive positioning.

**What Madhur did:** Built and owns six tabs: Feature Inventory (19 lineage generation methods and their GA/beta/gap status), Deployment Status (actual customer-facing rollout — e.g., Lineage in AA at 791 tenants, RDBMS cross-system lineage built but flag-gated at 0 customers), Gap Register (20+ named gaps with Jira/case citations and priority), Connector Status (17 connectors scored GA/beta/not-covered), Competitive Matrix (9 competitors × 10 capability dimensions), and a Roadmap tab mapping findings to GT's pillars and the Revelation conference narrative. Sourced from direct engineering 1:1s (Ben, Bharath), Slack channels, Confluence design docs, and competitive web research.

**Outcome:** Identified Alation's clearest competitive gaps (orchestration/Airflow lineage, Python/non-SQL code parsing, OpenLineage maturity — all scored weak vs. Collibra/Atlan/Informatica/IBM Manta) and fed directly into the Ingestion & Core Hardening roadmap bucket.

## 4. Lineage Co-Pilot — Beta to GA Path

**What:** Drove the self-service, conversational lineage-troubleshooting agent from closed/open beta toward general availability.

**What Madhur did:** Defined the skill taxonomy (lineage-debug, lineage-help, lineage-create, lineage-read, escalation/case-classification) and set the reliability target (90–95%) across all four core skills as the GA gate. Ran a two-window telemetry comparison (Logfire + full transcript review across 9 production clusters) tracking adoption, soundness, dead-ends, and cost per conversation. Owned the Beta launch logistics directly: Pendo setup, community post + blog + video, feature-flag rollout, calendar-invite coordination, and field communication sequencing (launched Aug 12, 2026; wider open beta Aug 26, 2026).

**Outcome:** Adoption +32% (3.1→4.1 conversations/day) with a real behavior shift toward self-service reading (24%→45% of conversations). Identified and flagged unresolved trust gaps (flat 57% soundness, new confident-wrong-answer defects, weak new-tenant cold-start at 38% sound vs. Westpac's 71%) as blockers to further scope expansion, rather than scaling past them.

## 5. AIOS Lineage — Platform Launch GTM

**What:** Owned Lineage's go-to-market content as part of Alation's company-wide, 6-product AIOS launch (Sept 17, 2026).

**What Madhur did:** Delivered the Lineage webpage (alation.com/aios/lineage), sales deck, and demo in Wave 2 of the launch (alongside Ontologies, Agents, Marketplace, Catalog, Analytics, Connectors). Coordinated with PMM web-copy DRI (John Hooper) and category leadership (Satyen, Martina) on page structure and launch sequencing. Authored the public feature-launch blog ("Lineage, Re-Introduced: Complete, Accurate & Accessible") translating the quarter's shipped technical work into customer narrative.

**Outcome:** Lineage launched as one of six flagship AIOS products on Sept 17, 2026, contributing to a company-wide email send reaching 152,878 prospects (30.8% open rate) and 49,817 customers.

## 6. Permission-Aware Lineage — Discovery & Scoping

**What:** Scoping a top-voted, multi-idea-cluster customer ask: making the lineage graph respect Alation's existing permission model for both viewing and creating/editing/deleting lineage.

**What Madhur did:** Owns discovery across 5 related customer ideas (CI-I-1008, CI-I-1629, CI-I-2468, CI-I-2807, CI-I-2703 — 50 combined votes across 26 orgs) and named customer asks (Cona: hide objects a user lacks permission on; DHL Express: collapse upstream to a generic node when permission is restricted; J&J: a live support case). Responsible for defining the permission matrix across user types and deciding GA vs. private-beta sequencing.

**Outcome:** In active scoping as of Q4'26, flagged as "one of the most demanding themes in the ideas portal" — a clear example of translating diffuse customer signal (multiple overlapping idea-portal requests) into a single scoped initiative.

## 7. Connector Vendor Management & Build-vs-Buy Evaluation

**What:** Ongoing management of ~15 partner-built connectors representing ~$450K+/year in licensing spend, with an active evaluation to bring three high-traffic connectors in-house.

**What Madhur did:** Tracked per-connector spend, customer count, open issues, and partner (CData, Informatica/Premier-Definian, Logan Data) across all managed connectors. Identified Kafka, Salesforce, and Azure Data Factory as the highest-value in-house build candidates — scoped against unresolved partner-side limitations (no Protobuf schema support in Kafka, no custom-object query support in Salesforce, no conditional-logic activity support in ADF) that were blocking active customer requests (Upstart, TruStage, IndusInd Bank).

**Outcome:** Produced a draft build-vs-buy plan projecting ~$116K/year in savings from unshackling the three highest-priority connectors from partner dependency, while creating Alation-owned IP and direct control over fix timelines.
