/* ================================================================
 *  引擎：确定性排盘与打分（可独立测试，window.__engine 暴露纯函数）
 * ================================================================ */
var Engine = (function () {
  var GAN_WUXING = { '甲':'木','乙':'木','丙':'火','丁':'火','戊':'土','己':'土','庚':'金','辛':'金','壬':'水','癸':'水' };
  var ZHI_WUXING = { '子':'水','丑':'土','寅':'木','卯':'木','辰':'土','巳':'火','午':'火','未':'土','申':'金','酉':'金','戌':'土','亥':'水' };
  var GAN_HE = { '甲':'己','己':'甲','乙':'庚','庚':'乙','丙':'辛','辛':'丙','丁':'壬','壬':'丁','戊':'癸','癸':'戊' };
  var ZHI_LIUHE = { '子':'丑','丑':'子','寅':'亥','亥':'寅','卯':'戌','戌':'卯','辰':'酉','酉':'辰','巳':'申','申':'巳','午':'未','未':'午' };
  var ZHI_CHONG = { '子':'午','午':'子','丑':'未','未':'丑','寅':'申','申':'寅','卯':'酉','酉':'卯','辰':'戌','戌':'辰','巳':'亥','亥':'巳' };
  var ZHI_HAI = { '子':'未','未':'子','丑':'午','午':'丑','寅':'巳','巳':'寅','卯':'辰','辰':'卯','申':'亥','亥':'申','酉':'戌','戌':'酉' };
  var SANHE_SETS = [ ['申','子','辰'], ['亥','卯','未'], ['寅','午','戌'], ['巳','酉','丑'] ];
  var XING_PAIRS = [ ['子','卯'], ['卯','子'] ];
  var ZHI_ORDER = '子丑寅卯辰巳午未申酉戌亥';
  // 桃花（咸池）：申子辰见酉、寅午戌见卯、巳酉丑见午、亥卯未见子
  var TAOHUA = { '申':'酉','子':'酉','辰':'酉','寅':'卯','午':'卯','戌':'卯','巳':'午','酉':'午','丑':'午','亥':'子','卯':'子','未':'子' };
  var SHENGXIAO = ['鼠','牛','虎','兔','龙','蛇','马','羊','猴','鸡','狗','猪'];

  function zhiIdx(z) { return ZHI_ORDER.indexOf(z); }
  function sameSet(a, b) {
    return SANHE_SETS.some(function (s) { return s.indexOf(a) > -1 && s.indexOf(b) > -1; });
  }
  // 地支关系描述（六合/三合/六冲/相刑/相害/相同/无）
  function zhiRelation(a, b) {
    if (a === b) return { key: 'same', label: '相同', score: 0 };
    if (ZHI_LIUHE[a] === b) return { key: 'liuhe', label: '六合', score: 1 };
    if (sameSet(a, b)) return { key: 'sanhe', label: '三合', score: 1 };
    if (ZHI_CHONG[a] === b) return { key: 'chong', label: '六冲', score: -1 };
    if (XING_PAIRS.some(function (p) { return p[0] === a && p[1] === b; })) return { key: 'xing', label: '相刑', score: -1 };
    if (ZHI_HAI[a] === b) return { key: 'hai', label: '相害', score: -1 };
    return { key: 'none', label: '无特殊', score: 0 };
  }
  // 五行生克：a 对 b（a生b / a克b / b克a / b生a / 比和）
  function wuxingRelation(a, b) {
    if (a === b) return '比和';
    var sheng = { '木':'火','火':'土','土':'金','金':'水','水':'木' };
    var ke = { '木':'土','土':'水','水':'火','火':'金','金':'木' };
    if (sheng[a] === b) return '我生对方';
    if (sheng[b] === a) return '对方生我';
    if (ke[a] === b) return '我克对方';
    if (ke[b] === a) return '对方克我';
    return '';
  }

  // 排一个人的八字盘
  function paipan(y, m, d, hour24, gender) {
    var hourKnown = (hour24 >= 0);
    var h = hourKnown ? hour24 : 12;
    var solar = Solar.fromYmdHms(y, m, d, h, 0, 0, 0);
    var lunar = solar.getLunar();
    var ec = lunar.getEightChar();
    var gz = { year: ec.getYear(), month: ec.getMonth(), day: ec.getDay(), time: ec.getTime() };
    var ny = { year: ec.getYearNaYin(), month: ec.getMonthNaYin(), day: ec.getDayNaYin(), time: ec.getTimeNaYin() };
    var dayGan = gz.day.charAt(0), dayZhi = gz.day.charAt(1);
    var yearZhi = gz.year.charAt(1);
    var pillars = ['year', 'month', 'day', 'time'];
    var pillarCN = { year: '年', month: '月', day: '日', time: '时' };
    var otherZhi = pillars.map(function (k) { return gz[k].charAt(1); });
    var otherGan = pillars.map(function (k) { return gz[k].charAt(0); });

    // 桃花：以年支、日支起，查其余地支
    var taohua = [];
    [yearZhi, dayZhi].forEach(function (qi) {
      var hua = TAOHUA[qi];
      otherZhi.forEach(function (z) { if (z === hua && taohua.indexOf(hua) < 0) taohua.push(hua); });
    });
    // 红鸾 / 天喜（以年支起）
    var hongluan = ZHI_ORDER.charAt((3 - zhiIdx(yearZhi) + 12) % 12);
    var tianxi = ZHI_ORDER.charAt((3 - zhiIdx(yearZhi) + 12 + 6) % 12);

    // 配偶星：男看财星（日主所克），女看官星（克日主）
    var dayWX = GAN_WUXING[dayGan];
    var ke = { '木':'土','土':'水','水':'火','火':'金','金':'木' };
    var targetWX = (gender === '男') ? ke[dayWX] : Object.keys(ke).find(function (k) { return ke[k] === dayWX; });
    var spouseStarHits = [];
    otherGan.forEach(function (g, i) {
      if (GAN_WUXING[g] === targetWX) spouseStarHits.push(pillarCN[pillars[i]] + '干·' + g);
    });
    otherZhi.forEach(function (z, i) {
      if (ZHI_WUXING[z] === targetWX && pillars[i] !== 'day') spouseStarHits.push(pillarCN[pillars[i]] + '支·' + z);
    });

    return {
      gender: gender, hourKnown: hourKnown,
      solar: y + '-' + m + '-' + d,
      gz: gz, naYin: ny,
      zodiac: lunar.getYearShengXiao(),
      dayGan: dayGan, dayZhi: dayZhi, yearZhi: yearZhi,
      dayWuxing: GAN_WUXING[dayGan],
      taohua: taohua, hongluan: hongluan, tianxi: tianxi,
      spouseStar: { gender: gender, wx: targetWX, hits: spouseStarHits }
    };
  }

  /* ---------- 合婚打分 ---------- */
  function matchScore(pA, pB) {
    var items = [];
    function add(cat, desc, s) { items.push({ cat: cat, desc: desc, score: s }); }

    // 1. 属相（年支）
    var rel1 = zhiRelation(pA.yearZhi, pB.yearZhi);
    var s1 = { 'liuhe': 25, 'sanhe': 20, 'same': 0, 'none': 0, 'chong': -20, 'xing': -15, 'hai': -10 }[rel1.key];
    add('生肖年支', pA.zodiac + '(' + pA.yearZhi + ') 与 ' + pB.zodiac + '(' + pB.yearZhi + ')：' + rel1.label, s1);

    // 2. 日主五行
    var rel2 = wuxingRelation(pA.dayWuxing, pB.dayWuxing);
    var s2 = { '我生对方': 10, '对方生我': 10, '比和': 12, '我克对方': -8, '对方克我': -8 }[rel2] || 0;
    add('日主五行', pA.dayGan + '(' + pA.dayWuxing + ') 与 ' + pB.dayGan + '(' + pB.dayWuxing + ')：' + rel2, s2);

    // 3. 日柱天干五合
    if (GAN_HE[pA.dayGan] === pB.dayGan) add('日干五合', pA.dayGan + pB.dayGan + ' 天干五合（甲己/乙庚/丙辛/丁壬/戊癸）', 15);

    // 4. 日支（夫妻宫）关系
    var rel4 = zhiRelation(pA.dayZhi, pB.dayZhi);
    var s4 = { 'liuhe': 15, 'sanhe': 12, 'same': 5, 'none': 0, 'chong': -15, 'xing': -10, 'hai': -8 }[rel4.key];
    add('日支夫妻宫', '日支 ' + pA.dayZhi + ' 与 ' + pB.dayZhi + '：' + rel4.label, s4);

    // 5. 年柱纳音五行
    var naA = pA.naYin.year, naB = pB.naYin.year;
    // 纳音五行取名称末字（如 山头火→火）
    var nwxA = naA.charAt(naA.length - 1), nwxB = naB.charAt(naB.length - 1);
    var rel5 = wuxingRelation(nwxA, nwxB);
    var s5 = { '我生对方': 8, '对方生我': 8, '比和': 5, '我克对方': 3, '对方克我': -5 }[rel5] || 0;
    add('纳音五行', naA + ' 与 ' + naB + '：' + rel5, s5);

    // 6. 生肖桃花/红鸾互见（乙方桃花支落在甲方命中）
    [pA, pB].forEach(function (p, i) {
      var other = (i === 0) ? pB : pA;
      if (p.taohua.length) {
        var hit = p.taohua.some(function (t) { return other.gz.year.charAt(1) === t || other.gz.day.charAt(1) === t; });
        if (hit) add('桃花互见', (i === 0 ? '甲方' : '乙方') + '命中桃花与对方年/日支相合', 6);
      }
    });

    var total = items.reduce(function (sum, it) { return sum + it.score; }, 50); // 基础分 50
    total = Math.max(5, Math.min(99, total));
    var grade = total >= 80 ? '天作之合' : total >= 65 ? '良缘可期' : total >= 50 ? '缘份中等' : '需要用心经营';
    return { total: total, grade: grade, items: items };
  }

  /* ---------- 单人姻缘要点 ---------- */
  function singlePoints(p) {
    var pts = [];
    var genderTxt = p.gender === '男' ? '财星（妻星）' : '官星（夫星）';
    pts.push({ label: '配偶星', text: genderTxt + '为「' + p.spouseStar.wx + '」，命中 ' + (p.spouseStar.hits.length ? p.spouseStar.hits.join('、') : '未见于天干地支') });
    var rel = wuxingRelation(p.dayWuxing, ZHI_WUXING[p.dayZhi]);
    var relTxt = { '我生对方': '日主生配偶宫，对另一半体贴付出', '对方生我': '配偶宫生日主，易得另一半滋养', '比和': '与日主同气，性情相近', '我克对方': '日主克配偶宫，在关系中偏主导', '对方克我': '配偶宫克日主，受另一半影响较深' }[rel] || '';
    pts.push({ label: '日支配偶宫', text: '日支「' + p.dayZhi + '」（' + ZHI_WUXING[p.dayZhi] + '）为配偶宫，' + relTxt });
    pts.push({ label: '桃花', text: p.taohua.length ? '命中带咸池桃花（' + p.taohua.join('、') + '），异性缘旺' : '四柱未见明显咸池桃花' });
    pts.push({ label: '红鸾天喜', text: '红鸾在' + p.hongluan + '、天喜在' + p.tianxi + '，流年逢之多主婚恋喜事' });
    return pts;
  }

  return {
    paipan: paipan, matchScore: matchScore, singlePoints: singlePoints,
    zhiRelation: zhiRelation, wuxingRelation: wuxingRelation,
    GAN_WUXING: GAN_WUXING, ZHI_WUXING: ZHI_WUXING
  };
})();
window.__engine = Engine;
