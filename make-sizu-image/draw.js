// ブラウザの中で動く描画。make-image.mjs から呼ばれる。
const { ymd, blocks, perma } = window.INPUT;
const S = window.INPUT.days ? 1.5 : 2, INK = "#4a4642", FONT = "Yomogi";

// 同じ日なら、毎回同じ絵になる乱数
let seed = Number(ymd) * 7 + 65;
const rnd = () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const jit = (a) => (rnd() * 2 - 1) * a;
const hm = (m) => `${Math.floor(m / 60)}:${String(m % 60).padStart(2, "0")}`;

function layer(W, H) {
  const c = document.createElement("canvas");
  c.width = W * S; c.height = H * S;
  const g = c.getContext("2d", { willReadFrequently: true });
  g.scale(S, S); g.lineCap = g.lineJoin = "round";
  return g;
}

// ---- 紙の目。弱く塗った所ほど、紙の凹みに色が乗らず白く抜ける ----
const N = 512;
const tooth = (() => {
  const out = new Float32Array(N * N);
  for (const [cell, amp] of [[2, 0.5], [4, 0.35], [16, 0.15]]) {
    const n = N / cell, v = Float32Array.from({ length: n * n }, rnd);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const fx = x / cell, fy = y / cell, x0 = fx | 0, y0 = fy | 0, a = fx - x0, b = fy - y0, x1 = (x0 + 1) % n, y1 = (y0 + 1) % n;
      out[y * N + x] += amp * ((v[y0 * n + x0] * (1 - a) + v[y0 * n + x1] * a) * (1 - b) + (v[y1 * n + x0] * (1 - a) + v[y1 * n + x1] * a) * b);
    }
  }
  return out;
})();
function grain(g, strength) {
  const { width: w, height: h } = g.canvas, im = g.getImageData(0, 0, w, h), d = im.data;
  for (let y = 0, i = 3; y < h; y++) for (let x = 0; x < w; x++, i += 4) {
    if (!d[i]) continue;
    const a = d[i] / 255, t = (tooth[(y % N) * N + (x % N)] - 0.5) * strength + 0.42;
    const k = Math.min(1, Math.max(0, (a - t + 0.24) / 0.48));
    d[i] = 255 * a * (0.12 + 0.88 * k * k * (3 - 2 * k));
  }
  g.putImageData(im, 0, 0);
}

// ---- 手で引いた形 ----
function rectPts(x, y, w, h, r, tail) {
  r = Math.min(r, h / 2, w / 2);
  const p = [], line = (x0, y0, x1, y1) => { const n = Math.max(1, Math.round(Math.hypot(x1 - x0, y1 - y0) / 26)); for (let i = 0; i < n; i++) p.push([x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n]); };
  const arc = (cx, cy, a) => { for (let i = 0; i < 4; i++) { const t = a + (i / 4) * Math.PI / 2; p.push([cx + r * Math.cos(t), cy + r * Math.sin(t)]); } };
  line(x + r, y, x + w - r, y); arc(x + w - r, y + r, -Math.PI / 2);
  line(x + w, y + r, x + w, y + h - r); arc(x + w - r, y + h - r, 0);
  line(x + w - r, y + h, x + r, y + h); arc(x + r, y + h - r, Math.PI / 2);
  if (tail) {
    const m = Math.min(y + h - r - 10, Math.max(y + r + 10, tail[1]));
    line(x, y + h - r, x, m + 10);
    p.push([x, m + 10], [x, m + 10], [tail[0], tail[1]], [tail[0], tail[1]], [tail[0], tail[1]], [x, m - 10], [x, m - 10]);
    line(x, m - 10, x, y + r);
  } else line(x, y + h - r, x, y + r);
  arc(x + r, y + r, Math.PI);
  return p;
}
function wobble(pts, amp) {
  const q = pts.map(([x, y], i) => { const same = i && pts[i - 1][0] === x && pts[i - 1][1] === y; return same ? null : [x + jit(amp), y + jit(amp)]; });
  q.forEach((v, i) => { if (!v) q[i] = q[i - 1]; });
  const p = new Path2D(), mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  p.moveTo(...mid(q[q.length - 1], q[0]));
  q.forEach((v, i) => p.quadraticCurveTo(...v, ...mid(v, q[(i + 1) % q.length])));
  p.closePath();
  return p;
}

// 色鉛筆の往復で面を塗る
function hatch(g, box, path, color, { angle, gap, width, alpha, len }) {
  const [x, y, w, h] = box, cx = x + w / 2, cy = y + h / 2, R = Math.hypot(w, h) / 2 + 10;
  g.save(); g.clip(path); g.translate(cx, cy); g.rotate(angle); g.lineCap = "butt";
  for (let v = -R; v < R; v += gap * (0.75 + rnd() * 0.5)) {
    for (let u = -R - rnd() * len; u < R;) {
      const l = len * (0.7 + rnd() * 0.6);
      const f = g.createLinearGradient(u, 0, u + l, 0); // 両端は力を抜く
      f.addColorStop(0, color + "00"); f.addColorStop(0.3, color); f.addColorStop(0.7, color); f.addColorStop(1, color + "00");
      g.strokeStyle = f; g.globalAlpha = alpha * (0.7 + rnd() * 0.45); g.lineWidth = width * (0.75 + rnd() * 0.5);
      g.beginPath(); g.moveTo(u, v + jit(1.5)); g.quadraticCurveTo(u + l / 2, v + jit(3), u + l, v + jit(1.5)); g.stroke();
      u += l * 0.7;
    }
  }
  g.restore();
}
function outline(g, pts, color, width, alpha, times = 2) {
  g.save(); g.strokeStyle = color;
  for (let i = 0; i < times; i++) { g.globalAlpha = alpha; g.lineWidth = width * (0.8 + rnd() * 0.4); g.stroke(wobble(pts, 1.1)); }
  g.restore();
}

// ---- 手書きの字 ----
// ラベルの色を、色味は変えずに、白い紙の上で読める濃さまで下げる
function inkOf(hex, contrast = 5) {
  let c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const vivid = Math.max(...c) - Math.min(...c) > 0.2;
  const lum = () => c.map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((a, v, i) => a + v * [0.2126, 0.7152, 0.0722][i], 0);
  while (1.05 / (lum() + 0.05) < contrast) c = c.map((v) => (vivid ? Math.max(0, v - 0.01) : v * 0.99)); // 灰色系は比率で下げないと緑に寄る
  return `rgb(${c.map((v) => Math.round(v * 255)).join(",")})`;
}
const font = (g, size) => { g.font = `${size}px ${FONT}`; };
function write(g, text, x, y, size, color, { align = "left", press = 0.7 } = {}) {
  g.save(); font(g, size); g.textBaseline = "alphabetic"; g.fillStyle = g.strokeStyle = color;
  if (align !== "left") x -= g.measureText(text).width * (align === "right" ? 1 : 0.5);
  for (const ch of text) {
    g.save(); g.translate(x + jit(0.4), y + jit(size * 0.025)); g.rotate(jit(0.03));
    g.fillText(ch, 0, 0);
    if (press) { g.lineWidth = press; g.strokeText(ch, 0, 0); }
    g.restore(); x += g.measureText(ch).width;
  }
  g.restore();
}
// 文は切らずに全部折り返す。単語の切れ目で改行し、行の長さをそろえる
const words = new Intl.Segmenter("ja", { granularity: "word" });
function wrap(g, text, max) {
  const toks = [];
  for (const { segment: t } of words.segment(text)) {
    if (toks.length && /^([ぁ-ん]|[、。，．！？!?.,・ー」』）)…]+)$/u.test(t)) toks[toks.length - 1] += t; else toks.push(t);
  }
  const fit = (lim) => {
    const lines = []; let cur = "";
    for (const t of toks) {
      if (g.measureText(cur + t).width <= lim) { cur += t; continue; }
      if (cur) lines.push(cur);
      cur = "";
      for (const ch of t) { if (cur && g.measureText(cur + ch).width > lim) { lines.push(cur); cur = ""; } cur += ch; }
    }
    return [...lines, cur].map((l) => l.trim()).filter(Boolean);
  };
  const n = fit(max).length, longest = Math.max(0, ...toks.map((t) => g.measureText(t).width));
  let lim = max;
  while (lim - 8 >= longest && fit(lim - 8).length === n) lim -= 8;
  return fit(lim);
}

// 吹き出しを、重ならないように上下へ最小限ずらす。入りきらなければ null
function place(bs, top, bottom, gap) {
  bs.forEach((b) => { b.y = b.cy - b.h / 2; });
  let lim = top; for (const b of bs) { b.y = Math.max(b.y, lim); lim = b.y + b.h + gap; }
  lim = bottom; for (const b of [...bs].reverse()) { b.y = Math.min(b.y, lim - b.h); lim = b.y - gap; }
  return !bs.length || bs[0].y >= top - 0.5;
}

// 寸法。pph は1時間の高さ、time は時刻の右端、bx / bw は吹き出しの左端と最大幅
const V = { W: 1080, pph: 66, top: 150, r: 9, label: 27, text: 32, time: 122, x: 136, w: 380, bx: 566, bw: 470 };
const STROKES = [{ angle: -0.85, gap: 6, width: 6.5, alpha: 0.5, len: 120 }, { angle: -0.7, gap: 11, width: 5, alpha: 0.4, len: 90 }];

// ---- PERMA：五角形のグラフと合計。中心が0、外周が4。週は平均なので小数1桁 ----
const PERMA = { R: 125, h: 415, sum: 52, sumInk: "#7d7872" };
const score = (v) => (window.INPUT.days ? v.toFixed(1) : v);
const polyPts = (vs) => vs.flatMap((a, i) => { // 角は3度打ちして、とがらせる
  const b = vs[(i + 1) % vs.length], n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 26));
  return [a, a, ...Array.from({ length: n }, (_, k) => [a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n])];
});
function stroke(g, x0, y0, x1, y1, color, width, alpha) {
  g.save(); g.strokeStyle = color; g.lineWidth = width; g.globalAlpha = alpha;
  g.beginPath(); g.moveTo(x0 + jit(1), y0 + jit(1)); g.quadraticCurveTo((x0 + x1) / 2 + jit(2), (y0 + y1) / 2 + jit(2), x1 + jit(1), y1 + jit(1)); g.stroke(); g.restore();
}
function drawPerma(fill, over, text, cx, y) {
  const { R } = PERMA, cy = y + 40 + R, ang = (i) => -Math.PI / 2 + (i * 2 * Math.PI) / 5;
  const pt = (i, r) => [cx + r * Math.cos(ang(i)), cy + r * Math.sin(ang(i))], mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const shape = perma.map((a, i) => pt(i, (R * a.value) / 4));
  perma.forEach((a, i) => { // 軸ごとに、中心から頂点までを塗り分ける
    const vs = [[cx, cy], mid(shape[(i + 4) % 5], shape[i]), shape[i], mid(shape[i], shape[(i + 1) % 5])], path = wobble(polyPts(vs), 0.5);
    for (const o of STROKES) hatch(fill, [cx - R, cy - R, R * 2, R * 2], path, a.color, { ...o, len: 60 });
  });
  for (let r = 1; r <= 4; r++) outline(over, polyPts(perma.map((_, i) => pt(i, (R * r) / 4))), INK, r === 4 ? 2.2 : 1.3, r === 4 ? 0.7 : 0.45, 1);
  perma.forEach((a, i) => stroke(over, cx, cy, ...pt(i, R), INK, 1.3, 0.45));
  outline(over, polyPts(shape), INK, 3, 0.85);
  perma.forEach((a, i) => { const [x, ly] = pt(i, R + 14), c = Math.cos(ang(i)); write(text, `${a.key} ${score(a.value)}/4`, x, ly + (i === 0 ? 0 : i === 2 || i === 3 ? 24 : 6), 28, inkOf(a.color), { align: Math.abs(c) < 0.1 ? "center" : c > 0 ? "left" : "right", press: 1.2 }); });

  // 合計と、答えの下線。右端に // を重ねる
  const sum = `= ${score(perma.reduce((s, a) => s + a.value, 0))}`, by = cy + R * 0.81 + 104;
  font(text, PERMA.sum); const w = text.measureText(sum).width, x0 = cx - w / 2 - 14, x1 = cx + w / 2 + 34, uy = by + 20;
  write(text, sum, cx, by, PERMA.sum, PERMA.sumInk, { align: "center", press: 1.4 });
  for (let i = 0; i < 2; i++) stroke(over, x0, uy, x1, uy, PERMA.sumInk, 2.8, 0.8);
  for (const dx of [-24, -11]) for (let i = 0; i < 2; i++) stroke(over, x1 + dx - 6, uy + 13, x1 + dx + 6, uy - 13, PERMA.sumInk, 2.8, 0.8);
}

function compose(W, H, fill, over, text) {
  grain(fill, 1.0); grain(over, 0.8); grain(text, 0.45);
  const out = layer(W, H); out.setTransform(1, 0, 0, 1, 0, 0);
  out.fillStyle = "#fff"; out.fillRect(0, 0, W * S, H * S);
  for (const g of [fill, over, text]) out.drawImage(g.canvas, 0, 0);
  return out.canvas.toDataURL("image/png");
}

function draw() {
  const m = layer(1, 1); font(m, V.text);
  const lh = V.text * 1.38, pad = 18, { W, top } = V;
  const bubbles = blocks.filter((p) => p.events.length).map((p) => {
    const many = p.events.length > 1, indent = many ? V.text : 0;
    const lines = p.events.flatMap((t) => wrap(m, t, V.bw - pad * 2 - indent).map((l, i) => [i === 0, l]));
    const tw = Math.max(...lines.map(([, l]) => m.measureText(l).width)) + indent;
    return { p, lines, many, indent, w: Math.max(96, tw + pad * 2 + 4), h: lines.length * lh + pad * 1.3 };
  });
  // 一言が多い日は、全部入るまで帯を縦に伸ばす（比率は保つ）
  let pph = V.pph;
  const Y = (t) => top + (t / 60) * pph;
  for (;; pph += 4) {
    bubbles.forEach((b) => { b.cy = Y((b.p.start + b.p.end) / 2); });
    if (place(bubbles, top - 12, Y(1440) + 12, 16)) break;
  }
  // PERMAは吹き出しの列の、上から最初に入る空きに置く。無ければ帯の下に足す
  let permaY = top - 10;
  if (perma) for (const b of bubbles) { if (b.y - 20 >= permaY + PERMA.h) break; permaY = b.y + b.h + 24; }
  const H = Math.round(Math.max(Y(1440), perma ? permaY + PERMA.h : 0) + 60);
  const fill = layer(W, H), over = layer(W, H), text = layer(W, H);

  const d = new Date(+ymd.slice(0, 4), +ymd.slice(4, 6) - 1, +ymd.slice(6));
  write(text, `${ymd.slice(0, 4)}.${ymd.slice(4, 6)}.${ymd.slice(6)} (${["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][d.getDay()]})`, V.x, 88, 54, INK, { press: 1.2 });

  let lastT = -99;
  const time = (t) => { if (Y(t) - lastT < 25) return; write(text, hm(t), V.time, Y(t) + 9, 25, INK, { align: "right" }); lastT = Y(t); };
  for (const p of blocks) {
    const y = Y(p.start) + 2, h = Y(p.end) - Y(p.start) - 4, pts = rectPts(V.x, y, V.w, h, V.r), path = wobble(pts, 1.2);
    for (const o of STROKES) hatch(fill, [V.x, y, V.w, h], path, p.color, { ...o, angle: o.angle + jit(0.07) });
    outline(fill, pts, p.color, 3, 0.8);
    time(p.start);
    const fs = Math.min(V.label, h * 0.86);
    if (fs < 13) continue;
    const tag = p.label + (p.rating ? ` ${p.rating > 0 ? "+" : "−"}${Math.abs(p.rating)}` : ""), ty = y + h / 2 + fs * 0.35;
    fill.save(); fill.globalCompositeOperation = "destination-out"; fill.globalAlpha = 0.7; // 字のまわりを薄く抜く
    write(fill, tag, V.x + 16, ty, fs, "#000", { press: 9 });
    fill.restore();
    write(text, tag, V.x + 16, ty, fs, inkOf(p.color), { press: 1.4 });
  }
  time(1440);

  for (const b of bubbles) {
    const pts = rectPts(V.bx, b.y, b.w, b.h, 16, [V.x + V.w + 6, b.cy]);
    for (const g of [fill, over]) { g.save(); g.globalCompositeOperation = "destination-out"; g.fill(wobble(pts, 0)); g.restore(); }
    outline(over, pts, b.p.color, 3.4, 0.85, 3);
    b.lines.forEach(([head, l], i) => {
      const ty = b.y + pad * 0.65 + lh * i + V.text * 1.05;
      if (b.many && head) write(text, "・", V.bx + pad - 6, ty, V.text, b.p.color);
      write(text, l, V.bx + pad + b.indent, ty, V.text, inkOf(b.p.color));
    });
  }
  if (perma) drawPerma(fill, over, text, V.bx + V.bw / 2, permaY);
  return compose(W, H, fill, over, text);
}

(async () => {
  const pre = document.createElement("pre");
  try {
    if (!(await document.fonts.load(`32px ${FONT}`, "あA1")).length) throw new Error(`フォントが読めない: ${FONT}`);
    pre.textContent = window.INPUT.days ? drawWeek() : draw(); pre.id = "out";
  } catch (e) { pre.id = "err"; pre.textContent = e.stack; }
  document.body.append(pre);
})();
