import express from 'express';
import { pathToFileURL } from 'node:url';
import { createServer as createViteServer } from 'vite';
import { getEventBySlug } from './events.js';
import { createPurchase } from './purchases.js';

const port = Number.parseInt(process.env.PORT ?? '5050', 10);

export function createApp() {
  const app = express();
  app.use(express.json({ limit: '32kb' }));

  app.get('/api/events/:slug', (req, res) => {
    res.json(getEventBySlug(req.params.slug));
  });

  app.post('/api/purchases', (req, res) => {
    const body = req.body;
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      throw {
        statusCode: 400,
        code: 'VALIDATION_ERROR',
        message: 'Please correct the highlighted fields.',
        fields: { body: 'Send a JSON purchase request.' },
      };
    }

    const purchase = createPurchase({
      eventSlug: body.eventSlug,
      packageId: body.packageId,
      participant: body.participant,
      payment: body.payment,
    });

    res.status(201).json(purchase);
  });

  app.use((error, _req, res, _next) => {
    if (error?.type === 'entity.parse.failed') {
      res.status(400).json({
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Request body must be valid JSON.',
        },
      });
      return;
    }

    const statusCode = error?.statusCode ?? 500;
    if (statusCode >= 500) {
      console.error(error);
    }

    res.status(statusCode).json({
      error: {
        code: error?.code ?? 'SERVER_ERROR',
        message: statusCode >= 500 ? 'Something went wrong.' : error.message,
        ...(error?.fields ? { fields: error.fields } : {}),
      },
    });
  });

  return app;
}

export const app = createApp();

async function start() {
  const vite = await createViteServer({
    server: { middlewareMode: true },
    appType: 'spa',
  });
  app.use(vite.middlewares);
  app.listen(port, () => {
    console.log(`Listening on http://localhost:${port}`);
  });
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  start();
}
