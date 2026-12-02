/* Word Alchemy — entrypoint (program/v1).
   Copies game/ and screenshots/ into the output directory and writes
   /output/dossier.json with buildDossier from vendor/makefun-game.ts.
   Node 22, standard library only. No network, no secrets. */

import { cpSync, existsSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { buildDossier } from "./vendor/makefun-game.ts";

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)));
const OUTPUT_DIR = resolve(
  process.env.MAKEFUN_OUTPUT_DIR || "/output",
);

const DOSSIER_CAPS = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function copyTree(name: string): void {
  const from = join(REPO_ROOT, name);
  const to = join(OUTPUT_DIR, name);
  if (!existsSync(from)) {
    throw new Error("missing " + name + "/ in repository at " + from);
  }
  cpSync(from, to, { recursive: true });
}

function main(): void {
  mkdirSync(OUTPUT_DIR, { recursive: true });
  rmSync(join(OUTPUT_DIR, "game"), { recursive: true, force: true });
  rmSync(join(OUTPUT_DIR, "screenshots"), { recursive: true, force: true });
  copyTree("game");
  copyTree("screenshots");
  const dossier = buildDossier(OUTPUT_DIR, DOSSIER_CAPS);
  writeFileSync(join(OUTPUT_DIR, "dossier.json"), dossier);
  console.log("wrote dossier.json (" + dossier.length + " bytes)");
}

main();
