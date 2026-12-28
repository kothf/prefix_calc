// PrefixCalc component markings: resistor colour bands (4/5/6 bands), SMD resistor codes (3-digit, 4-digit,
// EIA-96) and capacitor codes (104, 4R7, 4n7, tolerance letters). Pure functions, no DOM. Depends on si.js.
(function (root, factory) {
  if (typeof module !== 'undefined' && module.exports) module.exports = factory(require('./si.js'));
  else root.CODES = factory(root.SI);
})(this, function (SI) {
  'use strict';

  function CodeError(message) { this.message = message; }
  CodeError.prototype = Object.create(Error.prototype);
  function need(c, m) { if (!c) throw new CodeError(m); }
  function clean(x) { return Number(x.toPrecision(12)); }

  // ---------- colour bands (IEC 60062) ----------
  // digit: 0–9 or null; mult: power of ten; tol: % ; ppm: temperature coefficient
  var COLORS = [
    { id: 'black', name: 'Black', hex: '#1a1a1a', digit: 0, mult: 0, ppm: 250 },
    { id: 'brown', name: 'Brown', hex: '#7a4a1f', digit: 1, mult: 1, tol: 1, ppm: 100 },
    { id: 'red', name: 'Red', hex: '#d32f2f', digit: 2, mult: 2, tol: 2, ppm: 50 },
    { id: 'orange', name: 'Orange', hex: '#f57c00', digit: 3, mult: 3, tol: 0.05, ppm: 15 },
    { id: 'yellow', name: 'Yellow', hex: '#fbc02d', digit: 4, mult: 4, tol: 0.02, ppm: 25 },
    { id: 'green', name: 'Green', hex: '#388e3c', digit: 5, mult: 5, tol: 0.5, ppm: 20 },
    { id: 'blue', name: 'Blue', hex: '#1976d2', digit: 6, mult: 6, tol: 0.25, ppm: 10 },
    { id: 'violet', name: 'Violet', hex: '#7b1fa2', digit: 7, mult: 7, tol: 0.1, ppm: 5 },
    { id: 'grey', name: 'Grey', hex: '#8a8a8a', digit: 8, mult: 8, tol: 0.01, ppm: 1 },
    { id: 'white', name: 'White', hex: '#f5f5f5', digit: 9, mult: 9 },
    { id: 'gold', name: 'Gold', hex: '#c9a227', mult: -1, tol: 5 },
    { id: 'silver', name: 'Silver', hex: '#b8bcc0', mult: -2, tol: 10 },
    { id: 'none', name: 'None', hex: 'transparent', tol: 20 }
  ];
  var BY_ID = {};
  COLORS.forEach(function (c) { BY_ID[c.id] = c; });
  function color(id) { need(BY_ID[id], 'Unknown colour ' + id); return BY_ID[id]; }

  // Colours allowed in a band position. kind: 'digit' | 'mult' | 'tol' | 'ppm'
  function choices(kind) {
    return COLORS.filter(function (c) {
      if (kind === 'digit') return c.digit != null;
      if (kind === 'mult') return c.mult != null;
      if (kind === 'tol') return c.tol != null;
      return c.ppm != null;
    }).map(function (c) { return c.id; });
  }
  // Band roles for 4, 5 or 6 bands.
  function layout(n) {
    need(n === 4 || n === 5 || n === 6, 'Use 4, 5 or 6 bands');
    var digits = n === 4 ? 2 : 3, out = [];
    for (var i = 0; i < digits; i++) out.push('digit');
    out.push('mult', 'tol');
    if (n === 6) out.push('ppm');
    return out;
  }

  // bands: array of colour ids → { value Ω, tol %, ppm? }
  function decodeBands(bands) {
    var roles = layout(bands.length), digits = 0, mult = 0, tol = null, ppm = null;
    roles.forEach(function (r, i) {
      var c = color(bands[i]);
      if (r === 'digit') { need(c.digit != null, c.name + ' is not a digit colour'); digits = digits * 10 + c.digit; }
      else if (r === 'mult') { need(c.mult != null, c.name + ' is not a multiplier colour'); mult = c.mult; }
      else if (r === 'tol') { need(c.tol != null, c.name + ' is not a tolerance colour'); tol = c.tol; }
      else { need(c.ppm != null, c.name + ' is not a tempco colour'); ppm = c.ppm; }
    });
    return { value: clean(digits * Math.pow(10, mult)), tol: tol, ppm: ppm };
  }

  // value Ω → bands. tol (%) picks the tolerance band (default 5 % for 4 bands, 1 % for 5 and 6), ppm for 6 bands.
  // Returns { bands, value (what the bands mean), exact }.
  function encodeBands(value, n, tol, ppm) {
    need(value > 0 && isFinite(value), 'Enter a positive resistance');
    var roles = layout(n), nd = n === 4 ? 2 : 3;
    var r = Number(value.toPrecision(nd)), e = Math.floor(Math.log10(r)) - (nd - 1);
    var mant = Math.round(r / Math.pow(10, e));
    if (mant >= Math.pow(10, nd)) { mant /= 10; e += 1; }
    need(e >= -2 && e <= 9, 'Out of the colour-code range (0.1 Ω to 999 GΩ)');
    var bands = [], s = String(mant);
    for (var i = 0; i < nd; i++) bands.push(COLORS[+s[i]].id);
    bands.push(COLORS.filter(function (c) { return c.mult === e; })[0].id);
    tol = tol != null ? tol : (n === 4 ? 5 : 1);
    var tc = COLORS.filter(function (c) { return c.tol === tol; })[0];
    need(tc, 'No colour for ±' + tol + ' %');
    bands.push(tc.id);
    if (n === 6) {
      var pc = COLORS.filter(function (c) { return c.ppm === (ppm != null ? ppm : 100); })[0];
      need(pc, 'No colour for ' + ppm + ' ppm/K');
      bands.push(pc.id);
    }
    var meant = clean(mant * Math.pow(10, e));
    return { bands: bands, roles: roles, value: meant, exact: Math.abs(meant / value - 1) < 1e-9 };
  }

  // ---------- SMD resistor codes ----------
  // EIA-96 multiplier letters
  var EIA_MULT = { Z: -3, Y: -2, R: -2, X: -1, S: -1, A: 0, B: 1, H: 1, C: 2, D: 3, E: 4, F: 5 };
  var EIA_LETTER = { '-3': 'Z', '-2': 'Y', '-1': 'X', '0': 'A', '1': 'B', '2': 'C', '3': 'D', '4': 'E', '5': 'F' };

  // code → { value Ω, kind }
  function decodeSmd(code) {
    var c = String(code).trim().toUpperCase().replace(/Ω/g, '');
    need(c, 'Enter the code printed on the part');
    var m;
    if (/^0+$/.test(c)) return { value: 0, kind: 'Zero-ohm jumper' };
    if ((m = c.match(/^(\d*)R(\d*)$/)) && (m[1] || m[2])) return { value: parseFloat((m[1] || '0') + '.' + (m[2] || '0')), kind: 'R as decimal point' };
    if ((m = c.match(/^(\d*)M(\d+)$/)) && m[1]) return { value: parseFloat(m[1] + '.' + m[2]) * 1e-3, kind: 'm as decimal point, milliohm' };
    if ((m = c.match(/^(\d{2})([ZYRXSABHCDEF])$/))) {
      var idx = +m[1];
      need(idx >= 1 && idx <= 96, 'EIA-96 code must be 01 to 96');
      return { value: clean(SI.SERIES.E96[idx - 1] * Math.pow(10, EIA_MULT[m[2]])), kind: 'EIA-96, 1 %' };
    }
    if (/^\d{3}$/.test(c)) return { value: clean(+c.slice(0, 2) * Math.pow(10, +c[2])), kind: '3-digit, 5 %' };
    if (/^\d{4}$/.test(c)) return { value: clean(+c.slice(0, 3) * Math.pow(10, +c[3])), kind: '4-digit, 1 %' };
    throw new CodeError('Not a resistor code. Examples: 103, 4R7, 1002, 01C');
  }

  function rkm(value, sig) { // 4.7 → 4R7, 0.47 → R47
    var s = value.toPrecision(sig);
    if (s.indexOf('.') < 0) return s + 'R';
    return s.replace(/^0\./, '.').replace('.', 'R');
  }
  // value Ω → [{ kind, code, value (what the code means), exact }]
  function encodeSmd(value) {
    need(value > 0 && isFinite(value), 'Enter a positive resistance');
    var out = [];
    [[2, '3-digit'], [3, '4-digit']].forEach(function (k) {
      var nd = k[0], r = Number(value.toPrecision(nd)), code, meant;
      if (r < Math.pow(10, nd - 1)) { code = rkm(value, nd); meant = r; }
      else {
        var e = Math.floor(Math.log10(r)) - (nd - 1), mant = Math.round(r / Math.pow(10, e));
        if (e > 9) return;
        code = String(mant) + e; meant = clean(mant * Math.pow(10, e));
      }
      out.push({ kind: k[1], code: code, value: meant, exact: Math.abs(meant / value - 1) < 1e-9 });
    });
    var e3 = Math.floor(Math.log10(value)) - 2, m3 = Math.round(value / Math.pow(10, e3)), i = SI.SERIES.E96.indexOf(m3);
    if (i >= 0 && EIA_LETTER[e3] && Math.abs(m3 * Math.pow(10, e3) / value - 1) < 1e-9) {
      out.push({ kind: 'EIA-96', code: (i < 9 ? '0' : '') + (i + 1) + EIA_LETTER[e3], value: clean(value), exact: true });
    }
    return out;
  }

  // ---------- capacitor codes ----------
  var CAP_TOL = { B: '±0.1 pF', C: '±0.25 pF', D: '±0.5 pF', F: '±1 %', G: '±2 %', J: '±5 %', K: '±10 %', M: '±20 %', Z: '+80 / −20 %' };
  // '104', '104K', '4R7', '4p7', '4n7', '2u2', '0.1u' → { value F, tol? }
  function decodeCap(code) {
    var c = String(code).trim(), tol = null, m;
    need(c, 'Enter the code printed on the part');
    if ((m = c.match(/^(\d{3})\s*([BCDFGJKMZ])?$/i)) || (m = c.match(/^(\d*R\d*)\s*([BCDFGJKMZ])?$/i))) {
      tol = m[2] ? CAP_TOL[m[2].toUpperCase()] : null;
      var body = m[1].toUpperCase(), pf;
      if (body.indexOf('R') >= 0) pf = parseFloat(body.replace('R', '.'));
      else {
        var d = +body[2], mul = d === 9 ? 0.1 : d === 8 ? 0.01 : Math.pow(10, d);
        pf = +body.slice(0, 2) * mul;
      }
      return { value: clean(pf * 1e-12), tol: tol, kind: body.indexOf('R') >= 0 ? 'pF with R as decimal point' : '3-digit code in pF' };
    }
    // plain number (no prefix) is pF, as printed on ceramic caps: 22 = 22 pF, 470 = 470 pF
    if (/^\d+(\.\d+)?$/.test(c)) return { value: clean(parseFloat(c) * 1e-12), tol: null, kind: 'Plain number in pF' };
    try {
      c = c.replace(/([pnuµμm])\s*F$/, '$1'); // 100nF: F is farad here, not the ±1 % letter
      if ((m = c.match(/^(.*?)\s*([BCDFGJKMZ])$/)) && /[pnuµμ]/.test(m[1])) { tol = CAP_TOL[m[2]]; c = m[1]; }
      var v = clean(SI.evaluate(c.replace(/F$/, '')));
      return { value: v, tol: tol, kind: 'Value with prefix' };
    } catch (e) { throw new CodeError('Not a capacitor code. Examples: 104, 4R7, 4n7, 22'); }
  }
  // value F → { code (3-digit or nRn), value (what it means), exact }
  function encodeCap(value) {
    need(value > 0 && isFinite(value), 'Enter a positive capacitance');
    var pf = value * 1e12;
    if (Number(pf.toPrecision(2)) < 10) { var r = Number(pf.toPrecision(2)); return { code: rkm(pf, 2), value: clean(r * 1e-12), exact: Math.abs(r / pf - 1) < 1e-9 }; }
    var rr = Number(pf.toPrecision(2)), e = Math.floor(Math.log10(rr)) - 1, mant = Math.round(rr / Math.pow(10, e));
    need(e <= 7, 'Too large for a 3-digit code');
    return { code: String(mant) + e, value: clean(mant * Math.pow(10, e) * 1e-12), exact: Math.abs(rr / pf - 1) < 1e-9 };
  }

  return {
    COLORS: COLORS, color: color, choices: choices, layout: layout, decodeBands: decodeBands, encodeBands: encodeBands,
    decodeSmd: decodeSmd, encodeSmd: encodeSmd, decodeCap: decodeCap, encodeCap: encodeCap, CAP_TOL: CAP_TOL, CodeError: CodeError
  };
});
