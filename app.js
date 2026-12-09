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
  currentCity: null,
  weather: null,
  aqi: null,
  selectedDayIdx: null,
};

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

async function fetchWeatherAndAqi(city) {
  const weatherUrl =
    `https://api.open-meteo.com/v1/forecast?latitude=${city.latitude}&longitude=${city.longitude}` +
    `&current=temperature_2m,relative_humidity_2m,apparent_temperature,is_day,precipitation,weather_code,cloud_cover,surface_pressure,wind_speed_10m,wind_direction_10m,wind_gusts_10m` +
    `&hourly=temperature_2m,precipitation_probability,weather_code,wind_speed_10m,uv_index,visibility,dew_point_2m,is_day` +
    `&daily=weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset,uv_index_max,precipitation_sum,precipitation_probability_max,wind_speed_10m_max` +
    `&timezone=auto&forecast_days=7`;

  const aqiUrl =
    `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${city.latitude}&longitude=${city.longitude}` +
    `&current=us_aqi,pm10,pm2_5,carbon_monoxide,nitrogen_dioxide,sulphur_dioxide,ozone&timezone=auto`;

  const [wRes, aRes] = await Promise.all([fetch(weatherUrl), fetch(aqiUrl)]);
  if (!wRes.ok) throw new Error("Weather API error");
  const weather = await wRes.json();
  const aqi = aRes.ok ? await aRes.json() : null;
  return { weather, aqi };
}

async function loadCity(city) {
  if (!navigator.onLine) {
    showBanner("You appear to be offline. Reconnect to load live weather data.");
    return;
  }
  try {
    showBanner("");
    state.currentCity = city;
    state.selectedDayIdx = null;
    $("day-detail-drawer").classList.add("hidden");
    renderFavoritesBar();
    updateFavButton();

    const { weather, aqi } = await fetchWeatherAndAqi(city);
    state.weather = weather;
    state.aqi = aqi;
    renderAll();
  } catch (err) {
    console.error(err);
    showBanner("Unable to reach the weather service. Try refreshing in a moment.");
  }
}

function renderAll() {
  if (!state.weather || !state.currentCity) return;
  renderHero();
  renderSunArc();
  renderMetrics();
  renderHourly();
  renderDaily();
  renderAqi();
  renderInsights();
  const updated = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  $("last-updated").textContent = updated;
}

function buildHeroTakeaway(cur, daily, aqiScore, wmoLabel) {
  const parts = [];
  const tempText = formatTemp(cur.temperature_2m);
  parts.push(`${wmoLabel} at ${tempText}.`);

  const rainProb = daily.precipitation_probability_max[0] ?? 0;
  if (rainProb >= 50) {
    parts.push(`Rain likely (${rainProb}% chance) — bring a jacket or umbrella.`);
  } else if (aqiScore > 150) {
    parts.push(`Air quality is unhealthy (${aqiScore} AQI) — limit outdoor exertion.`);
  } else if (aqiScore > 100) {
    parts.push(`Air quality is unhealthy for sensitive groups (${aqiScore} AQI).`);
  } else if (cur.temperature_2m <= 12) {
    parts.push("Cool air — wear a warm layer.");
  } else if (cur.temperature_2m >= 32) {
    parts.push("Hot conditions — stay hydrated.");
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
  $("coords-tick").textContent = coords;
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
  $("pressure-desc").textContent = p >= 1018 ? "High pressure" : p <= 1005 ? "Low pressure" : "Steady pressure";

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
    { name: "PM2.5", val: aqiData.pm2_5, max: 75, unit: "µg/m³" },
    { name: "PM10", val: aqiData.pm10, max: 150, unit: "µg/m³" },
    { name: "O₃", val: aqiData.ozone, max: 180, unit: "µg/m³" },
    { name: "NO₂", val: aqiData.nitrogen_dioxide, max: 200, unit: "µg/m³" },
    { name: "SO₂", val: aqiData.sulphur_dioxide, max: 150, unit: "µg/m³" },
    { name: "CO", val: aqiData.carbon_monoxide, max: 4000, unit: "µg/m³" },
  ];

  const grid = $("pollutants-grid");
  grid.innerHTML = "";
  pollutants.forEach((p) => {
    const v = p.val ?? 0;
    const pct = Math.min(100, Math.round((v / p.max) * 100));
    const item = document.createElement("div");
    item.className = "pollutant-item";
    item.innerHTML = `
      <div class="pollutant-name">${p.name}</div>
      <div class="pollutant-val">${v.toFixed(1)} <span class="muted small">${p.unit}</span></div>
      <div class="mini-bar"><div class="mini-bar-fill" style="width:${pct}%;background:${cat.color}"></div></div>
    `;
    grid.appendChild(item);
  });
}

function renderInsights() {
  const { current: cur, daily, hourly } = state.weather;
  const hIdx = findCurrentHourIndex();
  const uv = hourly.uv_index[hIdx] ?? 0;
  const aqi = state.aqi?.current?.us_aqi ?? 40;
  const rainProb = daily.precipitation_probability_max[0] ?? 0;
  const vis = hourly.visibility[hIdx] ?? 10000;

  const insights = [
    {
      icon: svgIcon(`<path d="M22 12h-4l-3 9L9 3l-3 9H2"/>`, 16),
      title: "Outdoor exercise",
      desc:
        aqi > 150
          ? `Unhealthy air (${Math.round(aqi)} AQI) — move workouts indoors.`
          : aqi > 100
          ? `Moderate-high particulates (${Math.round(aqi)} AQI) — keep outdoor effort light.`
          : cur.temperature_2m > 32
          ? "High heat — train early morning or after sunset."
          : "Air quality and temperature are favorable for outdoor exercise.",
    },
    {
      icon: svgIcon(`<path d="M22 12a10.06 10.06 0 0 0-20 0Z"/><path d="M12 12v8a2 2 0 0 0 4 0"/><path d="M12 2v1"/>`, 16),
      title: "Rain & commute",
      desc:
        rainProb >= 50
          ? `${rainProb}% chance of rain today — pack an umbrella.`
          : `Low rain chance (${rainProb}%) — dry commute expected.`,
    },
    {
      icon: svgIcon(`<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M4.93 4.93l1.41 1.41m11.32 11.32 1.41 1.41M2 12h2m16 0h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/>`, 16),
      title: "Sun & UV",
      desc: !cur.is_day
        ? "After sunset — no UV exposure right now."
        : uv >= 6
        ? `UV index is ${uv.toFixed(1)} — wear SPF 30+ sunscreen and sunglasses.`
        : `Low to moderate UV (${uv.toFixed(1)}) right now.`,
    },
    {
      icon: svgIcon(`<path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/>`, 16),
      title: "Road visibility",
      desc:
        vis < 4000
          ? `Reduced visibility (${formatDistance(vis)}) — use low-beam headlights.`
          : vis < 9000
          ? `Moderate haze (${formatDistance(vis)}) — allow extra following distance.`
          : `Clear visibility (${formatDistance(vis)}) across the area.`,
    },
  ];

  const list = $("insights-list");
  list.innerHTML = insights
    .map(
      (item) => `
      <div class="insight-item">
        <div class="insight-icon">${item.icon}</div>
        <div>
          <div class="insight-title">${item.title}</div>
          <div class="insight-desc">${item.desc}</div>
        </div>
      </div>`
    )
    .join("");
}

function setupEventListeners() {
  const searchInput = $("city-search");
  const dropdown = $("search-results");
  let debounceTimer;

  searchInput.addEventListener("input", () => {
    clearTimeout(debounceTimer);
    const q = searchInput.value.trim();
    if (q.length < 2) {
      dropdown.classList.add("hidden");
      return;
    }
    debounceTimer = setTimeout(async () => {
      try {
        const results = await searchCities(q);
        dropdown.innerHTML = "";
        if (!results.length) {
          dropdown.innerHTML = `<li class="muted">No matching cities found</li>`;
        } else {
          results.forEach((r) => {
            const li = document.createElement("li");
            li.innerHTML = `<strong>${r.name}</strong><span class="muted small">${[r.admin1, r.country].filter(Boolean).join(", ")}</span>`;
            li.addEventListener("click", () => {
              dropdown.classList.add("hidden");
              searchInput.value = "";
              loadCity({
                name: r.name,
                admin1: r.admin1 || "",
                country: r.country || "",
                latitude: r.latitude,
                longitude: r.longitude,
              });
            });
            dropdown.appendChild(li);
          });
        }
        dropdown.classList.remove("hidden");
      } catch {
        dropdown.classList.add("hidden");
      }
    }, 260);
  });

  document.addEventListener("click", (e) => {
    if (!e.target.closest(".search-wrap")) {
      dropdown.classList.add("hidden");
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
      () => showBanner("Location access was denied. Search for a city above.")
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
    if (state.currentCity) loadCity(state.currentCity);
  });

  $("theme-btn").addEventListener("click", () => {
    applyTheme(state.theme === "dark" ? "light" : "dark");
  });
}

function init() {
  applyTheme(state.theme);
  setupEventListeners();
  loadCity(state.favorites[0] || DEFAULT_CITIES[0]);
}

init();
