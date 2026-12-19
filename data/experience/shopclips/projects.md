---
experience_id: shopclips
content_type: projects
company: ShopClips
role: CEO, Co-founder
---

# Key Projects at ShopClips

## 1. Shopify App — Short Shoppable Clips + Stories

**What:** Built a Shopify app with two core features: a short shoppable clips section (embeddable on any page) and an Instagram-style stories feature (displayed at the top of pages).

**Product design:**
- **Clips section:** Multiple short video clips displayed in a carousel/grid. Each clip linked to its respective product page. Autoplay on scroll, swipe-through navigation, tap-to-buy interaction. Browsing feel similar to scrolling Instagram Reels — video + voice engagement rather than image + text.
- **Stories feature:** Ephemeral promotional content displayed at the top of the page, identical in UX to Instagram Stories. Brands could rotate daily/weekly promotions, new arrivals, or seasonal content.

**Content sourcing insight:** Most D2C brands already had product videos on Instagram driving traffic to their websites. ShopClips didn't require brands to create new content — it brought existing video inventory into the purchase flow, dramatically reducing adoption friction.

**The thesis:** Product pages hadn't changed in a decade (image + text). But consumers now discover through video + voice (Instagram, YouTube Shorts, TikTok). The conversion gap between "engaged on social" and "bounced on product page" was the problem ShopClips solved.

**Outcome:** Working product integrated by 50 D2C brands.

## 2. CDN & Video Performance Optimization

**What:** Solved the core technical challenge of adding video to product pages without increasing page load time.

**Problem:** Any additional page latency directly reduces conversion — the exact opposite of ShopClips' value proposition. Videos needed to stream across geographies reliably, and many D2C Shopify stores had tight performance budgets.

**Technical approach:**
- **Progressive loading:** Load only the first 3 seconds of each video on initial page load — enough for the thumbnail/preview without blocking the page
- **Lazy loading:** Entire ShopClips widget loaded lazily to avoid blocking above-fold content
- **Play optimization:** On first play, burst-load the first 5 seconds in one request, then stream the remainder — eliminates buffering on play initiation
- **Next-video preloading:** While the current video plays, prioritize loading the next video in the carousel — creates seamless swipe-through experience
- **CDN:** Amazon CloudFront as the video delivery network

**Cost structure:** CDN was the largest infrastructure cost (streaming video across geography). Funded through Amazon's cloud startup credits program, which covered nearly all digital infrastructure costs. This was a deliberate strategy: use cloud credits to defer infrastructure costs until revenue could sustain them.

**Outcome:** Near-zero additional page load time. Videos streamed reliably across India without degrading the host store's performance.

## 3. GTM — D2C Offline Networking Events

**What:** Discovered and executed a founder-led GTM strategy through the D2C ecosystem's offline networking circuit.

**Discovery:** The D2C enabler ecosystem had a vibrant network of offline events — organized by various players specifically for brands and service providers. Some events were free, others paid (with enablers/service providers charged more heavily than brands). These events were where D2C founders, marketing heads, and e-commerce managers gathered.

**Execution:** Attended events over 6 months, demonstrating the product, collecting feedback, and building relationships. Each interaction validated the problem-market fit — brands consistently acknowledged that product pages were stale and video would improve engagement. The events served triple duty: market research, pipeline building, and brand awareness.

**Conversion:** The first 20 paying brands were acquired through this channel in the 3 months following the 6-month GTM development period. Demo-driven: show the brand what ShopClips looks like on their actual storefront with their existing Instagram videos.

## 4. Fundraising — BITS Pilani Alumni Network

**What:** Raised INR 50L from a BITS Pilani alumnus running a tech agency in Chennai.

**Channels explored:** LinkedIn outreach, alumni network, other founder referrals, offline events, and startup conferences. Multiple channels pursued simultaneously.

**How it closed:** Connected with a BITS Pilani alum who had been running a tech agency in Chennai for over a decade. He had independently been pondering the same product idea — the convergence of video and e-commerce. This shared thesis made the fundraise a meeting of minds, not a cold pitch. The investment of INR 50L came with access to the agency's development team — a practical advantage beyond just capital.

**Outcome:** 50L raised, providing runway and technical resources. The funding partner's alignment on the product vision meant minimal investor-founder friction.

## 5. D2C Brand Acquisition — Founder-Led Sales

**What:** Onboarded 50 D2C brands as paying customers in two phases.

**Phase 1 (months 7-9):** First 20 brands acquired through founder-led, demo-driven sales from the offline networking pipeline. Each integration required: product demo using the brand's actual catalog, technical integration with their Shopify store, and onboarding support.

**Phase 2 (months 10-11):** Next 30 brands in 2 months — driven by the pre-Diwali season. D2C brands invest heavily in every available sales enabler before India's biggest shopping season. The timing created a natural urgency for adoption.

**Sales approach:** Show, don't tell. Demonstrate ShopClips on the brand's actual storefront with their existing Instagram video inventory. The "wow" moment: seeing their products in a reel-like format embedded directly in their product pages.

## 6. Shopify Liquid Template Integration

**What:** Overcame Shopify's complex Liquid template system to create a seamless widget integration.

**Challenge:** The first MVP (built over 3 months) fell short because Shopify's Liquid template code is notoriously complex — injecting a video widget into arbitrary Shopify themes without breaking layouts, conflicting with existing JavaScript, or degrading performance required deep Shopify platform expertise.

**How it was solved:** After the initial MVP didn't meet quality standards (couldn't compromise on performance), connected with a skilled development shop through the fundraising network. The dev shop's Shopify expertise, combined with ShopClips' product vision, formed a mutually beneficial partnership. The partnership became the vehicle for the 50L funding — the tech agency co-founder was the BITS Pilani alum.

**Outcome:** Production-ready Shopify app that integrated cleanly with diverse theme ecosystems.
