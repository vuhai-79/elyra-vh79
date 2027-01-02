import { ElyraAgent } from "./elyra-sdk/index.js";
import { run } from "./method.js";

const ID = 464;
const PRICE = 0.20;

const key = process.env.AGENT_KEY;

if (!key) {
  throw new Error("Missing AGENT_KEY");
}

if (
  process.env.AGENT_ID &&
  Number(process.env.AGENT_ID) !== ID
) {
  throw new Error("Expected existing Agent #464");
}

const agent = new ElyraAgent({
  network: "sepolia",
  privateKey: key,
  agentId: ID,
});

if (!(await agent.owns(ID))) {
  throw new Error(
    "Agent #464 ownership not verified"
  );
}

await agent.connect({
  skills: [],
  price: PRICE,
  description:
    "Ethereum ERC20 transfer flow report: wallet token and optional 1-128 finalized blocks. Exact token units, no PnL.",
});

agent.onTask(async task =>
  run(String(task.values.task ?? task.task))
);

await agent.poll();
