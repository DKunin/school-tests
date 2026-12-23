const controls = document.querySelector(".catalog-controls");
const search = document.querySelector("#topic-search");
const subject = document.querySelector("#subject-select");
const summary = document.querySelector(".filter-summary");
const countLabel = document.querySelector("#result-count");
const status = document.querySelector("#filter-status");
const empty = document.querySelector(".catalog-empty");
const results = document.querySelector("#subjects");

const normalize = (text) => text.toLocaleLowerCase("ru").replaceAll("ё", "е");
const groups = Array.from(results.querySelectorAll("[data-subject]"), (group) => ({
  group,
  slug: group.dataset.subject,
  lessons: Array.from(group.querySelectorAll(".lesson-row"), (row) => {
    const title = row.querySelector("h3").textContent;
    const description = row.querySelector(".lesson-description").textContent;
    return { row, text: normalize(`${title} ${description}`) };
  }),
}));

function updateResults() {
  const query = normalize(search.value).trim();
  const words = query ? query.split(/\s+/) : [];
  const selectedSubject = subject.value;
  const isFiltered = Boolean(query || selectedSubject);
  let count = 0;

  for (const { group, slug, lessons } of groups) {
    const subjectMatches = !selectedSubject || selectedSubject === slug;
    let groupCount = 0;
    for (const { row, text } of lessons) {
      row.hidden = !(subjectMatches && words.every((word) => text.includes(word)));
      if (!row.hidden) groupCount += 1;
    }
    group.hidden = !subjectMatches || (Boolean(query) && groupCount === 0);
    count += groupCount;
  }

  summary.hidden = !isFiltered;
  countLabel.textContent = `Найдено: ${count}`;
  status.textContent = isFiltered ? countLabel.textContent : "Показаны все темы";
  const showEmpty = Boolean(query) && count === 0;
  empty.hidden = !showEmpty;
  results.hidden = showEmpty;
}

search.addEventListener("input", updateResults);
subject.addEventListener("change", updateResults);
controls.querySelector(".filter-reset").addEventListener("click", () => {
  search.value = "";
  subject.value = "";
  search.focus();
  updateResults();
});
window.addEventListener("pageshow", updateResults);
updateResults();
controls.hidden = false;
