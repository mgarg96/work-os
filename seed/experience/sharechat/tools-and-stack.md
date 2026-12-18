---
experience_id: sharechat
content_type: tools-and-stack
company: ShareChat
role: Product Manager, Real Money Gaming (Jeet11)
---

# Tools & Technology Stack — ShareChat

The ShareChat role spanned two technology contexts: ShareChat's massive platform infrastructure (which the Jeet11 team leveraged for distribution and data) and the purpose-built operations stack for the retail network.

## ShareChat Platform Infrastructure (Company-Wide)

The platform Madhur worked within and leveraged for distribution:

### Google Cloud Platform (GCP)
All ShareChat services hosted on GCP. The company's infrastructure processed 6-8 petabytes of data daily and handled 2.4M requests per second.

### Google Kubernetes Engine (GKE)
Container orchestration for all microservices. ShareChat ran a highly distributed architecture on GKE.

### GoLang
Primary backend language. ShareChat migrated from Node.js to Go, achieving 90% infrastructure cost reduction on many services. The engineering team forked caching and gRPC libraries to eliminate mutex contention.

### Google Spanner + BigTable + ScyllaDB
Database layer: Google Spanner for relational data, BigTable for non-relational data, ScyllaDB for specific high-throughput use cases.

### Content Moderation & AI
Multimodal AI-powered content moderation handling 3M+ daily posts. 100+ AI/ML team. ML recommendation engine optimized for vernacular content across 15+ Indian languages.

## Jeet11 Retail Operations Stack (Purpose-Built)

Separate, simpler stack designed for field operations reliability:

### Retail Operations App (React Native)
Cross-platform mobile app built with React Native for managing the 10,000+ retail outlet network. Features: partner onboarding, transaction processing (gaming deposits + virtual rooms recharges), commission tracking, and performance monitoring. Designed for offline-tolerance, low-bandwidth environments, and non-technical retail partners. Monitored day-to-day activities at every level: individual executive, retailer, city (TSM), region (RBM), and country-wide aggregates.

### Internal Tools & Automation
Automated reporting, commission calculation and reconciliation, territory management, operational alerts, and scheme tracking (distributor incentives, retailer discounts, marketing agency deployments). Built during the BA phase as part of the analytics infrastructure.

## Data & Analytics

### SQL
Primary tool for unit economics analysis and business intelligence. Built CM1/CM2 models, per-partner P&L analysis, and growth analytics using SQL against ShareChat's data infrastructure.

### Metabase
BI and dashboarding tool for operational reporting. Built dashboards for daily GMV tracking, partner performance scoring, territory metrics, campaign attribution, and field force activity monitoring.

### Campaign Analytics
Cross-promotion conversion tracking (ShareChat/Moj → Jeet11), creator campaign ROI measurement, and acquisition channel attribution (offline retail vs cross-platform vs organic).

## Product Management

### Jira
Sprint planning, backlog management, and feature tracking for the Jeet11 product team.

## Cross-Platform Distribution Tools

### ShareChat Ad System
Internal advertising platform used to run performance campaigns targeting relevant user segments on the 160M+ MAU platform for Jeet11 distribution.

### Creator Partnership Tools
Tools for managing creator campaigns across ShareChat and Moj platforms — content creation, distribution tracking, and campaign performance measurement.

## Payments

### Razorpay
Payment gateway processing real-money transactions: player deposits into gaming wallets, contest payouts, and virtual rooms recharge flows through the retail network. Handled compliance with state-level fantasy sports regulations.

## Communication & Collaboration

### Slack
Internal team communication — product discussions, engineering coordination, operational alerts, and cross-functional updates.

### Google Workspace
Google Docs, Sheets, and Meet for documentation, collaborative planning, and meetings. Google Sheets also used for ad-hoc analysis and reporting alongside Metabase dashboards.

## Compliance

### Regulatory Compliance Tools
State-level geographic verification flows ensuring users in restricted states (Assam, Arunachal Pradesh, Odisha, Sikkim, Telangana) couldn't access real-money features. Integrated into both the consumer app (Jeet11) and the retail operations app (partner restrictions).
