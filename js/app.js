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

  // Tab 切换
  document.querySelectorAll('.tab-btn').forEach(function (btn) {
    btn.addEventListener('click', function () {
      document.querySelectorAll('.tab-btn').forEach(function (b) { b.classList.remove('active'); });
      document.querySelectorAll('.panel').forEach(function (p) { p.classList.remove('active'); });
      btn.classList.add('active');
      $('panel-' + btn.dataset.tab).classList.add('active');
    });
  });

  function esc(s) { return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
  /* ---------- 公共渲染 ---------- */
  function baziCard(p, name) {
    var cols = [['年', p.gz.year, p.naYin.year], ['月', p.gz.month, p.naYin.month], ['日', p.gz.day, p.naYin.day], ['时', p.gz.time, p.naYin.time]];
    return '<div class="card"><h3>' + esc(name) + ' · 八字盘（' + p.solar + ' · ' + p.zodiac + ' · ' + p.gender + '）</h3>' +
      '<div class="bazi-grid">' + cols.map(function (c) {
        return '<div class="bazi-col"><div class="tag">' + c[0] + '柱</div><div class="gz">' + c[1] + '</div><div class="ny">' + c[2] + '</div></div>';
      }).join('') + '</div>' +
      (p.hourKnown ? '' : '<div class="hint">※ 时辰未知，时柱按午时（12:00）暂代，仅供参考；日柱年柱准确。</div>') +
      '</div>';
  }
  function ziweiCard(zw, name) {
    return '<div class="card"><h3>' + esc(name) + ' · 紫微夫妻宫（' + zw.fiveElements + ' · 命主' + zw.soul + '）</h3>' +
      '<div class="kv"><b>主星：</b>' + (zw.spouse.major.join('、') || '无主星') + '</div>' +
      (zw.spouse.minor.length ? '<div class="kv"><b>辅星：</b>' + zw.spouse.minor.join('、') + '</div>' : '') +
      '</div>';
  }
  function readPerson(prefix) {
    var y = parseInt($(prefix + '-year').value, 10), m = parseInt($(prefix + '-month').value, 10), d = parseInt($(prefix + '-day').value, 10);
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
      甲方: { 姓名: a.name, 性别: a.gender, 出生: pA.solar, 八字: pA.gz, 纳音: pA.naYin, 生肖: pA.zodiac, 日主: pA.dayGan + '(' + pA.dayWuxing + ')', 紫微夫妻宫: zwA.spouse },
      乙方: { 姓名: b.name, 性别: b.gender, 出生: pB.solar, 八字: pB.gz, 纳音: pB.naYin, 生肖: pB.zodiac, 日主: pB.dayGan + '(' + pB.dayWuxing + ')', 紫微夫妻宫: zwB.spouse },
      算法得分: { 总分: score.total, 评级: score.grade, 明细: score.items }
    };
    $('match-result').innerHTML =
      '<div class="card score-wrap">' +
        '<div class="score-num">' + score.total + '<small> / 100</small></div>' +
        '<div class="score-label" style="color:' + color + '">' + score.grade + '</div>' +
        '<div class="score-bar"><i style="width:0%"></i></div>' +
      '</div>' +
      '<div class="card"><h3>合婚明细</h3><table class="detail"><tr><th>项目</th><th>说明</th><th>加减</th></tr>' + rows + '</table>' +
        '<div class="hint">基础分 50，按传统合婚规则加减。评分基于公开的干支合冲规则，确定性计算、可复现。</div></div>' +
      baziCard(pA, a.name) + baziCard(pB, b.name) +
      ziweiCard(zwA, a.name) + ziweiCard(zwB, b.name) +
      '<div class="card"><h3>AI 姻缘解读 <button class="btn btn-ghost" id="btn-stop-match" style="float:right">停止</button></h3>' +
        '<div class="llm-output" id="llm-match"></div><div class="status" id="st-match"></div></div>';
    requestAnimationFrame(function () {
      var bar = document.querySelector('#match-result .score-bar i');
      if (bar) bar.style.width = score.total + '%';
    });
    $('btn-stop-match').addEventListener('click', function () { AI.stop(); });
    AI.ask(ctx, '请为 ' + a.name + '（' + a.gender + '）与 ' + b.name + '（' + b.gender + '）做合婚解读：先总评算法得分与评级，再从生肖年支、日主五行、日支夫妻宫、纳音、双方紫微夫妻宫星曜几个维度逐条分析相处之道，最后给出 2-3 条务实建议。',
      $('llm-match'), $('st-match'));
  }

  /* ---------- 单人 ---------- */
  $('btn-single').addEventListener('click', function () {
    var out = $('single-result');
    try {
      var s = readPerson('s');
      var p = Engine.paipan(s.y, s.m, s.d, s.hour, s.gender);
      var zw = Engine.ziweiSpouse(s.y, s.m, s.d, s.hour, s.gender);
      var pts = Engine.singlePoints(p);
      renderSingle(s, p, zw, pts);
    } catch (e) {
      out.innerHTML = '<div class="card"><span class="status err">输入有误：' + esc(e.message) + '</span></div>';
    }
  });

  function renderSingle(s, p, zw, pts) {
    var ctx = {
      mode: '单人姻缘分析',
      本人: { 姓名: s.name, 性别: s.gender, 出生: p.solar, 八字: p.gz, 纳音: p.naYin, 生肖: p.zodiac, 日主: p.dayGan + '(' + p.dayWuxing + ')', 配偶星: p.spouseStar, 桃花: p.taohua, 红鸾: p.hongluan, 天喜: p.tianxi, 紫微夫妻宫: zw.spouse }
    };
    $('single-result').innerHTML =
      baziCard(p, s.name) +
      '<div class="card"><h3>姻缘要点</h3>' + pts.map(function (pt) {
        return '<div class="kv"><b>【' + pt.label + '】</b>' + pt.text + '</div>';
      }).join('') + '</div>' +
      ziweiCard(zw, s.name) +
      '<div class="card"><h3>AI 姻缘解读 <button class="btn btn-ghost" id="btn-stop-single" style="float:right">停止</button></h3>' +
        '<div class="llm-output" id="llm-single"></div><div class="status" id="st-single"></div></div>';
    $('btn-stop-single').addEventListener('click', function () { AI.stop(); });
    AI.ask(ctx, '请分析 ' + s.name + '（' + s.gender + '）的姻缘运势：从配偶星、日支配偶宫、桃花红鸾、紫微夫妻宫星曜几个维度解读 TA 的婚恋特质、容易遇到什么样的另一半、姻缘时机上有什么提示，最后给出 2-3 条务实的建议。',
      $('llm-single'), $('st-single'));
  }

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
      const full = Engine.fullChart(person);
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
      const al = Almanac.day('1995-08-15');
      check('almanac', al.gz === '戊寅' && al.yi.includes('沐浴') && al.ji.includes('开市') &&
        al.hours.length === 7 && al.path === '黑道' && al.joy === '东南' && al.fortune === '正北');
      const dates = Almanac.search('2025-01-01', '领证', 7);
      check('dates', dates.candidates.map(c => c.date).join() === '2025-01-03,2025-01-05,2025-01-06' &&
        Almanac.search('2100-12-31', '订婚', 7).end === '2100-12-31');
      let invalid = false;
      try { Almanac.parse('2025-02-29'); } catch (_) { invalid = true; }
      check('leap', invalid && Almanac.parse('2024-02-29').next(1).toYmd() === '2024-03-01');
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
