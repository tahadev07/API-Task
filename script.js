const BASE_URL = "https://countriesnow.space/api/v0.1/countries";
const $ = (id) => document.getElementById(id);

const countryInput = $("countryInput");
const countriesList = $("countriesList");
const resultArea = $("resultArea");

const countriesMap = new Map();
let lastCountry = "";
let controller = null;

const esc = (str) =>
  String(str ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );

async function fetchAPI(path, signal) {
  const res = await fetch(`${BASE_URL}${path}`, { signal });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const { error, msg, data } = await res.json();
  if (error) throw new Error(msg || "API Error");
  return data;
}

const safeFetch = (path, signal) => fetchAPI(path, signal).catch(() => null);


async function loadCountries() {
  try {
    const data = await fetchAPI("/info?returns=capital,flag");
    const sorted = data
      .filter((c) => c?.name)
      .sort((a, b) => a.name.localeCompare(b.name));

    sorted.forEach((c) => countriesMap.set(c.name.toLowerCase(), c));
    countriesList.innerHTML = sorted
      .map((c) => `<option value="${esc(c.name)}"></option>`)
      .join("");
  } catch (err) {
    console.error("Failed to load countries:", err);
  }
}


async function loadCountryDetails(rawName, force = false) {
  const query = rawName.trim();
  if (!query) return;

  const matched = countriesMap.get(query.toLowerCase());
  const name = matched?.name || query;
  if (!force && name === lastCountry) return;

  controller?.abort();
  controller = new AbortController();
  const { signal } = controller;

  lastCountry = name;
  countryInput.value = name;

  if (!force && matched?.cities) {
    return renderCard({
      name: matched.name,
      capital: matched.capital || "Not available",
      flag: matched.flag || "",
      cities: matched.cities,
    });
  }

  resultArea.innerHTML = `<div class="loading"><p>Loading info for ${esc(name)}...</p></div>`;

  const q = `?country=${encodeURIComponent(name)}`;
  const [cities, capitalData, flagData] = await Promise.all([
    safeFetch(`/cities/q${q}`, signal),
    matched?.capital ? null : safeFetch(`/capital/q${q}`, signal),
    matched?.flag ? null : safeFetch(`/flag/images/q${q}`, signal),
  ]);

  if (signal.aborted) return;

  const capital = matched?.capital || capitalData?.capital;
  const flag = matched?.flag || flagData?.flag || "";

  if (!matched && !capital && !cities && !flag) {
    lastCountry = "";
    return renderError(name);
  }

  if (matched) {
    if (capital) matched.capital = capital;
    if (flag) matched.flag = flag;
    if (Array.isArray(cities)) matched.cities = cities;
  }

  renderCard({
    name,
    capital: capital || "Not available",
    flag,
    cities: Array.isArray(cities) ? cities : [],
  });
}

function renderCard({ name, capital, cities, flag }) {
  resultArea.innerHTML = `
    <div class="card">
      <div class="card-header">
        ${flag ? `<img src="${esc(flag)}" alt="${esc(name)} flag" onerror="this.remove()" />` : ""}
        <div>
          <h2>${esc(name)}</h2>
          <p>Capital: <strong>${esc(capital)}</strong></p>
        </div>
      </div>
      <div class="card-body">
        <h3>Cities &amp; Towns (${cities.length})</h3>
        ${
          cities.length
            ? `<div class="cities">${cities.map((c) => `<span class="city">${esc(c)}</span>`).join("")}</div>`
            : `<p>No cities found for this country.</p>`
        }
      </div>
    </div>
  `;
}

function renderError(name) {
  resultArea.innerHTML = `
    <div class="error">
      <p>Could not load info for <strong>${esc(name)}</strong>. Check the country name and try again.</p>
      <button class="retry-btn" data-retry="${esc(name)}">Try Again</button>
    </div>`;
}

resultArea.addEventListener("click", (e) => {
  const btn = e.target.closest("[data-retry]");
  if (btn) loadCountryDetails(btn.dataset.retry, true);
});


countryInput.addEventListener("keydown", (e) => {
  if (e.key === "Enter") {
    e.preventDefault();
    loadCountryDetails(countryInput.value, true);
  }
});

countryInput.addEventListener("change", () =>
  loadCountryDetails(countryInput.value),
);

countryInput.addEventListener("input", (e) => {
  if (!e.inputType || e.inputType === "insertReplacementText") {
    loadCountryDetails(countryInput.value);
  }
});

loadCountries();
