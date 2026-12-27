import { describe, expect, it } from 'vitest';
// Implémentation indépendante (utilisée par la bibliothèque web-push) pour vérifier notre chiffrement.
import ece from 'http_ece';
import { createECDH, randomBytes, createVerify, createPublicKey } from 'node:crypto';
import { b64urlDecode, b64urlEncode, encryptPayload, generateVapidKeys, sendPush, vapidAuthorization } from '@/services/push/webpush';

describe('Web Push (RFC 8291 / 8292)', () => {
  it('le message chiffré est déchiffrable par le navigateur (aes128gcm)', async () => {
    const ua = createECDH('prime256v1');
    ua.generateKeys();
    const auth = randomBytes(16);
    const target = { endpoint: 'https://push.example.com/x', p256dh: b64urlEncode(ua.getPublicKey()), auth: b64urlEncode(auth) };
    const body = await encryptPayload(target, new TextEncoder().encode('{"title":"Nouvelle réservation"}'));
    const plain = ece.decrypt(Buffer.from(body), { version: 'aes128gcm', privateKey: ua, authSecret: auth });
    expect(plain.toString('utf8')).toBe('{"title":"Nouvelle réservation"}');
  });

  it('en-tête VAPID : JWT ES256 valide pour l’origine du service push', async () => {
    const keys = await generateVapidKeys();
    const header = await vapidAuthorization('https://fcm.googleapis.com/fcm/send/abc', keys.publicKey, keys.privateKey, 'mailto:a@b.c');
    const m = /^vapid t=([^.]+)\.([^.]+)\.([^,]+), k=(.+)$/.exec(header)!;
    expect(m[4]).toBe(keys.publicKey);
    const claims = JSON.parse(Buffer.from(m[2], 'base64url').toString());
    expect(claims.aud).toBe('https://fcm.googleapis.com');
    expect(claims.sub).toBe('mailto:a@b.c');
    const pub = b64urlDecode(keys.publicKey);
    const key = createPublicKey({ key: { kty: 'EC', crv: 'P-256', x: b64urlEncode(pub.slice(1, 33)), y: b64urlEncode(pub.slice(33)) }, format: 'jwk' });
    const ok = createVerify('SHA256').update(`${m[1]}.${m[2]}`).verify({ key, dsaEncoding: 'ieee-p1363' }, Buffer.from(m[3], 'base64url'));
    expect(ok).toBe(true);
  });

  it('envoie avec les bons en-têtes et refuse un endpoint non HTTPS', async () => {
    const ua = createECDH('prime256v1'); ua.generateKeys();
    const keys = await generateVapidKeys();
    const target = { endpoint: 'https://push.example.com/abc', p256dh: b64urlEncode(ua.getPublicKey()), auth: b64urlEncode(randomBytes(16)) };
    let seen: RequestInit | undefined;
    const status = await sendPush(target, { title: 't' }, { ...keys, subject: 'mailto:a@b.c' }, (async (_u: unknown, init?: RequestInit) => { seen = init; return new Response(null, { status: 201 }); }) as typeof fetch);
    expect(status).toBe(201);
    expect((seen!.headers as Record<string, string>)['Content-Encoding']).toBe('aes128gcm');
    await expect(sendPush({ ...target, endpoint: 'http://evil' }, {}, { ...keys, subject: 'x' })).rejects.toThrow();
  });
});
