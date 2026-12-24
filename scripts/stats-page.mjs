export function statsContent({ sitePath, subjects, enabled, escapeHtml }) {
  const paths = [
    ["/", "Каталог уроков"],
    ...subjects.flatMap(({ slug, title, lessons }) => [
      [`/subjects/${slug}/`, title],
      ...lessons.map(lesson => [`/${slug}/${lesson.slug}/`, lesson.title])
    ])
  ];

  return `<main class="site-wrap stats" id="content">
    <header class="stats-header">
      <h1>Статистика посещений</h1>
      ${enabled ? `<label class="stats-period">Период
        <select id="stats-period">
          <option value="7">Последние 7 дней</option>
          <option value="14">Последние 14 дней</option>
          <option value="30">Последние 30 дней</option>
        </select>
      </label>` : ""}
    </header>
    ${enabled ? `
    <p id="stats-status" class="stats-status" role="status">Загружаем статистику…</p>
    <button id="stats-retry" type="button" hidden>Повторить</button>
    <noscript><p>Для загрузки статистики нужен JavaScript.</p></noscript>
    <div id="stats-report" hidden>
      <dl class="stats-metrics">
        <div><dt>Уникальные посетители</dt><dd id="total-visitors"></dd></div>
        <div><dt>Просмотры страниц</dt><dd id="total-views"></dd></div>
        <div><dt>Среднее время на странице</dt><dd id="total-time"></dd></div>
      </dl>
      <div class="stats-charts">
        <section class="stats-panel">
          <h2>Посетители по дням</h2>
          <p>По московскому времени</p>
          <div class="stats-chart" aria-hidden="true">
            <div class="stats-chart-scale"><span id="chart-max"></span><span>0</span></div>
            <div class="stats-chart-plot">
              <div id="chart-bars" class="stats-bars"></div>
              <div id="chart-dates" class="stats-chart-dates"></div>
            </div>
          </div>
          <details>
            <summary>Данные по дням</summary>
            <table><thead><tr><th scope="col">Дата</th><th scope="col">Посетители</th><th scope="col">Просмотры</th></tr></thead>
              <tbody id="stats-days"></tbody></table>
          </details>
        </section>
        <section class="stats-panel">
          <h2>Устройства</h2>
          <p>Доля просмотров</p>
          <ul id="stats-devices" class="stats-devices"></ul>
        </section>
      </div>
      <section class="stats-panel stats-pages">
        <h2>Время на страницах</h2>
        <table><thead><tr><th scope="col">Страница</th><th scope="col">Просмотры</th><th scope="col">Ср. время</th></tr></thead>
          <tbody id="stats-pages"></tbody></table>
      </section>
    </div>
    <section class="stats-method">
      <h2>Как считаем</h2>
      <p>Посетитель — браузер со случайным идентификатором. Время считается, пока страница видна. Данные хранятся 30 дней.</p>
      <label id="stats-preference" hidden><input id="stats-optout" type="checkbox"> Не учитывать этот браузер</label>
      <p id="stats-preference-status" role="status"></p>
    </section>
    <template id="stats-titles">${paths.map(([url, name]) =>
      `<span data-path="${sitePath(url)}">${escapeHtml(name)}</span>`).join("")}</template>
    ` : '<p class="stats-status">Статистика собирается на <a href="https://school.kunini.ru/stats/">school.kunini.ru</a>.</p>'}
  </main>`;
}
