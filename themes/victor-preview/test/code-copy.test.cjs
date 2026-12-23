const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { test } = require('node:test');
const { JSDOM } = require('jsdom');

const script = readFileSync(require.resolve('../source/js/site.js'), 'utf8');

test('复制图标只在写入成功后变成对勾，连续操作保留焦点，失败和到期都清除成功状态', async (t) => {
  const { window } = new JSDOM('<article id="article-content"><figure class="highlight"><table><tr><td class="code">hello</td></tr></table></figure></article>', {
    url: 'https://example.com/post/test/', runScripts: 'outside-only',
  });
  t.after(() => window.close());
  window.matchMedia = () => ({ matches: false, addEventListener() {} });
  // 由测试决定授权结果与提示到期时机，无需真的读写系统剪贴板。
  const writes = [];
  window.navigator.clipboard = {
    writeText: () => new Promise((resolve, reject) => writes.push({ resolve, reject })),
  };
  let reset;
  window.setTimeout = (callback) => { reset = callback; return 1; };
  window.clearTimeout = () => { reset = undefined; };
  window.eval(script);
  const copy = window.document.querySelector('.code-copy');
  copy.focus();
  copy.click();
  copy.click();
  assert.equal(writes.length, 1);
  assert.equal(copy.disabled, false);
  assert.equal(copy.getAttribute('aria-busy'), 'true');
  assert.equal(copy.dataset.feedback, undefined);
  writes[0].resolve();
  await new Promise(setImmediate);
  assert.equal(copy.dataset.feedback, 'success');
  assert.equal(copy.textContent, '已复制');
  assert.equal(window.document.activeElement, copy);

  copy.click();
  assert.equal(reset, undefined);
  assert.equal(copy.dataset.feedback, undefined);
  writes[1].reject(new Error('permission denied'));
  await new Promise(setImmediate);
  assert.equal(copy.dataset.feedback, 'error');
  assert.equal(copy.hasAttribute('aria-busy'), false);
  assert.match(copy.textContent, /手动选择代码/);
  reset();
  assert.equal(copy.dataset.feedback, undefined);
  assert.equal(copy.textContent, '复制代码');

  copy.click();
  writes[2].resolve();
  await new Promise(setImmediate);
  assert.equal(copy.dataset.feedback, 'success');
  reset();
  assert.equal(copy.dataset.feedback, undefined);
  assert.equal(copy.textContent, '复制代码');
});
