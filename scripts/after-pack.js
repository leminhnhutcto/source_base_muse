"use strict";

const crypto = require("crypto");
const fs = require("fs");
const path = require("path");

function computeAsarHeaderHash(asarPath) {
  const fd = fs.openSync(asarPath, "r");
  try {
    const sizeBuf = Buffer.alloc(16);
    fs.readSync(fd, sizeBuf, 0, 16, 0);
    const headerSize = sizeBuf.readUInt32LE(12);
    const headerBuf = Buffer.alloc(headerSize);
    fs.readSync(fd, headerBuf, 0, headerSize, 16);
    return crypto.createHash("sha256").update(headerBuf).digest("hex");
  } finally {
    fs.closeSync(fd);
  }
}

async function patchWindowsExeIntegrity(exePath, newHash) {
  const ResEdit = require("resedit");
  const data = fs.readFileSync(exePath);
  const exe = ResEdit.NtExecutable.from(data, { ignoreCert: true });
  const res = ResEdit.NtExecutableResource.from(exe);

  const entries = res.entries;
  let patched = false;
  for (const entry of entries) {
    if (String(entry.type).toUpperCase() === "INTEGRITY" && String(entry.id).toUpperCase() === "ELECTRONASAR") {
      const jsonStr = Buffer.from(entry.bin).toString("utf8");
      const parsed = JSON.parse(jsonStr);
      if (Array.isArray(parsed)) {
        for (const item of parsed) {
          if (item && item.file && String(item.file).endsWith("app.asar")) {
            item.value = newHash;
            patched = true;
          }
        }
      }
      if (patched) {
        entry.bin = Buffer.from(JSON.stringify(parsed), "utf8");
      }
    }
  }

  if (patched) {
    res.outputResource(exe);
    const outBuf = Buffer.from(exe.generate());
    fs.writeFileSync(exePath, outBuf);
    console.log(`[after-pack] Updated ELECTRONASAR integrity hash in ${path.basename(exePath)}`);
  }
}

exports.default = async function afterPack(context) {
  const { appOutDir, electronPlatformName, packager } = context;
  const resourcesDir =
    electronPlatformName === "darwin"
      ? path.join(appOutDir, `${packager.appInfo.productFilename}.app`, "Contents", "Resources")
      : path.join(appOutDir, "resources");

  const asarPath = path.join(resourcesDir, "app.asar");
  if (!fs.existsSync(asarPath)) {
    console.warn("[after-pack] app.asar not found, skipping asarmor.");
    return;
  }

  try {
    const asarmor = require("asarmor");
    const archive = await asarmor.open(asarPath);
    archive.patch(asarmor.createBloatPatch(12));
    await archive.write(asarPath);
    console.log("[after-pack] Applied asarmor protection to app.asar.");

    const newHash = computeAsarHeaderHash(asarPath);
    if (electronPlatformName === "win32") {
      const exePath = path.join(appOutDir, `${packager.appInfo.productFilename}.exe`);
      if (fs.existsSync(exePath)) {
        await patchWindowsExeIntegrity(exePath, newHash);
      }
    } else if (electronPlatformName === "darwin") {
      const plistPath = path.join(
        appOutDir,
        `${packager.appInfo.productFilename}.app`,
        "Contents",
        "Info.plist"
      );
      if (fs.existsSync(plistPath)) {
        let plist = fs.readFileSync(plistPath, "utf8");
        plist = plist.replace(
          /(<key>value<\/key>\s*<string>)[a-f0-9]{64}(<\/string>)/i,
          `$1${newHash}$2`
        );
        fs.writeFileSync(plistPath, plist, "utf8");
        console.log("[after-pack] Updated Info.plist ElectronAsarIntegrity hash.");
      }
    }
  } catch (err) {
    console.error("[after-pack] Warning: asarmor / integrity patch failed:", err);
  }
};
