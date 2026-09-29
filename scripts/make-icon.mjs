import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import pngToIco from "png-to-ico";

const root = process.cwd();
const source = path.join(root, "public", "pera", "logo-exports", "zero-logo-1024.png");
const outputDir = path.join(root, "build");
const output = path.join(outputDir, "icon.ico");

await mkdir(outputDir, { recursive: true });
const icon = await pngToIco(source);
await writeFile(output, icon);
console.log(`Created ${output}`);
