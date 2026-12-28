const test = require('node:test');
const assert = require('node:assert');
const C = require('../src/codes.js');

test('colour bands: 4k7 5 % = yellow violet red gold', () => {
  assert.deepStrictEqual(C.encodeBands(4700, 4).bands, ['yellow', 'violet', 'red', 'gold']);
  assert.deepStrictEqual(C.decodeBands(['yellow', 'violet', 'red', 'gold']), { value: 4700, tol: 5, ppm: null });
});
test('colour bands: 5 and 6 bands, small values', () => {
  assert.deepStrictEqual(C.encodeBands(10e3, 5).bands, ['brown', 'black', 'black', 'red', 'brown']);
  assert.deepStrictEqual(C.encodeBands(4.99e3, 6, 1, 50).bands, ['yellow', 'white', 'white', 'brown', 'brown', 'red']);
  assert.deepStrictEqual(C.encodeBands(0.47, 4).bands, ['yellow', 'violet', 'silver', 'gold']);
  assert.strictEqual(C.decodeBands(['brown', 'black', 'gold', 'gold']).value, 1);
  const r = C.encodeBands(4990, 4); assert.strictEqual(r.value, 5000); assert.strictEqual(r.exact, false);
  assert.throws(() => C.decodeBands(['gold', 'violet', 'red', 'gold']), /not a digit/);
});
test('SMD codes decode', () => {
  const v = c => C.decodeSmd(c).value;
  assert.strictEqual(v('103'), 10e3); assert.strictEqual(v('472'), 4700); assert.strictEqual(v('4R7'), 4.7); assert.strictEqual(v('R47'), 0.47);
  assert.strictEqual(v('1002'), 10e3); assert.strictEqual(v('4991'), 4990); assert.strictEqual(v('01C'), 10e3); assert.strictEqual(v('68X'), 49.9);
  assert.strictEqual(v('000'), 0); assert.throws(() => C.decodeSmd('ABC'), /Not a resistor code/);
});
test('SMD codes encode', () => {
  const codes = v => C.encodeSmd(v).map(x => x.code);
  assert.deepStrictEqual(codes(10e3), ['103', '1002', '01C']);
  assert.deepStrictEqual(codes(4.7), ['4R7', '4R70']);
  assert.deepStrictEqual(codes(4990), ['502', '4991', '68B']);
  assert.strictEqual(C.encodeSmd(4990)[0].exact, false);
});
test('capacitor codes', () => {
  const v = c => C.decodeCap(c).value;
  assert.strictEqual(v('104'), 100e-9);
  assert.strictEqual(C.decodeCap('104K').tol, '±10 %'); assert.strictEqual(v('4R7'), 4.7e-12); assert.strictEqual(v('4n7'), 4.7e-9);
  assert.strictEqual(v('22'), 22e-12); assert.strictEqual(v('109'), 1e-12);
  assert.strictEqual(C.encodeCap(100e-9).code, '104'); assert.strictEqual(C.encodeCap(4.7e-12).code, '4R7'); assert.strictEqual(C.encodeCap(22e-12).code, '220');
});

test('capacitor: F after a prefix is farad, not the 1 % letter; 9.96 pF rounds to code 100', () => {
  assert.strictEqual(C.decodeCap('100nF').tol, null); assert.strictEqual(C.decodeCap('4.7uF').tol, null);
  assert.strictEqual(C.decodeCap('104F').tol, '±1 %'); assert.strictEqual(C.decodeCap('22pJ').tol, '±5 %');
  assert.strictEqual(C.encodeCap(9.96e-12).code, '100');
});
