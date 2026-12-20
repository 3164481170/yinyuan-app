// 图表只消费引擎的结果。原始加减分用同一刻度，负值落在雷达图零线内。
var Charts = (function () {
  const media = matchMedia('(prefers-color-scheme: dark)');
  const mounted = new Map();
  const signed = n => n > 0 ? '+' + n : String(n);

  function dimensions(score) {
    const axes = {生肖: ['生肖年支'], 日干: ['日主五行', '日干五合'], 日支: ['日支夫妻宫'],
      纳音: ['纳音五行'], 桃花: ['桃花互见']};
    return Object.fromEntries(Object.entries(axes).map(([axis, cats]) =>
      [axis, score.items.reduce((sum, item) => sum + (cats.includes(item.cat) ? item.score : 0), 0)]));
  }

  function config(module, data) {
    const css = getComputedStyle(document.documentElement);
    const color = key => css.getPropertyValue('--' + key).trim();
    const ink = color('ink'), line = color('line'), jade = color('accent'), red = color('bad');
    const ticks = {color: ink, precision: 0};
    const grid = {color: line};
    const options = {
      responsive: true, maintainAspectRatio: false, animation: false,
      plugins: {legend: {display: false}},
      scales: {x: {grid: {display: false}, ticks}, y: {grid, ticks, beginAtZero: true}}
    };
    let type, labels, series;
    if (module === 'match') {
      type = 'radar';
      const values = dimensions(data);
      labels = Object.keys(values);
      series = {
        label: '明细加减分', data: Object.values(values), pointRadius: 4,
        borderColor: jade, borderWidth: 2, backgroundColor: jade + '29',
        pointBackgroundColor: ctx => ctx.raw < 0 ? red : jade
      };
      options.scales = {r: {
        min: -20, max: 30, angleLines: {color: line},
        grid: {color: ctx => ctx.tick?.value === 0 ? color('gold') : line},
        ticks: {...ticks, stepSize: 10, backdropColor: color('card'), font: {size: 10}},
        pointLabels: {color: ink, font: {size: 13}, callback: label => label + ' ' + signed(values[label])}
      }};
    } else if (module === 'full') {
      type = 'bar';
      labels = Object.keys(data.elements);
      series = {
        label: '明字数量', data: Object.values(data.elements), maxBarThickness: 62, borderRadius: 6,
        backgroundColor: media.matches ? ['#76c3a0','#f08a75','#d3a47a','#e8c970','#78afd9'] :
          ['#367b61','#b55140','#ab7449','#b69844','#507a99']
      };
      options.scales.y.suggestedMax = 4;
    } else {
      type = 'line';
      labels = data.years.map(v => String(v.year));
      series = {
        label: '合冲合计', data: data.years.map(v => v.trend.total),
        pointRadius: data.years.map(v => v.year === data.selected ? 6 : 4),
        pointBackgroundColor: data.years.map(v => v.year === data.selected ? red : jade),
        pointBorderColor: color('card'), pointBorderWidth: 2, borderColor: jade, borderWidth: 2,
        backgroundColor: jade + '18', fill: 'origin'
      };
      Object.assign(options.scales.y, {min: -2, max: 2, ticks: {...ticks, stepSize: 1}});
      options.plugins.tooltip = {callbacks: {afterLabel(ctx) {
        const {trend} = data.years[ctx.dataIndex];
        return '流年 ' + signed(trend.annual) + ' · 大运 ' + signed(trend.decade);
      }}};
    }
    return {type, data: {labels, datasets: [series]}, options};
  }

  function destroy(module) {
    mounted.get(module)?.chart.destroy();
    mounted.delete(module);
  }
  function mount(module, data) {
    destroy(module);
    const canvas = document.querySelector('#' + module + '-result .plot canvas');
    if (!window.Chart) {
      canvas.parentElement.hidden = true;
      return;
    }
    const chart = new Chart(canvas, config(module, data));
    mounted.set(module, {chart, data});
  }
  media.addEventListener('change', () => {
    for (const [module, entry] of [...mounted]) mount(module, entry.data);
  });
  // 按长图的固定版心重绘，避免把手机小画布或悬浮提示放大到 PNG。
  function forExport(module, original) {
    const entry = mounted.get(module);
    if (entry?.chart.canvas !== original) return original.toDataURL('image/png');
    const canvas = document.createElement('canvas');
    canvas.width = 660;
    canvas.height = module === 'match' ? 360 : 260;
    const cfg = config(module, entry.data);
    Object.assign(cfg.options, {responsive: false, devicePixelRatio: 2});
    const chart = new Chart(canvas, cfg);
    try { return canvas.toDataURL('image/png'); }
    finally { chart.destroy(); }
  }
  return {config, dimensions, destroy, mount, forExport};
})();
