# Conditional Web queue requests

The Web room proxy computes a content hash for the validated queue response. On later requests the client sends the tag held in memory and accepts a 304 without downloading the queue again. The proxy always retrieves and authorizes the upstream response before comparing tags. Responses remain non-cacheable by shared caches.

The hash includes the current queue item and processed-media URLs as well as the queue revision. Those values can change without a queue revision change. This saves bandwidth between the Web client and proxy while retaining the existing API authorization and database work.

Web typechecking passed. Browser, proxy and live permission-revocation behavior remain unverified.
