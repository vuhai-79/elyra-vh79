/*
 * TEST · runs your method on a real example, without Elyra.
 * Run it with: npm test
 * This file now calls the agent on two realistic wallet addresses and prints the Markdown report.
 */
import { run } from "./method.js";

async function main() {
  const examples = [
    // Replace these with addresses you want to test
    "0x742d35Cc6634C0532925a3b844Bc454e4438f44e", // Bitfinex wallet
    "0x53d284357ec70cE289D6D64134DfAc8E511c8a3D", // Binance wallet
  ];

  for (const addr of examples) {
    console.log(`\n=== Report for ${addr} ===`);
    try {
      const report = await run(addr);
      console.log(report);
    } catch (e) {
      console.error(`Error processing ${addr}:`, e);
    }
  }
}

main();