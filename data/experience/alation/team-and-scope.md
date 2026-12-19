---
experience_id: alation
content_type: team-and-scope
company: Alation
role: Senior Product Manager, Lineage
---

# Team & Scope — Alation

## Role Scope

Senior Product Manager owning the Lineage product line, one of four Product Components under the "Data" layer of Alation's AIOS platform narrative (alongside Catalog, Quality, and Curation). The role spans product strategy (roadmap, prioritization, NSM definition), technical depth (QLI/MDE pipelines, parser behavior, connector architecture, cross-system stitching), customer-evidence analysis (Salesforce case mining, competitive benchmarking), and go-to-market ownership (webpage, deck, demo, launch content) for Lineage — a narrower, more technically-embedded scope than a generalist PM role, closer to a technical/platform PM for a specific data-infrastructure capability inside a larger governance platform.

## Reporting Structure

Reports to **GT**, who owns the Lineage pillar/vision at the Director/VP level and is referenced throughout roadmap docs as the final arbiter on pillar framing and prioritization calls ("GT wants to accelerate," "GT's pillars"). Internal references describe Madhur as "ramping" on Lineage under GT, consistent with a mid-2026 start on the product line.

## Team Composition — Lineage Squad / Pod

Cross-functional engineering squad Madhur coordinates with day to day (not a direct management line — a product-engineering working squad):

| Person | Role / Domain |
|--------|---------------|
| **Bharath** | Engineering lead, connector/RDBMS lineage, cross-system stitching |
| **Chirag** | Engineering — GA rollouts, AA/dataflow-ID work, infrastructure migrations |
| **Elizabeth** | Engineering — staging cleanup, CLL fixes, Harness pipeline |
| **Ketan** | Engineering — Lineage in AA, Chat with Lineage self-service |
| **Aniket** | Engineering — API/deletion endpoints, dbt lineage versioning |
| **Albin** | Engineering — temp/deleted-object handling, parser cleanliness |
| **Vidhyabhushan (Vidhya)** | Engineering — Databricks Unity connector, custom field metadata |
| **Ben** | Connector/lineage SME (ETL, BI connectors) |

## Organizational Context

Alation organizes its roadmap under "AIOS" — a company-wide platform narrative with six layers (Data, Context, Governance, Agents, Self-Improving, Open). Lineage sits in the Data layer alongside Catalog, Quality, and Curation, and is one of six products launched together in the Sept 17, 2026 AIOS go-to-market wave. The broader product org includes parallel PM owners for adjacent components and solutions: **Luke** (Agentic Data Governance, Critical Data Manager), **Kyle** (Quality, AI Governance, Pipelines & Observability), **Robb** (Governed AI/BI, Marketplace, Data Products), **David K** (Agents/Agent Studio, Agentic Automation), **Joseph** (Curation), **Aditi** (Analytics), **Ben/Neeraj** (Connectors + SDKs).

PMM/GTM execution runs through dedicated web-copy and deck DRIs (**John Hooper**, **Meghan Lesh**) and category leadership (**Satyen**, **Martina**) who rule on cross-cutting content decisions (e.g., which components get standalone pages vs. sections of the shared AIOS deck).

## Decision-Making Authority

- **Product strategy:** Roadmap prioritization for Lineage, NSM definition, Epic/Story framework (Consumption Q1–Q10, Creation C1–C5), bet sequencing (B1–B10)
- **Technical:** Scoping calls on parser behavior, QLI reliability investment, cross-system stitching resolver design, feature-flag rollout for temp/deleted/uncataloged object handling
- **Evidence/analysis:** Owns the Salesforce case-analysis methodology and the feature/gap/competitive map as living reference documents
- **GTM:** Owns Lineage's AIOS webpage, deck, and demo content; decides what ships in customer-facing launch narrative vs. internal roadmap framing
- **Vendor management:** Evaluates partner connector spend (CData, Informatica/Premier, Logan Data) and scopes build-vs-buy decisions
- **Beta/GA gating:** Sets reliability bars (e.g., 90–95% Co-Pilot soundness) and customer-feedback thresholds (e.g., "gather feedback from 3–4 more customers" before Lineage Co-Pilot GA) before features graduate

## Key Cross-Functional Relationships

- **Lineage Squad engineers** (Bharath, Chirag, Elizabeth, Ketan, Aniket, Albin, Vidhya) — daily scoping, GA readiness, bug triage
- **Enterprise customers in active lineage escalations** — Westpac, Merkle, General Mills, Truist, CONA, KeyBank, Nomura, Dell, J&J, AbbVie, 7-Eleven, Sainsbury's, Flutter
- **AIOS PMM leadership** (Satyen, Martina) and web-copy DRIs (John Hooper, Meghan Lesh) — launch content sequencing and format decisions
- **Peer product owners** across Governance, Quality, Curation, Agents, Marketplace, Analytics, Connectors — shared deck/demo decisions and cross-component dependencies (e.g., Lineage Health & Diagnostics depends on signals from Catalog/Quality)
