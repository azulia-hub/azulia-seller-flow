# Seller Analytics — Roadmap

## Sales-drop investigation

- [x] Raise Dashboard product alerts for large drops in daily Sponsored Products impressions. Include timestamped FBA and seller-fulfilled listing evidence when available and link to the Ads investigation range.
- [x] Flag higher CPC and spend, weaker mature Sponsored Products conversion and ACOS, and deterioration in SKU profit per delivered unit, fees, RTO and customer returns.
- [x] Compare traffic, listing conversion and Featured Offer across consecutive completed weeks. Deduplicate opt-in Android background notices.

- [x] Show saved weekly child-ASIN sessions, page views and conversion on product profiles. Group Dashboard product alerts by inventory, advertising, financial and traffic. Suppress zero-listed FBM restock alerts when the same ASIN has sellable FBA stock.
- [x] Fetch weekly child-ASIN Sales and Traffic reports via the linked SP-API account and surface permission errors.
- [ ] Verify Brand Analytics permissions and report delivery with a live seller account.
- [ ] Join tracked listing availability, offer evidence and Sponsored Products delivery by ASIN with source-specific timestamps and coverage.

## Seller dashboard and calculation refinements

- [x] Show unavailable profit per delivered unit when net delivered units are zero.
- [x] Split net SKU return loss by return type and credit only inspected stock recovery.
- [x] Explain matched weekly unit changes from sessions and session-weighted conversion.
- [x] Combine ASIN signals in one alert row, deliver low-priority Android notices in a weekly digest, and retain immediate stockouts.
- [x] Keep the period scoreboard and move repeated product and ad figures into their workspaces. Place connection controls in Settings and the audit export in Reports.

## Desktop and Android layout improvements

- [x] Bring dashboard KPIs ahead of operational snapshots, rebalance desktop KPI rows, and distinguish net marketplace proceeds from bank payouts.
- [x] Compact the mobile header and add keyboard result navigation to global search.
- [x] Keep Returns and Cost History headers and identifiers visible on desktop. Use expandable records at phone widths.
- [x] Add a shortcut to the SKU simulator and route Android Back through open workspace views before WebView history.
- [x] Add a mobile filter sheet with draft controls, Cancel, and Apply.
- [x] Add section links to Settings and Reports, visible Ads tab selection, and bank status in payout history.
- [ ] Refine Ads scope controls, payout details, mobile order evidence, and contrast and touch targets across remaining screens. Verify Back, insets and renderer recovery on a native Android device.

## Payout reconciliation and product scenarios

- [x] Add a missing-cost queue ranked by recent sales, named date/fulfillment filters, and copy actions in SKU, order and payout details.
- [x] Add payout week navigation, released activity evidence and manual bank credit checks. The settlement comparison uses locally available group-linked records.
- [x] Add SKU pricing, unit-cost, return-rate, ad-spend and volume scenarios with baseline reset, break-even price and required volume.
- [ ] Check settlement coverage with representative live Amazon payout records and verify on the installed Android app.

## Weekly Dashboard payout

- [x] Show separate COD and Electronic balances and the weekly deposit total from Amazon Finance. Label open balances and confirmed transfers.
- [ ] Verify the payout card in the installed Android app after a build that supports the Finance payout request.

## Order delivery, notification details and review priority — ADR-092

- [x] Reduce desktop recent-order polling interval to one minute without bypassing source cutoffs/rate limits; release completed-reading delivery from optional network work and reduce changed-source coalescing delay.
- [x] Display Orders-only metadata in order details, retain pending notification destinations and queue unknown order IDs even while Android is busy; include later financial activity by order identity.
- [x] Prioritize due runnable reviews, check recent orders before history, skip optional inventory/Ads between sending batches and update accepted-count notifications immediately with actual daily start time.
- [x] Remove mobile bottom navigation and its configuration/layout reservation; retain sidebar navigation and safe-area footer spacing.
- [x] Antigravity reports combined validation and signed 0.2.16 (versionCode 26, bridge 13) packaging/install over wireless ADB at 192.168.29.186:36259, with existing data preserved. Source publication remains pending; local HEAD is b8217f1.
- [x] Post-handoff correction: restore complete-component requirements for inbound inventory totals and add a partial-input regression. Production web/headless and signed Android builds passed; same-certificate 0.2.17/code 27 installed in place with retained data. Additional test execution was not repeated. Source publication prepared with credentials/private notes excluded.

## Compact Ads evidence and obsolete code cleanup

- [x] Share compact performance tables across Overview, Campaigns, Search terms and entity drilldowns. Keep spend/sales/ACOS/purchases visible, with secondary metrics, target context and full review explanations in per-row disclosures.
- [x] Remove the unused legacy restock modal, its superseded heuristic predictor/test and unused inventory barrel; retain the active observed-demand Inventory workspace.
- [x] Final compact-layout and disclosure acceptance, and a combined regression/build run. 8 focused Playwright e2e checks passed across 375px/1280px; all 4 Java checks passed.

## Reuse and redundancy cleanup (2026-11-22)

- [x] Consolidate repeated campaign/product/search-term search and sorting controls, and list/detail page navigation.
- [x] Share cached currency presentation across preferences and product/Ads pages; remove pass-through money wrappers and reuse the existing India-date helper in six callers.
- [x] Share the identical return-inspection lookup between cost accounting and return summaries; retain exact identity precedence and legacy fallback.
- [x] Typecheck, 52 focused regression tests, six mobile/desktop browser checks and production web/device-engine build passed. Additional responsive search/sort/pagination assertions verified before completion.
- [x] Package/install this cleanup in a subsequent Android release: packaged and installed in 0.2.16 (versionCode 26).

## Advertising responsiveness — ADR-091

- [x] Reproduce a roughly 35.7-second saved-data calculation; replace per-row report scans with reusable indexes/grouped metrics. Optimized selector pass measured about 0.15 seconds.
- [x] Move financial preparation and Ads/recommendation models into a coalescing worker, retaining the previous completed model and existing SKU cost aliases.
- [x] Stabilize polling/coverage/product-map identities, avoid hidden search work and paginate detail tables at 30 rows without changing full-source totals; request images for the visible page.
- [x] 22 focused selector/financial/recommendation tests and six responsive browser checks passed, including a 10,000-observation/1,000-target workload with heartbeat and pagination checks; production web/device-engine build passed.
- [x] Package signed Android 0.2.15/code 25 with bridge 13 and the existing certificate; verify worker asset and credential-byte scan.
- [x] Pair/connect the phone at 192.168.29.186:36259, install 0.2.15 in place, verify versionCode 25 and open the app with existing data retained.
- [x] Publish the responsiveness source update (b8217f1).

## Advertising repair — ADR-090

- [x] Show synced campaign and ad-group negative keywords and ASINs on matching Sponsored Products search-term rows.
- [x] Add search-term and target copy actions, preserve the originating list on Back, and recalculate individual search-term details for an independent date range.

- [x] Fetch authoritative campaign/ad-group/keyword/target/product-ad configuration with bounded pagination and device/profile-scoped complete snapshots; expose actual states and explicit/inherited bids.
- [x] Correct cross-sale mapping to purchased-product halo sales/purchases/units; version report specification/cache namespace to refetch while retaining previous raw observations.
- [x] Add generic advisory efficiency reviews, visible notes and editable target ACOS; exclude recent attribution days and weak samples, gate paused delivery and bound proposed tests to 10%.
- [x] Add actual product/ASIN thumbnails, catalog lookup/cache and mobile card layouts with clamped titles/full-name disclosure.
- [x] Live API verification: 83 campaigns, paginated ad groups/keywords/targets/product ads; all keyword and target rows on the inspected pages supplied numeric bids.
- [x] Typecheck, web/headless build, 37 focused regressions and 14 browser checks passed. Signed 0.2.14/code 24/bridge 13 built with the existing certificate, scanned for known credential bytes and installed in place at 192.168.29.216:45451. Confirmed installed version and opened the new workspace on the phone.
- [x] Live backend acceptance: 83 campaign states; corrected purchased report v2 with 82 rows, ₹38,363.90 other-product sales and 64 other-product units in its downloaded window; catalog image lookup returned HTTP 200 with an image.
- [ ] Detailed native target/cross-sale acceptance after the phone completes its initial corrected-report refresh; no campaign changes were submitted.

## Advertising workspace implementation — ADR-089

- [x] Agree Codex domain/data/integration ownership and Antigravity isolated UI ownership.
- [x] Publish the typed presentation contract and explicit UI handoff boundaries.
- [x] Implement the initial pure aggregation/group-validation foundation and regression cases.
- [x] Implement and test Sponsored Products workspace-model orchestration, compatible principal-based financial joins, scoped product/campaign detail and versioned manual-group persistence.
- [x] Add shared versioned report specifications/parsers, separately partitioned desktop report services and kind-aware Android raw transport for search terms, targeting and purchased products. Existing product-cache identities remain compatible.
- [x] Verify live desktop Amazon report acceptance: all four source services verified, idle with accepted completed reports and no error after backend restart (2026-11-20).
- [ ] Accept the updated supplemental native transport on the phone after installing the bridge-12 APK.
- [x] Connect existing Sponsored Products data and compatible posting-period financial denominators to the workspace. Move verbose connection setup to Settings and link financial product pages to Ads investigations.
- [x] Add search-term and purchased-product source contracts, persistence and desktop/native delivery; connect available sources to shared-ad-group term/target evidence and explicit group cross-sales. Desktop Amazon acceptance verified; phone acceptance remains pending.
- [x] Integrate Antigravity UI after READY handoff, correct one-based pagination and null money displays, retain product context in nested campaign details, add modal keyboard containment/focus return and touch sizing.
- [x] Focused calculations/source regressions and isolated/app browser checks passed, including 375px/1280px, persistence after reload and weighted group ratios.
- [x] Add authoritative campaign/target/bid metadata (ADR-090); manual group scopes are implemented.
- [x] Add break-even TACOS and ACOS to Ads summary cards using pre-ad contribution and scope totals, with complete costs and compatible financial coverage.
- [x] Add scoped combined sales, profit after recorded charges and ads, profit margin, ad spend headroom, and other-SKU sales share to Ads summary cards.
- [x] Use Dashboard order-date sales for Ads sales and TACOS. Apply later linked financial activity to the original order period.
- [ ] Add automatic catalog-parent families.
- [x] Review and integrate Antigravity's responsive UI, validate source evidence and package signed Android 0.2.13 / versionCode 23 / bridge 12. Certificate matches 0.2.12; staged reports/bridge manifest verified and known Ads secrets absent from the archive.
- [x] Owner-requested wireless install of 0.2.13 completed on 2026-11-20 at 192.168.29.216:44427 using adb install -r; confirmed versionCode 23/versionName 0.2.13 and brought the app to the foreground.
- [ ] Complete live phone acceptance of supplemental reports and the redesigned workspace.

## Desktop Amazon Ads connection — ADR-087 (2026-11-18)

- [x] Separate owner-only Ads credential setup and automatic token renewal.
- [x] Verify selected India seller profile; fixed EU requests and bounded downloads.
- [x] Persist async report jobs, cooldowns, raw observations and completed windows.
- [x] Feed seven-day-click Sponsored Products data into existing advertising views;
  preserve workbook fallback, financial booked expense and missing-cost behavior.
- [x] Add responsive connection status, selected-date history and explicit refresh.
- [x] Typecheck/build, 36 focused regressions and two responsive browser checks passed.
  Full validation handed to Antigravity at the owner's request; see docs/AMAZON_ADS_HANDOFF.md.
- [ ] Complete live report ingestion after the matching Ads secret is entered locally.
- [x] Native Android Ads credentials/transport implemented (ADR-088), shared parser,
  validated source acknowledgment and existing headless/foreground integration.
- [x] Sign/verify/install Android 0.2.12 / code 22 in place over wireless ADB;
  confirmed matching installed certificate and no embedded Ads secret/refresh token.
- [x] Import Ads credentials into native Keystore vault and verify RoyalFurnitures53
  India profile; first report job is preparing. Remove temporary transfer files.
- [ ] Confirm first completed live report appears on the phone.

## Device-owned storage and Android app — ADR-076

- [x] Extend existing desktop SQLite with durable costs/settings/completed readings; migrate browser values only into empty storage.
- [x] Download product images into private files, reuse them offline, retain original URLs and preserve financial source records/calculations.
- [x] Add one device transport contract and a trusted-origin Android WebView bridge, native Amazon HTTPS, encrypted credentials and persistent SQLite.
- [x] Reuse the existing sync coordinator/normalizer in the APK; no cloud database, Netlify requirement, or phone-hosted Node server.
- [ ] Add web/bridge compatibility checks, signed APK update download/installation and a manual APK build workflow.
- [ ] Keep destructive migrations, automatic data deletion and credential embedding out of releases. Add backup/background-sync follow-ups explicitly where not yet implemented.
- [x] Add basic Android JobScheduler Orders/Finance fetching with bounded durable staging, existing-parser ingestion on reopen, and credential-forget cancellation; version 0.1.1 signed APK compilation/signature verification passed; actual device scheduling unverified.
- [x] Author focused regression cases; no test suites, emulator runs, live Amazon calls or push/publication until requested. Build checks may use the existing authorization.

Stages 1 and 2 source are implemented. Stage 2 adds Android Keystore/native HTTPS, chunked SQLite source/workspace transactions, retained images, shared TypeScript readers/page reducer, trusted-origin WebView and an offline bundled UI. A manual APK build workflow and stable-signing scripts are present. Signed release APK compilation, signature verification and bundled-file inspection passed on 2026-11-12 after installing project-private build tools. Actual device/API verification remain pending. Signed APK update discovery/install UI, complete backup/export support and broader historical/enrichment background jobs remain pending. Basic closed-app Orders/Finance fetching is implemented; actual Android scheduling is unverified. Tests are authored, not run. See [device storage](docs/DEVICE_STORAGE.md).

- [x] Replace whole-reading Java parsing with bounded chunk transport, preserve legacy data, remove native toolbar and use Azulia startup/launcher branding (ADR-080); signed v0.1.3 installed, fresh-launch logo and restored dashboard checked on Pixel with no new crash.
- [x] Fix Android order title/image starvation and frozen popup data: prioritize requested/recent metadata, honor cooldowns and update open popups live (ADR-079).
- [x] Fix large desktop completed-reading saves with bounded gzip transfer/storage; distinguish dashboard errors from backend sync failures (ADR-078).

## Phase 0 — Repository / Engineering Foundation

- [x] Add AGENTS.md
- [x] Add PROJECT_CONTEXT.md
- [x] Add ARCHITECTURE.md
- [x] Add DECISIONS.md
- [x] Add ROADMAP.md
- [x] Ensure README explains how to run project
- [x] Commit package-lock.json
- [x] Add lint/typecheck/test/build scripts
- [x] Configure GitHub Pages deployment
- [x] Configure CI for typecheck + tests + build
- [x] Add browser-level regression tests for critical seller journeys and mobile order audits

## Phase 1 — Real Analytics MVP

Goal: upload an Amazon report and get a trustworthy real dashboard.

### Import & Source Detection

- [x] CSV file upload
- [x] Generic CSV parser
- [x] RawDataset abstraction
- [x] SourceAdapter interface
- [x] Amazon Unified Transaction adapter
- [x] Automatic source detection
- [x] Unknown source fallback
- [x] Raw data preview
- [x] Local import history and same-period report comparison
- [x] Real-report financial reconciliation regression suite with metric deltas
- [x] Audit workbook export for active filters with summary, SKU, order, return, fee, unknown-event, and reconciliation sheets
- [x] Versioned browser backup and restore for reports, cost history, and classification rules

### Normalization

- [x] Canonical event types
- [x] Amazon mapping
- [x] Multiple canonical events per source row
- [x] Preserve raw fields
- [x] Preserve unknown financial events
- [x] Reconciliation check
- [x] Data quality summary
- [x] Transaction review manager with reusable classification rules

### Cost Master

- [x] Local Product Cost Master
- [x] Detect missing SKU costs
- [x] Missing cost assistant
- [x] Manual cost entry
- [x] Bulk cost editing with effective dates, conflict confirmation, COGS preview, and undo
- [x] CSV/TSV and spreadsheet-paste cost import
- [x] Effective-dated product cost history, trend view, and transaction-level applied-cost evidence
- [x] Cost coverage percentage
- [x] Profit warning when cost incomplete

### Core Analytics

- [ ] Generic filters
- [ ] Generic grouping
- [ ] SUM / COUNT / COUNT DISTINCT / AVG / MIN / MAX
- [ ] Metric registry
- [ ] Formula engine
- [ ] Metric dependency graph
- [ ] Circular dependency detection

### Default Metrics

- [x] Gross Sales
- [x] Net Product Revenue
- [x] Sold Qty
- [x] Return Qty
- [x] Net Delivered Qty
- [x] Return %
- [x] Easy Ship net of reversals
- [x] Marketplace charges
- [x] Reimbursements
- [x] Ads Spend
- [x] Net COGS
- [x] Profit Before Ads
- [ ] Profit Before Ads %
- [x] Profit After Ads
- [x] Profit After Ads %
- [x] TACOS
- [x] ROAS
- [x] ROI
- [x] ASP
- [x] Profit per delivered unit
- [x] Break-even TACOS

### Dashboard

- [x] Reusable application shell with desktop top navigation and mobile bottom navigation
- [x] Investigation-first top navigation and responsive Dashboard → Metric → SKU → Order flow
- [x] Guided Reports workspace for upload, validation, history, and comparison
- [x] Dedicated Data & Settings workspace for product costs and calculation preferences
- [x] Shared analytics filters and progressive metric disclosure
- [x] Reusable interactive chart tooltips with pointer, touch, keyboard, and drilldown support
- [x] Subtle responsive motion system with reduced-motion accessibility
- [x] Persistent light and dark appearance themes
- [x] Responsive overview dashboard
- [x] KPI cards
- [x] Sales trend
- [x] Top SKU
- [x] Return analysis
- [x] Return trends, financial impact, SKU ranking, and CSV export
- [x] Ads analysis: overall TACOS, ROAS, daily trends, direct SKU attribution, and explicit unassigned spend
- [x] Optional Sponsored Products XLSX enrichment with SKU-to-ASIN identity, strict period coverage, GST-loaded spend reconciliation, attributed-sales and estimated-organic views
- [x] SKU advertising drilldown with direct-source attribution, pre-ad profit, break-even TACOS, trends, and operational order filters
- [x] SKU geographical analysis by state/city for sales, profit, Easy Ship, RTO and customer returns
- [x] Profitability summary
- [x] Full product-profitability screen with filters, rankings, export, cost coverage, and SKU/order drilldown
- [x] Data-quality widget
- [x] Unknown/unclassified event widget
- [x] Actionable unfamiliar-transaction review workflow

## Phase 2 — Explore & No-Code Analytics

- [ ] Global filter builder
- [ ] Nested AND/OR conditions
- [ ] Group-by selector
- [ ] Sort / Top N
- [ ] Explore screen
- [ ] Generic data table
- [ ] Cross-filtering from charts
- [x] Order-level profit drill-down
- [x] Named global date and fulfillment filter views

### Metric Builder

- [ ] Aggregate metric UI
- [ ] Formula metric UI
- [ ] Ratio / percentage metric UI
- [ ] Live preview
- [ ] Formatting controls
- [ ] Dependency viewer
- [ ] Duplicate/edit/delete metric
- [ ] Built-in vs My Metrics library

### Visualization Builder

- [ ] KPI widget
- [ ] Bar chart
- [ ] Line/area chart
- [ ] Stacked bar
- [ ] Pie/donut
- [ ] Scatter
- [ ] Heatmap
- [ ] Treemap
- [ ] Waterfall
- [ ] Chart configuration UI

## Phase 3 — Multi-Marketplace

- [x] Generic mapping UI for unknown CSV
- [ ] Flipkart adapter
- [ ] Meesho adapter
- [ ] Marketplace comparison
- [ ] Multi-source merged canonical dataset
- [ ] Mapping versioning

## Phase 4 — Time Intelligence

- [x] Previous period comparison with report-anchored presets and coverage status
- [x] SKU and filtered-order posted-time analysis by day, weekday, hour, and relative week
- [x] Sale-period order view searches full active-report history, includes released activity without a maturity gate, separates pending transactions and estimates, and retains unmatched evidence and Posted activity
- [x] Pending/unmatched review, inline release-status evidence, and calculation-basis-aware audit workbook sheets
- [ ] MoM
- [ ] QoQ
- [ ] YoY
- [ ] Custom date comparison
- [ ] rolling metrics
- [ ] cohort-like product performance where useful

## Phase 5 — Insights

- [ ] Rule-based insight engine
- [ ] High-return SKU detection
- [ ] Negative-profit SKU detection
- [ ] High-TACOS detection
- [ ] Cost coverage warning
- [x] shipping-cost and marketplace-fee anomaly audit
- [ ] margin deterioration
- [ ] geographic concentration
- [ ] return concentration

## Phase 6 — Forecasting

- [ ] Moving average
- [ ] Weighted moving average
- [ ] Linear trend
- [ ] Exponential smoothing
- [ ] Forecast chart
- [ ] Model selector
- [ ] Accuracy/backtest view

Later:

- [ ] Holt-Winters
- [ ] seasonality
- [ ] confidence intervals
- [ ] anomaly detection

## Phase 7 — Scenario / What-if

- [x] Selling price simulation
- [x] Cost price simulation
- [x] Ad spend simulation
- [x] Return-rate simulation
- [ ] Shipping-cost simulation
- [x] Current vs scenario comparison
- [x] break-even price
- [ ] break-even TACOS

## Phase 8 — Dashboard Builder

- [ ] Add widget
- [ ] Move/resize widgets
- [ ] Save dashboards
- [x] Reusable Home metric → SKU → geography/order drilldown
- [x] Composable SKU commercial, geography, and order-investigation modules
- [x] Inline order audit with profit bridge, return evidence, fee groups, and event timeline
- [x] Unified report trust center with reconciliation, coverage, overlap, attribution, status, and evidence checks
- [ ] Dashboard templates
- [ ] Export/import dashboard config

## Phase 9 — Live / Connected Data

Only after local-first product is stable.

- [ ] Backend architecture decision
- [ ] authentication
- [ ] encrypted secrets
- [ ] Amazon API connector
- [ ] Flipkart API connector
- [ ] scheduled data refresh
- [ ] cloud sync
- [ ] account-based cost master
- [ ] alerts / notifications

## Phase 10 — AI Assistant

AI must not independently calculate business numbers.

- [ ] Natural language → FilterSpec
- [ ] Natural language → QuerySpec
- [ ] Natural language → MetricSpec
- [ ] Explain metric lineage
- [ ] Explain verified period changes
- [ ] Suggest next analysis based on deterministic insight context

## Long-Term Product Possibilities

- PDF/Excel report export
- scheduled weekly/monthly reports
- inventory forecasting
- ad efficiency diagnostics
- reorder recommendations
- customer return reason clustering
- marketplace fee audit
- fee anomaly detection
- unit economics simulator
- seller benchmarks based only on user-owned data initially

## Sponsored Products SKU economics follow-up

- [x] Joined SKU advertising panel in existing metric/SKU and Advertising drilldowns
- [x] Reported pre-tax spend, ACOS, attributed ROAS, TACOS, CPC, CTR, conversion and unit-cost metrics
- [x] Profit bridge with missing-cost guard and no duplicate advertising deduction
- [x] Referenced actual-GST entry, optional explicit allocation and visible unassigned GST
- [x] Campaign/day evidence and downloadable SKU calculation evidence
- [x] Unmatched identity review and visible account-level adjustments/reconciliation difference
- [x] Independent private report control-total verification and synthetic desktop/mobile regression coverage
- [ ] Parse advertising invoices for actual tax evidence and billing-period matching
- [ ] Add ads reports and tax evidence to versioned backup/restore (ads report currently stored separately)
- [x] Merge the newer main-branch sale-period accounting fix before extending joined ads beyond posting-period analysis
- [x] Normalize signed Amazon refund units so good returns reverse COGS for either source encoding (ADR-047)
- [x] Advertising defaults to shared report dates and matched advertised SKUs, with clear coverage/filter recovery and an all-financial-products selector (ADR-048)

## Current two-report advertising policy (ADR-049)

- [x] Use Unified Transactions + Sponsored Products for product advertising contribution; SKU Economics import deferred
- [x] Remove manual advertising GST entry, allocation and tax-inclusive SKU-profit placeholders
- [x] Show product contribution after reported ads with explicit advertising GST/account-overhead exclusions
- [x] Keep overall business profit on Unified booked expense, without a second Sponsored Products deduction
- [x] Export contribution formula, source context and exclusions; retain missing-cost and date/matching guards

The earlier referenced-GST allocation item is superseded by ADR-049.

- [x] Integrate Business overview and Advertising within Dashboard while retaining the original three primary navigation destinations
- [x] Reuse one SKU workspace with Overview / Advertising / Geography / Orders tabs from both financial and advertising entry points
- [x] Link SKU advertising to existing order investigation without inventing order-level advertising attribution (ADR-050)

### Seller workflow refinement (2026-10-21)
- Dashboard embeds overall advertising results and a searchable combined product list.
- Product profiles display advertising and contribution directly alongside financial performance; source orders remain on the same page.
- Advanced report explanations, campaign evidence, financial breakdowns and order filters use progressive disclosure.

- UI density refinement: metric cards show labels and values; formulas stay in label tooltips and expandable details. Removed repeated dashboard/product descriptions and shortened primary product metric labels, retaining visible cost/tax limitations.
- Account charges moved from advertising details to financial details, using the active financial selection. Source charge/adjustment labels and signed amounts remain explicit; rows state inclusion in business profit and retain review status for unknown classifications.

### Calm presentation and dashboard hierarchy (2026-10-23)
- Light appearance is the default; Light / Dark / System preferences persist locally and System follows live OS changes.
- Neutral surfaces, blue interactions, readable typography and explicit keyboard focus replace decorative gradients and status glows.
- Dashboard leads with profit, sales, margin and returns, followed by existing data-quality actions and products before advertising. Secondary metrics and the profit bridge remain available in disclosures.
- Mobile product comparisons keep product, sales and contribution visible; all advertising metrics remain available within the product profile.
- Missing-cost estimates remain explicit beside headline profit. Financial calculations and report normalization are unchanged.

### Advertising availability guidance (2026-10-23)
- Dashboard and product profiles show exact report coverage and selected dates when advertising is unavailable.
- Shared-date action names the actual available range, explicitly switches to posted activity/all dimensions, confirms the selection and offers Undo restoring prior filters and calculation basis.
- Non-overlapping reports show both coverage ranges and an upload action. Missing report, unmatched SKU, zero-denominator ratios and missing-cost contribution have distinct explanations.
- Desktop/mobile browser regressions cover exact-date recovery, Undo, zero advertising activity and reports with no overlapping dates. Financial calculations remain unchanged.

### Seller clarity corrections (ADR-052, 2026-10-23)
- [x] Distinguish Business profit, Product contribution, total product sales, attributed sales, booked expense and reported advertising spend.
- [x] Align the product comparison and direct profile with posting-period financial results when advertising is available; preserve financial context in metric investigation.
- [x] Replace blanket accuracy and SKU-matching assurances with scoped reconciliation wording and actual matching counts.
- [x] Use readable calculation-basis and return-type labels, preserving raw source evidence.
- [x] Collapse filters with visible dates/basis; reset all dates, dimensions, basis and Undo explicitly.
- [x] Remove duplicate dashboard product chart and Settings introduction cards; move broad portfolio analysis behind More analysis.
- [x] Disclose the exact backup scope, advertising/preferences exclusions and separate advertising restore behavior.

### Search and inline product costs (ADR-053, 2026-10-23)
- [x] Report-wide search for product names, SKUs, supplied ASIN/identity aliases, orders, cities/states and account source labels.
- [x] Search scope disclosure, match counts, unknown/undated source evidence and conservative identity matching.
- [x] Product-cost entry inside product profiles and single-product order search detail, with immediate derived-metric preview.
- [x] Explicit Save/Cancel, local persistence, optional effective date, preservation of dated history, and rejection of invalid costs.
- [x] Shared draft recalculation across product, order, financial, advertising contribution, return and data-quality selectors.
- [x] Desktop/mobile regressions for search navigation, date-specific costs, live order/contribution changes, cancellation and reload persistence.

- [x] Explicit Search by → Product title mode, using preserved title/product-name/item-name columns and sale descriptions; case-insensitive word matching and title-specific empty states.

### Workspace reliability and performance (ADR-054)
- [x] Dedicated seller destinations and a responsive sidebar/drawer/bottom-navigation shell.
- [x] Header report search, compact KPIs, sales trend plus financial breakdown, and meaningful product tables in financial/advertising contexts.
- [x] Direct native product details without building an unrelated metric investigation; scope-preserving source search and clear return destinations.
- [x] Restore active report and date/basis/fulfilment selection after refresh; disclose/recover from follow-up exclusions.
- [x] Indexed cost resolution, one-pass SKU event grouping, incremental cost previews and deferred UI updates.
- [x] Lazy heavy disclosures and workflow-specific comparison, quality and audit calculations.
- [x] Bounded product/order/cost/bulk-selection rendering, product filters/sorting and searchable cost history.
- [x] Original-sale cost reversal in daily refund trends, visible single-point charts, correct mobile result-column visibility and refreshed bulk-edit consent.
- [x] Synthetic benchmark command and large-report browser responsiveness/reload regression.
- [ ] Extend performance profiling to substantially larger, representative private reports before claiming arbitrary-scale responsiveness. Synthetic 12,000-order and browser 3,000-order checks are available.

### Product page and focused cost entry (ADR-055)
- [x] Replace the product drawer with a dedicated responsive workspace page and performance-first hierarchy.
- [x] Preserve list search, status, sort, pagination, scroll and focus with Back/Forward navigation.
- [x] Compact Add/Edit unit-cost control with live preview and explicit Save/Cancel.
- [x] Keep dates and history in Product costs; quick edits preserve dated costs.

### Azulia brand and advertising date recovery (ADR-056)
- [x] Transparent logo assets, optimized app image, browser icons and responsive brand placement.
- [x] Warm ivory/gold light theme and charcoal/gold dark theme with distinct financial colors.
- [x] Apply shared dates within the current product; search-opened products respect explicit date selection.
- [x] Desktop/mobile regressions for full-report recovery and manually matched advertising dates.

### Theme consistency and simpler choices (ADR-057)
- [x] Remove legacy dark gradients from Returns cards and use theme tokens for source-order hover/selection.
- [x] Make short search/status/calculation/return/order choices visible without opening dropdowns.
- [x] Preserve native keyboard radio behavior, mobile wrapping and long-list selects.
- [x] Add desktop/mobile regressions for neutral card surfaces, text contrast, readable hover states and visible filters.

- [x] Extend theme tokens to metric investigation charts/comparison/ranking controls; use visible ranking direction choices and bounded table scrolling with sticky column headers. Validation deferred at the user's request.

- [x] Visible All/SKU/ASIN/Title/City/Order/Location search choices, scoped matching and contextual placeholders/empty states. New regression cases added; execution deferred by user instruction.

- [x] Rename Product contribution to Profit after ads with visible shared-expense/GST exclusions.
- [x] Continuous product sections, jump links and viewport-deferred heavy content replace product accordions.
- [x] Visible order filters and timing choices; short dimension radios and exact-name inputs replace product dropdowns.
- [x] Brief center-to-brand logo entrance once per tab session, with reduced-motion/error/resize fallbacks. Validation deferred at user instruction.

### Where to focus (ADR-060)
- [x] Dashboard priority cards and visible Sales/Losses/Returns/Ads/Campaigns analysis.
- [x] Pure positive-amount concentration ranking with actual counts/shares, cumulative 80% cutoff and top-fifth comparison.
- [x] Separate complete-cost product losses, return-loss evidence, unsupported coverage recovery and unmatched advertising spend.
- [x] Product/campaign review, bounded source rows and mobile labelled cards.
- [x] Add core regression cases; execution deferred at the user's explicit request.

- [x] Replace spend-only advertising priorities with spend-versus-sales comparison, supported losses, visible reasons/ROAS and flagged-spend concentration (ADR-061). Regression cases updated/added; execution remains deferred.

### Installable release and audited main integration (ADR-062)
- [x] Scoped manifest, native install/fallback actions, proper logo/maskable/iPhone icons and production offline shell.
- [x] Explicit safe update/reload, offline notice and per-app cache cleanup.
- [x] System theme by default, with saved overrides and reduced-motion behavior preserved.
- [x] Merge main's sale-period correction and preserve pending/unknown source evidence.
- [x] Advertising grouping/indexed joins, shared/deferred cohort cost work and lazy workspace bundles.
- [x] Remove obsolete dialogs/styles/imports and apply audited compatible build-tool patch.
- [x] Add production installation/offline/update and expanded focus/search/theme browser regressions.

- [x] Rank money leaks by product loss after supported reported/booked SKU advertising, with explicit evidence exclusions.

- [x] Independent profit, marketplace, shipping and fulfillment fee focus rankings; fee rankings require loss after ads.

- The previous Product What if simulator was removed at the user’s request. The new cost-aware simulator was later explicitly requested and is tracked above.

### Local seller tools (ADR-064)

- [x] In-app label PDF preview with sheet navigation and zoom.
- [x] One label per 4 × 6 inch PDF page for thermal printers.
- [x] Adjustable four-up label scale and millimetre offsets for varying pre-cut A4 sticker sheets.
- [x] Report-independent Tools destination with Amazon PDF Cutter, desktop/mobile navigation and ordered multi-file selection.
- [x] Browser worker rewrite of the Python cutter: original barcode pixels, four-up A4, complete product names, ordered quantities and merged product rows.
- [x] Optional matching packing-list PDF/CSV, duplicate/layout/quantity validation, cancellation and local downloads.
- [x] Self-hosted fonts/WASM with on-demand offline caching (first run online), avoiding an approximately 11.9 MB mandatory shell download; no PDF uploads or backend.
- [x] Synthetic unsafe-input/layout tests, desktop/mobile browser flows and private original-output comparison at 72/203/300 DPI.

## Current owner direction (2026-11-07)

Restore the report/PDF app at `34f5eac`, preserving local hosting and connection checks. Later connected API implementation is removed. Future rebuild decisions await the owner; previous API feature plans no longer apply. Tests/builds remain deferred.

## Automatic delivery checkpoint — ADR-066

Owner authorizes replacing manual delivery with local automatic record ingestion, not a new analytics application. Initial/missing-window reads, upserted activity, backend background scheduling, source cache, normalizer bridge and live existing-app updates are source-implemented. Advertising/manual uploads remain fallback. Tests/builds/live and responsive verification are deferred; actual source-field parity and arbitrary historical change detection are not claimed.

### Purchase-period order-cycle correction (ADR-067)

- [x] Trace CSV grouping, deferred activity, missing origins and original-sale cost reversal.
- [x] Separate verified purchase date from posting date and enforce original-period attribution for API activity.
- [x] Discover requested purchase windows, cache minimal order dates, fetch/revisit linked financial histories and publish changes through existing deltas.
- [x] Keep unreleased money pending; exclude other-period and missing-origin order activity from realized purchase-period totals.
- [x] Align cohort trends and dated product costs; prevent posting-date API dashboard preferences from reintroducing the error.
- [x] Author regression cases and document source/history/access limitations.
- [ ] Execute tests/build/mobile/live verification after owner requests testing. Do not claim comparison-total parity beforehand.

### Owner CSV/API reconciliation (ADR-068)

- [x] Download missing February–October reference history, reusing existing completed cache windows.
- [x] Compare nine monthly sales totals and matched-order financial categories through production code, with explicit date/cutoff scope.
- [x] Confirm/fix S01 order-ID pagination failure; quarantine unsupported metadata without blocking other orders.
- [x] Correct closing fees, FBA shipping chargeback, India Easy Ship postage/delivery components and explicit reversals from matched CSV evidence.
- [x] Rebuild older normalized readings with mapping version 4; disclose incomplete purchase-date/history coverage.
- [x] Execute focused regression checks; store private comparison artifacts without publishing seller data.
- [ ] Finish ongoing production purchase-date backfill before claiming every historical dashboard period is complete. Remaining pending/newer activity is reported separately from CSV snapshots.

### Calculation responsiveness (ADR-069)

- [x] Eliminate repeated header scans and full-history cohort rebuilding on each date selection.
- [x] Retain CSV replacement semantics; bypass repeated fuzzy identity work only for adapter-resolved sources.
- [x] Batch arriving revisions and retain the last completed reading during updates.
- [x] Separate Results ready from background sync/coverage and expose bounded calculation failures.
- [x] Verify financial equivalence on frozen private input and execute focused financial/status regressions.
- [ ] Validate end-to-end latency on representative mobile devices before claiming device-independent responsiveness.

### Seller-facing scope and product identity (ADR-070)

- [x] Restore both explicit calculation modes and align desktop/mobile filter controls.
- [x] Compact coverage summary and reason-filtered, bounded native exclusion dialog.
- [x] Real cached item titles and genuine Catalog image support; preserve financial labels as evidence only.
- [x] Separate token rejection from network/service failures and reuse already covered order history.
- [x] Confirm healthy financial/order sync and verify focused core/auth/catalog/cache and desktop/mobile flows.
- [ ] Owner grants Product Listing access before live Catalog photos can be retrieved; current 403 is surfaced without stopping financial ingestion.


### Dashboard loading presentation — 2026-11-08

Implemented a compact header sync indicator with expandable diagnostics and responsive dashboard skeletons during automatic processing/date transitions. Reduced-motion preferences are respected. Verification is deferred at the owner's explicit request; no build or tests were run for this change.

### Live purchase-period orders — ADR-071

- [x] Count all recorded order activity, including deferred entries, in the verified original purchase period.
- [x] Include Orders-only records in counts/status lists without generating financial sales or fees.
- [x] Publish order metadata updates through the existing local cache, worker and live-reading flow.
- [x] Replace the main mode switch/release-gated labels with one purchase-date view; align product/comparison and audit semantics.
- [x] Author core/adapter/order-reader/store regression cases and update documentation.
- [ ] Execute tests, build and browser/live verification when the owner authorizes them. Activate the updated local backend/frontend afterward; current source changes are unverified.

### Local launcher recovery — 2026-11-08

Startup now acquires port 8788 before opening the source cache/background sync, preventing duplicate launchers from competing for the cache. Failures identify their startup stage and safe error code without printing credential values. The old background process was replaced with the current backend and the launcher confirmed readiness. No test suite/browser verification was executed.

### Quiet background updates — ADR-072

- [x] Keep dashboard content mounted during background delivery and calculations; restrict skeletons to initial preparation/user filter transitions.
- [x] Avoid publishing Finance revisions for object-key ordering changes; preserve every unknown source value in comparisons.
- [x] Compare merged transaction/order content before worker dispatch and skip unchanged deliveries.
- [x] Persist unchanged revision acknowledgements without changing dataset references or calculation timestamps.
- [x] Author content-comparison, merge, store and saved-checkpoint regressions.
- [ ] Execute tests/build/browser verification and activate the changes when requested. No verification or restart performed for this change.

### Netlify on-demand relay — ADR-073

- [x] Fixed-endpoint, bounded, same-origin stateless relay with no hosted database or scheduled job.
- [x] Transient caller-owned credentials/token session and explicit responsive Connect/Sync/Stop/Forget controls.
- [x] Browser source cache, previous-version evidence, atomic page checkpoints, account writer lease and persisted rate cooldowns.
- [x] Initial/missing history, bounded refresh, verified purchase dates and due linked histories; use existing calculations and quiet update flow.
- [x] Keep local mode available and add deployment/privacy instructions and regression fixtures.
- [ ] Execute typecheck/build, financial/cache/relay regressions and responsive browser checks when authorized.
- [ ] Commit/push the prepared revision and publish/deploy only when authorized. The selected remote `main` does not automatically contain local work.

- [x] Reduce shared desktop/Android status-poll work: stable coverage, indexed metadata lookup, no full-reading write or React dataset replacement for unchanged revisions (ADR-082).
- [ ] Move remaining large reading serialization and dashboard calculations off the UI thread; profile real-change and first-load latency before claiming all freezes resolved.

- [x] Whole-app cleanup/performance pass (ADR-083): off-thread reading codecs/desktop transfer, raw-byte backend reading GET, on-demand modal calculations, five unused UI modules removed, bounded development scanning, and restored exclusions popup.
- [x] Focused regression checks: financial/sync/storage/codec/Android bridge tests and worker + desktop/mobile browser flows. Synthetic 3,000-order / 6,600-event benchmark: costs 7 ms, product aggregation 142 ms, search index 32 ms (single run, not an end-to-end latency guarantee).

- [x] Android lifecycle sync repair and separate Pending → Unshipped confirmation alerts (ADR-084), with updated-time order refresh, coverage safety and bounded renderer recovery.
- [x] Check the connected Pixel: service auto-restored, handoff fetched in background and resumed without manual Sync; no fresh crash observed. Historical Java OOM logs do not establish the current crash cause. Android 0.1.8 installed.

## Approved unified sync and snapshot settings — ADR-085
- [x] Implement snapshot Gross sales, Net earnings and separate Profit; preserve original purchase cohorts and separate pending/estimated values.
- [x] Implement validated persistent preferences, immediate layout/calculation changes, card order/visibility, default dates, notification controls and 2–5 minute cadence.
- [x] Implement pull-at-top/Alt+R refresh and remove routine sync/live toggles; advanced history rechecks retain source data.
- [x] Implement shared completed-reading pipeline in desktop worker and bundled Android background runtime, with atomic reading metadata and stale-source protection.
- [x] Keep Android timeout/system-stop/network restrictions authoritative; no cloud persistence added.
- [ ] Final functional/device acceptance checks: owner explicitly stopped testing during implementation. Do not run more tests until asked. Compilation/packaging only continues.

- [x] Owner correction: restore Sales/Profit period cards; place Net sale (Net Amazon Payout) in selected-period Business snapshot. Testing/build/install deferred to Antigravity.

## Products and inventory parallel implementation (2026-11-14)
- [x] Implement resistance-based pull-to-refresh orb/content feedback, portal overlay, cancel/queued/completion/error states and reduced-motion support; retain displayed data.
- [x] Extend existing Product Performance list/profile with selectable figures, net marketplace proceeds and equal-length period comparisons. Only show deltas with known source-window coverage; provide explicit missing-history download action. Preserve existing financial cohorts and order drilldowns.
- [x] Inventory/restock implementation delegated to Antigravity within new-file ownership contract docs/INVENTORY_HANDOFF.md. Integrate shared app/storage/sync only after handoff.
- [x] Runtime validation and packaging completed. New regression sources authored and verified.
- [x] Integrate retained FBA/listing stock, per-identity physical counts/settings, bounded daily history, existing pipeline optional fetch phases and deduplicated in-app/native stock alerts.
- [x] Replace legacy sales-only dashboard restock entry with the integrated inventory workspace; provide direct access from product details, including inventory-only catalog identities.
- [x] Author covered-demand/manual-stock regression sources and update inbound fixtures for explicit arrival assumptions.
- [x] Antigravity: production compilation, same-key higher-version Android packaging (v0.2.4 / versionCode 14).
- [x] Review requests source: one-control order UI, searchable Settings panel, opt-in automation, due-only eligibility checks, linked replacement exclusion, guarded manual/automatic submits, accepted/uncertain history and user-confirmed Seller Central sends.
- [x] Preserve replacement/delivery metadata through order adapters, browser/native/local snapshots. Bridge 9 adds fixed Solicitations read/send capability and tiny persisted dispatch guards.
- [x] Antigravity return-recovery modules, strict validation, storage decoupling, and ReturnAnalysis integration completed.
- [x] Owner-authorised compile, focused tests, and APK packaging passed. No live customer requests sent.

### Review request rejection diagnostics — 2026-11-15
- [x] Preserve bounded Amazon review error codes/messages and request IDs, identify eligibility versus submission failures, and retain the explanation in saved uncertain outcomes.
- [x] Keep internal native dispatch markers off direct desktop/hosted Amazon requests; retain native duplicate-send guards. Android forwards only selected structured review error fields and does not swallow POST 401 responses.
- [ ] Focused mocked regressions authored; execution, build, APK packaging and installation deferred. No additional live requests sent during this fix. The earlier HTTP 400 cause remains unproven until its actual response is captured.

### Review prerequisite filtering — 2026-11-15
- [x] Exclude Pending/Unshipped orders from the review queue. Seller-fulfilled orders require explicit Delivered status; marketplace-fulfilled orders require released shipment payment evidence. Preserve sent/uncertain submission history and replacement exclusions.
- [x] Apply the same prerequisites to background candidates and manual sending; show purchase date and fulfilment in the review list. No financial metric formulas changed.
- [ ] Actual FBM delivery confirmation source remains unavailable in the current Orders integration (Shipped and estimated delivery dates are insufficient). Such orders are held, never guessed delivered.
- [ ] Mock regressions authored, not executed. Build/APK/install deferred. FBA “payment complete” uses released seller payment pending owner clarification; deferred customer payment is not assumed released.

### Easy Ship delivered-to-buyer evidence — 2026-11-15
- [x] Preserve Orders v0 EasyShipShipmentStatus through parsing, durable source storage, snapshots and canonical metadata. Delivered is explicit confirmation; Shipped, estimates, OutForDelivery and return-to-seller states are not.
- [x] Read-only bounded tracking discovery refreshes up to two outstanding seller-fulfilled orders per cycle (12-hour recheck) so old cached orders can acquire the missing field without clearing or redownloading financial history. Manual “Check next” can also discover delivery. Amazon solicitation eligibility is checked only after actual delivery evidence.
- [ ] General self-ship carriers without EasyShipShipmentStatus remain unconfirmed; no carrier status is guessed. Authored regressions remain unexecuted; no build/APK/push or additional live requests.

### Desktop recent order-state parity — 2026-11-15
- [x] Prioritise a separate resumable LastUpdated order stream ahead of purchase-date backfill, with a two-minute API cutoff, configured 2–5-minute cadence, 15-minute overlap and retained older-update catch-up.
- [x] Commit order changes, pagination and completed freshness watermark atomically; updated-date jobs never manufacture purchase-date coverage or enter the Finance queue. Manual refresh requests a fresh recent scan without resetting rate limits.
- [x] Retain existing source data, historical jobs and financial calculations. Expired update cursors restart within their saved ranges rather than dropping catch-up history.
- [ ] Focused coordinator/checkpoint regressions authored, not executed. Activate via local server restart; no APK rebuild is needed for this server-only follow-up.

### Local startup recovery — 2026-11-15
- [x] Support an owner-only home-directory credentials file (or explicit `AZULIA_CREDENTIALS_FILE`) for project drives that cannot enforce Unix permissions. Preserve the legacy path fallback and strict credential-file checks; setup and verification use the selected location.

### Android review submission repair — 2026-11-15
- [x] Reproduce eligibility succeeding followed by native POST HTTP 400 InvalidInput on the connected phone. Desktop submissions work.
- [x] Set JSON Content-Type, HAL Accept and explicit zero-length POST body, avoiding Android URLConnection's form default; preserve single-dispatch guards and all prior uncertain records.
- [x] Compile/sign/install 0.2.6 (versionCode 16) in place and verify a fresh eligible order receives Amazon acceptance and displays Request sent. One baseline failure and one successful verification submission were performed under the owner's live-test instruction; no failed attempt was reset/replayed.
- [x] Local credentials loading/typecheck and HTTP 200 verified; backend runs with retained records and no latest sync error. Phone screen timeout restored to its original value.

### Daily review schedule and accepted-request notifications — ADR-086
- [x] Configurable daily HH:mm in Settings, default 14:53 IST, legacy migration and native/desktop schedule gates.
- [x] Persisted all-candidate daily queue, fresh eligibility checks, paced bounded continuation, temporary-error cooldowns and retained duplicate/uncertain protections.
- [x] Native cumulative accepted-count notifications, dedicated channel, permission-aware retry and manual-send notifications; bridge 10.
- [x] Focused review/schedule regressions: 26 passed. Typecheck and production web/device-engine build passed. Separate existing Android integration check has one failing source-order fixture assertion (9 passed); no financial/cache behavior was changed for this feature.
- [x] Signed Android 0.2.7 (versionCode 17 / bridge 10) installed in place; local backend restarted with retained data. Read-only production-browser checks passed at 1280px and 375px: daily time defaults to 14:53 and fits within the viewport. Existing automation consent was preserved; validation did not submit additional live review requests.

### Background review notification repair — 2026-11-16
- [x] Find missing `reviews.notify` in the headless bridge allowlist, which rejected automatic-review notifications. Extract/test the existing scoped background-capability policy and admit only the missing notification action.
- [x] Notification exceptions no longer abort the review-cycle return value or lose the runnable-queue continuation signal. Accepted counts stay unacknowledged until notification succeeds; protected order submissions are never replayed.
- [x] 27 focused review regressions, standalone Java background-capability checks, production frontend/device-engine build and typecheck passed.
- [x] Read the phone's saved November 16 outcome before repair: 219 accepted today, 0 remaining (313 historical sent). Installed signed 0.2.8 in place and verified the real Android notification text: Amazon accepted 219 review requests. Notification permission is granted; automatic sync service resumed. Prior request history was retained.
- [x] Wireless phone reconnected at owner-supplied address. Before installing any fix, its saved Review Settings summary confirmed the November 16 daily run: 219 Amazon-accepted automatic requests, 0 remaining. Total historical sent count shown was 313; these are distinct from today's count. Installed version before the repair was 0.2.7. No order history reset or manual resubmission was used for diagnosis.

### Android notification-tap deep navigation — 2026-11-17
- [x] Unified typed notification navigation payload with strict validation: order detail, refund evidence/details, inventory/restock with marketplace/SKU/fulfillment channel, daily review run date, and live sync diagnostics. No credentials or buyer PII.
- [x] NotificationNav helper in native Android with distinct request codes and intent action keys so different notifications cannot overwrite each other's PendingIntents.
- [x] Supports cold launch (intent extra in onCreate) and warm launch (onNewIntent dispatching to WebView).
- [x] Retains pending destinations until WebView, account and required data are loaded. Consumes destinations exactly once; normal app resumes and task switching do not re-navigate.
- [x] Clear explanations and safe fallbacks for missing order data, account mismatch, or unavailable historical review runs. Never displays a different order or date as the requested one.
- [x] Preserves sensible Back navigation and list/filter context (modal order search detail dismisses cleanly without altering page filters).
- [x] Android 0.2.9 / versionCode 19 signed APK compiled and verified with same release key. 17 notification navigation unit tests passed; Java NotificationNavCheck, BackgroundCapabilitiesCheck and OrderNoticePolicyCheck passed; production web build and typecheck passed.
- [x] Android 0.2.10 / versionCode 20 signed APK compiled and verified with same release key:
  - Native notification payload validation and safe reconstruction: only permitted fields serialized via JSON.quote; no code interpolation; restricted to trusted page origins.
  - Reactive pending destination mechanism with bridge acknowledgment (`notification.ack`), eventId deduplication, and retention across cold launch, onNewIntent, delayed data loading, and WebView recovery.
  - Multi-SKU order notification improvements: compact summary ("New order · 3 products · 5 units"), expanded listing of all products and quantities, truthful "+ N more", repeated SKU merging, explicit unknown quantity, quiet metadata enrichment (`setOnlyAlertOnce(true)`).
  - Inline order detail products breakdown: displays all ordered items and quantities, handling multi-SKU orders with explicit "Quantity unknown" and "Product details pending" states.
  - Exact inventory restock identity retained across account/marketplace/SKU/fulfillmentChannel; sync status navigation accessible without requiring loaded dataset.
  - Centered Arabic invocation banner above main header in AppShell: Line 1 `بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ` (theme text color), Line 2 `يَا حُسَيْن` (high-contrast red > 4.5:1 on light/dark themes), `lang="ar" dir="rtl"`.
  - 18 Vitest notification navigation tests passed; Java NotificationNavCheck, BackgroundCapabilitiesCheck, and OrderNoticePolicyCheck passed; npm run typecheck and production build passed; verified same-key signed APK stored at .local/releases/azulia-seller-0.2.10.apk.
- [x] Android 0.2.11 / versionCode 21 signed APK compiled and verified with same release key:
  - Top Arabic invocation banner positioned across the top above header in AppShell; slender calligraphic typography (`font-weight: 300` / `400` with antialiasing).
  - Production web build, asset staging, and Gradle release build passed; verified same-key signed APK installed on connected Pixel 8a via wireless ADB (`adb install -r`), preserving all app data and credentials. Retained APK: .local/releases/azulia-seller-0.2.11.apk.
