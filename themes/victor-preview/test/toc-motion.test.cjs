const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { test } = require('node:test');
const { JSDOM } = require('jsdom');
const toc = require('hexo/lib/plugins/helper/toc');

test('目录指示条跟随章节缩进和换行，重排后即使章节没变也要重新对齐', () => {
  const content = '<h2 id="one">一</h2><h3 id="two">二</h3>';
  const list = toc(content, { list_number: false });
  const { window } = new JSDOM(`<aside class="desktop-toc">${list}</aside><article id="article-content">${content}</article>`, {
    url: 'https://example.com/post/demo/', runScripts: 'outside-only',
  });
  const { document } = window;
  const aside = document.querySelector('aside');
  const [one, two] = aside.querySelectorAll('a');
  window.matchMedia = () => ({ matches: false, addEventListener() {} });
  window.requestAnimationFrame = callback => callback();
  let resize;
  window.ResizeObserver = class {
    constructor(callback) { this.callback = callback; }
    observe(target) { if (target === aside) resize = this.callback; }
  };
  // JSDOM 不排版，模拟目录内坐标与正文滚动位置。滚动目录自身不影响 offsetTop。
  let firstTop = 100;
  let secondHeight = 56;
  document.querySelector('#one').getBoundingClientRect = () => ({ top: firstTop });
  document.querySelector('#two').getBoundingClientRect = () => ({ top: firstTop + 200 });
  Object.defineProperties(one, { offsetTop: { value: 48 }, offsetHeight: { value: 34 } });
  Object.defineProperties(two, { offsetTop: { value: 82 }, offsetHeight: { get: () => secondHeight }, offsetLeft: { value: 12 } });
  const marker = () => ['x', 'y', 'height'].map(key => aside.style.getPropertyValue('--toc-' + key));

  window.eval(readFileSync(require.resolve('../source/js/site.js'), 'utf8'));
  assert.deepEqual(marker(), ['0px', '48px', '34px']);
  firstTop = -100;
  aside.scrollTop = 25;
  window.dispatchEvent(new window.Event('scroll'));
  assert.deepEqual(marker(), ['12px', '82px', '56px']);
  secondHeight = 34;
  resize();
  assert.deepEqual(marker(), ['12px', '82px', '34px']);
  firstTop = 350;
  window.dispatchEvent(new window.Event('scroll'));
  assert.equal(aside.style.getPropertyValue('--toc-height'), '', '回到开场时收起指示条');
  window.close();
});
