# Ashutosh Spectra Lab — XRD & FTIR plotter (no Origin needed)

A free, browser-based tool (made for Ashutosh and friends) to plot, compare and export **XRD** and **FTIR** data.
Netflix-style profiles with PIN lock, a Claude-style sidebar with your recent analyses,
publication-quality graphs, and PNG / PDF / SVG export.

## Features
- **Profiles with PIN** – each friend gets their own profile (4–6 digit PIN). Each profile's data is **AES-encrypted with its PIN**, so other profiles can't open it, even on the same computer.
- **XRD or FTIR** – pick a mode after logging in; each mode has sensible defaults (2θ axis for XRD, reversed wavenumber axis for FTIR).
- **Any text format** – CSV, TSV, TXT, XY, DAT, ASC, Excel (XLSX/XLS/ODS), PANalytical XRDML, JCAMP-DX. Header lines are skipped automatically. A file with several Y columns becomes several samples.
- **Choose your axes** – after picking files you choose which column goes on X and which column(s) go on Y. Change it any time, add error-bar columns, or use formulas such as `10000/x` or `log10(y)`.
- **Compare samples Origin-style** – stacked panels that touch and share one X axis, with Y axes alternating left/right, a legend in each panel and X numbers on top and bottom. Overlay (with double-Y) and offset/waterfall are also available.
- **Mark the graph** – vertical lines with labels (e.g. PMMA, PS) that span every panel or just one, horizontal lines, shaded bands, text, arrows, plus freehand lines, rectangles and circles. Drag marks to move them.
- **Per-sample control** – plot type (line, scatter, line + symbol, area, sticks), symbol, width, style, opacity, Y multiply/shift and right-hand Y axis.
- **Undo/redo** (Ctrl+Z / Ctrl+Y) and **graph templates**: save a look and reuse it.
- **Make it beautiful** – axis labels (with superscripts), title, fonts, sizes, line width/style, per-sample colours, 6 palettes, Origin-style box frame, inside/outside ticks, minor ticks, grid, legend position, direct curve labels, axis ranges.
- **Processing** – smoothing (Savitzky–Golay / moving average), baseline, normalisation, %T ⇄ absorbance.
- **Peaks** – auto peak/band finding with labels you can rename, e.g. `(101)` or `C=O`. XRD gives 2θ, d-spacing, FWHM and Scherrer crystallite size, and the table exports to CSV.
- **Export** – PNG (up to 4× / ~400 dpi, optional transparent background), PDF, SVG (vector), JPG and processed-data CSV.
- **Recents sidebar** – every analysis is saved automatically. You can rename, duplicate, delete and search them.

## Put it on GitHub Pages (free link for your friends)
1. Create a new public repository on GitHub, e.g. `spectralab`.
2. Upload **everything in this folder** (keep the `css/`, `js/`, `vendor/` folders as they are). Drag-and-drop on the GitHub website works.
3. Go to **Settings → Pages**. Under *Source*, choose **Deploy from a branch**, then **main** and **/ (root)**, and click **Save**.
4. After about a minute your site is live at `https://<your-username>.github.io/spectralab/`. Share that link.

Run it locally: double-click `index.html`, or run `python -m http.server` in this folder and open http://localhost:8000.

## How privacy works (please read)
- Nothing is uploaded anywhere. All files are processed **inside your browser**.
- Data is saved in the browser you use (IndexedDB), so **each friend's data stays on their own device**. Profiles on a shared computer are kept apart by their PINs.
- Data does **not** sync between devices. To move it, use **⋯ → Export backup** and then **Import backup** on the other device (or press **Shift + I** on the profile screen). The backup file stays encrypted with your PIN.
- Clearing your browser's site data deletes your analyses, so export a backup now and then.
- A 4-digit PIN protects against casual snooping on a shared computer. It is not bank-grade security. Wrong PINs trigger a growing lockout, and you can pick a 6-digit PIN for more protection.

## Try it
Use **Try demo data**, or load the files in `sample-data/`.

## Built with
[Plotly.js](https://plotly.com/javascript/) (MIT), [jsPDF](https://github.com/parallax/jsPDF) (MIT), [SheetJS](https://sheetjs.com/) (Apache-2.0). These are bundled in `vendor/`, so the site works offline.
