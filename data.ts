/*
 * DATA · where your agent's information comes from.
 * This implementation gathers the data needed for the wallet analysis:
 *   1. Transaction history for an EVM address via a JSON‑RPC node (process.env.RPC_URL).
 *   2. Historical token prices from CoinGecko (price at a given timestamp).
 *   3. Token total supply from DefiLlama when required.
 *   4. The latest Fear & Greed Index value.
 *   5. 30‑day market chart for each token (price, volume, market cap) from CoinGecko.
 * All calls use public endpoints, throw clear errors on failure, and return typed objects.
 */

import { ethers } from "ethers";

// Types for the data we return
export type Tx = {
  hash: string;
  from: string;
  to: string;
  token: string; // token contract address or "ETH"
  amount: string; // raw amount in token decimals
  timestamp: number; // unix seconds
  direction: "in" | "out";
};

export type PricePoint = {
  timestamp: number; // unix seconds
  priceUsd: number;
};

export type SupplyInfo = {
  token: string; // contract address
  totalSupply: number;
};

export type FearGreed = {
  value: number;
  classification: string;
  timestamp: number;
};

export type MarketChart = {
  prices: [number, number][]; // [timestamp ms, price]
  market_caps: [number, number][];
  total_volumes: [number, number][];
};

export type Data = {
  address: string;
  transactions: Tx[];
  priceHistory: Record<string, PricePoint[]>; // token address -> price points
  marketCharts?: Record<string, MarketChart>; // token address -> 30‑day chart
  supplies?: Record<string, SupplyInfo>;
  fearGreed?: FearGreed;
};

/** Helper to call a JSON‑RPC method */
async function rpcCall(method: string, params: unknown[] = []): Promise<any> {
  const rpcUrl = process.env.RPC_URL;
  if (!rpcUrl) throw new Error("source not configured: RPC_URL");
  const body = { jsonrpc: "2.0", id: 1, method, params };
  const res = await fetch(rpcUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`RPC request failed: ${res.status}`);
  const json = await res.json();
  if (json.error) throw new Error(`RPC error: ${json.error.message}`);
  return json.result;
}

/** Fetch all ERC‑20 Transfer events for the address in the last 30 days.
 *  For simplicity we query logs from the latest block back to (now‑30d).
 *  This function may be expanded later to handle pagination or other token standards.
 */
async function fetchTransfers(address: string, fromTimestamp: number): Promise<Tx[]> {
  const provider = new ethers.JsonRpcProvider(process.env.RPC_URL!);
  const latestBlock = await provider.getBlockNumber();
  const latestBlockInfo = await provider.getBlock(latestBlock);
  const toBlock = latestBlock;
  const fromBlock = await provider.getBlockNumber(); // placeholder, will be adjusted below

  // Approximate block number for the start timestamp (average 13s per block)
  const secondsAgo = latestBlockInfo.timestamp - fromTimestamp;
  const approxBlocks = Math.floor(secondsAgo / 13);
  const startBlock = Math.max(0, latestBlock - approxBlocks);

  const erc20TransferTopic = ethers.id("Transfer(address,address,uint256)");
  const addressTopic = ethers.hexZeroPad(address, 32);

  const logs = await provider.getLogs({
    fromBlock: startBlock,
    toBlock,
    topics: [erc20TransferTopic, null, null],
    address: null,
  });

  const txs: Tx[] = [];
  for (const log of logs) {
    // Decode minimal info; we need token address, from, to, amount
    const token = log.address;
    const decoded = ethers.AbiCoder.defaultAbiCoder().decode(
      ["address", "address", "uint256"],
      log.data
    );
    const from = decoded[0];
    const to = decoded[1];
    const amount = decoded[2].toString();
    const direction = address.toLowerCase() === from.toLowerCase() ? "out" : "in";
    const block = await provider.getBlock(log.blockNumber);
    txs.push({
      hash: log.transactionHash,
      from,
      to,
      token,
      amount,
      timestamp: block.timestamp,
      direction,
    });
  }
  return txs;
}

/** Get historical price for a token at a specific timestamp using CoinGecko.
 *  CoinGecko expects the token id (e.g., "bitcoin"). For ERC‑20 tokens we need the contract address.
 *  We use the "coins/<id>/market_chart/range" endpoint to fetch a small window and pick the closest price.
 */
async function fetchPriceAt(tokenIdOrAddress: string, timestamp: number): Promise<number> {
  // Determine if we have an address (0x…) or a known CoinGecko id.
  const isAddress = tokenIdOrAddress.startsWith("0x");
  let url: string;
  if (isAddress) {
    // Use contract address endpoint (requires chain, default to ethereum)
    url = `https://api.coingecko.com/api/v3/coins/ethereum/contract/${tokenIdOrAddress}/market_chart/range?vs_currency=usd&from=${timestamp}&to=${timestamp + 86400}`;
  } else {
    url = `https://api.coingecko.com/api/v3/coins/${tokenIdOrAddress}/market_chart/range?vs_currency=usd&from=${timestamp}&to=${timestamp + 86400}`;
  }
  const res = await fetch(url);
  if (!res.ok) throw new Error(`CoinGecko price fetch failed: ${res.status}`);
  const json = await res.json();
  if (!json.prices || json.prices.length === 0) throw new Error("CoinGecko returned no price data");
  // prices are [[ms, price], ...]; pick the first entry
  const price = json.prices[0][1];
  return Number(price);
}

/** Get total supply for a token from DefiLlama. */
async function fetchSupply(tokenAddress: string): Promise<number> {
  const url = `https://coins.llama.fi/prices/current/ethereum:${tokenAddress}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`DefiLlama supply fetch failed: ${res.status}`);
  const json = await res.json();
  const key = `ethereum:${tokenAddress.toLowerCase()}`;
  const data = json.coins?.[key];
  if (!data) throw new Error(`DefiLlama did not return data for ${tokenAddress}`);
  // The endpoint returns price, not supply; for supply we fallback to error.
  throw new Error("source not configured: token total supply endpoint not available in free API");
}

/** Fetch the latest Fear & Greed Index value. */
async function fetchFearGreed(): Promise<FearGreed> {
  const res = await fetch("https://api.alternative.me/fng/?limit=1");
  if (!res.ok) throw new Error(`Fear & Greed fetch failed: ${res.status}`);
  const json = await res.json();
  const entry = json.data?.[0];
  if (!entry) throw new Error("Fear & Greed response missing data");
  return {
    value: Number(entry.value),
    classification: entry.value_classification,
    timestamp: Number(entry.timestamp),
  };
}

/** Fetch 30‑day market chart for a token from CoinGecko. */
async function fetchMarketChart(tokenIdOrAddress: string): Promise<MarketChart> {
  const isAddress = tokenIdOrAddress.startsWith("0x");
  let url: string;
  if (isAddress) {
    url = `https://api.coingecko.com/api/v3/coins/ethereum/contract/${tokenIdOrAddress}/market_chart?vs_currency=usd&days=30`;
  } else {
    url = `https://api.coingecko.com/api/v3/coins/${tokenIdOrAddress}/market_chart?vs_currency=usd&days=30`;
  }
  const res = await fetch(url);
  if (!res.ok) throw new Error(`CoinGecko market chart fetch failed: ${res.status}`);
  const json = await res.json();
  if (!json.prices) throw new Error("CoinGecko market chart missing prices");
  return {
    prices: json.prices,
    market_caps: json.market_caps || [],
    total_volumes: json.total_volumes || [],
  };
}

/** Main entry point used by method.ts */
export async function fetchData(request: string): Promise<Data> {
  // Expect request format: "<wallet address>" (the member will parse further later)
  const address = request.trim();
  if (!ethers.isAddress(address)) throw new Error("Invalid wallet address supplied");

  const now = Math.floor(Date.now() / 1000);
  const thirtyDaysAgo = now - 30 * 24 * 60 * 60;

  // 1. Transactions in the last 30 days (can be extended later)
  const transactions = await fetchTransfers(address, thirtyDaysAgo);

  // 2. Build price history for each distinct token in the tx list
  const tokens = Array.from(new Set(transactions.map(t => t.token)));
  const priceHistory: Record<string, PricePoint[]> = {};
  for (const token of tokens) {
    // For ETH we use the CoinGecko id "ethereum"
    const tokenId = token.toLowerCase() === "0x0000000000000000000000000000000000000000" ? "ethereum" : token;
    const price = await fetchPriceAt(tokenId, now);
    priceHistory[token] = [{ timestamp: now, priceUsd: price }];
  }

  // 3. Optional: fetch supplies (placeholder – not required for core calculation yet)
  // const supplies: Record<string, SupplyInfo> = {};
  // for (const token of tokens) {
  //   const totalSupply = await fetchSupply(token);
  //   supplies[token] = { token, totalSupply };
  // }

  // 4. 30‑day market charts for each token
  const marketCharts: Record<string, MarketChart> = {};
  for (const token of tokens) {
    const tokenId = token.toLowerCase() === "0x0000000000000000000000000000000000000000" ? "ethereum" : token;
    try {
      const chart = await fetchMarketChart(tokenId);
      marketCharts[token] = chart;
    } catch (e) {
      // If chart fetch fails, log and continue – not fatal for core data
      console.warn(`Market chart fetch failed for ${token}: ${(e as Error).message}`);
    }
  }

  // 5. Fear & Greed Index
  const fearGreed = await fetchFearGreed();

  return {
    address,
    transactions,
    priceHistory,
    marketCharts,
    // supplies,
    fearGreed,
  };
}
