// 1週間分の描画。筆づかいの部品は draw.js のものを使う。
// w は1日の幅、bx は帯の左端から吹き出しまでの幅（この左は必ずラベル用に空ける）
const WK = { x: 100, w: 340, gap: 16, top: 190, pph: 66, r: 8, label: 23, text: 23, pad: 10, bx: 126, permaW: 540, highlight: "#C96A8E" };

function drawWeek() {
  const { days } = window.INPUT, { top, pad } = WK, lh = WK.text * 1.34;
  const m = layer(1, 1); font(m, WK.text);
  const X = (i) => WK.x + i * (WK.w + WK.gap);

  // 一言を箱に収める。heads があれば行頭に付ける
  const box = (texts, heads, max) => {
    const indent = heads ? Math.max(...heads.map((h) => m.measureText(h).width)) + 6 : 0;
    const lines = texts.flatMap((t, k) => wrap(m, t, max - pad * 2 - indent).map((l, i) => [i === 0 && heads ? heads[k] : "", l]));
    const tw = Math.max(...lines.map(([, l]) => m.measureText(l).width)) + indent;
    return { lines, indent, w: Math.min(max, Math.max(56, tw + pad * 2 + 2)), h: lines.length * lh + pad * 1.2 };
  };
  const cols = days.map((d, i) => ({
    ...d, x: X(i),
    bubbles: d.blocks.filter((p) => p.events.length).map((p) => ({ p, ...box(p.events, p.events.length > 1 ? p.events.map(() => "・") : null, WK.w - WK.bx - 8) })),
    notes: d.highlights.length ? box(d.highlights.map((h) => h.note), d.highlights.map((h) => `${h.value > 0 ? "+" : "−"}${Math.abs(h.value)}`), WK.w) : null,
  }));

  // どの日の一言も帯の中に収まるまで、全部の日を同じだけ縦に伸ばす
  let pph = WK.pph;
  const Y = (t) => top + (t / 60) * pph;
  for (;; pph += 4) {
    cols.forEach((c) => c.bubbles.forEach((b) => { b.cy = Y((b.p.start + b.p.end) / 2); }));
    if (cols.every((c) => place(c.bubbles, top + 6, Y(1440) - 6, 8))) break;
  }

  const right = X(days.length) - WK.gap, W = right + (perma ? WK.permaW : 60);
  const H = Math.round(Y(1440) + 60 + Math.max(0, ...cols.map((c) => (c.notes ? c.notes.h + 24 : 0))));
  const fill = layer(W, H), over = layer(W, H), text = layer(W, H);
  const dot = (s) => `${s.slice(4, 6)}.${s.slice(6)}`, last = days[days.length - 1].ymd;
  write(text, `${ymd.slice(0, 4)}.${dot(ymd)} - ${last.slice(0, 4) === ymd.slice(0, 4) ? "" : `${last.slice(0, 4)}.`}${dot(last)}`, WK.x, 88, 54, INK, { press: 1.2 });

  for (let h = 0; h <= 24; h += 2) {
    write(text, `${h}:00`, WK.x - 14, Y(h * 60) + 8, 23, INK, { align: "right" });
    for (let i = 0; i < days.length - 1; i++) stroke(over, X(i) + WK.w + 3, Y(h * 60), X(i + 1) - 3, Y(h * 60), INK, 1.3, 0.45);
  }

  const DOW = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
  const lines = (b, x, y, color) => b.lines.forEach(([head, l], i) => {
    const ty = y + pad * 0.6 + lh * i + WK.text * 1.03;
    if (head) write(text, head, x + pad - (head === "・" ? 4 : 0), ty, WK.text, inkOf(color));
    write(text, l, x + pad + b.indent, ty, WK.text, inkOf(color));
  });
  cols.forEach((c, i) => {
    write(text, `${+c.ymd.slice(4, 6)}/${+c.ymd.slice(6)} (${DOW[i]})`, c.x + WK.w / 2, top - 22, 30, INK, { align: "center", press: 1 });
    for (const p of c.blocks) {
      const y = Y(p.start) + 1.5, h = Y(p.end) - Y(p.start) - 3, pts = rectPts(c.x, y, WK.w, h, WK.r), path = wobble(pts, 1.1);
      for (const o of STROKES) hatch(fill, [c.x, y, WK.w, h], path, p.color, { ...o, angle: o.angle + jit(0.07) });
      outline(fill, pts, p.color, 2.6, 0.8);
      const fs = Math.min(WK.label, h * 0.86);
      if (fs < 11) continue;
      const tag = p.label + (p.rating ? ` ${p.rating > 0 ? "+" : "−"}${Math.abs(p.rating)}` : ""), ty = y + h / 2 + fs * 0.35;
      fill.save(); fill.globalCompositeOperation = "destination-out"; fill.globalAlpha = 0.7;
      write(fill, tag, c.x + 10, ty, fs, "#000", { press: 8 });
      fill.restore();
      write(text, tag, c.x + 10, ty, fs, inkOf(p.color), { press: 1.2 });
    }
    for (const b of c.bubbles) {
      const x = c.x + WK.bx, pts = rectPts(x, b.y, b.w, b.h, 9, [x - 13, b.cy]);
      for (const g of [fill, over]) { g.save(); g.globalCompositeOperation = "destination-out"; g.fill(wobble(pts, 0)); g.restore(); }
      outline(over, pts, b.p.color, 2.8, 0.85, 3);
      lines(b, x, b.y, b.p.color);
    }
    if (c.notes) {
      const y = Y(1440) + 24;
      outline(over, rectPts(c.x, y, WK.w, c.notes.h, 10), WK.highlight, 2.6, 0.8);
      lines(c.notes, c.x, y, WK.highlight);
    }
  });
  if (perma) {
    const cx = right + WK.permaW / 2;
    write(text, `PERMA avg (${window.INPUT.permaDays}/7 days)`, cx, top - 22, 30, INK, { align: "center", press: 1 });
    drawPerma(fill, over, text, cx, top);
  }
  return compose(W, H, fill, over, text);
}
