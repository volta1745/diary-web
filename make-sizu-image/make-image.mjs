// 使い方: node make-image.mjs [--week] 20261227 [出力フォルダ]
// ../data/YYYYMMDD.json を読み、sizu-YYYYMMDD.png を書く（省くとこのフォルダ）。Google Chrome が要る。
// --week は、その日を含む月曜〜日曜を1枚にして weekly/sizu-week-月曜-日曜.png を書く。一言は日本語のものだけ載せる。
// private.json（{"YYYYMMDD": {"元の一言の全文": "載せる文"}}）にある一言は、どちらの画像でも言い換える。空なら載せない。
import { closeSync, existsSync, mkdirSync, openSync, readFileSync, writeFileSync, mkdtempSync, rmSync } from "node:fs";
import { spawn } from "node:child_process";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";

const here = dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2), week = args[0] === "--week";
if (week) args.shift();
const [ymd, outDir = week ? join(here, "weekly") : here] = args;
if (!/^\d{8}$/.test(ymd ?? "")) throw new Error("日付を YYYYMMDD で渡してください");

const PERMA_MIN_DAYS = 4; // 週の平均は、PERMAがこの日数以上ある週だけ描く
const toMin = (t) => { const [h, m] = t.split(":").map(Number); return h * 60 + m; };
const fileOf = (d) => join(here, "../data", `${d}.json`);
const privateFile = join(here, "private.json");
const edits = existsSync(privateFile) ? JSON.parse(readFileSync(privateFile, "utf8")) : {};
// 日記を読み、一言をそろえる。古い形式の note も、その区間の一言として扱うのは週だけ
const read = (d) => {
  const day = JSON.parse(readFileSync(fileOf(d), "utf8")), edit = edits[d] ?? {}, rest = new Set(Object.keys(edit));
  day.activity = day.activity.map((a) => ({
    ...a,
    events: [...(a.events ?? []), ...(week && a.note ? [a.note] : [])].map((t) => t.trim()).map((t) => { rest.delete(t); return edit[t] ?? t; })
      .filter((t) => t && (!week || /[\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Han}]/u.test(t))),
  }));
  if (rest.size) throw new Error(`private.json の一言が日記に見つからない（${d}）: ${[...rest].join(" / ")}`);
  return day;
};
const font = readFileSync(join(here, "fonts/Yomogi-Regular.ttf")).toString("base64");
const { activity: colors, perma: permaColors } = JSON.parse(readFileSync(join(here, "colors.json"), "utf8"));
const blocksOf = (day) => {
  let start = 0;
  return day.activity.map((a) => {
    if (!colors[a.label]) console.warn(`色が未定義のラベル: ${a.label}（灰色で描く）`);
    const b = { start, end: toMin(a.time), label: a.label ?? "", rating: a.rating ?? 0, events: a.events ?? [], color: colors[a.label] ?? "#9A9486" };
    start = b.end;
    return b;
  });
};
// 5軸がそろっている日だけ使う
const axesOf = (day) => {
  const axes = Object.entries(permaColors).map(([key, color]) => ({ key, color, value: day.perma?.[key] }));
  return axes.every((a) => Number.isFinite(a.value)) ? axes : null;
};

function dayInput() {
  const day = read(ymd);
  return { name: ymd, input: { ymd, blocks: blocksOf(day), perma: axesOf(day) } };
}
function weekInput() {
  const mon = new Date(Date.UTC(+ymd.slice(0, 4), +ymd.slice(4, 6) - 1, +ymd.slice(6)));
  mon.setUTCDate(mon.getUTCDate() - ((mon.getUTCDay() + 6) % 7));
  const dates = Array.from({ length: 7 }, (_, i) => new Date(+mon + i * 864e5).toISOString().slice(0, 10).replaceAll("-", ""));
  const raw = dates.map((d) => {
    if (existsSync(fileOf(d))) return read(d);
    console.warn(`データが無い日: ${d}（no data と書く）`);
    return { activity: [] };
  });
  const days = raw.map((day, i) => ({ ymd: dates[i], blocks: blocksOf(day) }));
  const rated = raw.map(axesOf).filter(Boolean);
  const perma = rated.length < PERMA_MIN_DAYS ? null : rated[0].map((a, i) => ({ ...a, value: rated.reduce((s, r) => s + r[i].value, 0) / rated.length }));
  if (!perma) console.warn(`PERMAは${rated.length}日分なので、グラフを省く`);
  return { name: `week-${dates[0]}-${dates[6]}`, input: { ymd: dates[0], days, perma, permaDays: rated.length } };
}
const { name, input } = week ? weekInput() : dayInput();

const tmp = mkdtempSync(join(tmpdir(), "sizu-"));
try {
  const html = join(tmp, "draw.html");
  writeFileSync(html, `<!doctype html><meta charset="utf-8"><style>@font-face{font-family:Yomogi;src:url(data:font/ttf;base64,${font})}</style><body><script>window.INPUT=${JSON.stringify(input).replace(/</g, "\\u003c")}</script>${["draw-week.js", "draw.js"].map((f) => `<script>${readFileSync(join(here, f), "utf8")}</script>`).join("")}`);
  // Chromeの補助プロセスが後に残ってパイプを離さないことがあるので、出力はファイルで受け、本体の終了だけを待つ
  const domFile = join(tmp, "dom.html"), fd = openSync(domFile, "w");
  await new Promise((ok, ng) => {
    const p = spawn(CHROME, ["--headless=new", `--user-data-dir=${join(tmp, "chrome")}`, "--virtual-time-budget=60000", "--dump-dom", pathToFileURL(html).href], { stdio: ["ignore", fd, "ignore"], timeout: 60000 });
    p.on("error", ng);
    p.on("exit", (code, signal) => (code === 0 ? ok() : ng(new Error(`Chromeが異常終了: ${signal ?? code}`))));
  }).finally(() => closeSync(fd));
  const dom = readFileSync(domFile, "utf8");
  const png = dom.match(/<pre id="out">data:image\/png;base64,([^<]+)<\/pre>/);
  if (!png) throw new Error(`描画に失敗: ${dom.match(/<pre id="err">([\s\S]*?)<\/pre>/)?.[1] ?? "出力なし"}`);
  mkdirSync(outDir, { recursive: true });
  const out = join(outDir, `sizu-${name}.png`);
  writeFileSync(out, Buffer.from(png[1], "base64"));
  console.log(out);
} finally {
  rmSync(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}
