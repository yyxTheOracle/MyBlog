(() => {
  'use strict';

  const header = document.querySelector('.site-header');
  const rail = document.querySelector('.year-rail');
  const narrow = matchMedia('(max-width:800px)');
  const targets = [...rail.querySelectorAll('a')].map(link => ({
    link, section: document.getElementById(link.hash.slice(1)),
  }));
  let active;
  let frame;

  // 用页眉下方的阅读位置判断当前年份。滚到底时保留读者刚选中且仍可见的年份。
  function syncYear() {
    frame = null;
    const top = header.offsetHeight + (narrow.matches ? rail.offsetHeight : 0);
    let next = targets[0];
    if (window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 2) {
      next = targets.find(({ link, section }) =>
        link.hash === location.hash && section.getBoundingClientRect().top >= top
      ) || targets[targets.length - 1];
    } else {
      for (const target of targets) {
        if (target.section.getBoundingClientRect().top > top + 88) break;
        next = target;
      }
    }
    if (active === next.link) return;
    active?.removeAttribute('aria-current');
    active = next.link;
    active.setAttribute('aria-current', 'location');
  }

  // 合并同一帧的滚动、尺寸变化和历史导航，不打断浏览器的原生锚点滚动。
  function scheduleYear() {
    if (!frame) frame = requestAnimationFrame(syncYear);
  }
  window.addEventListener('scroll', scheduleYear, { passive: true });
  window.addEventListener('resize', scheduleYear);
  window.addEventListener('hashchange', scheduleYear);
  new ResizeObserver(scheduleYear).observe(document.querySelector('.home-shell'));
  syncYear();
})();
