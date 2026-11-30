// PrefixCalc programmer core: integer expressions in HEX/DEC/OCT/BIN with a word size (8/16/32/64 bits),
// signed (two's complement) or unsigned, and bit operations. BigInt, no DOM. Browser: window.PROG, Node: module.exports.
(function (root) {
  'use strict';

  function ProgError(message, pos) { this.message = message; this.pos = pos; }
  ProgError.prototype = Object.create(Error.prototype);

  var BASES = { hex: 16, dec: 10, oct: 8, bin: 2 };
  var WORDS = { AND: '&', OR: '|', XOR: '^', NOT: '~', NAND: 'nand', NOR: 'nor', MOD: '%', ROL: 'rol', ROR: 'ror' };
  var B = function (x) { return BigInt(x); };

  function mask(bits) { return (B(1) << B(bits)) - B(1); }
  // Two's-complement wrap: unsigned value in [0, 2^bits), signed in [−2^(bits−1), 2^(bits−1)).
  function wrap(v, bits, signed) {
    var u = v & mask(bits);
    if (signed && u >> B(bits - 1)) return u - (B(1) << B(bits));
    return u;
  }
  function unsigned(v, bits) { return v & mask(bits); }

  function digitValue(c) {
    var d = c.toUpperCase().charCodeAt(0);
    if (d >= 48 && d <= 57) return d - 48;
    if (d >= 65 && d <= 70) return d - 55;
    return 99;
  }

  function tokenize(src, base) {
    var s = String(src).replace(/[−–]/g, '-').replace(/×/g, '*').replace(/÷/g, '/'), t = [], i = 0, n = s.length, radix = BASES[base];
    while (i < n) {
      var c = s[i];
      if (c === ' ' || c === '\t' || c === '_') { i++; continue; }
      var two = s.substr(i, 2), three = s.substr(i, 3);
      if (three === '>>>') { t.push({ op: '>>>', pos: i }); i += 3; continue; }
      if (two === '<<' || two === '>>') { t.push({ op: two, pos: i }); i += 2; continue; }
      if ('+-*/%&|^~()'.indexOf(c) >= 0) { t.push({ op: c, pos: i }); i++; continue; }
      var w = s.slice(i).match(/^[A-Za-z]+/);
      if (w && WORDS.hasOwnProperty(w[0].toUpperCase())) {
        t.push({ op: WORDS[w[0].toUpperCase()], pos: i }); i += w[0].length; continue;
      }
      if (/[0-9A-Fa-f]/.test(c)) {
        var r = radix, start = i, pre = s.substr(i, 2).toLowerCase();
        if (pre === '0x') { r = 16; i += 2; }
        else if (pre === '0o') { r = 8; i += 2; }
        else if (radix !== 16 && pre === '0b') { r = 2; i += 2; }
        else if (radix !== 16 && pre === '0d') { r = 10; i += 2; }
        var v = B(0), digits = 0;
        while (i < n && /[0-9A-Fa-f_]/.test(s[i])) {
          if (s[i] === '_') { i++; continue; }
          var d = digitValue(s[i]);
          if (d >= r) throw new ProgError('Digit ' + s[i].toUpperCase() + ' is not allowed in ' + ({ 16: 'HEX', 10: 'DEC', 8: 'OCT', 2: 'BIN' })[r], i);
          v = v * B(r) + B(d); i++; digits++;
        }
        if (!digits) throw new ProgError('Number expected after ' + s.substr(start, 2), start);
        t.push({ num: v, pos: start }); continue;
      }
      throw new ProgError('Unknown symbol ' + c, i);
    }
    return t;
  }

  // Precedence (low → high), as in C: | NOR, ^, & NAND, << >> >>> ROL ROR, + −, × ÷ MOD, unary − ~ NOT
  function evaluate(src, opts) {
    opts = opts || {};
    var bits = opts.bits || 32, signed = opts.signed !== false, base = opts.base || 'dec';
    var t = tokenize(src, base), p = 0;
    if (!t.length) throw new ProgError('Empty', 0);
    function W(v) { return wrap(v, bits, signed); }
    function at(op) { return t[p] && t[p].op === op; }
    function bin(next, ops, apply) {
      return function () {
        var v = next();
        while (t[p] && ops.indexOf(t[p].op) >= 0) { var tok = t[p++]; v = W(apply(tok, v, next())); }
        return v;
      };
    }
    var unary, mul, add, shift, and, xor, or;
    function count(tok, r) {
      if (r < B(0) || r > B(bits)) throw new ProgError('Shift by 0 to ' + bits + ' only', tok.pos);
      return r;
    }
    mul = bin(function () { return unary(); }, ['*', '/', '%'], function (tok, a, b) {
      if (tok.op === '*') return a * b;
      if (b === B(0)) throw new ProgError('Div by 0', tok.pos);
      if (!signed) { a = unsigned(a, bits); b = unsigned(b, bits); }
      return tok.op === '/' ? a / b : a % b;
    });
    add = bin(mul, ['+', '-'], function (tok, a, b) { return tok.op === '+' ? a + b : a - b; });
    shift = bin(add, ['<<', '>>', '>>>', 'rol', 'ror'], function (tok, a, b) {
      var k = count(tok, b), u = unsigned(a, bits);
      if (tok.op === '<<') return a << k;
      if (tok.op === '>>') return signed ? a >> k : u >> k;
      if (tok.op === '>>>') return u >> k;
      k = k % B(bits);
      if (tok.op === 'rol') return (u << k | u >> (B(bits) - k)) & mask(bits);
      return (u >> k | u << (B(bits) - k)) & mask(bits);
    });
    and = bin(shift, ['&', 'nand'], function (tok, a, b) { return tok.op === '&' ? a & b : ~(a & b); });
    xor = bin(and, ['^'], function (tok, a, b) { return a ^ b; });
    or = bin(xor, ['|', 'nor'], function (tok, a, b) { return tok.op === '|' ? a | b : ~(a | b); });
    unary = function () {
      if (at('-')) { p++; return W(-unary()); }
      if (at('+')) { p++; return unary(); }
      if (at('~')) { p++; return W(~unary()); }
      var k = t[p];
      if (!k) throw new ProgError('Incomplete', String(src).length);
      if (k.num != null) { p++; return W(k.num); }
      if (k.op === '(') {
        p++;
        var v = or();
        if (at(')')) p++;
        else if (p < t.length) throw new ProgError('Expected )', t[p].pos);
        return v;
      }
      throw new ProgError('Unexpected ' + (k.op || ''), k.pos);
    };
    var v = or();
    if (p < t.length) throw new ProgError(at(')') ? 'Extra )' : 'Unexpected ' + t[p].op, t[p].pos);
    return v;
  }

  // ---------- formatting ----------
  function group(str, n, sep) {
    var out = '';
    for (var i = str.length; i > 0; i -= n) out = str.slice(Math.max(0, i - n), i) + (out ? sep + out : '');
    return out;
  }
  // value (BigInt, any sign) → { hex, dec, udec, oct, bin, bits, ones }
  function formats(v, bits, signed) {
    var u = unsigned(v, bits), s = wrap(v, bits, true);
    var bin = u.toString(2);
    while (bin.length < bits) bin = '0' + bin;
    var ones = 0;
    for (var i = 0; i < bin.length; i++) if (bin[i] === '1') ones++;
    return {
      hex: group(u.toString(16).toUpperCase(), 4, ' '),
      dec: signed ? s.toString() : u.toString(),
      sdec: s.toString(), udec: u.toString(),
      oct: u.toString(8),
      bin: group(bin, 4, ' '),
      bitsStr: bin, ones: ones
    };
  }
  // Text of a value in a base, for putting it back into the expression.
  function toBase(v, base, bits, signed) {
    if (base === 'dec') return (signed ? wrap(v, bits, true) : unsigned(v, bits)).toString();
    return unsigned(v, bits).toString(BASES[base]).toUpperCase();
  }

  var api = { evaluate: evaluate, tokenize: tokenize, wrap: wrap, formats: formats, toBase: toBase, BASES: BASES, ProgError: ProgError };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.PROG = api;
})(this);
