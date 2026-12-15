# Aethra Scout · Solana pool investigations

[Open live scanner](https://aethra-scout-production.up.railway.app/#scanner) · [Inspect the agent](https://aethra-scout-production.up.railway.app/#agent) · [Play the simulated investigation](https://aethra-scout-production.up.railway.app/#walkthrough)

A drop in reported USD liquidity can mean several things. Did tokens leave the pool, did their price change, or did two sources update at different times? Scout combines market observations with finalized Solana account readings and shows which conclusions still need evidence.

This repository contains the source for the public, read-only V4.2 application built for the December 2026 Long Tail hackathon. The [hosted branch](https://github.com/Ah0773/aethra-scout/tree/hosted) contains the 32 files used for deployment. The main branch adds this guide, a blank environment example two screenshots and a Git ignore file for local credentials. There is no wallet connection, trading, signing or transaction submission.

## Try it in two minutes

1. Open **Scanner** and select a new pool. Check the source, scan time, liquidity, volume and mint authorities. An unknown field means evidence is missing.
2. Open **Agent** to see how Scout ranks observations and suggests the next check. A first reading may have no comparable prior sample. A flag alone cannot establish fraud or a withdrawal.
3. Open **Reports** to inspect the source and finalized slot, then export a brief. A refresh inside 15 minutes normally returns the same timestamp.
4. Use **Walkthrough** to step through a fictional investigation from discovery to evidence. **Replay** explains which account movements fall inside a scan interval. Simulations are labelled and kept separate from live readings.

## How CoinGecko API is used

Scout uses the market feed to discover pools, identify token pairs and exchanges, and calculate liquidity, turnover and changes. Pool addresses and mint addresses link these observations to the on-chain checks. Tickers alone are ambiguous.

- With a dedicated CoinGecko Demo credential the server reads [CoinGecko Onchain new pools](https://docs.coingecko.com/demo/reference/latest-pools-network) at `/api/v3/onchain/networks/solana/new_pools`. It sends the credential in a server-side header.
- The public deployment defaults to the [GeckoTerminal by CoinGecko public API](https://api.geckoterminal.com/docs/index.html) at `/api/v2/networks/solana/new_pools`. Visitors need no API key. The live view names the provider. Both feeds use the first page with base token, quote token and exchange metadata.
- [Market adapter](lib/market.mjs) · [Refresh and cache policy](lib/hosted-snapshot.mjs) · [Data by CoinGecko API](https://www.coingecko.com/en/api) · [GeckoTerminal](https://www.geckoterminal.com/)

## How Solana is used

Scout requests [getMultipleAccounts](https://solana.com/docs/rpc/http/getmultipleaccounts) with finalized commitment. It checks base mints for mint and freeze authority, inspects supported extensions and reads eligible Pump bonding curves. The report carries the RPC slot when available. Scout compares SOL amounts only when there are usable observations on both sides. If RPC fails, the UI identifies unavailable checks.

The shared service is snapshot-based. It does not run private transaction investigations, retain visitor watchlists on the server or accept arbitrary upstream requests. Reports stay in the tab. Stars are local to the browser.

## Setup

Use Node.js 24 or the included Dockerfile. No package installation, database or wallet is needed.

### Railway

1. Deploy the [hosted branch](https://github.com/Ah0773/aethra-scout/tree/hosted) as one Docker service. The image runs `node hosted.mjs` as the non-root Node user.
2. Generate a public HTTPS domain, then redeploy so the app reads `RAILWAY_PUBLIC_DOMAIN`. Railway provides `PORT`. For a different host set `SCOUT_PUBLIC_HOST` to the exact hostname without scheme, port or path.
3. The Docker image enables GeckoTerminal. To select CoinGecko Demo instead, add a dedicated `SCOUT_HOSTED_DEMO_KEY` in service variables and redeploy. Keep it out of Git, Docker build arguments and client code. Supplying an invalid key will not switch providers.
4. Verify `/healthz` and open the HTTPS homepage. Check the data source, pool count, time and slot in Reports. Health alone only confirms the process is running.

### Local verification

Copy [.env.example](.env.example) to an untracked file **outside the repository** and supply its path to Node. The following example uses the parent directory.

```sh
node --env-file=../scout-local.env hosted.mjs
```

In another terminal, use the following checks on the same computer. On Windows PowerShell use `curl.exe` in place of `curl`.

```sh
curl http://127.0.0.1:8080/healthz
curl -H "Host: scout.example.com" -H "X-Forwarded-Proto: https" http://127.0.0.1:8080/api/status
curl -H "Host: scout.example.com" -H "X-Forwarded-Proto: https" http://127.0.0.1:8080/api/snapshot
```

The example uses a reserved hostname to simulate the HTTPS edge in these local requests. For browser access use the live link or a trusted HTTPS reverse proxy that sets Host and X-Forwarded-Proto. The server listens on all interfaces. Keep direct access to its port private.

## Refresh limits

The first market visitor requests a snapshot. Concurrent visitors share a single refresh, with a 15-minute cache, a five-minute retry delay on failure and a rolling limit of 96 attempts per process per 24 hours. Each attempt uses one market request and at most one Solana account batch. A failed refresh can show an older reading for less than one hour with its original timestamp. When live data is unavailable, the example remains explicitly fictional.

## Screenshots

These V4.1 development screenshots show fictional cases from the project. Open the live V4.2 scanner above for current market data.

![Agent queue highlighting a simulated 43 percent drop in ORBIT pool liquidity](docs/screens/agent.png)

![Replay of a fictional sale showing one excluded event before the first scan](docs/screens/replay.png)
