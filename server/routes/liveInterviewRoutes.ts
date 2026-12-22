import { Router } from 'express';
import { requireAuth, type AuthRequest } from '../auth.js';
import { env } from '../env.js';

export const liveInterviewRouter = Router();
liveInterviewRouter.use(requireAuth);

liveInterviewRouter.get('/status', (_req, res) => {
  res.json({
    configured: Boolean(env.openAiApiKey),
    message: env.openAiApiKey
      ? 'OpenAI live interview is configured.'
      : 'OpenAI live interview is not configured. Set OPENAI_API_KEY on the server.',
  });
});

liveInterviewRouter.post('/session', async (req: AuthRequest, res) => {
  if (!env.openAiApiKey) {
    res.status(503).json({
      error: 'OpenAI live interview is not configured. Set OPENAI_API_KEY on the server.',
    });
    return;
  }

  const body = req.body as { instructions?: string; voice?: string };
  const model = env.openAiRealtimeModel;
  const payload = {
    model,
    voice: body.voice === 'coral' || body.voice === 'sage' ? body.voice : 'cedar',
    modalities: ['text', 'audio'],
    instructions:
      body.instructions ||
      'You are a fair professional interview coach. Ask one interview question at a time and wait for the candidate answer.',
  };

  try {
    let response = await fetch('https://api.openai.com/v1/realtime/sessions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${env.openAiApiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });

    if (!response.ok) {
      response = await fetch('https://api.openai.com/v1/realtime/client_secrets', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${env.openAiApiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ session: payload }),
      });
    }

    if (!response.ok) {
      const detail = await response.text();
      res.status(502).json({
        error: 'OpenAI could not start a live interview session.',
        detail: detail.slice(0, 300),
      });
      return;
    }

    const data = await response.json() as {
      client_secret?: { value?: string };
      id?: string;
    };
    const clientSecret = data.client_secret?.value;
    if (!clientSecret) {
      res.status(502).json({ error: 'OpenAI returned an invalid live session credential.' });
      return;
    }

    res.json({ clientSecret, model, sessionId: data.id });
  } catch {
    res.status(502).json({ error: 'Could not contact OpenAI live interview service.' });
  }
});
