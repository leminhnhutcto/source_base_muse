"use strict";

const fs = require("fs");
const path = require("path");

const rootDir = path.resolve(__dirname, "..");
const srcCore = path.join(rootDir, "backend", "src", "services", "core");
const dstCore = path.join(rootDir, "dist-backend", "services", "core");

function copyDirSync(src, dst) {
  fs.mkdirSync(dst, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const srcPath = path.join(src, entry.name);
    const dstPath = path.join(dst, entry.name);
    if (entry.isDirectory()) {
      copyDirSync(srcPath, dstPath);
    } else if (entry.isFile()) {
      const tmpPath = `${dstPath}.tmp`;
      fs.copyFileSync(srcPath, tmpPath);
      fs.renameSync(tmpPath, dstPath);
    }
  }
}

copyDirSync(srcCore, dstCore);
console.log("[copy-core] Copied backend/src/services/core -> dist-backend/services/core");
