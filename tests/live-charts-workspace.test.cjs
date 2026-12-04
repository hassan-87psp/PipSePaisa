const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const css = fs.readFileSync('psp-performance-v220.css', 'utf8');
const core = fs.readFileSync('user-app-core-v29.js', 'utf8');

test('chart height is responsive and isolated from other chart cards', () => {
  assert.match(css, /#page-charts #tradingview-chart\s*\{[^}]*height:calc\(100dvh - 180px\)!important/s);
  assert.match(css, /@media \(max-width:768px\)\s*\{\s*#page-charts #tradingview-chart\s*\{[^}]*height:68dvh!important/s);
  assert.match(css, /\.psp-chart-fullscreen-host:fullscreen #tradingview-chart\s*\{[^}]*min-height:0/s);
  for (const path of ['dashboard/index.html','live-charts/index.html']) {
    const html = fs.readFileSync(path, 'utf8');
    assert.match(html, /id="page-charts"/);
    assert.match(html, /id="tradingview-chart"/);
    assert.match(html, /psp-performance-v220\.css/);
  }
});

test('native fullscreen adds one control, preserves iframe and reflects browser exit', async () => {
  const start = core.indexOf('    // Keep the existing TradingView iframe intact');
  const end = core.indexOf("    container.innerHTML = '';", start);
  assert.ok(start >= 0 && end > start);
  const snippet = core.slice(start, end);
  let controls = null, change;
  const doc = {
    fullscreenEnabled: true, fullscreenElement: null,
    createElement(tag) { return {tag, children:[], attrs:{}, appendChild(el){this.children.push(el);}, setAttribute(k,v){this.attrs[k]=v;}, addEventListener(k,fn){this[k]=fn;}}; },
    addEventListener(name, fn){if(name==='fullscreenchange') change=fn;},
    async exitFullscreen(){this.fullscreenElement=null;change();}
  };
  const host = {
    classList:{add(){}},
    querySelector(){return controls;},
    insertBefore(el){controls=el;},
    async requestFullscreen(){doc.fullscreenElement=host;change();}
  };
  const container = {parentElement:host, innerHTML:'existing iframe'};
  const run = () => vm.runInNewContext(snippet, {document:doc,container});
  run();
  const button = controls.children[0];
  assert.equal(button.textContent,'Full screen');
  await button.click();
  assert.equal(button.attrs['aria-pressed'],'true');
  assert.equal(button.textContent,'Exit full screen');
  await doc.exitFullscreen();
  assert.equal(button.textContent,'Full screen');
  await button.click();
  await button.click();
  assert.equal(doc.fullscreenElement,null);
  run();
  assert.equal(controls.children[0],button);
  assert.equal(container.innerHTML,'existing iframe');
});

test('legacy TradingView settings remain available', () => {
  assert.match(core, /https:\/\/s3\.tradingview\.com\/tv\.js/);
  assert.match(core, /hide_side_toolbar: false/);
  assert.match(core, /show_popup_button: true/);
});
