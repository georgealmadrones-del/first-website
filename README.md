# SnapConvert

A fast, private image converter for PNG, JPG and WebP. Everything runs in the browser with HTML5 Canvas, so images never leave the device. It is a pure static site: no backend, no database, no login.

## Features

- Convert PNG, JPG and WebP in one click; drag and drop or browse.
- Batch mode for up to 50 files at once.
- Quality slider (10–100%) with live file-size preview; disabled for lossless PNG.
- Optional downscale to 1920, 1280, 800 px or a custom width. Aspect ratio is kept and images are never enlarged.
- Per-file Download, Download All, Clear All and Convert More.
- Light/dark theme (saved in `localStorage`), responsive layout, two ad placeholder slots.

## Project structure

```
index.html          Main converter page
privacy.html        Privacy Policy
terms.html          Terms of Service
contact.html        Contact page (mailto draft + copyable email fallback)
js/app.js           Converter and UI logic
js/theme.js         Theme toggle for the legal pages
src/input.css       Tailwind source and custom component styles
css/app.css         Compiled Tailwind output (committed, do not edit by hand)
tailwind.config.js  Tailwind config
vercel.json         Vercel static config (clean URLs + security headers)
```

## Local development

Requirements: Node.js 18+ and npm. Python 3 is optional, only for the local static server.

```bash
npm install          # install Tailwind CSS
npm run build        # compile src/input.css -> css/app.css (minified)
npm start            # serve the site on http://localhost:3002
```

To rebuild the CSS on every save while editing:

```bash
npm run dev
```

Re-run `npm run build` after any HTML or JS change. Tailwind only includes classes it finds in `*.html` and `js/**/*.js`.

## Deploy to Vercel

1. Push this folder to a GitHub repository (see below).
2. In Vercel, choose **Add New → Project** and import the repository.
3. Framework preset: **Other**. Leave the root directory as `./`.
4. Build command: `npm run build`. Output directory: leave empty (the site is served from the repo root).
5. Deploy. No environment variables are needed.

`vercel.json` turns on clean URLs. `/privacy`, `/terms` and `/contact` work, and the `.html` URLs redirect to them. With a plain static host, the `.html` URLs work as they are.

Support email: `georgealmadrones03@gmail.com`. It is set in `contact.html` (the mailto link, the visible address and the `EMAIL` variable).

The two ad slots in `index.html` (`data-ad-slot="banner-below-converter"` and `data-ad-slot="native-above-faq"`) are still placeholders. Paste your ad network script inside the marked container when you are ready. Do not remove the outer `.ad-slot` wrapper.

## Push to GitHub

```bash
git init                      # only if the folder is not a repo yet
git add .
git commit -m "Initial SnapConvert site"
git branch -M main
git remote add origin https://github.com/<your-user>/<your-repo>.git
git push -u origin main
```

`node_modules/`, screenshots and `.vercel/` are ignored by `.gitignore`. `css/app.css` is committed so the site also works on hosts that do not run a build step.
