# Media library storage cost model

Last reviewed: 2026-12-03. Currency: USD, before taxes. These are published list-price estimates, not a quote or a service commitment.

## Scope and assumptions

- The proposed media library limit is 10 GiB per account, counting original files, HLS output, subtitles, thumbnails, and in-progress reservations together.
- The model assumes one shared object-storage account and applies the provider's free allowance once, not once per user.
- A GiB is converted to 1.073741824 decimal GB. Provider billing units and rounding may differ; treat the results as estimates.
- The occupancy scenarios assume users hold that percentage of their full 10 GiB allowance for a full billing month. They do not model upload/deletion timing.
- Storage totals include derived files inside the same quota. Redundant replicas, backups, and temporary transcode copies are excluded.

This is only an object-storage comparison. The project has no deployed services or measured usage, so there is still no reliable full monthly deployment estimate. Open-source software does not make its hosting free. Local development uses the planned PostgreSQL and Redis containers and does not require paid services once Docker is available.

## Storage-only scenarios

Cloudflare R2 Standard is modeled at $0.015 per GB-month after a shared 10 GB-month free allowance. Backblaze B2 is modeled at $6.95 per TB-month, using 1 TB = 1,000 GB, after its shared first 10 GB free allowance. The Backblaze figures use its published U.S. West starting rate; regional differences may apply.

| Accounts | Quota occupancy | Stored data | R2 Standard / month | B2 / month, approximate |
| ---: | ---: | ---: | ---: | ---: |
| 100 | 10% | 100 GiB (107 GB) | $1.46 | $0.68 |
| 100 | 100% | 1,000 GiB (1,074 GB) | $15.96 | $7.39 |
| 1,000 | 10% | 1,000 GiB (1,074 GB) | $15.96 | $7.39 |
| 1,000 | 100% | 10,000 GiB (10,737 GB) | $160.91 | $74.56 |
| 10,000 | 10% | 10,000 GiB (10,737 GB) | $160.91 | $74.56 |
| 10,000 | 100% | 100,000 GiB (107,374 GB) | $1,610.46 | $746.18 |

Formula for R2: `max(0, stored decimal GB - 10) × $0.015`. Formula for B2: `max(0, stored decimal GB - 10) × $6.95 / 1,000`. R2 bills storage by daily average GB-month and rounds billable units, so actual invoices can differ slightly.

## Requests and delivery

- R2 Standard lists $4.50 per million Class A operations and $0.36 per million Class B operations, with monthly allowances of 1 million and 10 million respectively. Multipart create, part upload, and completion count as Class A; object reads count as Class B. Deleting objects and aborting multipart uploads are listed as free operations.
- For scale only, a 2 GiB upload divided into 64 parts of 32 MiB requires about 66 Class A operations (create + parts + complete), excluding retries, metadata reads, and list operations. Fifteen thousand such uploads would use about 990,000 Class A requests before those extras.
- R2 lists Internet egress as free. B2 includes free egress up to 3× average monthly stored data; its pricing page lists $0.01/GB for overage unless the traffic qualifies for a listed CDN or compute partner arrangement. This makes B2 cheaper for storage alone, while repeated video playback can make the egress terms decisive.
- B2 lists free transactions for its standard service pricing, subject to its API-pricing terms. R2's request allowances and rates should be included in budget alerts even though the modeled read/write examples are small at this stage.

## Provisional direction and remaining gate

R2 Standard is the provisional candidate for a stream-heavy library because Internet egress has no charge and the S3 API exposes multipart operations. B2 remains a lower storage-cost alternative when measured monthly egress stays within its allowance. This is not a final provider selection or a promise that the library will be free to operate.

Before implementation, prototype and verify browser-origin uploads with per-part authorization, resumability, CORS, checksum verification, and server-owned completion/abort. R2's upload guide documents the S3 multipart create/part/complete flow and per-part ETags; its presigned-URL guide allows GET/HEAD/PUT/DELETE and says URLs are bearer tokens, while HTML form POST uploads are unsupported. This suggests a flow where the API creates and completes multipart uploads and signs narrowly scoped `UploadPart` PUTs, but Cloudflare's examples do not demonstrate that exact browser flow, so it remains a prototype gate. Browser CORS must allow only the app origins and required methods/headers, and expose ETags if the client reads them. Presigned URLs work on the R2 S3 API hostname and not custom domains. Also verify private, time-limited HLS manifest/variant/segment access without public buckets or exposed bucket credentials; an authenticated Worker/API path must authorize each object and preserve byte-range playback. No private-playback pattern has been selected.

The figures above exclude FFmpeg CPU time, worker memory and temporary disk, API and PostgreSQL hosting, queue infrastructure, logs, monitoring, backups, LiveKit/TURN traffic, email, support, taxes, and engineering/operations time. Estimate these separately with realistic sample files, rendition targets, playback hours, concurrent users, region/latency, and a chosen always-on worker deployment before committing to account limits or rollout.

A small two-person deployment estimate must also include an always-reachable API, PostgreSQL backups, Redis if required, domain/TLS, monitoring, and mail delivery. Video egress and TURN relay can dominate the monthly cost; transcoding and isolated-browser workers add compute costs. Do not promise unlimited free storage or streaming. Before deployment, measure room-size limits, upload/storage quotas, processing concurrency, worker idle shutdown, media bandwidth, and cleanup. Record provider, region, pricing date, expected traffic, storage and media assumptions, free-tier limits, and any self-hosted alternative. No full deployment estimate or free-hosting capacity has been verified.

## Official pricing and technical references

- [Cloudflare R2 pricing](https://developers.cloudflare.com/r2/pricing/) (checked 2026-12-03; page lists Standard storage, operations, free allowances, egress, and billing units).
- [Cloudflare R2 upload methods](https://developers.cloudflare.com/r2/objects/upload-objects/) (checked 2026-12-03; page documents multipart size/resume behavior and S3 API uploads).
- [Cloudflare R2 presigned URLs](https://developers.cloudflare.com/r2/api/s3/presigned-urls/) (checked 2026-12-03; temporary object access, supported operations, bearer-token and CORS considerations).
- [Cloudflare R2 CORS](https://developers.cloudflare.com/r2/buckets/cors/) (checked 2026-12-03; browser origins, methods, allowed headers, and optional ETag exposure).
- [Cloudflare R2 from Workers](https://developers.cloudflare.com/r2/api/workers/workers-api-usage/) (checked 2026-12-03; bucket bindings require application authorization and show ranged reads).
- [Backblaze B2 pricing](https://www.backblaze.com/cloud-storage/pricing) (checked 2026-12-03; page lists starting storage price, free storage/egress and overage; published starting rate notes U.S. West).
- [Backblaze B2 S3-compatible API](https://www.backblaze.com/docs/cloud-storage-call-the-s3-compatible-api) (documents supported multipart operations and regional HTTPS endpoints).
