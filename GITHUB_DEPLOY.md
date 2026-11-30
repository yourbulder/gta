# Publish TWIN CITY on GitHub

1. Upload the contents of this folder to the root of a new GitHub repository on `main`.
2. In GitHub: Settings → Pages → Source → **GitHub Actions**.
3. In Render: New → Blueprint → connect the same repository → create the `twin-city-online-server` service from `render.yaml`.
4. Copy the Render HTTPS service URL.
5. Edit `client/public/config.js` and set `window.TWIN_CITY_SERVER_URL` to that URL (no trailing slash, no `/health`).
6. Commit the change. GitHub Actions publishes the connected multiplayer website.
7. Open the GitHub Pages URL and click **ENTER THE CITY**. Friends use that same URL.

**Important:** GitHub Pages cannot run the multiplayer server. The Render server is required. Once configured, players do not need local tools or a local server.
