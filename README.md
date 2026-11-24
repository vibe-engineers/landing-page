<p align="center">
  <img width=300 src="https://raw.githubusercontent.com/vibe-engineers/landing-page/main/public/images/light-theme-logo.webp" />
  <h1 align="center">Vibe Engineers Landing Page</h1>
</p>

<p align="center">
  <a href="https://github.com/vibe-engineers/landing-page/actions/workflows/ci-cd-pipeline.yml"> <img src="https://github.com/vibe-engineers/landing-page/actions/workflows/ci-cd-pipeline.yml/badge.svg" /> </a>
  <a href="https://github.com/vibe-engineers/landing-page/blob/main/LICENSE"><img src="https://img.shields.io/github/license/vibe-engineers/landing-page.svg" /></a>
</p>

## Table of Contents
* [Introduction](#introduction)
* [Features](#features)
* [Getting Started](#getting-started)
* [Technologies](#technologies)
* [Team](#team)
* [Contributing](#contributing)
* [Others](#others)

### Introduction
**Vibe Engineers Landing Page** is the main website for introducing and showcasing the Vibe Engineers toolkit. This simple landing page shares not just tools, but also the philosophy behind their creation of the tools. The site is fully localized and serves as the single source of truth for product messaging across audiences.

Use Node.js 24, the version used in CI. To run the development site locally:
```bash
npm ci
npm run dev
```

### Features
- **Localized Experience**: Ships with English and Mandarin support out of the box using `next-intl`, including locale-aware routing and content bundles.
- **Motion-Driven Storytelling**: Framer Motion animations and confetti effects deliver an energetic hero and smooth section reveals across the page.
- **Composable UI Library**: Shared layout primitives such as headers, footers, and motion wrappers keep the design cohesive while enabling rapid iteration.
- Each **toolkit card** links to its example. The viewer shows the install command for the selected Python or TypeScript package, copies its snippet, and links to the corresponding release on PyPI or npm.
- On capable devices, **Browser demo** opens an editable VibeChecks statement, a VibeGen antonym, or a VibeRetry simulation with a temporary or permanent read failure. **Remix this line** at the philosophy quote asks VibeGen for a fresh version in the current language. Visitors can restore the original at any time after generation.
- **Tested Reliability**: Vitest and Testing Library suites cover routing, layout, and component behavior to keep the marketing surface stable.

### Getting Started
1. Clone the repository:
   ```bash
   git clone https://github.com/vibe-engineers/landing-page.git
   cd landing-page
   ```
2. Install the locked dependencies and run the development server at `http://localhost:9002`:
   ```bash
   npm ci
   npm run dev
   ```
3. Run the release checks:
   ```bash
   npm run lint
   npm run typecheck
   npm test -- --run
   npm run build
   ```
4. Run `npm start` to preview the exported `build/` directory at `http://localhost:8080`. The root opens the English site. Both `/en` and `/zh` have their own home, team, privacy and terms pages, with localized sharing previews and reciprocal language links. The preview mirrors the public site's homepage fallback for unknown page URLs. The export also includes `robots.txt`, `sitemap.xml`, the font and license notices.

The browser demos use the published TypeScript packages and a shared WebLLM worker. Serve the site over HTTPS or localhost. The page checks for Cache Storage and a hardware WebGPU adapter with `shader-f16` and the compute and buffer limits the model needs. When the browser reports them, the page also checks for at least 8 GiB of memory, four logical processors, and 1 GiB of available origin storage for a new download. A complete set of cached weights can be reused with less free space. The browser’s GPU limits describe individual allocations. They do not expose total available GPU memory.

The first explicit run may fetch about 900 MB from Hugging Face and GitHub. All four actions reuse the quantized Qwen2.5 1.5B Instruct model. Inputs and results stay in the tab. The model can misjudge a statement or retry decision, and the page displays the outcome of the actual run. Stop cancels the worker, and leaving the page or five idle minutes releases it. The browser may keep the downloaded files in its cache. [WebLLM](https://github.com/mlc-ai/web-llm) · [Model files](https://huggingface.co/mlc-ai/Qwen2.5-1.5B-Instruct-q4f16_1-MLC/tree/main)

Pull requests and pushes to `development` run the release checks and build the static pages. A successful build on `main` deploys to the public site using rsync over SSH. The VPS needs rsync and the workflow's SSH account must be able to write to `/var/www/deployments/vibe-engineers/$PROJECT_NAME/`. Set the repository variable `PROJECT_NAME` and secrets `DEPLOYMENT_SERVER`, `DEPLOYMENT_SSH_USER`, `DEPLOYMENT_SSH_KEY`, and `DEPLOYMENT_KNOWN_HOSTS`. The last secret contains the server's independently verified OpenSSH known-hosts entry for `DEPLOYMENT_SERVER`.

With the Nginx document root set to the deployment directory, the following rules serve exported files first. An unknown page URL displays the Chinese homepage under `/zh/` and the English homepage everywhere else. It returns HTTP 200 and keeps the address the visitor entered.

```nginx
rewrite ^(/.+)/$ $1 last;

location = / {
    try_files /index.html =404;
}
location ~ ^/(?:_next/static|images)/ {
    try_files $uri =404;
}
location /zh/ {
    try_files $uri $uri.html /zh.html =404;
}
location / {
    try_files $uri $uri.html /en.html =404;
}
```

After deployment, check that `/zh/team` serves the Chinese team page, `/robots.txt` serves plain text, and `/sitemap.xml` serves XML. An unknown URL such as `/zh/missing-page` should display the Chinese homepage. Missing images under `/images/` and bundles under `/_next/static/` should return HTTP 404. [Nginx static file routing](https://nginx.org/en/docs/http/ngx_http_core_module.html#try_files)

### Technologies
Technologies used by the landing page are as below:
##### Done with:

<p align="center">
  <img height="150" width="150" src="https://assets.vercel.com/image/upload/v1662130559/nextjs/Icon_dark_background.png"/>
</p>
<p align="center">
Next.js · React · TypeScript · Tailwind CSS · Framer Motion · Radix UI · next-intl
</p>

##### Project Repository
```
https://github.com/vibe-engineers/landing-page
```

### Team
* [Kong Le-Yi](https://github.com/konglyyy)
* [Tan Jin](https://github.com/tjtanjin)

### Contributing
If you are looking to contribute to the project, please read the issue and pull request templates in [`.github`](./.github) and review the coding standards defined by the component library.

In general, the forking workflow is encouraged and you may open a pull request with clear descriptions on the changes and what they are intended to do (enhancement, bug fixes etc). Alternatively, you may simply raise bugs or suggestions by opening an [**issue**](https://github.com/vibe-engineers/landing-page/issues) or raising it up on [**discord**](https://discord.gg/dBW35GBCPZ).

Note: Templates have been created for pull requests and issues to guide you in the process.

### Others
For any questions regarding the implementation of the project, you may also reach out on [**discord**](https://discord.gg/dBW35GBCPZ).
