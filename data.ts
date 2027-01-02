export type Rpc = (
  method: string,
  params: unknown[]
) => Promise<unknown>;

export const TRANSFER =
  "0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef";

export const ADDRESS = /^0x[0-9a-f]{40}$/i;
const WORD = /^0x[0-9a-f]{64}$/i;

const topic = (a: string) =>
  "0x" + a.slice(2).toLowerCase().padStart(64, "0");

const quantity = (n: bigint) =>
  "0x" + n.toString(16);

function hex(value: unknown): bigint {
  if (
    typeof value !== "string" ||
    !/^0x[0-9a-f]+$/i.test(value)
  ) {
    throw new Error("Invalid RPC hex value");
  }

  return BigInt(value);
}

export const rpc: Rpc = async (method, params) => {
  const url =
    process.env.RPC_URL ||
    "https://ethereum-rpc.publicnode.com";

  const res = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method,
      params,
    }),
    signal: AbortSignal.timeout(15000),
  });

  if (!res.ok) {
    throw new Error("RPC HTTP error: " + res.status);
  }

  const body = await res.json();

  if (body.error || body.result === undefined) {
    throw new Error("RPC failed: " + method);
  }

  return body.result;
};

export async function fetchData(
  wallet: string,
  token: string,
  blocks: number,
  call: Rpc = rpc
) {
  if (
    !ADDRESS.test(wallet) ||
    !ADDRESS.test(token) ||
    !Number.isInteger(blocks) ||
    blocks < 1 ||
    blocks > 128
  ) {
    throw new Error("Invalid wallet, token or block count");
  }

  wallet = wallet.toLowerCase();
  token = token.toLowerCase();

  if (hex(await call("eth_chainId", [])) !== 1n) {
    throw new Error("Ethereum mainnet required");
  }

  const block = await call(
    "eth_getBlockByNumber",
    ["finalized", false]
  ) as { number?: string } | null;

  const end = hex(block?.number);

  const start =
    end + 1n >= BigInt(blocks)
      ? end - BigInt(blocks) + 1n
      : 0n;

  const tag = quantity(end);

  const code = await call(
    "eth_getCode",
    [token, tag]
  );

  if (
    typeof code !== "string" ||
    !/^0x(?:[0-9a-f]{2})+$/i.test(code)
  ) {
    throw new Error("Token contract not found");
  }

  const decimalsRaw = await call("eth_call", [
    {
      to: token,
      data: "0x313ce567",
    },
    tag,
  ]);

  if (
    typeof decimalsRaw !== "string" ||
    !WORD.test(decimalsRaw)
  ) {
    throw new Error("Invalid decimals response");
  }

  const decimals = Number(hex(decimalsRaw));

  if (
    !Number.isInteger(decimals) ||
    decimals < 0 ||
    decimals > 36
  ) {
    throw new Error("Unsupported decimals");
  }

  const filter = {
    address: token,
    fromBlock: quantity(start),
    toBlock: tag,
  };

  const w = topic(wallet);

  const results = await Promise.all([
    call("eth_getLogs", [
      { ...filter, topics: [TRANSFER, w] },
    ]),
    call("eth_getLogs", [
      { ...filter, topics: [TRANSFER, null, w] },
    ]),
  ]);

  let incoming = 0n;
  let outgoing = 0n;
  let self = 0n;
  let count = 0;

  const seen = new Set<string>();

  for (const logs of results) {
    if (!Array.isArray(logs)) {
      throw new Error("Invalid logs response");
    }

    for (const l of logs) {
      if (
        l?.address?.toLowerCase() !== token ||
        l.removed !== false ||
        !Array.isArray(l.topics) ||
        l.topics.length !== 3 ||
        l.topics[0]?.toLowerCase() !== TRANSFER ||
        !l.topics.slice(1).every(
          (t: unknown) =>
            typeof t === "string" &&
            /^0x0{24}[0-9a-f]{40}$/i.test(t)
        ) ||
        !WORD.test(l.data) ||
        !WORD.test(l.transactionHash)
      ) {
        throw new Error("Unexpected Transfer log");
      }

      const height = hex(l.blockNumber);

      if (height < start || height > end) {
        throw new Error("Log outside requested range");
      }

      const from = l.topics[1].toLowerCase();
      const to = l.topics[2].toLowerCase();

      if (from !== w && to !== w) {
        throw new Error("Unrelated Transfer log");
      }

      const key =
        l.transactionHash.toLowerCase() +
        ":" +
        hex(l.logIndex);

      if (seen.has(key)) continue;

      seen.add(key);

      const amount = hex(l.data);

      count++;

      if (from === w && to === w) {
        self += amount;
      } else if (from === w) {
        outgoing += amount;
      } else {
        incoming += amount;
      }
    }
  }

  return {
    wallet,
    token,
    start,
    end,
    decimals,
    incoming,
    outgoing,
    self,
    count,
  };
}
