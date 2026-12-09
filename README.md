# Atmosphere — Weather & Air Quality

A fast, zero-dependency weather, radar, historical climate, and air quality web application built with vanilla HTML, CSS, and JavaScript.

## Features
1. **City Search with Autocomplete:** Debounced Open-Meteo Geocoding search with full keyboard navigation (`ArrowUp`, `ArrowDown`, `Enter`, `Esc`).
2. **Use My Location:** Browser Geolocation lookup with clear permission/timeout fallback messaging.
3. **Saved Cities & Persistence:** Save/remove favorite cities in `localStorage` and automatically restore your last viewed city and `°C / °F` preference.
4. **Dynamic Weather Themes:** Adapts surface tint and accent to `clear`, `cloudy`, `rain`, `snow`, `storm`, and `fog` conditions plus day/night from sunrise and sunset, respecting `prefers-reduced-motion`.
5. **Weather Alerts Banner:** Automatically highlights extreme temperatures, heavy rain/storms, strong wind gusts, high UV, or poor AQI.
6. **Live Precipitation Radar:** Lazy-loaded Leaflet map with OpenStreetMap base tiles and animated RainViewer radar frames (Play/Pause).
7. **Detailed Air Quality (US AQI):** Overall AQI score ring plus color-coded scales and health advice for `PM2.5`, `PM10`, `O₃`, `NO₂`, `SO₂`, and `CO`.
8. **Historical Comparison & 30-Day Trend:** Lazy-loaded Open-Meteo Archive comparison against the same date last year plus a 30-day high/low temperature SVG chart.
9. **Sun, Moon Phase & Golden Hour:** Daylight progress arc, sunrise/sunset, morning & evening golden hour windows, and lunar phase illumination.
10. **PWA & Offline Support:** Web manifest, SVG icon, and service worker (`sw.js`) caching the app shell and last fetched weather snapshot.
11. **Activity Window Scorer:** Scores upcoming hours (0–100) for Running, Cycling, and Photography based on temperature, wind, rain chance, UV, and AQI.
12. **Client-Side Weather Assistant:** Natural-language Q&A over loaded forecast data with a pluggable `WeatherAssistantAdapter` interface.

## Free Keyless APIs Used
- [Open-Meteo Forecast API](https://open-meteo.com/en/docs)
- [Open-Meteo Geocoding API](https://open-meteo.com/en/docs/geocoding-api)
- [Open-Meteo Air Quality API](https://open-meteo.com/en/docs/air-quality-api)
- [Open-Meteo Historical Archive API](https://open-meteo.com/en/docs/historical-weather-api)
- [RainViewer Weather Maps API](https://www.rainviewer.com/api.html) & [OpenStreetMap](https://www.openstreetmap.org/)

## Run Locally
```bash
python3 -m http.server 8080
```
Open `http://localhost:8080` in your browser.
