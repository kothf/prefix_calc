const test = require('node:test');
const assert = require('node:assert');
const M = require('../src/mathx.js');
const close = (a, b, rel = 1e-9) => assert.ok(Math.abs(a - b) <= Math.max(Math.abs(b), 1e-12) * rel, `${a} != ${b}`);

test('expressions: prefixes, RKM, implicit ×, functions, ∥', () => {
  close(M.compile('2x^2 + 3x')(2), 14);
  close(M.value('4k7 + 330'), 5030);
  close(M.value('10n × 100k'), 1e-3);
  close(M.value('sin(π/2) + ln e + √16'), 6);
  close(M.value('10k || 10k'), 5000);
  close(M.value('-2^2'), -4);
  close(M.value('2^-1'), 0.5);
  assert.throws(() => M.value('foo(2)'), /Unknown name/);
});
test('solver: roots of polynomials and equations', () => {
  const r = M.solve('x^2 - 2', -10, 10); assert.strictEqual(r.length, 2); close(r[1], Math.SQRT2, 1e-12);
  const c = M.solve('x^3 = x', -5, 5); assert.deepStrictEqual(c.map(x => Math.round(x * 1e9) / 1e9), [-1, 0, 1]);
  assert.strictEqual(M.solve('1/x', -1, 1).length, 0); // pole, not a root
  close(M.solve('5 × (1 - exp(-x/1m)) = 3.3', 0, 1)[0], -1e-3 * Math.log(1 - 3.3 / 5), 1e-9);
});
test('integral and derivative', () => {
  close(M.integrate('x^2', 0, 3), 9, 1e-9);
  close(M.integrate('sin(x)', 0, Math.PI), 2, 1e-9);
  close(M.integrate('exp(-x^2)', -10, 10), Math.sqrt(Math.PI), 1e-8);
  close(M.derivative('x^3', 2), 12, 1e-8);
  close(M.derivative('sin(x)', 0), 1, 1e-9);
  close(M.derivative('x^3', 2, 2), 12, 1e-6);
});
test('statistics and regression', () => {
  const s = M.stats(M.parseList('2 4 4 4 5 5 7 9'));
  close(s.mean, 5); close(s.sigma, 2); close(s.median, 4.5); assert.strictEqual(s.n, 8);
  close(M.stats(M.parseList('1k, 2k; 3k')).mean, 2000);
  const r = M.regression([1, 2, 3, 4], [3, 5, 7, 9]); close(r.a, 1); close(r.b, 2); close(r.r, 1);
});
test('tolerance: divider worst case and Monte Carlo', () => {
  const t = M.tolerance('12 × b/(a + b)', [{ name: 'a', nominal: 10e3, tol: 1 }, { name: 'b', nominal: 10e3, tol: 1 }]);
  close(t.nominal, 6); close(t.max, 12 * 10.1 / 20); close(t.min, 12 * 9.9 / 20);
  assert.ok(t.sd > 0 && t.sd < (t.max - t.min) / 2);
});
test('matrices and linear systems', () => {
  close(M.det([[1, 2], [3, 4]]), -2);
  const inv = M.inverse([[4, 7], [2, 6]]); close(inv[0][0], 0.6); close(inv[1][0], -0.2);
  const x = M.solveLinear([[2, 1, -1], [-3, -1, 2], [-2, 1, 2]], [8, -11, -3]); [2, 3, -1].forEach((v, i) => close(x[i], v, 1e-12));
  assert.deepStrictEqual(M.mmul([[1, 2]], [[3], [4]]), [[11]]);
  assert.throws(() => M.solveLinear([[1, 2], [2, 4]], [1, 2]), /singular/);
  assert.strictEqual(M.det([[1, 2], [2, 4]]), 0);
});
test('plot sampling and grid steps', () => {
  const s = M.sample(x => 1 / x, -1, 1, 200); assert.ok(isNaN(s.ys[100]) || Math.abs(s.ys[100]) > 1);
  assert.strictEqual(M.niceStep(10, 5), 2); assert.strictEqual(M.niceStep(0.7, 7), 0.1);
});

test('names next to π and √', () => {
  close(M.compile('2πx')(3), 6 * Math.PI); close(M.compile('x√2')(3), 3 * Math.SQRT2); close(M.value('10m√4'), 0.02);
});

test('integral: periodic, narrow and divergent functions', () => {
  close(M.integrate('sin(2x)^2', 0, 2 * Math.PI), Math.PI);
  close(M.integrate('exp(-(x-3)^2*100)', -100, 100), Math.sqrt(Math.PI) / 10, 1e-8);
  assert.throws(() => M.integrate('1/x', -1, 2), /converge/); assert.throws(() => M.integrate('1/x^2', -1, 2), /converge/);
  close(M.integrate('floor(x)', 0, 3.5), 4.5, 1e-8);
  assert.strictEqual(M.integrate('x^3', -2, 2), 0);
});

test('solver: roots where the graph only touches zero', () => {
  const near = (r, want) => { assert.strictEqual(r.length, want.length, String(r)); r.forEach((x, i) => assert.ok(Math.abs(x - want[i]) < 1e-8, `${r}`)); };
  near(M.solve('(x-1.2345)^2', -10, 10), [1.2345]);
  near(M.solve('sin(x) = 1', -5, 5), [-1.5 * Math.PI, Math.PI / 2]);
  near(M.solve('abs(x-1.2345)', -10, 10), [1.2345]);
  near(M.solve('x^2 + 0.0001', -10, 10), []);
  near(M.solve('1/x^2', -10, 10), []);
});

test('derivative near a domain edge and at a corner', () => {
  close(M.derivative('ln(x)', 0.001), 1000, 1e-7); close(M.derivative('x^2', 3), 6); close(M.derivative('10^6*x^2', 0.5), 1e6, 1e-8);
  assert.throws(() => M.derivative('abs(x)', 0), /Not differentiable/);
});

test('regression with a large offset, matrices of mixed scale, Monte Carlo spread', () => {
  const r = M.regression([1e6 + 1, 1e6 + 2, 1e6 + 3], [1, 2, 3]); close(r.b, 1); close(r.r, 1);
  assert.throws(() => M.regression([0.1, 0.1, 0.1], [1, 2, 3]), /same/);
  close(M.det([[1e9, 0], [0, 1e-6]]), 1000); close(M.solveLinear([[1e9, 0], [0, 1e-6]], [1e9, 1e-6])[1], 1);
  assert.strictEqual(M.det([[1, 2], [2, 4]]), 0);
  const t = M.tolerance('R', [{ name: 'R', nominal: -1000, tol: 3 }]);
  assert.ok(Math.abs(t.sd - 10) < 0.3); close(t.minPct, -3); close(t.maxPct, 3);
});
