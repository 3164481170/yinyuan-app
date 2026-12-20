var Almanac = (function () {
  function validate(y, m, d) {
    if (!(y >= 1900 && y <= 2100 && m >= 1 && m <= 12 && d >= 1 && d <= 31)) throw new Error('日期不合法，请检查年月日');
    var dt = new Date(y, m - 1, d);
    if (dt.getFullYear() !== y || dt.getMonth() !== m - 1 || dt.getDate() !== d) throw new Error('日期不存在，请检查');
  }
  return { validate: validate };
})();
