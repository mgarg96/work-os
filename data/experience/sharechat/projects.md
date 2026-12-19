---
experience_id: sharechat
content_type: projects
company: ShareChat
role: Product Manager, Real Money Gaming (Jeet11)
---

# Key Projects at ShareChat

## 1. Jeet11 Consumer Product — Fantasy Sports App

**What:** Spec'd and shipped the consumer-facing fantasy sports app — covering both core fantasy mechanics and growth/engagement features. Jeet11 supported fantasy cricket (primary), kabaddi, and football in 13 regional languages.

**Core features spec'd:**
- Fantasy contest creation and team selection flows
- Live scoring engine and real-time match updates
- Payout systems for cash rewards (compliant with state-level regulations)
- Match scheduling and contest lifecycle management

**Growth and engagement features:**
- Referral system driving user-to-user acquisition
- Leaderboards creating competitive engagement loops
- Streaks and daily challenges for retention
- Push notification framework for match reminders, contest results, and re-engagement
- Onboarding flows optimized for first-time fantasy players

**Distribution challenge:** Not available on Google Play Store (Google's policy on fantasy sports). Distribution through Xiaomi GetApps, Jeet11.com, and the offline retail network — making the retail distribution network a critical product feature, not just an operations layer.

**Outcome:** Consumer app that supported 30Cr/mo GMV in fantasy gaming transactions.

## 2. Retail Distribution Network — 10,000+ Outlets

**What:** Built a physical distribution network of 10,000+ retail outlets across 10+ states and 50+ cities. These outlets served as the primary acquisition, onboarding, and payment channel for both Jeet11 and ShareChat's closed rooms.

**Why offline (and why telecom model):** The distribution model was deliberately replicated from telecom — the earliest industry to reach every corner of India while selling a digital product. Existing telecom recharge stores were already the POS for Bharat audiences transacting for digital products (in some stores, Hotstar and SonyLiv posters offered cash recharges). The target audience didn't have bank accounts and UPI was not yet widely adopted. Building on top of existing trust relationships and physical habits was more effective than digital acquisition — the offline model eventually cracked ~Rs 100 CAC vs Dream11's ~Rs 500 digital CAC (5x cheaper).

**Field hierarchy (telecom-modeled):**
- **10 Regional Business Managers (RBMs)** — each covering 1-2 states
- **10-15 Territory Sales Managers (TSMs) per RBM** — managing city-level operations
- **~10 on-ground executives per TSM** — not on company payroll (hired by distributors). These were people who had lived and worked in specific markets for 5+ years, with existing relationships with retailers from selling other products. On Jeet11's payroll, they upsold the fantasy product.
- **Total field force:** ~1,000-1,500 people managed through the retail app

Each retailer knew specific people in their market interested in RMG — in Tier 2/3 India, the audience skews heavily toward RMG or entertainment consumption.

**Three functions of each outlet:**
1. **Jeet11 distribution:** App download, account creation, and assisted onboarding (bypassing Play Store)
2. **Gaming wallet recharge:** Cash-in with 10-20% better pricing than Dream11's digital schemes (12% platform commission vs 15%)
3. **ShareChat closed rooms recharge:** Enabling virtual currency purchases for ShareChat's 160M+ MAU platform — a primary revenue driver for the parent company

**Sales push mechanisms:**
- Commission incentives to distributors (who put investment upfront)
- Retailer discount schemes for players (funded by distribution margins)
- Marketing agencies deploying posters and banners at retail outlets
- All tracked through the retail operations app at person/city/region/country level

**Outcome:** 10,000+ outlets operational across 10+ states and 50+ cities. Network became strategically valuable to ShareChat beyond the RMG vertical, creating a physical monetization layer for the core social platform.

## 3. Retail Operations App & Internal Tools

**What:** Built the operations technology that managed the 10,000+ retail outlet network at scale.

**Retail app features:**
- Partner onboarding and registration flows
- Transaction processing (gaming deposits, closed rooms recharges)
- Real-time commission tracking and payout management
- Partner performance dashboards and territory metrics
- Operations management workflows

**Internal tools and automation:**
- Automated reporting for daily GMV, partner activity, territory performance
- Commission calculation and reconciliation
- Territory management and expansion planning tools
- Operational alerts and anomaly detection

**Tech approach:** Separate, purpose-built stack designed for field operations reliability — not the same GKE/GoLang infrastructure as ShareChat's core platform. Optimized for the retail use case: offline-tolerant, low-bandwidth friendly, simple UX for non-technical retail partners.

## 4. Cross-Platform Distribution — ShareChat + Moj Integration

**What:** Designed and executed distribution flows for Jeet11 across ShareChat (160M+ MAU) and Moj (India's largest short-video platform, launched post-TikTok ban).

**Distribution channels designed:**
- **Platform integration:** Jeet11 content, CTAs, and discovery surfaces embedded within ShareChat and Moj feeds
- **Ad system campaigns:** Ran performance campaigns through ShareChat's internal advertising platform targeting relevant user segments
- **Creator partnerships:** Collaborated with ShareChat and Moj creators to produce content promoting fantasy gaming — leveraging the creator economy as a distribution channel
- **Cross-promotion flows:** Designed the user journey from ShareChat/Moj engagement to Jeet11 download and activation

**Scale:** Leveraged a 160M+ MAU platform for distribution — effectively giving Jeet11 access to one of India's largest user bases without paid external acquisition.

## 5. ShareChat Closed Rooms Monetization

**What:** Enabled recharges for ShareChat's closed rooms virtual currency through the Jeet11 retail network — turning the gaming distribution network into a monetization channel for the parent platform.

**How it worked:** ShareChat's closed rooms allowed users to spend virtual currency to engage with hosts. The Bharat audience that frequented these rooms couldn't recharge digitally (no bank accounts, limited UPI adoption). The 10,000+ retail outlets that were already processing Jeet11 gaming deposits added closed rooms recharge as a service — creating a physical payment layer for a digital product.

**Strategic impact:** This was one of ShareChat's primary revenue drivers alongside brand and performance advertising. The Jeet11 team effectively built a monetization infrastructure that served the entire company, not just the gaming vertical. This gave the RMG vertical strategic importance beyond its own GMV.

## 6. Data & Analytics Infrastructure — The BA→PM Bridge

**What:** Built the complete analytics infrastructure during the BA phase — the work that directly earned the PM promotion in ~1.5 years.

**Unit economics models:**
- CM1/CM2 models by territory and per-partner
- Commission optimization frameworks
- Revenue mix analysis (gaming GMV vs closed rooms recharges)
- Customer acquisition cost by channel (retail vs digital vs cross-promotion)

**Operational dashboards:**
- Daily GMV tracking (real-time and historical)
- Partner performance scoring (activity, transaction volume, error rates)
- Territory metrics (geographic expansion tracking, density optimization)
- Campaign attribution (cross-promotion conversion, creator campaign ROI)

**Growth analytics:**
- Cross-platform conversion funnels (ShareChat/Moj → Jeet11 download → activation → first deposit)
- Retention cohort analysis by acquisition channel
- Fantasy contest engagement metrics (participation rates, repeat rates, average deposit)

**Impact:** The analytical infrastructure didn't just measure the business — it drove decisions. Commission structure changes, territory expansion priorities, and campaign budget allocation were all grounded in data models built during the BA phase. The promotion to PM was recognition that the analytical work had evolved into de facto product ownership.

## 7. Commission Structure & Profitability Design

**What:** Designed the commission structure that made the 10,000+ retail outlet model economically sustainable at scale.

**Challenge:** Commission to retail partners is the primary variable cost. Too low → partners don't actively promote. Too high → margins collapse at scale. But the real design challenge was making the distributor economics so attractive that distributors would actively invest and push the product without constant management overhead.

**The distributor economics breakthrough:** In traditional FMCG distribution, a distributor invests in physical inventory (with shipping, logistics, and damage costs) and earns 20-25% annual ROI. Jeet11 flipped this model by being digital-first:
- A distributor investing Rs 1 lakh could rotate that capital **4 times per month** (digital recharges are instant — no shipping, no inventory sitting on shelves)
- Each rotation earned **3-5% commission**
- This yielded **100%+ annual returns** on minimal investment
- The money was stored digitally on a company-operated platform — **zero leakage** from damages, theft, or sunk costs
- Initially, to get the business rolling, on-ground executive salaries were split 50-50 between the company and distributors

This economic structure meant distributors had a strong incentive to push the product themselves — the ROI was 4-5x better than traditional distribution.

**Scheme types managed:**
- **Distributor commission** — percentage on each recharge transaction (funded by the capital they put upfront)
- **Retailer discounts** — 10-20% discounts for players vs Dream11's digital pricing (funded by distribution margins)
- **Marketing agencies** — posters, banners, and collateral at retail outlets
- All incentives tracked through the retail operations app with real-time visibility at every level

**Approach:** Built unit economics models by territory and partner tier. Tested commission structures in controlled territories before national rollout. The key insight: partner quality matters more than quantity — high-performing partners with strong local relationships generate more GMV at better margins.

**Outcome:** Achieved CM1 and CM2 profitability. The commission structure — with its 100%+ distributor ROI — became the foundation for rapid geographic expansion. Distributors actively recruited because the economics were self-evidently superior to any other distribution opportunity available to them.
