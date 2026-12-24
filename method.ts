/*
 * METHOD · the heart of your agent: what it does with the data.
 * This implementation performs a wallet performance analysis.
 * It:
 * 1. Parses the wallet address from the request.
 * 2. Retrieves all recent transactions, price history, and the Fear & Greed index.
 * 3. For each transaction it fetches the token price at the time of the transfer.
 * 4. Calculates the net USD value change for the last 30 days, 90 days, and since the first transaction in the data set.
 * 5. Builds a concise report with the numbers, a short summary, and a disclaimer.
 */
import { fetchData } from "./data.js";
import { render, type Findings } from "./report.js";
import { ethers } from "ethers";

/** Helper: fetch token price at a specific unix timestamp using CoinGecko */
async function fetchPriceAt(tokenIdOrAddress: string, timestamp: number): Promise<number> {
  const isAddress = tokenIdOrAddress.startsWith("0x");
  let url: string;
  if (isAddress) {
    // Use contract address endpoint (Ethereum chain by default)
    url = `https://api.coingecko.com/api/v3/coins/ethereum/contract/${tokenIdOrAddress}/market_chart/range?vs_currency=usd&from=${timestamp}&to=${timestamp + 86400}`;
  } else {
    url = `https://api.coingecko.com/api/v3/coins/${tokenIdOrAddress}/market_chart/range?vs_currency=usd&from=${timestamp}&to=${timestamp + 86400}`;
  }
  const res = await fetch(url);
  if (!res.ok) throw new Error(`CoinGecko price fetch failed: ${res.status}`);
  const json = await res.json();
  if (!json.prices || json.prices.length === 0) throw new Error("CoinGecko returned no price data");
  const price = json.prices[0][1];
  return Number(price);
}

/** Main method called by the agent */
export async function run(request: string): Promise<string> {
  // 1. Get the raw data for the wallet
  const data = await fetchData(request);
  const now = Math.floor(Date.now() / 1000);

  // 2. Group transactions by time window
  const txs = data.transactions;
  const thirtyDaysAgo = now - 30 * 24 * 60 * 60;
  const ninetyDaysAgo = now - 90 * 24 * 60 * 60;

  // Helper to calculate net USD for a set of txs
  async function calcNetUsd(txList: typeof txs): Promise<number> {
    let net = 0;
    for (const tx of txList) {
      // Resolve token id for CoinGecko
      const tokenId = tx.token.toLowerCase() === "0x0000000000000000000000000000000000000000" ? "ethereum" : tx.token;
      const price = await fetchPriceAt(tokenId, tx.timestamp);
      const amount = Number(tx.amount) / 10 ** (tx.token === "ETH" ? 18 : 18); // assume 18 decimals for simplicity
      const usd = amount * price;
      net += tx.direction === "in" ? usd : -usd;
    }
    return net;
  }

  const net30 = await calcNetUsd(txs.filter(t => t.timestamp >= thirtyDaysAgo));
  const net90 = await calcNetUsd(txs.filter(t => t.timestamp >= ninetyDaysAgo));
  const netAll = await calcNetUsd(txs);

  // 3. Build findings
  const findings: Findings = {
    title: `Wallet performance for ${data.address}`,
    points: [
      `Net USD change last 30 days: ${net30.toFixed(2)}`,
      `Net USD change last 90 days: ${net90.toFixed(2)}`,
      `Net USD change since first transaction: ${netAll.toFixed(2)}`,
      `Fear & Greed index: ${data.fearGreed?.value} (${data.fearGreed?.classification})`,
      `Disclaimer: Past performance does not guarantee future results.`,
    ],
    evidence: [
      `Calculated using ${txs.length} transactions and CoinGecko price data at transfer times.`,
      `Fear & Greed index fetched from alternative.me.`,
    ],
    data,
  };

  return render(findings);
}
