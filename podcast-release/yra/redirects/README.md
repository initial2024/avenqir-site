# YRA web redirects: source and read-only verification

These are two separate Apache 2.4+ **merge fragments**, not complete .htaccess files. They apply only to a GET or HEAD request whose raw path is exactly the root for the named source. They produce a temporary 302 to the exact destination root, without sending the original query to the destination.

| Source | Destination | Fragment |
| --- | --- | --- |
| typical.kk5.uk | https://claua.de/ | typical.kk5.uk.conf |
| noviq.wwxx.uk | https://yra.typical.kk5.uk/ | noviq.wwxx.uk.conf |

The **YRA redirect verification** GitHub workflow defaults to offline digest and fixture tests. Select **public-check** to probe public HTTP and HTTPS with no credentials. It does not follow redirects, read response bodies, use production secrets, or change hosting or DNS. Output contains fixed status labels only. It requires the exact HTTPS Location for GET, GET with a test query, and HEAD; on HTTP it also permits a redirect to the same source's HTTPS root, which is tested separately. The ACME and non-root probes catch redirects to the requested destinations, not all possible changes to those paths. A passing route is not evidence that its destination is healthy; verify the YRA page via the separate AVE / YRA podcast workflow.

## Prerequisites for later installation

1. Confirm the current host or edge service for each **source**, the actual document root if applicable, and a valid certificate for the exact source hostname. Do not infer any of these from another site's IP, DNS alone, or the fact that the shared AVE account can list YRA.
2. In the existing host's authenticated dashboard, inspect the selected source's routing before changing anything. If the source is hosted on Apache, confirm [per-directory mod_rewrite](https://httpd.apache.org/docs/2.4/rewrite/htaccess.html) and permitted FileInfo overrides. Retain existing rules and privately back them up. Merge only the matching fragment ahead of broad catch-alls; never replace an existing .htaccess with a fragment. Roll back just that change if the public check fails.
3. If authorized later, add a host inspection only for exact documented roots, gated on the existing owner/main/manual production workflow. It should compare immediate MLSD and LIST -a names/types in memory and emit only fixed presence flags. No recursive listing, downloads, cookie transfer, write-capable commands, or bare-server-root checks. There is no authenticated or write workflow here.
4. Where a provider offers an equivalent redirect feature, verify it can match the exact source and only GET/HEAD on the root, drop the original query, and reply with HTTP 302. Leave nameservers, mail MX/TXT, YRA subdomains, ACME and existing nonroot traffic unchanged. Do not switch DNS providers or use same-owner CNAME records where mail records already exist.
