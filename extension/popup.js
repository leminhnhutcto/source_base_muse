"use strict";

const $ = (id) => document.getElementById(id);
const STORE = "embong_muse_ext_cfg";

function log(html, cls) {
  const el = $("log");
  el.className = "show";
  el.innerHTML = cls ? `<span class="${cls}">${html}</span>` : html;
}

function normBase(v) {
  let s = (v || "").trim();
  if (!s) return "";
  if (!/^https?:\/\//i.test(s)) s = "http://" + s;
  s = s.replace(/\/+$/, "");
  s = s.replace(/\/v1$/i, "");
  return s;
}

async function loadCfg() {
  const o = await chrome.storage.local.get(STORE);
  const c = o[STORE] || {};
  if (c.base) $("base").value = c.base;
  if (c.key) $("key").value = c.key;
  if (c.label) $("label").value = c.label;
}

async function saveCfg() {
  await chrome.storage.local.set({
    [STORE]: {
      base: normBase($("base").value),
      key: $("key").value.trim(),
      label: $("label").value.trim(),
    },
  });
}

async function grabCookies() {
  const all = await chrome.cookies.getAll({ domain: "muse.ai" });
  const list = [];
  for (const c of all) {
    const dom = (c.domain || "").replace(/^\./, "");
    if (!dom.endsWith("muse.ai")) continue;
    list.push({
      name: c.name,
      value: c.value,
      domain: c.domain || ".muse.ai",
      path: c.path || "/",
      secure: Boolean(c.secure),
      httpOnly: Boolean(c.httpOnly),
      expires: c.expirationDate ? Math.floor(c.expirationDate) : undefined,
    });
  }
  return list;
}

async function run() {
  const base = normBase($("base").value);
  const key = $("key").value.trim();
  const label = $("label").value.trim();

  if (!base) return log("Vui lòng nhập địa chỉ kết nối của Tool.", "bad");

  $("go").disabled = true;
  log("Đang đọc phiên đăng nhập trên trình duyệt...");

  try {
    const cookies = await grabCookies();
    if (!cookies.length) {
      return log(
        "Chưa tìm thấy phiên đăng nhập. Vui lòng mở https://muse.ai/ và đăng nhập trước.",
        "bad"
      );
    }

    log(`Đã đọc ${cookies.length} cookie, đang gửi về ${base}...`);

    const headers = { "Content-Type": "application/json" };
    if (key) headers.Authorization = "Bearer " + key;

    const r = await fetch(base + "/admin/accounts", {
      method: "POST",
      headers,
      body: JSON.stringify({ name: label, cookies }),
    });

    const data = await r.json().catch(() => ({}));
    if (!r.ok || data.ok === false) {
      return log(`Đồng bộ thất bại (HTTP ${r.status}): ${data.error || "Không xác định"}`, "bad");
    }

    await saveCfg();
    const acc = data.account || {};
    log(
      `✓ Đã đồng bộ thành công!\nTài khoản: ${acc.name || label || "Tự động"}\nSố cookie: ${
        acc.cookie_count || cookies.length
      }`,
      "ok"
    );
  } catch (e) {
    log(
      "Không kết nối được tới Tool: " +
        (e && e.message ? e.message : String(e)) +
        "\nHãy kiểm tra xem EM BÔNG AI Muse Studio đã mở trên máy tính chưa.",
      "bad"
    );
  } finally {
    $("go").disabled = false;
  }
}

$("go").addEventListener("click", run);
loadCfg();
