import { access, readFile } from "node:fs/promises";
import { constants } from "node:fs";
import path from "node:path";
import { loadCatalog, rootDirectory } from "./catalog.mjs";

const outputDirectory = path.join(rootDirectory, "dist");
const configuredBasePath = (process.env.SITE_BASE_PATH || "").trim().replace(/^\/+|\/+$/g, "");
const sitePrefix = configuredBasePath ? `/${configuredBasePath}` : "";
const subjects = await loadCatalog();
const expectedFiles = [
  "index.html",
  "stats/index.html",
  "assets/catalog.js",
  "assets/favicon.svg",
  "assets/site.css",
  "assets/stats.css",
  "assets/stats.js",
  "assets/visit.js",
  ...subjects.map((subject) => `subjects/${subject.slug}/index.html`),
  ...subjects.flatMap((subject) => subject.lessons.map((lesson) => `${subject.slug}/${lesson.slug}/index.html`))
];

for (const relativePath of expectedFiles) {
  await access(path.join(outputDirectory, relativePath), constants.R_OK);
}

const home = await readFile(path.join(outputDirectory, "index.html"), "utf8");
const stats = await readFile(path.join(outputDirectory, "stats", "index.html"), "utf8");
const tracker = '<script defer src="/assets/visit.js"></script>';
const analyticsEnabled = !sitePrefix;
if (!home.includes(`href="${sitePrefix}/stats/"`) ||
    stats.includes(tracker) ||
    stats.includes('<script defer src="/assets/stats.js"></script>') !== analyticsEnabled) {
  throw new Error("Сборка страницы статистики не соответствует режиму публикации");
}
if (!home.includes(`<script defer src="${sitePrefix}/assets/catalog.js?v=today-filter"></script>`)) {
  throw new Error("На главной не подключён скрипт каталога");
}
if (!/<label class="filter-toggle">\s*<input id="today-only" type="checkbox" role="switch">\s*<span>Уроки за сегодня<\/span>/.test(home)) {
  throw new Error("На главной нет доступного переключателя уроков за сегодня");
}
const selector = home.match(/<select id="subject-select">([\s\S]*?)<\/select>/)?.[1] ?? "";
const filterValues = [...selector.matchAll(/<option value="([^"]*)">/g)].map(([, value]) => value);
if (filterValues.join(",") !== ["", ...subjects.map(({ slug }) => slug)].join(",")) {
  throw new Error("Список фильтра не совпадает с предметами каталога");
}
const subjectList = home.slice(home.indexOf('<div class="subject-list" id="subjects">'));
for (const subject of subjects) {
  if (!subjectList.includes(subject.title) ||
      !subjectList.includes(`data-subject="${subject.slug}" aria-labelledby="subject-${subject.slug}"`)) {
    throw new Error(`На главной нет раздела предмета ${subject.title}`);
  }
  const subjectPage = path.join("subjects", subject.slug, "index.html");
  const html = await readFile(path.join(outputDirectory, subjectPage), "utf8");
  checkLessonRows(html, subject.lessons, subjectPage);
  checkTracker(html, subjectPage);
  for (const lesson of subject.lessons) {
    const lessonPage = path.join(subject.slug, lesson.slug, "index.html");
    const lessonHtml = await readFile(path.join(outputDirectory, lessonPage), "utf8");
    checkTracker(lessonHtml, lessonPage);
    if (lessonHtml.includes("connect-src 'self'") !== analyticsEnabled) {
      throw new Error(`${lessonPage}: сетевой доступ не соответствует режиму публикации`);
    }
  }
}
checkLessonRows(home, subjects.flatMap(({ lessons }) => lessons), "index.html");
checkTracker(home, "index.html");

function checkTracker(html, page) {
  if (html.includes(tracker) !== analyticsEnabled) {
    throw new Error(`${page}: скрипт статистики не соответствует режиму публикации`);
  }
}

function checkLessonRows(html, lessons, page) {
  const rows = [...html.matchAll(/<article class="lesson-row">([\s\S]*?)<\/article>/g)].map(([, row]) => row);
  for (const lesson of lessons) {
    const href = `href="${sitePrefix}/${lesson.subject}/${lesson.slug}/"`;
    const row = rows.find((row) => row.includes(href));
    if (!row) throw new Error(`${page}: нет карточки урока ${lesson.title}`);
    const date = new RegExp(`<time datetime="${lesson.addedOn}">\\S[^<]*</time>`);
    if (!date.test(row)) throw new Error(`${page}: нет даты добавления урока ${lesson.title}`);
  }
}

console.log(`Проверено: ${expectedFiles.length} файлов сборки.`);
