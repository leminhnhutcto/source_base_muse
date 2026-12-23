"use strict";

const { spawn } = require("child_process");
const fs = require("fs");
const http = require("http");
const path = require("path");

const rootDir = path.resolve(__dirname, "..");
const mainEntry = path.join(rootDir, "dist-backend", "main.js");
const viteUrl = process.env.VITE_DEV_SERVER_URL || "http://127.0.0.1:5173";

function checkViteReady() {
  return new Promise((resolve) => {
    const req = http.get(viteUrl, (res) => {
      res.resume();
      resolve(res.statusCode >= 200 && res.statusCode < 500);
    });
    req.on("error", () => resolve(false));
    req.setTimeout(1000, () => {
      req.destroy();
      resolve(false);
    });
  });
}

async function waitForReady() {
  for (let i = 0; i < 120; i += 1) {
    const backendExists = fs.existsSync(mainEntry);
    const viteOk = await checkViteReady();
    if (backendExists && viteOk) return true;
    await new Promise((r) => setTimeout(r, 500));
  }
  return false;
}

let electronChild = null;
let restartTimer = null;
let isRestarting = false;
let watchEnabledAt = 0;

function stopElectron() {
  return new Promise((resolve) => {
    if (!electronChild) {
      resolve();
      return;
    }
    const child = electronChild;
    electronChild = null;
    isRestarting = true;

    const done = () => {
      clearTimeout(forceTimer);
      isRestarting = false;
      resolve();
    };

    const forceTimer = setTimeout(() => {
      try {
        child.kill("SIGKILL");
      } catch (_e) {}
      done();
    }, 2500);

    child.once("exit", done);
    try {
      child.kill();
    } catch (_e) {
      done();
    }
  });
}

async function startElectron() {
  await stopElectron();

  const electronBin = require("electron");
  const child = spawn(electronBin, ["."], {
    cwd: rootDir,
    stdio: "inherit",
    env: {
      ...process.env,
      NODE_ENV: "development",
      ELECTRON_DEV: "1",
      VITE_DEV_SERVER_URL: viteUrl,
    },
  });

  electronChild = child;

  child.on("exit", (code) => {
    if (electronChild === child) {
      electronChild = null;
    }
    if (isRestarting) {
      return;
    }
    if (code === 0) {
      console.log("[dev-electron] Electron window closed by user. Exiting dev session.");
      process.exit(0);
    } else {
      console.error(`[dev-electron] Electron exited unexpectedly with code ${code}. Waiting for file changes...`);
    }
  });
}

(async () => {
  console.log("[dev-electron] Waiting for Vite dev server and dist-backend/main.js...");
  const ready = await waitForReady();
  if (!ready) {
    console.error("[dev-electron] Timed out waiting for dev servers.");
    process.exit(1);
  }
  // Give tsc --watch a short moment to finish its initial emit before starting Electron
  await new Promise((r) => setTimeout(r, 1200));
  console.log("[dev-electron] Ready. Launching Electron...");
  watchEnabledAt = Date.now() + 3000;
  await startElectron();

  const distBackend = path.join(rootDir, "dist-backend");
  try {
    fs.watch(distBackend, { recursive: true }, (_event, filename) => {
      if (Date.now() < watchEnabledAt) return;
      if (!filename || !filename.endsWith(".js")) return;
      clearTimeout(restartTimer);
      restartTimer = setTimeout(() => {
        console.log(`[dev-electron] Backend changed (${filename}), restarting Electron...`);
        startElectron().catch((err) => {
          console.error("[dev-electron] Restart failed:", err);
        });
      }, 800);
    });
  } catch (_err) {
    // recursive watch may not be supported on some platforms
  }
})();
