/** M33 gateways against fake provider servers: the right calls go out, and only a server-confirmed payment counts. */
import { strict as assert } from 'node:assert';
import { constants, createVerify, generateKeyPairSync, privateDecrypt, publicEncrypt } from 'node:crypto';
import { test } from 'node:test';
import { bkash, nagad, sslcommerz } from './payments';

type Call = { url: string; init?: RequestInit };
function fake(handler: (c: Call) => unknown) {
  const calls: Call[] = [];
  (globalThis as any).fetch = async (url: string, init?: RequestInit) => { const c = { url: String(url), init }; calls.push(c); const body = handler(c); return new Response(JSON.stringify(body), { status: 200 }); };
  return calls;
}
const pay = { id: 'pay_1', amount: 299, currency: 'BDT', externalId: null as string | null, trxId: null as string | null };
const buyer = { name: 'Rafi', email: 'r@x.bd', phone: '01711000000' };

test('bKash: sandbox host, token then create; execute must say Completed for our invoice', async () => {
  const calls = fake((c) => {
    if (c.url.endsWith('/token/grant')) return { id_token: 'tok' };
    if (c.url.endsWith('/checkout/create')) return { paymentID: 'BK1', bkashURL: 'https://sandbox.bka.sh/pay/BK1', statusCode: '0000' };
    if (c.url.endsWith('/checkout/execute')) return { transactionStatus: 'Completed', trxID: 'TRX9', amount: '299.00', merchantInvoiceNumber: 'pay_1' };
    return {};
  });
  const ctx = { mode: 'SANDBOX', values: { appKey: 'k', appSecret: 's', username: 'u', password: 'p' } };
  const r = await bkash.create(pay, 'https://api/cb', buyer, ctx);
  assert.equal(r.externalId, 'BK1');
  assert.ok(calls[0].url.startsWith('https://tokenized.sandbox.bka.sh/'));
  const sent = JSON.parse(String(calls[1].init?.body));
  assert.equal(sent.mode, '0011'); assert.equal(sent.amount, '299'); assert.equal(sent.merchantInvoiceNumber, 'pay_1');
  assert.equal((calls[1].init?.headers as any).authorization, 'tok');
  const v = await bkash.verify({ ...pay, externalId: 'BK1' }, { paymentID: 'BK1', status: 'success' }, ctx);
  assert.deepEqual([v.status, v.trxId, v.amount], ['PAID', 'TRX9', 299]);
  assert.equal((await bkash.verify({ ...pay, externalId: 'BK1' }, { paymentID: 'BK1', status: 'cancel' }, ctx)).status, 'CANCELED');
  assert.equal((await bkash.verify({ ...pay, externalId: 'BK1' }, { paymentID: 'OTHER', status: 'success' }, ctx)).status, 'FAILED');
});

test('bKash: a browser saying success is not enough', async () => {
  fake((c) => (c.url.endsWith('/execute') || c.url.endsWith('/status') ? { transactionStatus: 'Failed', statusMessage: 'Insufficient balance' } : { id_token: 't2' }));
  const v = await bkash.verify({ ...pay, externalId: 'BK2' }, { paymentID: 'BK2', status: 'success' }, { mode: 'SANDBOX', values: { appKey: 'k2', appSecret: 's', username: 'u', password: 'p' } });
  assert.equal(v.status, 'FAILED');
});

test('SSLCommerz: validation must match our transaction id', async () => {
  fake((c) => (c.url.includes('gwprocess') ? { status: 'SUCCESS', GatewayPageURL: 'https://sandbox.sslcommerz.com/x', sessionkey: 'S1' } : { status: 'VALID', tran_id: c.url.includes('val_id=GOOD') ? 'pay_1' : 'pay_X', amount: '299.00', currency_type: 'BDT', currency_amount: '299.00', bank_tran_id: 'B77' }));
  const ctx = { mode: 'SANDBOX', values: { storeId: 'st', storePassword: 'pw' } };
  assert.equal((await sslcommerz.create(pay, 'https://api/cb', buyer, ctx)).url, 'https://sandbox.sslcommerz.com/x');
  assert.equal((await sslcommerz.verify(pay, { r: 'success', val_id: 'GOOD' }, ctx)).status, 'PAID');
  assert.equal((await sslcommerz.verify(pay, { r: 'success', val_id: 'BAD' }, ctx)).status, 'FAILED');
  assert.equal((await sslcommerz.verify(pay, { r: 'cancel' }, ctx)).status, 'CANCELED');
});

test('Nagad: encrypts for Nagad, signs with our key, reads the challenge back', async () => {
  const merchant = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const ng = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const ctx = { mode: 'SANDBOX', values: {
    merchantId: 'M1', merchantNumber: '017', merchantPrivateKey: merchant.privateKey.export({ type: 'pkcs8', format: 'pem' }).toString(),
    nagadPublicKey: ng.publicKey.export({ type: 'spki', format: 'pem' }).toString().replace(/-----[^-]+-----|\n/g, ''),
  } };
  const merchantPub = merchant.publicKey.export({ type: 'spki', format: 'pem' }).toString();
  const opened: any[] = [];
  fake((c) => {
    const body = c.init?.body ? JSON.parse(String(c.init.body)) : {};
    if (body.sensitiveData) {
      const plain = privateDecrypt({ key: ng.privateKey, padding: constants.RSA_PKCS1_PADDING }, Buffer.from(body.sensitiveData, 'base64')).toString();
      assert.ok(createVerify('sha256').update(plain).verify(merchantPub, body.signature, 'base64'));
      opened.push(JSON.parse(plain));
    }
    if (c.url.includes('/initialize/M1/pay_1')) return { sensitiveData: publicEncrypt({ key: merchant.publicKey, padding: constants.RSA_PKCS1_PADDING }, Buffer.from(JSON.stringify({ paymentReferenceId: 'REF1', challenge: 'CH' }))).toString('base64'), signature: 'x' };
    if (c.url.includes('/complete/REF1')) return { status: 'Success', callBackUrl: 'https://sandbox.mynagad.com/pay/REF1' };
    if (c.url.includes('/verify/payment/REF1')) return { status: 'Success', orderId: 'pay_1', amount: '299', issuerPaymentRefNo: 'NG55' };
    return {};
  });
  const r = await nagad.create(pay, 'https://api/cb', buyer, ctx);
  assert.equal(r.url, 'https://sandbox.mynagad.com/pay/REF1');
  assert.equal(opened[0].orderId, 'pay_1');
  assert.deepEqual([opened[1].challenge, opened[1].amount, opened[1].currencyCode], ['CH', '299', '050']);
  const v = await nagad.verify({ ...pay, externalId: 'REF1' }, { payment_ref_id: 'REF1', status: 'Success' }, ctx);
  assert.deepEqual([v.status, v.trxId], ['PAID', 'NG55']);
  assert.equal((await nagad.verify({ ...pay, externalId: 'REF1' }, { status: 'Aborted' }, ctx)).status, 'CANCELED');
});
