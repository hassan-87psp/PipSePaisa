const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');

const cases = [
  ['courses/index.html', '/courses/', 'Explore Courses', 'courses'],
  ['courses/index.html', '/courses/', 'View Learning Roadmap', 'learning-process'],
  ['becomepartner/index.html', '/becomepartner/', 'Explore Partner Programs', 'partner-programs'],
  ['tradingtools/index.html', '/tradingtools/', 'Explore the Platform', 'tools'],
];

for (const [file, pathname, label, id] of cases) {
  test(pathname + ' ' + label + ' resolves to its own section', () => {
    const html = fs.readFileSync(file, 'utf8');
    const page = new URL(pathname, 'https://www.pipsepaisa.com');
    const base = html.match(/<base\b[^>]*href=["']([^"']+)["']/i);
    const documentBase = base ? new URL(base[1], page) : page;
    const anchor = [...html.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi)]
      .find(match => match[2].replace(/<[^>]*>/g, '').trim().startsWith(label));
    assert.ok(anchor, 'CTA exists');
    const href = anchor[1].match(/\bhref=["']([^"']+)["']/i);
    assert.ok(href, 'CTA has href');
    const target = new URL(href[1], documentBase);
    assert.equal(target.origin, page.origin);
    assert.equal(target.pathname, page.pathname, 'CTA stays on its landing page');
    assert.equal(target.hash, '#' + id);
    assert.ok(new RegExp('\\bid=["\\x27]' + id + '["\\x27]').test(html), 'Target section exists');
  });
}
