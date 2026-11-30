# TWIN CITY: Online — GitHub-ready multiplayer build

**This repository is designed to publish the browser game on GitHub Pages.** The browser client is built and deployed by GitHub Actions. The real-time multiplayer server runs separately because GitHub Pages only serves static files and cannot host a persistent Node.js/WebSocket process.

The normal player experience after setup is simple: open the GitHub Pages URL, enter a name, click **ENTER THE CITY**, and join the public city. Friends open the same URL and join the same public instance automatically (up to 8 players per city instance).

> **Scope:** This is an early playable prototype, not a GTA-scale game. It includes a compact procedural city, third-person movement, public multiplayer, vehicles, basic jobs, chat and a wanted timer. It does not yet use premium photorealistic character/vehicle models or persistent player accounts.

## What is included

- Three.js browser game with a procedural downtown district.
- Third-person player movement and camera.
- Public Colyseus matchmaking, with up to 8 players per city instance.
- Server-side movement and vehicle simulation.
- Five vehicle types: sedan, sports coupe, SUV, pickup and motorcycle.
- Enter/exit vehicles and arcade-style driving.
- Three starter jobs: City Delivery, Street Race and Police Escape.
- Wanted timer, cash rewards, city chat, player count and minimap.
- GitHub Actions workflow that builds and publishes the client to GitHub Pages.
- Render Blueprint (`render.yaml`) for the multiplayer WebSocket server.
- Runtime server URL configuration in `client/public/config.js` (no GitHub Actions variable required).

## Deployment overview — read this first

There are two parts, deployed from the same GitHub repository:

| Part | Host | Why |
|---|---|---|
| Game website | GitHub Pages | Serves the static 3D browser client |
| Multiplayer server | Render or another Node.js host | Runs Colyseus rooms and WebSocket connections |

**GitHub Pages alone cannot provide multiplayer server processing.** Do not expect the game to become multiplayer by uploading only static files. Complete the one-time backend setup below, then players only need the website's Play button.

## Step 1 — Upload this project to GitHub

1. Download and extract the project ZIP.
2. Create a new, empty repository on GitHub. Use the `main` branch. Do not initialize it with a README, license or `.gitignore` because those files are already included.
3. Upload/push the **contents** of the extracted `twin-city-online` folder to the repository root. Do not upload the ZIP itself and do not put the whole project inside an extra nested folder.
4. Confirm that the repository root contains `client/`, `server/`, `.github/`, `package.json` and `render.yaml`.

You can use GitHub Desktop, Git, or the included `PUSH_TO_GITHUB.bat` on Windows. The BAT file asks for the empty GitHub repository URL and pushes the project. It does not run the game locally.

## Step 2 — Publish the game website on GitHub Pages

1. In the GitHub repository, open **Settings → Pages**.
2. Under **Build and deployment → Source**, choose **GitHub Actions**.
3. Open the **Actions** tab. The workflow named **Build and deploy TWIN CITY to GitHub Pages** starts after the push to `main`.
4. Wait for the workflow to finish successfully. GitHub displays the Pages URL in the workflow's deploy job and in Settings → Pages.

The published website will load, but multiplayer will remain disconnected until Step 3 and Step 4 are completed. That is expected.

## Step 3 — Deploy the multiplayer server

1. Create/sign in to a Render account.
2. Choose **New → Blueprint** and connect the GitHub repository you uploaded in Step 1.
3. Render detects `render.yaml` and offers to create `twin-city-online-server`.
4. Create the service and wait for deployment to finish.
5. Copy the service's public HTTPS URL, for example `https://twin-city-online-server.onrender.com`.
6. Test the URL by opening `<YOUR-SERVER-URL>/health`. It should return JSON containing `"ok":true`.

The same repository contains both client and server. Render uses the root `package.json` workspace and starts the Node.js service with `npm run start:server`.

### Free hosting caveat

Render's free web services may sleep after a period without inbound traffic and can take time to wake. The first player to join after inactivity may experience a delay. Free hosting is for testing; it is not a guarantee of always-on production availability. For a serious public launch, use a paid always-on Node.js host.

## Step 4 — Connect the GitHub Pages game to the server

This is the one URL you must configure after Render has created the server:

1. In the GitHub repository, open `client/public/config.js`.
2. Replace the empty string with your Render HTTPS URL, keeping the quotes. Example:

   ```js
   window.TWIN_CITY_SERVER_URL = "https://twin-city-online-server.onrender.com";
   ```

   Do not add `/health` and do not add a trailing slash.
3. Commit the change to the `main` branch.
4. GitHub Actions automatically rebuilds and republishes the site.
5. Open the GitHub Pages URL and click **ENTER THE CITY**.

Friends can now open the same Pages URL and join the public city. No one needs to run `RUN_LOCAL.bat`, install Node.js, or start a local server to play the published game.

## Player controls

| Input | Action |
|---|---|
| W / A / S / D | Walk or drive |
| Shift | Sprint on foot |
| Space | Jump on foot / brake in a vehicle |
| F | Enter nearest free vehicle / exit current vehicle |
| E | Interaction hint |
| H | Raise wanted level (prototype trigger) |
| 1 / 2 / 3 | Start Delivery / Race / Police Escape |
| Mouse | Rotate third-person camera |
| Enter | Open chat; Enter again to send |
| Esc | Pause / release mouse |

Click inside the 3D scene to capture the mouse. Press Escape to release it.

## Optional: run on your own computer

Local development is optional and is **not** required for the GitHub-hosted game. If you want to test the source before publishing, install Node.js 22.12+ and run `RUN_LOCAL.bat`, or use:

```bash
npm install
npm run dev
```

This starts the Vite client at `http://localhost:5173` and the local Colyseus server at `http://localhost:2567`. In development, the browser automatically uses localhost as the server URL when `client/public/config.js` is left blank.

To build the static client locally:

```bash
npm run build
```

## Technical notes and current limitations

- The server owns player positions, vehicle positions, mission completion, cash rewards and wanted timers. Clients send input intent rather than authoritative coordinates.
- Public instances are capped at 8 players. Matchmaking joins an available `city` room or creates one when current rooms are full.
- Money and jobs are session-only. There are no user accounts, cloud saves or permanent inventories yet.
- Traffic and pedestrians are local ambient effects; they are not synchronized AI actors.
- The current characters and cars are procedural geometry placeholders. Replace them with properly licensed, optimized GLB assets for a more realistic visual quality.
- The map is a compact fixed district with simplified collision checks. This prototype is not hardened against cheating or malicious users.
- Render/free host sleep behavior, server availability, browser GPU capability and network quality affect the experience.

## Main folders

```text
client/                 Three.js browser game and Vite build
  public/config.js       Public multiplayer server URL configuration
  src/city.js            Procedural city environment
  src/entities.js        Procedural player and vehicle models
  src/main.js            Game loop, controls, HUD and multiplayer client
server/                 Colyseus multiplayer server
  src/index.js           HTTP health route and server startup
  src/rooms/CityRoom.js  Shared city state and server-side simulation
.github/workflows/      GitHub Pages build/deploy workflow
render.yaml             Render multiplayer server blueprint
```

## Troubleshooting

**The game says `SERVER URL NOT CONFIGURED`**

- Make sure `client/public/config.js` contains the public HTTPS URL of your multiplayer server.
- Commit/push the change and wait for the GitHub Pages workflow to finish.

**The game says `SERVER UNAVAILABLE`**

- Open `<YOUR-SERVER-URL>/health` and verify it returns `"ok":true`.
- Check that the Render deploy succeeded.
- If using a free service, it may be waking from sleep. Wait for `/health` to respond, then retry.
- Check the browser console for a WebSocket or server error.

**The Pages website shows a 404 or blank page**

- Confirm Pages source is **GitHub Actions**.
- Confirm the workflow succeeded on the `main` branch.
- Confirm the project folders were uploaded into the repository root, not an extra nested directory.

**Two browsers do not see each other**

- Confirm both browsers opened the same GitHub Pages URL.
- Confirm both clients are configured with the same server URL.
- Confirm the server health endpoint is available and check browser console errors.

## License

The project source code is provided for your use. Review third-party dependency licenses and the terms of any external 3D models, sounds or textures before distributing a public game. Do not add copyrighted GTA/Rockstar assets.
