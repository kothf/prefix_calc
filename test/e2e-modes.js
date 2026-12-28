// Checks across modes, each in its own fresh page: values passed between modes, Prog editing, ADC codes, units search.
module.exports = async (browser, device, url, ok) => {
  const jobs = {
    async 'value sent to SI, history tap, = then value'(p, t) {
      await p.click('#cAlt .send');
      t(await p.inputValue('#expr') === '10n × 100k × 500m', 'Calc → SI multiplies instead of joining digits: ' + await p.inputValue('#expr'));
      await p.click('#mode-si .key.eq'); await p.click('#history .h-item >> nth=0');
      t(await p.inputValue('#expr') === '5.03k', 'history tap after = starts a new line: ' + await p.inputValue('#expr'));
      await p.fill('#expr', '3.301k'); t((await p.textContent('#eval')).includes('−0.03%'), 'small E-series error is not called exact');
    },
    async 'ADC'(p, t) {
      await p.click('[data-mode=tools]'); await p.click('#toolTabs [data-tab=adc]'); await p.fill('#tf-adc-bits', '16');
      t((await p.textContent('#toolOut')).includes('65536'), '16-bit ADC has 65536 levels');
      await p.click('#toolModes button:nth-child(2)'); await p.fill('#tf-adccode-bits', '16'); await p.fill('#tf-adccode-vin', '1.2345');
      t(await p.getAttribute('#tf-adccode-code', 'placeholder') === '= 24516', 'ADC code shown in full');
    },
    async 'Prog'(p, t) {
      await p.click('[data-mode=prog]');
      const key = (k) => p.click(`#pKeys .key:text-is("${k}")`), val = () => p.inputValue('#pExpr');
      await key('AC'); await key('5'); await key('NAND'); await key('⌫'); t(await val() === '5', 'Prog: ⌫ removes NAND at once: ' + await val());
      await p.fill('#pExpr', '8 >>> '); await key('⌫'); t(await val() === '8', 'Prog: ⌫ removes >>> at once: ' + await val());
      await key('AC'); await key('±'); await key('5'); t(await val() === '-5', 'Prog: ± on an empty line types a minus: ' + await val());
    },
    async 'Units'(p, t) {
      await p.click('[data-mode=units]'); await p.fill('#uSearch', 'kPa');
      t(await p.inputValue('#uUnit') === 'Pa' && await p.inputValue('#uPfx') === '3', 'Units: search finds kPa');
      await p.fill('#uSearch', 'mm'); await p.click('#uStar'); await p.fill('#uSearch', ''); await p.click('[data-q=mass]'); await p.click('[data-fav]');
      t(await p.inputValue('#uUnit') === 'm' && await p.inputValue('#uPfx') === '-3', 'Units: a starred pair keeps its prefix');
    },
    async 'digit after ='(p, t) {
      await p.click('[data-mode=si]');
      const si = (k) => p.click(`#mode-si .key:text-is("${k}")`), sv = () => p.inputValue('#expr');
      await si('='); await si('5'); t(await sv() === '5', 'SI: digit after = starts a new line: ' + await sv());
      await si('='); await si('k'); t(await sv() === '5k', 'SI: a prefix after = applies to the result: ' + await sv());
      await si('='); await si('+'); await si('2'); t(await sv() === '5k + 2', 'SI: an operator after = continues: ' + await sv());
      await si('='); await si('◀'); await si('▶'); await si('1'); t(await sv() === '5.002k1', 'SI: moving the cursor edits the result: ' + await sv());
      await p.fill('#expr', '7'); await p.keyboard.press('Enter'); await p.keyboard.type('12'); t(await sv() === '12', 'SI: typed digits after Enter: ' + await sv());
      await p.click('[data-mode=prog]');
      const pg = (k) => p.click(`#pKeys .key:text-is("${k}")`), pv = () => p.inputValue('#pExpr');
      await pg('='); await pg('5'); await pg('A'); t(await pv() === '5A', 'Prog: digit after = starts a new line: ' + await pv());
      await pg('='); await pg('AND'); await pg('F'); t(await pv() === '5A AND F', 'Prog: an operator after = continues: ' + await pv());
    },
    async 'keyboard'(p, t) {
      const n = await p.locator('#cHistory .h-item').count(); await p.focus('#cHistory .h-item'); await p.keyboard.press('Enter');
      t(await p.locator('#cHistory .h-item').count() === n, 'Enter on a history row does not also press =');
      const before = await p.textContent('#cExpr'); await p.evaluate(() => PC.openCorner('about')); await p.keyboard.press('Escape');
      t(before !== '' && await p.textContent('#cExpr') === before && !(await p.isVisible('#xtra')), 'Escape closes About and keeps the expression');
    },
    async 'Math'(p, t) {
      await p.click('[data-mode=math]'); await p.click('#mTabs [data-tab=matrix]');
      t(await p.getAttribute('.m-grid input', 'inputmode') === null, 'Matrix cells open a keyboard with minus and prefixes');
      await p.click('#mTabs [data-tab=calculus]'); await p.click('#mModes button:nth-child(2)'); await p.fill('#m-calculus-f', 'abs(x)'); await p.fill('#m-calculus-x0', '0');
      await p.waitForFunction(() => /not differentiable/.test(document.querySelector('.m-out').textContent));
      t((await p.textContent('.m-out')).includes('f(x) at x = 00'), '|x| at 0: value shown, derivative marked as missing');
    }
  };
  await Promise.all(Object.entries(jobs).map(async ([name, job]) => {
    const ctx = await browser.newContext(device), p = await ctx.newPage(); p.setDefaultTimeout(8000);
    p.on('pageerror', (e) => ok(false, name + ': page error ' + e.message));
    try { await p.goto(url); await job(p, ok); } catch (e) { ok(false, name + ': ' + e.message.split('\n')[0]); }
    await ctx.close();
  }));
};
