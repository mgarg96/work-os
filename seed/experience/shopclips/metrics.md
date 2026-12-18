---
experience_id: shopclips
content_type: metrics
company: ShopClips
role: CEO, Co-founder
---

# Impact Metrics — ShopClips

## D2C Brands: 50

**What it measures:** Total paying D2C brand customers onboarded onto the ShopClips Shopify app.

**Baseline:** Zero.

**Growth trajectory:**
- **Months 1-6:** Product development + GTM validation through D2C offline networking events
- **Months 7-9:** First 20 brands through founder-led, demo-driven sales
- **Months 10-11:** Next 30 brands during pre-Diwali surge (D2C brands invest heavily before India's biggest shopping season)

**How they were acquired:** Entirely founder-led. GTM through D2C offline networking events (some free, some paid), direct demos using each brand's actual Shopify storefront and existing Instagram video inventory.

## Funding: 50L

**What it measures:** Total capital raised for ShopClips.

**Source:** BITS Pilani alumnus running a tech agency in Chennai for 10+ years. He had independently been exploring the same product thesis (video + e-commerce convergence). The alignment on vision made the fundraise a meeting of minds, not a cold pitch.

**What it included:** Capital (INR 50L) + access to the tech agency's development team — particularly valuable for Shopify Liquid template expertise that the initial team lacked.

## Time to First Customers: 9 Months (6 build + 3 acquire)

**What it measures:** Total time from company start to first paying customers.

**Breakdown:**
- **6 months:** Product development, Shopify integration, CDN optimization, and GTM validation through D2C networking events
- **3 months:** First 20 brands acquired through demo-driven sales

## Video Load Performance: Near-Zero Additional Page Load

**What it measures:** Additional page load time imposed by the ShopClips widget on host Shopify stores.

**Why it matters:** Any latency on product pages directly reduces conversion. If ShopClips slowed down the pages it was supposed to improve, the product would be self-defeating.

**How it was achieved:** Progressive loading (3-second initial load), lazy loading on the widget, burst-load first 5 seconds on play, next-video preloading. CloudFront CDN on AWS startup credits.

## Infrastructure Cost: Near-Zero (AWS Credits)

**What it measures:** Digital infrastructure spend covered by Amazon's cloud startup credits program.

**Context:** CDN was the largest cost — streaming video across geography. AWS startup credits covered nearly all CloudFront and infrastructure costs, effectively subsidizing the company's entire digital infrastructure during the growth phase. This was a deliberate strategy: use cloud credits to defer infrastructure costs until revenue could sustain them.
