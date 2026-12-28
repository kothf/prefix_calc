const test = require('node:test');
const assert = require('node:assert');
const X = require('../src/complex.js');
const close = (a, b, rel = 1e-9) => assert.ok(Math.abs(a - b) <= Math.max(Math.abs(b), 1e-30) * rel, `${a} != ${b}`);
const zc = (z, re, im) => { close(z.re, re); close(z.im, im); };

test('arithmetic with j and prefixes', () => {
  zc(X.evaluate('(3 + j4) × (1 − j2)'), 11, -2);
  zc(X.evaluate('(1 + j) / (1 − j)'), 0, 1);
  zc(X.evaluate('j^2'), -1, 0);
  zc(X.evaluate('4k7 + j10k'), 4700, 10000);
  zc(X.evaluate('2j5'.replace('j5', ' + j5')), 2, 5);
  close(X.abs(X.evaluate('3 + 4j')), 5);
});
test('polar entry and parallel', () => {
  const z = X.evaluate('10∠90'); close(z.re + 1, 1); close(z.im, 10);
  zc(X.evaluate('10 || 10'), 5, 0);
  zc(X.evaluate('(10 + j10) || (10 − j10)'), 10, 0);
  zc(X.evaluate('√(-4)'), 0, 2);
});
test('ω from the frequency', () => {
  const z = X.evaluate('1/(jω × 1µ)', { f: 1e3 }); zc(z, 0, -1 / (2 * Math.PI * 1e3 * 1e-6));
  assert.throws(() => X.evaluate('jω'), /frequency/);
});
test('formatting', () => {
  assert.strictEqual(X.rect(X.C(4700, -1000)), '4.7k − j1k');
  assert.strictEqual(X.rect(X.C(0, 2)), 'j2');
  assert.strictEqual(X.polarText(X.C(0, 10)), '10∠90°');
});
test('series and parallel RLC', () => {
  const f0 = 1 / (2 * Math.PI * Math.sqrt(1e-3 * 1e-6));
  const s = X.rlc(f0, 10, 1e-3, 1e-6, 'series'); close(s.z.re, 10); assert.ok(Math.abs(s.z.im) < 1e-9); close(s.q, Math.sqrt(1e3) / 10);
  const p = X.rlc(f0, 1e3, 1e-3, 1e-6, 'parallel'); close(p.z.re, 1e3, 1e-9);
  const rc = X.rlc(1e3, 1e3, null, 1e-6, 'series'); close(rc.phase, -Math.atan(1 / (2 * Math.PI)) / Math.PI * 180);
  const eq = X.equivalent(X.C(10, -159.15494309189535), 1e3); close(eq.c, 1e-6, 1e-9);
});

test('a prefix may stand right before j or ω', () => {
  zc(X.evaluate('10kj'), 0, 10e3);
  zc(X.evaluate('2kω', { f: 1 }), 4e3 * Math.PI, 0);
});
