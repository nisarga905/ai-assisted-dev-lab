const CSV_FILE = 'Class survey.csv';
const columns = {
  section: 'Section',
  sleep: 'Hours of sleep last night',
  drink: 'Tea, coffee or neither',
  food: 'Biryani, dosa or pizza, if you could only eat one forever?',
  language: 'Favourite programming language'
};

const sectionColors = { '7': '#5b67f1', '8': '#18a77a', '9': '#ef8e55' };
const fallbackColors = ['#5b67f1', '#18a77a', '#ef8e55', '#d85c8a', '#6d5bd0', '#35a9b8'];
const pieColors = ['#5b67f1', '#18a77a', '#ef8e55', '#d85c8a', '#8d99ae', '#35a9b8'];
let rows = [];
let sections = [];
let selectedSections = new Set();

function parseCSV(text) {
  const records = [];
  let record = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (char === '"') {
      if (quoted && text[i + 1] === '"') { field += '"'; i++; }
      else quoted = !quoted;
    } else if (char === ',' && !quoted) {
      record.push(field); field = '';
    } else if ((char === '\n' || char === '\r') && !quoted) {
      if (char === '\r' && text[i + 1] === '\n') i++;
      record.push(field); field = '';
      if (record.some(value => value !== '')) records.push(record);
      record = [];
    } else field += char;
  }
  if (field || record.length) { record.push(field); if (record.some(value => value !== '')) records.push(record); }
  const headers = records.shift().map(value => value.trim());
  return records.map(values => Object.fromEntries(headers.map((header, index) => [header, (values[index] || '').trim()])));
}

function titleCase(value) {
  const cleaned = (value || '').trim();
  if (!cleaned) return '';
  return cleaned.toLowerCase().replace(/\b\w/g, letter => letter.toUpperCase());
}

function normalizeLanguage(value) {
  const cleaned = (value || '').trim().toLowerCase();
  if (!cleaned) return '';
  if (cleaned === 'py') return 'Python';
  if (cleaned === 'may be c') return 'C';
  if (cleaned.includes('python') && cleaned.includes('c')) return 'Python & C';
  if (cleaned.startsWith('python')) return 'Python';
  if (cleaned === 'c++') return 'C++';
  if (cleaned === 'c') return 'C';
  if (cleaned === 'java') return 'Java';
  if (cleaned === 'javascript') return 'JavaScript';
  if (cleaned === 'rust') return 'Rust';
  return titleCase(cleaned);
}

function numeric(value) {
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

function getSectionRows(section) {
  return rows.filter(row => row[columns.section] === section);
}

function averageSleep(section) {
  const values = getSectionRows(section).map(row => numeric(row[columns.sleep])).filter(value => value !== null && value >= 0 && value <= 24);
  return values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : 0;
}

function countValues(section, column, normalizer = titleCase) {
  const counts = new Map();
  getSectionRows(section).forEach(row => {
    const value = normalizer(row[column]);
    if (value) counts.set(value, (counts.get(value) || 0) + 1);
  });
  return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
}

function topCategories(column, normalizer, limit = 5) {
  const combined = new Map();
  selectedSections.forEach(section => {
    countValues(section, column, normalizer).forEach(([name, count]) => combined.set(name, (combined.get(name) || 0) + count));
  });
  return [...combined.entries()].sort((a, b) => b[1] - a[1]).slice(0, limit).map(([name]) => name);
}

function colorForSection(section, index = 0) {
  return sectionColors[section] || fallbackColors[index % fallbackColors.length];
}

function showTooltip(event, html) {
  const tooltip = document.getElementById('tooltip');
  tooltip.innerHTML = html;
  tooltip.classList.add('visible');
  tooltip.style.left = `${Math.min(event.clientX + 12, window.innerWidth - 230)}px`;
  tooltip.style.top = `${Math.max(event.clientY - 42, 8)}px`;
}

function hideTooltip() { document.getElementById('tooltip').classList.remove('visible'); }

function renderSectionPicker() {
  const picker = document.getElementById('sectionPicker');
  picker.innerHTML = sections.map(section => `
    <div class="section-option">
      <input id="section-${section}" type="checkbox" value="${section}" ${selectedSections.has(section) ? 'checked' : ''}>
      <label for="section-${section}">Section ${section}</label>
    </div>`).join('');
  picker.querySelectorAll('input').forEach(input => {
    input.addEventListener('change', () => {
      if (input.checked) selectedSections.add(input.value);
      else {
        if (selectedSections.size <= 2) { input.checked = true; return; }
        selectedSections.delete(input.value);
      }
      renderAll();
    });
  });
}

function renderSummaryCards() {
  const container = document.getElementById('summaryCards');
  container.style.gridTemplateColumns = `repeat(${selectedSections.size}, minmax(0, 1fr))`;
  container.innerHTML = [...selectedSections].sort().map(section => {
    const count = getSectionRows(section).length;
    const index = sections.indexOf(section);
    return `<article class="summary-card">
      <div><div class="section-name">Section ${section}</div><div class="respondents">${count}</div><div class="respondents-label">respondents</div></div>
      <div class="color-mark" style="background:${colorForSection(section, index)}"></div>
    </article>`;
  }).join('');
}

function renderSleepChart() {
  const container = document.getElementById('sleepChart');
  const selected = [...selectedSections].sort();
  const max = Math.max(12, ...selected.map(averageSleep));
  container.innerHTML = selected.map((section, index) => {
    const average = averageSleep(section);
    const color = colorForSection(section, sections.indexOf(section));
    return `<div class="bar-row">
      <div class="bar-label">Section ${section}</div>
      <div class="bar-track"><div class="bar-fill" data-tip="Section ${section}: ${average.toFixed(1)} average hours" style="width:${average / max * 100}%;background:${color}"></div></div>
      <div class="bar-value">${average.toFixed(1)}h</div>
    </div>`;
  }).join('');
  bindChartTooltips(container);
}

function renderGroupedChart(containerId, column, normalizer, limit) {
  const container = document.getElementById(containerId);
  const selected = [...selectedSections].sort();
  const categories = topCategories(column, normalizer, limit);
  const legend = selected.map(section => {
    const color = colorForSection(section, sections.indexOf(section));
    return `<div class="legend-item"><span class="legend-swatch" style="background:${color}"></span>Section ${section}</div>`;
  }).join('');

  const rowsHtml = categories.map(category => {
    const bars = selected.map(section => {
      const countMap = new Map(countValues(section, column, normalizer));
      const count = countMap.get(category) || 0;
      const validAnswers = getSectionRows(section).filter(row => normalizer(row[column])).length;
      const percentage = validAnswers ? count / validAnswers * 100 : 0;
      const color = colorForSection(section, sections.indexOf(section));
      return `<div class="category-bar-wrap">
        <div class="category-bar" data-tip="Section ${section}: ${count} student(s), ${percentage.toFixed(1)}%" style="height:${Math.max(3, percentage * 1.25)}px;background:${color}"></div>
        <div class="category-name">${percentage.toFixed(0)}%</div>
      </div>`;
    }).join('');
    return `<div class="group-row" style="--category-count:${selected.length}"><div class="group-name">${category}</div>${bars}</div>`;
  }).join('');

  container.innerHTML = `<div class="legend">${legend}</div><div class="group-list">${rowsHtml}</div>`;
  bindChartTooltips(container);
}

function bindChartTooltips(container) {
  container.querySelectorAll('[data-tip]').forEach(element => {
    element.addEventListener('mouseenter', event => showTooltip(event, element.dataset.tip));
    element.addEventListener('mousemove', event => showTooltip(event, element.dataset.tip));
    element.addEventListener('mouseleave', hideTooltip);
  });
}

function renderPieCharts() {
  const category = document.getElementById('pieCategory').value;
  const config = category === 'food'
    ? { column: columns.food, normalizer: titleCase, limit: 3 }
    : category === 'drink'
      ? { column: columns.drink, normalizer: titleCase, limit: 3 }
      : { column: columns.language, normalizer: normalizeLanguage, limit: 5 };
  const container = document.getElementById('pieCharts');

  container.innerHTML = [...selectedSections].sort().map(section => {
    const counts = countValues(section, config.column, config.normalizer);
    const total = counts.reduce((sum, [, count]) => sum + count, 0);
    const top = counts.slice(0, config.limit);
    const remainder = counts.slice(config.limit).reduce((sum, [, count]) => sum + count, 0);
    const slices = [...top];
    if (remainder) slices.push(['Other', remainder]);
    let offset = 0;
    const circumference = 2 * Math.PI * 50;
    const circles = slices.map(([name, count], index) => {
      const fraction = total ? count / total : 0;
      const length = fraction * circumference;
      const circle = `<circle r="50" cx="60" cy="60" fill="none" stroke="${pieColors[index % pieColors.length]}" stroke-width="20" stroke-dasharray="${length} ${circumference - length}" stroke-dashoffset="${-offset}" data-tip="Section ${section}, ${name}: ${count} (${(fraction * 100).toFixed(1)}%)"></circle>`;
      offset += length;
      return circle;
    }).join('');
    const legend = slices.map(([name, count], index) => {
      const percentage = total ? count / total * 100 : 0;
      return `<div class="pie-legend-item"><span class="legend-swatch" style="background:${pieColors[index % pieColors.length]}"></span><span>${name}</span><strong>${percentage.toFixed(0)}%</strong></div>`;
    }).join('');
    return `<article class="pie-card">
      <div class="pie-wrap"><svg class="pie-svg" viewBox="0 0 120 120" role="img" aria-label="Section ${section} choice distribution">${circles}<circle class="pie-hole" cx="60" cy="60" r="37"></circle></svg><div class="pie-center"><strong>${total}</strong><span>responses</span></div></div>
      <div><h3 style="margin:0 0 10px;font-size:13px">Section ${section}</h3><div class="pie-legend">${legend}</div></div>
    </article>`;
  }).join('');
  bindChartTooltips(container);
}

function renderInsights() {
  const container = document.getElementById('insights');
  const selected = [...selectedSections].sort();
  const sleepValues = selected.map(section => ({ section, average: averageSleep(section) }));
  const highestSleep = [...sleepValues].sort((a, b) => b.average - a.average)[0];
  const lowestSleep = [...sleepValues].sort((a, b) => a.average - b.average)[0];

  const foodCounts = selected.map(section => ({ section, entries: countValues(section, columns.food) }));
  const foodLeaders = foodCounts.map(item => ({ section: item.section, name: item.entries[0]?.[0] || 'No data', count: item.entries[0]?.[1] || 0 }));
  const foodSpread = new Map(foodLeaders.map(item => [item.name, item])).size;

  const languageLeaders = selected.map(section => {
    const entries = countValues(section, columns.language, normalizeLanguage);
    return { section, name: entries[0]?.[0] || 'No data', count: entries[0]?.[1] || 0 };
  });

  container.innerHTML = `
    <article class="insight"><div class="insight-icon">☾</div><strong>Sleep difference</strong><p>Section ${highestSleep.section} averages ${highestSleep.average.toFixed(1)} hours, while Section ${lowestSleep.section} averages ${lowestSleep.average.toFixed(1)} hours.</p></article>
    <article class="insight"><div class="insight-icon">◈</div><strong>Food preference</strong><p>${foodSpread === 1 ? `All selected sections lead with ${foodLeaders[0].name}.` : foodLeaders.map(item => `Section ${item.section}: ${item.name}`).join('; ') + '.'}</p></article>
    <article class="insight"><div class="insight-icon">⌘</div><strong>Programming favourite</strong><p>${languageLeaders.map(item => `Section ${item.section}: ${item.name}`).join('; ') + '.'}</p></article>`;
}

function renderSummary() {
  const selected = [...selectedSections].sort();
  const names = selected.map(section => `Section ${section}`).join(', ');
  const sleepValues = selected.map(section => `${section}: ${averageSleep(section).toFixed(1)} hours`).join(', ');
  const largest = [...selected].sort((a, b) => getSectionRows(b).length - getSectionRows(a).length)[0];
  const documentElement = document.getElementById('summaryText');
  documentElement.textContent = `This comparison includes ${names}. Their average sleep is ${sleepValues}. Section ${largest} has the largest selected respondent count at ${getSectionRows(largest).length} students. Food, drink and programming preferences are shown both as category comparisons and as pie charts for each section.`;
}

function renderAll() {
  renderSectionPicker();
  renderSummaryCards();
  renderSleepChart();
  renderGroupedChart('foodChart', columns.food, titleCase, 3);
  renderGroupedChart('drinkChart', columns.drink, titleCase, 3);
  renderGroupedChart('languageChart', columns.language, normalizeLanguage, 5);
  renderPieCharts();
  renderInsights();
  renderSummary();
}

async function init() {
  try {
    const response = await fetch(CSV_FILE);
    if (!response.ok) throw new Error(`Could not load ${CSV_FILE}`);
    rows = parseCSV(await response.text());
    sections = [...new Set(rows.map(row => row[columns.section]).filter(Boolean))].sort();
    selectedSections = new Set(sections);
    document.getElementById('sourceText').textContent = `${rows.length} responses · ${CSV_FILE}`;
    document.getElementById('selectAll').addEventListener('click', () => { selectedSections = new Set(sections); renderAll(); });
    document.getElementById('pieCategory').addEventListener('change', renderPieCharts);
    renderAll();
  } catch (error) {
    document.getElementById('sourceText').textContent = 'CSV could not be loaded';
    document.querySelector('.dashboard').insertAdjacentHTML('afterbegin', `<div style="margin-bottom:18px;padding:14px;border:1px solid #ffd4d4;border-radius:12px;background:#fff5f5;color:#9b2c2c">Run this dashboard through a local web server from the csv-parser folder so the CSV can be read directly. <strong>Error:</strong> ${error.message}</div>`);
  }
}

init();
