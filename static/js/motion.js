// The big set pieces: price-history flight, heading effects, odometer, live simulation,
// falling-dot histogram, card tilt, cursor sparks, pipeline illustrations and the footer letters.
const { gsap, ScrollTrigger, SplitText } = window;
const NS = "http://www.w3.org/2000/svg";
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const DAY = 864e5;
const canHover = !matchMedia("(hover: none)").matches;
export const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
const money = (v) => "$" + v.toLocaleString("en-US", { minimumFractionDigits: v < 100 ? 2 : 0, maximumFractionDigits: v < 100 ? 2 : 0 });
const longDate = (t) => new Date(t).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
const svgEl = (tag, attrs, parent) => {
  const n = document.createElementNS(NS, tag);
  for (const k in attrs) n.setAttribute(k, attrs[k]);
  parent?.append(n);
  return n;
};

// Run a looping timeline only while its element is on screen
export function whileVisible(trigger, anim) {
  anim.pause();
  new IntersectionObserver(([e]) => (e.isIntersecting ? anim.play() : anim.pause())).observe(trigger);
  return anim;
}

// ---------------------------------------------------------------- Flight through the price history
export function flight(meta, scene) {
  const { closes } = meta.daily, t0 = Date.parse(meta.daily.start + "T00:00:00Z"), n = closes.length;
  const peak = closes.indexOf(Math.max(...closes));
  const firstAbove = (v) => closes.findIndex((c) => c > v);
  const marks = [[0, "The data starts here"], [firstAbove(100), "First close above $100"], [firstAbove(1000), "First close above $1,000"],
    [firstAbove(10000), "First close above $10,000"], [firstAbove(100000), "First close above $100,000"], [peak, "Record close"], [n - 1, "Last close in the data"]]
    .filter(([i]) => i >= 0).sort((a, b) => a[0] - b[0]);

  const rail = $("#flRail"), y0 = +meta.daily.start.slice(0, 4), y1 = +meta.last_date.slice(0, 4);
  for (let y = y0; y <= y1; y += innerWidth < 700 ? 4 : 2) {
    const s = document.createElement("span");
    s.textContent = y;
    s.style.left = Math.max(0, ((Date.UTC(y, 0, 1) - t0) / DAY / (n - 1)) * 100) + "%";
    rail.append(s);
  }
  const fill = $("#flFill"), year = $("#flYear"), price = $("#flPrice"), note = $("#flNote");
  let shownMark = -1, shownYear = "";
  const update = (p) => {
    const f = gsap.utils.clamp(0, 1, p / 0.8), i = Math.round(f * (n - 1)), t = t0 + i * DAY;
    fill.style.transform = `scaleX(${f})`;
    price.textContent = money(closes[i]);
    const yr = new Date(t).getUTCFullYear() + "";
    if (yr !== shownYear) {
      shownYear = year.textContent = yr;
      gsap.fromTo(year, { yPercent: 45, rotateX: -70, opacity: 0 }, { yPercent: 0, rotateX: 0, opacity: 1, duration: 0.55, ease: "expo.out", overwrite: true });
    }
    let k = 0;
    while (k + 1 < marks.length && marks[k + 1][0] <= i) k++;
    if (k !== shownMark) {
      shownMark = k;
      note.textContent = `${marks[k][1]}, ${longDate(t0 + marks[k][0] * DAY)}`;
      gsap.fromTo(note, { x: 60, opacity: 0 }, { x: 0, opacity: 1, duration: 0.7, ease: "expo.out", overwrite: true });
      gsap.fromTo(price, { scale: 1.18, color: "#ffc15e" }, { scale: 1, color: "#eef0f6", duration: 0.9, ease: "elastic.out(1, .5)", overwrite: true });
    }
  };
  update(0);

  const st = scene.state;
  let into = 0, out = 0;
  const mix = () => { st.form = into - out; };
  ScrollTrigger.create({ trigger: "#flight", start: "top 95%", end: "top top", refreshPriority: 5, onUpdate: (s) => { into = s.progress; mix(); }, onRefresh: (s) => { into = s.progress; mix(); } });
  const end = SplitText.create("#flEnd", { type: "words,chars" });
  gsap.timeline({ scrollTrigger: {
    trigger: "#flight", start: "top top", end: () => "+=" + innerHeight * 4, pin: true, scrub: true, refreshPriority: 4,
    onUpdate: (s) => { st.flight = s.progress; update(s.progress); },
  } })
    .fromTo(".fl-hud", { autoAlpha: 1, x: 0 }, { autoAlpha: 0, x: 200, duration: 0.06, ease: "power2.in" }, 0.79)
    .fromTo(end.chars, { opacity: 0, yPercent: () => gsap.utils.random(-260, 260), xPercent: () => gsap.utils.random(-200, 200), rotate: () => gsap.utils.random(-120, 120), scale: 0.3 },
      { opacity: 1, yPercent: 0, xPercent: 0, rotate: 0, scale: 1, duration: 0.1, stagger: { amount: 0.04, from: "random" }, ease: "power3.out" }, 0.82)
    .set({}, {}, 1);
  gsap.from(".fl-rail", { opacity: 0, y: 60, duration: 0.9, ease: "expo.out",
    scrollTrigger: { trigger: "#flight", start: "top 35%", toggleActions: "play none none reverse", refreshPriority: 4 } });
  ScrollTrigger.create({ trigger: "#accuracy", start: "top bottom", end: "top 30%", onUpdate: (s) => { out = s.progress; mix(); }, onRefresh: (s) => { out = s.progress; mix(); } });

  // Hero lines are thrown apart as the coin breaks up
  const hero = { trigger: "#hero", start: "top top", end: "bottom 25%", scrub: true, refreshPriority: 6 };
  gsap.timeline({ scrollTrigger: hero, defaults: { ease: "power1.in", immediateRender: false } })
    .fromTo(".hl-1", { xPercent: 0, rotate: 0, opacity: 1 }, { xPercent: -45, rotate: -9, opacity: 0 }, 0)
    .fromTo(".hl-2", { xPercent: 0, scale: 1, opacity: 1 }, { xPercent: 42, scale: 1.5, opacity: 0 }, 0)
    .fromTo(".hero-sub, .hero-cta, .hero-ticker", { y: 0, opacity: 1 }, { y: (i) => -90 - i * 70, opacity: 0, stagger: 0.03 }, 0);
}

// ---------------------------------------------------------------- Headings: a different entrance per section
const FX = {
  flip: { chars: { rotateX: -100, yPercent: 60, opacity: 0, transformOrigin: "50% 100% -30px" }, at: { duration: 1, stagger: 0.022, ease: "back.out(1.7)" } },
  scatter: { chars: { x: () => gsap.utils.random(-500, 500), y: () => gsap.utils.random(-260, 260), rotate: () => gsap.utils.random(-200, 200), scale: 0.2, opacity: 0 }, at: { duration: 1.4, stagger: { amount: 0.3, from: "random" }, ease: "expo.out" } },
  swing: { chars: { rotateY: 100, x: 80, opacity: 0, transformOrigin: "0% 50%" }, at: { duration: 1.1, stagger: 0.02, ease: "expo.out" } },
  drop: { chars: { yPercent: -260, rotate: () => gsap.utils.random(-50, 50), opacity: 0 }, at: { duration: 1.3, stagger: 0.025, ease: "bounce.out" } },
  zoom: { chars: { scale: 5, opacity: 0 }, at: { duration: 0.9, stagger: 0.025, ease: "expo.out" } },
};
const GLYPHS = "01₿$%#<>/\\=+*";
function decode(node, text) {
  const o = { p: 0 };
  return gsap.fromTo(o, { p: 0 }, { p: 1, duration: 1.1, ease: "none", paused: true, onUpdate() {
    const k = Math.floor(o.p * text.length);
    node.textContent = text.slice(0, k) + [...text.slice(k)].map((c) => (c === " " ? c : GLYPHS[(Math.random() * GLYPHS.length) | 0])).join("");
  }, onComplete: () => (node.textContent = text) });
}
export function headings() {
  $$("h2.split[data-fx]").forEach((h) => {
    const fx = FX[h.dataset.fx];
    gsap.set(h, { perspective: 700 });
    SplitText.create(h, { type: "words,chars", autoSplit: true, onSplit: (s) => gsap.from(s.chars, { ...fx.chars, ...fx.at,
      scrollTrigger: { trigger: h, start: "top 88%", toggleActions: "play none none reverse" } }) });
  });
  $$(".section .eyebrow, .pipe-head .eyebrow").forEach((n) => {
    const a = decode(n, n.textContent);
    ScrollTrigger.create({ trigger: n, start: "top 92%", onEnter: () => a.restart(), onEnterBack: () => a.restart() });
  });
  // Leads light up word by word as you read down the page
  $$(".section .lead").forEach((p) => SplitText.create(p, { type: "words", autoSplit: true, onSplit: (s) =>
    gsap.fromTo(s.words, { opacity: 0.12 }, { opacity: 1, stagger: 0.05, ease: "none", scrollTrigger: { trigger: p, start: "top 90%", end: "top 55%", scrub: true } }) }));
  // Giant outlined numbers slide across behind each section
  $$(".bigword").forEach((g, i) => gsap.fromTo(g, { xPercent: i % 2 ? -70 : 30 }, { xPercent: i % 2 ? 10 : -60, ease: "none",
    scrollTrigger: { trigger: g.parentElement, start: "top bottom", end: "bottom top", scrub: true } }));
}

// ---------------------------------------------------------------- Odometer: every digit is a spinning reel
export function odometer(host, text) {
  host.setAttribute("aria-label", text);
  host.replaceChildren();
  const strips = [];
  for (const c of text) {
    const cell = document.createElement("span");
    cell.setAttribute("aria-hidden", "true");
    if (c >= "0" && c <= "9") {
      cell.className = "reel";
      const s = document.createElement("span");
      s.className = "strip";
      s.innerHTML = Array.from({ length: 30 }, (_, i) => `<i>${i % 10}</i>`).join("");
      cell.append(s);
      strips.push([s, +c]);
    } else { cell.textContent = c; cell.className = "sep"; }
    host.append(cell);
  }
  return gsap.timeline()
    .fromTo(strips.map((s) => s[0]), { yPercent: 0 }, { yPercent: (i) => -((20 + strips[i][1]) / 30) * 100, duration: (i) => 1.3 + i * 0.16, ease: "power4.out" }, 0)
    .fromTo(host.children, { opacity: 0, scale: 0.4 }, { opacity: 1, scale: 1, stagger: 0.035, duration: 0.5, ease: "back.out(2)" }, 0);
}

// ---------------------------------------------------------------- Random walks racing across the result card while the server works
export function simulation(card) {
  const cv = document.createElement("canvas");
  cv.className = "sim";
  card.append(cv);
  const w = (cv.width = card.clientWidth), h = (cv.height = card.clientHeight), g = cv.getContext("2d");
  let walks = [], alive = true;
  const spawn = () => Array.from({ length: 70 }, (_, i) => ({ x: 0, y: h / 2, v: 3 + Math.random() * 5, c: i % 4 ? "rgba(156,134,255,.55)" : "rgba(247,147,26,.9)" }));
  walks = spawn();
  gsap.fromTo(cv, { opacity: 0 }, { opacity: 1, duration: 0.2 });
  const tick = () => {
    if (!alive) return;
    g.globalCompositeOperation = "destination-out"; g.fillStyle = "rgba(0,0,0,.035)"; g.fillRect(0, 0, w, h);
    g.globalCompositeOperation = "lighter";
    for (const p of walks) {
      g.strokeStyle = p.c; g.lineWidth = 1.4; g.beginPath(); g.moveTo(p.x, p.y);
      p.x += p.v; p.y += (Math.random() - 0.5) * 22;
      g.lineTo(p.x, p.y); g.stroke();
      if (p.x > w) { p.x = 0; p.y = h / 2; }
    }
  };
  gsap.ticker.add(tick);
  return () => gsap.to(cv, { opacity: 0, scale: 1.15, duration: 0.45, ease: "power2.in", onComplete: () => { alive = false; gsap.ticker.remove(tick); cv.remove(); } });
}

// ---------------------------------------------------------------- 540 test days fall into their error bins
let rain = null;
export function dotHistogram(svg, errs, color, first) {
  const r = svg.getBoundingClientRect(), w = r.width || 400, h = 240, lo = -8, hi = 8, nb = 32, bin = (w - 20) / nb;
  const idx = errs.map((e) => Math.min(nb - 1, Math.max(0, Math.floor(((e - lo) / (hi - lo)) * nb))));
  const counts = new Array(nb).fill(0);
  idx.forEach((k) => counts[k]++);
  const per = Math.max(1, Math.round(bin / Math.sqrt((bin * (h - 40)) / Math.max(...counts)))), step = Math.min(bin / per, (h - 40) / Math.ceil(Math.max(...counts) / per));
  const used = new Array(nb).fill(0);
  const spot = idx.map((k) => { const j = used[k]++; return [10 + k * bin + ((j % per) + 0.5) * (bin / per), h - 28 - (Math.floor(j / per) + 0.5) * step]; });
  const tone = (e) => (Math.abs(e) <= 1 ? color : "#8d93a8");
  if (rain && rain.w === w && !first) {
    rain.dots.forEach((d, i) => gsap.to(d, { attr: { cx: spot[i][0], cy: spot[i][1], fill: tone(errs[i]) }, duration: 0.9, delay: Math.random() * 0.35, ease: "back.inOut(1.4)", overwrite: true }));
    return;
  }
  svg.setAttribute("viewBox", `0 0 ${w} ${h}`);
  svg.innerHTML = "";
  [-8, -4, 0, 4, 8].forEach((v) => {
    const t = svgEl("text", { x: 10 + ((v - lo) / (hi - lo)) * (w - 20), y: h - 6, "text-anchor": v === -8 ? "start" : v === 8 ? "end" : "middle", fill: "#8d93a8", "font-size": 11, "font-family": "JetBrains Mono" }, svg);
    t.textContent = (v > 0 ? "+" : "") + v + "%";
  });
  const dots = spot.map(([x, y], i) => svgEl("circle", { cx: x, cy: y, r: Math.min(step, bin / per) * 0.42, fill: tone(errs[i]) }, svg));
  rain = { w, dots };
  if (first) gsap.from(dots, { attr: { cx: () => w / 2 + gsap.utils.random(-30, 30), cy: -30 }, opacity: 0, duration: 1.1, ease: "bounce.out", stagger: { amount: 1.8, from: "random" },
    scrollTrigger: { trigger: svg, start: "top 85%", toggleActions: "play none none reverse" } });
}

// ---------------------------------------------------------------- Pointer: tilt, spotlight, sparks
export function pointerFx() {
  if (canHover) {
    addEventListener("pointermove", (e) => {
      const c = e.target.closest?.(".glass");
      if (!c) return;
      const r = c.getBoundingClientRect();
      c.style.setProperty("--mx", e.clientX - r.left + "px"); c.style.setProperty("--my", e.clientY - r.top + "px");
    }, { passive: true });
    document.addEventListener("pointermove", (e) => {
      const c = e.target.closest?.(".gauge, .err-card, .eval-card");
      if (!c) return;
      const r = c.getBoundingClientRect();
      gsap.to(c, { rotateY: ((e.clientX - r.left) / r.width - 0.5) * 14, rotateX: (0.5 - (e.clientY - r.top) / r.height) * 12, transformPerspective: 900, duration: 0.5, ease: "power3.out", overwrite: "auto" });
      if (c.dataset.tilt) return;
      c.dataset.tilt = 1;
      c.addEventListener("pointerleave", () => gsap.to(c, { rotateX: 0, rotateY: 0, duration: 1.1, ease: "elastic.out(1, .4)", overwrite: "auto" }));
    }, { passive: true });
  }
  // One canvas for the comet tail and the click sparks
  const cv = $("#sparks"), g = cv.getContext("2d"), parts = [];
  const size = () => { cv.width = innerWidth; cv.height = innerHeight; };
  size(); addEventListener("resize", size);
  const add = (x, y, vx, vy, life, r) => parts.length < 400 && parts.push({ x, y, vx, vy, life, max: life, r, v: Math.random() < 0.35 });
  let lx = 0, ly = 0;
  if (canHover && !calm) addEventListener("pointermove", (e) => {
    const d = Math.hypot(e.clientX - lx, e.clientY - ly);
    if (d > 7) { add(e.clientX, e.clientY, (Math.random() - 0.5) * 30, (Math.random() - 0.5) * 30 + 12, 0.7, 2.2); lx = e.clientX; ly = e.clientY; }
  }, { passive: true });
  const burst = (x, y, n = 26) => { for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, s = 80 + Math.random() * 340; add(x, y, Math.cos(a) * s, Math.sin(a) * s, 0.5 + Math.random() * 0.6, 2.8); } };
  addEventListener("pointerdown", (e) => burst(e.clientX, e.clientY));
  let dirty = false;
  gsap.ticker.add((_, ms) => {
    if (!parts.length) { if (dirty) { cv.style.display = "none"; dirty = false; } return; }
    if (!dirty) { cv.style.display = "block"; dirty = true; } // a full-screen layer costs GPU time even when empty
    const dt = Math.min(ms / 1000, 0.05);
    g.clearRect(0, 0, cv.width, cv.height);
    g.globalCompositeOperation = "lighter";
    for (let i = parts.length - 1; i >= 0; i--) {
      const p = parts[i];
      if ((p.life -= dt) <= 0) { parts.splice(i, 1); continue; }
      p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 0.96; p.vy = p.vy * 0.96 + 260 * dt;
      const a = p.life / p.max;
      g.fillStyle = p.v ? `rgba(140,112,255,${a})` : `rgba(255,170,60,${a})`;
      g.beginPath(); g.arc(p.x, p.y, p.r * a, 0, 6.283); g.fill();
    }
  });
  return burst;
}

// ---------------------------------------------------------------- Evaluation cards are dealt out from one stack
export function dealCards(grid) {
  const cards = $$(".eval-card", grid);
  const mid = () => { const r = grid.getBoundingClientRect(); return [r.left + r.width / 2, r.top + Math.min(r.height / 2, innerHeight * 0.4)]; };
  const off = (c, k) => { const r = c.getBoundingClientRect(), m = mid(); return k ? m[1] - r.top - r.height / 2 : m[0] - r.left - r.width / 2; };
  const small = innerWidth < 900;
  gsap.from(cards, {
    x: small ? (i) => (i % 2 ? 160 : -160) : (i, c) => off(c, 0), y: small ? 90 : (i, c) => off(c, 1), rotate: (i) => (i - 2) * 9, rotateY: 180, scale: 0.6, opacity: 0, transformPerspective: 1400,
    duration: 1.4, stagger: 0.14, ease: "expo.out", scrollTrigger: { trigger: grid, start: "top 75%", toggleActions: "play none none reverse" },
  });
}

// ---------------------------------------------------------------- Pipeline: one looping illustration per step
export function stepArt() {
  const O = "#f7931a", V = "#7b5cff", G = "#3ecf8e", R = "#ff6b6b", M = "#8d93a8", W = 300, H = 130, rnd = gsap.utils.random;
  const hosts = $$(".step .art"), make = (i) => svgEl("svg", { viewBox: `0 0 ${W} ${H}`, "aria-hidden": "true" }, hosts[i]);
  { // 1. a stream of minute ticks pouring in under a running count
    const s = make(0), n = svgEl("text", { x: 0, y: 34, fill: "#eef0f6", "font-size": 30, "font-weight": 700 }, s), c = { v: 0 };
    const tl = gsap.timeline({ repeat: -1, repeatDelay: 1.2 }).to(c, { v: 7616181, duration: 4, ease: "power2.inOut", onUpdate: () => (n.textContent = Math.round(c.v).toLocaleString("en-US")) }, 0);
    for (let i = 0; i < 70; i++) { const d = svgEl("rect", { x: -12, y: 56 + Math.random() * 68, width: 9, height: 2.5, rx: 1, fill: i % 3 ? O : V }, s); tl.fromTo(d, { x: 0, opacity: 0 }, { x: W + 20, opacity: 1, duration: rnd(0.7, 1.3), repeat: 2, ease: "none" }, rnd(0, 1.6)); }
    whileVisible(hosts[0], tl);
  }
  { // 2. many thin bars squeeze together into daily candles
    const s = make(1), tl = gsap.timeline({ repeat: -1, repeatDelay: 0.8, yoyo: true });
    for (let c = 0; c < 6; c++) {
      const up = c % 3 !== 1, x = 24 + c * 46, y = 82 - c * 8 + (up ? 0 : 12);
      for (let j = 0; j < 7; j++) tl.fromTo(svgEl("rect", { x: x - 18 + j * 6, y: rnd(20, 80), width: 2.5, height: rnd(12, 46), fill: M }, s), { opacity: 0.9 }, { attr: { x: x + 1, y, height: 26 }, opacity: 0, duration: 0.9, ease: "power3.in" }, c * 0.12);
      tl.fromTo(svgEl("line", { x1: x + 3, x2: x + 3, y1: y - 18, y2: y + 46, stroke: up ? G : R, "stroke-width": 2 }, s), { drawSVG: "50% 50%" }, { drawSVG: "0% 100%", duration: 0.5 }, 0.9 + c * 0.12)
        .fromTo(svgEl("rect", { x: x - 6, y, width: 18, height: 28, rx: 2, fill: up ? G : R }, s), { scaleY: 0, transformOrigin: "50% 50%" }, { scaleY: 1, duration: 0.6, ease: "back.out(2.5)" }, 0.85 + c * 0.12);
    }
    whileVisible(hosts[1], tl);
  }
  { // 3. twelve features, twelve levels
    const s = make(2), tl = gsap.timeline({ repeat: -1, yoyo: true });
    for (let i = 0; i < 12; i++) {
      svgEl("rect", { x: 6 + i * 25, y: 8, width: 12, height: 114, rx: 6, fill: "rgba(255,255,255,.06)" }, s);
      const b = svgEl("rect", { x: 6 + i * 25, y: 90, width: 12, height: 32, rx: 6, fill: i < 5 ? O : i < 8 ? V : G }, s);
      for (let k = 0; k < 3; k++) { const hh = rnd(14, 112); tl.to(b, { attr: { y: 122 - hh, height: hh }, duration: 0.8, ease: "elastic.out(1, .6)" }, k * 0.8 + i * 0.04); }
    }
    whileVisible(hosts[2], tl);
  }
  { // 4. a decision tree grows, then one path through it lights up
    const s = make(3), tl = gsap.timeline({ repeat: -1, repeatDelay: 0.9 }), lv = [[150], [80, 220], [44, 116, 184, 256], [26, 62, 98, 134, 166, 202, 238, 274]];
    lv.slice(1).forEach((row, l) => row.forEach((x, i) => tl.fromTo(svgEl("line", { x1: lv[l][i >> 1], y1: 14 + l * 34, x2: x, y2: 14 + (l + 1) * 34, stroke: M, "stroke-width": 1.5 }, s), { drawSVG: "0%" }, { drawSVG: "100%", duration: 0.35 }, 0.2 + l * 0.35)));
    lv.forEach((row, l) => row.forEach((x) => tl.fromTo(svgEl("circle", { cx: x, cy: 14 + l * 34, r: 6, fill: l === 3 ? V : "#eef0f6" }, s), { attr: { r: 0 } }, { attr: { r: 6 }, duration: 0.5, ease: "back.out(3)" }, l * 0.35)));
    [[0, 0, 1], [1, 1, 2], [2, 2, 5]].forEach(([l, a, b]) => tl.fromTo(svgEl("line", { x1: lv[l][a], y1: 14 + l * 34, x2: lv[l + 1][b], y2: 14 + (l + 1) * 34, stroke: O, "stroke-width": 4, "stroke-linecap": "round" }, s), { drawSVG: "0%" }, { drawSVG: "100%", duration: 0.3 }, 1.7 + l * 0.3));
    tl.fromTo(svgEl("circle", { cx: lv[3][5], cy: 116, r: 0, fill: O }, s), { attr: { r: 0 } }, { attr: { r: 12 }, duration: 0.7, ease: "elastic.out(1, .4)" }, 2.6);
    whileVisible(hosts[3], tl);
  }
  { // 5. paths fan out from today
    const s = make(4), tl = gsap.timeline({ repeat: -1, repeatDelay: 1.2 });
    const walk = (k) => { let y = 65, d = "M80 65"; for (let x = 90; x <= 296; x += 10) { y += (Math.random() - 0.5) * k; d += `L${x} ${y.toFixed(1)}`; } return d; };
    tl.fromTo(svgEl("path", { d: "M0 88L14 74L26 80L40 58L54 72L66 60L80 65", fill: "none", stroke: M, "stroke-width": 2.5 }, s), { drawSVG: "0%" }, { drawSVG: "100%", duration: 0.6 }, 0);
    for (let i = 0; i < 26; i++) tl.fromTo(svgEl("path", { d: walk(20), fill: "none", stroke: "#9c86ff", "stroke-width": 1, opacity: 0.55 }, s), { drawSVG: "0%" }, { drawSVG: "100%", duration: 1.3, ease: "power2.inOut" }, 0.55 + i * 0.03);
    tl.fromTo(svgEl("path", { d: walk(6), fill: "none", stroke: O, "stroke-width": 3.5, "stroke-linecap": "round" }, s), { drawSVG: "0%" }, { drawSVG: "100%", duration: 1.4, ease: "power2.inOut" }, 0.8);
    whileVisible(hosts[4], tl);
  }
}

// ---------------------------------------------------------------- Footer letters fall in, then dodge the cursor
export function footerLetters() {
  const s = SplitText.create(".footer h2", { type: "words,chars" });
  gsap.from(s.chars, { y: () => -innerHeight * gsap.utils.random(0.4, 0.9), rotate: () => gsap.utils.random(-180, 180), opacity: 0, duration: 1.6, ease: "bounce.out", stagger: { amount: 0.7, from: "random" },
    scrollTrigger: { trigger: ".footer", start: "top 60%", toggleActions: "play none none reverse" } });
  if (!canHover) return;
  // Read every position first, then animate: mixing the two makes the browser lay the page out once per letter
  $(".footer").addEventListener("pointermove", (e) => s.chars.map((c) => [c, c.getBoundingClientRect()]).forEach(([c, r]) => {
    const dx = r.left + r.width / 2 - e.clientX, dy = r.top + r.height / 2 - e.clientY, d = Math.hypot(dx, dy) || 1;
    if (d < 130) gsap.to(c, { x: (dx / d) * (130 - d) * 0.8, y: (dy / d) * (130 - d) * 0.8, rotate: dx * 0.35, color: "#f7931a", duration: 0.25, overwrite: "auto",
      onComplete: () => gsap.to(c, { x: 0, y: 0, rotate: 0, color: "#eef0f6", duration: 1.3, ease: "elastic.out(1, .35)" }) });
  }));
}
