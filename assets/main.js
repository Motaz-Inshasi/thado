// Shared behaviour for ar + en pages. Contact details live on <body data-wa data-email data-channel>.
const body = document.body;
const theme = new URLSearchParams(location.search).get("theme"); // ?theme=titanium to preview the alternative palette
if (theme) document.documentElement.dataset.theme = theme;
const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
const finePointer = matchMedia("(hover: hover) and (pointer: fine)").matches;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const easeOut = t => 1 - Math.pow(1 - t, 4);

function tween(ms, fn, ease = easeOut) {
  return new Promise(done => {
    if (reduce) { fn(1); return done(); }
    const t0 = performance.now();
    const step = now => {
      const t = clamp((now - t0) / ms);
      fn(ease(t));
      t < 1 ? requestAnimationFrame(step) : done();
    };
    requestAnimationFrame(step);
  });
}
const wait = ms => new Promise(r => setTimeout(r, reduce ? 0 : ms));

/* ---------- contact links ---------- */
const wa = msg => `https://wa.me/${body.dataset.wa}?text=${encodeURIComponent(msg)}`;
const mail = (subject, text = "") => `mailto:${body.dataset.email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(text)}`;
document.querySelectorAll(".contact").forEach(a => {
  const via = a.dataset.via || body.dataset.channel;
  a.href = via === "wa" ? wa(a.dataset.msg) : mail(a.dataset.msg);
  if (via === "wa") { a.target = "_blank"; a.rel = "noopener"; }
});
const form = document.getElementById("audit-form");
form?.addEventListener("submit", e => {
  e.preventDefault();
  const url = form.querySelector("[type=url]").value.trim();
  const email = form.querySelector("[type=email]")?.value.trim();
  if (body.dataset.channel === "wa") window.open(wa(`${form.dataset.msg} ${url}`), "_blank", "noopener");
  else location.href = mail(form.dataset.msg, `Website: ${url}\nReply to: ${email}`);
});
document.querySelectorAll("[data-year]").forEach(el => el.textContent = new Date().getFullYear());
// a manual language switch beats the device language from now on (see the <head> script)
document.querySelectorAll("a[lang]").forEach(a => a.addEventListener("click", () => { try { localStorage.setItem("lang", a.lang); } catch {} }));

/* ---------- split words ---------- */
function split(el) {
  let i = 0;
  const walk = node => [...node.childNodes].forEach(n => {
    if (n.nodeType === 3) {
      const frag = document.createDocumentFragment();
      n.textContent.split(/(\s+)/).forEach(part => {
        if (!part) return;
        if (/^\s+$/.test(part)) return frag.append(" ");
        const w = document.createElement("span"), s = document.createElement("span");
        w.className = "w"; s.textContent = part; s.style.setProperty("--i", i++);
        w.append(s); frag.append(w);
      });
      n.replaceWith(frag);
    } else if (n.nodeType === 1 && n.tagName !== "BR") walk(n);
  });
  walk(el);
}
// hero headline is the LCP element: it stays whole and visible under the intro so Google counts it at first paint
document.querySelectorAll("[data-split]:not(.hero *)").forEach(split);

/* ---------- reveal on scroll ---------- */
const io = new IntersectionObserver(entries => entries.forEach(e => {
  if (!e.isIntersecting) return;
  e.target.classList.add("in");
  if (e.target.dataset.count) countUp(e.target);
  if (e.target.classList.contains("race")) runRace(e.target);
  io.unobserve(e.target);
}), { threshold: 0.15, rootMargin: "0px 0px -8% 0px" });
const observeAll = () => document.querySelectorAll("[data-reveal],[data-split]:not(.hero *),[data-count],.kicker,section+section").forEach(el => io.observe(el));

function countUp(el) {
  const end = +el.dataset.count, pre = el.dataset.prefix || "", suf = el.dataset.suffix || "";
  tween(1800, t => el.textContent = pre + Math.round(end * t) + suf);
}

/* ---------- before/after race: clocks run in real time, the spark marks the winner ---------- */
function runRace(race) {
  race.querySelectorAll(".lane").forEach(async lane => {
    const clock = lane.querySelector(".clock"), end = +clock.dataset.end;
    await tween(end * 1000, t => clock.textContent = (end * t).toFixed(1) + "s", t => t);
    lane.classList.add("done");
  });
}

/* ---------- gauge ---------- */
const gauge = document.querySelector(".gauge");
const L = 2 * Math.PI * 120 * 0.75; // 270° arc of r=120
if (gauge) {
  const ticks = gauge.querySelector(".g-ticks");
  for (let k = 0; k <= 50; k++) {
    const a = (135 + k * 5.4) * Math.PI / 180, major = k % 5 === 0;
    const r1 = major ? 94 : 99, r2 = 107;
    const l = document.createElementNS("http://www.w3.org/2000/svg", "line");
    l.setAttribute("x1", 150 + r1 * Math.cos(a)); l.setAttribute("y1", 150 + r1 * Math.sin(a));
    l.setAttribute("x2", 150 + r2 * Math.cos(a)); l.setAttribute("y2", 150 + r2 * Math.sin(a));
    l.setAttribute("class", major ? "g-tick major" : "g-tick");
    ticks.append(l);
  }
}
function setGauge(v) {
  gauge.querySelector(".g-fill").style.strokeDashoffset = L * (1 - v / 100);
  gauge.querySelector(".g-needle").style.transform = `rotate(${-135 + v * 2.7}deg)`;
  gauge.querySelector(".g-num").textContent = Math.round(v);
}
async function runGauge() {
  if (!gauge) return;
  const state = gauge.querySelector(".g-state"), wrap = gauge.parentElement;
  const from = +gauge.dataset.from, to = +gauge.dataset.to;
  state.textContent = gauge.dataset.before; state.style.fill = "var(--warn)";
  await tween(1500, t => setGauge(from * t));
  await wait(700);
  state.textContent = gauge.dataset.after; state.style.fill = "var(--accent-hi)";
  wrap.classList.add("fast");
  await tween(2200, t => setGauge(from + (to - from) * t), t => 1 - Math.pow(2, -10 * t));
}
gauge && setGauge(0);

/* ---------- preloader → hero ---------- */
const loader = document.querySelector(".loader");
async function intro() {
  // full intro once per visit; switching language or pages after that opens straight away
  const played = sessionStorage.getItem("thado-intro");
  if (loader && !reduce && !played) {
    const W = innerWidth, H = innerHeight;
    loader.style.setProperty("--len", Math.hypot(W, H) + "px");
    loader.style.setProperty("--sx", W + "px");
    loader.style.setProperty("--ang", Math.atan2(H, -W) + "rad"); // top-right → bottom-left flash
    loader.classList.add("play");     // the spark draws in (CSS)
    await wait(1250);
    loader.classList.add("cut");      // amber flash across
    await wait(300);
    sessionStorage.setItem("thado-intro", "1");
  }
  loader?.classList.add("done");      // halves part along the cut
  setTimeout(() => loader?.remove(), played || reduce ? 0 : 1100);
  await wait(played ? 0 : 250);
  document.querySelectorAll(".hero [data-split], .hero [data-reveal]").forEach(el => el.classList.add("in"));
  observeAll();
  await wait(600);
  runGauge();
}
intro(); // no wait for load: the spark is a tiny SVG and fonts are async

/* ---------- nav hide/show ---------- */
const nav = document.querySelector(".nav"), heroInk = document.querySelector(".hero-ink");
let lastY = scrollY;
addEventListener("scroll", () => {
  const y = scrollY;
  nav.classList.toggle("hide", y > 300 && y > lastY);
  if (heroInk && !reduce && y < innerHeight * 1.5) heroInk.style.transform = `translateY(${y * 0.18}px)`;
  lastY = y;
}, { passive: true });

/* ---------- process line ---------- */
const proc = document.querySelector(".process");
if (proc) {
  const steps = [...proc.querySelectorAll(".step")];
  const update = () => {
    const r = proc.getBoundingClientRect();
    const p = clamp((innerHeight * 0.75 - r.top) / (r.height + innerHeight * 0.2));
    proc.style.setProperty("--p", p);
    steps.forEach((s, i) => s.classList.toggle("lit", p >= i / steps.length + 0.02));
  };
  addEventListener("scroll", update, { passive: true }); update();
}

/* ---------- pointer effects (desktop only) ---------- */
if (finePointer && !reduce) {
  const dot = document.querySelector(".cursor-dot");
  addEventListener("pointermove", e => dot.style.transform = `translate(${e.clientX}px,${e.clientY}px)`);
  document.querySelectorAll("a,button,summary,input").forEach(el => {
    el.addEventListener("pointerenter", () => dot.classList.add("hover"));
    el.addEventListener("pointerleave", () => dot.classList.remove("hover"));
  });
}

/* ---------- WebGL aurora backdrop ---------- */
(function aurora() {
  const canvas = document.getElementById("gl");
  if (!finePointer) return; // phones keep the CSS gradient: the shader costs ~3s of main-thread work on mobile
  const gl = canvas?.getContext("webgl", { antialias: false, alpha: false });
  if (!gl) return; // CSS gradient on #gl is the fallback
  const vs = "attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}";
  const fs = `precision mediump float;
  uniform vec2 r;uniform float t;uniform vec2 m;uniform float s;uniform vec3 A;uniform vec3 H;uniform vec3 B;uniform vec3 T;
  float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
  float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
    return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
  float fbm(vec2 p){float v=0.,a=.5;for(int i=0;i<5;i++){v+=a*n(p);p=p*2.03+vec2(1.7,9.2);a*=.5;}return v;}
  // black silk: domain-warped folds with sharp gold highlights on the ridges
  void main(){
    vec2 uv=gl_FragCoord.xy/r;vec2 a=vec2(r.x/r.y,1.);vec2 p=uv*a*1.4;p.y+=s*.2;
    float tt=t*.06;
    float g=fbm(p+vec2(tt,-tt*.7)+(m-.5)*.25);
    float fold=sin((p.x*1.2+p.y*.8)*2.6+g*7.+tt*3.)*.5+.5;
    float hi=pow(fold,10.)*smoothstep(.25,.85,g);
    vec3 col=B*1.6+T*.045*g;
    col+=A*hi*.32;
    col+=H*pow(fold,40.)*smoothstep(.4,.9,g)*.12;
    float d=distance(uv*a,m*a);
    col+=A*.07*exp(-d*3.);
    col*=1.-.65*length(uv-vec2(.5,.55));
    gl_FragColor=vec4(col,1.);
  }`;
  const sh = (type, src) => { const o = gl.createShader(type); gl.shaderSource(o, src); gl.compileShader(o); return o; };
  const pr = gl.createProgram();
  gl.attachShader(pr, sh(gl.VERTEX_SHADER, vs)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, fs));
  gl.linkProgram(pr);
  if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) return;
  gl.useProgram(pr);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(pr, "p");
  gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  const U = k => gl.getUniformLocation(pr, k);
  const uR = U("r"), uT = U("t"), uM = U("m"), uS = U("s");
  const css = getComputedStyle(document.documentElement);
  const rgb = k => css.getPropertyValue(k).trim().split(/\s+/).map(v => v / 255);
  gl.uniform3fv(U("A"), rgb("--fx-rgb")); gl.uniform3fv(U("H"), rgb("--hi-rgb"));
  gl.uniform3fv(U("B"), rgb("--bg-rgb")); gl.uniform3fv(U("T"), rgb("--tint-rgb"));
  const scale = 0.5; // half resolution: the blur hides it and it halves GPU cost
  const size = () => { canvas.width = innerWidth * scale; canvas.height = innerHeight * scale; gl.viewport(0, 0, canvas.width, canvas.height); };
  size(); addEventListener("resize", size);
  let tm = [0.7, 0.8], cm = [0.7, 0.8];
  addEventListener("pointermove", e => tm = [e.clientX / innerWidth, 1 - e.clientY / innerHeight]);
  const draw = now => {
    cm = [cm[0] + (tm[0] - cm[0]) * 0.04, cm[1] + (tm[1] - cm[1]) * 0.04];
    gl.uniform2f(uR, canvas.width, canvas.height);
    gl.uniform1f(uT, now / 1000);
    gl.uniform2f(uM, cm[0], cm[1]);
    gl.uniform1f(uS, scrollY / innerHeight);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    if (!reduce) requestAnimationFrame(draw);
  };
  requestAnimationFrame(draw);
})();
