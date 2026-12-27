// 使い方: node make-image.mjs 20261227 [出力フォルダ]
// ../data/YYYYMMDD.json を読み、sizu-YYYYMMDD.png を書く（省くとこのフォルダ）。Google Chrome が要る。
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from "node:fs";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";

const here = dirname(fileURLToPath(import.meta.url));
const [ymd, outDir = here] = process.argv.slice(2);
if (!/^\d{8}$/.test(ymd ?? "")) throw new Error("日付を YYYYMMDD で渡してください");

const toMin = (t) => { const [h, m] = t.split(":").map(Number); return h * 60 + m; };
const day = JSON.parse(readFileSync(join(here, "../data", `${ymd}.json`), "utf8"));
const font = readFileSync(join(here, "fonts/Yomogi-Regular.ttf")).toString("base64");
const { activity: colors, perma: permaColors } = JSON.parse(readFileSync(join(here, "colors.json"), "utf8"));
let start = 0;
const blocks = day.activity.map((a) => {
  if (!colors[a.label]) console.warn(`色が未定義のラベル: ${a.label}（灰色で描く）`);
  const b = { start, end: toMin(a.time), label: a.label ?? "", rating: a.rating ?? 0, events: a.events ?? [], color: colors[a.label] ?? "#9A9486" };
  start = b.end;
  return b;
});

// 5軸がそろっている日だけ描く
const axes = Object.entries(permaColors).map(([key, color]) => ({ key, color, value: day.perma?.[key] }));
const perma = axes.every((a) => Number.isFinite(a.value)) ? axes : null;

const tmp = mkdtempSync(join(tmpdir(), "sizu-"));
try {
  const html = join(tmp, "draw.html");
  writeFileSync(html, `<!doctype html><meta charset="utf-8"><style>@font-face{font-family:Yomogi;src:url(data:font/ttf;base64,${font})}</style><body><script>window.INPUT=${JSON.stringify({ ymd, blocks, perma }).replace(/</g, "\\u003c")}</script><script>${readFileSync(join(here, "draw.js"), "utf8")}</script>`);
  const { stdout: dom } = await promisify(execFile)(CHROME, ["--headless=new", `--user-data-dir=${join(tmp, "chrome")}`, "--virtual-time-budget=60000", "--dump-dom", pathToFileURL(html).href], { maxBuffer: 1 << 29 });
  const png = dom.match(/<pre id="out">data:image\/png;base64,([^<]+)<\/pre>/);
  if (!png) throw new Error(`描画に失敗: ${dom.match(/<pre id="err">([\s\S]*?)<\/pre>/)?.[1] ?? "出力なし"}`);
  const out = join(outDir, `sizu-${ymd}.png`);
  writeFileSync(out, Buffer.from(png[1], "base64"));
  console.log(out);
} finally {
  rmSync(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}
