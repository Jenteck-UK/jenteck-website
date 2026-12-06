export default async (req, context) => {
  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'Method Not Allowed' }), {
      status: 405,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  try {
    const body = await req.json();
    const { messages } = body || {};

    if (!messages || !Array.isArray(messages) || messages.length === 0) {
      return new Response(JSON.stringify({ error: 'Messages array is required' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    const validMessages = messages.filter(
      (message) =>
        message &&
        ['system', 'user', 'assistant'].includes(message.role) &&
        typeof message.content === 'string' &&
        message.content.trim(),
    );

    if (validMessages.length === 0) {
      return new Response(JSON.stringify({ error: 'At least one valid message is required' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    const gatewayBaseUrl = process.env.NETLIFY_AI_GATEWAY_URL || process.env.NETLIFY_AI_GATEWAY_BASE_URL;
    const gatewayKey = process.env.NETLIFY_AI_GATEWAY_KEY;

    if (!gatewayBaseUrl || !gatewayKey) {
      return new Response(JSON.stringify({
        error: 'Free AI is not configured. Enable Netlify AI Gateway to continue.',
      }), {
        status: 503,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    const requestUrl = `${gatewayBaseUrl.replace(/\/$/, '')}/chat/completions`;
    const requestHeaders = {
      Authorization: `Bearer ${gatewayKey}`,
      'Content-Type': 'application/json',
    };
    const requestBody = {
      model: 'openai/gpt-oss-20b',
      messages: validMessages,
      max_tokens: 1000,
    };

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 45000);

    let response;
    try {
      response = await fetch(requestUrl, {
        method: 'POST',
        headers: requestHeaders,
        body: JSON.stringify(requestBody),
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timeout);
    }

    if (!response.ok) {
      const errText = await response.text();
      return new Response(JSON.stringify({
        error: `AI service error (${response.status}): ${errText.slice(0, 500)}`,
      }), {
        status: response.status,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    const result = await response.json();
    const reply = result.choices?.[0]?.message?.content?.trim();

    if (!reply) {
      return new Response(JSON.stringify({ error: 'AI service returned an empty response.' }), {
        status: 502,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    return new Response(JSON.stringify({ reply }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  } catch (error) {
    const message = error.name === 'AbortError'
      ? 'The AI service took too long to respond. Please try again.'
      : error.message || 'Internal server error';

    return new Response(JSON.stringify({ error: message }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }
};
