import express from 'express';
import { pathToFileURL } from 'node:url';
import { createServer as createViteServer } from 'vite';
import { getEventBySlug } from './events.js';
import {
  createBooking,
  getBookingByOrganizerToken,
  getShareByPayToken,
  payShare,
} from './bookings.js';

const port = Number.parseInt(process.env.PORT ?? '5050', 10);

export function createApp() {
  const app = express();
  app.use(express.json({ limit: '32kb' }));

  app.get('/api/events/:slug', (req, res) => {
    res.json(getEventBySlug(req.params.slug));
  });

  function requireObjectBody(body) {
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      throw {
        statusCode: 400,
        code: 'VALIDATION_ERROR',
        message: 'Please correct the highlighted fields.',
        fields: { body: 'Send a JSON request body.' },
      };
    }
    return body;
  }

  app.post('/api/bookings', (req, res) => {
    const body = requireObjectBody(req.body);
    const booking = createBooking({
      eventSlug: body.eventSlug,
      packageId: body.packageId,
      participants: body.participants,
      shares: body.shares,
      payment: body.payment,
    });

    res.status(201).json(booking);
  });

  app.get('/api/bookings/:organizerToken', (req, res) => {
    res.json(getBookingByOrganizerToken(req.params.organizerToken));
  });

  app.get('/api/pay/:payToken', (req, res) => {
    res.json(getShareByPayToken(req.params.payToken));
  });

  app.post('/api/pay/:payToken', (req, res) => {
    const body = requireObjectBody(req.body);
    res.json(payShare({ payToken: req.params.payToken, payment: body.payment }));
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
