var Almanac = (function () {
  const scenes = {
    订婚: ['订盟', '纳采'], 领证: ['嫁娶'], 嫁娶: ['嫁娶'],
    搬家: ['移徙', '入宅'], 签约: ['立券', '交易']
  };
  function validate(y, m, d) {
    const dt = new Date(Date.UTC(y, m - 1, d));
    if (!(y >= 1900 && y <= 2100 && dt.getUTCFullYear() === y &&
      dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d)) {
      throw new Error('请填写 1900 至 2100 年间有效的公历日期');
    }
  }
  function parse(date) {
    const parts = date.split('-').map(Number);
    validate(...parts);
    return Solar.fromYmd(...parts);
  }
  function day(date) {
    const l = parse(date).getLunar();
    const hours = l.getTimes().filter(t => t.getTianShenLuck() === '吉')
      .map(t => t.getGanZhi() + ' ' + t.getMinHm() + '–' + t.getMaxHm());
    return {
      date, lunar: l.toString(), weekday: l.getWeekInChinese(), term: l.getJieQi(),
      gz: l.getDayInGanZhi(), yi: l.getDayYi(), ji: l.getDayJi(),
      good: l.getDayJiShen(), bad: l.getDayXiongSha(),
      clash: '冲' + l.getDayChongDesc() + ' 煞' + l.getDaySha(),
      officer: l.getZhiXing(), deity: l.getDayTianShen(), path: l.getDayTianShenType(),
      joy: l.getDayPositionXiDesc(), fortune: l.getDayPositionCaiDesc(), hours
    };
  }
  function search(start, scene, days) {
    const from = parse(start);
    const terms = scenes[scene];
    if (!terms || ![7, 15, 30].includes(days)) throw new Error('请检查择吉条件');
    const candidates = [];
    let end;
    for (let i = 0; i < days; i++) {
      const solar = from.next(i);
      if (solar.toYmd() > '2100-12-31') break;
      end = solar.toYmd();
      const l = solar.getLunar();
      const yi = l.getDayYi(), ji = l.getDayJi();
      const hits = terms.filter(t => yi.includes(t));
      if (hits.length && !terms.some(t => ji.includes(t)) && !ji.includes('诸事不宜')) {
        candidates.push({ date: end, hits, weekday: l.getWeekInChinese(), clash: l.getDayChongDesc() });
      }
    }
    return { start, end, scene, terms, candidates };
  }
  return { validate, parse, day, scenes, search };
})();
