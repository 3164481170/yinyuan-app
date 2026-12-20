var AI = (function () {
  var $ = function (id) { return document.getElementById(id); };
  /* ---------- 设置 ---------- */
  var cfg = JSON.parse(localStorage.getItem('yinyuan_cfg') || '{}');
  $('cfg-url').value = cfg.url || '';
  $('cfg-key').value = cfg.key || '';
  $('cfg-model').value = cfg.model || '';
  function saveCfg() {
    cfg = { url: $('cfg-url').value.trim().replace(/\/+$/, ''), key: $('cfg-key').value.trim(), model: $('cfg-model').value.trim() };
    localStorage.setItem('yinyuan_cfg', JSON.stringify(cfg));
    $('cfg-status').textContent = '✓ 已保存';
    setTimeout(function () { $('cfg-status').textContent = ''; }, 2000);
  }
  $('btn-save').addEventListener('click', saveCfg);
  $('btn-test').addEventListener('click', function () {
    saveCfg();
    var st = $('cfg-status'); st.className = 'status'; st.textContent = '测试中…';
    fetch(cfg.url + '/chat/completions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + cfg.key },
      body: JSON.stringify({ model: cfg.model, messages: [{ role: 'user', content: '你好' }], max_tokens: 5 })
    }).then(function (r) {
      if (r.ok) { st.textContent = '✓ 连接成功'; }
      else { st.className = 'status err'; st.textContent = '✗ HTTP ' + r.status; }
    }).catch(function (e) { st.className = 'status err'; st.textContent = '✗ ' + e.message; });
  });

  /* ---------- LLM 流式调用 ---------- */
  var currentAbort = null;
  function askLLM(contextData, question, outputEl, statusEl, doneCb) {
    if (!cfg.url || !cfg.model) {
      statusEl.className = 'status err';
      statusEl.textContent = '未配置 API，请先到「API 设置」填写接口地址与模型名（确定性排盘与打分不受影响）。';
      return;
    }
    statusEl.className = 'status'; statusEl.textContent = '正在请求模型…';
    var system = '你是精通八字命理与紫微斗数的姻缘分析师。用户会给你一份由程序确定性排盘并按传统规则打分的数据，请基于这些数据解读，禁止编造或修改任何干支、星曜数据。语言自然通俗、有温度，避免危言耸听，结尾给出积极务实的建议。用 Markdown 格式输出，篇幅 500-800 字。开头声明内容仅供娱乐参考。';
    var body = {
      model: cfg.model, stream: true, temperature: 0.7,
      messages: [
        { role: 'system', content: system },
        { role: 'user', content: question + '\n\n【排盘数据（JSON）】\n' + JSON.stringify(contextData, null, 1) }
      ]
    };
    currentAbort = new AbortController();
    outputEl.innerHTML = '';
    fetch(cfg.url + '/chat/completions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + cfg.key },
      body: JSON.stringify(body),
      signal: currentAbort.signal
    }).then(function (res) {
      if (!res.ok) throw new Error('HTTP ' + res.status + ' ' + res.statusText);
      var reader = res.body.getReader(), dec = new TextDecoder(), buf = '', raw = '';
      function pump() {
        return reader.read().then(function (r) {
          if (r.done) {
            statusEl.textContent = '✓ 分析完成';
            if (doneCb) doneCb();
            return;
          }
          buf += dec.decode(r.value, { stream: true });
          var lines = buf.split('\n'); buf = lines.pop();
          lines.forEach(function (line) {
            line = line.trim();
            if (!line || line.indexOf('data:') !== 0) return;
            var payload = line.slice(5).trim();
            if (payload === '[DONE]') return;
            try {
              var j = JSON.parse(payload);
              var delta = j.choices && j.choices[0] && j.choices[0].delta && j.choices[0].delta.content;
              if (delta) { raw += delta; outputEl.innerHTML = miniMD(raw) + '<span class="cursor"></span>'; }
            } catch (e) { /* 忽略不完整行 */ }
          });
          return pump();
        });
      }
      return pump();
    }).catch(function (e) {
      if (e.name === 'AbortError') { statusEl.textContent = '已停止'; }
      else { statusEl.className = 'status err'; statusEl.textContent = '请求失败：' + e.message; }
    });
  }

  // 极简 Markdown 渲染
  function esc(s) { return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
  function miniMD(md) {
    var lines = esc(md).split('\n'), out = [], inUL = false;
    lines.forEach(function (ln) {
      ln = ln.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
      if (/^#{1,4}\s/.test(ln)) {
        if (inUL) { out.push('</ul>'); inUL = false; }
        out.push('<h3>' + ln.replace(/^#{1,4}\s*/, '') + '</h3>');
      } else if (/^[-*]\s/.test(ln)) {
        if (!inUL) { out.push('<ul>'); inUL = true; }
        out.push('<li>' + ln.replace(/^[-*]\s*/, '') + '</li>');
      } else if (ln.trim() === '') {
        if (inUL) { out.push('</ul>'); inUL = false; }
      } else {
        if (inUL) { out.push('</ul>'); inUL = false; }
        out.push('<p>' + ln + '</p>');
      }
    });
    if (inUL) out.push('</ul>');
    return out.join('');
  }

  return { ask: askLLM, stop: function () { if (currentAbort) currentAbort.abort(); } };
})();
