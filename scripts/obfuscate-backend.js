"use strict";

const fs = require("node:fs");
const path = require("node:path");
const JavaScriptObfuscator = require("javascript-obfuscator");

const DIST_BACKEND_DIR = path.resolve(__dirname, "..", "dist-backend");

function collectJsFiles(dir, result = []) {
  if (!fs.existsSync(dir)) return result;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      collectJsFiles(fullPath, result);
    } else if (entry.isFile() && entry.name.endsWith(".js")) {
      result.push(fullPath);
    }
  }
  return result;
}

/**
 * Cấu hình làm rối mã tối ưu & an toàn cho Electron Main Process (Node.js) + Bytenode (.jsc):
 * - selfDefending & debugProtection tắt để không gọi Function.prototype.toString() (bị V8 bytecode xóa source).
 * - ignoreImports: true & renameGlobals: false giữ nguyên require(), __dirname, __filename, exports, module, native/wasm paths.
 * - preload.js dùng target 'browser-no-eval' để tương thích hoàn toàn với Sandboxed Preload (contextIsolation: true).
 */
function buildObfuscatorOptions(isPreload) {
  return {
    target: isPreload ? "browser-no-eval" : "node",
    compact: true,
    controlFlowFlattening: true,
    controlFlowFlatteningThreshold: 0.75,
    deadCodeInjection: true,
    deadCodeInjectionThreshold: 0.4,
    stringArray: true,
    stringArrayEncoding: ["rc4"],
    stringArrayThreshold: 0.75,
    splitStrings: true,
    splitStringsChunkLength: 8,
    renameGlobals: false,
    selfDefending: false,
    debugProtection: false,
    ignoreImports: true,
    unicodeEscapeSequence: false,
    reservedNames: [
      "^require$",
      "^exports$",
      "^module$",
      "^__dirname$",
      "^__filename$",
      "^process$",
      "^Buffer$",
    ],
  };
}

function run() {
  if (!fs.existsSync(DIST_BACKEND_DIR)) {
    throw new Error(`Không tìm thấy thư mục dist-backend tại: ${DIST_BACKEND_DIR}`);
  }

  const jsFiles = collectJsFiles(DIST_BACKEND_DIR);
  if (jsFiles.length === 0) {
    throw new Error("Không tìm thấy file .js nào trong dist-backend để obfuscate.");
  }

  console.log(`[Obfuscate-BE] Bắt đầu làm rối ${jsFiles.length} file Backend...`);

  for (const filePath of jsFiles) {
    const relPath = path.relative(DIST_BACKEND_DIR, filePath).replace(/\\/g, "/");
    const isPreload = relPath === "preload.js";
    const sourceCode = fs.readFileSync(filePath, "utf8");

    // Bỏ qua nếu file là bootstrap của bytenode
    if (
      (sourceCode.includes("require('bytenode')") || sourceCode.includes('require("bytenode")')) &&
      sourceCode.length < 160
    ) {
      continue;
    }

    const obfuscated = JavaScriptObfuscator.obfuscate(
      sourceCode,
      buildObfuscatorOptions(isPreload)
    ).getObfuscatedCode();

    fs.writeFileSync(filePath, obfuscated, "utf8");
    console.log(`[Obfuscate-BE] Đã làm rối: ${relPath}`);
  }

  console.log("[Obfuscate-BE] Hoàn tất làm rối toàn bộ mã nguồn Backend.");
}

run();
