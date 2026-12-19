---
experience_id: sharechat
content_type: challenges
company: ShareChat
role: Product Manager, Real Money Gaming
---

# Challenges & Learnings — ShareChat

## Challenge: Competing with Dream11's $8B Market Dominance

**The difficulty:** Dream11 dominated the Indian fantasy sports market with an $8B valuation by 2021. They had massive brand recognition, deep pockets for digital marketing, and first-mover advantage. Competing head-on with digital acquisition would mean paying Dream11-level CACs (~Rs 500 per user), heavy IPL-season spending, and a scale advantage that couldn't be matched.

**The insight:** Analysis of Dream11's business revealed a structural vulnerability: 5% of users generated 95% of GMV. The vast majority of Dream11's user base was seasonal (IPL-only), while a small core of high-value players engaged year-round. Dream11's 15% platform commission and digital-only model meant these high-value users had no better alternative — until Jeet11 offered 12% commission with 10-20% additional discounts through retail partners.

**How it was navigated:** Instead of competing for the mass market digitally, targeted only the top 5% high-value players through offline channels where personal relationships held weight. Retail partners could offer better pricing (12% platform commission vs 15%), and the local shopkeeper relationship created stickiness that digital-only platforms couldn't match. ShareChat was already seeing RMG companies advertise on its platform to reach this Bharat audience — so the insight was: why send that ad revenue to Dream11 when ShareChat could capture those users directly with better economics?

## Challenge: Distribution Without Google Play Store

**The difficulty:** Google Play Store — the default distribution channel for every Android app in India — blocked fantasy sports apps under its gambling policy. This eliminated the primary acquisition channel that every other consumer app relies on. Alternative app stores (Xiaomi GetApps, direct APK download from Jeet11.com) had a fraction of the reach. The app supported 13 regional languages to reach Bharat audiences, but getting the app onto their phones was the fundamental bottleneck.

**How it was navigated:** Turned the constraint into a competitive moat. Built a 10,000+ physical retail outlet network where users could download the app directly, get assisted onboarding, and deposit cash. The outlets were existing mobile recharge shops with established trust relationships in their communities. The offline channel was more effective than digital for this audience: higher activation rates, higher first-deposit rates, and better retention because the local shopkeeper became a support channel. What started as a workaround for a distribution block became the primary growth engine.

## Challenge: Monetizing Users Without Bank Accounts

**The difficulty:** Real-money gaming requires users to deposit money. The target Bharat audience in Tier 2/3 India didn't have bank accounts and UPI was not yet widely adopted. Digital payment flows that work for urban India were completely unusable for this audience. Without a cash-in mechanism, the business couldn't monetize.

**How it was navigated:** The same retail outlets that solved distribution also solved payments. Users deposited cash at retail outlets, which was credited to their Jeet11 gaming wallets. This cash-in infrastructure was then extended to enable closed rooms recharges for ShareChat's core platform — turning a payment problem into a platform-wide monetization channel.

## Challenge: Building Offline Operations Inside a Tech-First Company

**The difficulty:** ShareChat was one of India's most tech-forward companies — processing 2.4M requests/sec, with a 100+ AI/ML team, running on GKE and GoLang. The RMG vertical's offline-first strategy was culturally foreign: instead of optimizing ML models, the team was visiting retail shops. Instead of A/B testing landing pages, they were training shopkeepers. This created both resource allocation challenges and organizational credibility challenges.

**How it was navigated:** Let the numbers make the argument. As GMV grew from 1Cr to 30Cr and the closed rooms recharge revenue demonstrated strategic value to the parent company, the offline-first approach became self-evidently successful. The key was achieving CM1/CM2 profitability early enough that the business could defend its resource allocation against digital-first verticals. Also: the retail network wasn't anti-tech, it was tech-enabled — the operations app, analytics infrastructure, and cross-platform distribution were all engineering-intensive solutions applied to an offline problem.

## Challenge: Competing for Resources Against Moj's Explosive Growth

**The difficulty:** During 2020-2022, Moj (ShareChat's TikTok competitor) was the company's highest-priority product — growing from launch to 160M+ MAU, leading to the $700M MX TakaTak acquisition. The RMG vertical competed for engineering resources, leadership attention, and capital against a product that was defining the company's trajectory and driving its $5B valuation.

**How it was navigated:** Made the RMG vertical strategically indispensable by connecting it to core platform revenue. The virtual rooms recharge flow through the retail network generated revenue that the platform team cared about. Cross-promotion campaigns across ShareChat and Moj created mutual value — the RMG team got distribution, and the platform teams got engagement metrics from gaming-adjacent content. The lean team (<10 people) also meant low resource demands relative to impact.

## Challenge: Regulatory Fragmentation in Fantasy Sports

**The difficulty:** Fantasy sports legality varies by Indian state. States like Assam, Arunachal Pradesh, Odisha, Sikkim, and Telangana had bans or restrictions. The regulatory landscape was actively evolving (Rajasthan High Court 2020, Supreme Court 2021, Kerala High Court 2022 all issued rulings). Each state required compliance review, and the app had to enforce geographic restrictions — asking users to confirm non-residence in banned states.

**How it was navigated:** Worked closely with legal and compliance teams. Built geographic verification into the product flow. The retail network helped with compliance — partners in restricted states were either not onboarded or restricted to non-gaming services (closed rooms recharges only). The multi-state retail presence required a compliance matrix that was actively maintained as regulations evolved.

## Challenge: Earning the PM Role from a BA Position

**The difficulty:** Starting as a Business Analyst and aiming for Product Manager in a fast-growing company meant demonstrating product ownership and strategic thinking while formally positioned as an analytics contributor. The gap was roughly 1.5 years — during which the work had to speak louder than the title.

**How it was navigated:** Built the analytical infrastructure that became the decision-making backbone of the business: unit economics models (CM1/CM2 by territory, per-partner P&L), operational dashboards (daily GMV, partner performance, territory metrics), and campaign attribution (cross-promotion conversion, creator ROI). The work progressively expanded from "analyst providing insights" to "person defining what to build and why." By the time the promotion came (~May 2022), it was formalization of a role that was already being exercised.

## Key Learnings

- **Offline infrastructure can be a tech product.** The 10,000+ retail network wasn't anti-tech — it was a tech-enabled distribution system. The operations app, analytics infrastructure, and cross-platform distribution were all engineering-intensive. The best tech solutions sometimes have physical manifestations.
- **Solve the parent company's problem, not just yours.** The closed rooms recharge flow made the RMG vertical strategically important to ShareChat's core business. Building a revenue channel for the $5B platform — not just a standalone gaming P&L — earned resource protection and organizational credibility.
- **Constraints create moats.** Play Store blocking fantasy apps was a problem for every competitor. Solving it with offline distribution created a barrier that digital-only competitors couldn't replicate.
- **Data work is product work.** The BA→PM transition happened because the analytics infrastructure didn't just measure the business — it drove decisions about what to build, where to expand, and how to price. The line between "analyst" and "product manager" dissolves when your data work shapes product direction.
- **Small teams, big leverage.** A team of <10 people managed 10,000+ retail outlets and drove revenue for a $5B platform. The leverage came from: purpose-built tech (operations app), platform distribution (160M+ MAU), and analytical discipline (unit economics).
