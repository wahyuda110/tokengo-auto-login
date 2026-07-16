const fs = require("fs");
const path = require("path");
const { chromium } = require("playwright");

const SIGNUP_URL = "https://dashboard.tokengo.com/sign-up?aff=LCpV";
const APIKEY_FILE = path.join(__dirname, "apikey.txt");
const ACCOUNT_JSON = path.join(__dirname, "account.json");
const AKUN_FILE = path.join(__dirname, "akun.txt");

function sleep(ms) { return new Promise((r) => setTimeout(r, ms)); }

function loadAccounts() {
  if (!fs.existsSync(AKUN_FILE)) return [];
  const raw = fs.readFileSync(AKUN_FILE, "utf-8").trim();
  if (!raw) return [];
  return raw.split(/\r?\n/).filter(Boolean).map((line) => {
    const [email, password] = line.split("|").map((s) => s.trim());
    return { email, password };
  });
}

function removeAccount(email) {
  const accounts = loadAccounts();
  const filtered = accounts.filter((a) => a.email !== email);
  fs.writeFileSync(AKUN_FILE, filtered.map((a) => `${a.email}|${a.password}`).join("\n") + (filtered.length ? "\n" : ""));
  console.log(`[OK] ${email} dihapus dari akun.txt`);
}

function saveApiKey(account, keyName, key) {
  // Append ke apikey.txt (akumulasi semua key)
  fs.appendFileSync(APIKEY_FILE, key + "\n");
  // Save account.json (overwrite dengan akun terakhir)
  fs.writeFileSync(ACCOUNT_JSON, JSON.stringify({ email: account.email, apiKeyName: keyName, apiKey: key, createdAt: new Date().toISOString() }, null, 2));
  console.log(`[APIKEY] ${account.email} => ${key}`);
  console.log(`[APIKEY] Disimpan ke apikey.txt`);
}

async function spamGoogleButton(page) {
  const start = Date.now();
  let clickCount = 0;
  while (Date.now() - start < 20000) {
    try {
      if (page.url().includes("accounts.google.com")) {
        console.log(`  -> Masuk Google setelah ${clickCount} klik!`);
        return true;
      }

      let clicked = false;

// Method 1: sign-in page selector #root > div.container... > form > div > button:nth-child(2)
    try {
      const btn = await page.$("#root > div.container.grid.h-svh.max-w-none.items-center.justify-center > div > div.flex.flex-col.rounded-xl.border.bg-card.py-6.text-card-foreground.shadow-sm.gap-4 > div:nth-child(2) > form > div > button:nth-child(2)");
      if (btn) {
        await btn.click();
        clicked = true;
        clickCount++;
      }
    } catch {}

    // Method 2: sign-up page selector button.inline-flex:nth-child(2)
      if (!clicked) {
        try {
          const loc = page.locator("button.inline-flex").nth(1);
          if (await loc.count() > 0) {
            await loc.click({ timeout: 2000 });
            clicked = true;
            clickCount++;
          }
        } catch {}
      }

      // Method 3: all inline-flex buttons, click index ke-2 (btns[1]), JANGAN btns[0]
      if (!clicked) {
        try {
          const btns = await page.$$("button.inline-flex");
          if (btns.length >= 2) {
            await btns[1].click();
            clicked = true;
            clickCount++;
          }
        } catch {}
      }

      // Method 4: full path selector — nth-child(2)
      if (!clicked) {
        try {
          await page.click("#root button.inline-flex:nth-child(2)", { timeout: 2000 });
          clicked = true;
          clickCount++;
        } catch {}
      }

      // Method 5: text-based — HANYA google, JANGAN github
      if (!clicked) {
        try {
          const allBtns = await page.$$("button");
          for (const b of allBtns) {
            const t = (await b.textContent()).toLowerCase();
            if (t.includes("google") && !t.includes("github")) {
              await b.click();
              clicked = true;
              clickCount++;
              break;
            }
          }
        } catch {}
      }

      if (!clicked && clickCount === 0 && Date.now() - start > 3000) {
        console.log(`  [!] Button Google tidak ditemukan, reload...`);
        await safeGoto(page, SIGNUP_URL, "Signup");
        await sleep(2000);
      }

      await sleep(300);
    } catch {}
  }
  console.log(`  -> ${clickCount} klik dalam 20 detik, belum masuk Google.`);
  return page.url().includes("accounts.google.com");
}

async function safeGoto(page, url, label = "") {
  for (let i = 0; i < 5; i++) {
    try {
      await page.goto(url, { waitUntil: "load", timeout: 15000 });
      return true;
    } catch (e) {
      console.log(`  [${label}] Goto retry ${i + 1}: ${e.message.substring(0, 50)}`);
      await sleep(3000);
    }
  }
  return false;
}
  async function typeEmail(page, email) {
  const emailInput = await page.waitForSelector(
    "#identifierId, input[type='email']",
    { visible: true, timeout: 15000 },
  );
  await emailInput.click({ clickCount: 3 });
  await emailInput.type(email);
  console.log(`  [Google] Email: ${email}`);
  await sleep(1000);
}

async function typePassword(page, password) {
  const passwordInput = await page.waitForSelector(
    "#password > div.aCsJod.oJeWuf > div > div.Xb9hP > input, input[type='password'], input[name='Passwd']",
    { visible: true, timeout: 45000 },
  );
  await sleep(1000);
  await passwordInput.type(password);
  console.log(`  [Google] Password OK`);
}

async function clickGoogleNext(page, selector, label) {
  await sleep(700);
  const button = await page.waitForSelector(selector, { visible: true, timeout: 10000 }).catch(() => null);
  if (button) {
    await button.evaluate((node) => node.scrollIntoView({ block: "center", inline: "center" }));
    await button.click();
    return;
  }
  // Fallback text "Next"/"Berikutnya"
  const clicked = await page.evaluate(() => {
    const labels = ["next", "berikutnya"];
    const buttons = Array.from(document.querySelectorAll("button, [role='button']"));
    const match = buttons.find((el) => {
      const text = (el.innerText || el.textContent || "").trim().toLowerCase();
      return labels.some((l) => text.includes(l));
    });
    if (!match) return false;
    match.scrollIntoView({ block: "center", inline: "center" });
    match.click();
    return true;
  }).catch(() => false);
  if (!clicked) throw new Error(label + " button not found: " + page.url());
}

async function clickIfVisible(page, selector, timeout = 5000) {
  const element = await page.waitForSelector(selector, { visible: true, timeout }).catch(() => null);
  if (!element) return false;
  await element.evaluate((node) => node.scrollIntoView({ block: "center", inline: "center" }));
  await element.click();
  return true;
}

async function approveGoogleAccess(page) {
  console.log("  [Google] Checking consent step...");

  const understood = await clickIfVisible(page, "#gaplustosNext > div > button > div.VfPpkd-RLmnJb", 7000);
  if (understood) {
    console.log("  [Google] Clicked I Understand.");
    await sleep(1500);
  } else {
    console.log("  [Google] I Understand not shown, continuing.");
  }

  console.log("  [Google] Clicking Continue/Approve...");

  // Selector dari user: #yDmH0d > c-wiz > main > div.JYXaTc.F8PBrb > div > div > div:nth-child(2) > div > div > button > div.VfPpkd-RLmnJb
  const jyApproved = await clickIfVisible(page, "#yDmH0d > c-wiz > main > div.JYXaTc.F8PBrb > div > div > div:nth-child(2) > div > div > button > div.VfPpkd-RLmnJb", 15000);
  if (jyApproved) return;

  const approved = await clickIfVisible(page, "#submit_approve_access button", 15000);
  if (approved) return;

  const approvedOld = await clickIfVisible(page, "#submit_approve_access > div > button > div.VfPpkd-RLmnJb", 5000);
  if (approvedOld) return;

  // Fallback text Continue / Allow
  try {
    await page.evaluate(() => {
      const btns = document.querySelectorAll("button, [role='button']");
      const labels = ["continue", "lanjutkan"];
      for (const lbl of labels) {
        const match = Array.from(btns).find((b) => {
          const t = (b.innerText || b.textContent || "").trim().toLowerCase();
          return t.includes(lbl);
        });
        if (match) { match.click(); return true; }
      }
      throw new Error("not found");
    });
  } catch {
    try {
      await page.evaluate(() => {
        const btns = document.querySelectorAll("button, [role='button']");
        const match = Array.from(btns).find((b) => {
          const t = (b.innerText || b.textContent || "").trim().toLowerCase();
          return t.includes("allow");
        });
        if (match) { match.click(); return; }
        throw new Error("not found");
      });
    } catch {
      console.log("  [Google] WARN: No Continue/Allow button found");
    }
  }
}

async function googleLogin(page, email, password) {
  const url = page.url();
  console.log(`  [Google] ${url.substring(0, 80)}`);

  const pathname = new URL(url).pathname;
  if (pathname.includes("signin/oauth/id")) {
    console.log("  [Google] oauth/id page, klik Continue...");
    await sleep(2000);
    await clickIfVisible(page, "#yDmH0d > c-wiz > main > div.JYXaTc.F8PBrb > div > div > div:nth-child(2) > div > div > button > span", 10000);
    await sleep(3000);
    return;
  }
  if (pathname.includes("accountchooser")) {
    await sleep(2000);
    try { await page.click("div.yAlK0b", { timeout: 10000 }); } catch {}
    await sleep(2000);
    return;
  }

  // Coba password dulu (timeout pendek)
  const passEl = await page.waitForSelector(
    "#password > div.aCsJod.oJeWuf > div > div.Xb9hP > input, input[type='password'], input[name='Passwd']",
    { visible: true, timeout: 3000 }
  ).catch(() => null);

  if (passEl) {
    console.log("  [Google] Password found, typing...");
    await sleep(1000);
    await passEl.type(password);
    console.log("  [Google] Password OK");

    console.log("  [Google] Clicking Next (password)...");
    await sleep(700);
    const pwNext = await page.waitForSelector("#passwordNext button", { visible: true, timeout: 10000 }).catch(() => null);
    if (pwNext) {
      await pwNext.click();
    } else {
      await page.evaluate(() => {
        const btns = document.querySelectorAll("button, [role='button']");
        const m = Array.from(btns).find(b => ["next", "berikutnya"].includes((b.textContent || "").trim().toLowerCase()));
        if (m) m.click();
      });
    }
    await sleep(3000);
    await approveGoogleAccess(page);
    return;
  }

  // Coba email
  const emailEl = await page.waitForSelector(
    "#identifierId, input[type='email']",
    { visible: true, timeout: 3000 }
  ).catch(() => null);

  if (emailEl) {
    console.log(`  [Google] Email found, typing: ${email}`);
    await emailEl.click({ clickCount: 3 });
    await emailEl.type(email);
    await sleep(1000);

    console.log("  [Google] Clicking Next (email)...");
    const emailNext = await page.waitForSelector("#identifierNext button", { visible: true, timeout: 10000 }).catch(() => null);
    if (emailNext) {
      await emailNext.click();
    } else {
      await page.evaluate(() => {
        const btns = document.querySelectorAll("button, [role='button']");
        const m = Array.from(btns).find(b => {
          const t = (b.textContent || "").trim().toLowerCase();
          return t === "next" || t === "berikutnya";
        });
        if (m) m.click();
      });
    }
    await sleep(2500);
    return;
  }

  // No fields, try approve
  console.log("  [Google] No fields, trying approve...");
  await approveGoogleAccess(page);
}

async function createApiKey(page, account) {
  const keyName = "AutoKey-" + Date.now();
  console.log(`\n  [API Key] Navigasi ke /api-keys...`);

  // Retry navigation, halaman mungkin redirect karena OAuth masih processing
  for (let i = 0; i < 10; i++) {
    try {
      await safeGoto(page, "https://dashboard.tokengo.com/api-keys", "API Keys Init");
      break;
    } catch (e) {
      console.log(`  [API Key] Nav retry ${i + 1}: ${e.message.substring(0, 60)}`);
      await sleep(3000);
    }
  }
  await sleep(3000);

  // Klik tombol "New API Key"
  console.log(`  [API Key] Klik New API Key...`);
  let newBtnClicked = false;
  for (let i = 0; i < 10; i++) {
    try {
      // Selector spesifik dari user
      const btn = await page.$("main > div.flex.flex-wrap.items-end.justify-between.gap-2 > button");
      if (btn) {
        await btn.click();
        newBtnClicked = true;
        break;
      }
      // Fallback: cari button dengan text "New API Key"
      const allBtns = await page.$$("button");
      for (const b of allBtns) {
        const t = (await b.textContent()).toLowerCase();
        if (t.includes("new") && t.includes("api")) {
          await b.click();
          newBtnClicked = true;
          break;
        }
      }
      if (newBtnClicked) break;
    } catch {}
    await sleep(1000);
  }
  if (!newBtnClicked) {
    console.log(`  [API Key] Tombol New API Key tidak ditemukan!`);
    return null;
  }
  await sleep(2000);

  // Isi nama
  console.log(`  [API Key] Isi nama: ${keyName}`);
  try {
    await page.waitForSelector("#name", { timeout: 10000 });
    await page.click("#name");
    await page.keyboard.type(keyName, { delay: 30 });
  } catch {
    console.log(`  [API Key] Input #name tidak ditemukan!`);
    return null;
  }
  await sleep(500);

  // Klik Create — 1x saja
  console.log(`  [API Key] Klik Create...`);
  try {
    const createBtn = await page.$("div.flex.flex-col-reverse.gap-2 > button.bg-primary");
    if (createBtn) {
      await createBtn.click();
    } else {
      const allBtns = await page.$$("button");
      for (const b of allBtns) {
        const t = (await b.textContent()).toLowerCase().trim();
        if (t === "create" || t.includes("create")) {
          await b.click();
          break;
        }
      }
    }
  } catch {}
  await sleep(3000);

  // Refresh halaman API Keys
  console.log(`  [API Key] Refresh /api-keys...`);
  await safeGoto(page, "https://dashboard.tokengo.com/api-keys", "API Keys Init");
  await sleep(3000);

  // Klik tombol action (3 titik) #radix-_r_1j_ lalu copy #radix-_r_1b_ > div:nth-child(4)
  // Retry sampai dapat key, kalau 429 coba terus
  let apiKey = null;
  for (let retry = 0; retry < 50; retry++) {
    console.log(`  [API Key] Attempt ${retry + 1} - klik action + copy...`);

    try {
      if (retry > 0) {
        await safeGoto(page, "https://dashboard.tokengo.com/api-keys", "API Keys Init");
        await sleep(3000);
      }

      let actionClicked = false;
      let copyClicked = false;

      // Method 1: klik tombol action di tabel (tr > td > div > button:nth-child(2))
      const actionBtn = await page.$("tr:nth-child(1) > td:nth-child(2) > div > button:nth-child(2)");
      if (actionBtn) {
        await actionBtn.click();
        actionClicked = true;
        await sleep(1000);
        // Klik copy button:nth-child(3)
        const copyBtn = await page.$("tr:nth-child(1) > td:nth-child(2) > div > button:nth-child(3)");
        if (copyBtn) {
          await copyBtn.click();
          copyClicked = true;
          console.log(`  [API Key] Action + Copy via table buttons`);
        }
      }

      // Method 2: radix menu
      if (!actionClicked) {
        const radixSelectors = ["#radix-_r_1j_", "#radix-_r_1k_", "#radix-_r_1g_"];
        for (const sel of radixSelectors) {
          try {
            const btn = await page.$(sel);
            if (btn) { await btn.click(); actionClicked = true; break; }
          } catch {}
        }
      }
      if (!actionClicked) {
        const ariaBtns = await page.$$("[aria-haspopup='menu']");
        for (const b of ariaBtns) { await b.click(); actionClicked = true; break; }
      }
      if (!actionClicked) {
        const radixBtns = await page.$$("[id^='radix-_r_']");
        for (const b of radixBtns) {
          const tag = await b.evaluate(el => el.tagName);
          if (tag === "BUTTON") { await b.click(); actionClicked = true; break; }
        }
      }

      if (!actionClicked) {
        console.log(`  [API Key] Tombol action tidak ditemukan, retry...`);
        await sleep(2000);
        continue;
      }

      await sleep(1500);

      if (!copyClicked) {
        const copySelectors = ["#radix-_r_1b_ > div:nth-child(4)", "#radix-_r_1h_ > div:nth-child(4)"];
        for (const sel of copySelectors) {
          try {
            const item = await page.$(sel);
            if (item) { await item.click(); copyClicked = true; break; }
          } catch {}
        }
      }
      if (!copyClicked) {
        const menuItems = await page.$$("[role='menuitem'], [role='menu'] div, [role='menu'] button");
        for (const item of menuItems) {
          const t = (await item.textContent()).toLowerCase();
          if (t.includes("copy")) { await item.click(); copyClicked = true; break; }
        }
      }

      if (copyClicked) {
        await sleep(2000);
      }

      // Coba ambil key dari page
      const text = await page.evaluate(() => document.body.innerText);
      const match = text.match(/[A-Za-z0-9]{40,}/);
      if (match) {
        apiKey = match[0];
        console.log(`  [API Key] KEY DITEMUKAN: ${apiKey.substring(0, 16)}...`);
        break;
      }

      // Fallback: API langsung
      const list = await page.evaluate(async () => {
        const r = await fetch("/api/token/?p=1&page_size=100");
        return await r.json();
      }).catch(() => null);

      if (list) {
        const tokens = list?.data?.tokens || list?.data?.items || list?.data || [];
        const match2 = (Array.isArray(tokens) ? tokens : []).find((t) => t.name === keyName);
        if (match2) {
          const keyResult = await page.evaluate(async (id) => {
            const r = await fetch(`/api/token/${id}/key`, { method: "POST" });
            return await r.json();
          }, match2.id).catch(() => null);
          if (keyResult?.data?.key) {
            apiKey = keyResult.data.key;
            console.log(`  [API Key] KEY via API: ${apiKey.substring(0, 16)}...`);
            break;
          }
        }
      }

      console.log(`  [API Key] Belum dapat key, retry...`);
      await sleep(3000);
    } catch (err) {
      console.log(`  [API Key] Error: ${err.message.substring(0, 60)}`);
      await sleep(3000);
    }
  }

  if (apiKey) {
    console.log(`  [API Key] KEY: ${apiKey}`);
    return { name: keyName, key: apiKey };
  }

  console.log(`  [API Key] Gagal dapat key setelah 50 retry!`);
  return null;
}

async function run(browser, account) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 1024 } });
  const page = await ctx.newPage();

  let attempt = 0;
  let errorCount = 0;
  page.on("console", (msg) => {
    if (msg.type() === "error") {
      const text = msg.text();
      if (text.includes("429") || text.includes("OAuth") || text.includes("failed")) {
        errorCount++;
        console.log(`  [PAGE ERROR #${errorCount}] ${text.substring(0, 100)}`);
      }
    }
  });

  await safeGoto(page, SIGNUP_URL, "Signup");

  attempt = 0;
  while (true) {
    attempt++;
    const url = page.url();

    if (url.includes("accounts.google.com")) {
      console.log(`  #${attempt} Google login...`);
      await googleLogin(page, account.email, account.password);
      await sleep(3000);
      continue;
    }

    if (url === "https://dashboard.tokengo.com/" || url === "https://dashboard.tokengo.com") {
      console.log(`  #${attempt} LOGIN SUKSES! Create API key...`);
      const key = await createApiKey(page, account);
      if (key) {
        saveApiKey(account, key.name, key.key);
        removeAccount(account.email);
        await ctx.close();
        return true;
      }
      console.log(`  #${attempt} API key gagal, retry...`);
      continue;
    }

    if (url.includes("api-keys")) {
      console.log(`  #${attempt} Di API Keys, create...`);
      const key = await createApiKey(page, account);
      if (key) {
        saveApiKey(account, key.name, key.key);
        removeAccount(account.email);
        await ctx.close();
        return true;
      }
      console.log(`  #${attempt} API key gagal, retry...`);
      continue;
    }

    if (url.includes("oauth/google")) {
      console.log(`  #${attempt} OAuth callback...`);
      for (let i = 0; i < 30; i++) {
        const u = page.url();
        if (u === "https://dashboard.tokengo.com/" || u === "https://dashboard.tokengo.com" || u.includes("api-keys")) break;
        await sleep(1000);
      }
      continue;
    }

    if (url.includes("sign-in") || url.includes("sign-up") || url.includes("dashboard.tokengo.com")) {
      try {
        const text = await page.evaluate(() => document.body.innerText);
        if (text.includes("Authorization failed") || text.includes("Auth failed")) {
          console.log(`  #${attempt} AUTH FAILED! Ulang dari sign-up...`);
          await safeGoto(page, SIGNUP_URL, "Signup");
          await sleep(2000);
        }
      } catch {}

      console.log(`  #${attempt} Spam Google button...`);
      const ok = await spamGoogleButton(page);
      if (ok) continue;

      console.log(`  #${attempt} 20 detik gagal, refresh signup...`);
      await safeGoto(page, SIGNUP_URL, "Signup");
      await sleep(2000);
      continue;
    }

    await sleep(2000);
  }
}

(async () => {
  let accounts = loadAccounts();
  if (!accounts.length) { console.error("akun.txt kosong!"); process.exit(1); }
  console.log(`${accounts.length} akun di akun.txt`);

  const browser = await chromium.launch({
    headless: false,
    args: ["--no-sandbox", "--disable-blink-features=AutomationControlled", "--window-size=1280,1024"],
  });

  while (true) {
    accounts = loadAccounts();
    if (!accounts.length) { console.log("\n=== SEMUA AKUN SELESAI ==="); break; }
    await run(browser, accounts[0]);
  }

  await browser.close();
})();