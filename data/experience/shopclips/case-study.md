---
experience_id: shopclips
content_type: case-study
company: ShopClips
role: CEO, Co-founder
---

# The Founder Chapter: Rethinking Product Pages for India's D2C Ecosystem

## The Problem

For over a decade, e-commerce product pages had remained fundamentally the same: images, text descriptions, specifications, and reviews. But consumer discovery behavior had shifted dramatically — people spent hours on Instagram Reels and YouTube Shorts but bounced from Amazon product pages. The mode of engagement had changed to video + voice, yet the place where purchase decisions actually happen (the product page) was still stuck in the image-and-text era. Reading through product descriptions across multiple pages was time-consuming, and most customers didn't bother.

D2C brands in India faced a compounding problem. Their #1 challenge was sales. Selling on e-commerce platforms (Amazon, Flipkart) meant paying heavy commissions on every transaction — eating into margins. So brands moved to their own Shopify stores, driving traffic through social media and search engines, spending less than platform commissions. This created the Shopify ecosystem expansion in India, and with it, an "enabler" market: every service the e-commerce platforms bundled (traffic, conversion funnels, search, payments, logistics, reviews) became a standalone SaaS opportunity for D2C brand owners.

The insight came from connecting multiple worlds. At ShareChat, Madhur had worked with 10,000+ retail outlets — small businesses (kirana stores, apparel shops, food outlets) running profitably for generations. Drawing parallels between physical and digital retail exposed the D2C ecosystem: ambitious business owners' sons taking family supply chains online, first-generation entrepreneurs who had sorted sourcing and now needed distribution. Same base product, channel expanded from physical-first to digital-first. A background in media and entertainment (Viacom18) plus witnessing the video/live commerce explosion made the thesis clear: bring the discovery mode that works (short video) to the place where purchases happen (product pages).

## The Bet

Build a Shopify app that converts static product pages into video-first discovery experiences — short shoppable clips linked to product pages, plus Instagram-style stories at the top of the page. Sell it as a subscription to D2C brands. The hypothesis: if the mode of discovery on social media (video + voice) drives 10x more engagement than static content, applying the same format to product pages should meaningfully improve conversion.

This wasn't just a video player widget — it was a bet that the fundamental UX of e-commerce product pages was broken and that the first tool to fix it at scale would capture a large enabler market.

An important prior experience shaped the founder approach: Madhur had previously been a passive co-founder of a UAV (underwater autonomous vehicles) startup with a school friend. That experience taught three lessons: having the right co-founder matters, operations-heavy and manufacturing-dependent startups are difficult in India, and you should enter a market you know. ShopClips was deliberately chosen as a software-only play in an ecosystem Madhur understood.

## The Approach

**Product — Shopify App with Two Features:**

1. **Short Shoppable Clips Section** — Added to any page on the Shopify store. Multiple short video clips, each linked to its respective product page. Browsing feel similar to scrolling reels — autoplay, swipe-through, tap to buy.

2. **Stories Feature** — Displayed at the top of the page, similar to Instagram Stories. Ephemeral, promotional content that brands could rotate daily or weekly.

A critical observation simplified content sourcing: most D2C brands already had an inventory of product videos on Instagram that were driving traffic to their websites. They didn't need to create new content — they needed to bring existing video content into the purchase flow.

**Technical — CDN & Performance Optimization:**

The major technical challenge was video streaming performance. Adding video to product pages must not increase page load time — any additional latency directly reduces conversion (the opposite of the product's purpose). Also, videos needed to stream across geographies reliably.

Solutions implemented:
- **Progressive loading:** Load only the first 3 seconds of each video on initial page load
- **Lazy loading:** Apply lazy loading to the entire widget to avoid blocking above-fold content
- **Play optimization:** On first play, load the first 5 seconds in one burst, then stream remainder
- **Next-video preloading:** Prioritize loading the next video in the carousel while the current one plays
- **CDN:** CloudFront (AWS), funded through Amazon's cloud startup credits — covering nearly all digital infrastructure costs

**GTM — D2C Offline Networking Events:**

Discovered that the D2C enabler ecosystem had a vibrant offline networking circuit — various organizers running events specifically for D2C brands and their service providers. Some events were free, others paid (with enablers charged more heavily than brands). The GTM strategy was: show up, demonstrate the product, build relationships, convert.

Through 6 months of attending these events and direct outreach, validated problem-market fit and built a pipeline. The first 20 brands were onboarded in the following 3 months through this founder-led, demo-driven sales motion.

**Fundraising — Alumni Network:**

Explored multiple channels: LinkedIn, BITS Pilani alumni network, other founder referrals, offline events, and conferences. Connected with a BITS Pilani alum who had been running a tech agency in Chennai for over a decade. He had independently been exploring the same product idea. This alignment led to INR 50L in funding to take the idea further.

**Scaling — Pre-Diwali Surge:**

After the initial 20 brands, the next 30 came quickly (2 months) — driven by the pre-Diwali season when D2C brands invest heavily in all available sales enablers. Total: 50 D2C brands onboarded.

## The Outcome

50 D2C brands, INR 50L raised, and a validated product thesis — video-first product pages improved engagement and brands were willing to pay for the tool. But the competitive landscape was challenging: several funded players (India, US, Europe) had raised VC rounds and locked major brands. The AI boom in 2023 blurred the SaaS funding ecosystem — investors shifted focus away from traditional SaaS enablers. Even with 5 more years of grind, the returns would likely be lower than a comparable product leadership role.

The decision to cease operations was analytical, not emotional: market timing, capital requirements, and the return-on-time calculation didn't justify continuing when the opportunity at Inc42 offered a larger-scale product leadership canvas.

The founder chapter was the most compressed learning experience of the career. The lasting takeaways: enter markets you understand (D2C from retail observation), validate through direct customer contact (offline events), optimize for performance at the infrastructure level (CDN), and know when the return-on-time equation no longer works.
