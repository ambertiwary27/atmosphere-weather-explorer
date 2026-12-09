# Atmosphere — Live Weather & Air Quality Explorer

A responsive, real-time weather and air quality web application powered by the **Open-Meteo Weather, Geocoding, and Air Quality APIs** (no API key required).

## Features
- **Global City Search & Geolocation**: Instant autocomplete search (`/` shortcut) and one-click current location lookup.
- **Saved Favorite Cities**: Persistent quick-switch city bar using `localStorage`.
- **Current Weather & Sun Arc**: Live temperature, feels-like, high/low, local timezone clock, and an interactive SVG sunrise/sunset daylight progress arc.
- **Atmospheric Metrics**: UV Index with protection advice, Wind Speed/Gusts with animated compass direction, Humidity & Dew Point, Surface Pressure, Visibility, and Cloud Cover.
- **Interactive 24-Hour SVG Chart**: Switchable Temperature, Rain Chance (%), and Wind Speed curves alongside a scrollable 24-hour forecast strip.
- **7-Day Extended Outlook**: Visual min/max temperature range bars and expandable day-by-day detail drawer.
- **Air Quality Index (US AQI)**: Health category ring + 6 pollutant breakdowns (`PM2.5`, `PM10`, `O₃`, `NO₂`, `SO₂`, `CO`).
- **Smart Activity Insights**: Live recommendations for outdoor workouts, rain/commute, sun protection, and driving visibility.
- **Unit & Theme Toggles**: Instant `°C / °F` (`km/h / mph`, `km / mi`) and Dark/Light mode switching.

## Run Locally
```bash
python3 -m http.server 8080
```
Open `http://localhost:8080` in your browser.
