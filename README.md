# PQ Bitcoin Fans

A static web page for the [Post-Quantum Bitcoin Directory](https://github.com/optout21/pq-bitcoin-directory), published with GitHub Pages.

The content isn't stored here. It comes from the directory repo's
[`directory.yaml`](https://raw.githubusercontent.com/optout21/pq-bitcoin-directory/refs/heads/main/directory.yaml)
and is rendered to plain HTML **at build time**.

When the page is opened, it also fetches the current `directory.yaml` from GitHub. If that differs from the
built-in data, the content is updated in place. If the fetch fails or the data isn't usable, the built-in content stays.

## Files

- `build.mjs`: fetches the YAML, parses it and writes `dist/index.html` (plus the browser modules, `robots.txt`, `llms.txt` and a copy of `directory.yaml`). It needs Node 18 or later and has no dependencies.
- `render.mjs`: the parser and HTML renderer, shared by the build and the browser.
- `live.mjs`: the update in the browser when the page is opened.
- `template.html`: the page layout and styles, including the light/dark switch (dark by default, saved in the browser), and the saving of collapsed sections. The rendered content goes in at `<!--CONTENT-->`.
- `robots.txt`, `llms.txt`: access rules and a guide for crawlers and AI agents. Everything is allowed, and they are pointed to `directory.yaml`.
- `.github/workflows/pages.yml`: builds and deploys to GitHub Pages.

## Building locally

```sh
node build.mjs                                       # from GitHub (default)
node build.mjs ../pq-bitcoin-directory/directory.yaml  # from a local checkout
python3 -m http.server -d dist 8000                  # preview at http://localhost:8000/
```

The source can also be set with the `DIRECTORY_URL` environment variable.

The page checks the same URL it was built from, so that server must allow cross-origin requests (GitHub does).
Pages built from a local file don't check for updates, so you always preview your local version.

## Deployment

1. In the repo settings, go to **Pages → Build and deployment → Source** and choose **GitHub Actions**.
2. The workflow runs:
   - on every push to `main`,
   - every day (so the page picks up changes to the directory),
   - when started by hand (**Actions → Run workflow**),
   - when it receives a `repository_dispatch` event of type `directory-updated`.

To rebuild right away when the directory changes, add this step to a workflow in `pq-bitcoin-directory`. It needs a token with access to this repo, stored as a secret:

```yaml
- run: |
    curl -fsS -X POST \
      -H "Authorization: Bearer ${{ secrets.FANS_DISPATCH_TOKEN }}" \
      -H "Accept: application/vnd.github+json" \
      https://api.github.com/repos/optout21/pq-bitcoin-fans/dispatches \
      -d '{"event_type":"directory-updated"}'
```
