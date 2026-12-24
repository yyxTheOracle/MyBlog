const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { test } = require('node:test');
const { JSDOM } = require('jsdom');

test('海景离屏、切到后台或减少动态效果时停帧，恢复只留一个循环并尊重手动暂停', () => {
  const { window } = new JSDOM('<canvas class="ocean-scene"></canvas><input type="checkbox" id="home-motion" checked>',
    { runScripts: 'outside-only', url: 'https://blog.test/' });
  const { document } = window;
  const control = document.querySelector('#home-motion');
  const motion = new window.EventTarget();
  motion.matches = true;
  window.matchMedia = () => motion;
  window.Path2D = class {};
  document.querySelector('canvas').getContext = () => ({});
  window.ResizeObserver = class { observe() {} };
  let intersect, hidden = false;
  window.IntersectionObserver = class {
    constructor(callback) { intersect = visible => callback([{ target: document.querySelector('canvas'), isIntersecting: visible }], this); }
    observe() {}
  };
  Object.defineProperty(document, 'hidden', { get: () => hidden });

  // 每次请求独立编号，即使重复排入同一个回调也能发现多余的循环。
  const frames = new Map();
  let id = 0;
  window.requestAnimationFrame = callback => { frames.set(++id, callback); return id; };
  window.cancelAnimationFrame = key => frames.delete(key);
  window.performance.now = () => 0;
  try {
    window.eval(readFileSync(require.resolve('../source/js/ocean.js'), 'utf8'));
    window.eval(readFileSync(require.resolve('../source/js/home.js'), 'utf8'));
    document.dispatchEvent(new window.Event('DOMContentLoaded'));
    assert.equal(frames.size, 0);
    intersect(true);
    assert.equal(frames.size, 1);
    // 先消耗一帧，再验证离屏取消的是下一帧，而非已经执行的初始帧。
    const [[key, tick]] = frames;
    frames.delete(key);
    tick(0);
    assert.equal(frames.size, 1);
    intersect(false);
    assert.equal(frames.size, 0);
    intersect(true);
    for (const background of [true, false]) {
      hidden = background;
      document.dispatchEvent(new window.Event('visibilitychange'));
      assert.equal(frames.size, hidden ? 0 : 1);
    }
    for (const allowed of [false, true, true]) {
      motion.matches = allowed;
      motion.dispatchEvent(new window.Event('change'));
      assert.equal(document.querySelector('canvas').classList.contains('is-running'), motion.matches);
      assert.equal(frames.size, motion.matches ? 1 : 0);
    }
    control.click();
    assert.equal(window.localStorage.getItem('victor-home-motion'), 'off');
    assert.equal(frames.size, 0);
    intersect(false);
    intersect(true);
    assert.equal(frames.size, 0, '重新进入视口不能覆盖手动暂停');
    control.click();
    assert.equal(window.localStorage.getItem('victor-home-motion'), 'on');
    assert.equal(frames.size, 1);
  } finally {
    window.close();
  }
});
