const test = require('node:test');
const assert = require('node:assert');
const P = require('../src/prog.js');
const ev = (s, o) => P.evaluate(s, o);
const n = BigInt;

test('bases and prefixes', () => {
  assert.strictEqual(ev('FF', { base: 'hex' }), n(255));
  assert.strictEqual(ev('0xFF + 0b11 + 0o17 + 10'), n(255 + 3 + 15 + 10));
  assert.strictEqual(ev('1010', { base: 'bin' }), n(10));
  assert.throws(() => ev('12', { base: 'bin' }), /not allowed in BIN/);
  assert.strictEqual(ev('0b1', { base: 'hex' }), n(0xB1));
});
test('bit operations and words', () => {
  assert.strictEqual(ev('0xF0 AND 0x3C'), n(0x30));
  assert.strictEqual(ev('0xF0 OR 0x0F'), n(0xFF));
  assert.strictEqual(ev('0xFF XOR 0x0F'), n(0xF0));
  assert.strictEqual(ev('1 << 4 | 1'), n(17));
  assert.strictEqual(ev('NOT 0', { bits: 8, signed: false }), n(255));
  assert.strictEqual(ev('NOT 0', { bits: 8, signed: true }), n(-1));
  assert.strictEqual(ev('0x81 ROL 1', { bits: 8, signed: false }), n(0x03));
  assert.strictEqual(ev('0x81 ROR 1', { bits: 8, signed: false }), n(0xC0));
  assert.strictEqual(ev('17 MOD 5'), n(2));
});
test('word size wrap and two\'s complement', () => {
  assert.strictEqual(ev('127 + 1', { bits: 8 }), n(-128));
  assert.strictEqual(ev('255 + 1', { bits: 8, signed: false }), n(0));
  assert.strictEqual(ev('-1 >> 1', { bits: 8 }), n(-1));
  assert.strictEqual(ev('-1 >>> 1', { bits: 8 }), n(127));
  assert.strictEqual(ev('-7 / 2'), n(-3));
  assert.strictEqual(ev('0xFFFFFFFFFFFFFFFF', { bits: 64, signed: false }), n('18446744073709551615'));
  assert.throws(() => ev('1/0'), /Div by 0/);
});
test('formats', () => {
  const f = P.formats(n(-1), 8, true);
  assert.strictEqual(f.hex, 'FF'); assert.strictEqual(f.dec, '-1'); assert.strictEqual(f.udec, '255');
  assert.strictEqual(f.bin, '1111 1111'); assert.strictEqual(f.oct, '377'); assert.strictEqual(f.ones, 8);
  assert.strictEqual(P.formats(n(0x1234), 16, false).bin, '0001 0010 0011 0100');
  assert.strictEqual(P.toBase(n(-1), 'hex', 16, true), 'FFFF');
});
