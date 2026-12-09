/* Gráficos SVG sin dependencias para las demos: barras, líneas y mapas de calor.
   Cada gráfico tiene tooltip al pasar el ratón y un botón para verlo como tabla. */
(function () {
  "use strict";
  const NS = "http://www.w3.org/2000/svg";
  const registro = [];

  const css = (nombre) => getComputedStyle(document.documentElement).getPropertyValue(nombre).trim();
  const el = (tag, attrs = {}, padre) => {
    const n = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
    if (padre) padre.appendChild(n);
    return n;
  };
  const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  /* ---------- formatos (es-ES) ---------- */
  const nf = (d) => new Intl.NumberFormat("es-ES", { minimumFractionDigits: d, maximumFractionDigits: d, useGrouping: "always" });
  const F = {
    num: (v, d = 0) => (v == null || isNaN(v) ? "—" : nf(d).format(v)),
    pct: (v, d = 1) => (v == null || isNaN(v) ? "—" : nf(d).format(v) + " %"),
    pp: (v, d = 2) => (v == null || isNaN(v) ? "—" : (v > 0 ? "+" : "") + nf(d).format(v) + " pp"),
    eur: (v, d = 0) => (v == null || isNaN(v) ? "—" : nf(d).format(v) + " €"),
    usd: (v, d = 0) => (v == null || isNaN(v) ? "—" : nf(d).format(v) + " $"),
    gbp: (v, d = 0) => (v == null || isNaN(v) ? "—" : "£" + nf(d).format(v)),
    brl: (v, d = 0) => (v == null || isNaN(v) ? "—" : "R$ " + nf(d).format(v)),
    compacto: (v) => {
      if (v == null || isNaN(v)) return "—";
      const a = Math.abs(v);
      if (a >= 1e6) return nf(a >= 1e7 ? 0 : 1).format(v / 1e6) + " M";
      if (a >= 1e3) return nf(a >= 1e4 ? 0 : 1).format(v / 1e3) + " k";
      return nf(a < 10 && a % 1 ? 1 : 0).format(v);
    },
  };

  /* ---------- tooltip ---------- */
  let tip;
  function tooltip(html, x, y) {
    if (!tip) {
      tip = document.createElement("div");
      tip.className = "viz-tip";
      tip.setAttribute("role", "status");
      document.body.appendChild(tip);
    }
    if (html == null) { tip.style.opacity = 0; return; }
    tip.innerHTML = html;
    tip.style.opacity = 1;
    const r = tip.getBoundingClientRect();
    let left = x + 14, top = y + 14;
    if (left + r.width > window.innerWidth - 8) left = x - r.width - 14;
    if (top + r.height > window.innerHeight - 8) top = y - r.height - 14;
    tip.style.left = left + "px";
    tip.style.top = top + "px";
  }
  const filaTip = (color, nombre, valor) =>
    `<div class="viz-tip-row">${color ? `<span class="viz-key" style="background:${color}"></span>` : ""}<span>${esc(nombre)}</span><b>${esc(valor)}</b></div>`;

  /* ---------- escalas ---------- */
  function niceTicks(min, max, n = 5) {
    if (min === max) { max = min + 1; }
    const paso0 = (max - min) / n;
    const mag = Math.pow(10, Math.floor(Math.log10(paso0)));
    const paso = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((p) => p >= paso0);
    const ini = Math.floor(min / paso) * paso, fin = Math.ceil(max / paso) * paso;
    const t = [];
    for (let v = ini; v <= fin + paso / 2; v += paso) t.push(+v.toFixed(10));
    return t;
  }
  const lineal = (d0, d1, r0, r1) => (v) => r0 + ((v - d0) / (d1 - d0 || 1)) * (r1 - r0);

  /* Barra con el extremo de dato redondeado (4px) y la base recta */
  function barra(x, y, w, h, extremo) {
    const r = Math.max(0, Math.min(4, w / 2, h / 2));
    if (h <= 0 || w <= 0) return "";
    if (extremo === "arriba")
      return `M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h}Z`;
    if (extremo === "abajo")
      return `M${x},${y}V${y + h - r}Q${x},${y + h} ${x + r},${y + h}H${x + w - r}Q${x + w},${y + h} ${x + w},${y + h - r}V${y}Z`;
    if (extremo === "derecha")
      return `M${x},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h - r}Q${x + w},${y + h} ${x + w - r},${y + h}H${x}Z`;
    return `M${x + w},${y}H${x + r}Q${x},${y} ${x},${y + r}V${y + h - r}Q${x},${y + h} ${x + r},${y + h}H${x + w}Z`;
  }

  /* Texto oscuro o blanco según la luminancia del fondo */
  function tintaSobre(hex) {
    const h = hex.replace("#", "");
    const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.35 ? "#111111" : "#ffffff";
  }

  function lienzo(cont, alto) {
    cont.innerHTML = "";
    const ancho = Math.max(280, cont.clientWidth);
    const svg = el("svg", { width: ancho, height: alto, viewBox: `0 0 ${ancho} ${alto}`, class: "viz-svg" }, cont);
    return { svg, ancho, alto };
  }

  function leyenda(cont, series) {
    if (series.length < 2) return;
    const l = document.createElement("div");
    l.className = "viz-legend";
    l.innerHTML = series.map((s) => `<span><i style="background:${s.color}"></i>${esc(s.nombre)}</span>`).join("");
    cont.prepend(l);
  }

  /* ---------- barras (verticales u horizontales, agrupadas, con IC opcional) ---------- */
  function barras(cont, o) {
    const horizontal = !!o.horizontal;
    const cats = o.categorias, series = o.series;
    const fmt = o.fmt || F.num, fmtEje = o.fmtEje || F.compacto;
    const n = cats.length;
    const alto = o.alto || (horizontal ? Math.max(160, n * (series.length > 1 ? 34 : 26) + 46) : 280);
    const { svg, ancho } = lienzo(cont, alto);
    const valores = series.flatMap((s) => s.valores.filter((v) => v != null));
    if (o.errores) o.errores.forEach((e) => e && valores.push(e[0], e[1]));
    let min = Math.min(0, ...valores), max = Math.max(0, ...valores);
    if (o.min != null) min = o.min;
    if (o.max != null) max = o.max;
    const ticks = niceTicks(min, max, horizontal ? 4 : 5);
    const t0 = ticks[0], t1 = ticks[ticks.length - 1];
    const ink = css("--viz-ink-2"), grid = css("--viz-grid"), eje = css("--viz-axis");

    const anchoEtiqueta = horizontal ? Math.min(ancho * 0.42, o.anchoEtiqueta || 150) : 0;
    const m = horizontal ? { t: o.lineaRef ? 22 : 8, r: 64, b: 26, l: anchoEtiqueta + 8 } : { t: 12, r: 12, b: o.etiquetasLargas ? 58 : 34, l: 54 };
    const pw = ancho - m.l - m.r, ph = alto - m.t - m.b;
    const val = horizontal ? lineal(t0, t1, m.l, m.l + pw) : lineal(t0, t1, m.t + ph, m.t);
    const banda = (horizontal ? ph : pw) / n;
    const hueco = 2, nS = series.length;
    const grosor = Math.min(horizontal ? 22 : 56, (banda * 0.72 - hueco * (nS - 1)) / nS);

    ticks.forEach((t) => {
      const p = val(t);
      if (horizontal) {
        el("line", { x1: p, x2: p, y1: m.t, y2: m.t + ph, stroke: t === 0 ? eje : grid, "stroke-width": 1 }, svg);
        el("text", { x: p, y: alto - 8, "text-anchor": "middle", class: "viz-tick" }, svg).textContent = fmtEje(t);
      } else {
        el("line", { x1: m.l, x2: m.l + pw, y1: p, y2: p, stroke: t === 0 ? eje : grid, "stroke-width": 1 }, svg);
        el("text", { x: m.l - 8, y: p + 4, "text-anchor": "end", class: "viz-tick" }, svg).textContent = fmtEje(t);
      }
    });

    const cero = val(Math.max(t0, Math.min(0, t1)));
    cats.forEach((c, i) => {
      const centro = (horizontal ? m.t : m.l) + banda * (i + 0.5);
      const ini = centro - (grosor * nS + hueco * (nS - 1)) / 2;
      if (horizontal) {
        const t = el("text", { x: m.l - 8, y: centro + 4, "text-anchor": "end", class: "viz-cat" }, svg);
        t.textContent = recortar(String(c), anchoEtiqueta / 6.4);
      } else {
        const t = el("text", { x: centro, y: m.t + ph + 18, "text-anchor": "middle", class: "viz-cat" }, svg);
        const partes = String(c).split("\n");
        partes.forEach((p, k) => {
          const ts = el("tspan", { x: centro, dy: k ? 13 : 0 }, t);
          ts.textContent = p;
        });
      }
      series.forEach((s, j) => {
        const v = s.valores[i];
        if (v == null) return;
        const color = (s.colores && s.colores[i]) || s.color;
        const a = ini + j * (grosor + hueco);
        const p = val(v);
        let d;
        if (horizontal) d = v >= 0 ? barra(cero, a, p - cero, grosor, "derecha") : barra(p, a, cero - p, grosor, "izquierda");
        else d = v >= 0 ? barra(a, p, grosor, cero - p, "arriba") : barra(a, cero, grosor, p - cero, "abajo");
        const path = el("path", { d, fill: color, class: "viz-mark" }, svg);
        const html = `<div class="viz-tip-title">${esc(String(c).replace("\n", " "))}</div>` +
          series.map((s2, k) => filaTip((s2.colores && s2.colores[i]) || s2.color, s2.nombre, s2.valores[i] == null ? "—" : fmt(s2.valores[i]))).join("") +
          (o.errores && o.errores[i] ? filaTip(null, "IC 95 %", `${fmt(o.errores[i][0])} a ${fmt(o.errores[i][1])}`) : "") +
          (o.extraTip ? o.extraTip(i) : "");
        const zona = horizontal
          ? el("rect", { x: m.l, y: centro - banda / 2, width: pw, height: banda, fill: "transparent" }, svg)
          : el("rect", { x: centro - banda / 2, y: m.t, width: banda, height: ph, fill: "transparent" }, svg);
        if (j === 0) {
          zona.addEventListener("mousemove", (e) => { tooltip(html, e.clientX, e.clientY); svg.querySelectorAll(`[data-cat="${i}"]`).forEach((x) => x.classList.add("on")); });
          zona.addEventListener("mouseleave", () => { tooltip(null); svg.querySelectorAll(".on").forEach((x) => x.classList.remove("on")); });
        } else zona.remove();
        path.setAttribute("data-cat", i);
        if (o.etiquetas && (o.etiquetas === true || o.etiquetas(i, j))) {
          const txt = horizontal
            ? el("text", { x: (v >= 0 ? p + 6 : p - 6), y: a + grosor / 2 + 4, "text-anchor": v >= 0 ? "start" : "end", class: "viz-label" }, svg)
            : el("text", { x: a + grosor / 2, y: v >= 0 ? p - 6 : p + 14, "text-anchor": "middle", class: "viz-label" }, svg);
          txt.textContent = (o.fmtEtiqueta || fmt)(v);
        }
      });
      if (o.errores && o.errores[i]) {
        const [lo, hi] = o.errores[i];
        if (horizontal) {
          el("line", { x1: val(lo), x2: val(hi), y1: centro, y2: centro, stroke: ink, "stroke-width": 1.5 }, svg);
        } else {
          const pl = val(lo), ph2 = val(hi);
          el("line", { x1: centro, x2: centro, y1: pl, y2: ph2, stroke: ink, "stroke-width": 1.5, "pointer-events": "none" }, svg);
          [pl, ph2].forEach((yy) => el("line", { x1: centro - 6, x2: centro + 6, y1: yy, y2: yy, stroke: ink, "stroke-width": 1.5, "pointer-events": "none" }, svg));
        }
      }
    });
    if (o.lineaRef != null) {
      const p = val(o.lineaRef.valor);
      const l = horizontal
        ? el("line", { x1: p, x2: p, y1: m.t - 4, y2: m.t + ph, class: "viz-ref" }, svg)
        : el("line", { x1: m.l, x2: m.l + pw, y1: p, y2: p, class: "viz-ref" }, svg);
      l.setAttribute("pointer-events", "none");
      const t = el("text", horizontal ? { x: p, y: m.t - 8, "text-anchor": "middle", class: "viz-ref-label" } : { x: m.l + pw, y: p - 6, "text-anchor": "end", class: "viz-ref-label" }, svg);
      t.textContent = o.lineaRef.texto;
    }
    leyenda(cont, series);
  }

  function recortar(t, n) { return t.length > n ? t.slice(0, Math.max(3, n - 1)) + "…" : t; }

  /* ---------- líneas (con cruz y tooltip de todas las series) ---------- */
  function lineas(cont, o) {
    const alto = o.alto || 280;
    const { svg, ancho } = lienzo(cont, alto);
    const xs = o.x, series = o.series, fmt = o.fmt || F.num, fmtEje = o.fmtEje || F.compacto;
    const valores = series.flatMap((s) => s.valores.filter((v) => v != null));
    let min = o.min != null ? o.min : Math.min(0, ...valores), max = o.max != null ? o.max : Math.max(...valores);
    const ticks = niceTicks(min, max, 5);
    const t0 = ticks[0], t1 = ticks[ticks.length - 1];
    const m = { t: 12, r: o.etiquetasFinal ? 96 : 16, b: 30, l: 54 };
    const pw = ancho - m.l - m.r, ph = alto - m.t - m.b;
    const X = (i) => m.l + (xs.length === 1 ? pw / 2 : (i / (xs.length - 1)) * pw);
    const Y = lineal(t0, t1, m.t + ph, m.t);
    const grid = css("--viz-grid"), eje = css("--viz-axis"), sup = css("--viz-surface");
    ticks.forEach((t) => {
      el("line", { x1: m.l, x2: m.l + pw, y1: Y(t), y2: Y(t), stroke: t === 0 ? eje : grid }, svg);
      el("text", { x: m.l - 8, y: Y(t) + 4, "text-anchor": "end", class: "viz-tick" }, svg).textContent = fmtEje(t);
    });
    const cada = Math.max(1, Math.ceil(xs.length / Math.max(2, Math.floor(pw / 70))));
    xs.forEach((x, i) => {
      if (i % cada === 0 || i === xs.length - 1) {
        if (i !== xs.length - 1 && xs.length - 1 - i < cada * 0.6) return;
        el("text", { x: X(i), y: alto - 8, "text-anchor": "middle", class: "viz-tick" }, svg).textContent = (o.fmtX || String)(x);
      }
    });
    series.forEach((s) => {
      let d = "", abierto = false;
      s.valores.forEach((v, i) => {
        if (v == null) { abierto = false; return; }
        d += (abierto ? "L" : "M") + X(i) + "," + Y(v);
        abierto = true;
      });
      el("path", { d, fill: "none", stroke: s.color, "stroke-width": 2, "stroke-dasharray": s.discontinua ? "5 4" : "none", "stroke-linejoin": "round", "stroke-linecap": "round" }, svg);
      if (o.etiquetasFinal) {
        let k = s.valores.length - 1;
        while (k >= 0 && s.valores[k] == null) k--;
        if (k >= 0) el("text", { x: X(k) + 8, y: Y(s.valores[k]) + 4, class: "viz-label" }, svg).textContent = s.nombre;
      }
    });
    const cruz = el("line", { y1: m.t, y2: m.t + ph, class: "viz-cross", visibility: "hidden" }, svg);
    const puntos = series.map((s) => el("circle", { r: 4.5, fill: s.color, stroke: sup, "stroke-width": 2, visibility: "hidden" }, svg));
    const zona = el("rect", { x: m.l, y: m.t, width: pw, height: ph, fill: "transparent" }, svg);
    zona.addEventListener("mousemove", (e) => {
      const r = svg.getBoundingClientRect();
      const i = Math.max(0, Math.min(xs.length - 1, Math.round(((e.clientX - r.left - m.l) / pw) * (xs.length - 1))));
      cruz.setAttribute("x1", X(i)); cruz.setAttribute("x2", X(i)); cruz.setAttribute("visibility", "visible");
      series.forEach((s, j) => {
        const v = s.valores[i];
        puntos[j].setAttribute("visibility", v == null ? "hidden" : "visible");
        if (v != null) { puntos[j].setAttribute("cx", X(i)); puntos[j].setAttribute("cy", Y(v)); }
      });
      tooltip(`<div class="viz-tip-title">${esc((o.fmtXTip || o.fmtX || String)(xs[i]))}</div>` +
        series.map((s) => filaTip(s.color, s.nombre, s.valores[i] == null ? "—" : fmt(s.valores[i]))).join("") +
        (o.extraTip ? o.extraTip(i) : ""), e.clientX, e.clientY);
    });
    zona.addEventListener("mouseleave", () => { tooltip(null); cruz.setAttribute("visibility", "hidden"); puntos.forEach((p) => p.setAttribute("visibility", "hidden")); });
    if (!o.etiquetasFinal) leyenda(cont, series);
  }

  /* ---------- mapa de calor (escala secuencial azul) ---------- */
  function calor(cont, o) {
    const filas = o.filas, cols = o.columnas, v = o.valores;
    const fmt = o.fmt || F.num;
    const celda = o.celda || 28;
    const etqF = o.anchoFilas || 70;
    const alto = 30 + filas.length * (celda + 2) + 20;
    const { svg, ancho } = lienzo(cont, alto);
    const anchoCelda = Math.max(14, Math.min(64, (ancho - etqF - 10) / cols.length - 2));
    const plano = v.flat().filter((x) => x != null);
    const maxV = o.max != null ? o.max : Math.max(...plano);
    const minV = o.min != null ? o.min : Math.min(...plano);
    const rampa = ["--seq-100", "--seq-200", "--seq-300", "--seq-400", "--seq-500", "--seq-600", "--seq-700"].map(css);
    const color = (x) => {
      const t = Math.max(0, Math.min(1, (x - minV) / (maxV - minV || 1)));
      return rampa[Math.min(rampa.length - 1, Math.floor(t * rampa.length))];
    };
    const cadaCol = Math.max(1, Math.ceil(cols.length / Math.floor((ancho - etqF) / 34)));
    cols.forEach((c, j) => {
      if (j % cadaCol) return;
      el("text", { x: etqF + j * (anchoCelda + 2) + anchoCelda / 2, y: 18, "text-anchor": "middle", class: "viz-tick" }, svg).textContent = c;
    });
    filas.forEach((f, i) => {
      const y = 26 + i * (celda + 2);
      el("text", { x: etqF - 8, y: y + celda / 2 + 4, "text-anchor": "end", class: "viz-cat" }, svg).textContent = f;
      cols.forEach((c, j) => {
        const x = etqF + j * (anchoCelda + 2);
        const val = v[i][j];
        if (val == null) return;
        const r = el("rect", { x, y, width: anchoCelda, height: celda, rx: 3, fill: color(val), class: "viz-cell" }, svg);
        if (o.mostrarValores && anchoCelda >= 30) {
          el("text", { x: x + anchoCelda / 2, y: y + celda / 2 + 4, "text-anchor": "middle", class: "viz-cell-label", fill: tintaSobre(color(val)), "pointer-events": "none" }, svg).textContent = (o.fmtCelda || fmt)(val);
        }
        r.addEventListener("mousemove", (e) => tooltip(`<div class="viz-tip-title">${esc(o.tituloTip ? o.tituloTip(i, j) : f + " · " + c)}</div>` + filaTip(null, o.nombreValor || "Valor", fmt(val)) + (o.extraTip ? o.extraTip(i, j) : ""), e.clientX, e.clientY));
        r.addEventListener("mouseleave", () => tooltip(null));
      });
    });
    const ley = document.createElement("div");
    ley.className = "viz-scale";
    ley.innerHTML = `<span>${esc((o.fmtCelda || fmt)(minV))}</span><i style="background:linear-gradient(90deg,${rampa.join(",")})"></i><span>${esc((o.fmtCelda || fmt)(maxV))}</span>`;
    cont.appendChild(ley);
  }

  /* ---------- tabla ---------- */
  function tabla(cont, o) {
    const cols = o.columnas;
    const h = ['<div class="viz-table-wrap"><table class="viz-table"><thead><tr>'];
    cols.forEach((c) => h.push(`<th class="${c.num ? "num" : ""}">${esc(c.titulo)}</th>`));
    h.push("</tr></thead><tbody>");
    o.filas.forEach((f) => {
      h.push("<tr>");
      cols.forEach((c) => {
        const v = typeof c.valor === "function" ? c.valor(f) : f[c.clave];
        h.push(`<td class="${c.num ? "num" : ""}">${c.html ? v : esc(c.fmt ? c.fmt(v, f) : v == null ? "—" : v)}</td>`);
      });
      h.push("</tr>");
    });
    h.push("</tbody></table></div>");
    cont.innerHTML = h.join("");
  }

  /* ---------- figura: gráfico + botón "Ver tabla" + redibujado ---------- */
  function figura(id, dibujar, tablaSpec) {
    const fig = document.getElementById(id);
    if (!fig) return;
    let cuerpo = fig.querySelector(".viz-body");
    if (!cuerpo) { cuerpo = document.createElement("div"); cuerpo.className = "viz-body"; fig.appendChild(cuerpo); }
    let modoTabla = false;
    if (tablaSpec && !fig.querySelector(".viz-toggle")) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "viz-toggle";
      b.textContent = "Ver tabla";
      b.setAttribute("aria-pressed", "false");
      b.addEventListener("click", () => {
        modoTabla = !modoTabla;
        b.textContent = modoTabla ? "Ver gráfico" : "Ver tabla";
        b.setAttribute("aria-pressed", String(modoTabla));
        pintar();
      });
      const cab = fig.querySelector(".viz-head") || fig;
      cab.appendChild(b);
    }
    const pintar = () => { tooltip(null); if (modoTabla) tabla(cuerpo, typeof tablaSpec === "function" ? tablaSpec() : tablaSpec); else dibujar(cuerpo); };
    const entrada = { pintar };
    registro.push(entrada);
    pintar();
    return entrada;
  }

  let t;
  window.addEventListener("resize", () => { clearTimeout(t); t = setTimeout(() => registro.forEach((r) => r.pintar()), 150); });
  window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => registro.forEach((r) => r.pintar()));

  window.Viz = { barras, lineas, calor, tabla, figura, F, css, redibujar: () => registro.forEach((r) => r.pintar()), limpiar: () => (registro.length = 0) };
})();
