const test = require('node:test');
const assert = require('node:assert');
const S = require('../src/symbolic.js');
const M = require('../src/mathx.js');
const s = (t) => S.toString(t);

test('derivatives: exact text', () => {
  const cases = {
    'x^2': '2x', '3x^3 - 2x + 1': '9x² − 2', 'sin(x)^2': '2sin(x)·cos(x)', 'cos(2x)': '−2sin(2x)', 'e^x': 'eˣ',
    'ln(x)': '1/x', '1/x': '−1/x²', 'atan(x)': '1/(x² + 1)', 'tan(x)': '1/cos(x)²', '2^x': '2^x·ln(2)', '10k·x': '10000', 'π·x': 'π'
  };
  for (const [f, d] of Object.entries(cases)) assert.strictEqual(s(S.derivative(f)), d, f);
  assert.strictEqual(s(S.derivative('x^3', 2)), '6x');
});

test('derivatives match numeric differences', () => {
  const fs = ['x^x', 'sin(x)/x', 'sqrt(1+x^2)', 'ln(x^2+1)·cos(3x)', 'exp(-x^2)', 'x/(x+1)', 'asin(x/4)', 'tanh(x)·x^3', '1k ∥ x', 'abs(x-1)'];
  for (const f of fs) {
    const d1 = S.derivative(f), g = M.compile(f);
    for (const x of [0.3, 1.7, 2.9]) {
      const n = M.derivative(g, x), v = S.evaluate(d1, x);
      assert.ok(Math.abs(n - v) <= 1e-6 * Math.max(1, Math.abs(n)), `${f} at ${x}: ${v} vs ${n}`);
    }
  }
});

test('antiderivatives: exact text', () => {
  const cases = {
    'x^2': 'x³/3', '3x^3 - 2x + 1': '3x⁴/4 − x² + x', 'sin(x)^2': 'x/2 − sin(2x)/4', 'x·e^x': 'x·eˣ − eˣ',
    'ln(x)': 'x·ln(x) − x', '1/x': 'ln|x|', '1/(x^2+1)': 'atan(x)', '1/(x^2-1)': 'ln|x − 1|/2 − ln|x + 1|/2',
    'x·exp(x^2)': 'e^(x²)/2', 'tan(x)': '−ln|cos(x)|', '1/sqrt(1-x^2)': 'asin(x)', 'x/(x+1)': 'x − ln|x + 1|',
    'sin(x)^3': 'cos(x)³/3 − cos(x)', '(2x+1)^5': '(2x + 1)⁶/12'
  };
  for (const [f, F] of Object.entries(cases)) { const r = S.integrate(f); assert.ok(r, f); assert.strictEqual(s(r), F, f); }
});

test('every antiderivative found differentiates back to f', () => {
  const fs = ['x^2·sin(x)', 'x^3·e^(2x)', 'x·cos(3x)', 'sqrt(4-x^2)', '1/(x^2+2x+5)', 'x/(x^2+2x+5)', 'x^3/(2x-1)', 'x·sqrt(x+1)',
    'e^(2x)·cos(3x)', 'cos(x)^5', 'atan(x)', 'x·ln(x)', '1/(x·(x+1))', '1/sqrt(x^2+1)', 'ln(x)/x', 'sin(x)·cos(x)', '1/cos(x)^2', 'sinh(2x)', 'π·x'];
  for (const f of fs) {
    const r = S.integrate(f);
    assert.ok(r, 'no antiderivative for ' + f);
    assert.ok(S.check.anti(r, M.parse(f, ['x'])), f + ' → ' + s(r));
  }
});

test('non-elementary integrals are reported as not found', () => {
  for (const f of ['sin(x)/x', 'e^(-x^2)', '1/ln(x)', 'sqrt(1+x^3)']) assert.strictEqual(S.integrate(f), null, f);
});

test('roots of negative values: ∛x works for x < 0, √(x²) is |x|', () => {
  const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} != ${b}`);
  near(S.evaluate(S.derivative('cbrt(x)'), -8), 1 / 12);
  near(S.evaluate(S.integrate('cbrt(x)'), -8), 12);
  assert.strictEqual(s(S.simplify('sqrt(x^2)')), '|x|');
  near(S.evaluate(S.derivative('sqrt(x^2)'), -2), -1);
  assert.strictEqual(s(S.simplify('sqrt(x^4)')), 'x²');
});
