import { cp, mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { loadCatalog, rootDirectory } from "./catalog.mjs";
import { statsContent } from "./stats-page.mjs";

const outputDirectory = path.join(rootDirectory, "dist");
const configuredBasePath = (process.env.SITE_BASE_PATH || "").trim().replace(/^\/+|\/+$/g, "");
const analyticsEnabled = !configuredBasePath;
const sitePath = (relativePath = "") => {
  const parts = [configuredBasePath, relativePath.replace(/^\/+|\/+$/g, "")].filter(Boolean);
  const value = `/${parts.join("/")}`;
  return relativePath.endsWith("/") || relativePath === ""
    ? (value.endsWith("/") ? value : `${value}/`)
    : value;
};

const escapeHtml = (value) => String(value)
  .replaceAll("&", "&amp;")
  .replaceAll("<", "&lt;")
  .replaceAll(">", "&gt;")
  .replaceAll('"', "&quot;");

const addedDateFormat = new Intl.DateTimeFormat("ru", { dateStyle: "long", timeZone: "UTC" });

const mark = `
  <svg class="brand-mark" viewBox="0 0 32 32" aria-hidden="true">
    <rect width="32" height="32" rx="9" fill="currentColor" opacity=".22"/>
    <path d="M8 23 23 8v15H8Z" fill="currentColor"/>
  </svg>`;

const tracker = '<script defer src="/assets/visit.js"></script>';

function documentTemplate({ title, description, content, isCatalog = false, isStats = false }) {
  return `<!doctype html>
<html lang="ru">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="color-scheme" content="light">
  <meta http-equiv="Content-Security-Policy" content="default-src 'self'; style-src 'self'; img-src 'self'; base-uri 'none'; form-action 'none'">
  <meta name="description" content="${escapeHtml(description)}">
  ${isStats ? '<meta name="robots" content="noindex">' : ""}
  <title>${escapeHtml(title)}</title>
  <link rel="icon" href="${sitePath("assets/favicon.svg")}" type="image/svg+xml">
  <link rel="stylesheet" href="${sitePath("assets/site.css")}${isCatalog ? "?v=today-filter" : ""}">${isCatalog ? `
  <script defer src="${sitePath("assets/catalog.js")}?v=today-filter"></script>` : ""}
  ${isStats ? `<link rel="stylesheet" href="${sitePath("assets/stats.css")}">` : ""}
  ${isStats && analyticsEnabled ? '<script defer src="/assets/stats.js"></script>' : ""}
  ${!isStats && analyticsEnabled ? tracker : ""}
</head>
<body>
  <a class="skip-link" href="#content">К содержанию</a>
  <header class="site-header">
    <div class="site-wrap header-inner">
      <a class="brand" href="${sitePath()}">${mark}<span>Школьные темы</span></a>${isCatalog ? `
      <a class="header-link" href="${sitePath("stats/")}">Статистика</a>` : `
      <a class="header-link" href="${sitePath()}#subjects">Все предметы</a>`}
    </div>
  </header>
  ${content}
  <footer class="site-footer"><div class="site-wrap">Новые темы добавляются постепенно.</div></footer>
</body>
</html>\n`;
}

function trianglePreview() {
  return `<svg class="lesson-preview" viewBox="0 0 260 150" role="img" aria-label="Прямоугольный треугольник со сторонами 3, 4 и 5">
    <path d="M35 125H210V25Z" fill="#e7efe2"/>
    <path d="M35 125H210" stroke="#14624f" stroke-width="4"/>
    <path d="M210 125V25" stroke="#ad4325" stroke-width="4"/>
    <path d="M35 125 210 25" stroke="#6443a6" stroke-width="4"/>
    <path d="M195 125v-15h15" fill="none" stroke="#60736c" stroke-width="2"/>
    <text x="113" y="145" fill="#14624f">4 м</text>
    <text x="220" y="83" fill="#ad4325">3 м</text>
    <text x="92" y="66" fill="#6443a6">5 м</text>
  </svg>`;
}

function lessonRow(lesson, includePreview = false) {
  const url = sitePath(`${lesson.subject}/${lesson.slug}/`);
  return `<article class="lesson-row">
    <div class="lesson-copy">
      <h3><a href="${url}">${escapeHtml(lesson.title)}</a></h3>
      <p class="lesson-meta">${escapeHtml(lesson.grade)} · ${escapeHtml(lesson.duration)}</p>
      <p class="lesson-meta">Добавлено <time datetime="${lesson.addedOn}">${addedDateFormat.format(new Date(lesson.addedOn))}</time></p>
      <p class="lesson-description">${escapeHtml(lesson.description)}</p>
    </div>
    ${includePreview ? `<div class="preview-frame">${trianglePreview()}</div>` : ""}
    <a class="lesson-action" href="${url}">Начать урок <span aria-hidden="true">→</span></a>
  </article>`;
}

function catalogControls(subjects) {
  const options = subjects.map(({ slug, title }) =>
    `<option value="${slug}">${escapeHtml(title)}</option>`
  ).join("\n              ");

  return `<section class="catalog-controls" aria-label="Поиск и фильтрация" hidden>
        <div class="filter-grid">
          <div class="filter-field">
            <label for="topic-search">Поиск по темам</label>
            <div class="search-wrap">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="10.8" cy="10.8" r="6.3"/><path d="m15.4 15.4 4.1 4.1"/></svg>
              <input id="topic-search" type="search" placeholder="Например, тригонометрия" autocomplete="off">
            </div>
          </div>
          <div class="filter-field">
            <label for="subject-select">Предмет</label>
            <div class="select-wrap">
              <select id="subject-select">
                <option value="">Все предметы</option>
                ${options}
              </select>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>
            </div>
          </div>
        </div>
        <div class="filter-options">
          <label class="filter-toggle">
            <input id="today-only" type="checkbox" role="switch">
            <span>Уроки за сегодня</span>
          </label>
          <div class="filter-summary" hidden>
            <p id="result-count"></p>
            <button class="filter-reset" type="button">Сбросить</button>
          </div>
        </div>
        <p class="visually-hidden" id="filter-status" role="status"></p>
      </section>
      <div class="catalog-empty" hidden>
        <h2>Темы не найдены</h2>
        <p></p>
      </div>`;
}

function homePage(subjects) {
  const subjectSections = subjects.map((subject) => {
    const lessons = subject.lessons.length
      ? subject.lessons.map((lesson, index) => lessonRow(lesson, subject.slug === "math" && index === 0)).join("\n")
      : '<p class="empty-state">Уроки скоро появятся</p>';
    return `<section class="subject-band" data-subject="${subject.slug}" aria-labelledby="subject-${subject.slug}">
      <h2 id="subject-${subject.slug}"><a href="${sitePath(`subjects/${subject.slug}/`)}">${escapeHtml(subject.title)}</a></h2>
      ${lessons}
    </section>`;
  }).join("\n");

  return documentTemplate({
    title: "Школьные темы",
    description: "Короткие наглядные уроки с примерами и самопроверкой.",
    isCatalog: true,
    content: `<main class="site-wrap" id="content">
      <section class="catalog-hero">
        <h1>Выбери тему</h1>
        <p>Короткие наглядные уроки с примерами и самопроверкой.</p>
      </section>
      ${catalogControls(subjects)}
      <div class="subject-list" id="subjects">${subjectSections}</div>
    </main>`
  });
}

function subjectPage(subject) {
  const lessons = subject.lessons.length
    ? subject.lessons.map((lesson) => lessonRow(lesson, subject.slug === "math")).join("\n")
    : `<div class="subject-empty"><p>Уроки скоро появятся.</p><a href="${sitePath()}">Вернуться ко всем предметам</a></div>`;

  return documentTemplate({
    title: `${subject.title} — Школьные темы`,
    description: subject.description,
    content: `<main class="site-wrap" id="content">
      <nav class="breadcrumbs" aria-label="Хлебные крошки"><a href="${sitePath()}">Все предметы</a><span aria-hidden="true">/</span><span>${escapeHtml(subject.title)}</span></nav>
      <section class="subject-hero"><h1>${escapeHtml(subject.title)}</h1><p>${escapeHtml(subject.description)}</p></section>
      <section class="subject-band subject-band--page" aria-label="Уроки">${lessons}</section>
    </main>`
  });
}

async function build() {
  const subjects = await loadCatalog();
  await mkdir(outputDirectory, { recursive: true });
  await cp(path.join(rootDirectory, "assets"), path.join(outputDirectory, "assets"), { recursive: true, force: true });
  await writeFile(path.join(outputDirectory, "index.html"), homePage(subjects), "utf8");
  await mkdir(path.join(outputDirectory, "stats"), { recursive: true });
  await writeFile(path.join(outputDirectory, "stats", "index.html"), documentTemplate({
    title: "Статистика — Школьные темы",
    description: "Посещения школьных тем",
    isStats: true,
    content: statsContent({ sitePath, subjects, enabled: analyticsEnabled, escapeHtml })
  }), "utf8");

  for (const subject of subjects) {
    const subjectOutput = path.join(outputDirectory, "subjects", subject.slug);
    await mkdir(subjectOutput, { recursive: true });
    await writeFile(path.join(subjectOutput, "index.html"), subjectPage(subject), "utf8");

    for (const lesson of subject.lessons) {
      const lessonOutput = path.join(outputDirectory, lesson.subject, lesson.slug);
      await mkdir(lessonOutput, { recursive: true });
      const source = path.join(lesson.sourceDirectory, "index.html");
      const destination = path.join(lessonOutput, "index.html");
      if (analyticsEnabled) {
        const html = await readFile(source, "utf8");
        const instrumented = html
          .replace("script-src 'unsafe-inline'", "script-src 'unsafe-inline' 'self'; connect-src 'self'")
          .replace(/<\/head>/i, `${tracker}\n</head>`);
        await writeFile(destination, instrumented, "utf8");
      } else {
        await cp(source, destination, { force: true });
      }
    }
  }

  await writeFile(path.join(outputDirectory, ".nojekyll"), "", "utf8");
  const lessonCount = subjects.reduce((total, subject) => total + subject.lessons.length, 0);
  console.log(`Собрано: предметов — ${subjects.length}, уроков — ${lessonCount}.`);
}

await build();
