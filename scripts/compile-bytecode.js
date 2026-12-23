"use strict";

const { spawnSync } = require("child_process");
const fs = require("fs");
const path = require("path");

const rootDir = path.resolve(__dirname, "..");
const distDir = path.join(rootDir, "dist-backend");

if (!process.env.BYTENODE_RUNNING_IN_ELECTRON) {
  const electronBin = require("electron");
  console.log("[compile-bytecode] Re-spawning under Electron V8 runtime (ELECTRON_RUN_AS_NODE=1)...");
  const res = spawnSync(electronBin, [__filename], {
    cwd: rootDir,
    stdio: "inherit",
    env: {
      ...process.env,
      ELECTRON_RUN_AS_NODE: "1",
      BYTENODE_RUNNING_IN_ELECTRON: "1",
    },
  });
  process.exit(res.status ?? 1);
}

const bytenode = require("bytenode");

function collectJsFiles(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      collectJsFiles(full, out);
    } else if (entry.isFile() && entry.name.endsWith(".js")) {
      out.push(full);
    }
  }
  return out;
}

const files = collectJsFiles(distDir);
let compiled = 0;

for (const filePath of files) {
  const rel = path.relative(distDir, filePath).replace(/\\/g, "/");
  // Keep preload.js as plain obfuscated JS for Electron sandboxed preload compatibility
  if (rel === "preload.js") continue;

  const jscPath = filePath.replace(/\.js$/i, ".jsc");
  bytenode.compileFile({
    filename: filePath,
    output: jscPath,
  });
  fs.unlinkSync(filePath);
  compiled += 1;
}

// Create thin bootstrap entry dist-backend/main.js
const mainBootstrap = `"use strict";\nrequire("bytenode");\nrequire("./main.jsc");\n`;
fs.writeFileSync(path.join(distDir, "main.js"), mainBootstrap, "utf8");

console.log(`[compile-bytecode] Compiled ${compiled} files to V8 .jsc bytecode.`);
