# Seller Analytics — Architecture

## Product delivery alerts

The Dashboard compares the previous Ads report day to a 14-day product baseline.
A delivery alert requires at least 100 median daily impressions and a drop of at
least 75%. The source must cover the whole comparison window and show delivered
account traffic on the comparison day. Daily observations are grouped by ASIN
in the application adapter. Inventory snapshots supply timestamped fulfillment
evidence independently. Alerts are advisory and open the Ads workspace for the
observed dates. The evaluator uses cached connected reads.

Efficiency compares two covered seven-day blocks using weighted ratios.
CPC and spend use closed report dates. Conversion and ACOS use only days
whose attribution windows had elapsed when the report was observed. Both
periods need at least 20 clicks for a product.

Product health compares consecutive seven-day purchase cohorts with 14 days
of recorded follow-up per order. Both purchase and financial history must be
covered. Per-SKU profit comparisons require complete costs and positive
delivered units. The decomposition identifies the largest adverse recorded
amount per unit. Fees per sold unit and classified return rates remain
available when profit is gated by missing costs.

Listing traffic syncs Amazon's SP-API Sales and Traffic Business Report for
two completed Monday–Sunday periods at child-ASIN grain. The account workspace
retains the report ID, retry time, last completed metrics and any older CSV
comparison. One transition per sync cycle preserves report progress across
restarts. A missing row or metric remains unknown. The Amazon connection
requires Brand Analytics and report access failures stay separate from sales
and inventory sync. Android bridge 15 adds the fixed traffic report operation.
Product alerts group matched evidence by ASIN and use exact SKU identity when
its mapping is unavailable. Android sends one weekly digest for lower-priority
alerts when enabled. Confirmed zero-stock transitions remain immediate.
Traffic impact uses totals only across the same ASINs with known sessions and
units in both periods, and splits the interaction equally between traffic and
conversion.

FBM restock alerts use the Amazon listing quantity. A known quantity below
five opens a restock alert regardless of demand history. A known quantity of
five or higher rearms the alert. An incomplete scan or an unknown quantity
does not establish recovery.

## Weekly Amazon payout

The Dashboard requests recent settlement groups through the account-scoped Amazon
connection. The adapter matches financial event group IDs to source account labels
and exposes settlement/transfer amounts, dates, status and an optional trace reference. The pure weekly
selector uses the current India calendar week and the account’s seven-day cadence
for open groups. Confirmed amounts use the source transfer date and status.
Unmatched groups or missing channels leave the total unavailable. Open balances
remain estimates. Payout history uses the same selector with a different week.
The settlement detail compares the source beginning balance and cached released
transactions linked by exact group ID with the source settlement amount. A
component breakdown is shown when normalized components sum to the source
transaction total. Cached coverage is provisional. Manual bank credit amounts
and references are stored on the device by connection and settlement ID.
Payouts remain outside operating profit.

The SKU simulator consumes the selected product summary and its applied costs.
It keeps the historical non-refund and non-cost adjustments fixed per unit,
models refunds and recoveries using observed averages, and applies advertising as
a percentage of projected gross sales before returns. Output is advisory and blocked for missing-cost scopes.
Named filter views store preset IDs or explicit dates alongside fulfillment.

## Timely delivery and source-backed order navigation (ADR-092)

Desktop financial acknowledgments no longer wait for optional review/inventory
network work. Optional cycles remain serialized while changed-source calculations
can run during their awaits. Recent Orders polling retains its independent rate
limiter and safety cutoff. Android due-review cycles can fetch only recent Orders,
persist the resulting reading and run reviews before optional sources; historical
jobs stay durable for later cycles. Each accepted review triggers a cumulative
notification update without replaying dispatches on notification failure.

Notification orders use the full active account's saved Orders metadata independently
from financial recognition and date filters. Pending destinations request missing
order identities and remain unacknowledged until opened. Search evidence follows
the selected order identity as later events arrive. Source totals retain their
tax/shipping caveat. Pulse order rows show the source shipping deadline in IST
when Orders metadata supplies it. The deadline is optional in stored readings
and independent of financial activity. Sidebar navigation serves all screen sizes.

## Shared presentation and lookup utilities (2026-11-22)

`components/Pagination.tsx` owns accessible page navigation without owning source
data or analytics. Advertising list/detail adapters supply existing styles, labels
and pagination state; `TableToolbar.tsx` shares search/sort interactions while
keeping table-specific columns and wording. `adapters/formatting/currency.ts` caches
INR formatters for explicit locale/precision; preferences still select general
display settings, while advertising retains two decimal places. Application date
callers reuse `core/sync/planner.ts`'s existing India-date helper. Costs and return
summaries share `core/return-recovery/findInspection.ts`, preserving exact order/SKU
matching followed by the legacy order-key fallback on caller-scoped records.

## Advertising responsiveness (ADR-091)

Search terms match buyer text, reported targets and campaign/ad-group labels in
the worker. The search scope can limit matches to buyer text or targets. Keyword
typos can match by one edit, with literal hits first under the default sort.
The selector sums the complete filtered result before pagination and recalculates
ACOS from total spend and attributed sales. Search-term investigations use a
separate date query over the exact campaign, ad group, target and term identity.
The workspace keeps the originating list mounted and uses browser history for
return navigation. Requests for earlier term evidence use only the search-term
report source and its existing coverage window.

`calculateWorkspace.ts` orchestrates financial/Ads/recommendation selectors in
`workspace.worker.ts`. The React adapter keeps one request in flight, coalesces
new specifications and rejects stale responses, retaining the last completed model.
Maps and explicit SKU alias tuples are structured-cloneable; credentials never
enter the worker. Pure `indexAdvertisingFacts` builds composite entity buckets once,
while grouped mature-period metrics avoid per-entity full-source scans. Hidden
search-term results are not materialized on Overview. Display pagination is separate
from complete source aggregation, and detail tables mount at most 30 data rows.
Visible-page ASIN reporting feeds the application catalog adapter without requesting
all hidden products. Polls preserve unchanged source/coverage references, and image
updates do not invalidate analytical input. No new financial or bidding policy.

## Ads configuration and purchased-product corrections (ADR-090)

Fixed read-only Sponsored Products list endpoints supply campaign states, ad-group
defaults, explicit keyword/product-target bids and configured product membership.
The desktop Ads client and native `ads.entities` capability use entity-specific v3
media types, bounded pages and exact profile checks; no campaign writes are exposed.
Complete per-kind snapshots use `ads-entities:<profile/category hash>` workspace
storage, preserving previous complete values on pagination/API failures. The UI
labels observation times and distinguishes target state from paused parent delivery.
Campaign and ad-group negative keyword/target lists use the same snapshot flow.
The Amazon adapter indexes enabled exclusions by source IDs and matches literal
exact terms, whole-word phrases and direct ASINs. Search term rows display the
observed scope, match and sync date alongside historical metrics.

Pure recommendation selectors use complete, attribution-mature observations and an
explicit review ACOS target. Numeric suggestions are capped at a ten-percent test
from a recent configured bid; they never execute changes. Unknown costs do not
become verified margin or break-even targets. Product/ASIN imagery uses source
images or authenticated catalog metadata, existing private image transport and a
separate per-profile metadata category; unavailable images are not guessed.

Purchased-product specification v2 requests the other-SKU sales/purchase/unit
columns and maps cross-sale rows to those values. Old zero promoted-product values
are not substituted. Namespace versioning preserves old raw reports while fetching
corrected coverage. Bridge 13 / Android 0.2.14 (code 24) packages the native changes.

## Advertising workspace sources (ADR-089, implementation in progress)

Advertising History reads Amazon Ads change events on demand through the verified profile. The account tab queries by advertiser and the campaign tab queries the campaign and its children. The UI uses its own rolling 90-day calendar, paginates source results, and displays the actor limitation.

Advertising workspace TACOS uses Sponsored Products spend before GST and recorded order-date sales before customer GST. Pending order values remain available in the sales display and are excluded from TACOS because their pre-tax amounts are unverified.

The presentation contract lives in `src/features/advertising-workspace/contract.ts`.
Generic aggregation and weighted ratios live in `core/advertising/workspace.ts`;
application orchestration supplies compatible precomputed financial product
principal and cost coverage. Campaign slices never manufacture financial sales or
profit. Dates outside source coverage remain unavailable rather than implying zero.

`adapters/amazon-ads/specifications.json` defines separate versioned advertised-
product, search-term, targeting and purchased-product reports. Desktop services
partition durable jobs/observations by credential identity, report kind and
configuration version, sharing token renewal and paced report creation. Product
v1 retains its existing cache key. Bridge 12 adds the same fixed kinds to native
status/jobs/raw chunks/acceptance, with separate day ownership and raw-file
directories. The bundled native specification asset is copied at Android staging.
Signed Android 0.2.13 / code 23 packages bridge 12; installation and phone
acceptance remain pending. The installed bridge-11 app remains unchanged.

These reports are alternative grains of activity. Supplemental metrics must never
be added to the authoritative product-report headline totals. Search-term and
targeting sources do not establish per-product attribution. Purchased-product
reports supply cross-purchase evidence without spend. Live supplemental report
acceptance on desktop and workspace UI integration completed on 2026-11-20;
all four desktop services returned accepted completed readings without errors.
ADR-090 subsequently adds authoritative configured-bid/status sources. Automatic
catalog-parent sources and detailed native acceptance remain pending. A manually saved group is explicit membership, not verified catalog
parentage; cross-sale labels therefore say “In selected group.”

## Native Android Ads source (ADR-088)

Android bridge 11 adds a separate AES-GCM/Keystore Ads vault bound to the active
seller session. Import is an interactive native document-picker action; stored
secrets and refreshed access tokens never cross into JavaScript. The seller vault
and native SQLite schema/data are retained.

`AdsSession` owns fixed profiles/Reporting v3 HTTP, provider cooldowns, resumable
jobs and immutable raw observation files in private app storage. Metadata and
date-to-observation ownership use existing SQLite. Gzip downloads stream to bounded
private files; Java never builds a large report JSON graph. The shared TypeScript
Ads parser reads bounded byte chunks, validates the complete observation and only
then acknowledges its dates as covered. Rejected observations retain raw evidence
and previous successful results. Each day has one latest accepted source owner.

Foreground and existing headless processing advance optional Ads jobs. Interactive
credential capabilities stay excluded from headless execution. Ads errors/cooldowns
are separate from completed financial results. Native scheduling/network limits
remain authoritative. Existing selectors calculate the completed report. Product-
family/search-term redesign remains in docs/ADVERTISING_WORKSPACE_PROPOSAL.md.

## Separate desktop Amazon Ads source (ADR-087)

`server/local/ads/` owns private credential loading, token renewal, fixed EU Ads
requests, asynchronous report jobs, bounded signed-S3 downloads and a separate
SQLite report cache. The selected profile is verified as an INR/India seller and
matched to its configured seller ID before requesting reports. Cache identity
includes client/profile/seller; changing a secret does not discard saved jobs.
Completed windows and their unknown raw columns are retained as observations;
the latest continuous report replaces overlapping dates atomically, including
zero-activity days. Invalid source observations keep the last successful report.
Provider cooldowns survive restarts and manual refresh requests.

Loopback APIs expose status, completed report data and bounded-date sync requests.
Mutation requires exact same-origin/Host and `sync-ads` intent. The browser cannot
choose download hosts or read credentials. Signed downloads receive no Amazon
authorization headers and cannot follow redirects.

`adapters/amazon-ads/report.ts` maps explicit seven-day click metrics into the
existing `SponsoredProductsReport`, preserving unknown raw fields and rejecting
missing/invalid values rather than inventing zero. `app/useAdsConnection.ts`
requests selected-date history, polls revisions and supplies reports to existing
selectors; React renders connection state without financial calculations.
Manual workbook import disables API presentation until explicitly re-enabled;
automatic reports do not overwrite the saved workbook. The panel responds to
mobile widths. Native Android Ads transport is described above (ADR-088).

## Device-owned persistence (ADR-076, stages 1–2)

The local backend retains account-specific SQLite sources. A separate private workspace SQLite stores completed automatic readings, costs, classification rules and missing-cost policy. The browser adapter selects this transport for the loopback app at port 8788; ordinary hosted operation retains its previous storage path. Large Android readings use protocol-3 raw chunk reads and renderer-compressed, atomic chunk uploads; Java never constructs a full reading JSON graph (ADR-080). The Android transport now has a native source implementation (signed release APK compiled; device verification pending), using private chunked SQLite, Android Keystore, fixed native HTTPS, private images and an origin/path/main-frame checked WebView bridge. Android/hosted item/catalog metadata now runs alongside financial history with bounded fair scheduling; explicit order-card requests prioritize displayed IDs, and open popups resolve live scoreboard data (ADR-079). The same TypeScript page reducer and API parsers are shared; server modules re-export the relocated parsers for compatibility. See [device storage](docs/DEVICE_STORAGE.md).

Storage stays outside `core/`; calculations are unchanged. Empty entries can be seeded from browser data; durable settings win. Settings writes use version checks. Large desktop readings use gzip transfer and compressed SQLite values (legacy plain JSON remains readable), with explicit compressed/decompressed size bounds. Save/calculation failures are separate from backend sync status (ADR-078). Completed readings retain comparison baselines, with IndexedDB as a compatibility mirror. Private image files use an allowlisted, bounded raster downloader; original URLs remain in metadata. No automatic expiry. Full backup, native file-export/download flows and integrated APK update installation remain pending. Basic Android JobScheduler fetching now stages bounded Orders/Finance response pages and pagination state in SQLite while closed. Foreground ingestion reuses the existing parsers/page reducer; canonical writes and staging acknowledgement are atomic, and calculations update on reopening. It skips foreground activity/active writer leases. Broader historical/enrichment background work and actual OS/device execution verification remain pending. The Android shell checks website/bridge compatibility and falls back to a bundled frontend. See [Android setup](android/README.md).

## Architectural Goal

Preserve the functional composition philosophy of the original AWK engine while implementing a browser-native React/TypeScript application.

High-level flow:

```text
Data Source
    ↓
Source Adapter
    ↓
Normalize
    ↓
Canonical Events
    ↓
Enrich
    ↓
Filter
    ↓
Aggregate
    ↓
Metric / Formula Engine
    ↓
Visualization / Dashboard / Insight / Forecast
```

## Layering

### 1. UI Layer

Responsibilities:

- render screens/components
- collect user intent
- build declarative specs
- show results

Must NOT:

- calculate profit
- classify marketplace transactions
- normalize source files
- contain SQL/business formulas

### 2. Application Layer

Responsibilities:

- orchestrate workflows
- connect UI specs to analytics engine
- manage datasets and saved views
- coordinate persistence and workers

### 3. Core Domain Layer

Pure TypeScript only.

Recommended modules:

```text
core/
  data/
  normalize/
  filter/
  enrich/
  aggregate/
  metrics/
  formula/
  insights/
  forecast/
  scenario/
  validation/
```

Rules:

- no React imports
- no ECharts imports
- no Dexie imports
- no DuckDB imports
- no DOM access
- no mutable global analytics state

### 4. Adapters

Marketplace or infrastructure-specific behavior lives here.

Examples:

```text
adapters/
  amazon/
  flipkart/
  meesho/
  generic-csv/
  duckdb/
  indexeddb/
  charts/
```

## Core Interfaces

### Data Source

```ts
interface DataSource {
  id: string
  name: string
  load(): Promise<RawDataset>
  refresh?(): Promise<RawDataset>
}
```

Potential implementations:

- CsvSource
- ExcelSource
- AmazonApiSource
- FlipkartApiSource
- GoogleSheetsSource

### Source Adapter

```ts
interface SourceAdapter {
  id: string
  detect(input: RawDataset): DetectionResult
  normalize(input: RawDataset, mapping?: MappingSpec): CanonicalDataset
}
```

### Analytics Engine

```ts
interface AnalyticsEngine {
  execute(dataset: DatasetRef, query: QuerySpec): Promise<ResultSet>
}
```

Implementations may include:

- JavaScriptAnalyticsEngine
- DuckDbAnalyticsEngine

The rest of the app should not care which implementation is used.

## Canonical Event Model

Prefer a long/event-based financial representation.

A source row may emit multiple canonical financial events.

Example:

```text
ORDER_ID | SKU | EVENT | AMOUNT | AMOUNT_TYPE
A001     | X1  | SALE  | 899    | PRODUCT_REVENUE
A001     | X1  | FEE   | -90    | COMMISSION
A001     | X1  | FEE   | -75    | SHIPPING
```

Why:

- new fee types do not require schema changes
- all financial components remain auditable
- generic aggregation becomes easier
- unknown financial events can still be preserved

## Query Specification

UI must produce structured query specs rather than code.

Example:

```json
{
  "filters": [
    {"field":"STATE","op":"eq","value":"GUJARAT"},
    {"field":"RETURN_RATE","op":"gt","value":20}
  ],
  "groupBy": ["SKU"],
  "metrics": ["GROSS_SALES","NET_PROFIT"],
  "sort": [{"field":"NET_PROFIT","direction":"desc"}],
  "limit": 10
}
```

## Filter Model

Generic operators should include:

- eq
- neq
- contains
- notContains
- startsWith
- endsWith
- gt
- gte
- lt
- lte
- between
- in
- notIn
- isEmpty
- isNotEmpty
- dateBefore
- dateAfter
- dateBetween

Support nested AND/OR groups.

## Metric Model

Metrics are specifications.

Example aggregate metric:

```json
{
  "id":"gross_sales",
  "type":"aggregate",
  "aggregation":"sum",
  "field":"AMOUNT",
  "filters":[{"field":"AMOUNT_TYPE","op":"eq","value":"PRODUCT_REVENUE"}]
}
```

Example formula metric:

```json
{
  "id":"profit_margin",
  "type":"formula",
  "format":"percent",
  "expression": {
    "op":"divide",
    "left":{"metric":"net_profit"},
    "right":{"metric":"gross_sales"}
  }
}
```

Never use eval().

## Metric Dependency Graph

Metric references create a directed graph.

Requirements:

- topological evaluation order
- circular dependency detection
- prevent deleting a metric that is referenced by others without confirmation/repair

## Cost Master Architecture

Represent cost master independently of source data.

Persisted model:

```ts
interface ProductCost {
  sku: string
  unitCost: number
  effectiveFrom?: string | null
  updatedAt: string
}
```

Multiple records may exist for a SKU. The newest `effectiveFrom` on or before the transaction date applies. An undated record is the fallback for dates not covered by a dated record. Refund COGS reversal uses the related original sale date when that sale is available.

Missing cost policy should be configurable:

- block final profit calculation
- warn but calculate partial profit
- explicitly assume zero (never default silently)

## Worker Architecture

Heavy work should run outside React main thread.

```text
React Main Thread
      ↓ messages
Analytics Web Worker
      ↓
Parser / Normalize / DuckDB / Metrics / Forecast
```

## Storage Architecture

Initial local-first design:

- IndexedDB for application config, mappings, cost master, saved metrics, dashboards, saved views
- analytical dataset in browser memory / DuckDB-Wasm as appropriate

Future cloud sync should be an adapter, not a rewrite.

## Visualization Architecture

Chart components consume declarative specs.

Example:

```json
{
  "type":"bar",
  "dimension":"SKU",
  "metric":"NET_PROFIT",
  "sort":"desc",
  "limit":10
}
```

Charts do not calculate business metrics.

## Dashboard Architecture

A dashboard is a saved specification:

```ts
interface DashboardSpec {
  id: string
  title: string
  globalFilters: FilterGroup
  widgets: WidgetSpec[]
}
```

Widgets may include:

- KPI
- Chart
- Table
- Text/Insight
- Data quality

## Insight Architecture

Rules are independent pure functions:

```ts
type InsightRule = (context: AnalysisContext) => Insight[]
```

Examples:

- detectHighReturnRate
- detectNegativeProfitSku
- detectHighTacos
- detectCostCoverageRisk
- detectConcentrationRisk

## Forecast Architecture

```ts
interface ForecastModel {
  id: string
  forecast(series: TimeSeries, options: ForecastOptions): ForecastResult
}
```

## Plugin Direction

Long-term plugin interfaces may exist for:

- source adapters
- transforms
- metrics
- chart renderers
- insight rules
- forecast models
- data sources

But do not over-engineer plugin loading in the MVP. Start with strong internal interfaces first.

## Recommended Folder Structure

```text
src/
  app/
  core/
    data/
    normalize/
    filter/
    enrich/
    aggregate/
    metrics/
    formula/
    insights/
    forecast/
    scenario/
  adapters/
    amazon/
    generic-csv/
    duckdb/
    indexeddb/
  engine/
    interface.ts
    javascript/
    duckdb/
  features/
    upload/
    mapping/
    filters/
    costs/
    metric-builder/
    explore/
    dashboards/
    scenarios/
  visualizations/
  components/
  persistence/
  workers/
```

## Joined product advertising

`core/advertising/sponsoredProducts.ts` aggregates reported advertising performance and builds joined product economics from `SkuProfitSummary`. It does not normalize marketplace identities internally: application orchestration supplies the source adapter's SKU normalizer. Aggregation preserves all spend and separates unmatched evidence. Financial normalization and business dashboard totals are unchanged.

Advertising uses posting dates and ad report dates; the older completed-order dashboard basis does not gate advertising sales. `SkuAdvertisingPanel` renders the same pure results inside both metric/SKU and advertising drilldowns. There is no GST evidence entry or allocation. The core returns product contribution after reported ads, restoring booked SKU advertising before deducting reported spend once. Overall business profit remains on Unified booked expense. See ADR-049, which supersedes ADR-046 tax allocation.

Seller presentation selectors (`core/advertising/sellerOverview.ts`) compose existing financial and advertising results without changing canonical evidence or financial profit. React renders overall results and continuous product profiles; advanced source detail uses disclosures rather than report navigation.

Presentation context (ADR-052): seller product selectors receive separate financial/cohort and posting-period results. With available advertising evidence, the product list displays the posting-period result and direct product entry preserves it. Metric entry retains its financial selection. Advertising presentation never substitutes financial-cohort amounts for missing posting-period activity. Selection state and reset/Undo belong in application orchestration; React renders explicit context and the selectors' availability results.

`core/search/reportSearch.ts` builds deterministic search documents and bounded query results from canonical events plus optional configured product aliases. React renders those results and source evidence. `core/costs/setProductCost.ts` validates and immutably replaces one SKU/effective-period record. Application orchestration holds an ephemeral cost draft and supplies the same preview cost collection to dependent selectors; the existing browser cost adapter persists only explicit saves. Product workspaces and search-order evidence share the inline cost editor through an application-provided context.

## Workspace responsiveness (ADR-054)

- Product analysis groups canonical events once and shares an invocation-local `ProductCostResolver` instead of scanning the full cost master for every inventory event.
- `productCostPreview.ts` updates only summaries whose normalized SKU is affected by the draft, preserving unaffected result references. React defers preview work and displays pending state, but never calculates financial formulas.
- `businessOverview.ts` composes existing dashboard/cost/unit-economics selectors into a single financial result for KPI and breakdown presentation.
- Direct product opening uses `ProductDetailDialog`; it does not invoke the metric comparison/ranking builder. Source search detail calculates only relevant linked orders. Report comparison, fee audit and full quality diagnostics run in their relevant workflows.
- Heavy commercial/geography/time/portfolio disclosures mount on demand. Product tables, order lists, cost history and bulk SKU pickers render bounded subsets with explicit navigation/counts; no canonical evidence is discarded.
- `activeReportStore.ts` persists active-report/view identifiers and preferences separately from normalized datasets. Restoring that optional view does not alter source evidence or backup schema.
- `workspace.css` defines the current application shell, compact financial layout and responsive destinations; earlier theme layers remain compatible with evidence/detail components.

No analytics worker or new dependency is introduced by this optimization. Current measurements exercise synchronous pure selectors and browser interactions; they do not establish performance guarantees for arbitrary dataset sizes.

Product navigation (ADR-055): `useProductPage` owns static-host-compatible hash history, product scope, return destination, scroll and focus. The originating workspace remains mounted but hidden while `ProductPage` renders. `ProductCostEditor` submits fallback cost records through the existing pure cost operation and shared draft context; dated history remains in CostMaster. ProductPage displays selector results without introducing financial formulas.

Brand assets live in `public/brand/` and are referenced through Vite BASE_URL; original artwork stays in `logo/`. Workspace tokens own the warm/gold palette and chart sales/profit colors. Advertising recovery updates global dates plus the selected product scope together; product search discovery remains report-wide but navigation follows the explicit date selection (ADR-056).

`ChoiceGroup` is a presentation-only native radio group for small fixed option sets, with a unique React-generated group name. Consumers continue to submit existing filter specifications. Theme tokens govern Returns cards and source-order interaction states, preventing legacy dark component backgrounds from leaking into light mode (ADR-057).

ReportSearchField controls field-specific matching in the pure search selector. Search documents separate SKU aliases, configured identity aliases, titles and city text; core uses generic identity naming while the UI labels advertising identities as ASIN. Mode selection remains presentation state (ADR-058).

ContentSection uses IntersectionObserver to mount visible product sections near the viewport without disclosure controls. BrandEntrance is presentation-only: Web Animations API measures the responsive logo destination, reveals the workspace and records a per-tab session flag; reduced-motion and failure paths skip safely. Financial selectors and internal contribution identifiers remain unchanged by the Profit after ads display label (ADR-059).

`core/insights/focusAnalysis.ts` accepts generic product/return/ad/campaign evidence and produces deterministic ranked shares, cumulative totals and concentration groups. App maps existing financial/advertising selector outputs into that input. `FocusPriorities` displays results, manages visible analysis selection and opens source product/campaign evidence; React does not calculate financial values/shares. Work is limited to the active Dashboard.

`rankAdvertisingEfficiency` filters review candidates using generic spend/sales evidence and optional known product profit, then feeds flagged spend into the existing concentration selector. Full-group spend/sales percentages, ROAS and review reason are calculated in core. Unmatched source sales remain distinct from unavailable sales. UI displays the two denominators explicitly (ADR-061).


## Sale-period analysis and release status

`buildOrderCohort` in `core/analytics/orderLifecycle.ts` selects orders by original positive sale date and gathers their complete linked history from the active report. It returns available, pending, unmatched, and superseded evidence streams without modifying canonical events. No maturity deadline gates inclusion. Account-level activity uses the selected posting period.

`buildCohortFinancials` produces available totals, pending components, an estimate including pending activity, and order-level evidence using the shared dashboard and historical-cost engines. React only renders these results. An entire identical Deferred source row may be superseded by one Released counterpart; raw references and multiplicity must be preserved. Posted activity remains the source reconciliation view. See ADR-045.

PWA delivery (ADR-062): scripts/viteOffline.ts is a local build-only plugin that hashes finished assets and generates scoped sw.js. public/manifest.webmanifest and platform brand icons are relative-path safe for static subdirectory hosting. adapters/browser/pwa.tsx owns install/update/offline presentation and production-only worker registration. A local-only built-server fixture and separate Playwright config exercise nested hosting, cache persistence and update activation; test artifacts are isolated. @types/node is a development-only requirement for the Node build adapter.

Performance/reliability audit: indexed advertising grouping and product joins replace repeated full scans; core cohort financial summaries share indexed cost lookup and only include per-order details when requested. React.lazy splits large workspace screens. Main's sale-period order/pending semantics are integrated; OrderActivityContext carries optional source activity into inline audits without duplicating metric calculations.

## Browser PDF tools (ADR-064)

Tools is a report-independent workspace destination. `features/tools/ToolsPage` collects an ordered PDF batch, starts/cancels a job and displays downloadable results. `adapters/browser/labelCutter` loads self-hosted DejaVu fonts and starts a dedicated module worker, transferring input buffers rather than uploading them. Cancellation/navigation terminates the worker and releases its WASM memory. Download object URLs are revoked when replaced or unmounted.

`adapters/amazon-labels/` owns the source-specific invoice geometry, merged product/quantity matching, duplicate detection, label layout and packing list. It wraps the official typed `mupdf` WASM dependency (pinned 1.28.1); no PDF APIs or Amazon layout rules enter generic core analytics. The worker configures the bundled WASM URL before importing MuPDF. Vite targets ES2022 for top-level await and uses ES module workers. MuPDF is explicitly included in development dependency prebundling, preventing a first-use optimizer reload from clearing open pages on fresh checkouts/CI. PDF execution loads only when processing. The production shell precaches the small UI/worker chunks; the approximately 11.9 MB of WASM/font assets load and cache on first use, avoiding that download for analytics-only users. Once a successful run has loaded those assets, later jobs work offline. Download links share one URL-lifecycle hook; previews open in a browser tab without starting an embedded PDF viewer.

Rendering uses the original embedded images, clipped above/below the verified blank product gap, with no page screenshots, OCR, pixel resampling or JPEG recompression. Indexed color labels expand losslessly to 8-bit sRGB as in the Python extractor; monochrome labels retain their channels. Five-decimal placement scale rounding, A4 dimensions, DejaVu fonts, wrapping limits and packing-list measurements match the source tool. The browser PDF need not be byte-identical (compression, object IDs and metadata may differ). Private parity validation checks text, image digests and full-page rendered pixels at 72/203/300 DPI against the original Python implementation. All tracked fixtures are generated fictional PDFs.

MuPDF is AGPL-3.0-or-later with alternative commercial licensing from Artifex; its distribution/source obligations apply to releases using this dependency. DejaVu font notices ship in `public/fonts/LICENSE.txt`. No backend, external CDN or analytics accounting change is introduced.

## Retained local connection after rollback (2026-11-07)

The report-based frontend is restored from `34f5eac`. `server/local` serves the build over loopback with exact Host/Origin checks; `server/amazon/pilot.ts` and `permissions.ts` support existing credential acceptance and optional permission checks. Credential files stay private. Automatic API download endpoints and connected analytics modules have been removed. The local server does not feed business data into the restored frontend. Future backend/data architecture is undecided; no validation was executed during rollback.

## ADR 066 — Automatic record delivery into the unchanged report application (2026-11-07)

The owner explicitly authorizes automated initial history retrieval, incremental/new or changed records, older-date backfill, deterministic sorting, syncing with the browser closed and live updates without a page reload. Manual upload remains fallback and all existing business calculations/screens stay intact. This supersedes ADR-065's no-automatic-fetch boundary only; it does not reauthorize the removed connected dashboard/lifecycle architecture.

The existing input is Amazon Unified Transaction CSV. Amazon's Finances 2024-06-19 listTransactions provides programmatic financial activity, not an exact Unified CSV export nor a universal updated-since feed. The local source driver therefore fetches bounded posted-date windows and explicit order-reference history, preserves raw records and translates supported money into the existing Unified columns. Every accepted source amount must reconcile through the original normalizer; item and aggregate transaction trees are overlapping and never both added. Unknown labels/differences remain unclassified, with account-level residuals unallocated. Source identity/time breaks sorting ties; normalized event identities survive older backfill. Item quantity is emitted once per product item. Explicit complete deferred-release references supersede originals; ambiguous release activity stays reviewable. Unsupported currency/precision keeps the previous reading rather than fabricating values. Source location and actual shipping-method gaps are not guessed.

Built-in node:sqlite (no new package) is hidden behind server/local/sync/store.ts. It holds per-credential-fingerprint source records, changed old versions, rejected-source audit text, coverage, durable next tokens and requested ranges under private .local/activity-cache/. SQLite transactions commit records and pagination atomically; only terminal source pages mark complete coverage. Stale tokens/checkpoints restart safely using source IDs. Direct cached history is never repeatedly bootstrap-downloaded. A short recent overlap catches delayed/new events; idle older unresolved order references are checked every six hours. Arbitrary historical changes outside these revisits are not guaranteed by the API; financial activity may lag 48 hours.

The backend starts its coordinator with the existing local launcher, independently of browser tabs. It requires the computer and process running; no OS service or cloud storage is installed. Fixed India EU endpoints, loopback Host/Origin guards and explicit POST intent remain mandatory. The browser receives source data, never secrets/tokens. A different configured identity uses a separate cache and reading. History requests persist so they complete with the browser closed.

The browser restores the last automatic normalized import, polls source revision, normalizes changed readings in a worker, persists one logical reading per account, and replaces React dataset state without resetting dates/costs or reloading the document. Manual imports do not blindly merge with ID-bearing API data; they remain a separate selected fallback. Older custom dates queue uncovered intervals. Progress, source errors, history coverage and delivery limitations appear in a small status strip; existing analytics pages and formula engines remain unchanged. Advertising workbooks retain their existing upload flow because SP-API credentials do not establish Ads reporting access.

Regressions are authored for coverage gaps, partial pagination, durable restart, exact money, hierarchy conservation, source upserts/sorting, stable event IDs, release links, unknown values and fallback boundaries. Tests/builds/browser/mobile/live calls remain deferred by owner instruction. No live result parity or timing claim is made. Official source contract: https://developer-docs.amazon/sp-api/docs/finances-api-v2024-06-19-reference and https://github.com/amzn/selling-partner-api-models/blob/main/models/finances-api-model/finances_2024-06-19.json .

ADR-066 delivery refinement: the local cache maintains a source revision index. After the initial reading, the browser receives only changed records and merges them by transaction ID before normalizing the complete local view. A cache without a compatible source baseline receives one full local baseline; unchanged overlap reads do not publish a new data revision. No whole-history Amazon download or browser transfer occurs on every poll.

### ADR-066 correction — neutral zero item currencies (2026-11-07)

Owner reported automatic delivery stuck, then provided the money-currency conversion error. Read-only inspection of cached source shapes found empty item placeholders with currencyAmount zero and currencyCode null beneath valid INR zero-value transactions. No credential contents or transaction amounts were printed. The adapter had treated that neutral child exactly like unsupported nonzero money and rejected the entire reading. Permit currencyless zero only at child boundaries under an already validated INR transaction. Nonzero missing-currency values, unsupported numeric formats, explicit foreign currencies and currencyless root totals remain errors. Keep all raw cached records; no history re-download or analytics formula change is needed. Delivery errors now take priority in the status heading rather than leaving Connecting visible, and fetched empty ranges have their own status. Authored regressions cover neutral zero, nonzero missing currency and explicit foreign zeros; no tests/builds/live Amazon calls were run.

### Purchase-date order attribution (ADR-067)

The automatic delivery driver now joins cached Finance records to verified Orders purchase timestamps. `server/local/sync/orders.ts` discovers purchase windows and resolves missing dates; the existing SQLite store persists minimal order metadata and independent pagination/coverage. Metadata changes publish revisions for affected source IDs, so the existing browser worker updates saved results live. Known order histories are revisited after initial discovery even when earlier money is fully released, allowing later refunds/releases to update the original purchase period.

Canonical `orderPurchaseDate` is optional: absent preserves CSV first-sale inference, explicit null prevents an API posting-date fallback. `releaseState` makes API realized/pending boundaries explicit; `orderOriginRequired` prevents unidentified order rows becoming account-period sales. The generic cohort selects purchase dates and follows all linked cached dates; unrelated periods are excluded. Account expenses use posting dates. Source timestamps and money remain unchanged. Product-cost dating and cohort sales trends honor verified origin dates. API dashboard basis is fixed to purchase periods; manual CSV basis choices remain. See ADR-067 for pending, discovery, scope and validation limitations.

### Reference-file reconciliation (ADR-068)

Optional `scripts/compare-csv-api.mjs` runs the production CSV adapter, API adapter and cohort engine against a consistent read-only cache snapshot. It separates current verified-date totals, diagnostic CSV-origin totals, same-cutoff released comparisons and newer full-cycle/pending activity. It writes private evidence only under ignored `.local/reconciliation/`. `scripts/reconcile-local-history.mjs` requests/monitors only missing reference history through the guarded local backend; `scripts/repair-order-dates.ts` resumes a checkpoint and recovers supported saved date evidence without exposing credentials.

The date reader accepts actual S-prefixed order IDs and quarantines unsupported rows individually. Pagination continues for valid metadata; minimal source evidence is retained, failures are counted visibly and revalidated after parser updates. Order dates remain separate from financial raw source. Verified India fee-column options correct closing fees, FBA shipping chargeback, Easy Ship postage/delivery components and explicit postage reversals without changing core formulas. Automatic reading version 4 invalidates older financial categorizations.

### Fast local queries and calculation state (ADR-069)

`normalizeDataset` builds a first-header-wins row lookup and a per-call label cache. `indexOrderHistory` owns date-independent grouping/replacement resolution; `selectOrderCohort` applies the requested range without rebuilding history. App memoization reuses one index across current/previous ranges. Generic sourceIdentityResolved marks adapter-resolved identities; legacy CSV matching remains unchanged.

Automatic delivery batches revision application about every 15 seconds while polling status every three seconds. Fetch/worker/save phases retain the last saved reading, then replace it atomically. Network and worker deadlines prevent indefinite fetching/calculating states. Results ready and Background sync are separate UI states, with source gaps and newer queued revisions disclosed independently. The normalized reading remains the persisted cache; no redundant metric database is added.

### Seller-facing scope and product metadata (ADR-070)

Both calculation bases are declarative UI options for automatic and manual data. Core cohortExcludedRecords groups excluded transactions and assigns reasons; countFinancialRecords distinguishes records from normalized monetary components. Generic optional sourceTransactionId/descriptionIsProductTitle describe identity and display intent without marketplace assumptions. Compact controls and a native paginated dialog replace verbose scope panels; calculations stay outside React.

The optional Catalog reader enriches actual item titles with cached ASIN-specific summaries/images. catalog_items and indexed record_asins live in the existing private SQLite cache; image/title changes publish only affected source IDs. No source money is rewritten. Per-endpoint authorization/service errors are sanitized and Catalog denial does not stop Finance/Orders. Continuous fresh cached financial coverage acknowledges redundant initial history checks; incomplete or stale/gapped coverage still requires retrieval. See ADR-070 for live access limitations and owner-restored view policy.

### Purchase-period live recognition (ADR-071)

`CanonicalDataset.orders` carries minimal order metadata independently of canonical financial events. The local Orders reader/store publishes identity/status changes even before Finance supplies a transaction; the delivery adapter translates purchase timestamps to marketplace dates without synthesizing money. Cohort indexing unions known order identities with recorded financial histories. The app uses `ALL_RECORDED` recognition; deferred/released states are audit metadata, and all linked updates stay in the verified purchase period. Generic core aggregation remains independent of React and marketplace adapters. Order totals are displayed separately from financial product sales; unknown dates remain excluded for review, and settlement transfers remain outside operating profit.

### Quiet delivery updates (ADR-072)

`core/sync/sameContent.ts` provides deterministic JSON-content equality without marketplace dependencies. The local source store publishes revisions only for meaningful content differences, not JSON key ordering. The browser delivery adapter merges snapshots by source identity, compares order metadata separately and distinguishes changed content from a newer checkpoint. Unchanged checkpoints persist their revision without worker normalization, profile regeneration or React dataset replacement. Actual data changes and mapping migrations retain the existing complete calculation path. Dashboard skeleton state is separate from delivery phases: background processing keeps the completed view mounted; initial preparation and user filter transitions may show skeletons.

### Optional stateless hosted delivery (ADR-073)

Netlify's `amazon` function delegates to `server/relay/handler.ts`. It validates request origin/method/intent, credential/token lengths, fixed allowed operations, identifiers, dates and payload limits. Existing source readers accept an optional request-scoped access token; their default local behavior remains unchanged. The relay does not import a runtime database, create timers, write source records, or use a shared token cache. Tokens returned by the exchange belong to the caller's temporary browser session.

`src/adapters/amazon-hosted/` owns the session, browser IndexedDB transactions and explicit sync coordinator. Source pages and next tokens commit atomically; only terminal reads mark complete history. Source equality suppresses unchanged revisions, leases protect account-specific writers, and persisted operation cooldowns prevent Stop/Resume from resetting rate allowances. Known purchase dates and real Catalog metadata are joined to cached raw Finance records when assembling a snapshot. `useAutomaticReport` consumes the same delivery contract through a browser-local transport in hosted builds; its polling never makes Amazon/Netlify requests. Only the explicit connection/sync controls use the relay. Existing deterministic core analytics and the worker remain independent of this hosting choice.

Android live mode (ADR-081) is a user-started platform dataSync foreground service, alongside the scheduled fallback. It stages recent raw pages every ~150 seconds while the UI is away; the existing TypeScript engine ingests them on return. Staged bodies use lossless gzip with legacy read compatibility and a visible 1,024-page capacity stop. Native source-observation notifications have durable event IDs, a per-enable baseline, bounded optional metadata enrichment and private sampled product images. This layer never calculates money or confirms physical returns. Bridge 4 adds live controls and system-theme propagation. Android timing and the six-hour background service allowance apply.

UI responsiveness (ADR-082): retain unchanged coverage references, use first-match metadata indexes, and acknowledge identical-content revisions in memory without saving/replacing the full reading. Restart replays from the durable matching baseline; actual changes still persist normally.

Performance pass (ADR-083): a lazy browser worker owns large reading codecs and desktop workspace HTTP serialization. Native bridge chunk/atomic-commit contracts stay unchanged. Workspace GET can serve original persisted JSON bytes using asynchronous decompression/compression without building a full object graph on Node's request thread. Legacy UI modules with no callers are removed; calculations and private datasets are retained. Development dependency scanning excludes generated app copies by using only index.html as the entry point.

Android lifecycle repair (ADR-084): live enablement is durable across system stops; visible entry recovers the service and explicit Stop remains authoritative. Native background handoff invalidates the old UI writer lease and starts fetching; foreground retry ticks drain staged pages and renew their own bounded lease. Incremental order pages use updated-time filters while purchase coverage remains creation-time only. Source counts use SQL counts rather than full-account reads. Order confirmation alerts have separate event identities; unknown fulfillment stays unknown. Web renderer loss is recovered at most once in five minutes with a visible fallback and retained data. Bridge 5 is required.

## Unified automatic pipeline and preferences (ADR-085)

Android now schedules one bundled, headless WebView runtime using the same origin-scoped native bridge and TypeScript sync/parser/calculation modules as the visible app. It fetches into the private source store, merges by identity, computes a completed reading plus precomputed snapshot, and atomically uploads it. Source revision is checked at commit; UI document changes cannot revoke the engine's lease. An enabled live foreground service targets the configured 2–5 minute cadence; Android's scheduled fallback invokes the same runtime. The runtime has a bounded fetch/calculation budget and preserves checkpoints across interruptions. It cannot bypass OS stop, permissions, quota or network restrictions. Large reading uploads use temporary staging, and only abandoned transport staging is removed at the next engine start.

The desktop server uses a Node worker with a Vite-built private engine in `.local/engine/`, keeping normalization and reading persistence off the HTTP thread. Both device UIs consume completed readings through small status metadata, retaining the previous result while work continues. Only changed source content or calculation settings cause recalculation; settings/display changes reuse source data. Manual CSV fallback remains available. Pull-at-top and Alt+R request the same pipeline, and recovery rechecks history without clearing durable records. Routine Sync/live-enable buttons are removed.

Validated preferences live with costs/rules in versioned device settings. Presentation, snapshot periods/figures, default dates, tax display, estimate policy, notification types/sound and interval are runtime-controlled. Wi-Fi-only applies to Android Amazon requests. Gross and Amazon earnings use recorded financial activity, with pending/estimated values explicitly separate; profit remains distinct. Snapshot selection reuses the purchase-cohort engine, including later known changes while excluding unverified API purchase dates.

## Inventory integration — 2026-11-14
Inventory is optional, separate from the financial source/reading revision. The existing desktop worker and Android headless pipeline run a bounded inventory phase; the browser relay runs the same phase under its existing sync owner. Fixed read-only FBA Inventory and Listings Items endpoints use existing credential transports. Inventory errors/cooldowns do not invalidate financial readings. Full scans stage pages with optimistic workspace versions; incomplete scans retain the last completed canonical stock. Expired continuation tokens restart staging. All raw response fields are retained, including rejected pages.

Per-account inventory, inventory-config and inventory-alerts keys use desktop/Android SQLite or browser IndexedDB. Large native inventory values use the existing compressed chunk-upload path without reading-revision metadata. Small workspace version queries avoid full-payload polling. Source stock and user physical counts/settings use separate keys, avoiding UI/worker last-writer loss. Changed stock observations are reduced to latest daily samples, retained up to 90 days / 20,000 samples. Raw scans are bounded; oversize scans remain incomplete visibly.

Products hosts Performance and Inventory/Restock tabs. Core demand indexes covered completed purchase dates of orders now confirmed Shipped/Delivered, excluding pending/unshipped orders. This is explicitly an order-date velocity proxy, not true shipment-date history. Days with incomplete shipped item metadata are excluded, and coverage/stockout uncertainty remains visible. FBA/FBM/LISTING identities remain separate. Manual physical stock is a dated snapshot, never substituted from advertised listing quantity. Inbound offsets default off and require explicit arrival assumptions. Native low-stock notifications use retained status transitions; initial baseline/unchanged stock does not repeat alerts. No cloud data storage is introduced.

## Review requests — source implementation, not activated (2026-11-14)
Review state and replacement exclusions live independently of financial events. Generic core selects due candidates and maps one order control to Waiting / Send request / Request sent. Amazon adapters preserve IsReplacementOrder/ReplacedOrderId and delivery metadata; original/replacement chains become sticky exclusions without retaining buyer PII. Eligibility is queried from Solicitations HAL actions, never inferred from order age. Age/delivery only schedule checks. Missing replacement information blocks sends.

The shared automatic pipeline performs a bounded optional review phase. Automatic sending defaults off in account-scoped reviews-config. Each send rechecks metadata and eligibility, requires a recent order scan, then CAS-claims the order in reviews and persists a per-order review-attempt guard before POST. Android/local backends transition the tiny guard to dispatched before making the fixed POST, preventing replay after crashes/timeouts. Ambiguous outcomes remain uncertain and never automatically resend. Large review journals reuse retained compressed chunks; tiny attempt guards stay separately readable. Manual/automatic actions share the same journal. Seller Central requests are user-confirmed when API evidence cannot distinguish them from unavailable eligibility.

Settings hosts opt-in automation, bounded eligibility checks/search/statuses and an external-request confirmation. Order lists and drilldowns use a single control. Phone/desktop stores remain independent; no cross-device exactly-once guarantee or email-delivery/review-completion claim is made. Native bridge 9 gates new read/send capabilities. No live submissions, tests, builds or packaging were executed during implementation.

### Desktop recent-order updates (2026-11-15)
The desktop coordinator separates purchase-date history (`purchases`) from a priority last-updated stream (`recent-orders`) and older changed-order catch-up (`updated-orders`). Both update jobs reuse the allowlisted Orders reader with LastUpdatedAfter/Before, a two-minute cutoff and existing one-minute list allowance. A single resumable recent window, bounded to the latest hour with 15-minute overlap, runs at configured sync cadence; historical updates retain their own cursor. The SQLite order-page transaction saves source updates and pagination together; only completed recent pages advance recentOrdersThrough/lastOrdersScanAt, while only purchase-date jobs advance purchaseCoverage. Finance scheduling explicitly excludes all three order-job kinds. No source/schema deletion, shared cloud database or change to profit calculations. When purchase coverage has gaps, the coordinator gives historical pages time on the shared Orders list allowance and reads backfill in windows of up to 31 days. The Dashboard labels partial history and withholds the return rate until both source windows cover the selected period.

## Daily review scheduling — ADR-086
`core/review-requests/schedule.ts` validates HH:mm, applies deterministic IST clock boundaries and counts confirmed daily automatic submissions. Review settings retain a dailyTime (legacy default 14:53); the review workspace holds one durable daily target/remaining queue. The adapter checks real order eligibility and drains paced 30-second slices, skipping protected outcomes and respecting failed-check cooldowns. Runnable batches continue via Android's existing headless coordinator or the desktop calculation worker. Active native sync also notices the daily time on its normal 15-second scheduler tick; Android background restrictions still apply.

Bridge 10 adds reviews.notify. ReviewAlerts uses a dedicated Android channel, cumulative accepted counts and persisted deduplication; notification failures are retried independently of sending. Review Settings exposes the India-time picker, saved schedule, daily progress and notification-permission explanation. Manual sending does not wait for the automatic daily time. No financial event calculation is changed.


### SAFE-T refund watchlist

The watchlist stores order IDs, any SKU evidence supplied by a return inspection, claim status, and acknowledged transaction identities by seller connection. The desktop coordinator reuses its by-order Finance reader and shared allowance to revisit watched orders, with a minimum interval of 30 minutes per completed or rejected lookup. The frontend evaluates released product refund components in the full synced reading, regardless of dashboard dates. A matched debit produces an in-app alert. Seller Central remains the authority for eligibility and submission. Other clients evaluate refund evidence as their normal Finance sync delivers it.
