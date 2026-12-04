# Wasatch avalanche terrain map

A personal planning map for the Salt Lake area mountains: a topo base map with slopes steeper than 30° tinted by the Utah Avalanche Center's daily danger rose, a route checker, and ATES notes.

Open it at **https://clairemonrobinson.github.io/avy-map/**

## How the forecast gets in

`.github/workflows/forecast.yml` runs every morning. It reads the Salt Lake forecast page at utahavalanchecenter.org, reads the danger rose and problem roses from UAC's images (`scripts/rose.mjs`), and saves the result to `forecast.json`. The map loads that file when it opens, and again when you tap **Load today's forecast**. The map always shows UAC's own rose beside its reading so the two can be compared.

To run the job by hand: **Actions** tab → **Fetch today's avalanche forecast** → **Run workflow**.

This map is a planning aid. It does not replace the full forecast, field observations, or avalanche training.
