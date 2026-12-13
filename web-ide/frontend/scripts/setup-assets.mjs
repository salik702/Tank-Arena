/**
 * Prepares locally served Monaco and v86 assets.
 *
 * - Monaco: copies the AMD distribution from node_modules into /public/monaco.
 * - v86: copies libv86.js + v86.wasm and downloads the SeaBIOS/VGA BIOS ROMs.
 *
 * Run automatically by `npm run dev` / `npm run build`, or manually with
 * `npm run setup`.
 */
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const nodeModules = path.join(root, "node_modules");
const publicDir = path.join(root, "public");

function packageVersion(packageJson) {
  return JSON.parse(packageJson).version;
}

async function readIfExists(file) {
  try {
    return await fs.readFile(file, "utf8");
  } catch {
    return null;
  }
}

async function setupMonaco() {
  const monacoPackage = path.join(nodeModules, "monaco-editor", "package.json");
  const version = packageVersion(await fs.readFile(monacoPackage, "utf8"));
  const source = path.join(nodeModules, "monaco-editor", "min", "vs");
  const target = path.join(publicDir, "monaco", "vs");
  const marker = path.join(publicDir, "monaco", ".version");
  const current = (await readIfExists(marker))?.trim();

  try {
    await fs.access(path.join(target, "loader.js"));
    if (current === version) {
      console.log(`[assets] Monaco ${version} already prepared`);
      return;
    }
  } catch {
    // copy below
  }

  console.log(`[assets] Copying Monaco ${version} AMD build…`);
  await fs.rm(path.join(publicDir, "monaco"), { recursive: true, force: true });
  await fs.mkdir(path.dirname(target), { recursive: true });
  await fs.cp(source, target, { recursive: true });
  await fs.writeFile(marker, version + "\n");
  console.log("[assets] Monaco ready at /monaco/vs");
}

async function download(url, destination, label) {
  console.log(`[assets] Downloading ${label}…`);
  const response = await fetch(url, {
    headers: { "User-Agent": "TankArena-WebIDE/1.0" },
    redirect: "follow",
  });
  if (!response.ok) {
    throw new Error(`${label}: HTTP ${response.status} from ${url}`);
  }
  const buffer = Buffer.from(await response.arrayBuffer());
  if (buffer.length < 1024) {
    throw new Error(`${label}: downloaded file is suspiciously small`);
  }
  await fs.writeFile(destination, buffer);
  console.log(`[assets] ${label}: ${buffer.length.toLocaleString()} bytes`);
}

async function setupV86() {
  const v86Package = path.join(nodeModules, "v86", "package.json");
  const version = packageVersion(await fs.readFile(v86Package, "utf8"));
  const target = path.join(publicDir, "v86");
  const marker = path.join(target, ".version");
  const current = (await readIfExists(marker))?.trim();
  await fs.mkdir(target, { recursive: true });

  const files = [
    ["libv86.js", path.join(nodeModules, "v86", "build", "libv86.js")],
    ["v86.wasm", path.join(nodeModules, "v86", "build", "v86.wasm")],
  ];
  const needCopy =
    current !== version ||
    !(await Promise.all(files.map(([, src]) => fs.access(src).then(() => true, () => false)))).every(Boolean);

  if (needCopy) {
    for (const [name, source] of files) {
      await fs.copyFile(source, path.join(target, name));
    }
    await fs.writeFile(marker, version + "\n");
    console.log(`[assets] v86 ${version} engine copied to /v86`);
  } else {
    console.log(`[assets] v86 ${version} already prepared`);
  }

  const bios = [
    {
      name: "seabios.bin",
      label: "SeaBIOS ROM",
      url: "https://raw.githubusercontent.com/copy/v86/master/bios/seabios.bin",
    },
    {
      name: "vgabios.bin",
      label: "VGA BIOS ROM",
      url: "https://raw.githubusercontent.com/copy/v86/master/bios/vgabios.bin",
    },
  ];
  for (const item of bios) {
    const destination = path.join(target, item.name);
    try {
      const stat = await fs.stat(destination);
      if (stat.size > 1024) {
        console.log(`[assets] ${item.label} already present (${stat.size.toLocaleString()} bytes)`);
        continue;
      }
    } catch {
      // download below
    }
    await download(item.url, destination, item.label);
  }
  console.log("[assets] v86 ready at /v86");
}

async function main() {
  try {
    await fs.access(nodeModules);
  } catch {
    console.error("[assets] node_modules is missing. Run `npm install` first.");
    process.exit(1);
  }
  await setupMonaco();
  await setupV86();
  console.log("[assets] All browser assets are ready.");
}

await main();
