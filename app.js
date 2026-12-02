// Página de estado de davidsmh.es. Los datos los da el vigilante externo (Worker «avisos» en Cloudflare),
// que comprueba todo cada 5 minutos. Esta página solo los pinta y se refresca cada minuto.
const API = "https://avisos.davidsmh.es/public/status";
const REFRESH_MS = 60_000;
const TZ = "Europe/Madrid";

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const nf = new Intl.NumberFormat("es-ES", { maximumFractionDigits: 2 });

const STATE = {
  ok: "Operativo",
  warn: "Respuesta irregular",
  down: "Caído",
  maint: "Mantenimiento",
  unknown: "Sin datos",
};
const OVERALL = {
  ok: ["Todo funciona", "Todos los sistemas operativos"],
  warn: ["Todo funciona", "Algún servicio responde de forma irregular"],
  partial: ["Hay servicios con problemas", "Incidencia parcial"],
  major: ["El servidor no responde", "Incidencia grave"],
  maint: ["Mantenimiento programado", "Reinicio semanal del servidor"],
  unknown: ["Sin datos recientes", "El vigilante no ha comprobado nada en los últimos 20 minutos"],
};

function ago(sec) {
  sec = Math.max(0, Math.round(sec));
  if (sec < 60) return "hace unos segundos";
  const m = Math.round(sec / 60);
  if (m < 60) return `hace ${m} min`;
  const h = Math.floor(m / 60);
  if (h < 48) return `hace ${h} h${m % 60 ? ` ${m % 60} min` : ""}`;
  return `hace ${Math.floor(h / 24)} días`;
}
function dur(sec) {
  sec = Math.max(0, Math.round(sec));
  const m = Math.round(sec / 60);
  if (m < 1) return "menos de 1 min";
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  if (h < 48) return `${h} h${m % 60 ? ` ${m % 60} min` : ""}`;
  return `${Math.floor(h / 24)} d ${h % 24} h`;
}
const fmtDate = (t, o) => new Date(t * 1000).toLocaleString("es-ES", { timeZone: TZ, ...o });
const when = (t) => fmtDate(t, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
const dayLabel = (k) => new Date(k + "T12:00:00Z").toLocaleDateString("es-ES", { timeZone: "UTC", weekday: "short", day: "numeric", month: "short" });
const bucket = (p) => (p == null ? null : p >= 100 ? "100" : p >= 99 ? "99" : p >= 95 ? "95" : "0");

let data = null;

function renderHero(d, now) {
  const [title, label] = OVERALL[d.overall] || OVERALL.unknown;
  $("hero-pill").dataset.s = d.overall;
  $("hero-pill").lastElementChild.textContent = label;
  $("hero-title").textContent = title;
  const bits = [];
  if (d.checked) bits.push(`Comprobado ${ago(now - d.checked)}`);
  if (d.pi?.uptime != null) bits.push(`servidor encendido desde ${dur(d.pi.uptime + (now - d.pi.last))}`);
  else if (d.pi?.last) bits.push(`última señal del servidor ${ago(now - d.pi.last)}`);
  if (d.pi?.temp != null) bits.push(`${nf.format(d.pi.temp)} °C`);
  $("hero-meta").textContent = bits.join(" · ") || " ";
}

function renderOpen(d, now) {
  const el = $("open");
  const open = d.incidents?.open || [];
  el.hidden = !open.length;
  if (!open.length) return;
  el.innerHTML = `<h2>Incidencias en curso</h2><ul>${open
    .map((i) => `<li><span>${esc(i.name)}</span><span class="when">desde ${esc(when(i.since))} · ${esc(dur(now - i.since))}</span></li>`)
    .join("")}</ul>`;
}

function rowHtml(it, days) {
  const name = it.url
    ? `<a class="name" href="${esc(it.url)}" rel="noopener">${esc(it.name)}</a>`
    : `<span class="name">${esc(it.name)}</span>`;
  const tag = it.vpn ? `<span class="tag" title="Solo accesible por VPN o desde casa">VPN</span>` : "";
  const ms = it.status === "ok" && it.ms != null ? `<span class="ms">${it.ms} ms</span>` : "";
  const bars = it.days.map((p, i) => `<i data-k="${days[i]}"${p == null ? "" : ` data-p="${bucket(p)}" data-v="${p}"`}></i>`).join("");
  const up = it.uptime == null ? "—" : `${nf.format(it.uptime)} %`;
  return `<li class="row">
    <div class="svc"><span class="dot" data-s="${it.status}"></span>
      <div class="names">${name}${tag}${it.desc ? `<div class="desc">${esc(it.desc)}</div>` : ""}</div></div>
    <div class="state" data-s="${it.status}"><b>${STATE[it.status] || STATE.unknown}</b>${ms}</div>
    <div class="hist"><div class="bars" aria-hidden="true">${bars}</div><span class="up" title="Disponibilidad en los últimos 90 días">${up}</span></div>
  </li>`;
}

function renderGroups(d) {
  $("groups").innerHTML = d.groups
    .map((g) => {
      const ok = g.items.filter((i) => i.status === "ok").length;
      return `<section class="card group"><h2><span>${esc(g.name)}</span><span class="count">${ok}/${g.items.length} operativos</span></h2>
        <ul class="list">${g.items.map((it) => rowHtml(it, d.days)).join("")}</ul></section>`;
    })
    .join("");
}

function renderRecent(d) {
  const rec = d.incidents?.recent || [];
  $("recent").hidden = !rec.length;
  $("recent-list").innerHTML = rec
    .slice(0, 15)
    .map((i) => `<li><span>${esc(i.name)}</span><span class="when">${esc(when(i.since))} · ${esc(dur(i.end - i.since))}</span></li>`)
    .join("");
}

function render() {
  if (!data) return;
  const now = Math.floor(Date.now() / 1000);
  renderHero(data, now);
  renderOpen(data, now);
  renderGroups(data);
  renderRecent(data);
  const s = data.overall;
  document.title = `${s === "ok" || s === "warn" ? "✅" : s === "maint" ? "🔧" : s === "unknown" ? "❔" : "🔴"} Estado · davidsmh.es`;
}

async function load() {
  try {
    const r = await fetch(API, { cache: "no-store" });
    if (!r.ok) throw new Error("HTTP " + r.status);
    data = await r.json();
    render();
  } catch (e) {
    if (!data) {
      $("hero-pill").dataset.s = "unknown";
      $("hero-pill").lastElementChild.textContent = "Sin conexión";
      $("hero-title").textContent = "No se puede obtener el estado";
      $("hero-meta").textContent = "El vigilante no responde. Se reintentará en un minuto.";
    } else {
      $("hero-meta").textContent += " · sin conexión con el vigilante, datos de la última lectura";
    }
  }
}

// tooltip de las barras de 90 días
const tip = $("tip");
document.addEventListener("pointerover", (e) => {
  const b = e.target.closest(".bars i");
  if (!b) return void (tip.hidden = true);
  const v = b.dataset.v;
  tip.textContent = `${dayLabel(b.dataset.k)} · ${v == null ? "sin datos" : nf.format(+v) + " % disponible"}`;
  const r = b.getBoundingClientRect();
  tip.style.left = `${Math.min(Math.max(r.left + r.width / 2, 90), innerWidth - 90)}px`;
  tip.style.top = `${r.top}px`;
  tip.hidden = false;
});
addEventListener("scroll", () => (tip.hidden = true), { passive: true });

load();
setInterval(load, REFRESH_MS);
setInterval(render, 30_000); // los «hace X min» siguen avanzando entre lecturas
document.addEventListener("visibilitychange", () => document.visibilityState === "visible" && load());
