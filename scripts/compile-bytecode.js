"use strict";

const { spawnSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");

const ROOT_DIR = path.resolve(__dirname, "..");
const DIST_BACKEND_DIR = path.join(ROOT_DIR, "dist-backend");

// Tự động khởi chạy lại bằng chính binary Electron (ELECTRON_RUN_AS_NODE=1) nếu đang chạy bằng Node ngoài,
// đảm bảo mã V8 Bytecode (.jsc) khớp 100% phiên bản V8 của Electron trên mọi hệ điều hành.
if (!process.versions.electron && process.env.BYTENODE_RUNNING_IN_ELECTRON !== "1") {
  const electronBinary = require("electron");
  console.log("[Bytenode-BE] Re-spawning under Electron V8 runtime (ELECTRON_RUN_AS_NODE=1)...");
  const res = spawnSync(String(electronBinary), [__filename], {
    cwd: ROOT_DIR,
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

function collectFiles(dir, predicate, result = []) {
  if (!fs.existsSync(dir)) return result;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      collectFiles(fullPath, predicate, result);
    } else if (entry.isFile() && predicate(entry.name, fullPath)) {
      result.push(fullPath);
    }
  }
  return result;
}

(async () => {
  if (!fs.existsSync(DIST_BACKEND_DIR)) {
    throw new Error(`Không tìm thấy thư mục dist-backend: ${DIST_BACKEND_DIR}`);
  }

  // Xóa mọi file sourcemap (.map) hoặc khai báo kiểu (.d.ts) nếu có trong dist-backend
  const extraArtifacts = collectFiles(
    DIST_BACKEND_DIR,
    (name) => name.endsWith(".map") || name.endsWith(".d.ts")
  );
  for (const artifact of extraArtifacts) {
    fs.unlinkSync(artifact);
  }

  // Lấy toàn bộ file .js của Main Process (ngoại trừ preload.js vì chạy trong Sandboxed Renderer Preload, đã được obfuscate RC4)
  const jsFiles = collectFiles(DIST_BACKEND_DIR, (name, fullPath) => {
    if (!name.endsWith(".js")) return false;
    const rel = path.relative(DIST_BACKEND_DIR, fullPath).replace(/\\/g, "/");
    return rel !== "preload.js";
  });

  console.log(`[Bytenode-BE] Bắt đầu biên dịch ${jsFiles.length} file sang mã nhị phân .jsc...`);

  for (const fullJsPath of jsFiles) {
    const relPath = path.relative(DIST_BACKEND_DIR, fullJsPath).replace(/\\/g, "/");
    const jscPath = `${fullJsPath}c`; // .js -> .jsc

    await bytenode.compileFile({
      filename: fullJsPath,
      output: jscPath,
      compileAsModule: true,
    });

    // Xóa sạch file .js trung gian ngay sau khi đã tạo .jsc thành công
    fs.unlinkSync(fullJsPath);
    console.log(`[Bytenode-BE] Locked binary & deleted .js: ${relPath}c`);
  }

  // Tạo duy nhất file bootstrap 3 dòng dist-backend/main.js (không chứa logic nghiệp vụ)
  // để Electron nạp hook bytenode rồi chuyển thẳng vào main.jsc.
  const mainEntryJs = path.join(DIST_BACKEND_DIR, "main.js");
  fs.writeFileSync(
    mainEntryJs,
    `"use strict";\nrequire("bytenode");\nmodule.exports = require("./main.jsc");\n`,
    "utf8"
  );

  console.log("[Bytenode-BE] Hoàn tất biên dịch V8 bytecode và đã xóa toàn bộ file .js trung gian.");
})().catch((err) => {
  console.error("[Bytenode-BE] Lỗi biên dịch bytecode:", err);
  process.exit(1);
});
