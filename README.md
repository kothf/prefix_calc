# PrefixCalc

A calculator for electronics engineers: a scientific calculator with natural textbook display, plus an SI-prefix calculator (`10n * 100k = 1m`) and circuit tools, in one app.

**Try it:** https://kothf.github.io/prefix_calc/

It is a web app (PWA). It runs in the browser on iPhone and Android, can be installed to the home screen and works offline. The math cores (`src/*.js`) have no UI dependencies.

## Modes

The mode bar at the top switches between:

- **Calc**: scientific calculator with natural display. Fractions are stacked, roots have a radical sign, exponents are raised, as you would write them on paper. Results are exact where possible (1/3 + 1/6 = 1/2, √8 = 2√2, sin 30° = 1/2, 2π/4 = π/2); S⇔D switches to the decimal.
  - Templates: fraction, power (x², x³, x⁻¹, xʸ, 10ˣ, eˣ), √, ∛, ˣ√, log with any base, Abs, ×10ˣ.
  - Functions: sin, cos, tan and inverses, hyperbolic (hyp), log, ln, x!, nCr, nPr, %, Ran#, π, e.
  - Cursor: ◀ ▶ ▲ ▼, tap on the expression, or swipe. ⌫ right after a template steps into it; at the start of a slot it removes the template and keeps its contents.
  - Ans, variables A–F, X, Y, M (VAR inserts, SHIFT VAR = STO stores the result, M+ / M−). DEG / RAD / GRA.
  - Number format (button next to DEG): Norm, Fix 0–9 decimal places, Sci 1–10 significant digits.
  - SHIFT S⇔D switches fractions between improper (7/3) and mixed (2 1/3).
  - SHIFT hyp = CONST: physical constants (c₀, q, k, h, ε₀, μ₀, Z₀, Vₜ = kT/q, mₑ, Nᴀ, R, σ, gₙ), inserted as symbols: 2q, k×300÷q.
  - ENG shows the result with an exponent that is a multiple of 3 and its SI letter; the `SI … →` button sends the value to the SI mode.
  - School precedence: −2² = −4, 1÷2π = 1/(2π).
- **SI**: the SI-prefix calculator (details below).
- **Prog**: programmer's calculator. Input in HEX, DEC, OCT or BIN (tap a row to switch; the value is converted), word size 8/16/32/64 bits, signed (two's complement) or unsigned. Operators AND, OR, XOR, NOT, NAND, NOR, <<, >> (arithmetic when signed), >>>, ROL, ROR, MOD, + − × ÷ (integer). Prefixes 0x, 0b, 0o override the base. Every bit is shown and can be flipped with a tap.
- **Math**: Solve (all real roots of an equation in a range), ∫ d/dx (definite integral, first and second derivative), Stat (mean, median, s, σ, min/max, RMS; linear regression with a plot), Tolerance (worst case and Monte Carlo of any expression with toleranced parts), Matrix (2×2 to 4×4: det, inverse, solve A·x = b), Plot (two functions, drag to read values), Bode (magnitude and phase of a complex H(jω), −3 dB points, presets). Expressions take SI prefixes, RKM and ∥.
- **Tools**: voltage divider, RC/LC/RL filters and RC charge/discharge, LED resistor, Ohm's law and battery life, op-amp gain and LM317 feedback (with standard-value pairs), 555 timer, two-resistor match, ADC resolution and codes, wavelength and microstrip impedance. **Use** sends a value back to the mode you came from.

Spec: [FRS for the natural-display calculator](https://claude.ai/artifact/AcqSq5xUik52hkEdxWATqi).

## SI mode


- Case-sensitive SI prefixes: `p n µ(u) m k M G` (plus `f`, `T`, and `K` for kilo). `m` is milli, `M` is mega.
- A prefix can follow the number directly or after a space: `10n` and `10 n`.
- RKM notation for component values: `4k7` = 4.7k, `2u2` = 2.2µ, `4R7` = 4.7, `10R` = 10.
- Operators `+ − × ÷ ^ √ ( )`, `1/x`, `π`, and the parallel operator `||`: `A || B = A·B/(A+B)`.
- Precedence follows the spec (weakest to strongest): `+ −` → `× ÷` → `||` → `^` → unary `−`, `√` → parentheses and numbers. So `10k || 10k * 2 = 10k` and `-2^2 = 4`.
- Live result in engineering notation (mantissa from 1 to 1000), with the next lower prefix, plain decimal and scientific forms.
- Manual prefix shift (ENG ‹ › buttons, or swipe the result).
- Nearest standard value from the E6/E12/E24/E48/E96/E192 series, with the error in percent. The selected series is also used by Tools.
- History of the last 50 calculations: tap inserts the result, long press inserts the expression. Tap the result to copy it.
- Custom keypad instead of the system keyboard. Move the cursor by tapping, with ◀ ▶, or by swiping the expression. A hardware keyboard works directly (Enter = `=`, Esc = clear).
- The **Tools** key (next to A ∥ B) opens the Tools mode. Each tool is one set of fields: fill in what you know and leave empty what you want to find; the result appears in that same field, with a **Use** button that drops it into the calculator.
  - Divider: Vin, Vout, R1, R2, any one empty. Leave R1 and R2 both empty to pick a standard pair from the selected series (with the total resistance you want).
  - RC filter (R, C, fc), LC resonance (L, C, f₀), X_C (f, C, X_C), X_L (f, L, X_L): any one empty.
  - LED: Vs, Vf, I, R, any one empty. A calculated R also shows the next series value up and the current it gives.
  - Ohm's law: any two of V, I, R, P. Battery life: capacity, usable %, load current, runtime.
  - RL filter (R, L, fc), RC charge (R, C, Vs, t, V(t)) and RC discharge (R, C, V0, t, V(t)).
  - Op-amp: non-inverting (1 + Rf/Rg) and inverting (Rf/Rin) gain; LM317 or any adjustable regulator, Vout = Vref·(1 + R2/R1). Leave both resistors empty to pick a standard pair.
  - 555: astable (R1, R2, C, f, with duty cycle) and monostable (R, C, t).
  - R match: the value you need from two standard resistors in series or in parallel, best three of each.
  - ADC: Vref, bits, LSB (with ideal SNR); code ↔ voltage, with the code in hex and binary.
  - RF: wavelength with velocity factor; surface microstrip impedance by IPC-2141 (any one of w, h, t, εr, Z₀ empty).
  - Codes: resistor colour bands (4, 5, 6 bands, both ways), SMD resistor codes (103, 4R7, 1002, EIA-96 01C) and capacitor codes (104K, 4R7, 4n7), read and make.
  - Complex: complex calculator with j, polar entry (10∠45), ∥ and ω = 2πf, results in rectangular and polar form and as an equivalent L or C; series and parallel RLC impedance with f₀ and Q.
  - Formulas that have no closed form for a field are solved numerically, so any one field can be left empty.
  - Derived values (current, power, τ, √(L/C)) are listed under "Also". Fields accept calculator input: `4k7`, `10n`, `4k7 || 10k`.
- Haptic feedback on key press (all modes): Vibration API on Android, the system switch haptic on iOS 18+ (toggle with the Haptics button).
- Light and dark themes (pure black for OLED), works offline.

## Development

```sh
npm test          # parser tests, including the acceptance table from the spec
npm run build     # builds dist/pwa/ (the PWA) and dist/app.html
npm run test:e2e  # browser checks of the built app (needs Playwright with Chromium)
```

## Install on a phone

Every push to `main` deploys the PWA to GitHub Pages: https://kothf.github.io/prefix_calc/

- iPhone: open the link in Safari → Share → Add to Home Screen.
- Android: open it in Chrome → menu → Install app.

After the first launch the app works without internet.

## Install on Linux (desktop app)

A desktop build (Tauri, uses the system WebKitGTK) is published as a `.deb` for Debian, Ubuntu and Linux Mint (Ubuntu 22.04 or newer).

From the APT repository, so updates arrive with `sudo apt upgrade`:

```sh
wget -qO- https://kothf.github.io/apt/install.sh | sh
sudo apt install prefixcalc
```

Or download `prefixcalc_<version>_amd64.deb` from [Releases](https://github.com/kothf/prefix_calc/releases/latest) and run `sudo apt install ./prefixcalc_<version>_amd64.deb`.

## Releases (web and desktop together)

Every push to `main` updates both versions:

- **Web**: the `pages` workflow deploys the PWA to GitHub Pages.
- **Desktop**: the `desktop` workflow builds `prefixcalc_<version>_amd64.deb`, creates the GitHub Release `v<version>` with it, and [kothf/apt](https://github.com/kothf/apt) publishes it in the APT repository within an hour (its sync runs hourly).

Pushes that change only Markdown, tests or the licence do not make a new release.

The version comes from `package.json` (`X.Y.Z`): if `vX.Y.Z` is not released yet it is used as is, otherwise the patch number goes one past the highest `vX.Y.*` release (0.1.0, 0.1.1, 0.1.2, …). For a bigger step, set a new `X.Y.0` in `package.json`. The **desktop** workflow can also be run by hand (Actions → desktop → Run workflow) with an exact version, and pushing a tag `vX.Y.Z` releases that version. Pull requests that touch the desktop build only build the `.deb` as a check.

Building locally needs Rust and `libwebkit2gtk-4.1-dev librsvg2-dev`: `npm ci && npx tauri build --bundles deb` (or `npx tauri dev` for a window with the current build).

## Project layout

| Path | Contents |
| --- | --- |
| `src/natural.js` | Calc mode core: expression tree, cursor editing, exact evaluation (fractions, surds, π), result forms. No dependencies. |
| `src/si.js` | SI mode: parser, evaluation, formatting, E-series. No dependencies. |
| `src/tools.js` | All Tools formulas and solvers (divider, filters, LED, op-amp, 555, R match, ADC, RF, …). Depends only on `si.js`. |
| `src/codes.js` | Component markings: colour bands, SMD resistor codes, capacitor codes. Depends only on `si.js`. |
| `src/prog.js` | Prog mode core: integer expressions with word size and two's complement, bit operations, base formatting (BigInt). |
| `src/complex.js` | Complex numbers and impedance: expression parser with j, polar entry, ∥; series/parallel RLC. Depends only on `si.js`. |
| `src/mathx.js` | Math mode core: expression compiler, solver, integral, derivative, statistics, regression, tolerance analysis, matrices, plot sampling. |
| `src/games.js` | Hidden logic games (Code, Flip, Slide). The same hidden panel (hold the Haptics button) also has Device info and About. About is also linked at the bottom of Tools. |
| `test/*.test.js` | Unit tests (`node:test`). |
| `test/e2e.js`, `test/e2e-calc.js` | Browser checks of the built app. |
| `web/app.src.html` | The UI: mode shell, Calc, SI and Tools. The `src/*.js` cores are inlined into it at build time. |
| `web/icons/` | App icon (SVG and PNG 180/192/512). |
| `scripts/build.js` | PWA build. |
| `src-tauri/` | Linux desktop wrapper (Tauri v2): window settings in `tauri.conf.json`, icons, menu entry. It packages `dist/pwa`. |

## Units mode

Converts 20 engineering quantities between metric and imperial (inch-pound) units with SI prefixes, plus decibels (dB, dBm, dBV, dBu, dBµV) and conductor sizing (PCB trace width by IPC-2221, AWG wire gauge, voltage drop). Core logic: `src/units.js`, tests: `test/units.test.js`.

## Adding a mode

Every mode registers itself with the shell in `web/app.src.html`:

```js
PC.register({
  id: 'units', title: 'Units',          // tab label in the mode bar
  el: document.getElementById('mode-units'), // <div class="mode" id="mode-units" hidden> inside .shell
  show: function () {},                 // called when the tab is opened
  accept: function (number) {},         // optional: receive a value (makes it a target for Tools "Use")
  clearHistory: function () {}          // optional: shows the Clear button for this mode
});
```

Tabs appear in registration order. Shared helpers: `PC.buzz()` (haptics), `PC.toast(text)`, `PC.store.get/set` (localStorage), `PC.send(modeId, number)` (switch to a mode and insert a value), `PC.ans` (last result). A new core file is inlined by `scripts/build.js` like `si.js` and `tools.js`.

## Next steps

- Native version (Expo/React Native) with full system haptics.
