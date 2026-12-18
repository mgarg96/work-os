---
experience_id: shopclips
content_type: challenges
company: ShopClips
role: CEO, Co-founder
---

# Challenges & Learnings — ShopClips

## Challenge: Shopify's Complex Liquid Template System

**The difficulty:** The first MVP, built over 3 intense months, fell short because Shopify's Liquid template code is notoriously complex. Injecting a video widget into arbitrary Shopify themes without breaking layouts, conflicting with existing JavaScript, or degrading performance required deep platform expertise that the initial team didn't have. The product couldn't compromise on performance — a widget that slows down the page defeats its own purpose.

**How it was navigated:** After the MVP didn't meet quality standards, connected with a skilled development shop through the fundraising network. This dev shop had deep Shopify expertise. The relationship evolved into a mutually beneficial partnership — the tech agency's founder (a BITS Pilani alum in Chennai) shared the product vision and became the funding partner, providing both 50L capital and access to his development team. The Shopify integration challenge was solved through specialized expertise, not brute force.

## Challenge: Video Performance on Product Pages

**The difficulty:** Adding video to product pages introduces a fundamental tension: video files are heavy, but any additional page load time directly reduces conversion. If ShopClips made pages slower, it would be destroying the very metric it claimed to improve. D2C Shopify stores often have tight performance budgets, and many target audiences are on slower mobile connections in Tier 2/3 India.

**How it was navigated:** Implemented a multi-layer performance optimization strategy:
- Load only the first 3 seconds of each video on initial page load (enough for preview/thumbnail)
- Lazy load the entire widget to avoid blocking above-fold content
- On first play, burst-load 5 seconds in one request to eliminate buffering
- Preload the next video while the current one plays for seamless carousel experience
- CloudFront CDN (AWS) for geographic distribution, funded through Amazon's startup credits program

The result: near-zero additional page load time. Video streaming didn't degrade host store performance.

## Challenge: Cold-Start Sales with No Brand Recognition

**The difficulty:** D2C brands are cautious about adding widgets to their storefronts — any negative impact on load time, UX, or conversion directly costs revenue. As an unknown startup with no case studies, no brand recognition, and no referral network, every sales conversation started at zero credibility.

**How it was navigated:** Made the sales process demonstrative, not persuasive. Used the insight that most D2C brands already had product videos on Instagram. The demo showed each brand what ShopClips looked like on their actual storefront, using their existing video inventory. The "wow" moment — seeing their products in a reel-like format embedded in their product pages — converted better than any pitch deck.

Also discovered the D2C offline networking event circuit — events organized specifically for brands and enablers. Some free, some paid (enablers charged more). These became the primary GTM channel: show up, demo, build relationships, convert.

## Challenge: Competitive Landscape — Funded Incumbents

**The difficulty:** Several players in the video commerce space had already raised VC rounds and were operating across India, USA, and European markets. Indian incumbents had locked the major D2C brands. The competitive landscape was crowded, and ShopClips was late to the funding race.

**How it was navigated:** Focused on the mid-market and long-tail D2C brands that incumbents hadn't prioritized. The pre-Diwali timing (months 10-11) created a natural urgency window where brands were willing to try new enablers. However, the fundamental challenge remained: without differentiation beyond execution quality, the market position was difficult to defend at scale.

## Challenge: AI Disruption of SaaS Funding

**The difficulty:** By 2023, the AI boom had fundamentally shifted investor attention. The SaaS enabler category that ShopClips operated in became blurred — investors asked "can't AI do this?" about every SaaS tool. The funding environment for traditional SaaS enablers dried up, making it difficult to raise a follow-on round for scaling.

**How it was navigated:** This was the macro challenge that couldn't be overcome with execution. The analysis was honest: even with 5 more years of grind, the returns would likely be lower than a comparable product leadership role. The decision to cease operations was analytical — market timing, capital requirements, and return-on-time calculation no longer justified continuing. The opportunity at Inc42 offered a larger-scale product leadership canvas.

## Challenge: The "When to Stop" Decision

**The difficulty:** One of the hardest decisions in a founder's journey is knowing when to persist and when to move on. The product worked (50 paying clients), the market existed (video commerce is real), but the path to venture-scale returns wasn't clear enough to justify continuing given the competitive landscape and funding environment.

**How it was navigated:** Made the decision analytically: looked at the competitive moat (limited), the capital required to reach a defensible position (significant), the fundraising environment (hostile to SaaS enablers), and the personal opportunity cost. Chose to take the full-stack founder experience into a product leadership role at Inc42 where the canvas was larger and the timing was better.

## Key Learnings

- **Enter markets you understand.** The D2C ecosystem was chosen because of direct experience: retail operations at ShareChat showed how physical businesses work, Viacom18 provided media/content context, and the UAV startup taught that unknown markets are dangerous. Every prior experience contributed to the thesis.
- **The mode of discovery changes, but product pages don't.** Instagram proved video + voice engagement works. Product pages have been image + text for a decade. This gap is real and persistent — someone will capture it at scale.
- **Constraints create strategy.** No engineering team → partner with a dev shop. No marketing budget → attend free networking events. No video content → use brands' existing Instagram videos. No CDN budget → use AWS startup credits. Every constraint had a creative solution.
- **Revenue is the only validator.** 50 paying clients > 50,000 free signups. The D2C brands paid because the product solved a real problem, even if the market wasn't large enough for venture returns.
- **Know when the return-on-time equation breaks.** The hardest founder decision isn't whether to start — it's whether to stop. The right answer isn't always "persist." Sometimes the market, timing, or competitive landscape means your energy creates more value elsewhere.
- **Prior UAV startup lesson applied:** Having the right co-founder matters. Enter markets you know. Avoid manufacturing-dependent plays in India. ShopClips was deliberately software-only in a market Madhur understood — direct application of lessons from the failed first attempt.
