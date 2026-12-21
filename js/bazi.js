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
  const XING_GROUPS = ['子卯','寅巳申','丑戌未'];
  const ZHI_PO = {子:'酉',酉:'子',丑:'辰',辰:'丑',寅:'亥',亥:'寅',卯:'午',午:'卯',巳:'申',申:'巳',未:'戌',戌:'未'};
  var ZHI_ORDER = '子丑寅卯辰巳午未申酉戌亥';
  // 桃花（咸池）：申子辰见酉、寅午戌见卯、巳酉丑见午、亥卯未见子
  var TAOHUA = { '申':'酉','子':'酉','辰':'酉','寅':'卯','午':'卯','戌':'卯','巳':'午','酉':'午','丑':'午','亥':'子','卯':'子','未':'子' };
  var SHENGXIAO = ['鼠','牛','虎','兔','龙','蛇','马','羊','猴','鸡','狗','猪'];

  function zhiIdx(z) { return ZHI_ORDER.indexOf(z); }
  function sameSet(a, b) {
    return SANHE_SETS.some(function (s) { return s.indexOf(a) > -1 && s.indexOf(b) > -1; });
  }
  // 刑按两支相见即可论，双向判断。六合与破、刑与冲害等可以同时成立。
  function branchRelations(a, b) {
    if (zhiIdx(a) < 0 || zhiIdx(b) < 0 || a.length !== 1 || b.length !== 1) throw new Error('地支无效');
    const keys = [];
    if (a === b) keys.push('same');
    if (ZHI_CHONG[a] === b) keys.push('chong');
    if (a === b ? '辰午酉亥'.includes(a) : XING_GROUPS.some(group => group.includes(a) && group.includes(b))) keys.push('xing');
    if (ZHI_HAI[a] === b) keys.push('hai');
    if (ZHI_PO[a] === b) keys.push('po');
    if (ZHI_LIUHE[a] === b) keys.push('liuhe');
    if (a !== b && sameSet(a, b)) keys.push('sanhe');
    return keys;
  }

  const RELATIONS = {
    same:['相同',0], chong:['六冲',-1], xing:['相刑',-1], hai:['相害',-1],
    po:['相破',0], liuhe:['六合',1], sanhe:['三合',1], none:['无特殊',0]
  };
  // 旧合婚及趋势只取一项，刑仅计子卯，保持原有计分口径。
  function zhiRelation(a, b) {
    const keys = branchRelations(a,b);
    const key = ['same','liuhe','sanhe','chong','xing','hai'].find(k =>
      keys.includes(k) && (k !== 'xing' || '子卯'.includes(a))) || 'none';
    const [label, score] = RELATIONS[key];
    return {key, label, score};
  }

  const TAI_SUI = {
    same:['值太岁','年支相同，传统称本命年，寓意回顾与更新。'],
    chong:['冲太岁','两支相冲，常取变化、调整之意。'],
    xing:['刑太岁','地支相刑，传统上提醒留意分寸与约束。'],
    hai:['害太岁','两支相害，常借指误会与隐性的摩擦。'],
    po:['破太岁','两支相破，常借指原有安排需要修整。']
  };
  function taiSuiStatus(birth, annual) {
    const hits = branchRelations(birth, annual).filter(k => TAI_SUI[k]);
    if (!hits.length) return {类型:['正常'], 说明:'未遇值、冲、刑、害、破。'};
    return {
      类型:hits.map(k => TAI_SUI[k][0]),
      说明:hits.map(k => k === 'xing' && birth === annual ?
        birth + annual + '自刑，传统上提醒避免自我苛责。' : TAI_SUI[k][1]).join('')
    };
  }

  // 按交节时刻取出生年柱和各年立春后的年干支，不能用春节生肖代替。
  const springYears = new Map();
  function springYear(year) {
    if (!springYears.has(year)) {
      const term = Solar.fromYmd(year, 7, 1).getLunar().getJieQiTable()['立春'];
      const gz = term.getLunar().getYearInGanZhiExact();
      springYears.set(year, {年份:year, 立春:term.toYmdHms(), 干支:gz, 地支:gz[1]});
    }
    return springYears.get(year);
  }

  function taiSui(base, selected) {
    const [y,m,d] = base.solar.split('-').map(Number);
    if (!Number.isInteger(selected) || selected < y || selected > 2100) throw new Error('查询年份请选择出生年至 2100 年');
    const birthTerm = springYear(y).立春;
    const boundary = birthTerm.startsWith(Solar.fromYmd(y,m,d).toYmd());
    const years = Array.from({length:6}, (_, i) => {
      const start = springYear(selected + i);
      const day = branchRelations(base.dayZhi, start.地支).map(k => {
        if (k === 'xing' && base.dayZhi === start.地支) return '自刑';
        return k === 'sanhe' ? '同属三合局' : RELATIONS[k][0];
      });
      return {...start, ...taiSuiStatus(base.yearZhi, start.地支), 日支关系:day};
    });
    return {口径:'按立春换太岁', 出生年柱:base.gz.year, 出生年支:base.yearZhi, 日支:base.dayZhi,
      边界提示:boundary ? '出生当天 ' + birthTerm.slice(11) + ' 立春。' +
        (base.hourKnown ? '按所选整点排盘' : '暂按中午 12 点排盘') + '，请核对交节前后。' : '',
      起始年:selected, 六年:years};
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
    var gz = { year: lunar.getYearInGanZhiExact(), month: ec.getMonth(), day: ec.getDay(), time: ec.getTime() };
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
  // 保留原始排盘用于合婚。个人解读不把午时代算的命中项当成出生事实。
  function elementLink(a, b) {
    return {
      '我生对方': a + '生' + b, '对方生我': b + '生' + a,
      '我克对方': a + '克' + b, '对方克我': b + '克' + a, '比和': '同属' + a
    }[wuxingRelation(a, b)];
  }

  function relationshipFacts(p) {
    const {dayWuxing: a, dayZhi: z, spouseStar: star} = p;
    const b = ZHI_WUXING[z];
    const themes = {
      '我生对方':'日主生配偶宫，传统上侧重看自己如何投入关系',
      '对方生我':'配偶宫生日主，传统上侧重看从关系中得到的支持',
      '我克对方':'日主克配偶宫，传统上侧重看自己如何影响相处节奏',
      '对方克我':'配偶宫克日主，传统上侧重看关系中的责任与约束',
      '比和':'日主与配偶宫同气，传统上侧重看彼此的相似之处'
    };
    const branches = [p.yearZhi, p.gz.month[1], z];
    if (p.hourKnown) branches.push(p.gz.time[1]);
    return {
      日支五行: b, 日主与日支: elementLink(a, b), 配偶宫取象: themes[wuxingRelation(a,b)],
      配偶星: {
        取法: p.gender === '男' ? '日主所克的五行为财星' : '克日主的五行为官杀',
        五行: star.wx, 位置: star.hits.filter(hit => p.hourKnown || !hit.startsWith('时'))
      },
      桃花: p.taohua.filter(t => branches.includes(t)),
      红鸾: p.hongluan, 天喜: p.tianxi
    };
  }

  function singlePoints(p) {
    const facts = relationshipFacts(p);
    const star = facts.配偶星;
    return [
      {label:'配偶星', text:star.取法 + '，本盘取' + star.五行 + '。' +
        (star.位置.join('、') || '按本页查法，已知位置未见明字')},
      {label:'日支配偶宫', text:'日支「' + p.dayZhi + '」属' + facts.日支五行 +
        '，和日主' + p.dayGan + p.dayWuxing + '的关系为' + facts.日主与日支 + '。'},
      {label:'桃花', text:facts.桃花.length ? '咸池桃花见' + facts.桃花.join('、') : '已知地支未见咸池桃花'},
      {label:'红鸾天喜', text:'依年支' + p.yearZhi + '查得红鸾在' + p.hongluan + '、天喜在' + p.tianxi + '。'}
    ];
  }

  // 以年支或日支所属三合局查其余地支。顺序与 SANHE_SETS 保持一致。
  function stars(year, day, branch) {
    const groups = [year, day].map(z => SANHE_SETS.findIndex(set => set.includes(z)));
    const rules = { 桃花: '酉子卯午', 驿马: '寅巳申亥', 华盖: '辰未戌丑', 将星: '子卯午酉' };
    return Object.keys(rules).filter(key => groups.some(i => rules[key][i] === branch));
  }

  // 十神名称直接来自 lunar，只补充对照日主时的五行与阴阳关系。
  function stemLink(day, stem) {
    const polarity = g => '甲丙戊庚壬'.includes(g) ? '阳' : '阴';
    const a = GAN_WUXING[day], b = GAN_WUXING[stem];
    return day + '为' + polarity(day) + a + '，' + stem + '为' + polarity(stem) + b +
      '，' + elementLink(a, b) + '，' + (polarity(day) === polarity(stem) ? '阴阳相同' : '阴阳相异');
  }

  // 保留每次出现的位置。月、日两柱即使同支也分别计入，次数不代表旺衰。
  function chartSummary(rows) {
    const gods = {}, symbols = {}, links = [];
    const record = (group, key, where) => (group[key] ||= []).push(where);
    const day = rows[2].gz[1];
    for (const row of rows) {
      const place = row.label[0], branch = row.gz[1];
      if (row.label !== '日柱') record(gods, row.god, place + '干' + row.gz[0]);
      for (const item of row.hidden) {
        const [stem, god] = item.split('·');
        record(gods, god, place + '支' + branch + '藏' + stem);
      }
      for (const star of row.stars) record(symbols, star, row.label);
      if (row.label === '日柱') continue;
      const rel = zhiRelation(day, branch);
      if (rel.key === 'none') continue;
      const title = rel.key === 'sanhe' ? '同属三合局' : rel.label;
      links.push('日支' + day + '与' + place + '支' + branch + (rel.key === 'same' ? '相同' : title));
    }
    const n = name => gods[name]?.length || 0;
    const counts = {官杀:n('正官') + n('七杀'), 食伤:n('食神') + n('伤官'), 财星:n('正财') + n('偏财')};
    return {十神位置:gods, 十神计数:counts, 神煞位置:symbols, 日支关系:links};
  }

  function fullChart(person, selected) {
    const { y, m, d, hour, gender } = person;
    const base = paipan(y, m, d, hour, gender);
    const ec = Solar.fromYmdHms(y, m, d, hour < 0 ? 12 : hour, 0, 0).getLunar().getEightChar();
    const pillars = ['Year', 'Month', 'Day', 'Time'].map((part, i) => {
      const read = field => ec['get' + part + field]();
      const gz = read('');
      const wx = read('WuXing');
      const hiddenGods = read('ShiShenZhi');
      return {
        label: '年月日时'[i] + '柱', gz, wx, god: read('ShiShenGan'),
        hidden: read('HideGan').map((stem, j) => stem + '·' + hiddenGods[j]),
        phase: read('DiShi'), void: read('XunKong'),
        stars: stars(base.yearZhi, base.dayZhi, gz[1])
      };
    });
    const known = base.hourKnown ? pillars : pillars.slice(0, 3);
    const elements = { 木: 0, 火: 0, 土: 0, 金: 0, 水: 0 };
    for (const p of known) for (const type of p.wx) elements[type]++;
    const summary = chartSummary(known);
    const {官杀:office, 食伤:output, 财星:wealth} = summary.十神计数;
    const traits = {木:'生长与规划', 火:'热情与表达', 土:'稳定与承诺', 金:'原则与决断', 水:'观察与应变'};
    const insights = {
      性格: base.dayGan + '日主属' + base.dayWuxing + '，传统意象侧重' + traits[base.dayWuxing] + '。可对照自己面对变化时的习惯。',
      事业: '官杀 ' + office + ' 处，食伤 ' + output + ' 处。' +
        (office > output ? '可尝试承担协调职责，用清晰的分工推进计划。' :
          office < output ? '可从表达与创作入手，用具体作品展示能力。' : '可兼顾自主探索与团队协作，定期回顾目标。'),
      财运: '正偏财共 ' + wealth + ' 处。' + (wealth ? '可梳理收支来源，分开日常开销与长期储蓄。' : '财星未显不代表收入低，适合从记录实际现金流开始。')
    };
    const chart = { base, pillars, elements, insights, summary };
    if (selected !== undefined) chart.taiSui = taiSui(base, selected);
    return chart;
  }

  function timeline(person, selected) {
    const { y, m, d, hour, gender } = person;
    if (!Number.isInteger(selected) || selected < y || selected > 2100) throw new Error('流年请选择出生年至 2100 年');
    const base = paipan(y, m, d, hour, gender);
    const ec = Solar.fromYmdHms(y, m, d, hour < 0 ? 12 : hour, 0, 0).getLunar().getEightChar();
    const yun = ec.getYun(gender === '男' ? 1 : 0);
    const periods = yun.getDaYun(3 + Math.ceil((selected - y) / 10))
      .filter(v => v.getEndYear() >= v.getStartYear());
    const i = periods.findIndex(v => v.getStartYear() <= selected && selected <= v.getEndYear());
    const nearby = periods.slice(Math.max(0, i - 1), i + 2);
    const decades = nearby.map(v => ({
      start: v.getStartYear(), end: v.getEndYear(), gz: v.getGanZhi() || '起运前',
      selected: v === periods[i]
    }));
    function hint(gz) {
      const z = gz[1];
      const rel = zhiRelation(base.dayZhi, z);
      const flags = [];
      if (z === base.hongluan) flags.push('红鸾');
      if (z === base.tianxi) flags.push('天喜');
      if (z === TAOHUA[base.dayZhi] || z === TAOHUA[base.yearZhi]) flags.push('桃花');
      if (rel.key === 'sanhe') flags.push('与日支同属三合局');
      else if (rel.key !== 'none') flags.push('与日支' + rel.label);
      return flags;
    }
    let months;
    const years = [];
    for (const period of nearby) {
      const minor = period.getXiaoYun();
      period.getLiuNian().forEach((item, index) => {
        const year = item.getYear();
        if (Math.abs(year - selected) > 3 || year > 2100) return;
        const gz = item.getGanZhi();
        const flags = hint(gz);
        if (period.getIndex() && year === period.getStartYear()) flags.unshift('交运年');
        // 以日支为参照，沿用 zhiRelation 的 -1、0、+1 规则，起运前大运项为 0。
        const annual = zhiRelation(base.dayZhi, gz[1]).score;
        const decade = period.getIndex() ? zhiRelation(base.dayZhi, period.getGanZhi()[1]).score : 0;
        years.push({ year, gz, minor: minor[index].getGanZhi(), flags,
          trend: {annual, decade, total: annual + decade} });
        if (year === selected) {
          months = item.getLiuYue().map(v => {
            const gz = v.getGanZhi();
            return { month: v.getMonthInChinese() + '月', gz, flags: hint(gz) };
          });
        }
      });
    }
    return { base, selected, taiSui:taiSui(base, selected), start: yun.getStartSolar().toYmd(), forward: yun.isForward(), decades, years, months };
  }

  return {
    fullChart, timeline, branchRelations, taiSuiStatus, taiSui, stemLink, elementLink, relationshipFacts,
    paipan: paipan, matchScore: matchScore, singlePoints: singlePoints,
    zhiRelation: zhiRelation, wuxingRelation: wuxingRelation,
    GAN_WUXING: GAN_WUXING, ZHI_WUXING: ZHI_WUXING
  };
})();
window.__engine = Engine;
