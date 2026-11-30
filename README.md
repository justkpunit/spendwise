# SpendWise

A local-first household expense tracker for Indian rupees. Open the app in a browser to record purchases, track milk deliveries by litre, and compare monthly or yearly spending.

- Home offers pie and bar reports with category filters.
- Calendar shows daily and monthly totals. Select a day to review its expenses.
- Expenses can be edited or copied to another date. Dates are displayed as DD-MMM-YY.
- Add your own categories and choose an accent color under Options.
- Settings, theme color and JSON backup/restore are in the three-dot menu. Restore replaces device data after confirmation.
- Expenses are stored in IndexedDB in the current browser. Export a backup before clearing site data or switching devices.

## Run and install

Serve this directory with a static HTTPS server, or run `python -m http.server 8000` for local development and open localhost:8000. After the first online visit the service worker caches the app for offline use. Use Add to Home Screen on iOS or the browser install option on Android.

## GitHub Pages

The site uses relative paths and can be hosted directly from the repository root. For branch-based GitHub Pages publishing, select the main branch and /(root).
