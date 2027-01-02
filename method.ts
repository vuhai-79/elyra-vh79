import {
  ADDRESS,
  fetchData,
  rpc,
  type Rpc,
} from "./data.js";

import { render } from "./report.js";

export function parseRequest(request: string) {
  const parts = request.trim().split(/\s+/);
  const [wallet, token, n = "64"] = parts;

  const blocks = Number(n);

  if (
    parts.length < 2 ||
    parts.length > 3 ||
    !ADDRESS.test(wallet) ||
    !ADDRESS.test(token) ||
    !/^\d+$/.test(n) ||
    !Number.isInteger(blocks) ||
    blocks < 1 ||
    blocks > 128
  ) {
    throw new Error(
      "Use: <wallet> <ERC20 contract> [1-128 blocks]"
    );
  }

  return { wallet, token, blocks };
}

export function formatAmount(
  value: bigint,
  decimals: number
): string {
  const negative = value < 0n;

  const digits = (negative ? -value : value)
    .toString()
    .padStart(decimals + 1, "0");

  const result =
    decimals === 0
      ? digits
      : digits.slice(0, -decimals) +
        "." +
        digits.slice(-decimals);

  return (negative ? "-" : "") + result;
}

export async function run(
  request: string,
  call: Rpc = rpc
): Promise<string> {
  const { wallet, token, blocks } =
    parseRequest(request);

  const d = await fetchData(
    wallet,
    token,
    blocks,
    call
  );

  const fmt = (v: bigint) =>
    formatAmount(v, d.decimals);

  return render({
    title: "Ethereum token transfer flow",

    points: [
      "Wallet: " + d.wallet,
      "Token contract: " + d.token,
      "Finalized block range: " + d.start + "–" + d.end,
      "Token decimals: " + d.decimals,
      "Distinct transfer events: " + d.count,
      "Incoming: " + fmt(d.incoming),
      "Outgoing: " + fmt(d.outgoing),
      "Self-transferred: " + fmt(d.self),
      "Net transfer flow: " +
        fmt(d.incoming - d.outgoing),
      "This is token movement, not investment PnL or current balance.",
    ],

    evidence: [
      "Ethereum mainnet JSON-RPC; wallet-filtered Transfer events.",
      "Self-transfers counted once and excluded from net flow.",
      "Only the selected contract and stated block range are covered.",
      "No native ETH, NFT transfers, USD valuation or cost basis.",
    ],
  });
}
