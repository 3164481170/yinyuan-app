(function () {
  const transforms = ['禄', '权', '科', '忌'];
  const topics = {
    命宫: '个性与处事方式', 兄弟: '手足与同辈支持', 夫妻: '亲密关系与相处模式',
    子女: '亲子关系与养育', 财帛: '收入与理财习惯', 疾厄: '作息与身心调适',
    迁移: '出行与环境适应', 仆役: '交友与合作', 官禄: '事业方向与工作方式',
    田宅: '居所与家庭环境', 福德: '精神需求与休闲', 父母: '长辈关系与支持'
  };
  function chart(y, m, d, hour, gender) {
    // 延续原应用的子时口径，23 时与 0 时都按当日子时排盘。
    const index = Math.floor(((hour < 0 ? 12 : hour) + 1) / 2) % 12;
    return self.iztro.astro.bySolar([y, m, d].join('-'), index, gender, true, 'zh-CN');
  }
  function starName(s) {
    return s.name + (s.brightness ? '(' + s.brightness + ')' : '');
  }
  function summary(r) {
    const sp = r.palace('夫妻');
    return {
      soul: r.soul, body: r.body, fiveElements: r.fiveElementsClass,
      spouse: {
        major: sp.majorStars.map(starName),
        minor: sp.minorStars.map(s => s.name),
        adjective: sp.adjectiveStars.map(s => s.name)
      }
    };
  }
  Engine.ziweiSpouse = (...args) => summary(chart(...args));

  Engine.ziwei = function ({ y, m, d, hour, gender }, date) {
    const r = chart(y, m, d, hour, gender);
    const natal = {};
    const palaces = r.palaces.map(({name}) => {
      const p = r.palace(name);
      const stars = [...p.majorStars, ...p.minorStars];
      for (const star of stars) {
        if (star.mutagen) natal[star.mutagen] = star.name;
      }
      const flies = p.mutagedPlaces().map((target, i) => ({
        type: transforms[i], to: target.name, self: p.selfMutaged([transforms[i]])
      }));
      return {
        name, topic: topics[name], gz: p.heavenlyStem + p.earthlyBranch,
        body: p.isBodyPalace, range: p.decadal.range,
        major: p.majorStars.map(starName), minor: p.minorStars.map(starName),
        other: p.adjectiveStars.map(s => s.name), flies
      };
    });
    const h = r.horoscope(date, 6);
    const scopes = ['decadal', 'yearly', 'monthly', 'daily'].map(key => {
      const v = h[key];
      // 超出本命十二大限时，库会返回 index=-1 和占位干支，不能当作实盘。
      if (!palaces[v.index]) return null;
      return {
        name: v.name, gz: v.heavenlyStem + v.earthlyBranch,
        at: palaces[v.index].name, names: v.palaceNames,
        changes: Object.fromEntries(transforms.map((t, i) => [t, v.mutagen[i]]))
      };
    }).filter(Boolean);
    return { ...summary(r), birth: r.solarDate, gender, hourKnown: hour >= 0, time: r.time,
      date, palaces, natal, scopes };
  };
})();
