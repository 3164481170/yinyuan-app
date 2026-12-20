// 热带黄道，地心近似黄经。轨道参数为 JPL 1800–2050 表的 J2000 元素及每世纪变化量。
// 依次为半长轴、偏心率、倾角、平黄经、近日点黄经、升交点黄经。冥王星取旧版附行。
var Astro = (function () {
  const elements = {
    mercury: [0.38709927, 0.20563593, 7.00497902, 252.25032350, 77.45779628, 48.33076593,
      0.00000037, 0.00001906, -0.00594749, 149472.67411175, 0.16047689, -0.12534081],
    venus: [0.72333566, 0.00677672, 3.39467605, 181.97909950, 131.60246718, 76.67984255,
      0.00000390, -0.00004107, -0.00078890, 58517.81538729, 0.00268329, -0.27769418],
    earth: [1.00000261, 0.01671123, -0.00001531, 100.46457166, 102.93768193, 0.0,
      0.00000562, -0.00004392, -0.01294668, 35999.37244981, 0.32327364, 0.0],
    mars: [1.52371034, 0.09339410, 1.84969142, -4.55343205, -23.94362959, 49.55953891,
      0.00001847, 0.00007882, -0.00813131, 19140.30268499, 0.44441088, -0.29257343],
    jupiter: [5.20288700, 0.04838624, 1.30439695, 34.39644051, 14.72847983, 100.47390909,
      -0.00011607, -0.00013253, -0.00183714, 3034.74612775, 0.21252668, 0.20469106],
    saturn: [9.53667594, 0.05386179, 2.48599187, 49.95424423, 92.59887831, 113.66242448,
      -0.00125060, -0.00050991, 0.00193609, 1222.49362201, -0.41897216, -0.28867794],
    uranus: [19.18916464, 0.04725744, 0.77263783, 313.23810451, 170.95427630, 74.01692503,
      -0.00196176, -0.00004397, -0.00242939, 428.48202785, 0.40805281, 0.04240589],
    neptune: [30.06992276, 0.00859048, 1.77004347, -55.12002969, 44.96476227, 131.78422574,
      0.00026291, 0.00005105, 0.00035372, 218.45945325, -0.32241464, -0.00508664],
    pluto: [39.48211675, 0.24882730, 17.14001206, 238.92903833, 224.06891629, 110.30393684,
      -0.00031596, 0.00005170, 0.00004818, 145.20780515, -0.04062942, -0.01183482]
  };
  const names = {sun:'太阳', moon:'月亮', mercury:'水星', venus:'金星', mars:'火星', jupiter:'木星',
    saturn:'土星', uranus:'天王星', neptune:'海王星', pluto:'冥王星', asc:'上升'};
  const signs = '白羊 金牛 双子 巨蟹 狮子 处女 天秤 天蝎 射手 摩羯 水瓶 双鱼'.split(' ');
  const aspects = {conjunction:'合', sextile:'六合', square:'刑', trine:'拱', opposition:'冲'};
  const rad = Math.PI / 180;
  const wrap = x => (x % 360 + 360) % 360;
  function position(key, t) {
    const row = elements[key];
    const [a, e, inc, L, peri, node] = row.slice(0, 6).map((v, i) => v + t * row[i + 6]);
    const mean = wrap(L - peri) * rad;
    let E = mean;
    for (let i = 0; i < 8; i++) E -= (E - e * Math.sin(E) - mean) / (1 - e * Math.cos(E));
    const x = a * (Math.cos(E) - e), y = a * Math.sqrt(1 - e * e) * Math.sin(E);
    const w = (peri - node) * rad, n = node * rad;
    const u = x * Math.cos(w) - y * Math.sin(w);
    const v = (x * Math.sin(w) + y * Math.cos(w)) * Math.cos(inc * rad);
    return [u * Math.cos(n) - v * Math.sin(n), u * Math.sin(n) + v * Math.cos(n)];
  }
  function longitude(key, t, earth) {
    if (key === 'sun') return wrap(ShouXingUtil.saLon(t, -1) / rad);
    if (key === 'moon') return wrap((ShouXingUtil.mLon(t, -1) + ShouXingUtil.nutationLon2(t) - 3.4e-6) / rad);
    const [x, y] = position(key, t);
    // 地心向量加一阶岁差，转至当日黄道。
    return wrap(Math.atan2(y - earth[1], x - earth[0]) / rad + 1.397 * t);
  }
  function natal({y, m, d, hour}, {minute, latitude, longitude: lon}) {
    Almanac.validate(y, m, d);
    if (!Number.isInteger(hour) || hour < 0 || hour > 23) throw new Error('请为双方填写出生小时，未知时不推算上升');
    if (y > 2050) throw new Error('西方对照仅支持 1900–2050 年');
    if (!Number.isInteger(minute) || minute < 0 || minute > 59 ||
        !Number.isFinite(latitude) || Math.abs(latitude) >= 90 || !Number.isFinite(lon) || Math.abs(lon) > 180)
      throw new Error('请完整填写双方的分钟、纬度和经度，纬度须在两极之间');
    const origin = new CircularNatal.Origin({year:y, month:m-1, date:d, hour, minute, latitude, longitude:lon});
    if (origin.localTime.hour() !== hour || origin.localTime.minute() !== minute || origin.localTime.date() !== d)
      throw new Error('当地时间遇到夏令时跳时，请核对出生时刻');
    const days = origin.julianDate - 2451545;
    const t = (days + ShouXingUtil.dtT(days)) / 36525;
    const earth = position('earth', t);
    const keys = Object.keys(names).filter(k => k !== 'asc');
    const bodies = keys.map(key => ({key, position:{apparentLongitude:longitude(key, t, earth)}}));
    const h = new CircularNatal.Horoscope({origin, bodies, houseSystem:'whole-sign', zodiac:'tropical',
      aspectTypes:['major'], aspectPoints:keys, aspectWithPoints:keys});
    const points = {};
    function add(key, deg) {
      if (!Number.isFinite(deg)) throw new Error('当前坐标无法确定星位');
      const value = wrap(deg);
      points[key] = {name:names[key], deg:value, sign:signs[Math.floor(value / 30)] + '座',
        degree:Math.floor(value % 30 * 10) / 10};
    }
    for (const b of h.CelestialBodies.all) add(b.key, b.ChartPosition.Ecliptic.DecimalDegrees);
    add('asc', h.Ascendant.ChartPosition.Ecliptic.DecimalDegrees);
    const major = h.Aspects.all.filter(v => aspects[v.aspectKey]).map(v =>
      names[v.point1Key] + ' ' + aspects[v.aspectKey] + ' ' + names[v.point2Key]);
    return {points, major, zone:origin.timezone.name, offset:origin.localTime.format('Z')};
  }

  function compare(a, b) {
    const matches = [];
    const angles = [[0,'合'], [60,'六合'], [90,'刑'], [120,'拱'], [180,'冲']];
    for (const x of Object.values(a.points)) {
      for (const y of Object.values(b.points)) {
        const gap = Math.abs(x.deg - y.deg);
        for (const [angle, label] of angles) {
          const orb = Math.abs(Math.min(gap, 360 - gap) - angle);
          if (orb <= 5) matches.push({a:x.name, b:y.name, label, orb});
        }
      }
    }
    return matches.sort((x, y) => x.orb - y.orb);
  }
  return {natal, compare};
})();
