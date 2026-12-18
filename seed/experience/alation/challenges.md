---
experience_id: alation
content_type: challenges
company: Alation
role: Senior Product Manager, Lineage
---

# Challenges & Learnings — Alation

## Challenge: Inheriting a Product Area with No Roadmap

**The difficulty:** Data Lineage had operated without a defined product roadmap since February 2025. Engineering effort followed the support queue rather than a strategy, meaning every planning cycle risked repeating the same reactive pattern — fix the loudest ticket, not the highest-leverage problem.

**How it was navigated:** Went back to primary evidence instead of internal opinion. Pulled and classified 319 Salesforce cases across 129 accounts over 6 months, consolidating 37 raw case buckets into 10 strategic problem spaces. This produced an evidence-backed starting point (which bets already shipped, which were still 33%-or-less addressed) that made prioritization defensible to engineering and leadership rather than another opinion in the mix.

## Challenge: Lineage Breaks Silently, and Nobody Can Tell Why

**The difficulty:** The single largest pattern across all 10 problem spaces was that a genuinely missing lineage link and a link that simply hadn't rendered yet looked identical in the UI. Customers had no self-service way to distinguish "not generated," "filtered," "unsupported connector," and "genuinely broken" — so every gap became a support ticket, and trust collapsed the moment lineage was caught wrong even once.

**How it was navigated:** Framed this as the keystone problem rather than one bucket among ten. Proposed a Lineage Health & Diagnostics layer — a per-node "why is this missing?" explainer plus per-datasource coverage dashboards — as bet B1, prioritized P0 specifically because the evidence showed it would deflect volume across every other problem space (observability, QLI reliability, cross-system stitching, BI connector gaps) simultaneously, rather than solving only its own narrow case bucket.

## Challenge: Consumption vs. Creation — Which Gets the Engineering Budget?

**The difficulty:** Lineage Creation work (completeness, reliability, lifecycle management) carries the revenue exposure and support load and could consume 100% of available engineering capacity if left unchecked. But Lineage Consumption (chat-based querying, programmatic API access, agent-readable lineage) is where real, growing demand and the monetizable surface actually live. Funding one at the expense of the other was the recurring tension in every planning conversation.

**How it was navigated:** Defined a North Star Metric — NSM = Lineage Consumption × Trust Score — that forces both halves to move together instead of trading off. A Consumption number alone would reward shipping a chat interface over unreliable data; a Trust Score alone would reward perfect but unused lineage. Multiplying them means neither side can be starved without dragging the whole metric down, which reframed "Creation vs. Consumption" from a zero-sum budget fight into a shared constraint both workstreams have to respect.

## Challenge: Co-Pilot Adoption Was Rising While Trust Stayed Flat

**The difficulty:** Lineage Co-Pilot's conversation volume grew 32% between two telemetry windows, and the readiness mix shifted meaningfully toward self-service reading (24% → 45% of conversations) — on the surface, a clear win. But adjusted soundness held flat (57% vs. 54%) and new confident-wrong-answer defects appeared in the same window (an object-type resolution bug, a draft that asserted work had been done when it hadn't). Scaling a tool that is both more-used and no-more-trustworthy is a real risk, especially when the NSM explicitly gates on trusted lineage.

**How it was navigated:** Did not treat adoption growth as sufficient justification to keep shipping features. Set an explicit 90–95% reliability bar on the core skills (read, debug, create, help) as the condition for Co-Pilot to move further into the roadmap's center, and flagged the new-tenant cold-start gap (38% sound ex-training vs. Westpac's 71%) as the likely churn driver to investigate before adding scope.

## Challenge: Competing Against Platform-Native and Point-Solution Lineage Vendors

**The difficulty:** The competitive matrix showed Alation scoring weak (○) on orchestration/Airflow lineage, Python/non-SQL code parsing, and OpenLineage support — exactly the areas where Collibra, Atlan, Informatica, and IBM Manta scored strong (●). Native warehouse providers (Databricks, Snowflake) also increasingly expose their own lineage, raising the question of why a customer needs a third-party layer at all.

**How it was navigated:** Repositioned Alation's value away from "most complete connector coverage" (a race Alation wasn't winning) toward "unified, end-to-end truth across the multi-cloud enterprise" — the thing no single-vendor ecosystem can offer by definition. Scoped the roadmap's Ingestion & Core Hardening bucket specifically around closing the Airflow/orchestration and OpenLineage gaps, while treating native-platform lineage (Snowflake ACCESS_HISTORY, Databricks system tables) as a source to ingest and enrich rather than compete against directly.

## Challenge: Vendor-Dependent Connectors Carrying Real Cost and Limited Control

**The difficulty:** Several high-traffic connectors (Kafka, Salesforce, Azure Data Factory, and others) were built and maintained by third-party partners (CData, Premier/Definian, Logan Data) at a combined run rate north of $450K/year, with support response times the product team couldn't directly control — evident in open tickets sitting for months (e.g., a Kafka lineage-display bug, an ADF conditional-logic gap) without resolution timelines Alation itself set.

**How it was navigated:** Began scoping a build-vs-buy transition: evaluate bringing Kafka, Salesforce, and Azure Data Factory connectors in-house to both reduce vendor spend (~$116K/year in scoped savings) and gain direct control over fix timelines and roadmap — accepting the tradeoff of upfront engineering investment for long-term cost and reliability control.

## Key Learnings

- **Evidence beats opinion when prioritizing a product with no roadmap.** Reading 319 raw support cases instead of relying on internal assumptions about what was broken produced a materially different (and more defensible) priority order than a stakeholder-driven list would have.
- **A North Star Metric's job is to resolve a specific tension, not just measure activity.** NSM = Consumption × Trust only works because it was designed to stop the Creation-vs-Consumption budget fight — a metric that doesn't target a real disagreement doesn't change behavior.
- **Adoption growth and trust are separate signals, and conflating them is how products scale their own failure modes.** Co-Pilot's usage growth looked unambiguously good until the soundness and defect data were examined separately.
- **"Silent failure" is the highest-leverage class of bug to fix in an infrastructure product.** A visible, well-explained gap is a minor UX issue; an invisible gap that masquerades as "it's fine" is what erodes trust in the entire platform.
