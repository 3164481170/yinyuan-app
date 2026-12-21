// 在与浏览器相同的全局作用域加载仓库内的两个 UMD 文件。
const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const sandbox = vm.createContext({console});
sandbox.window = sandbox.self = sandbox;
for (const path of ['lib/lunar.js', 'lib/iztro.min.js']) {
  vm.runInContext(fs.readFileSync(__dirname + '/' + path, 'utf8'), sandbox, {filename: path});
}
const lunar = sandbox.Solar.fromYmdHms(1995, 8, 15, 14, 0, 0).getLunar();
const ec = lunar.getEightChar();
const pillars = ['Year', 'Month', 'Day', 'Time'].map(part =>
  ['', 'NaYin', 'ShiShenGan', 'HideGan', 'ShiShenZhi', 'DiShi', 'XunKong', 'WuXing']
    .map(field => ec['get' + part + field]()));
console.table(pillars);
assert.equal(pillars.map(row => row[0]).join(' '), '乙亥 甲申 戊寅 己未');
const yun = ec.getYun(0);
const decade = yun.getDaYun(5)[3];
const year = decade.getLiuNian()[2];
const months = year.getLiuYue();
console.log('起运、大运、小运、流年、流月', yun.getStartSolar().toYmd(), decade.getGanZhi(),
  decade.getXiaoYun()[2].getGanZhi(), year.getYear(), year.getGanZhi(),
  months.map(m => m.getMonthInChinese() + '月' + m.getGanZhi()));
assert.equal(months.length, 12);
assert.equal(year.getGanZhi(), '乙巳');
console.log('流月.getLiuRi', typeof months[0].getLiuRi, '按日查干支', lunar.getDayInGanZhi());
console.log('黄历', lunar.getDayYi(), lunar.getDayJi(), lunar.getDayChongDesc(), lunar.getDaySha(),
  lunar.getZhiXing(), lunar.getDayTianShen(), lunar.getDayTianShenType(), lunar.getDayJiShen(),
  lunar.getDayXiongSha(), lunar.getDayPositionXiDesc(), lunar.getDayPositionCaiDesc(),
  lunar.getTimes().filter(t => t.getTianShenLuck() === '吉').map(t => t.getMinHm() + '-' + t.getMaxHm()));
const chart = sandbox.iztro.astro.bySolar('1995-8-15', 7, '女', true, 'zh-CN');
const names = chart.palaces.map(p => p.name);
console.log('十二宫', names, '夫妻主星', chart.palace('夫妻').majorStars.map(s => s.name));
assert.equal(new Set(names).size, 12);
assert.equal(chart.palace('夫妻').majorStars[0].name, '天相');
const natal = chart.palaces.flatMap(p => [...p.majorStars, ...p.minorStars])
  .filter(s => s.mutagen).map(s => s.name + s.mutagen);
const house = chart.palace('田宅'); // 经 palace() 关联命盘后才能查飞化
console.log('生年四化', natal, '田宅飞入', house.mutagedPlaces().map(p => p.name));
assert.equal(natal.length, 4);
assert.ok(house.selfMutaged(['忌']));
const transit = chart.horoscope('2025-08-15', 6);
for (const key of ['decadal', 'yearly', 'monthly', 'daily']) {
  const scope = transit[key];
  assert.equal(scope.palaceNames.length, 12);
  assert.equal(scope.mutagen.length, 4);
  console.log(scope.name, scope.heavenlyStem + scope.earthlyBranch, names[scope.index], scope.mutagen);
}
for (const file of ['lib/circular-natal.umd.js', 'js/almanac.js', 'js/astro.js']) {
  vm.runInContext(fs.readFileSync(__dirname + '/' + file, 'utf8'), sandbox, {filename:file});
}
const location = {minute:30, latitude:39.9, longitude:116.4};
const west = sandbox.Astro.natal({y:1995, m:8, d:15, hour:14}, location);
assert.equal(west.points.sun.sign, '狮子座');
assert.equal(west.points.moon.sign, '白羊座');
assert.equal(west.points.asc.sign, '射手座');
assert.equal(Object.keys(west.points).length, 11);
assert.ok(west.major.includes('太阳 合 金星'));
assert.ok(Math.abs(west.points.mars.deg - 195.159) < 0.1);
const early = new sandbox.CircularNatal.Origin({year:1900, month:7, date:15, hour:14, ...location});
assert.ok(Math.abs(early.julianDate - 2415246.7708333) < 0.00001);
console.log('MARK astro=PASS');
for (const name of ['divination','storage']) {
  vm.runInContext(fs.readFileSync(__dirname + '/js/' + name + '.js','utf8'), sandbox);
}
const gua = sandbox.Divination;
const all = new Set();
for (let a=1; a<=8; a++) for (let b=1; b<=8; b++) for (let c=1; c<=6; c++) {
  const {original, changed, mutual, line} = gua.byNumbers(a,b,c);
  all.add(original.name);
  assert.ok(original.text && original.note);
  assert.equal(line, c);
  assert.ok(original.lines.every((bit,i) => changed.lines[i] === (i === c-1 ? 1-bit : bit)));
  assert.equal(mutual.lines.join(''), [1,2,3,2,3,4].map(i=>original.lines[i]).join(''));
}
assert.equal(all.size,64);
assert.equal(gua.byTime(2024,2,10,0).original.name,'剥');
assert.equal(gua.byTime(2024,2,10,0).changed.name,'蒙');
assert.equal(gua.byNumbers(8,8,6).changed.name,'剥');
assert.equal(gua.byNumbers(1,1,1).changed.name,'姤');
assert.throws(()=>gua.byNumbers(0,3));
console.log('MARK divination=PASS (384 combinations)');
const archives = sandbox.Archive;
sandbox.Blob = Blob;
const record = {type:'match',label:'样例',saved:1,people:['男','女'].map(gender =>
  ({name:'甲',gender,y:1995,m:8,d:15,hour:14,geo:location}))};
const encoded = archives.encode([record]);
const parsed = archives.decode(encoded);
assert.equal(archives.merge(parsed,parsed).length,1);
assert.equal(archives.encode(parsed),encoded);
for (const invalid of [{version:2,records:[]}, {version:1,records:[record,{...record,key:'mock'}]},
  {version:1,records:[{...record,people:record.people.map(p=>({...p,geo:{...p.geo,latitude:99}}))}]}]) {
  assert.throws(()=>archives.decode(JSON.stringify(invalid)));
}
assert.ok(gua.conflicts(gua.byNumbers(1,1,1),'本卦：**坤卦**'));
console.log('MARK archive=PASS');
// 精确到库返回的交节秒，区分按日换年与按时刻换年。
vm.runInContext(fs.readFileSync(__dirname + '/js/bazi.js','utf8'), sandbox);
const engine = sandbox.Engine;
const instant = second => sandbox.Solar.fromYmdHms(2024,2,4,16,26,second).getLunar().getYearInGanZhiExact();
assert.equal(instant(52), '癸卯');
assert.equal(instant(53), '甲辰');
const branches = Array.from('子丑寅卯辰巳午未申酉戌亥');
const totals = {};
for (const a of branches) for (const b of branches) {
  const status = engine.taiSuiStatus(a,b);
  assert.deepEqual(status, engine.taiSuiStatus(b,a));
  assert.equal(status.类型.length, new Set(status.类型).size);
  for (const k of status.类型) totals[k] = (totals[k] || 0) + 1;
}
assert.deepEqual(totals, {值太岁:12, 冲太岁:12, 刑太岁:18, 害太岁:12, 破太岁:12, 正常:92});
const edge = engine.taiSui(engine.paipan(2024,2,4,17,'女'),2100);
assert.equal(edge.六年[5].干支, '乙丑');
console.log('MARK taiSui=PASS (144 branch pairs, Li Chun, 2105)');
console.log('MARK probe=PASS');
