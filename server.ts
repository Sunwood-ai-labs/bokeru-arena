import 'dotenv/config';
import express from 'express';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import { ArenaBridgeController } from './server/arenaBridge';
import { formatGeminiError } from './server/geminiClient';
import { generateAiComedyTopic } from './server/topicGenerator';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT) || 3000;

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '15mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, hasApiKey: Boolean(process.env.GEMINI_API_KEY) });
  });

  app.post('/api/topics/generate', async (_req, res) => {
    try {
      const topic = await generateAiComedyTopic();
      res.json(topic);
    } catch (err) {
      res.status(500).json({ error: formatGeminiError(err) });
    }
  });

  const server = http.createServer(app);

  // WebSocket server for 3-seat Gemini Live Arena Bridge
  const wss = new WebSocketServer({ server, path: '/ws/arena' });
  wss.on('connection', (clientWs) => {
    const controller = new ArenaBridgeController(clientWs);

    clientWs.on('message', (data) => {
      void controller.handleClientMessage(data.toString());
    });

    clientWs.on('close', () => {
      controller.stop('socket_closed');
    });

    clientWs.on('error', () => {
      controller.stop('socket_error');
    });
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`BOKERU ARENA server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start BOKERU ARENA server:', err);
  process.exit(1);
});
