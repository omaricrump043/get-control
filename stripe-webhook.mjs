import { createHmac, timingSafeEqual } from 'node:crypto';

const maxPayload = 256 * 1024;

export async function readStripeEvent(req, secret, now = Date.now()) {
    const header = req.headers['stripe-signature'];
    if (typeof header !== 'string' || !secret) return null;
    const parts = header.split(',').map(part => part.trim().split('=',2));
    const timestamps = parts.filter(([key]) => key === 't');
    const timestamp = timestamps[0]?.[1];
    if (timestamps.length !== 1 || !/^\d{1,12}$/.test(timestamp || '') ||
        Math.abs(now / 1000 - Number(timestamp)) > 300) return null;
    const signatures = parts.filter(([key,value]) => key === 'v1' && /^[a-f0-9]{64}$/i.test(value || ''));
    if (!signatures.length) return null;

    const hmac = createHmac('sha256', secret).update(timestamp + '.');
    const chunks = [];
    let length = 0;
    for await (const chunk of req) {
        length += chunk.length;
        if (length > maxPayload) return null;
        chunks.push(chunk);
        hmac.update(chunk);
    }
    const expected = hmac.digest();
    if (!signatures.some(([,signature]) => timingSafeEqual(expected,Buffer.from(signature,'hex')))) return null;
    try { return JSON.parse(Buffer.concat(chunks).toString('utf8')); }
    catch { return null; }
}
