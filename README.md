# SliderField project page

Static project website for *SliderField: Fast Dense Sliders via Gaussian Random Fields*.
Plain HTML/CSS/JS (Bootstrap 4.6 CSS, Font Awesome 6 and the Inter font from public CDNs); no build step, no analytics.

Page order: header (title, authors, buttons), interactive demo, abstract, method, results (figure and main table),
BibTeX, image credits.

```
index.html             the page
assets/css/style.css   styles (light theme)
assets/js/main.js      interactive demo (setting tabs, strength sliders, zoom crops, A/B flicker, synced video), nav, BibTeX copy
assets/js/data.js      demo metadata (settings, one slider per setting, model calls, strengths, zoom defaults)
assets/img/            paper figures
assets/demo/<id>/      one 1x2 sprite per strength, grid cell or clip, at native resolution: full slider | SliderField
                       (WebP images; H.264 clips for the video slider)
.nojekyll              serve files as they are (no Jekyll processing)
```

The demo shows four sliders, one per tab: UniSlider 4-step, depth of field, faces (two attributes, two strength
sliders) and video. Each tab compares the full slider with SliderField at the same strength; the comparison with the
baselines is in the Results section.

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

The site is about 19 MB in under 90 files; no file exceeds 1 MB, well within GitHub's limits (100 MB per file, 1 GB per Pages site).

## Remaining placeholder

The paper is on arXiv ([2612.22682](https://arxiv.org/abs/2612.22682)); the Paper and arXiv buttons, BibTeX and citation tags point to it.

- the **Code** button (disabled, "coming soon"): replace the `<span class="btn btn-resource is-soon">` with a link once the code is public.
