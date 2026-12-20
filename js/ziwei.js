(function () {
  // 紫微夫妻宫
  function ziweiSpouse(y, m, d, hour24, gender) {
    var h = (hour24 >= 0) ? hour24 : 12;
    var timeIndex = Math.floor((h + 1) / 2) % 12;
    var r = self.iztro.astro.bySolar(y + '-' + m + '-' + d, timeIndex, gender, true, 'zh-CN');
    var sp = r.palaces.find(function (p) { return p.name === '夫妻'; });
    return {
      soul: r.soul, body: r.body, fiveElements: r.fiveElementsClass,
      spouse: {
        major: sp.majorStars.map(function (s) { return s.name + (s.brightness ? '(' + s.brightness + ')' : ''); }),
        minor: sp.minorStars.map(function (s) { return s.name; }),
        adjective: sp.adjectiveStars ? sp.adjectiveStars.map(function (s) { return s.name; }) : []
      }
    };
  }
  Engine.ziweiSpouse = ziweiSpouse;
})();
