"use strict";

const fs = require("fs");
const path = require("path");
const JavaScriptObfuscator = require("javascript-obfuscator");

const distDir = path.resolve(__dirname, "..", "dist-backend");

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
console.log(`[obfuscate-backend] Processing ${files.length} files in dist-backend...`);

for (const filePath of files) {
  const rel = path.relative(distDir, filePath).replace(/\\/g, "/");
  const source = fs.readFileSync(filePath, "utf8");
  const isPreload = rel === "preload.js";
  const isLargeCoreModule = rel.startsWith("services/core/") && source.length > 60000;

  const options = isPreload
    ? {
        compact: true,
        target: "browser-no-eval",
        stringArray: true,
        stringArrayEncoding: ["base64"],
        stringArrayThreshold: 0.75,
        controlFlowFlattening: false,
        deadCodeInjection: false,
      }
    : isLargeCoreModule
      ? {
          compact: true,
          target: "node",
          stringArray: true,
          stringArrayEncoding: ["rc4"],
          stringArrayThreshold: 0.6,
          controlFlowFlattening: false,
          deadCodeInjection: false,
          disableConsoleOutput: false,
        }
      : {
          compact: true,
          target: "node",
          controlFlowFlattening: true,
          controlFlowFlatteningThreshold: 0.5,
          deadCodeInjection: true,
          deadCodeInjectionThreshold: 0.2,
          stringArray: true,
          stringArrayEncoding: ["rc4"],
          stringArrayThreshold: 0.75,
          transformObjectKeys: false,
        };

  const result = JavaScriptObfuscator.obfuscate(source, options);
  fs.writeFileSync(filePath, result.getObfuscatedCode(), "utf8");
}

console.log("[obfuscate-backend] Done.");
