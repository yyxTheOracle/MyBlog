(() => {
  'use strict';

  const header = document.querySelector('.site-header');
  const rail = document.querySelector('.year-rail,.archive-years');
  if (!rail?.querySelector('a')) return;
  const archive = rail.closest('.archive-index');
  const narrow = matchMedia('(max-width:800px)');
  const targets = [...rail.querySelectorAll('a')].map(link => ({
    link, section: document.getElementById(link.hash.slice(1)),
  }));
  let active;
  let frame;

  // 只有首页的窄屏年份栏固定在页眉下。归档窄屏目录会随页面滚走。
  function syncYear() {
    frame = null;
    const top = header.offsetHeight + (!archive && narrow.matches ? rail.offsetHeight : 0);
    let next = targets[0];
    // 到达页底后，最后几个年份可能共用一个滚动位置，优先保留选中的可见年份。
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
    if (active !== next.link) {
      active?.removeAttribute('aria-current');
      active = next.link;
      active.setAttribute('aria-current', 'location');
    }
    // 页脚进入矮窗口时压缩年份栏的可用高度，避免整栏被顶进页眉下方。
    if (archive) {
      const bottom = Math.min(window.innerHeight, archive.getBoundingClientRect().bottom);
      rail.style.setProperty('--archive-bottom', Math.floor(bottom) + 'px');
    }
    // 矮窗口只滚动年份栏，窗口缩小时也保持选中年份可见，不抢走键盘焦点。
    if (archive && rail.scrollHeight > rail.clientHeight && !rail.contains(document.activeElement)) {
      const bottom = active.offsetTop + active.offsetHeight;
      if (active.offsetTop < rail.scrollTop) rail.scrollTop = active.offsetTop;
      else if (bottom > rail.scrollTop + rail.clientHeight) rail.scrollTop = bottom - rail.clientHeight;
    }
  }

  // 合并同一帧的滚动、尺寸变化和历史导航，不打断浏览器的原生锚点滚动。
  function scheduleYear() {
    if (!frame) frame = requestAnimationFrame(syncYear);
  }
  window.addEventListener('scroll', scheduleYear, { passive: true });
  window.addEventListener('resize', scheduleYear);
  window.addEventListener('hashchange', scheduleYear);
  new ResizeObserver(scheduleYear).observe(rail.closest('.home-shell,.archive-index'));
  syncYear();
})();
