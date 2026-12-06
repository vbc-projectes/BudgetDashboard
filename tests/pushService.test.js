jest.mock('../src/config/vapid', () => ({ webpush: { sendNotification: jest.fn() } }));
const { webpush } = require('../src/config/vapid');
const { sendToSubscriptions } = require('../src/services/pushService');

const sub = (e) => ({ endpoint: e, p256dh: 'k', auth: 'a' });
const err = (statusCode) => Object.assign(new Error('fallo ' + statusCode), { statusCode });

test('cuenta envíos y fallos y avisa de las suscripciones caducadas', async () => {
    webpush.sendNotification
        .mockResolvedValueOnce()
        .mockRejectedValueOnce(err(410))
        .mockRejectedValueOnce(err(500));
    const onGone = jest.fn().mockResolvedValue();
    const r = await sendToSubscriptions([sub('a'), sub('b'), sub('c')], '{}', { onGone });
    expect(r.enviadas).toBe(1);
    expect(r.fallidas).toBe(2);
    expect(r.errores).toHaveLength(2);
    expect(onGone).toHaveBeenCalledTimes(1);
    expect(onGone).toHaveBeenCalledWith('b');
    expect(webpush.sendNotification).toHaveBeenCalledWith({ endpoint: 'a', keys: { p256dh: 'k', auth: 'a' } }, '{}');
});
