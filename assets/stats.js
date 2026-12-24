const byId = id => document.getElementById(id);
const period = byId("stats-period");
const status = byId("stats-status");
const retry = byId("stats-retry");
const report = byId("stats-report");
const number = new Intl.NumberFormat("ru");
const date = new Intl.DateTimeFormat("ru", { day: "numeric", month: "short", timeZone: "UTC" });
const displayDate = day => date.format(new Date(day));
const titles = new Map(Array.from(byId("stats-titles").content.children, node => [node.dataset.path, node.textContent]));
const labels = { phone: "Телефоны", tablet: "Планшеты", desktop: "Компьютеры" };

function duration(milliseconds) {
  if (milliseconds === null) return "—";
  const seconds = Math.round(milliseconds / 1000);
  if (seconds === 0 && milliseconds > 0) return "< 1 с";
  const minutes = Math.floor(seconds / 60);
  return minutes ? `${number.format(minutes)} мин ${seconds % 60} с` : `${seconds} с`;
}

function element(tag, label) {
  const node = document.createElement(tag);
  if (label !== undefined) node.textContent = label;
  return node;
}

function row(heading, ...values) {
  const tr = element("tr");
  const th = element("th");
  th.scope = "row";
  th.append(heading);
  tr.append(th, ...values.map(value => element("td", value)));
  return tr;
}

function renderDays(days) {
  const max = Math.max(1, ...days.map(({ visitors }) => visitors));
  byId("chart-max").textContent = number.format(max);
  byId("chart-bars").replaceChildren(...days.map(({ day, visitors }) => {
    const bar = element("span");
    bar.style.setProperty("--bar-height", `${visitors / max * 100}%`);
    bar.title = `${displayDate(day)} · ${number.format(visitors)}`;
    return bar;
  }));
  const ticks = [days[0], days[Math.floor(days.length / 2)], days.at(-1)];
  byId("chart-dates").replaceChildren(...ticks.map(({ day }) => element("span", displayDate(day))));
  byId("stats-days").replaceChildren(...days.map(({ day, visitors, views }) =>
    row(displayDate(day), number.format(visitors), number.format(views))));
}

function renderDevices(devices, totalViews) {
  const percent = new Intl.NumberFormat("ru", { style: "percent", maximumFractionDigits: 1 });
  byId("stats-devices").replaceChildren(...devices.map(({ device, views }) => {
    const share = totalViews ? views / totalViews : 0;
    const item = element("li");
    const heading = element("div");
    heading.append(element("span", labels[device]), element("strong", percent.format(share)));
    const bar = element("div");
    bar.className = "stats-device-bar";
    bar.setAttribute("aria-hidden", "true");
    const fill = element("span");
    fill.style.setProperty("--device-width", `${share * 100}%`);
    bar.append(fill);
    item.append(heading, bar);
    return item;
  }));
}

function renderPages(pages) {
  byId("stats-pages").replaceChildren(...pages.map(({ page, views, averageMs }) => {
    const title = titles.get(page);
    const heading = title ? element("a", title) : page;
    if (title) heading.href = page;
    return row(heading, number.format(views), duration(averageMs));
  }));
}

let pending;
async function loadReport() {
  pending?.abort();
  const controller = new AbortController();
  pending = controller;
  report.hidden = true;
  retry.hidden = true;
  status.hidden = false;
  status.textContent = "Загружаем статистику…";
  try {
    const response = await fetch(`/api/stats?days=${period.value}`, {
      signal: controller.signal,
      credentials: "omit"
    });
    if (!response.ok) throw new Error("Stats request failed");
    const data = await response.json();
    if (controller.signal.aborted) return;
    if (!data.total.views) {
      status.textContent = "За выбранный период пока нет посещений.";
      return;
    }

    byId("total-visitors").textContent = number.format(data.total.visitors);
    byId("total-views").textContent = number.format(data.total.views);
    byId("total-time").textContent = duration(data.total.averageMs);
    renderDays(data.days);
    renderDevices(data.devices, data.total.views);
    renderPages(data.pages);
    status.hidden = true;
    report.hidden = false;
  } catch {
    if (controller.signal.aborted) return;
    status.textContent = "Не удалось загрузить статистику.";
    retry.hidden = false;
  }
}

const optOut = byId("stats-optout");
const preferenceStatus = byId("stats-preference-status");
if (navigator.globalPrivacyControl || ["1", "yes"].includes(navigator.doNotTrack)) {
  preferenceStatus.textContent = "Участие отключено настройкой браузера.";
} else {
  try {
    optOut.checked = localStorage.getItem("school-stats-optout") === "1";
    byId("stats-preference").hidden = false;
  } catch {
    preferenceStatus.textContent = "Этот браузер не разрешает сохранить настройку участия.";
  }
}
optOut.addEventListener("change", () => {
  try {
    if (optOut.checked) {
      localStorage.setItem("school-stats-optout", "1");
    } else {
      localStorage.removeItem("school-stats-optout");
    }
    preferenceStatus.textContent = optOut.checked ? "Новые просмотры этого браузера не учитываются." : "Участие включено.";
  } catch {
    optOut.checked = !optOut.checked;
    preferenceStatus.textContent = "Не удалось сохранить настройку участия.";
  }
});

period.addEventListener("change", loadReport);
retry.addEventListener("click", loadReport);
loadReport();
