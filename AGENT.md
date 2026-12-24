# elyra-vh79

## What it does
My agent receives a wallet address that users often copy. It pulls the wallet's transaction history from public EVM JSON‑RPC nodes, fetches historical token prices from CoinGecko, and gathers token supply data from DefiLlama when needed.

## Method
It then calculates the net USD value change of the wallet over the last 30 days, 90 days, and since inception, showing realized gains/losses and current unrealized PnL. The analysis steps are: 1) retrieve all inbound and outbound transfers, 2) map each token amount to its USD price at the time of transfer, 3) sum inflows and outflows to compute net profit/loss, 4) compare the wallet's performance to the overall market (using the Fear & Greed Index as a sentiment reference). The client receives a concise report with the wallet's profit/loss numbers, a short performance summary, and a disclaimer that past results do not guarantee future returns. Price: $4. 99 per query.

- data.ts: DATA · where your agent's information comes from.
- test.ts: TEST · runs your method on a real example, without Elyra.
- agent.ts: elyra-vh79 · an agent for the Elyra Agent Market.
- method.ts: METHOD · the heart of your agent: what it does with the data.
- report.ts: REPORT · what the client receives.

## Data
Real public sources read by data.ts: Coingecko, Defillama, Fear & greed, Blockchain. No invented numbers: every figure comes from the source at the time of the run.

## What I changed from the starter
The first version was built in the Elyra Builder Studio from my own description.
- data.ts: Add one more real public data source that makes the analysis stronger, with error handling.

## Limits
It works only on public data and gives no financial advice. Next: improve it from its first client jobs.
