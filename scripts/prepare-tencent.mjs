import { rm } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { buildWeb } from "./build-web.mjs";

const output = fileURLToPath(new URL("../dist/site/", import.meta.url));
await rm(output, { recursive: true, force: true });
await buildWeb(output);
