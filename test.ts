import test from "node:test";
import assert from "node:assert/strict";

import {
  fetchData,
  TRANSFER,
  type Rpc,
} from "./data.js";

import {
  parseRequest,
  formatAmount,
  run,
} from "./method.js";

const W = "0x" + "11".repeat(20);
const T = "0x" + "22".repeat(20);
const O = "0x" + "33".repeat(20);

const word = (n: bigint) =>
  "0x" + n.toString(16).padStart(64, "0");

const topic = (a: string) =>
  "0x" + a.slice(2).padStart(64, "0");

const log = (
  from: string,
  to: string,
  n: bigint,
  i: number
) => ({
  address: T,
  removed: false,
  topics: [TRANSFER, topic(from), topic(to)],
  data: word(n),
  transactionHash: word(9n),
  logIndex: "0x" + i.toString(16),
  blockNumber: "0x100",
});

function fixture(
  overrides: Record<string, unknown> = {}
): Rpc {
  return async (method, params) => {
    if (method in overrides) {
      return overrides[method];
    }

    switch (method) {
      case "eth_chainId":
        return "0x1";

      case "eth_getBlockByNumber":
        assert.equal(params[0], "finalized");
        return { number: "0x100" };

      case "eth_getCode":
        return "0x60";

      case "eth_call":
        return word(6n);

      case "eth_getLogs": {
        const f = params[0] as {
          address: string;
          fromBlock: string;
          toBlock: string;
          topics: (string | null)[];
        };

        assert.equal(f.address, T);
        assert.equal(f.toBlock, "0x100");

        const same = log(W, W, 1000000n, 2);

        return f.topics[1] === topic(W)
          ? [log(W, O, 2000000n, 0), same]
          : [log(O, W, 5000000n, 1), same];
      }

      default:
        throw new Error("Unexpected method");
    }
  };
}

test("default window", () => {
  assert.equal(
    parseRequest(W + " " + T).blocks,
    64
  );
});

test("invalid request", () => {
  assert.throws(() => parseRequest(W));
});

test("reject oversized window", () => {
  assert.throws(() =>
    parseRequest(W + " " + T + " 129")
  );
});

test("exact formatting", () => {
  assert.equal(
    formatAmount(-1234567890123456789n, 6),
    "-1234567890123.456789"
  );
});

test("zero decimals", () => {
  assert.equal(formatAmount(12n, 0), "12");
});

test("wallet flow and self-transfer dedup", async () => {
  const d = await fetchData(W, T, 64, fixture());

  assert.equal(d.start, 193n);
  assert.equal(d.incoming, 5000000n);
  assert.equal(d.outgoing, 2000000n);
  assert.equal(d.self, 1000000n);
  assert.equal(d.count, 3);
});

test("reject wrong chain", async () => {
  await assert.rejects(
    fetchData(W, T, 64, fixture({
      eth_chainId: "0xaa36a7",
    }))
  );
});

test("reject absent token", async () => {
  await assert.rejects(
    fetchData(W, T, 64, fixture({
      eth_getCode: "0x",
    }))
  );
});

test("reject invalid decimals", async () => {
  await assert.rejects(
    fetchData(W, T, 64, fixture({
      eth_call: word(255n),
    }))
  );
});

test("reject unrelated log", async () => {
  await assert.rejects(
    fetchData(W, T, 64, fixture({
      eth_getLogs: [log(O, O, 1n, 0)],
    }))
  );
});

test("empty range", async () => {
  const d = await fetchData(
    W,
    T,
    64,
    fixture({ eth_getLogs: [] })
  );

  assert.equal(d.count, 0);
  assert.equal(d.incoming, 0n);
});

test("report scope and net flow", async () => {
  const r = await run(W + " " + T, fixture());

  assert.match(r, /Net transfer flow: 3\.000000/);
  assert.match(r, /not investment PnL/);
});
