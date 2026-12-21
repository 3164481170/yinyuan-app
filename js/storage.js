// 档案仅包含重算所需的输入，不复制页面 DOM、API 配置或解读。
var Archive = (function () {
  const key = 'yinyuan_archive_v1';
  const types = {match:'双人合婚', single:'单人姻缘', full:'八字全盘', luck:'大运流年', ziwei:'紫微斗数'};
  function requireValid(condition) {
    if (!condition) throw new Error('档案格式错误，请检查文件版本、日期和字段');
  }
  function fields(obj, allowed) {
    requireValid(obj && typeof obj === 'object' && !Array.isArray(obj) &&
      Object.keys(obj).every(k => allowed.includes(k)));
  }
  function person(p) {
    fields(p, ['name','gender','y','m','d','hour','geo']);
    const {name, gender, y, m, d, hour} = p;
    requireValid(typeof name === 'string' && name.length <= 80 && ['男','女'].includes(gender) &&
      [y,m,d,hour].every(Number.isInteger) && hour >= -1 && hour <= 23);
    Almanac.validate(y,m,d);
    const result = {name, gender, y, m, d, hour};
    if (p.geo !== undefined) {
      fields(p.geo, ['minute','latitude','longitude']);
      const {minute,latitude,longitude} = p.geo;
      requireValid(Number.isInteger(minute) && minute >= 0 && minute <= 59 && Number.isFinite(latitude) &&
        Math.abs(latitude) < 90 && Number.isFinite(longitude) && Math.abs(longitude) <= 180 && hour >= 0 && y <= 2050);
      result.geo = {minute,latitude,longitude};
    }
    return result;
  }
  function normalize(row) {
    const {type, label, saved, people, year, date} = row || {};
    const allowed = ['type','label','saved','people'];
    const hasYear = type === 'luck' || (['single','full'].includes(type) && year !== undefined);
    if (hasYear) allowed.push('year');
    if (type === 'ziwei') allowed.push('date');
    fields(row, allowed);
    requireValid(typeof type === 'string' && Object.hasOwn(types, type) &&
      typeof label === 'string' && label.trim() && label.length <= 60 &&
      Number.isSafeInteger(saved) && saved > 0 && saved < 8640000000000000 &&
      Array.isArray(people) && people.length === (type === 'match' ? 2 : 1));
    const clean = {type, label:label.trim(), saved, people:people.map(person)};
    const first = clean.people[0];
    requireValid(type === 'match' ? !!first.geo === !!clean.people[1].geo : !first.geo);
    if (hasYear) {
      requireValid(Number.isInteger(year) && year >= first.y && year <= 2100);
      clean.year = year;
    }
    if (type === 'ziwei') {
      requireValid(typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date) &&
        Almanac.parse(date).toYmd() >= Solar.fromYmd(first.y, first.m, first.d).toYmd());
      clean.date = date;
    }
    return clean;
  }
  function decode(json) {
    if (json.length > 2000000) throw new Error('备份超过 2 MB');
    let data;
    try { data = JSON.parse(json); } catch (_) { throw new Error('无法解析档案 JSON'); }
    fields(data, ['version','records']);
    requireValid(data.version === 1 && Array.isArray(data.records) && data.records.length <= 1000);
    return data.records.map(normalize);
  }
  function encode(records) {
    const json = JSON.stringify({version:1, records:records.map(normalize)});
    if (records.length > 1000 || new Blob([json]).size > 2000000) throw new Error('档案已满，请先备份并整理');
    return json;
  }
  function merge(records, incoming) {
    const index = new Map();
    for (const item of [...records, ...incoming]) {
      const row = normalize(item);
      const identity = JSON.stringify([row.type, row.people, row.year, row.date]);
      if (!index.has(identity)) index.set(identity, row);
    }
    return [...index.values()].sort((a,b) => b.saved - a.saved);
  }
  function read() {
    let json;
    try { json = localStorage.getItem(key); } catch (_) { throw new Error('当前浏览器禁用本机存储，无法读取档案'); }
    return json === null ? [] : decode(json);
  }
  function write(records) {
    const json = encode(records);
    try { localStorage.setItem(key, json); }
    catch (_) { throw new Error('保存失败，请检查本机存储权限或剩余空间'); }
  }
  function clear() {
    try { localStorage.removeItem(key); } catch (_) { throw new Error('无法清除本机档案'); }
  }
  return {types, read, write, clear, encode, decode, merge};
})();
