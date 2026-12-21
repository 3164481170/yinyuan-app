/* ================================================================
 *  UI 层
 * ================================================================ */
(function () {
  var $ = function (id) { return document.getElementById(id); };

  // 时辰下拉
  var HOURS = [];
  for (var i = 0; i <= 23; i++) HOURS.push(i);
  function fillHours(sel) {
    var html = '<option value="-1">时辰未知</option>';
    HOURS.forEach(function (h) {
      html += '<option value="' + h + '">' + h + ':00 - ' + h + ':59</option>';
    });
    sel.innerHTML = html;
    sel.value = '14';
  }
  ['m-a-hour', 'm-b-hour', 's-hour'].forEach(function (id) { fillHours($(id)); });

  const personal = {single: '查看姻缘', full: '展开八字全盘', luck: '查看大运流年', ziwei: '排紫微命盘'};
  const yearViews = ['single', 'full', 'luck'];
  const now = new Date();
  const today = Solar.fromYmd(now.getFullYear(), now.getMonth() + 1, now.getDate()).toYmd();
  const lunar = Almanac.parse(today).getLunar();
  $('today').textContent = today + '  ·  农历' + lunar.getMonthInChinese() + '月' + lunar.getDayInChinese() + '  ·  ' + lunar.getDayInGanZhi() + '日';
  $('luck-year').value = now.getFullYear();
  $('cal-date').value = $('transit-date').value = today;
  let current = 'match';
  for (const btn of document.querySelectorAll('.tab-btn')) {
    btn.onclick = () => {
      current = btn.dataset.tab;
      if (current === 'archive') showArchive();
      for (const b of document.querySelectorAll('.tab-btn')) {
        b.classList.toggle('active', b === btn);
        b.setAttribute('aria-pressed', b === btn);
      }
      const panel = personal[current] ? 'single' : current;
      for (const el of document.querySelectorAll('.panel')) el.classList.toggle('active', el.id === 'panel-' + panel);
      if (personal[current]) {
        $('personal-title').textContent = btn.textContent + ' · 出生信息';
        $('btn-single').textContent = personal[current];
        $('year-box').hidden = !yearViews.includes(current);
        $('date-box').hidden = current !== 'ziwei';
        for (const key in personal) $(key + '-result').hidden = key !== current;
      }
    };
  }
  function clear(module) {
    Charts.destroy(module);
    AI.stop(module);
    $(module + '-result').replaceChildren();
  }
  // 刷新可见模块，避免切换页签后把旧输入的延时任务送进另一个页面。
  let redraw;
  function refresh(module) {
    clearTimeout(redraw);
    if (module !== 'match' && !yearViews.includes(module)) return;
    redraw = setTimeout(() => {
      if (current === module) $(module === 'match' ? 'btn-match' : 'btn-single').click();
    }, 200);
  }
  $('panel-match').oninput = () => { clear('match'); refresh('match'); };
  $('panel-single').oninput = event => {
    if (event.target.id === 'scope') return;
    if (event.target.id === 'luck-year') yearViews.forEach(clear);
    else if (event.target.id === 'transit-date') clear('ziwei');
    else {
      Object.keys(personal).forEach(clear);
      const birth = $('s-year').valueAsNumber;
      if (event.target.id === 's-year' && birth <= 2100 && birth > $('luck-year').valueAsNumber) $('luck-year').value = birth;
    }
    refresh(current);
  };

  function esc(s) { return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
  /* ---------- 公共渲染 ---------- */
  function baziCard(p, name) {
    var cols = [['年', p.gz.year, p.naYin.year], ['月', p.gz.month, p.naYin.month], ['日', p.gz.day, p.naYin.day], ['时', p.gz.time, p.naYin.time]];
    return '<div class="card"><h3>' + esc(name) + ' · 八字盘（' + p.solar + ' · ' + p.zodiac + ' · ' + p.gender + '）</h3>' +
      '<div class="bazi-grid">' + cols.map(function (c) {
        return '<div class="bazi-col"><div class="tag">' + c[0] + '柱</div><div class="gz">' + c[1] + '</div><div class="ny">' + c[2] + '</div></div>';
      }).join('') + '</div>' +
      (p.hourKnown ? '' : '<div class="hint">※ 时辰未知，时柱按午时（12:00）暂代，仅供参考。</div>') +
      '</div>';
  }
  function ziweiCard(zw, name) {
    return '<div class="card"><h3>' + esc(name) + ' · 紫微夫妻宫（' + zw.fiveElements + ' · 命主' + zw.soul + '）</h3>' +
      '<div class="kv"><b>主星：</b>' + (zw.spouse.major.join('、') || '无主星') + '</div>' +
      (zw.spouse.minor.length ? '<div class="kv"><b>辅星：</b>' + zw.spouse.minor.join('、') + '</div>' : '') +
      '</div>';
  }
  function readPerson(prefix) {
    var y = Number($(prefix + '-year').value), m = Number($(prefix + '-month').value), d = Number($(prefix + '-day').value);
    Almanac.validate(y, m, d);
    return {
      name: $(prefix + '-name').value.trim() || ($(prefix + '-gender').value === '男' ? '男方' : '女方'),
      gender: $(prefix + '-gender').value,
      hour: parseInt($(prefix + '-hour').value, 10),
      y: y, m: m, d: d
    };
  }

  /* ---------- 合婚 ---------- */
  $('btn-match').addEventListener('click', function () {
    clearTimeout(redraw);
    clear('match');
    var out = $('match-result');
    try {
      var a = readPerson('m-a'), b = readPerson('m-b');
      var pA = Engine.paipan(a.y, a.m, a.d, a.hour, a.gender);
      var pB = Engine.paipan(b.y, b.m, b.d, b.hour, b.gender);
      var zwA = Engine.ziweiSpouse(a.y, a.m, a.d, a.hour, a.gender);
      var zwB = Engine.ziweiSpouse(b.y, b.m, b.d, b.hour, b.gender);
      var score = Engine.matchScore(pA, pB);
      renderMatch(a, b, pA, pB, zwA, zwB, score);
    } catch (e) {
      out.innerHTML = '<div class="card"><span class="status err">输入有误：' + esc(e.message) + '</span></div>';
    }
  });

  function renderMatch(a, b, pA, pB, zwA, zwB, score) {
    var color = score.total >= 65 ? 'var(--good)' : score.total >= 50 ? 'var(--mid)' : 'var(--bad)';
    var rows = score.items.map(function (it) {
      var cls = it.score > 0 ? 'pos' : it.score < 0 ? 'neg' : '';
      return '<tr><td>' + it.cat + '</td><td>' + it.desc + '</td><td class="' + cls + '">' + (it.score > 0 ? '+' : '') + it.score + '</td></tr>';
    }).join('');
    var ctx = {
      mode: '双人合婚',
      甲方: { ...pA, 紫微夫妻宫: zwA.spouse },
      乙方: { ...pB, 紫微夫妻宫: zwB.spouse },
      算法得分: { 总分: score.total, 评级: score.grade, 明细: score.items }
    };
    $('match-result').innerHTML =
      '<div class="card score-wrap">' +
        '<div class="score-num">' + score.total + '<small> / 100</small></div>' +
        '<div class="score-label" style="color:' + color + '">' + score.grade + '</div>' +
        '<div class="score-bar"><i style="width:0%"></i></div>' +
      '</div>' +
      card('合婚维度', plot('生肖、日干、日支、纳音和桃花加减分雷达图') +
        hint('金色圈为 0 分，圈内为减分。日干合计日主五行与日干五合，桃花合计双方互见。基础分 50 另计。')) +
      '<div class="card"><h3>合婚明细</h3><table class="detail"><tr><th>项目</th><th>说明</th><th>加减</th></tr>' + rows + '</table>' +
        '<div class="hint">基础分 50，按传统合婚规则加减。评分基于公开的干支合冲规则，确定性计算、可复现。</div></div>' +
      baziCard(pA, a.name) + baziCard(pB, b.name) +
      ziweiCard(zwA, a.name) + ziweiCard(zwB, b.name);
    requestAnimationFrame(function () {
      var bar = document.querySelector('#match-result .score-bar i');
      if (bar) bar.style.width = score.total + '%';
    });
    if ($('west-enable').checked) {
      const block = document.createElement('div');
      try { block.innerHTML = westernCard(a, b, pA, pB); }
      catch (e) {
        block.id = 'west-error';
        block.innerHTML = card('西方对照暂不可用', esc(e.message) + hint('东方合婚仍可使用，保存时仅记录东方信息。'));
      }
      $('match-result').querySelector('.score-wrap').after(block);
    }
    Charts.mount('match', score);
    attachReport('match', ctx);
  }

  function attachReport(module, data) {
    AI.attach(module, data);
    ReportImage.attach(module);
    if (Archive.types[module]) archiveButton(module);
  }
  function plot(label) {
    return '<div class="plot"><canvas role="img" aria-label="' + label + '"></canvas></div>';
  }
  const card = (title, html) => '<section class="card"><h3>' + title + '</h3>' + html + '</section>';
  const hint = text => '<div class="hint">' + text + '</div>';
  const kv = (key, value) => '<div class="kv"><b>' + key + '　</b>' + value + '</div>';
  const tags = values => values.map(v => '<span class="pill">' + v + '</span>').join('');
  function table(headers, rows) {
    return '<div class="scroll"><table class="detail"><thead><tr>' +
      headers.map(v => '<th>' + v + '</th>').join('') + '</tr></thead><tbody>' +
      rows.map(row => '<tr>' + row.map(v => '<td>' + v + '</td>').join('') + '</tr>').join('') +
      '</tbody></table></div>';
  }
  function taiSuiCard(data) {
    const years = data.六年;
    const list = years.map(row => {
      const normal = row.类型[0] === '正常';
      return '<li' + (normal ? ' class="sui-normal"' : '') + '><div class="sui-date"><strong>' + row.年份 + '</strong><span>' + row.干支 + '年</span></div>' +
        '<div><div class="sui-types' + (normal ? ' is-normal' : '') + '">' +
        row.类型.map(t => '<span>' + t + '</span>').join('') + '</div>' +
        (normal ? '' : '<p>' + row.说明 + '</p>') + '</div></li>';
    }).join('');
    const extra = years.map(row => '<div><b>' + row.年份 + ' · ' + row.地支 + '</b><span>' +
      (row.日支关系.join('、') || '无特殊关系') + '</span><small>立春 ' + row.立春.slice(5) + '</small></div>').join('');
    return card('犯太岁查询 · ' + data.起始年 + '–' + years[5].年份,
      '<div class="sui-rule"><b>出生年柱 ' + data.出生年柱 + '</b>　' + data.口径 + '</div>' +
      hint('每年从立春交节起算，立春前仍属上一年。请核对出生时间，勿直接按春节生肖判断。') +
      (data.边界提示 ? '<div class="sui-boundary">' + data.边界提示 + '</div>' : '') +
      '<ol class="sui-list">' + list + '</ol>' +
      '<details class="sui-extra"><summary>进阶 · 日支（夫妻宫）' + data.日支 + '与各年地支</summary>' +
      hint('这里单看日支，不计入上方的犯太岁类型或合冲分。立春时刻为北京时间。') + extra + '</details>' +
      hint('“正常”表示未遇值、冲、刑、害、破。传统民俗仅供参考，叠加不代表风险增加。'));
  }

  function failure(module, error) {
    clear(module);
    $(module + '-result').innerHTML = card('请检查输入', esc(error.message));
  }
  $('btn-single').onclick = () => {
    clearTimeout(redraw);
    clear(current);
    try {
      const person = readPerson('s');
      const {y, m, d, hour, gender, name} = person;
      const selected = $('luck-year').valueAsNumber;
      if (current === 'single') {
        const chart = Engine.fullChart(person, selected);
        const p = chart.base;
        const z = Engine.ziweiSpouse(y, m, d, hour, gender);
        const pts = Engine.singlePoints(p);
        $('single-result').innerHTML = baziCard(p, name) +
          card('姻缘要点', pts.map(v => kv(v.label, v.text)).join('')) + ziweiCard(z, name) + taiSuiCard(chart.taiSui);
        attachReport('single', {...chart, spouse: z.spouse});
      } else if (current === 'full') {
        renderFull(name, Engine.fullChart(person, selected));
      } else if (current === 'luck') {
        renderLuck(person, selected);
      } else if (current === 'ziwei') {
        const date = $('transit-date').value;
        if (Almanac.parse(date).toYmd() < Solar.fromYmd(y, m, d).toYmd()) throw new Error('运限日期不能早于生日');
        renderZiwei(Engine.ziwei(person, date));
      }
    } catch (e) { failure(current, e); }
  };

  function renderFull(name, data) {
    const {base, pillars, elements, insights} = data;
    const rows = Object.entries({
      五行: p => p.wx, 天干十神: p => p.god, 藏干十神: p => p.hidden.join('<br>'),
      十二长生: p => p.phase, 旬空: p => p.void, 神煞: p => p.stars.join('、') || '—'
    }).map(([key, value]) => [key, ...pillars.map(value)]);
    const counts = Object.entries(elements).map(([type, n]) => type + ' ' + n).join('　');
    $('full-result').innerHTML = baziCard(base, name) +
      card('四柱详表', table(['项目', ...pillars.map(p => p.label + ' · ' + p.gz)], rows) +
        hint('神煞按年支、日支查桃花、驿马、华盖、将星。红鸾在' + base.hongluan + '，天喜在' + base.tianxi + '。')) +
      card('五行分布', plot('四柱五行明字数量柱状图') + '<div class="counts">' + counts + '</div>' + hint((base.hourKnown ? '统计四柱八个明字。' : '时辰未知，只统计年、月、日三柱六个明字。') + '未按月令、藏干加权，数量不能直接判断旺衰或喜忌。')) +
      card('个人解读', Object.entries(insights).map(([k, v]) => kv(k, v)).join('') +
        hint('事业与财运统计天干及藏干中的十神出现次数，仅供自我观察。')) + taiSuiCard(data.taiSui);
    Charts.mount('full', data);
    attachReport('full', data);
  }

  function renderLuck(person, selected) {
    const data = Engine.timeline(person, selected);
    const {base, start, forward, decades, years, months} = data;
    const buttons = years.map(v =>
      '<button data-year="' + v.year + '" aria-pressed="' + (v.year === selected) + '">' +
      v.year + (v.year === now.getFullYear() ? ' · 今年' : '') + '<strong>' + v.gz + '</strong>小运 ' +
      v.minor + '<small>' + v.flags.join(' · ') + '</small></button>').join('');
    const out = $('luck-result');
    out.innerHTML = baziCard(base, person.name) +
      card('大运 · ' + (forward ? '顺行' : '逆行'), kv('起运日', start) +
        '<div class="periods">' + decades.map(v => '<div class="' + (v.selected ? 'selected' : '') +
          '">' + v.start + ' – ' + v.end + '<strong>' + v.gz + '</strong></div>').join('') + '</div>' +
        hint('按公历年份列示大运区间，交运年内并非全年都在新运。')) +
      taiSuiCard(data.taiSui) +
      card('流年与大运 · 合冲趋势', plot('以日支为参照的流年和大运合冲合计折线图') +
        hint('红点为所选年。流年支和大运支分别与日支比较，六合或同属三合局各 +1，六冲、子卯刑、六害各 −1，其他及起运前的大运项为 0。合计只描述合冲关系，不代表吉凶概率。')) +
      card('近年流年 · 点击切换', '<div class="years">' + buttons + '</div>' +
        hint('红鸾、天喜与桃花可作社交提醒。遇合可多安排共同活动，遇冲、刑、害可提前沟通彼此预期。')) +
      card(selected + ' 年 · 十二流月', '<div class="months">' + months.map(v =>
        '<div>' + v.month + '　<b>' + v.gz + '</b><small>' + v.flags.join(' · ') + '</small></div>').join('') +
        '</div>' + hint('按节令从寅月排至丑月，月名沿用排盘库，与公历月份不一一对应。'));
    for (const btn of out.querySelectorAll('[data-year]')) {
      btn.onclick = () => {
        $('luck-year').value = btn.dataset.year;
        clear('single');
        clear('full');
        $('btn-single').click();
        out.querySelector('[aria-pressed="true"]')?.focus({preventScroll: true});
      };
    }
    Charts.mount('luck', data);
    attachReport('luck', data);
  }

  function renderZiwei(chart) {
    const {palaces, scopes, natal, date, soul, body, time, hourKnown, fiveElements} = chart;
    const changes = obj => tags(['禄', '权', '科', '忌'].map(t => obj[t] + '化' + t));
    const out = $('ziwei-result');
    out.innerHTML = card('紫微斗数 · ' + fiveElements, kv('本命', chart.birth + ' ' +
      (hourKnown ? time : '时辰未知，暂按午时') + ' · 命主' + soul + ' · 身主' + body) +
      kv('生年四化', changes(natal)) +
      (scopes.length < 4 ? hint('所选日期超出部分运限范围，仅展示可用数据。') : '') +
      table(['运限', '干支', '命宫所在本宫', '四化'], scopes.map(v => [v.name, v.gz, v.at || '—', changes(v.changes)])) +
      hint('运限以 ' + date + ' 午时为准，紫微流年与八字换年口径可能不同。')) +
      card('十二宫', '<label for="scope">运限叠宫</label><select id="scope">' +
        scopes.map((s, i) => '<option value="' + i + '">' + s.name + '</option>').join('') +
        '</select><div id="palaces"></div>');
    const select = $('scope');
    select.value = String(Math.max(0, scopes.findIndex(v => v.name === '流年')));
    select.onchange = () => {
      const scope = scopes[select.value];
      $('palaces').innerHTML = palaces.map((p, i) =>
        '<article class="palace"><h4>' + p.name + (p.body ? ' · 身宫' : '') + '<span>' + p.gz + '</span></h4>' +
        hint(p.topic) + '<p>' + (p.major.join('、') || '无主星') + '</p>' +
        (p.minor.length ? hint('辅星 ' + p.minor.join('、')) : '') +
        hint('大限 ' + p.range.join('–') + ' 岁') + tags([scope.name + ' · ' + scope.names[i]]) +
        '<details><summary>飞化与杂曜</summary>' +
        kv('宫干飞化', p.flies.map(f => f.self ? '自化' + f.type : f.type + '入' + f.to).join('、')) +
        kv('杂曜', p.other.join('、') || '无') + '</details></article>').join('');
    };
    select.onchange();
    attachReport('ziwei', chart);
  }

  const scene = $('scene');
  for (const name of Object.keys(Almanac.scenes)) scene.add(new Option(name, name));
  function updateTerms() {
    $('terms').textContent = '宜含“' + Almanac.scenes[scene.value].join('”或“') +
      '”，且忌不含相关条目或“诸事不宜”。领证借用嫁娶条目，需另查办事时间。';
  }
  updateTerms();
  $('panel-calendar').oninput = () => { clear('calendar'); updateTerms(); };
  $('btn-calendar').onclick = () => {
    try {
      const result = Almanac.search($('cal-date').value, scene.value, Number($('duration').value));
      const out = $('calendar-result');
      const initial = result.candidates.some(c => c.date === result.start) ? '' :
        '<button data-date="' + result.start + '">查询日 · 未入选<strong>' + result.start + '</strong></button>';
      const choices = result.candidates.map(c =>
        '<button data-date="' + c.date + '">' + c.date + ' 周' + c.weekday +
        '<strong>' + c.hits.join('、') + '</strong>冲' + c.clash + '</button>').join('');
      out.innerHTML = card(result.scene + ' · ' + result.candidates.length + ' 个候选日',
        hint(result.start + ' 至 ' + result.end + ' · 点击日期查看当日黄历') +
        '<div class="choices">' + initial + choices + '</div>' + (choices ? '' : hint('本区间无符合条件的日期，可扩大天数或调整起点。'))) +
        '<div id="day-view"></div>';
      function choose(date) {
        const day = Almanac.day(date);
        for (const b of out.querySelectorAll('[data-date]')) b.setAttribute('aria-pressed', b.dataset.date === date);
        $('day-view').innerHTML = card(date + ' · 星期' + day.weekday + ' · ' + day.gz + '日',
          kv('农历', day.lunar + ' ' + day.term) + kv('值日', day.officer + '日 · ' + day.deity + ' · ' + day.path) +
          kv('宜', day.yi.join('、')) + kv('忌', day.ji.join('、')) + kv('冲煞', day.clash) +
          kv('方位', '喜神 ' + day.joy + '　财神 ' + day.fortune) +
          kv('吉神', day.good.join('、')) + kv('凶煞', day.bad.join('、')) +
          kv('吉时', tags(day.hours)) + hint('吉时按时辰天神吉凶列示，未针对具体事项或生肖再次筛选。'));
        out.querySelector('.report')?.remove();
        attachReport('calendar', {筛选: result, 当前黄历: day});
      }
      for (const b of out.querySelectorAll('[data-date]')) b.onclick = () => choose(b.dataset.date);
      choose(result.start);
    } catch (e) { failure('calendar', e); }
  };

  /* ---------- 西方对照，独立于合婚计分和模型上下文 ---------- */
  $('west-enable').onchange = () => { $('west-fields').hidden = !$('west-enable').checked; };
  function readGeo(prefix) {
    const read = suffix => $(prefix + '-' + suffix).valueAsNumber;
    return {minute:read('minute'), latitude:read('lat'), longitude:read('lon')};
  }
  function westernCard(a, b, pA, pB) {
    const left = Astro.natal(a, readGeo('m-a')), right = Astro.natal(b, readGeo('m-b'));
    const point = p => p.sign + ' ' + p.degree.toFixed(1) + '°';
    const rows = ['sun','moon','asc','mercury','venus','mars','jupiter','saturn','uranus','neptune','pluto']
      .map(k => [left.points[k].name, point(left.points[k]), point(right.points[k])]);
    const cross = Astro.compare(left, right);
    return card('东西方对照 · 热带黄道',
      kv('东方日主', '甲方 ' + pA.dayGan + '　乙方 ' + pB.dayGan) +
      kv('甲方时区', esc(left.zone) + ' UTC' + left.offset) + kv('乙方时区', esc(right.zone) + ' UTC' + right.offset) +
      table(['星体 / 角点','甲方','乙方'], rows) +
      '<div class="section-title">双方主要相位 · 容许度 5°</div>' +
      (cross.length ? tags(cross.map(p => '甲' + p.a + ' ' + p.label + ' 乙' + p.b + ' · 偏差 ' + p.orb.toFixed(1) + '°')) : '无符合条件的相位') +
      '<details><summary>查看各自本命主要相位</summary>' +
      kv('甲方',left.major.join('、') || '无') + kv('乙方',right.major.join('、') || '无') + '</details>' +
      hint('近似星位仅供对照。时区数据 2019b，请核对上方偏移量。星座及相位交界处可能有误差，未计入合婚分数。'));
  }

  /* ---------- 问事起卦 ---------- */
  function nowForCasting() {
    const date = new Date();
    const pad = n => String(n).padStart(2,'0');
    $('casting-date').value = date.getFullYear() + '-' + pad(date.getMonth()+1) + '-' + pad(date.getDate()) +
      'T' + pad(date.getHours()) + ':' + pad(date.getMinutes());
    clear('divination');
  }
  function changeMethod() {
    const time = $('casting-method').value === 'time';
    $('casting-time').hidden = !time;
    $('casting-numbers').hidden = time;
    $('casting-rule').textContent = time ?
      '农历年支序数加月、日取上卦，再加时支序数取下卦和动爻。闰月按同名月，子时按公历零点换日。' :
      '前两数分别除 8 取余，第三数除 6 取余定动爻。余 0 时分别取 8 和 6。';
    clear('divination');
  }
  $('casting-method').onchange = changeMethod;
  $('casting-now').onclick = nowForCasting;
  $('panel-divination').oninput = () => clear('divination');
  changeMethod();
  nowForCasting();

  function guaPanel(title, gua, moving) {
    const lines = gua.lines.map((yang, i) =>
      '<div class="yao ' + (yang ? 'yang' : 'yin') + (moving === i+1 ? ' moving' : '') +
        '" aria-label="' + (i+1) + '爻' + (yang ? '阳' : '阴') + (moving === i+1 ? '动' : '') + '"></div>');
    return '<article class="gua"><span>' + title + ' · 第 ' + gua.number + ' 卦</span><h4>' + gua.name + '</h4>' +
      '<div class="lines">' + lines.reverse().join('') + '</div>' +
      '<small>上' + gua.upper + ' · 下' + gua.lower + '</small></article>';
  }
  $('btn-divination').onclick = () => {
    clear('divination');
    try {
      const question = $('question').value.trim();
      let result, source;
      if ($('casting-method').value === 'time') {
        const value = $('casting-date').value;
        if (!$('casting-date').checkValidity() || !value) throw new Error('请填写有效的起卦时间');
        const [y,m,d,h] = value.split(/[-T:]/).map(Number);
        result = Divination.byTime(y,m,d,h);
        source = value.replace('T',' ') + ' · 农历' + result.lunar;
      } else {
        result = Divination.byNumbers($('num-a').valueAsNumber, $('num-b').valueAsNumber,
          $('num-c').value === '' ? undefined : $('num-c').valueAsNumber);
        source = '上卦数、下卦数与动爻数';
      }
      const {original, mutual, changed, line, body, use, relation, advice, counts} = result;
      const entries = [['本卦',original],['互卦',mutual],['变卦',changed]];
      $('divination-result').innerHTML = card('一事一测 · ' + result.method,
        (question ? kv('所问',esc(question)) : '') + hint(esc(source) + ' · 取数 ' + counts.join(' / ')) +
        '<div class="gua-set">' + entries.map(([title, g],i) => guaPanel(title,g,i === 0 ? line : 0)).join('') + '</div>' +
        hint('爻位自下而上，朱色标记本卦动爻。互卦取二三四爻为下卦、三四五爻为上卦。') +
        kv('动爻', '第 ' + line + ' 爻 · ' + (original.lines[line-1] ? '阳变阴' : '阴变阳')) +
        kv('体用', '体为' + body + '，用为' + use + ' · ' + relation) + kv('提示', advice)) +
        card('卦辞与简释',entries.map(([title,g]) => '<div class="verse">' + kv(title + ' · ' + g.name,g.text) +
          hint(g.note) + '</div>').join(''));
      attachReport('divination', {question, ...result});
    } catch (error) { failure('divination', error); }
  };

  /* ---------- 手动保存、切换、合并档案 ---------- */
  const archiveDialog = $('save-record');
  function action(label, callback) {
    const button = document.createElement('button');
    button.className = 'btn btn-ghost';
    button.textContent = label;
    button.onclick = callback;
    return button;
  }
  function archiveButton(type) {
    const tools = $(type + '-result').querySelector('.export-tools');
    const button = action('存入档案', () => {
      const people = type === 'match' ? [readPerson('m-a'),readPerson('m-b')] : [readPerson('s')];
      if (type === 'match' && $('west-enable').checked && !$('west-error')) {
        people[0].geo = readGeo('m-a');
        people[1].geo = readGeo('m-b');
      }
      const row = {type, people};
      if (yearViews.includes(type)) row.year = $('luck-year').valueAsNumber;
      if (type === 'ziwei') row.date = $('transit-date').value;
      $('record-label').value = (people.map(p => p.name).join(' × ') + ' · ' + Archive.types[type]).slice(0,60);
      $('save-status').textContent = '';
      $('record-form').onsubmit = event => {
        event.preventDefault();
        try {
          const prev = Archive.read();
          const next = Archive.merge(prev,[{...row,label:$('record-label').value,saved:Date.now()}]);
          if (next.length !== prev.length) Archive.write(next);
          tools.querySelector('.status').textContent = next.length === prev.length ? '已有相同档案，保留原记录。' : '已存入本地档案。';
          archiveDialog.close();
        } catch (e) { $('save-status').textContent = e.message; }
      };
      archiveDialog.showModal();
      $('record-label').select();
    });
    button.classList.add('save-entry');
    tools.prepend(button);
  }
  $('record-cancel').onclick = () => archiveDialog.close();
  function loadRecord(row) {
    const match = row.type === 'match';
    const prefixes = match ? ['m-a','m-b'] : ['s'];
    clearTimeout(redraw);
    if (match) {
      $('west-enable').checked = !!row.people[0].geo;
      $('west-enable').onchange();
    } else {
      Object.keys(personal).forEach(clear);
      $('luck-year').value = row.year ?? Math.max(now.getFullYear(),row.people[0].y);
      $('transit-date').value = row.date ?? today;
    }
    row.people.forEach((p, i) => {
      const values = {name:p.name, gender:p.gender, year:p.y, month:p.m, day:p.d, hour:p.hour};
      if (match) Object.assign(values, {minute:p.geo?.minute ?? '',lat:p.geo?.latitude ?? '',lon:p.geo?.longitude ?? ''});
      for (const [key, value] of Object.entries(values)) $(prefixes[i] + '-' + key).value = value;
    });
    document.querySelector('[data-tab="' + row.type + '"]').click();
    $(match ? 'btn-match' : 'btn-single').click();
    $(row.type + '-result').scrollIntoView({block:'start'});
  }
  const archiveStatus = $('archive-status');
  function showArchive(message = '') {
    const list = $('archive-list');
    list.replaceChildren();
    try {
      const rows = Archive.read();
      archiveStatus.textContent = message + ' 共 ' + rows.length + ' 条档案';
      $('backup').disabled = !rows.length;
      for (const row of rows) {
        const item = document.createElement('article');
        item.className = 'archive-item';
        const desc = document.createElement('div');
        const title = document.createElement('strong');
        title.textContent = row.label;
        const info = document.createElement('div');
        info.className = 'hint';
        info.textContent = Archive.types[row.type] + (row.year ? ' · ' + row.year + ' 年' : '') + ' · ' + row.people.map(p => [p.y,p.m,p.d].join('-')).join(' / ') +
          ' · 保存于 ' + new Date(row.saved).toLocaleDateString();
        desc.append(title,info);
        const remove = action('删除', () => {
          if (!confirm('删除档案“' + row.label + '”？')) return;
          try {
            Archive.write(Archive.read().filter(r => JSON.stringify(r) !== JSON.stringify(row)));
            showArchive('已删除。');
          } catch (e) { archiveStatus.textContent = e.message; }
        });
        remove.classList.add('danger');
        item.append(desc,action('载入', () => loadRecord(row)),remove);
        list.append(item);
      }
    } catch (e) { archiveStatus.textContent = e.message; }
  }
  $('erase').onclick = () => {
    if (!confirm('清空本机所有命盘与合婚档案？无法撤销，建议先导出备份。API 设置会保留。')) return;
    try { Archive.clear(); showArchive('已清空。'); }
    catch (e) { archiveStatus.textContent = e.message; }
  };
  $('backup').onclick = () => {
    try {
      const file = new Blob([Archive.encode(Archive.read())],{type:'application/json'});
      const a = document.createElement('a');
      a.href = URL.createObjectURL(file);
      a.download = '知时-本地档案-' + today + '.json';
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href),60000);
    } catch (e) { archiveStatus.textContent = e.message; }
  };
  $('restore').onclick = () => $('archive-file').click();
  $('archive-file').onchange = async function () {
    const file = this.files[0];
    if (!file) return;
    try {
      if (file.size > 2000000) throw new Error('备份超过 2 MB');
      const incoming = Archive.decode(await file.text());
      const before = Archive.read(), merged = Archive.merge(before,incoming);
      const count = merged.length - before.length;
      if (count) Archive.write(merged);
      showArchive('新增 ' + count + ' 条，跳过重复 ' + (incoming.length - count) + ' 条。');
    } catch (e) { archiveStatus.textContent = '导入失败，原档案未变更。' + e.message; }
    finally { this.value = ''; }
  };

  /* ---------- 自测钩子（?test=1） ---------- */
  window.__runSelfTest = function () {
    var pre = $('selftest');
    pre.style.display = 'block';
    var lines = [];
    try {
      var pA = Engine.paipan(1995, 8, 15, 14, '男');
      var pB = Engine.paipan(1997, 3, 8, 10, '女');
      lines.push('MARK bazi_a=' + JSON.stringify([pA.gz.year, pA.gz.month, pA.gz.day, pA.gz.time]));
      lines.push('MARK zodiac_a=' + JSON.stringify(pA.zodiac));
      lines.push('MARK dayGan_a=' + JSON.stringify(pA.dayGan));
      lines.push('MARK taohua_a=' + JSON.stringify(pA.taohua));
      var sc = Engine.matchScore(pA, pB);
      lines.push('MARK match_total=' + sc.total);
      lines.push('MARK match_grade=' + JSON.stringify(sc.grade));
      var zw = Engine.ziweiSpouse(1995, 8, 15, 14, '女');
      lines.push('MARK spouse_stars=' + JSON.stringify(zw.spouse.major));
      // 断言
      var expect = [
        ['bazi_a', ['乙亥', '甲申', '戊寅', '己未']],
        ['zodiac_a', '猪'], ['dayGan_a', '戊']
      ];
      var ok = true;
      expect.forEach(function (e) {
        var got = lines.filter(function (l) { return l.indexOf('MARK ' + e[0] + '=') === 0; })[0];
        var v = JSON.parse(got.split('=').slice(1).join('='));
        if (JSON.stringify(v) !== JSON.stringify(e[1])) { ok = false; lines.push('FAIL ' + e[0] + ' got ' + JSON.stringify(v)); }
      });
      if (typeof sc.total !== 'number' || sc.total < 5 || sc.total > 99) { ok = false; lines.push('FAIL total range'); }
      function check(label, condition) {
        if (!condition) throw new Error(label);
        lines.push('MARK ' + label + '=PASS');
      }
      check('legacy', sc.total === 57 && sc.items.length >= 4 && zw.spouse.major[0] === '天相(得)' && Engine.singlePoints(pA).length === 4);
      const person = {y: 1995, m: 8, d: 15, hour: 14, gender: '女'};
      const statusOf = (a,b) => Engine.taiSuiStatus(a,b).类型.join('、');
      check('taiSui', statusOf('子','子') === '值太岁' && statusOf('子','午') === '冲太岁' &&
        statusOf('卯','子') === '刑太岁' && statusOf('寅','巳') === '刑太岁、害太岁' &&
        statusOf('申','寅') === '冲太岁、刑太岁' && statusOf('丑','戌') === '刑太岁' &&
        statusOf('未','戌') === '刑太岁、破太岁' && statusOf('巳','申') === '刑太岁、破太岁' &&
        statusOf('子','酉') === '破太岁' && statusOf('未','子') === '害太岁' &&
        statusOf('子','丑') === '正常' && [...'辰午酉亥'].every(z => statusOf(z,z) === '值太岁、刑太岁'));
      const before = Engine.paipan(2024,2,4,16,'女'), after = Engine.paipan(2024,2,4,17,'女');
      const boundary = Engine.taiSui(after,2024);
      check('taiSui_boundary', before.gz.year === '癸卯' && after.gz.year === '甲辰' &&
        Engine.paipan(2024,2,3,12,'女').yearZhi === '卯' && Engine.paipan(2024,2,5,12,'女').yearZhi === '辰' &&
        boundary.边界提示.includes('16:26:53') && boundary.六年.length === 6 && boundary.六年[5].年份 === 2029 &&
        boundary.六年[0].类型.join() === '值太岁,刑太岁' && boundary.六年[0].日支关系.includes('六冲') &&
        Engine.taiSui(before,2024).六年[0].类型.join() === '害太岁' &&
        Engine.taiSui(after,2100).六年[5].年份 === 2105);
      check('taiSui_legacy', Engine.zhiRelation('巳','申').key === 'liuhe' &&
        Engine.zhiRelation('寅','巳').key === 'hai' && Engine.zhiRelation('子','酉').score === 0 &&
        Engine.branchRelations('巳','申').join() === 'xing,po,liuhe');
      const full = Engine.fullChart(person, 2025);
      const [year, month, day, time] = full.pillars;
      check('pillars', year.god === '正官' && month.hidden[0] === '庚·食神' &&
        day.phase === '长生' && day.void === '申酉' && time.stars.includes('华盖') &&
        Object.values(full.elements).join(',') === '3,0,3,1,1');
      const cycle = Engine.timeline(person, 2025);
      check('cycles', cycle.start === '2003-07-25' && cycle.decades[1].gz === '丁亥' &&
        cycle.years[3].minor === '庚寅' && cycle.years[3].gz === '乙巳' &&
        cycle.months.length === 12 && cycle.months[0].gz === '戊寅' &&
        cycle.years[1].flags.includes('交运年') && Engine.timeline(person, 1995).decades[0].gz === '起运前');
      const chart = Engine.ziwei(person, '2025-08-15');
      check('palaces', new Set(chart.palaces.map(p => p.name)).size === 12 &&
        chart.natal.禄 === '天机' && chart.palaces.find(p => p.name === '田宅').flies[3].self &&
        chart.scopes.every(s => s.names.length === 12 && Object.keys(s.changes).length === 4) &&
        chart.scopes[1].gz === '乙巳' && chart.scopes[3].changes.忌 === '廉贞');
      const beyond = Engine.ziwei({...person, y: 1900}, '2100-12-31');
      check('limits', beyond.scopes.length === 3 && beyond.scopes.every(s => s.at && !s.gz.includes('jia')));
      const al = Almanac.day('1995-08-15');
      check('almanac', al.gz === '戊寅' && al.yi.includes('沐浴') && al.ji.includes('开市') &&
        al.hours.length === 7 && al.path === '黑道' && al.joy === '东南' && al.fortune === '正北');
      const dates = Almanac.search('2025-01-01', '领证', 7);
      check('dates', dates.candidates.map(c => c.date).join() === '2025-01-03,2025-01-05,2025-01-06' &&
        Almanac.search('2100-12-31', '订婚', 7).end === '2100-12-31');
      let invalid = false;
      try { Almanac.parse('2025-02-29'); } catch (_) { invalid = true; }
      check('leap', invalid && Almanac.parse('2024-02-29').next(1).toYmd() === '2024-03-01');
      const timeCast = Divination.byTime(2024,2,10,0);
      const noHour = Engine.fullChart({...person, hour:-1}, 2025);
      const cases = {
        match: ['感情合婚', {甲方:{...pA, 紫微夫妻宫:zw.spouse}, 乙方:{...pB, 紫微夫妻宫:zw.spouse},
          算法得分:{总分:sc.total, 评级:sc.grade, 明细:sc.items}}],
        single: ['单人姻缘', {...full, spouse:zw.spouse}],
        full: ['全盘解析', noHour], luck: ['流年运势', cycle], ziwei: ['全盘解析', chart],
        calendar: ['择吉参谋', {筛选:dates, 当前黄历:al}],
        divination: ['一事一测', {question:'如何安排学习？', ...timeCast}]
      };
      const payloads = {};
      check('prompts', Object.entries(cases).every(([key, [mode, data]]) => {
        const [system, input] = AI.messages(key, data);
        payloads[key] = JSON.parse(input.content.split('\n')[1]);
        return system.content.includes(mode) && system.content.includes('禁止编造') &&
          !/hourKnown|trend|JSON|true|false|undefined|null|"(?!taiSui")[a-zA-Z]+":/.test(system.content + input.content);
      }));
      check('taiSui_ai', yearViews.every(key => {
        const ts = payloads[key].taiSui;
        return ts.出生年支 === '亥' && ts.六年.length === 6 && ts.六年[0].干支 === '乙巳' &&
          ts.六年[0].类型.join() === '冲太岁' && ts.六年[0].日支关系.join() === '相刑,相害' &&
          AI.messages(key,cases[key][1])[0].content.includes('严禁自行推算');
      }) && !payloads.match.taiSui && AI.readerText('taiSui 字段。2025 值太岁。日柱戊寅。',true,true) === '日柱戊寅。');
      check('reader_context', payloads.full.本人.出生时辰.includes('未知') && payloads.full.四柱详表.length === 3 &&
        !/流年|合冲分|大运|四化|评分/.test(JSON.stringify(AI.messages('full', noHour))) &&
        payloads.match.合婚评分.总分 === sc.total && payloads.luck.流年[3].与日支的合冲分.合计 === cycle.years[3].trend.total &&
        payloads.ziwei.十二宫.length === 12 && payloads.divination.本卦.卦名 === '剥' &&
        !AI.hourNote('full', full) && AI.hourNote('match', {甲方:pA, 乙方:noHour.base}).startsWith('乙方'));
      const echoed = '## 一、数据边界与说明\n- 严格依据排盘 JSON。\n- **hourKnown 为 false**，时柱暂代。\n' +
        '- JSON 未提供大运、流年或 trend 字段。\n## 工作习惯\n先把分工说清楚。';
      check('reader_output', AI.readerText(echoed) === '## 工作习惯\n先把分工说清楚。' &&
        !AI.readerText('hourKn', false) && AI.readerText('今天先确认时间。trend 字段缺失。') === '今天先确认时间。');
      // 癸卯日、月干己。暂排的戊午时会额外带入配偶星和咸池桃花。
      const readingBirth = {y:2001, m:12, d:6, hour:-1, gender:'女'};
      const readingSample = Engine.fullChart(readingBirth);
      const personalInput = mode => JSON.parse(AI.messages(mode, readingSample)[1].content.split('\n')[1]);
      const singleData = personalInput('single'), fullData = personalInput('full');
      const links = singleData.姻缘要点;
      check('known_pillars', readingSample.base.gz.time === '戊午' && readingSample.base.taohua.includes('午') &&
        !singleData.紫微夫妻宫 && !links.桃花.length && links.配偶星.位置.join() === '月干·己' &&
        links.日主与日支 === '水生木' && Object.values(fullData.五行明字数量).join() === '1,1,1,1,2' &&
        fullData.月干与日主.includes('土克水') && fullData.藏干与月干[0].includes('木克土') &&
        payloads.single.紫微夫妻宫.主星[0] === '天相(得)' && payloads.single.四柱详表.length === 4);
      const readingText = '日柱癸卯。性格里有食神的表达欲，也有七杀带来的挑战意识。事业方向可以结合创作和交付。财运看财星，感情看日支，五行看明字。';
      const overview = AI.localReading('full', fullData);
      check('portrait', fullData.盘面要点.十神位置.食神.includes('日支卯藏乙') &&
        fullData.盘面要点.十神计数.财星 === 1 && fullData.盘面要点.十神计数.食伤 === 2 &&
        ['性格','事业方向','财运','感情','五行参考','小结'].every(title =>
          AI.messages('full',readingSample)[0].content.includes(title) && overview.includes('### ' + title)) &&
        !AI.grounded('full', fullData, readingText + '时柱带桃花。'));
      const romance = '癸卯日的日支卯为配偶宫，癸水生卯木。配偶星取土，月干己属土。已知地支未见桃花。';
      check('grounded', AI.grounded('full', fullData, readingText) && AI.grounded('single', singleData, romance) &&
        !AI.grounded('full', fullData, '日柱癸卯，先看气氛再开口。月干己为七杀，适合列清单。日支卯藏乙食神，花钱时要留意。') &&
        !AI.grounded('single', singleData, '你容易先照顾对方，对方没接住时会失望。') &&
        !AI.grounded('full', fullData, readingText + '年柱为甲子。') &&
        !AI.grounded('single', singleData, romance + '时干戊也是配偶星。') &&
        !AI.grounded('full', payloads.full, readingText) &&
        AI.localReading('full', fullData).includes('食神') && AI.localReading('single', singleData).includes('月干己（七杀）'));
      const numbered = Divination.byNumbers(1,1,1);
      check('divination', timeCast.original.name === '剥' && timeCast.mutual.name === '坤' &&
        timeCast.line === 2 && timeCast.changed.name === '蒙' && numbered.original.name === '乾' &&
        numbered.changed.name === '姤' && numbered.relation === '体用比和' &&
        Divination.byNumbers(8,8,6).line === 6 && Divination.byNumbers(2,3).relation === '体克用');
      check('divination_guard', Divination.conflicts(numbered, '本卦为坤卦') &&
        Divination.conflicts(numbered, '动爻在第六爻') && !Divination.conflicts(numbered, '本卦乾卦，变卦姤卦，动爻在第一爻'));
      const west = Astro.natal(person,{latitude:39.9,longitude:116.4,minute:30});
      check('astro', west.points.sun.sign === '狮子座' && west.points.moon.sign === '白羊座' &&
        west.points.asc.sign === '射手座' && west.major.includes('太阳 合 金星') &&
        Astro.compare(west,west).filter(v => v.orb === 0).length >= 11);
      const sample = {type:'full', label:'示例', saved:1, people:[{...person,name:'示例'}]};
      const records = Archive.decode(Archive.encode([sample]));
      let rejected = false;
      try { Archive.decode(JSON.stringify({version:1,records:[{...sample, key:'example'}]})); }
      catch (_) { rejected = true; }
      check('archive', rejected && Archive.decode(Archive.encode([{...sample, year:2027}]))[0].year === 2027 && records[0].people[0].y === 1995 && Archive.merge(records,[sample]).length === 1);
      const report = document.createElement('div');
      const markdown = '# 解读\n\n- **重点**\n\n|五行|明字|\n|---|---|\n|木|3|\n\n' +
        '[外链](https://example.invalid) ![图](x) <img src=x onerror="alert(1)">';
      AI.render(report, markdown);
      check('markdown', report.querySelector('h1') && report.querySelector('li strong') &&
        report.querySelector('tbody td')?.textContent === '木' && !report.querySelector('img,a,[onerror]'));
      AI.render(report, markdown, true);
      check('plain', report.textContent === markdown && !report.children.length);

      const axes = Charts.dimensions(sc);
      check('radar', Object.keys(axes).length === 5 &&
        Object.values(axes).reduce((sum, n) => sum + n, 50) === sc.total &&
        Charts.dimensions({items: [{cat: '桃花互见', score: 6}, {cat: '桃花互见', score: 6}]}).桃花 === 12);
      check('trend', cycle.years[3].trend.annual === -1 && cycle.years[3].trend.decade === 1 &&
        cycle.years[3].trend.total === 0 && cycle.years.every(v => Math.abs(v.trend.total) <= 2));
      // 使用独立画布，不改动访客的表单、结果和当前页签。
      const fixture = document.createElement('div');
      for (const [key, sample, kind] of [['match', sc, 'radar'], ['full', full, 'bar'], ['luck', cycle, 'line']]) {
        const canvas = document.createElement('canvas');
        fixture.replaceChildren(canvas);
        canvas.width = 320;
        canvas.height = 260;
        const config = Charts.config(key, sample);
        config.options.responsive = false;
        const instance = new Chart(canvas, config);
        try {
          check('chart_' + key, instance.config.type === kind &&
            instance.data.datasets[0].data.every(Number.isFinite) &&
            (key !== 'full' || instance.data.datasets[0].data.join() === '3,0,3,1,1') &&
            canvas.toDataURL().length > 3000);
          if (key === 'full') {
            ReportImage.attach(key, fixture);
            const sheet = ReportImage.snapshot(key, fixture);
            check('png', typeof window.html2canvas === 'function' && fixture.querySelector('.export-tools button') &&
              sheet.querySelector('img')?.src.startsWith('data:image/png') &&
              !sheet.querySelector('input,select,button,.status,.export-tools'));
          }
        } finally { instance.destroy(); }
      }
      lines.push(ok ? 'MARK selftest=PASS' : 'MARK selftest=FAIL');
    } catch (e) {
      lines.push('MARK selftest=FAIL ' + e.message);
    }
    pre.textContent = lines.join('\n');
  };

  if (location.search.indexOf('test=1') > -1) {
    if (document.readyState === 'complete') window.__runSelfTest();
    else window.addEventListener('load', window.__runSelfTest);
  }
})();
