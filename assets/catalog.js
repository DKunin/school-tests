const controls = document.querySelector(".catalog-controls");
const search = document.querySelector("#topic-search");
const subject = document.querySelector("#subject-select");
const todayOnly = document.querySelector("#today-only");
const summary = document.querySelector(".filter-summary");
const countLabel = document.querySelector("#result-count");
const status = document.querySelector("#filter-status");
const empty = document.querySelector(".catalog-empty");
const emptyHint = empty.querySelector("p");
const results = document.querySelector("#subjects");

const catalogDate = new Intl.DateTimeFormat("sv-SE", { dateStyle: "short", timeZone: "Europe/Moscow" });
const normalize = (text) => text.toLocaleLowerCase("ru").replaceAll("ё", "е");
const groups = Array.from(results.querySelectorAll("[data-subject]"), (group) => ({
  group,
  slug: group.dataset.subject,
  lessons: Array.from(group.querySelectorAll(".lesson-row"), (row) => {
    const title = row.querySelector("h3").textContent;
    const description = row.querySelector(".lesson-description").textContent;
    const addedOn = row.querySelector("time").dateTime;
    return { row, text: normalize(`${title} ${description}`), addedOn };
  }),
}));

function updateResults() {
  const query = normalize(search.value).trim();
  const words = query ? query.split(/\s+/) : [];
  const selectedSubject = subject.value;
  const today = todayOnly.checked ? catalogDate.format(new Date()) : null;
  const filtersLessons = Boolean(query || today);
  const isFiltered = filtersLessons || Boolean(selectedSubject);
  let count = 0;

  for (const { group, slug, lessons } of groups) {
    const subjectMatches = !selectedSubject || selectedSubject === slug;
    let groupCount = 0;
    for (const { row, text, addedOn } of lessons) {
      const dateMatches = !today || addedOn === today;
      row.hidden = !(subjectMatches && dateMatches && words.every((word) => text.includes(word)));
      if (!row.hidden) groupCount += 1;
    }
    group.hidden = !subjectMatches || (filtersLessons && groupCount === 0);
    count += groupCount;
  }

  summary.hidden = !isFiltered;
  countLabel.textContent = `Найдено: ${count}`;
  status.textContent = isFiltered ? countLabel.textContent : "Показаны все темы";
  const showEmpty = filtersLessons && count === 0;
  if (showEmpty) {
    emptyHint.textContent = today && !query && !selectedSubject
      ? "Сегодня новых уроков пока нет."
      : "Попробуй изменить запрос или сбросить фильтры.";
  }
  empty.hidden = !showEmpty;
  results.hidden = showEmpty;
}

search.addEventListener("input", updateResults);
subject.addEventListener("change", updateResults);
todayOnly.addEventListener("change", updateResults);
controls.querySelector(".filter-reset").addEventListener("click", () => {
  search.value = "";
  subject.value = "";
  todayOnly.checked = false;
  search.focus();
  updateResults();
});
window.addEventListener("pageshow", updateResults);
updateResults();
controls.hidden = false;
