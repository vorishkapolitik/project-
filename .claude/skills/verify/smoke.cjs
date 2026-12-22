// Открывает оба приложения в браузере и проходит основные шаги.
// Запуск: node .claude/skills/verify/smoke.cjs <папка для скриншотов>
const { chromium, devices } = require("playwright");
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");

const ROOT = path.resolve(__dirname, "../../..");
const OUT = process.argv[2];
if (!OUT) {
  console.error("Укажите папку для скриншотов");
  process.exit(1);
}
for (const f of ["beers.json", "detox.json"]) {
  if (!fs.existsSync(path.join(ROOT, "data", f))) {
    console.error(`Нет data/${f}: сначала запустите сборщики цен (см. SKILL.md)`);
    process.exit(1);
  }
}
fs.mkdirSync(OUT, { recursive: true });

const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".json": "application/json" };
const server = http.createServer((req, res) => {
  let p = path.join(ROOT, decodeURIComponent(new URL(req.url, "http://x").pathname));
  if (p.endsWith(path.sep)) p += "index.html";
  fs.readFile(p, (err, body) => {
    res.writeHead(err ? 404 : 200, { "Content-Type": TYPES[path.extname(p)] || "application/octet-stream" });
    res.end(err ? "" : body);
  });
});

let failed = 0;
async function step(name, fn) {
  try {
    const note = await fn();
    console.log(`✓ ${name}${note ? `: ${note}` : ""}`);
  } catch (e) {
    failed++;
    console.log(`✗ ${name}: ${e.message.split("\n")[0]}`);
  }
}
const must = (ok, msg) => {
  if (!ok) throw new Error(msg);
};

(async () => {
  await new Promise((r) => server.listen(0, r));
  const base = `http://localhost:${server.address().port}`;
  const browser = await chromium.launch();
  const context = await browser.newContext({ ...devices["Pixel 7"], locale: "ru-RU" });
  context.setDefaultTimeout(10_000);
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const shot = (name) => page.screenshot({ path: path.join(OUT, `${name}.png`) });

  await step("Пивомер: список", async () => {
    await page.goto(`${base}/`);
    await page.locator(".list .item").first().waitFor();
    await shot("home");
    return `${await page.locator(".list .item").count()} позиций`;
  });
  await step("поиск «хайнекен»", async () => {
    await page.fill("#q", "хайнекен");
    await page.locator(".list .item", { hasText: /heineken/i }).first().waitFor();
    const first = await page.locator(".list .item .name").first().innerText();
    must(/heineken/i.test(first), `первым нашёлся «${first}»`);
    return first;
  });
  await step("карточка пива", async () => {
    await page.locator(".list .item").first().click();
    await page.locator(".hero h1").waitFor();
    must((await page.locator("#view").innerText()).includes("₴"), "нет цены");
    await shot("beer");
  });
  await step("неизвестный штрихкод", async () => {
    await page.goto(`${base}/#/b/1`);
    await page.locator("#view .notice").waitFor();
    await shot("unknown");
  });
  await step("английский язык", async () => {
    await page.goto(`${base}/#/`);
    await page.click('[data-lang="en"]');
    await page.waitForFunction(() => document.documentElement.lang === "en");
    const ph = await page.getAttribute("#q", "placeholder");
    must(!/[а-яіїє]/i.test(ph.replace(/Оболонь/g, "")), `не переведено: ${ph}`);
  });
  await step("Detox: таблица", async () => {
    await page.goto(`${base}/detox/`);
    await page.locator("table tbody tr").first().waitFor();
    await shot("detox");
    return `${await page.locator("table tbody tr").count()} строк`;
  });
  await step("нет ошибок в консоли", async () => must(!errors.length, errors.join("; ")));

  await browser.close();
  server.close();
  process.exit(failed ? 1 : 0);
})();
