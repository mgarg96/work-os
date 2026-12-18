---
experience_id: alation
content_type: case-study
company: Alation
role: Senior Product Manager, Lineage
---

# Rebuilding Alation's Lineage Strategy: From Reactive Support Queue to Data-Backed Roadmap

## The Problem

Since February 2025, Data Lineage at Alation had no clearly defined product roadmap. A significant share of that period went to closing foundational and technical gaps — parser bugs, pipeline reliability issues, resolution defects — that had to be fixed before the next phase of investment could mean anything. The operating mode was reactive and case-driven: engineering effort followed whatever support ticket was loudest, not a strategy.

The symptom underneath nearly every lineage support case was the same pattern: lineage doesn't just break, it breaks *silently* — incomplete, incorrect, or stale, with no visibility into why. A genuinely missing link and a link that simply hadn't been generated yet looked identical in the UI. Customers couldn't self-diagnose, so the support queue had become the de facto explainability layer for the entire product.

## The Bet

Rather than keep triaging case-by-case, the bet was to go back to the raw evidence — every lineage-tagged Salesforce case over the trailing 6 months — and derive the strategy from what customers were actually hitting, not from internal assumptions about what Lineage should be.

The thesis that came out of that analysis: **stop treating "lineage is missing" and "lineage is broken" as the same blank screen.** Make lineage account for itself — explain every gap, keep itself current, and let admins fix it without filing a ticket — on top of a resilient stitching-and-parsing core and an honest ingestion pipeline. Do that, and the majority of existing case volume becomes self-service before it's ever filed.

## The Approach

**Evidence-first case analysis.** Read and classified 319 Salesforce cases across 129 accounts (Feb–Aug 2026) into 37 raw buckets, then consolidated those into **10 strategic problem spaces** (e.g., QLI Reliability & Observability — 43 cases/29 accounts; Lineage Observability & Trust — 48 cases/38 accounts, the largest and broadest; Cross-System Stitching — 28 cases/15 accounts; Lineage Lifecycle — 33 cases/26 accounts). Confirmed that 53% of recent cases already mapped to a bet that had shipped between April–August 2026, proving the foundational burn-down was real and that the moment to shift from point-fixes to durable strategic bets had arrived.

**Prioritization framework.** Mapped the 10 problem spaces to Alation's existing lineage pillars (Complete, Connected, Accessible) plus a new pillar the evidence demanded — **Explainable/Observable** — since none of the three existing pillars had an explicit home for observability, lifecycle, or reliability failures. Consolidated the ten problem spaces into **10 product bets (B1–B10)**, each with problem, root cause, product idea, expected outcome, evidence, and dependency mapping. Identified the keystone bet: a **Lineage Health & Diagnostics layer** (per-node "why is this missing?" explainer + per-datasource coverage dashboards) — the single highest-leverage build because it deflects volume across all ten problem spaces simultaneously.

**North Star Metric definition.** Separately, authored the Q4'26 product vision defining a North Star Metric: **NSM = Lineage Consumption × Trust Score**, where Trust Score = (Coverage × Correctness × Freshness)^(1/3). This resolved a recurring prioritization tension — whether to fund Lineage Creation (completeness, which carries the support/revenue-exposure load) or Lineage Consumption (the growing, monetizable surface) — by making both halves of the formula move together instead of trading off against each other. Built a parallel Epic/Story framework: 10 Consumption stories (Q1–Q10, from "what's upstream of this object" through to a headless, agent-consumed end state) and 5 Creation stories (C1–C5, from basic completeness through to business-application grouping).

**Co-Pilot as the proof point.** Used Lineage Co-Pilot — a self-service, natural-language lineage troubleshooting agent in open beta — as the first real-world signal for the Consumption thesis. Tracked a 9-cluster telemetry comparison across two time windows (baseline: Sep 7–Oct 5; follow-up: Oct 6–26), showing adoption up 32% (3.1 → 4.1 conversations/day) and a genuine behavior shift: routine lineage reading rose from 24% to 45% of conversations as debugging's share fell — direct evidence that the Consumption bet was real demand, not a hypothesis. Flagged that trust metrics were flat (adjusted soundness 57% vs 54%) and new confident-wrong-answer defects had appeared, and used that to set a 90–95% reliability bar as the gate before further Co-Pilot investment.

**GTM ownership.** Owned the Lineage product line's go-to-market content as part of Alation's company-wide AIOS launch (Sept 17, 2026): the public webpage (alation.com/aios/lineage), sales deck, and demo — one of six flagship AIOS products launched that day, alongside Governance, Quality, Curation, Ontologies, and Agents. Authored the public feature-launch blog ("Lineage, Re-Introduced") translating the shipped technical work — OpenLineage ingestion fixes, RDBMS-to-RDBMS cross-system lineage, Lineage Co-Pilot, self-service delete-by-source, time-based filtering, and Lineage in Alation Analytics GA — into customer-facing narrative organized around three themes: Complete, Accurate, and Accessible lineage.

## The Outcome

Converted a product area with no roadmap and a reactive support-driven operating model into a prioritized, evidence-backed strategy with a defined North Star Metric, 10 consolidated product bets ranked P0–P2, and a live Consumption-vs-Creation framework the Lineage Pod plans against. Shipped and publicly launched a wave of lineage completeness and accessibility features (cross-system lineage GA, Lineage in Alation Analytics GA across 791+ tenants, Lineage Co-Pilot beta) as part of the broader AIOS platform narrative, while building the connective tissue (the feature/gap/competitive map, the Salesforce case-analysis framework) that lets the next roadmap cycle be run the same evidence-first way.
