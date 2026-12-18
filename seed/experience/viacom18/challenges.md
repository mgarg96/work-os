---
experience_id: viacom18
content_type: challenges
company: Viacom18
role: Senior Business Analyst, Data Science & Product
---

# Challenges & Learnings — Viacom18

## Challenge: Reconciling Incompatible Measurement Systems

**The difficulty:** TV and digital audiences are measured in fundamentally different ways. BARC India TV data is panel-based — a statistical sample where a few thousand households represent millions of viewers. Voot's digital analytics (Mixpanel, Google Analytics) are census-based — every click, every view, every session tracked individually. Bridging these to answer "what's the audience overlap?" is a statistical methodology problem, not just a data engineering problem. The error bars are different, the granularity is different, and the definitions of "audience" are different.

**How it was navigated:** Built a statistical framework that acknowledged the limitations of both systems rather than pretending they were directly comparable. Used probabilistic matching, demographic profiling, and behavioral pattern analysis. The framework was the first of its kind in the Indian media industry — validated by winning the "Most Innovative Idea" award on a CEO-led initiative.

## Challenge: Delivering CEO-Level Impact as a First-Year Analyst

**The difficulty:** The TV-digital audience overlap framework was a CEO-led initiative — the question came directly from the top. Madhur was a first-year analyst (first intern to get PPO from BITS Pilani). Delivering an industry-first framework that would inform multi-crore content investment decisions, as solo work, with CEO-level visibility — that's an unusually high-stakes assignment for someone in their first professional role.

**How it was navigated:** Treated the assignment as a first-principles problem. Didn't try to replicate existing methodologies (there weren't any in India). Built the framework from the data up: understood the limitations of each measurement system, designed a bridging methodology, and let the data reveal the audience patterns. The CEO-level visibility was intimidating but also meant the work had immediate impact — no waiting for approval chains.

## Challenge: Making Data Accessible to Non-Technical Stakeholders

**The difficulty:** Insights from 50TB+ of data were only valuable if content producers, sales managers, and executives could understand and act on them. These stakeholders didn't know SQL, didn't understand statistical significance, and didn't have time for weekly analyst briefings. The Power BI dashboards needed to be self-serve and intuitive enough for daily use.

**How it was navigated:** Designed dashboards with the user in mind, not the data. Started with the questions stakeholders were asking ("Is Roadies performing better this season?", "Which audience segment is growing fastest?") and worked backward to the visualizations that answered them. Prioritized clarity over comprehensiveness — 5 clear insights beats 50 overwhelming charts.

## Challenge: Working at Scale for the First Time

**The difficulty:** 50TB+ was the first large-scale data environment Madhur worked in. The learning curve: efficient query design (a bad query against 50TB runs for hours), PySpark for batch processing that SQL couldn't handle, understanding data structures at scale, and developing intuition for signal vs. noise.

**How it was navigated:** Learned by doing. Started with smaller datasets, built up to complex queries and PySpark transformations. The key learning: at scale, query efficiency isn't a nice-to-have — it's a hard constraint that shapes every analytical approach.

## Challenge: Influencing Without Authority

**The difficulty:** As an individual contributor, impact depended on influencing decision-makers — content heads, sales directors, business leadership — without formal authority. Perfect analysis with zero adoption equals zero impact.

**How it was navigated:** Built credibility through accuracy and relevance. The "Most Innovative Idea" award created an early credibility signal. The 30% CTR improvement created a positive cycle: proven impact → increased trust → more willingness to act on recommendations → more impact. Content dashboards being adopted org-wide was the ultimate validation — stakeholders chose to use the tools daily because they were genuinely useful.

## Challenge: Content Localization for a Multi-Language Audience

**The difficulty:** 70% of Voot's 100M MAU came from Tier 2/3 cities where Hindi and English alone weren't sufficient. The Voot Select subscription launch needed to appeal beyond metro audiences, but localizing content to multiple Indian languages is expensive and the ROI was uncertain — which languages justify the investment?

**How it was navigated:** Used the audience overlap framework and engagement data to identify which languages and regions had the highest engagement depth and willingness to pay. The localization strategy was data-informed, not blanket: prioritize languages where the data showed both audience volume and engagement quality. Contributed to 1L subscribers in the first week with 40% monthly renewal.

## Key Learnings

- **Build the measurement system before building the strategy.** The ability to measure is the prerequisite for the ability to improve. This principle carried into every subsequent role — at Inc42, the 42-event analytics framework was built before most features.
- **Data skills are a gateway to product thinking.** The transition from "analyst who finds patterns" to "product person who acts on patterns" started here. The audience overlap framework wasn't just analysis — it was a product decision tool.
- **Large organizations have inertia — but data can accelerate change.** Viacom18's subscription pivot was a massive organizational shift. Data-driven analysis was one of the few forces strong enough to move content investment decisions.
- **The real growth is in Tier 2/3.** The observation that 70% of 100M MAU came from non-metro India was the single most consequential insight of the role — it directly led to ShareChat and shaped every subsequent career decision.
- **Solo work at CEO level builds disproportionate credibility.** Delivering an industry-first framework on a CEO-led initiative, as a first-year analyst, created a career-launching credibility signal.
