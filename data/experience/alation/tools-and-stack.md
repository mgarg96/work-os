---
experience_id: alation
content_type: tools-and-stack
company: Alation
role: Senior Product Manager, Lineage
---

# Tools & Technology Stack — Alation

Lineage at Alation runs across a technical ingestion/parsing stack, an agentic/AI layer (Lineage Co-Pilot, Agent Studio), and a standard enterprise PM toolchain for case analysis, roadmap tracking, and GTM content.

## Lineage Generation & Ingestion

### Query Log Ingestion (QLI) + GSP SQL Parser
Core technical-lineage generation mechanism — parses executed SQL (INSERT…SELECT, CTAS, MERGE) from query history into lineage edges. ~80% RDBMS coverage where query history exists. GSP (the parser service) has known reliability issues under CLL parsing load (OOM P1s), addressed via a proactive observability dashboard.

### Metadata Extraction (MDE)
Design-time lineage generation — analyzes view definitions, data models, ETL pipeline definitions, and BI system APIs (CREATE VIEW statements, system tables like Databricks system.lineage / Snowflake access_history, stored procedures).

### OpenLineage
Open-standard, event-based lineage ingestion from instrumented pipelines (Airflow, Spark). Status: DEV/beta — flag-gated, COMPLETE-events-only, lacking retry/DLQ/admin UI. Scoped for hardening as a P0 roadmap bet.

### Critical Data Manager (CDM) / AnyType
Business and application lineage generation mechanism — Critical Lineage, Application Registry, App-to-App lineage, EUC Register.

## Connectors (Direct & Partner-Managed)

### Databricks Unity Catalog, SageMaker, SAP HANA, dbt (manifest.json), Denodo, Microsoft Fabric
Direct-lineage connectors at varying GA maturity (Unity Catalog and SageMaker GA; Denodo in review; Fabric in closed beta).

### Snowflake, Redshift, SQL Server, Oracle, BigQuery, Postgres
High-usage RDBMS connectors with QLI + direct-lineage support; Snowflake specifically flagged for QLI erosion (SET/session var filtering, dynamic-table gaps).

### Power BI, Tableau, Qlik Sense, SAP BusinessObjects
BI connector lineage via scanner/parsing (Power BI's M-Query/DAX parsing is regex-based, a known gap vs. a grammar-based parser).

### Partner-managed connectors (CData, Informatica/Premier-Definian, Logan Data)
Salesforce, Kafka, MongoDB, Azure Data Factory, ServiceNow, TIBCO Spotfire, Talend, Informatica CDI/PowerCenter, SSAS, DynamoDB, ElasticSearch, TIBCO DV, CosmosDB, Workday, Adobe Analytics — representing ~$450K+/year in managed vendor spend.

## Agentic / AI Layer

### Lineage Co-Pilot
Conversational, self-service lineage troubleshooting and query agent built on Agent Studio — skills include lineage-debug, lineage-help, lineage-create, lineage-read, and escalation/case-classification. Measured via Logfire telemetry and manual transcript review.

### Agent Studio
Alation's internal agent-building platform; hosts Lineage Builder Agent / Get Lineage tool (create/update/debug lineage, auto-discover from Snowflake) and Lineage Co-Pilot.

### MCP (Model Context Protocol)
Emerging access pattern for AI agents (e.g., Claude Code, Copilot) to query lineage read-only — an active customer ask tracked as a roadmap signal.

## Consumption & Analytics

### Lineage in Alation Analytics (AA) v2
GA'd analytics surface exposing the lineage graph as queryable data — 791+ tenants including 8 Ultra Large accounts (General Mills, CHS, AMD, ADP, Disney, United Airlines, Woodside).

### Lineage & Dataflow APIs
Public API surface for programmatic lineage read/write, including bulk upload (1,000-row limit) and the V2/V3 dataflow endpoints under active hardening.

## Evidence, Tracking & Collaboration

### Salesforce
Primary source for the 319-case support-ticket analysis underpinning the Lineage Strategy report; case data pulled and classified manually (direct Jira access was blocked for parts of the analysis, requiring Confluence-transcribed Jira keys).

### Confluence & Jira (Atlassian)
Engineering design docs, Jira ticket tracking (AL-XXXXX keys), and squad analysis documentation.

### Aha! (Ideas Portal)
Customer-idea voting and prioritization signal source (e.g., CI-I-644 "Lineage to Alation Analytics" — 157 votes, shipped; CI-I-2401 lineage export — 20 votes, $8.71M ARR impacted).

### Slack
Primary cross-functional coordination channel (#rnd-lineage, #lineage-help, #connector-general, #alation-ai, #customer-merkle, #squad-cdm) — cited as a direct evidence source in the feature/gap map.

### Logfire
Telemetry platform used for Lineage Co-Pilot conversation analysis and the baseline-vs-follow-up adoption/trust comparison.

### Google Sheets / Google Docs
Roadmap master trackers (Lineage Product Roadmap, Alation_Lineage_Map), the Salesforce case-analysis working doc, and the Q4'26 Product Vision doc.

## GTM & Launch

### alation.com/aios/lineage
Public-facing Lineage product page, owned end-to-end as part of the AIOS platform launch.

### Marketo
Email campaign execution for the AIOS launch (GLB-WC-2026-09-17 program codes) — customer and prospect sends tracked for open/click performance.
