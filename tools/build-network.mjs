// Writes civicbid_exchange.network.json from civicbid_exchange.hocon, the file to edit.
//   npm run build:network
import { readFileSync, writeFileSync } from "node:fs";
import { parseHocon } from "../runtime/hocon.js";

const at = (name) => new URL(`../${name}`, import.meta.url);
const network = parseHocon(readFileSync(at("civicbid_exchange.hocon"), "utf8").replaceAll("\r\n", "\n"));
// Site actions are listed by name, so every agent's website_ tool gets an entry.
const listed = new Set(network.tools.map((tool) => tool.name));
for (const agent of [...network.tools]) {
  for (const name of agent.tools || []) {
    if (name.startsWith("website_") && !listed.has(name)) {
      listed.add(name);
      network.tools.push({ name, toolbox: name });
    }
  }
}
writeFileSync(at("civicbid_exchange.network.json"), `${JSON.stringify(network, null, 2)}\n`);
