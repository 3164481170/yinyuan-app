// 只复制当前结果卡片。html2canvas 克隆文档时也跳过原应用，设置页不进入截图副本。
var ReportImage = (function () {
  const titles = {match: '双人合婚', single: '单人姻缘', full: '八字全盘', luck: '大运流年',
    ziwei: '紫微斗数', calendar: '黄历择吉', divination: '梅花易数 · 问事起卦'};

  function snapshot(module, source = document.getElementById(module + '-result')) {
    const sheet = document.createElement('div');
    sheet.className = 'png-sheet';
    sheet.setAttribute('aria-hidden', 'true');
    const title = document.createElement('h2');
    title.textContent = '知时 · ' + titles[module];
    sheet.append(title);
    const content = source.cloneNode(true);
    content.removeAttribute('id');
    content.removeAttribute('hidden');
    const report = content.querySelector('.report');
    if (report) {
      const output = report.querySelector('.llm-output');
      if (output?.textContent.trim()) report.replaceChildren(report.querySelector('h3'), output);
      else report.remove();
    }
    const scope = source.querySelector('#scope');
    if (scope) content.querySelector('label[for="scope"]').textContent = '运限叠宫 · ' + scope.selectedOptions[0].text;
    content.querySelectorAll('input, select, textarea, .export-tools, .status').forEach(el => el.remove());
    content.querySelectorAll('details').forEach(el => { el.open = true; });
    // 年份和候选日是数据，保留内容和选中状态，移除按钮行为。
    for (const btn of content.querySelectorAll('button')) {
      const tile = document.createElement('div');
      tile.className = 'png-tile' + (btn.getAttribute('aria-pressed') === 'true' ? ' chosen' : '');
      tile.append(...btn.childNodes);
      btn.replaceWith(tile);
    }
    const canvases = source.querySelectorAll('canvas');
    content.querySelectorAll('canvas').forEach((canvas, i) => {
      const image = new Image();
      image.src = Charts.forExport(module, canvases[i]);
      canvas.replaceWith(image);
    });
    content.querySelectorAll('[id]').forEach(el => el.removeAttribute('id'));
    const footer = document.createElement('p');
    footer.className = 'disclaimer';
    footer.textContent = '传统文化内容仅供娱乐参考';
    sheet.append(content, footer);
    return sheet;
  }

  async function create(module) {
    if (!window.html2canvas) throw new Error('未加载本地导出库');
    const sheet = snapshot(module);
    document.body.append(sheet);
    try {
      await document.fonts?.ready;
      await Promise.all([...sheet.querySelectorAll('img')].map(img => img.decode()));
      const w = sheet.offsetWidth, h = sheet.offsetHeight;
      // 限制移动浏览器上的像素总量和最长边，防止长报告生成空白画布。
      const scale = Math.min(2, 15000 / h, Math.sqrt(12000000 / (w * h)));
      if (scale < 0.5) throw new Error('报告过长，请缩短解读后再试');
      const canvas = await html2canvas(sheet, {
        scale, width: w, height: h, logging: false, backgroundColor: getComputedStyle(sheet).backgroundColor,
        ignoreElements: el => el.classList.contains('container') || el.tagName === 'SCRIPT'
      });
      const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
      if (!blob) throw new Error('图片编码失败');
      return blob;
    } finally {
      sheet.remove();
    }
  }

  function attach(module, out = document.getElementById(module + '-result')) {
    out.querySelector('.export-tools')?.remove();
    const tools = document.createElement('div');
    tools.className = 'export-tools';
    tools.innerHTML = '<button type="button" class="btn btn-ghost">保存 PNG 长图</button>' +
      '<span class="status" role="status">包含当前结果与已显示的解读，分享前请核对个人信息。</span>';
    out.prepend(tools);
    const button = tools.querySelector('button'), state = tools.querySelector('.status');
    button.onclick = async () => {
      button.disabled = true;
      state.textContent = '正在生成长图…';
      try {
        const blob = await create(module);
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = '知时-' + titles[module] + '.png';
        document.body.append(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(a.href), 60000);
        state.textContent = '已生成 PNG，请查看浏览器下载记录。';
      } catch (e) {
        state.textContent = '导出失败：' + e.message;
      } finally { button.disabled = false; }
    };
  }
  return {attach, snapshot, create};
})();
