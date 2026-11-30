import express from 'express';
import { createServer } from 'node:http';
import { Server } from 'colyseus';
import { WebSocketTransport } from '@colyseus/ws-transport';
import { CityRoom } from './rooms/CityRoom.js';

const app = express();
app.disable('x-powered-by');
app.get('/', (_req, res) => res.status(200).json({ name: 'TWIN CITY: Online', status: 'ready', mode: 'public-city', maxPlayersPerCity: 8 }));
app.get('/health', (_req, res) => res.status(200).json({ ok: true, service: 'twin-city-server', timestamp: new Date().toISOString() }));

const httpServer = createServer(app);
const port = Number(process.env.PORT || 2567);
const gameServer = new Server({
  transport: new WebSocketTransport({
    server: httpServer,
    pingInterval: 10000,
    pingMaxRetries: 5,
    maxPayload: 8192
  })
});

gameServer.define('city', CityRoom);

try {
  await gameServer.listen(port);
  console.log(`TWIN CITY server listening on ${port}`);
} catch (error) {
  console.error('Failed to start TWIN CITY server:', error);
  process.exit(1);
}

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, async () => {
    console.log(`Received ${signal}; shutting down.`);
    await gameServer.gracefullyShutdown(false);
    process.exit(0);
  });
}
