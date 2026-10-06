# Request: allow Vercel server traffic to `weavers-api.taghyeer.ai`

## Problem

The storefront (`https://weaversshop.vercel.app`) is down: every page returns **500**.

The pages load their data on the server. The Vercel servers call our API, for example:

```
GET https://weavers-api.taghyeer.ai/api/v1/ecommerce-svc/user-app/settings
GET https://weavers-api.taghyeer.ai/api/v1/ecommerce-svc/user-app/products/feature-categories
```

These calls get **`403 Forbidden`** back, and the page fails.

The same requests return `200` from our local machines, where the site works normally.

## Cause

`weavers-api.taghyeer.ai` is **proxied through Cloudflare**:

- It resolves to Cloudflare IPs: `104.21.38.72` and `172.67.219.215`.
- Its responses carry `Server: cloudflare` and a `CF-RAY` header.

The 403 body isn't JSON from our API, so the request is most likely being stopped by Cloudflare's bot or security protection before it reaches the backend.

Vercel's servers run in AWS data centers (region `iad1`, Washington D.C., USA), and Cloudflare often blocks that kind of datacenter traffic. Requests from office or home IPs are allowed through, which is why local testing works.

**This isn't a CORS issue.** The calls are server-to-server, and CORS only applies to browsers.

## What we need (any one of these)

1. **Set the DNS record to DNS only.** In Cloudflare → DNS, switch the `weavers-api` record from **Proxied** (orange cloud) to **DNS only** (grey cloud). This is the simplest fix.

2. **Keep the proxy, but allow the traffic:**
   - Check **Security → Events** for `weavers-api.taghyeer.ai` to see which feature is blocking the requests.
   - If it's **Bot Fight Mode**, turn it off under Security → Bots. It can't be bypassed per hostname on the free plan.
   - Otherwise, add a **WAF custom rule** under Security → WAF → Custom rules:
     - Expression: `http.host eq "weavers-api.taghyeer.ai" and starts_with(http.request.uri.path, "/api/")`
     - Action: **Skip** all remaining custom rules, managed rules, rate limiting and Super Bot Fight Mode.
   - If **Security Level** is set to *I'm Under Attack*, lower it for this hostname.

3. **If the 403 comes from the backend itself** (IP allowlist, geo-block or rate limiter): allow requests from Vercel. They have no fixed IP, so the allow can't be based on IP address.

## If you prefer not to open the API broadly

We can have the frontend send a secret header on every server-side request, for example `X-Internal-Key: <shared secret>`. The Cloudflare skip rule can then match only that header:

```
http.host eq "weavers-api.taghyeer.ai" and http.request.headers["x-internal-key"][0] eq "<shared secret>"
```

Let us know if you want to go this way and we'll add the header.

## How to verify

Once the change is in place, `https://weaversshop.vercel.app` should load. The frontend needs no redeploy.
