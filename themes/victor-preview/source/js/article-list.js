(() => {
  'use strict';

  // 精选卡片只跟随精细指针。把同一帧内的多次移动合并，既不拦截链接也不盖住视频控件。
  document.querySelectorAll('.featured-post').forEach(card => {
    const canFollow = window.matchMedia('(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)');
    let pending;
    card.addEventListener('pointermove', event => {
      if (!canFollow.matches || event.pointerType === 'touch') return;
      const scheduled = Boolean(pending);
      pending = event;
      if (scheduled) return;
      requestAnimationFrame(() => {
        // 指针可能落在标题、照片或代码演示上，始终以整张卡片为原点。
        const { left, top } = card.getBoundingClientRect();
        card.style.setProperty('--spot', `${pending.clientX - left}px ${pending.clientY - top}px`);
        pending = null;
      });
    });
  });

  // 首页和浏览页复用同一种阅读反馈，不预选文章，也不拦截原生链接。
  document.querySelectorAll('.cursor-list,.browse-list').forEach(list => {
    const rowSelector = '.cursor-row,[data-browse-row]';
    const rows = [...list.querySelectorAll(rowSelector)];
    let active;

    // 标题换行、字体加载或窗口缩放后，底色仍对齐实际行高。
    function align() {
      list.style.setProperty('--marker-opacity', active ? '1' : '0');
      if (!active) return;
      list.style.setProperty('--marker-y', active.offsetTop + 'px');
      list.style.setProperty('--marker-height', active.offsetHeight + 'px');
    }

    // 只在相邻行间滑动，首次进入和跨行时让底色直接落在目标行。
    function highlight(row, from) {
      if (active === row) return;
      const adjacent = from && (row?.previousElementSibling === from || row?.nextElementSibling === from);
      list.classList.toggle('tracking-row', Boolean(adjacent));
      active?.classList.remove('is-active');
      active = row;
      active?.classList.add('is-active');
      align();
    }

    // 键盘焦点可保留提示；鼠标点击留下的普通 focus 不算悬停。
    function restore(event) {
      if (event.pointerType === 'touch') return;
      const row = rows.find(row => row.matches(':hover')) || rows.find(row => row.matches(':focus-visible'));
      // 切换焦点时，上一行的 blur 可能已清空 active。
      highlight(row, event.type === 'focus' ? event.relatedTarget : active);
    }

    rows.forEach(row => {
      row.addEventListener('pointerenter', event => {
        if (event.pointerType !== 'touch') highlight(row, event.relatedTarget?.closest?.(rowSelector));
      });
      row.addEventListener('pointerleave', restore);
      row.addEventListener('focus', restore);
      row.addEventListener('blur', restore);
    });
    new ResizeObserver(align).observe(list);
    document.fonts.ready.then(align);
  });
})();
