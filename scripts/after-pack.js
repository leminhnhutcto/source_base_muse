"use strict";

const crypto = require("node:crypto");
const fs = require("node:fs");
const fsp = require("node:fs/promises");
const path = require("node:path");
const asarmor = require("asarmor");
const { computeData } = require("app-builder-lib/out/asar/integrity");
const resedit = require("resedit");

/**
 * Tạo gói bẫy chống giải nén (trashify nhẹ, không gây phình dung lượng / không bị Antivirus bắt nhầm Zip-bomb):
 * - Chèn mục đầu tiên là liên kết bẫy làm lệnh `asar extract` văng lỗi ngay ở phần tử số 0 (0 file bị bung ra).
 * - Chèn thêm 16 entry bẫy offset ngoài phạm vi để chặn các công cụ quét tuần tự (7-Zip / Asar7z).
 */
function createAntiExtractTrashPatch() {
  const trapFiles = {
    ".asar_integrity_lock": {
      link: "../../__protected_asar_archive__",
    },
  };

  for (let i = 0; i < 16; i++) {
    const junkName = `.guard_${crypto.randomBytes(8).toString("hex")}.dat`;
    trapFiles[junkName] = {
      offset: String(Number.MAX_SAFE_INTEGER - 4096),
      size: 4096,
    };
  }

  return {
    header: {
      files: trapFiles,
    },
  };
}

/**
 * Ghi đè lại tài nguyên PE `INTEGRITY / ELECTRONASAR` trong file .exe trên Windows
 * bằng mã băm SHA-256 MỚI sau khi asarmor đã sửa header của app.asar.
 */
async function updateWindowsExeAsarIntegrity(executablePath, asarIntegrity) {
  const exeBuffer = await fsp.readFile(executablePath);
  const executable = resedit.NtExecutable.from(exeBuffer, { ignoreCert: true });
  const resource = resedit.NtExecutableResource.from(executable);

  const versionInfo = resedit.Resource.VersionInfo.fromEntries(resource.entries);
  if (versionInfo.length < 1) {
    throw new Error(`[AfterPack] Không đọc được VersionInfo trong ${executablePath}`);
  }
  const languages = versionInfo[0].getAllLanguagesForStringValues();
  const lang = languages[0]?.lang ?? 1033;
  const codepage = languages[0]?.codepage ?? 1200;

  const integrityList = Object.entries(asarIntegrity).map(
    ([file, { algorithm: alg, hash: value }]) => ({
      file: path.win32.normalize(file),
      alg,
      value,
    })
  );

  // Xóa bản ghi ELECTRONASAR cũ (tính trước khi chạy asarmor) để tránh trùng lặp resource
  resource.entries = resource.entries.filter(
    (entry) => !(entry.type === "INTEGRITY" && entry.id === "ELECTRONASAR")
  );

  resource.entries.push({
    type: "INTEGRITY",
    id: "ELECTRONASAR",
    bin: Buffer.from(JSON.stringify(integrityList)),
    lang,
    codepage,
  });

  resource.outputResource(executable);
  await fsp.writeFile(executablePath, Buffer.from(executable.generate()));
}

/**
 * Cập nhật khóa ElectronAsarIntegrity trong Info.plist trên macOS sau khi chạy asarmor.
 * Ưu tiên dùng `app-builder-lib/out/util/plist` (electron-builder v26+), fallback sang `plist` (v25).
 */
async function updateMacPlistAsarIntegrity(appOutDir, appName, asarIntegrity) {
  const plistPath = path.join(appOutDir, `${appName}.app`, "Contents", "Info.plist");
  if (!fs.existsSync(plistPath)) {
    throw new Error(`[AfterPack] Không tìm thấy Info.plist tại: ${plistPath}`);
  }

  const plistObj = {};
  for (const [filePath, headerHash] of Object.entries(asarIntegrity)) {
    plistObj[filePath] = {
      algorithm: headerHash.algorithm,
      hash: headerHash.hash,
    };
  }

  let plistUtil = null;
  try {
    plistUtil = require("app-builder-lib/out/util/plist");
  } catch (err) {
    if (err && err.code !== "MODULE_NOT_FOUND") {
      throw err;
    }
  }

  if (plistUtil && typeof plistUtil.loadPlistFile === "function" && typeof plistUtil.savePlistFile === "function") {
    const parsed = await plistUtil.loadPlistFile(plistPath);
    parsed.ElectronAsarIntegrity = plistObj;
    await plistUtil.savePlistFile(plistPath, parsed);
  } else {
    const plist = require("plist");
    const raw = await fsp.readFile(plistPath, "utf8");
    const parsed = plist.parse(raw);
    parsed.ElectronAsarIntegrity = plistObj;
    await fsp.writeFile(plistPath, plist.build(parsed), "utf8");
  }
}

exports.default = async function afterPack(context) {
  const { appOutDir, packager, electronPlatformName } = context;
  const isMac = electronPlatformName === "darwin";
  const appFilename = packager.appInfo.productFilename;

  const resourcesPath = isMac
    ? path.join(appOutDir, `${appFilename}.app`, "Contents", "Resources")
    : path.join(appOutDir, "resources");

  const asarPath = path.join(resourcesPath, "app.asar");
  if (!fs.existsSync(asarPath)) {
    throw new Error(`[AfterPack] Không tìm thấy app.asar tại: ${asarPath}`);
  }

  // 1. Áp dụng lớp chống giải nén asarmor lên resources/app.asar
  console.log(`[AfterPack] Đang bọc lớp chống giải nén asarmor cho: ${asarPath}`);
  const archive = await asarmor.open(asarPath);
  archive.patch(createAntiExtractTrashPatch());
  await archive.write(asarPath);

  // 2. Tính lại mã băm SHA-256 mới của header app.asar để khớp với Fuse EnableEmbeddedAsarIntegrityValidation
  const resourcesRelativePath = isMac ? "Resources" : "resources";
  const freshIntegrity = await computeData({
    resourcesPath,
    resourcesRelativePath,
    resourcesDestinationPath: resourcesPath,
    extraResourceMatchers: [],
  });

  if (electronPlatformName === "win32") {
    const exePath = path.join(appOutDir, `${appFilename}.exe`);
    await updateWindowsExeAsarIntegrity(exePath, freshIntegrity);
    const newHash = Object.values(freshIntegrity)[0]?.hash || "";
    console.log(`[AfterPack] Đã đồng bộ mã băm SHA-256 mới vào ${appFilename}.exe: ${newHash}`);
  } else if (isMac) {
    await updateMacPlistAsarIntegrity(appOutDir, appFilename, freshIntegrity);
    console.log(`[AfterPack] Đã đồng bộ mã băm SHA-256 mới vào ${appFilename}.app/Contents/Info.plist`);
  }
};
