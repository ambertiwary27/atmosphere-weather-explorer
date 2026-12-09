const DEFAULT_CITIES = [
  { name: "New Delhi", admin1: "Delhi", country: "India", latitude: 28.6139, longitude: 77.209 },
  { name: "London", admin1: "England", country: "United Kingdom", latitude: 51.5072, longitude: -0.1276 },
  { name: "Tokyo", admin1: "Tokyo", country: "Japan", latitude: 35.6762, longitude: 139.6503 },
  { name: "New York", admin1: "New York", country: "United States", latitude: 40.7128, longitude: -74.006 },
  { name: "Sydney", admin1: "New South Wales", country: "Australia", latitude: -33.8688, longitude: 151.2093 },
];

const WMO_CODES = {
  0: ["Clear sky", "clear"],
  1: ["Mainly clear", "partly"],
  2: ["Partly cloudy", "partly"],
  3: ["Overcast", "cloud"],
  45: ["Fog", "fog"],
  48: ["Depositing rime fog", "fog"],
  51: ["Light drizzle", "rain"],
  53: ["Moderate drizzle", "rain"],
  55: ["Dense drizzle", "rain"],
  61: ["Slight rain", "rain"],
  63: ["Moderate rain", "rain"],
  65: ["Heavy rain", "rain"],
  71: ["Slight snow", "snow"],
  73: ["Moderate snow", "snow"],
  75: ["Heavy snow", "snow"],
  80: ["Rain showers", "rain"],
  81: ["Moderate showers", "rain"],
  82: ["Violent showers", "rain"],
  95: ["Thunderstorm", "storm"],
  96: ["Thunderstorm & hail", "storm"],
  99: ["Severe thunderstorm", "storm"],
};

const state = {
  unit: localStorage.getItem("atmos_unit") || "C",
  theme: localStorage.getItem("atmos_theme") || "light",
  chartMode: "temp",
  favorites: JSON.parse(localStorage.getItem("atmos_favorites") || "null") || DEFAULT_CITIES,
  currentCity: JSON.parse(localStorage.getItem("atmos_last_city") || "null"),
  weather: null,
  aqi: null,
  selectedDayIdx: null,
  lastFetchedAt: null,
  thresholds: JSON.parse(localStorage.getItem("atmos_thresholds") || "null") || { aqi: 150, rain: 60, heat: 38 },
};

const API_CACHE_TTL_MS = 5 * 60 * 1000;
const memoryCache = new Map();

const $ = (id) => document.getElementById(id);

function svgIcon(paths, size = 20) {
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg>`;
}

function getWeatherIconSvg(code, isDay = 1, size = 20) {
  const kind = (WMO_CODES[code] || ["Variable conditions", "cloud"])[1];
  if (kind === "clear") {
    return isDay
      ? svgIcon(`<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M4.93 4.93l1.41 1.41m11.32 11.32 1.41 1.41M2 12h2m16 0h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/>`, size)
      : svgIcon(`<path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/>`, size);
  }
  if (kind === "partly") {
    return isDay
      ? svgIcon(`<path d="M12 2v2m4.93 2.93-1.41 1.41M20 12h2M6.34 6.34 4.93 4.93"/><path d="M16 12a4 4 0 0 0-7.46-2"/><path d="M17.5 21H9a5 5 0 1 1 1.5-9.77A4 4 0 1 1 17.5 21Z"/>`, size)
      : svgIcon(`<path d="M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z"/>`, size);
  }
  if (kind === "fog") {
    return svgIcon(`<path d="M4 14h16M4 18h12M7 10h10a4 4 0 0 0-3-7 5 5 0 0 0-9 3"/>`, size);
  }
  if (kind === "rain") {
    return svgIcon(`<path d="M4 14.899A7 7 0 1 1 15.71 8h1.79a4.5 4.5 0 0 1 2.5 8.242"/><path d="M8 19v2m4-4v2m4-2v2"/>`, size);
  }
  if (kind === "snow") {
    return svgIcon(`<path d="M4 14.899A7 7 0 1 1 15.71 8h1.79a4.5 4.5 0 0 1 2.5 8.242"/><path d="M8 19h.01M12 17h.01M16 19h.01M10 21h.01M14 21h.01"/>`, size);
  }
  if (kind === "storm") {
    return svgIcon(`<path d="M6 16.326A7 7 0 1 1 15.71 8h1.79a4.5 4.5 0 0 1 .5 8.973"/><path d="m13 12-3 5h4l-3 5"/>`, size);
  }
  return svgIcon(`<path d="M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z"/>`, size);
}

function getWmoInfo(code, isDay = 1) {
  const entry = WMO_CODES[code] || ["Variable conditions", "cloud"];
  return { label: entry[0], icon: getWeatherIconSvg(code, isDay, 20), heroIcon: getWeatherIconSvg(code, isDay, 40) };
}

function formatTemp(celsius) {
  if (celsius == null) return "--";
  const val = state.unit === "F" ? (celsius * 9) / 5 + 32 : celsius;
  return `${Math.round(val)}°`;
}

function formatSpeed(kmh) {
  if (kmh == null) return "--";
  if (state.unit === "F") {
    return `${Math.round(kmh * 0.621371)} mph`;
  }
  return `${Math.round(kmh)} km/h`;
}

function formatDistance(meters) {
  if (meters == null) return "--";
  if (state.unit === "F") {
    return `${(meters / 1609.34).toFixed(1)} mi`;
  }
  return `${(meters / 1000).toFixed(1)} km`;
}

function getCompassLabel(deg) {
  const dirs = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
  return dirs[Math.round(deg / 45) % 8];
}

function formatCoords(city) {
  const lat = `${Math.abs(city.latitude).toFixed(2)}°${city.latitude >= 0 ? "N" : "S"}`;
  const lon = `${Math.abs(city.longitude).toFixed(2)}°${city.longitude >= 0 ? "E" : "W"}`;
  return `${lat} ${lon}`;
}

function showBanner(msg) {
  const el = $("status-banner");
  if (!msg) {
    el.classList.add("hidden");
    return;
  }
  el.textContent = msg;
  el.classList.remove("hidden");
}

function applyTheme(theme) {
  state.theme = theme;
  document.documentElement.setAttribute("data-theme", theme);
  document.body.setAttribute("data-theme", theme);
  localStorage.setItem("atmos_theme", theme);
  const icon = $("theme-icon");
  if (icon) {
    icon.innerHTML =
      theme === "dark"
        ? `<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M4.93 4.93l1.41 1.41m11.32 11.32 1.41 1.41M2 12h2m16 0h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/>`
        : `<path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/>`;
  }
}

function isCitySaved(city) {
  return state.favorites.some(
    (c) => Math.abs(c.latitude - city.latitude) < 0.05 && Math.abs(c.longitude - city.longitude) < 0.05
  );
}

function renderFavoritesBar() {
  const container = $("favorites-list");
  container.innerHTML = "";
  state.favorites.forEach((city) => {
    const btn = document.createElement("button");
    btn.className = "city-chip";
    if (
      state.currentCity &&
      Math.abs(city.latitude - state.currentCity.latitude) < 0.05 &&
      Math.abs(city.longitude - state.currentCity.longitude) < 0.05
    ) {
      btn.classList.add("active");
    }
    btn.textContent = `${city.name}${city.country ? `, ${city.country}` : ""}`;
    btn.addEventListener("click", () => loadCity(city));
    container.appendChild(btn);
  });
}

function updateFavButton() {
  const btn = $("fav-toggle-btn");
  if (!state.currentCity) return;
  btn.classList.toggle("saved", isCitySaved(state.currentCity));
}

async function searchCities(query) {
  const res = await fetch(
    `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(query)}&count=6&language=en&format=json`
  );
  if (!res.ok) throw new Error("Geocoding failed");
  const data = await res.json();
  return data.results || [];
}

async function fetchJsonCached(cacheKey, url, ttlMs = API_CACHE_TTL_MS) {
  const now = Date.now();
  const mem = memoryCache.get(cacheKey);
  if (mem && now - mem.ts < ttlMs) return mem.data;

  try {
    const raw = localStorage.getItem(cacheKey);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && now - parsed.ts < ttlMs) {
        memoryCache.set(cacheKey, parsed);
        return parsed.data;
      }
    }
  } catch {
    // Ignore storage quota/parse errors
  }

  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const data = await res.json();
  const entry = { ts: now, data };
  memoryCache.set(cacheKey, entry);
  try {
    localStorage.setItem(cacheKey, JSON.stringify(entry));
  } catch {
    // Ignore storage quota errors
  }
  return data;
}

async function fetchWeatherAndAqi(city, forceRefresh = false) {
  const coordKey = `${city.latitude.toFixed(2)}_${city.longitude.toFixed(2)}`;
  const ttl = forceRefresh ? 0 : API_CACHE_TTL_MS;
  const weatherUrl =
    `https://api.open-meteo.com/v1/forecast?latitude=${city.latitude}&longitude=${city.longitude}` +
    `&current=temperature_2m,relative_humidity_2m,apparent_temperature,is_day,precipitation,weather_code,cloud_cover,surface_pressure,wind_speed_10m,wind_direction_10m,wind_gusts_10m` +
    `&hourly=temperature_2m,precipitation_probability,weather_code,wind_speed_10m,uv_index,visibility,dew_point_2m,is_day,surface_pressure` +
    `&daily=weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset,uv_index_max,precipitation_sum,precipitation_probability_max,wind_speed_10m_max` +
    `&timezone=auto&forecast_days=7`;

  const aqiUrl =
    `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${city.latitude}&longitude=${city.longitude}` +
    `&current=us_aqi,pm10,pm2_5,carbon_monoxide,nitrogen_dioxide,sulphur_dioxide,ozone,dust,alder_pollen,birch_pollen,grass_pollen,ragweed_pollen&timezone=auto`;

  const [weather, aqi] = await Promise.all([
    fetchJsonCached(`atmos_w_${coordKey}`, weatherUrl, ttl),
    fetchJsonCached(`atmos_a_${coordKey}`, aqiUrl, ttl).catch(() => null),
  ]);
  return { weather, aqi };
}

async function loadCity(city, forceRefresh = false) {
  state.currentCity = city;
  state.selectedDayIdx = null;
  $("day-detail-drawer").classList.add("hidden");
  localStorage.setItem("atmos_last_city", JSON.stringify(city));
  renderFavoritesBar();
  updateFavButton();

  if (!navigator.onLine) {
    const snap = JSON.parse(localStorage.getItem("atmos_last_snapshot") || "null");
    if (snap && snap.weather) {
      state.weather = snap.weather;
      state.aqi = snap.aqi || null;
      state.lastFetchedAt = snap.ts;
      renderAll();
      const when = new Date(snap.ts).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
      showBanner(`Offline mode — showing cached data from ${when}.`);
    } else {
      showBanner("You are offline and no cached weather data is available yet.");
    }
    return;
  }

  try {
    showBanner("");
    const { weather, aqi } = await fetchWeatherAndAqi(city, forceRefresh);
    state.weather = weather;
    state.aqi = aqi;
    state.lastFetchedAt = Date.now();
    try {
      localStorage.setItem(
        "atmos_last_snapshot",
        JSON.stringify({ ts: state.lastFetchedAt, city, weather, aqi })
      );
    } catch {
      // Ignore storage quota errors
    }
    renderAll();
  } catch (err) {
    console.error(err);
    showBanner("Unable to reach the weather service. Try refreshing in a moment.");
  }
}

function applyDynamicWeatherTheme() {
  const { current: cur, daily, timezone } = state.weather;
  const kind = (WMO_CODES[cur.weather_code] || ["", "cloud"])[1];
  const mapped =
    kind === "clear" || kind === "partly"
      ? cur.cloud_cover >= 65
        ? "cloudy"
        : "clear"
      : kind;

  let period = cur.is_day ? "day" : "night";
  if (daily?.sunrise?.[0] && daily?.sunset?.[0] && timezone) {
    const nowTz = new Date(new Date().toLocaleString("en-US", { timeZone: timezone })).getTime();
    const sr = new Date(daily.sunrise[0]).getTime();
    const ss = new Date(daily.sunset[0]).getTime();
    period = nowTz >= sr && nowTz < ss ? "day" : "night";
  }
  document.body.setAttribute("data-weather", mapped);
  document.body.setAttribute("data-period", period);
}

function renderWeatherAlerts() {
  const el = $("weather-alerts");
  const { current: cur, daily, hourly } = state.weather;
  const hIdx = findCurrentHourIndex();
  const uv = hourly.uv_index[hIdx] ?? 0;
  const aqi = state.aqi?.current?.us_aqi ?? 0;
  const t = state.thresholds;
  const alerts = [];

  if (cur.temperature_2m >= t.heat) {
    alerts.push(`Heat above ${t.heat}°C (${formatTemp(cur.temperature_2m)}) — stay hydrated.`);
  } else if (cur.temperature_2m <= 0) {
    alerts.push(`Freezing temperature (${formatTemp(cur.temperature_2m)}) — watch for ice on roads.`);
  }
  if ((daily.precipitation_probability_max[0] ?? 0) >= t.rain || (daily.precipitation_sum[0] ?? 0) >= 20 || [65, 82, 95, 96, 99].includes(cur.weather_code)) {
    alerts.push(`Rain risk ${daily.precipitation_probability_max[0] ?? 0}% (${(daily.precipitation_sum[0] ?? 0).toFixed(1)} mm) — plan accordingly.`);
  }
  if (cur.wind_gusts_10m >= 50 || cur.wind_speed_10m >= 40) {
    alerts.push(`Strong wind gusts (${formatSpeed(cur.wind_gusts_10m)}) — secure loose outdoor items.`);
  }
  if (cur.is_day && uv >= 8) {
    alerts.push(`Very high UV index (${uv.toFixed(1)}) — use SPF 30+ sunscreen and shade.`);
  }
  if (aqi >= t.aqi) {
    alerts.push(`Air quality above ${t.aqi} (${Math.round(aqi)} US AQI) — limit prolonged outdoor exertion.`);
  }

  if (!alerts.length) {
    el.classList.add("hidden");
    el.innerHTML = "";
    return;
  }
  el.innerHTML = `
    ${svgIcon(`<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z"/><path d="M12 9v4m0 4h.01"/>`, 18)}
    <div><strong>Weather advisory:</strong> ${alerts.join(" · ")}</div>
  `;
  el.classList.remove("hidden");
}

function renderAll() {
  if (!state.weather || !state.currentCity) return;
  applyDynamicWeatherTheme();
  renderWeatherAlerts();
  renderHero();
  renderSunArc();
  renderMetrics();
  renderHourly();
  renderDaily();
  renderAqi();
  renderInsights();
  renderCompareSelectors();
  updateRadarCenter(state.currentCity);
  if (historyState.visible) loadHistoryData();
  const updated = new Date(state.lastFetchedAt || Date.now()).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  $("last-updated").textContent = updated;
}

function buildHeroTakeaway(cur, daily, aqiScore, wmoLabel) {
  const parts = [];
  const tempText = formatTemp(cur.temperature_2m);
  parts.push(`${wmoLabel} at ${tempText}.`);

  const rainProb = daily.precipitation_probability_max[0] ?? 0;
  if (rainProb >= 50) {
    parts.push(`Rain likely (${rainProb}% chance). Bring a jacket or umbrella.`);
  } else if (aqiScore > 150) {
    parts.push(`Air quality is unhealthy (${aqiScore} AQI). Limit outdoor exertion.`);
  } else if (aqiScore > 100) {
    parts.push(`Air quality is unhealthy for sensitive groups (${aqiScore} AQI).`);
  } else if (cur.temperature_2m <= 12) {
    parts.push("Cool air. Wear a warm layer.");
  } else if (cur.temperature_2m >= 32) {
    parts.push("Hot conditions. Stay hydrated.");
  } else {
    parts.push("Comfortable conditions outdoors.");
  }
  return parts.join(" ");
}

function renderHero() {
  const { currentCity: city, weather } = state;
  const cur = weather.current;
  const daily = weather.daily;
  const wmo = getWmoInfo(cur.weather_code, cur.is_day);

  const skyState = !cur.is_day ? "night" : cur.cloud_cover >= 65 ? "overcast" : "day";
  $("hero-card").setAttribute("data-sky", skyState);

  $("city-name").textContent = city.name;
  $("city-meta").textContent = [city.admin1, city.country].filter(Boolean).join(", ") || formatCoords(city);

  const localNow = new Date().toLocaleString([], {
    timeZone: weather.timezone,
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
  const coords = formatCoords(city);
  $("local-time").textContent = `${coords} · ${localNow}`;
  $("coords-tick").textContent = "Next 7 days";
  $("aqi-station-tick").textContent = `US AQI · ${localNow.split(" ").pop()}`;
  $("guidance-tick").textContent = cur.is_day ? "Daytime" : "Nighttime";

  $("hero-icon").innerHTML = wmo.heroIcon;
  $("hero-temp").textContent = formatTemp(cur.temperature_2m);
  $("hero-condition").textContent = wmo.label;

  const aqiScore = Math.round(state.aqi?.current?.us_aqi ?? 0);
  $("hero-takeaway").textContent = buildHeroTakeaway(cur, daily, aqiScore, wmo.label);

  $("feels-like").textContent = formatTemp(cur.apparent_temperature);
  $("hi-lo").textContent = `${formatTemp(daily.temperature_2m_max[0])} / ${formatTemp(daily.temperature_2m_min[0])}`;
  $("precip-today").textContent = `${(daily.precipitation_sum[0] ?? 0).toFixed(1)} mm`;
}

function renderSunArc() {
  const { daily, current, timezone } = state.weather;
  const sunriseStr = daily.sunrise[0];
  const sunsetStr = daily.sunset[0];

  const fmt = (iso) => iso.split("T")[1].slice(0, 5);
  $("sunrise-time").textContent = fmt(sunriseStr);
  $("sunset-time").textContent = fmt(sunsetStr);

  const sr = new Date(sunriseStr).getTime();
  const ss = new Date(sunsetStr).getTime();
  const diffMins = Math.max(0, Math.round((ss - sr) / 60000));
  $("daylight-duration").textContent = `${Math.floor(diffMins / 60)}h ${diffMins % 60}m`;

  const nowInTz = new Date(new Date().toLocaleString("en-US", { timeZone: timezone })).getTime();
  const srLocal = new Date(sunriseStr).getTime();
  const ssLocal = new Date(sunsetStr).getTime();

  let progress = 0;
  if (nowInTz <= srLocal) progress = 0;
  else if (nowInTz >= ssLocal) progress = 1;
  else progress = (nowInTz - srLocal) / Math.max(1, ssLocal - srLocal);

  const angle = Math.PI * (1 - progress);
  const cx = 130 + 100 * Math.cos(angle);
  const cy = 104 - 84 * Math.sin(angle);
  const dot = $("sun-dot");
  dot.setAttribute("cx", cx.toFixed(1));
  dot.setAttribute("cy", cy.toFixed(1));
  dot.setAttribute("fill", current.is_day ? "var(--accent)" : "var(--muted)");

  const arc = $("sun-arc-progress");
  const totalLen = 290;
  arc.setAttribute("stroke-dasharray", totalLen);
  arc.setAttribute("stroke-dashoffset", (totalLen * (1 - progress)).toFixed(1));

  // Golden hour (morning: sunrise..+60m, evening: -60m..sunset)
  const addMinutes = (ms, mins) => {
    const d = new Date(ms + mins * 60000);
    return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
  };
  $("golden-hour").textContent = `${fmt(sunriseStr)}–${addMinutes(srLocal, 60)} · ${addMinutes(ssLocal, -60)}–${fmt(sunsetStr)}`;

  // Moon phase calculation
  const moon = getMoonPhase(new Date());
  $("moon-phase").textContent = `${moon.name} (${moon.illumination}%)`;
}

function getMoonPhase(date) {
  const synodicMonth = 29.53058867;
  const knownNewMoon = Date.UTC(2000, 0, 6, 18, 14, 0);
  const daysSince = (date.getTime() - knownNewMoon) / 86400000;
  const phase = ((daysSince % synodicMonth) + synodicMonth) % synodicMonth;
  const ratio = phase / synodicMonth;
  const illumination = Math.round((1 - Math.cos(ratio * 2 * Math.PI)) * 50);

  let name = "New moon";
  if (ratio < 0.03 || ratio >= 0.97) name = "New moon";
  else if (ratio < 0.22) name = "Waxing crescent";
  else if (ratio < 0.28) name = "First quarter";
  else if (ratio < 0.47) name = "Waxing gibbous";
  else if (ratio < 0.53) name = "Full moon";
  else if (ratio < 0.72) name = "Waning gibbous";
  else if (ratio < 0.78) name = "Last quarter";
  else name = "Waning crescent";
  return { name, illumination };
}

function findCurrentHourIndex() {
  const { hourly, current } = state.weather;
  const curHour = current.time.slice(0, 13);
  const idx = hourly.time.findIndex((t) => t.startsWith(curHour));
  return idx >= 0 ? idx : 0;
}

function getUvCategory(uv, isDay) {
  if (!isDay) return { label: "No UV after sunset", color: "var(--muted)" };
  if (uv < 3) return { label: "Low — Minimal protection", color: "var(--good)" };
  if (uv < 6) return { label: "Moderate — Sunglasses", color: "var(--warn)" };
  if (uv < 8) return { label: "High — SPF 30+ needed", color: "var(--accent)" };
  if (uv < 11) return { label: "Very high — Seek shade", color: "var(--danger)" };
  return { label: "Extreme — Avoid midday sun", color: "var(--danger)" };
}

function renderMetrics() {
  const { current: cur, hourly } = state.weather;
  const hIdx = findCurrentHourIndex();

  const uv = hourly.uv_index[hIdx] ?? 0;
  const uvInfo = getUvCategory(uv, cur.is_day);
  $("uv-value").textContent = uv.toFixed(1);
  $("uv-badge").textContent = uvInfo.label;
  $("uv-badge").style.color = uvInfo.color;

  $("wind-speed").textContent = formatSpeed(cur.wind_speed_10m);
  $("wind-gusts").textContent = `Gusts ${formatSpeed(cur.wind_gusts_10m)}`;
  $("wind-arrow").style.transform = `rotate(${cur.wind_direction_10m}deg)`;
  $("wind-dir-label").textContent = getCompassLabel(cur.wind_direction_10m);

  $("humidity-value").textContent = `${cur.relative_humidity_2m}%`;
  $("dew-point").textContent = `Dew point ${formatTemp(hourly.dew_point_2m[hIdx])}`;

  const p = Math.round(cur.surface_pressure);
  $("pressure-value").textContent = `${p} hPa`;
  const pSeries = hourly.surface_pressure || [];
  const pPrev = hIdx >= 6 ? pSeries[hIdx - 6] : pSeries[0];
  const pDelta = pPrev != null ? Math.round(cur.surface_pressure - pPrev) : 0;
  const pTrend = pDelta >= 2 ? `Rising (+${pDelta} hPa / 6h)` : pDelta <= -2 ? `Falling (${pDelta} hPa / 6h)` : "Steady (6h)";
  $("pressure-desc").textContent = pTrend;

  const vis = hourly.visibility[hIdx];
  $("visibility-value").textContent = formatDistance(vis);
  $("visibility-desc").textContent = vis >= 10000 ? "Clear visibility" : vis >= 4000 ? "Moderate haze" : "Low visibility";

  $("cloud-value").textContent = `${cur.cloud_cover}%`;
  $("cloud-desc").textContent = cur.cloud_cover < 20 ? "Mostly clear" : cur.cloud_cover < 65 ? "Partly cloudy" : "Overcast";
}

function renderHourly() {
  const { hourly } = state.weather;
  const start = findCurrentHourIndex();
  const sliceCount = 24;
  const hours = [];

  for (let i = start; i < Math.min(start + sliceCount, hourly.time.length); i++) {
    hours.push({
      time: hourly.time[i].slice(11, 16),
      temp: hourly.temperature_2m[i],
      precip: hourly.precipitation_probability[i] ?? 0,
      wind: hourly.wind_speed_10m[i] ?? 0,
      code: hourly.weather_code[i],
      isDay: hourly.is_day[i],
    });
  }

  const strip = $("hourly-strip");
  strip.innerHTML = "";
  hours.forEach((h, idx) => {
    const col = document.createElement("div");
    col.className = `hour-col${idx === 0 ? " now" : ""}`;
    col.innerHTML = `
      <div class="hour-time">${idx === 0 ? "Now" : h.time}</div>
      <div class="hour-icon">${getWeatherIconSvg(h.code, h.isDay, 18)}</div>
      <div class="hour-temp">${formatTemp(h.temp)}</div>
      <div class="hour-precip">${h.precip}%</div>
    `;
    strip.appendChild(col);
  });

  renderHourlyChart(hours);
}

function renderHourlyChart(hours) {
  const svg = $("hourly-chart");
  const W = 800;
  const H = 160;
  const padX = 28;
  const padY = 24;

  const values = hours.map((h) => {
    if (state.chartMode === "precip") return h.precip;
    if (state.chartMode === "wind") return state.unit === "F" ? h.wind * 0.621371 : h.wind;
    return state.unit === "F" ? (h.temp * 9) / 5 + 32 : h.temp;
  });

  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = Math.max(1, max - min);

  const points = values.map((v, i) => {
    const x = padX + (i / Math.max(1, values.length - 1)) * (W - padX * 2);
    const y = H - padY - ((v - min) / span) * (H - padY * 2);
    return { x, y, v, time: hours[i].time };
  });

  const linePath = points.map((p, i) => `${i === 0 ? "M" : "L"} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(" ");
  const suffix = state.chartMode === "precip" ? "%" : state.chartMode === "wind" ? (state.unit === "F" ? " mph" : " km/h") : "°";

  let labelsSvg = "";
  points.forEach((p, idx) => {
    if (idx % 3 === 0 || idx === points.length - 1) {
      labelsSvg += `
        <circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="3.5" fill="var(--accent)" stroke="var(--surface)" stroke-width="1.5" />
        <text x="${p.x.toFixed(1)}" y="${(p.y - 9).toFixed(1)}" text-anchor="middle" fill="var(--text)" font-size="11" font-weight="500">${Math.round(p.v)}${suffix}</text>
        <text x="${p.x.toFixed(1)}" y="${H - 3}" text-anchor="middle" fill="var(--muted)" font-size="10" font-family="JetBrains Mono, monospace">${idx === 0 ? "Now" : p.time}</text>
      `;
    }
  });

  svg.innerHTML = `
    <line x1="${padX}" y1="${H - 18}" x2="${W - padX}" y2="${H - 18}" stroke="var(--border)" stroke-width="1" />
    <path d="${linePath}" fill="none" stroke="var(--accent)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />
    ${labelsSvg}
  `;
  attachChartTooltip(svg, $("hourly-tooltip"), points, (p) => `${p.time} · ${Math.round(p.v)}${suffix}`);
}

function attachChartTooltip(svgEl, tooltipEl, points, formatFn) {
  if (!svgEl || !tooltipEl || !points.length) return;
  const handleMove = (clientX) => {
    const rect = svgEl.getBoundingClientRect();
    if (!rect.width) return;
    const relX = ((clientX - rect.left) / rect.width) * 800;
    let nearest = points[0];
    let minDist = Infinity;
    points.forEach((pt) => {
      const d = Math.abs(pt.x - relX);
      if (d < minDist) {
        minDist = d;
        nearest = pt;
      }
    });
    tooltipEl.textContent = formatFn(nearest);
    tooltipEl.classList.remove("hidden");
  };
  svgEl.onpointermove = (e) => handleMove(e.clientX);
  svgEl.ontouchstart = (e) => {
    if (e.touches[0]) handleMove(e.touches[0].clientX);
  };
  svgEl.onpointerleave = () => tooltipEl.classList.add("hidden");
}

function renderDaily() {
  const { daily } = state.weather;
  const list = $("daily-list");
  list.innerHTML = "";

  const weekMin = Math.min(...daily.temperature_2m_min);
  const weekMax = Math.max(...daily.temperature_2m_max);
  const weekSpan = Math.max(1, weekMax - weekMin);

  daily.time.forEach((dateStr, i) => {
    const d = new Date(`${dateStr}T00:00:00`);
    const dayName = i === 0 ? "Today" : d.toLocaleDateString([], { weekday: "short", month: "short", day: "numeric" });
    const tMin = daily.temperature_2m_min[i];
    const tMax = daily.temperature_2m_max[i];
    const leftPct = ((tMin - weekMin) / weekSpan) * 100;
    const widthPct = Math.max(8, ((tMax - tMin) / weekSpan) * 100);

    const row = document.createElement("button");
    row.type = "button";
    row.className = `daily-row${state.selectedDayIdx === i ? " selected" : ""}`;
    row.innerHTML = `
      <span class="daily-day">${dayName}</span>
      <span class="daily-icon">${getWeatherIconSvg(daily.weather_code[i], 1, 18)}</span>
      <span class="daily-precip">${daily.precipitation_probability_max[i] ?? 0}%</span>
      <span class="temp-range-wrap">
        <span class="temp-range-min">${formatTemp(tMin)}</span>
        <span class="temp-bar-track">
          <span class="temp-bar-fill" style="left:${leftPct.toFixed(1)}%;width:${widthPct.toFixed(1)}%"></span>
        </span>
        <span class="temp-range-max">${formatTemp(tMax)}</span>
      </span>
    `;
    row.addEventListener("click", () => {
      state.selectedDayIdx = state.selectedDayIdx === i ? null : i;
      renderDaily();
      renderDayDetail();
    });
    list.appendChild(row);
  });
}

function renderDayDetail() {
  const drawer = $("day-detail-drawer");
  const idx = state.selectedDayIdx;
  if (idx == null) {
    drawer.classList.add("hidden");
    return;
  }
  const { daily } = state.weather;
  const wmo = getWmoInfo(daily.weather_code[idx], 1);
  drawer.classList.remove("hidden");
  drawer.innerHTML = `
    <div><span class="muted">Condition</span><br><strong>${wmo.label}</strong></div>
    <div><span class="muted">Max UV</span><br><strong>${(daily.uv_index_max[idx] ?? 0).toFixed(1)}</strong></div>
    <div><span class="muted">Max wind</span><br><strong>${formatSpeed(daily.wind_speed_10m_max[idx])}</strong></div>
    <div><span class="muted">Precipitation</span><br><strong>${(daily.precipitation_sum[idx] ?? 0).toFixed(1)} mm</strong></div>
    <div><span class="muted">Sunrise</span><br><strong>${daily.sunrise[idx].split("T")[1].slice(0, 5)}</strong></div>
    <div><span class="muted">Sunset</span><br><strong>${daily.sunset[idx].split("T")[1].slice(0, 5)}</strong></div>
  `;
}

function getAqiCategory(aqi) {
  if (aqi <= 50) return { label: "Good", color: "var(--good)", advice: "Clean air. Suitable for all outdoor activity." };
  if (aqi <= 100) return { label: "Moderate", color: "var(--warn)", advice: "Acceptable air quality; sensitive individuals should pace prolonged exertion." };
  if (aqi <= 150) return { label: "Unhealthy for sensitive groups", color: "var(--accent)", advice: "Sensitive groups should reduce prolonged outdoor exertion." };
  if (aqi <= 200) return { label: "Unhealthy", color: "var(--danger)", advice: "Limit outdoor exercise; wear a mask if spending long periods outside." };
  if (aqi <= 300) return { label: "Very unhealthy", color: "var(--danger)", advice: "Stay indoors when possible and run an air purifier." };
  return { label: "Hazardous", color: "var(--danger)", advice: "Avoid all outdoor physical activity." };
}

function renderAqi() {
  const aqiData = state.aqi?.current;
  if (!aqiData) {
    $("aqi-value").textContent = "N/A";
    $("aqi-category").textContent = "Unavailable";
    $("aqi-advice").textContent = "Air quality data is unavailable for this station.";
    return;
  }

  const score = Math.round(aqiData.us_aqi ?? 0);
  const cat = getAqiCategory(score);

  $("aqi-value").textContent = score;
  $("aqi-ring").style.borderColor = cat.color;
  $("aqi-category").textContent = cat.label;
  $("aqi-advice").textContent = cat.advice;

  const pollutants = [
    { name: "PM2.5", val: aqiData.pm2_5, t: [12, 35, 55], max: 75, unit: "µg/m³" },
    { name: "PM10", val: aqiData.pm10, t: [54, 154, 254], max: 300, unit: "µg/m³" },
    { name: "O₃", val: aqiData.ozone, t: [60, 120, 180], max: 240, unit: "µg/m³" },
    { name: "NO₂", val: aqiData.nitrogen_dioxide, t: [40, 100, 200], max: 250, unit: "µg/m³" },
    { name: "SO₂", val: aqiData.sulphur_dioxide, t: [20, 80, 150], max: 200, unit: "µg/m³" },
    { name: "CO", val: aqiData.carbon_monoxide, t: [1000, 4000, 10000], max: 12000, unit: "µg/m³" },
  ];

  const getLevel = (v, t) => {
    if (v <= t[0]) return { label: "Good", color: "var(--good)" };
    if (v <= t[1]) return { label: "Moderate", color: "var(--warn)" };
    if (v <= t[2]) return { label: "Elevated", color: "var(--accent)" };
    return { label: "High", color: "var(--danger)" };
  };

  const grid = $("pollutants-grid");
  grid.innerHTML = "";
  pollutants.forEach((p) => {
    const v = p.val ?? 0;
    const pct = Math.min(100, Math.round((v / p.max) * 100));
    const lvl = getLevel(v, p.t);
    const item = document.createElement("div");
    item.className = "pollutant-item";
    item.innerHTML = `
      <div class="pollutant-name">${p.name}</div>
      <div class="pollutant-val">${v.toFixed(1)} <span class="muted small">${p.unit}</span></div>
      <div class="mini-bar"><div class="mini-bar-fill" style="width:${pct}%;background:${lvl.color}"></div></div>
      <div class="pollutant-level" style="color:${lvl.color}">${lvl.label}</div>
    `;
    grid.appendChild(item);
  });

  const pollenItems = [
    { name: "Dust", val: aqiData.dust },
    { name: "Grass pollen", val: aqiData.grass_pollen },
    { name: "Birch", val: aqiData.birch_pollen },
    { name: "Alder", val: aqiData.alder_pollen },
    { name: "Ragweed", val: aqiData.ragweed_pollen },
  ];
    $("pollen-row").innerHTML = pollenItems
    .map(
      (item) =>
        `<span><span class="muted">${item.name}:</span> <strong>${
          item.val != null ? `${item.val.toFixed(1)}${item.name === "Dust" ? " µg/m³" : ""}` : "N/A"
        }</strong></span>`
    )
    .join("");
}

// --- Live Radar Map (Feature 6: Lazy-loaded Leaflet + RainViewer) ---
const radarState = {
  initialized: false,
  loading: false,
  map: null,
  frames: [],
  layers: [],
  idx: 0,
  playing: false,
  timer: null,
};

function loadExternalAsset(tag, attrs) {
  return new Promise((resolve, reject) => {
    const el = document.createElement(tag);
    Object.entries(attrs).forEach(([k, v]) => el.setAttribute(k, v));
    el.onload = resolve;
    el.onerror = reject;
    document.head.appendChild(el);
  });
}

async function initRadarMap() {
  if (radarState.initialized || radarState.loading) return;
  radarState.loading = true;
  const container = $("radar-map");
  try {
    if (!window.L) {
      await loadExternalAsset("link", {
        rel: "stylesheet",
        href: "https://unpkg.com/leaflet@1.9.4/dist/leaflet.css",
      });
      await loadExternalAsset("script", {
        src: "https://unpkg.com/leaflet@1.9.4/dist/leaflet.js",
      });
    }
    const city = state.currentCity || DEFAULT_CITIES[0];
    container.innerHTML = "";
    const map = window.L.map(container, { zoomControl: true, attributionControl: true }).setView(
      [city.latitude, city.longitude],
      7
    );
    window.L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 14,
      attribution: "&copy; OpenStreetMap",
    }).addTo(map);
    radarState.map = map;
    radarState.initialized = true;

    const rvData = await fetchJsonCached(
      "atmos_rainviewer",
      "https://api.rainviewer.com/public/weather-maps.json",
      5 * 60 * 1000
    );
    const past = (rvData?.radar?.past || []).slice(-6);
    const nowcast = (rvData?.radar?.nowcast || []).slice(0, 2);
    radarState.frames = [...past, ...nowcast];
    if (radarState.frames.length) {
      radarState.layers = radarState.frames.map((f) =>
        window.L.tileLayer(`${rvData.host}${f.path}/256/{z}/{x}/{y}/2/1_1.png`, {
          opacity: 0,
          zIndex: 10,
        }).addTo(map)
      );
      showRadarFrame(Math.max(0, past.length - 1));
    } else {
      $("radar-time").textContent = "No radar frames";
    }
  } catch (err) {
    console.error("Radar load failed:", err);
    $("radar-time").textContent = "Radar unavailable";
    container.innerHTML = `<div class="muted small radar-placeholder">Precipitation radar could not be loaded.</div>`;
  } finally {
    radarState.loading = false;
  }
}

function showRadarFrame(index) {
  if (!radarState.layers.length) return;
  radarState.layers.forEach((layer, i) => layer.setOpacity(i === index ? 0.65 : 0));
  radarState.idx = index;
  const ts = radarState.frames[index]?.time;
  if (ts) {
    $("radar-time").textContent = new Date(ts * 1000).toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
    });
  }
}

function updateRadarCenter(city) {
  if (radarState.map && city) {
    radarState.map.setView([city.latitude, city.longitude], 7);
  }
}

function setupRadarObserver() {
  const sec = $("radar-section");
  if (!sec || !("IntersectionObserver" in window)) {
    initRadarMap();
    return;
  }
  const obs = new IntersectionObserver(
    (entries) => {
      if (entries.some((e) => e.isIntersecting)) {
        obs.disconnect();
        initRadarMap();
      }
    },
    { rootMargin: "200px" }
  );
  obs.observe(sec);
}

// --- Historical Comparison & 30-Day Trend (Feature 8: Open-Meteo Archive API) ---
const historyState = { visible: false, data: null };

function isoDateOffset(daysOffset) {
  const d = new Date(Date.now() + daysOffset * 86400000);
  return d.toISOString().slice(0, 10);
}

async function loadHistoryData() {
  if (!state.currentCity || !navigator.onLine) return;
  const city = state.currentCity;
  const coordKey = `${city.latitude.toFixed(2)}_${city.longitude.toFixed(2)}`;
  const start30 = isoDateOffset(-32);
  const end30 = isoDateOffset(-2);
  const lastYearDate = new Date();
  lastYearDate.setFullYear(lastYearDate.getFullYear() - 1);
  const lyStr = lastYearDate.toISOString().slice(0, 10);

  try {
    const url30 = `https://archive-api.open-meteo.com/v1/archive?latitude=${city.latitude}&longitude=${city.longitude}&start_date=${start30}&end_date=${end30}&daily=temperature_2m_max,temperature_2m_min&timezone=auto`;
    const urlLy = `https://archive-api.open-meteo.com/v1/archive?latitude=${city.latitude}&longitude=${city.longitude}&start_date=${lyStr}&end_date=${lyStr}&daily=temperature_2m_max,temperature_2m_min&timezone=auto`;

    const [trend30, lastYear] = await Promise.all([
      fetchJsonCached(`atmos_hist30_${coordKey}`, url30, 60 * 60 * 1000),
      fetchJsonCached(`atmos_histly_${coordKey}`, urlLy, 60 * 60 * 1000).catch(() => null),
    ]);
    historyState.data = { trend30, lastYear, lyStr };
    renderHistorySection();
  } catch (err) {
    console.error("Archive fetch failed:", err);
    $("history-comparison-tick").textContent = "Archive unavailable";
    $("history-summary").textContent = "Historical data could not be loaded right now.";
  }
}

function renderHistorySection() {
  if (!historyState.data || !state.weather) return;
  const { trend30, lastYear, lyStr } = historyState.data;
  const todayMax = state.weather.daily.temperature_2m_max[0];
  const lyMax = lastYear?.daily?.temperature_2m_max?.[0];

  if (lyMax != null && todayMax != null) {
    const diffC = todayMax - lyMax;
    const diffDisp = state.unit === "F" ? Math.round((diffC * 9) / 5) : Math.round(diffC);
    const sign = diffDisp > 0 ? "+" : "";
    const unitChar = state.unit === "F" ? "°F" : "°C";
    $("history-comparison-tick").textContent = `${sign}${diffDisp}${unitChar} vs ${lyStr}`;
    $("history-summary").innerHTML = `Today's high (${formatTemp(todayMax)}) is ${
      diffDisp === 0 ? "the same as" : `${Math.abs(diffDisp)}${unitChar} ${diffDisp > 0 ? "warmer than" : "cooler than"}`
    } <span class="nowrap">${lyStr}</span> (${formatTemp(lyMax)}).`;
  } else {
    $("history-comparison-tick").textContent = "30-day archive";
    $("history-summary").textContent = "Past 30 days daily high and low temperatures.";
  }

  const times = trend30?.daily?.time || [];
  const maxs = trend30?.daily?.temperature_2m_max || [];
  const mins = trend30?.daily?.temperature_2m_min || [];
  if (!times.length) return;

  const toUnit = (c) => (state.unit === "F" ? (c * 9) / 5 + 32 : c);
  const uMaxs = maxs.map(toUnit);
  const uMins = mins.map(toUnit);
  const allVals = [...uMaxs, ...uMins].filter((v) => v != null);
  const minV = Math.min(...allVals);
  const maxV = Math.max(...allVals);
  const span = Math.max(1, maxV - minV);

  const W = 800;
  const H = 160;
  const padX = 28;
  const padY = 20;

  const toPath = (arr) =>
    arr
      .map((v, i) => {
        const x = padX + (i / Math.max(1, arr.length - 1)) * (W - padX * 2);
        const y = H - padY - ((v - minV) / span) * (H - padY * 2);
        return `${i === 0 ? "M" : "L"} ${x.toFixed(1)} ${y.toFixed(1)}`;
      })
      .join(" ");

  const svg = $("history-chart");
  svg.innerHTML = `
    <line x1="${padX}" y1="${H - 18}" x2="${W - padX}" y2="${H - 18}" stroke="var(--border)" stroke-width="1" />
    <path d="${toPath(uMaxs)}" fill="none" stroke="var(--accent)" stroke-width="2" stroke-linecap="round" />
    <path d="${toPath(uMins)}" fill="none" stroke="var(--muted)" stroke-width="1.5" stroke-dasharray="4 3" stroke-linecap="round" />
    <text x="${padX}" y="14" fill="var(--accent)" font-size="11" font-weight="500">High (${Math.round(Math.max(...uMaxs))}°)</text>
    <text x="${padX + 90}" y="14" fill="var(--muted)" font-size="11">Low (${Math.round(Math.min(...uMins))}°)</text>
    <text x="${padX}" y="${H - 3}" fill="var(--muted)" font-size="10" font-family="JetBrains Mono, monospace">${times[0].slice(5)}</text>
    <text x="${W - padX}" y="${H - 3}" text-anchor="end" fill="var(--muted)" font-size="10" font-family="JetBrains Mono, monospace">${times[times.length - 1].slice(5)}</text>
  `;
  const histPoints = times.map((t, i) => ({
    x: padX + (i / Math.max(1, times.length - 1)) * (W - padX * 2),
    date: t,
    hi: Math.round(uMaxs[i]),
    lo: Math.round(uMins[i]),
  }));
  attachChartTooltip(svg, $("history-tooltip"), histPoints, (p) => `${p.date} · High ${p.hi}° / Low ${p.lo}°`);
}

function renderCompareSelectors() {
  const selA = $("compare-a");
  const selB = $("compare-b");
  if (!selA || !selB) return;
  const pool = [...state.favorites];
  if (state.currentCity && !isCitySaved(state.currentCity)) {
    pool.unshift(state.currentCity);
  }
  const prevA = selA.value;
  const prevB = selB.value;
  const optionsHtml = pool.map((c, idx) => `<option value="${idx}">${c.name}</option>`).join("");
  selA.innerHTML = optionsHtml;
  selB.innerHTML = optionsHtml;
  selA.value = prevA && pool[Number(prevA)] ? prevA : "0";
  selB.value = prevB && pool[Number(prevB)] ? prevB : String(Math.min(1, pool.length - 1));
  loadComparison(pool);
}

async function loadComparison(pool) {
  const selA = $("compare-a");
  const selB = $("compare-b");
  const grid = $("compare-grid");
  if (!selA || !selB || !grid || !pool.length) return;
  const cityA = pool[Number(selA.value)] || pool[0];
  const cityB = pool[Number(selB.value)] || pool[0];

  try {
    const [resA, resB] = await Promise.all([fetchWeatherAndAqi(cityA), fetchWeatherAndAqi(cityB)]);
    const renderCol = (city, { weather, aqi }) => {
      const cur = weather.current;
      const d = weather.daily;
      const score = Math.round(aqi?.current?.us_aqi ?? 0);
      return `
        <div class="compare-col">
          <strong>${city.name}</strong>
          <div>Temp: <strong>${formatTemp(cur.temperature_2m)}</strong> (feels ${formatTemp(cur.apparent_temperature)})</div>
          <div>7-day: ${formatTemp(Math.min(...d.temperature_2m_min))} – ${formatTemp(Math.max(...d.temperature_2m_max))}</div>
          <div>Wind: ${formatSpeed(cur.wind_speed_10m)} · Rain: ${d.precipitation_probability_max[0] ?? 0}%</div>
          <div>US AQI: <strong>${score}</strong> (${getAqiCategory(score).label})</div>
        </div>
      `;
    };
    grid.innerHTML = renderCol(cityA, resA) + renderCol(cityB, resB);
  } catch {
    grid.innerHTML = `<div class="muted small">Comparison unavailable offline.</div>`;
  }
}

function setupHistoryObserver() {
  const sec = $("history-section");
  if (!sec || !("IntersectionObserver" in window)) {
    historyState.visible = true;
    loadHistoryData();
    return;
  }
  const obs = new IntersectionObserver(
    (entries) => {
      if (entries.some((e) => e.isIntersecting)) {
        obs.disconnect();
        historyState.visible = true;
        loadHistoryData();
      }
    },
    { rootMargin: "200px" }
  );
  obs.observe(sec);
}

function scoreHourForActivity(type, h, aqi) {
  let score = 100;
  if (h.precip > 20) score -= Math.min(60, h.precip * 0.8);
  if (aqi > 100 && (type === "running" || type === "cycling")) {
    score -= Math.min(45, (aqi - 100) * 0.45);
  }
  if (type === "running") {
    if (h.temp < 5 || h.temp > 30) score -= 25;
    else if (h.temp >= 10 && h.temp <= 22) score += 5;
    if (h.wind > 28) score -= 20;
    if (h.uv > 7) score -= 15;
  } else if (type === "cycling") {
    if (h.wind > 25) score -= 35;
    if (h.temp < 8 || h.temp > 32) score -= 20;
  } else if (type === "photography") {
    if (!h.isDay) score -= 15;
    if (h.uv >= 1 && h.uv <= 3 && h.isDay) score += 15; // soft golden/low sun
    if (h.vis < 5000) score -= 25;
  }
  return Math.max(0, Math.min(100, Math.round(score)));
}

function computeActivityWindows() {
  const { hourly } = state.weather;
  const start = findCurrentHourIndex();
  const aqi = state.aqi?.current?.us_aqi ?? 40;
  const upcoming = [];

  for (let i = start; i < Math.min(start + 16, hourly.time.length); i++) {
    upcoming.push({
      time: hourly.time[i].slice(11, 16),
      temp: hourly.temperature_2m[i],
      precip: hourly.precipitation_probability[i] ?? 0,
      wind: hourly.wind_speed_10m[i] ?? 0,
      uv: hourly.uv_index[i] ?? 0,
      vis: hourly.visibility[i] ?? 10000,
      isDay: hourly.is_day[i],
    });
  }

  const pickBest = (type) => {
    let best = upcoming[0];
    let bestScore = -1;
    upcoming.forEach((h) => {
      const s = scoreHourForActivity(type, h, aqi);
      if (s > bestScore) {
        bestScore = s;
        best = h;
      }
    });
    return { hour: best, score: bestScore };
  };

  const run = pickBest("running");
  const cycle = pickBest("cycling");
  const photo = pickBest("photography");
  state.activityWindows = { run, cycle, photo };
  return state.activityWindows;
}

function renderInsights() {
  const { run, cycle, photo } = computeActivityWindows();
  const aqi = Math.round(state.aqi?.current?.us_aqi ?? 40);

  const insights = [
    {
      icon: svgIcon(`<path d="M22 12h-4l-3 9L9 3l-3 9H2"/>`, 16),
      title: `Running · Best at ${run.hour.time}`,
      score: `${run.score}/100`,
      desc: `${formatTemp(run.hour.temp)}, ${run.hour.precip}% rain, ${formatSpeed(run.hour.wind)} wind${aqi > 100 ? `, ${aqi} AQI` : ""}.`,
    },
    {
      icon: svgIcon(`<circle cx="5.5" cy="17.5" r="3.5"/><circle cx="18.5" cy="17.5" r="3.5"/><path d="M15 6a1 1 0 1 0 0-2 1 1 0 0 0 0 2Zm-3 11.5V14l-3-3 4-3 2 3h2"/>`, 16),
      title: `Cycling · Best at ${cycle.hour.time}`,
      score: `${cycle.score}/100`,
      desc: `${formatSpeed(cycle.hour.wind)} wind, ${cycle.hour.precip}% rain chance, ${formatTemp(cycle.hour.temp)}.`,
    },
    {
      icon: svgIcon(`<path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z"/><circle cx="12" cy="13" r="3"/>`, 16),
      title: `Photography · Best at ${photo.hour.time}`,
      score: `${photo.score}/100`,
      desc: `Visibility ${formatDistance(photo.hour.vis)}, UV ${photo.hour.uv.toFixed(1)}, ${photo.hour.precip}% rain.`,
    },
  ];

  const list = $("insights-list");
  list.innerHTML = insights
    .map(
      (item) => `
      <div class="insight-item">
        <div class="insight-icon">${item.icon}</div>
        <div>
          <div class="insight-title">${item.title}<span class="activity-score">${item.score}</span></div>
          <div class="insight-desc">${item.desc}</div>
        </div>
      </div>`
    )
    .join("");
}

// --- Client-Side Weather Assistant (Feature 12: Pluggable Adapter) ---
const WeatherAssistantAdapter = {
  async answer(question, context) {
    const q = question.toLowerCase();
    const { currentCity: city, weather, aqi, activityWindows } = context;
    if (!weather || !city) return "Weather data is still loading. Try again in a moment.";

    const cur = weather.current;
    const daily = weather.daily;

    if (q.includes("umbrella") || q.includes("rain") || q.includes("wet")) {
      const idx = q.includes("tomorrow") ? 1 : 0;
      const label = idx === 1 ? "Tomorrow" : "Today";
      const prob = daily.precipitation_probability_max[idx] ?? 0;
      const sum = (daily.precipitation_sum[idx] ?? 0).toFixed(1);
      return prob >= 40
        ? `${label} in ${city.name}, there is a ${prob}% chance of rain (${sum} mm). Bringing an umbrella is a good idea.`
        : `${label} in ${city.name} looks mostly dry (${prob}% rain chance, ${sum} mm). You likely won't need an umbrella.`;
    }
    if (q.includes("run") || q.includes("jog") || q.includes("exercise") || q.includes("workout")) {
      const r = activityWindows?.run;
      if (!r) return "Activity scores are unavailable right now.";
      return `Best time to run in ${city.name} is around ${r.hour.time} (score ${r.score}/100): ${formatTemp(r.hour.temp)}, ${r.hour.precip}% rain chance, ${formatSpeed(r.hour.wind)} wind.`;
    }
    if (q.includes("cycl") || q.includes("bike")) {
      const c = activityWindows?.cycle;
      return c
        ? `Best time to cycle is around ${c.hour.time} (score ${c.score}/100) with ${formatSpeed(c.hour.wind)} wind and ${formatTemp(c.hour.temp)}.`
        : "Cycling window is unavailable.";
    }
    if (q.includes("photo") || q.includes("golden")) {
      const p = activityWindows?.photo;
      return `Golden hour is ${$("golden-hour").textContent}. Best photography window in the next 16 hours is ${p?.hour.time || "--"} (${p?.score || "--"}/100).`;
    }
    if (q.includes("aqi") || q.includes("air") || q.includes("pollut") || q.includes("mask")) {
      const score = Math.round(aqi?.current?.us_aqi ?? 0);
      const cat = getAqiCategory(score);
      return `Current US AQI in ${city.name} is ${score} (${cat.label}). ${cat.advice}`;
    }
    if (q.includes("uv") || q.includes("sun")) {
      const hIdx = findCurrentHourIndex();
      const uv = weather.hourly.uv_index[hIdx] ?? 0;
      return `UV index is ${uv.toFixed(1)} (${getUvCategory(uv, cur.is_day).label}). Sunrise ${daily.sunrise[0].split("T")[1].slice(0, 5)}, sunset ${daily.sunset[0].split("T")[1].slice(0, 5)}.`;
    }
    if (q.includes("week") || q.includes("7") || q.includes("forecast")) {
      const minW = Math.min(...daily.temperature_2m_min);
      const maxW = Math.max(...daily.temperature_2m_max);
      return `Over the next 7 days in ${city.name}, temperatures range from ${formatTemp(minW)} to ${formatTemp(maxW)}. Today's high is ${formatTemp(daily.temperature_2m_max[0])} and low is ${formatTemp(daily.temperature_2m_min[0])}.`;
    }
    return `${city.name} is currently ${formatTemp(cur.temperature_2m)} (${getWmoInfo(cur.weather_code, cur.is_day).label}), feels like ${formatTemp(cur.apparent_temperature)}, with ${daily.precipitation_probability_max[0] ?? 0}% rain chance today.`;
  },
};

function setupEventListeners() {
  const searchInput = $("city-search");
  const dropdown = $("search-results");
  let debounceTimer;
  let searchItems = [];
  let activeIndex = -1;

  function closeDropdown() {
    dropdown.classList.add("hidden");
    searchInput.setAttribute("aria-expanded", "false");
    searchInput.removeAttribute("aria-activedescendant");
    activeIndex = -1;
  }

  function highlightOption(idx) {
    const items = dropdown.querySelectorAll("li[data-idx]");
    items.forEach((el, i) => {
      const active = i === idx;
      el.classList.toggle("highlighted", active);
      el.setAttribute("aria-selected", active ? "true" : "false");
    });
    activeIndex = idx;
    if (idx >= 0 && items[idx]) {
      searchInput.setAttribute("aria-activedescendant", items[idx].id);
    } else {
      searchInput.removeAttribute("aria-activedescendant");
    }
  }

  function selectSearchResult(r) {
    closeDropdown();
    searchInput.value = "";
    loadCity({
      name: r.name,
      admin1: r.admin1 || "",
      country: r.country || "",
      latitude: r.latitude,
      longitude: r.longitude,
    });
  }

  searchInput.addEventListener("input", () => {
    clearTimeout(debounceTimer);
    const q = searchInput.value.trim();
    if (q.length < 2) {
      closeDropdown();
      return;
    }
    debounceTimer = setTimeout(async () => {
      try {
        const results = await searchCities(q);
        searchItems = results;
        activeIndex = -1;
        dropdown.innerHTML = "";
        if (!results.length) {
          dropdown.innerHTML = `<li class="muted" role="option" aria-disabled="true">No matching cities found</li>`;
        } else {
          results.forEach((r, idx) => {
            const li = document.createElement("li");
            li.id = `search-opt-${idx}`;
            li.setAttribute("role", "option");
            li.setAttribute("aria-selected", "false");
            li.dataset.idx = String(idx);
            li.innerHTML = `<strong>${r.name}</strong><span class="muted small">${[r.admin1, r.country].filter(Boolean).join(", ")}</span>`;
            li.addEventListener("click", () => selectSearchResult(r));
            dropdown.appendChild(li);
          });
        }
        dropdown.classList.remove("hidden");
        searchInput.setAttribute("aria-expanded", "true");
      } catch {
        closeDropdown();
      }
    }, 260);
  });

  searchInput.addEventListener("keydown", (e) => {
    if (dropdown.classList.contains("hidden") || !searchItems.length) {
      if (e.key === "Escape") closeDropdown();
      return;
    }
    if (e.key === "ArrowDown") {
      e.preventDefault();
      highlightOption((activeIndex + 1) % searchItems.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      highlightOption(activeIndex <= 0 ? searchItems.length - 1 : activeIndex - 1);
    } else if (e.key === "Enter" && activeIndex >= 0 && searchItems[activeIndex]) {
      e.preventDefault();
      selectSearchResult(searchItems[activeIndex]);
    } else if (e.key === "Escape") {
      e.preventDefault();
      closeDropdown();
    }
  });

  document.addEventListener("click", (e) => {
    if (!e.target.closest(".search-wrap")) {
      closeDropdown();
    }
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "/" && document.activeElement !== searchInput) {
      e.preventDefault();
      searchInput.focus();
    }
  });

  window.addEventListener("offline", () => {
    showBanner("You are offline. Showing the last loaded weather data.");
  });

  window.addEventListener("online", () => {
    showBanner("");
    if (state.currentCity) loadCity(state.currentCity);
  });

  $("geo-btn").addEventListener("click", () => {
    if (!navigator.geolocation) {
      showBanner("Geolocation is not supported by your browser.");
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        loadCity({
          name: "Current location",
          admin1: "",
          country: "",
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
        });
      },
      (err) => {
        if (err.code === err.PERMISSION_DENIED) {
          showBanner("Location permission denied. Search for any city above or pick a saved city.");
        } else if (err.code === err.TIMEOUT) {
          showBanner("Location request timed out. Please search for your city above.");
        } else {
          showBanner("Could not determine your location. Search for a city above.");
        }
      },
      { timeout: 8000 }
    );
  });

  document.querySelectorAll(".unit-btn").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.unit === state.unit);
    btn.addEventListener("click", () => {
      state.unit = btn.dataset.unit;
      localStorage.setItem("atmos_unit", state.unit);
      document.querySelectorAll(".unit-btn").forEach((b) => b.classList.toggle("active", b.dataset.unit === state.unit));
      renderAll();
    });
  });

  document.querySelectorAll(".tab-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.chartMode = btn.dataset.chart;
      document.querySelectorAll(".tab-btn").forEach((b) => {
        const active = b === btn;
        b.classList.toggle("active", active);
        b.setAttribute("aria-selected", active ? "true" : "false");
      });
      renderHourly();
    });
  });

  $("fav-toggle-btn").addEventListener("click", () => {
    if (!state.currentCity) return;
    if (isCitySaved(state.currentCity)) {
      state.favorites = state.favorites.filter(
        (c) => !(Math.abs(c.latitude - state.currentCity.latitude) < 0.05 && Math.abs(c.longitude - state.currentCity.longitude) < 0.05)
      );
    } else {
      state.favorites.unshift(state.currentCity);
    }
    localStorage.setItem("atmos_favorites", JSON.stringify(state.favorites));
    renderFavoritesBar();
    updateFavButton();
  });

  $("refresh-btn").addEventListener("click", () => {
    if (state.currentCity) loadCity(state.currentCity, true);
  });

  $("theme-btn").addEventListener("click", () => {
    applyTheme(state.theme === "dark" ? "light" : "dark");
  });

  $("radar-play-btn").addEventListener("click", () => {
    if (!radarState.frames.length) return;
    radarState.playing = !radarState.playing;
    $("radar-play-btn").textContent = radarState.playing ? "Pause" : "Play";
    if (radarState.playing) {
      radarState.timer = setInterval(() => {
        showRadarFrame((radarState.idx + 1) % radarState.frames.length);
      }, 750);
    } else {
      clearInterval(radarState.timer);
      radarState.timer = null;
    }
  });

  const askAssistant = async (question) => {
    const q = question.trim();
    if (!q) return;
    const log = $("assistant-log");
    const uMsg = document.createElement("div");
    uMsg.className = "assistant-msg assistant-user";
    uMsg.textContent = q;
    log.appendChild(uMsg);

    const reply = await WeatherAssistantAdapter.answer(q, state).catch(
      () => "Sorry, I couldn't process that question right now."
    );
    const bMsg = document.createElement("div");
    bMsg.className = "assistant-msg assistant-bot";
    bMsg.textContent = reply;
    log.appendChild(bMsg);
    log.scrollTop = log.scrollHeight;
  };

  $("assistant-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const input = $("assistant-input");
    const q = input.value;
    input.value = "";
    askAssistant(q);
  });

  document.querySelectorAll(".assistant-chip").forEach((chip) => {
    chip.addEventListener("click", () => askAssistant(chip.dataset.q || chip.textContent));
  });

  $("compare-a").addEventListener("change", () => {
    const pool = [...state.favorites];
    if (state.currentCity && !isCitySaved(state.currentCity)) pool.unshift(state.currentCity);
    loadComparison(pool);
  });
  $("compare-b").addEventListener("change", () => {
    const pool = [...state.favorites];
    if (state.currentCity && !isCitySaved(state.currentCity)) pool.unshift(state.currentCity);
    loadComparison(pool);
  });

  const syncThresholdInputs = () => {
    $("thresh-aqi").value = state.thresholds.aqi;
    $("thresh-rain").value = state.thresholds.rain;
    $("thresh-heat-label").textContent = `Heat limit (°${state.unit})`;
    $("thresh-heat").value = state.unit === "F" ? Math.round((state.thresholds.heat * 9) / 5 + 32) : state.thresholds.heat;
  };
  syncThresholdInputs();

  $("thresholds-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const rawHeat = Number($("thresh-heat").value) || (state.unit === "F" ? 100 : 38);
    const heatC = state.unit === "F" ? Math.round(((rawHeat - 32) * 5) / 9) : rawHeat;
    state.thresholds = {
      aqi: Number($("thresh-aqi").value) || 150,
      rain: Number($("thresh-rain").value) || 60,
      heat: heatC,
    };
    localStorage.setItem("atmos_thresholds", JSON.stringify(state.thresholds));
    if (state.weather) renderWeatherAlerts();
    showBanner("Alert thresholds saved.");
  });

  $("share-btn").addEventListener("click", async () => {
    if (!state.currentCity) return;
    const url = new URL(window.location.href);
    url.searchParams.set("name", state.currentCity.name);
    url.searchParams.set("lat", state.currentCity.latitude.toFixed(4));
    url.searchParams.set("lon", state.currentCity.longitude.toFixed(4));
    url.searchParams.set("unit", state.unit);
    try {
      await navigator.clipboard.writeText(url.toString());
      showBanner("Shareable city link copied to clipboard.");
    } catch {
      window.history.replaceState({}, "", url.toString());
      showBanner("Shareable URL updated in your address bar.");
    }
  });

  const downloadFile = (filename, content, mime) => {
    const blob = new Blob([content], { type: mime });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  $("export-csv-btn").addEventListener("click", () => {
    if (!state.weather || !state.currentCity) return;
    const d = state.weather.daily;
    const rows = [["Date", "Min_C", "Max_C", "Rain_Prob_Pct", "Precip_mm", "Max_UV"]];
    d.time.forEach((dt, i) => {
      rows.push([dt, d.temperature_2m_min[i], d.temperature_2m_max[i], d.precipitation_probability_max[i], d.precipitation_sum[i], d.uv_index_max[i]]);
    });
    downloadFile(`${state.currentCity.name.toLowerCase().replace(/\s+/g, "-")}-7day.csv`, rows.map((r) => r.join(",")).join("\n"), "text/csv");
  });

  $("export-json-btn").addEventListener("click", () => {
    if (!state.weather || !state.currentCity) return;
    downloadFile(
      `${state.currentCity.name.toLowerCase().replace(/\s+/g, "-")}-weather.json`,
      JSON.stringify({ city: state.currentCity, weather: state.weather, aqi: state.aqi }, null, 2),
      "application/json"
    );
  });

  $("print-btn").addEventListener("click", () => window.print());
}

function init() {
  const params = new URLSearchParams(window.location.search);
  const urlUnit = params.get("unit");
  if (urlUnit === "C" || urlUnit === "F") {
    state.unit = urlUnit;
    localStorage.setItem("atmos_unit", urlUnit);
  }
  const urlLat = parseFloat(params.get("lat"));
  const urlLon = parseFloat(params.get("lon"));
  const urlName = params.get("name");
  if (!Number.isNaN(urlLat) && !Number.isNaN(urlLon) && urlName) {
    state.currentCity = { name: urlName, admin1: "", country: "", latitude: urlLat, longitude: urlLon };
  }

  applyTheme(state.theme);
  setupEventListeners();
  setupRadarObserver();
  setupHistoryObserver();
  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("./sw.js").catch(() => {});
  }
  loadCity(state.currentCity || state.favorites[0] || DEFAULT_CITIES[0]);
}

init();
