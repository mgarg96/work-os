---
experience_id: shopclips
content_type: tools-and-stack
company: ShopClips
role: CEO, Co-founder
---

# Tools & Technology Stack — ShopClips

## Core Product

### Shopify Liquid Templates
Shopify's templating language — the foundation for integrating the ShopClips widget into any Shopify theme. Liquid is notoriously complex for third-party widget injection: theme-specific layouts, JavaScript conflicts, and performance constraints. Required deep Shopify platform expertise (provided by the tech agency partner).

### Shopify App Framework
Built as a proper Shopify app, installable from the Shopify ecosystem. This meant: OAuth-based authentication, Shopify Admin API integration, storefront rendering, and compliance with Shopify's app review guidelines.

## Video Infrastructure

### Amazon CloudFront (CDN)
Primary video delivery network. Streamed shoppable clips to D2C storefronts across India. CloudFront was chosen for geographic coverage and reliability. The largest infrastructure cost — funded through Amazon's cloud startup credits program, which covered nearly all digital infrastructure spend.

### Video Performance Optimization (Custom)
Purpose-built loading strategy to achieve near-zero additional page load:
- **Progressive loading:** Only first 3 seconds of each video loaded on initial page render
- **Lazy loading:** Entire ShopClips widget loaded lazily (below-fold, on-scroll trigger)
- **Burst-load on play:** First 5 seconds loaded in one request on first play to eliminate buffering
- **Next-video preloading:** Prioritized loading next carousel video while current one plays

### AWS (Amazon Web Services)
Cloud infrastructure for the app backend, API, and video storage. Startup credits program covered the majority of infrastructure costs during the growth phase.

## Design

### Figma
Product design and prototyping for the widget UX, stories feature, and merchant dashboard.

## Sales & GTM

### D2C Offline Networking Events
Primary GTM channel — offline events organized for D2C brands and enablers. Mix of free and paid events. ShopClips used these for market research, pipeline building, and demo-driven customer acquisition.

### Direct Sales (Founder-Led)
All 50 brands acquired through founder-led demos. Sales tool: the product itself — showing each brand what ShopClips looked like on their actual Shopify store with their existing Instagram video inventory.

## Communication & Collaboration

<!-- TODO: Add specific tools (Slack? Google Workspace? Notion?) -->
