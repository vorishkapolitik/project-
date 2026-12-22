// Быстрая проверка перед PR: синтаксис, JSON, офлайн-файлы, переводы, поиск.
// Запуск: node scripts/check.mjs   (Node 22+, без зависимостей и без интернета)

import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { readFile, readdir } from "node:fs/promises";
import { promisify } from "node:util";
import { fileURLToPath } from "node:url";

const run = promisify(execFile);
const ROOT = fileURLToPath(new URL("../", import.meta.url));
process.chdir(ROOT);

const text = (f) => readFile(f, "utf8");
const list = async (dir, ext) => (await readdir(dir)).filter((f) => ext.test(f)).map((f) => `${dir}/${f}`);

const APPS = [
  { dir: ".", js: "js", i18n: "js/i18n.js" },
  { dir: "detox", js: "detox", i18n: "detox/i18n.js" },
];

const checks = {
  async "синтаксис JS"() {
    const files = ["sw.js", ...(await list("js", /\.js$/)), ...(await list("detox", /\.js$/)), ...(await list("scripts", /\.mjs$/))];
    const errors = await Promise.all(
      files.map(async (f) => {
        // `node --check файл.js` молча пропускает ошибки в ES-модулях, поэтому тип указываем явно
        const type = f.endsWith("sw.js") ? "commonjs" : "module";
        const p = run(process.execPath, [`--input-type=${type}`, "--check", "-"]);
        p.child.stdin.end(await text(f));
        return p.then(() => null, (e) => `${f}: ${e.stderr.trim()}`);
      })
    );
    return errors.filter(Boolean);
  },

  async "JSON"() {
    const errors = [];
    for (const f of ["manifest.webmanifest", "detox/manifest.webmanifest", "detox/config.json"]) {
      try {
        JSON.parse(await text(f));
      } catch (e) {
        errors.push(`${f}: ${e.message}`);
      }
    }
    return errors;
  },

  // Один отсутствующий файл в addAll() срывает установку service worker целиком,
  // а модуль, которого нет в списке, не откроется без интернета.
  async "офлайн-файлы"() {
    const errors = [];
    for (const { dir, js } of APPS) {
      const sw = await text(`${dir}/sw.js`);
      const block = sw.match(/SHELL_FILES = \[([\s\S]*?)\]/)?.[1] ?? sw.match(/addAll\(\[([\s\S]*?)\]/)?.[1];
      if (!block) {
        errors.push(`${dir}/sw.js: не нашёл список файлов`);
        continue;
      }
      const cached = [...block.matchAll(/"([^"]+)"/g)].map((m) => m[1]);
      for (const f of cached) if (!existsSync(`${dir}/${f}`)) errors.push(`${dir}/sw.js: файла ${f} нет`);
      for (const f of await list(js, /\.js$/)) {
        const rel = dir === "." ? f : f.slice(dir.length + 1);
        if (rel !== "sw.js" && !cached.includes(rel)) errors.push(`${dir}/sw.js: в списке нет ${rel}`);
      }
    }
    return errors;
  },

  async "переводы uk / ru / en"() {
    const errors = [];
    for (const { i18n } of APPS) {
      const src = (await text(i18n)).replace(/^export /gm, "");
      const dict = new Function("navigator", "localStorage", `${src}; return DICT;`)({ languages: [] }, { getItem: () => null });
      const langs = Object.keys(dict);
      const all = new Set(langs.flatMap((l) => Object.keys(dict[l])));
      for (const l of langs) for (const k of all) if (!(k in dict[l])) errors.push(`${i18n}: в ${l} нет ключа ${k}`);
    }
    return errors;
  },

  async "поиск"() {
    const { BeerIndex } = await import("../js/search.js");
    const beers = [
      { ean: "1", title: "Пиво Heineken світле 5% 0,5л", brand: "Heineken", min: 50 },
      { ean: "2", title: "Пиво Чернігівське світле 4,6% 0,5л", brand: "Чернігівське", min: 30 },
      { ean: "3", title: "Пиво Львівське 1715 4,7% 0,5л", brand: "Львівське", min: 35 },
    ];
    const index = new BeerIndex(beers);
    const errors = [];
    const expect = (what, got, want) => got !== want && errors.push(`${what}: нашёл ${got}, ожидал ${want}`);
    expect("«хайнекен»", index.search("хайнекен")[0]?.beer.ean, "1");
    expect("«чернигов»", index.search("чернигов")[0]?.beer.ean, "2");
    expect("«абракадабра»", index.search("абракадабра")[0]?.beer.ean, undefined);
    expect("этикетка с ошибками", index.matchLabel("LVIVSKE 17l5\nпиво світле")[0]?.beer.ean, "3");
    return errors;
  },
};

let failed = 0;
for (const [name, check] of Object.entries(checks)) {
  let errors;
  try {
    errors = await check();
  } catch (e) {
    errors = [e.stack];
  }
  console.log(`${errors.length ? "✗" : "✓"} ${name}`);
  for (const e of errors) console.error(`  ${name}: ${e}`);
  failed += errors.length;
}
console.log(failed ? `Ошибок: ${failed}` : "Всё в порядке");
process.exit(failed ? 1 : 0);
