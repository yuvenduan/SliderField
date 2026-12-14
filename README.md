# SliderField project page

Static project website for *SliderField: Fast Dense Sliders via Gaussian Random Fields*.
Plain HTML/CSS/JS (Bootstrap 4.6 CSS, Font Awesome 6 and Google Fonts from public CDNs); no build step, no analytics.

```
index.html             the page
assets/css/style.css   styles
assets/js/main.js      teaser demo + interactive comparison viewer
assets/js/data.js      slider metadata (methods, model calls, DreamSim, strengths, zoom defaults)
assets/img/            paper figures
assets/sliders/<id>/   one 2x2 WebP per strength (or grid cell): full slider | SliderField / step cache | keyframes + latent blend
assets/video/<id>/     one 2x2 H.264 clip per strength (Video setting)
.nojekyll              serve files as they are (no Jekyll processing)
```

## Preview locally

```bash
python3 -m http.server 8000     # then open http://localhost:8000
```
(Opening `index.html` directly from disk also works in most browsers, but a local server is closer to GitHub Pages.)

## Deploy on GitHub Pages

1. Create an empty repository on GitHub (for example `sliderfield`), without a README.
2. Push this folder:
   ```bash
   git remote add origin git@github.com:<user>/<repo>.git
   git push -u origin main
   ```
3. On GitHub: **Settings → Pages → Build and deployment → Source: Deploy from a branch**, branch **main**, folder **/ (root)**, then **Save**.
4. After a minute the page is live at `https://<user>.github.io/<repo>/`. All paths are relative, so it also works under a custom domain.

The site is about 145 MB in about 300 files; no file exceeds 2 MB, well within GitHub's limits (100 MB per file, 1 GB per Pages site).

## Placeholders to fill once the arXiv identifier is known

All are marked with `PLACEHOLDER` comments in `index.html`:

- the **Paper (coming soon)** button: replace it with the **Paper** and **arXiv** links kept in the comment above it,
- the BibTeX entry (`@article` with the arXiv identifier),
- the `citation_pdf_url` meta tag in `<head>`,
- the `noindex` meta tag in `<head>`: remove it,
- the **Code** button (disabled, "coming soon"): replace the `<span class="btn btn-resource is-soon">` with a link once the code is public.
