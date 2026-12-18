/**
 * 委托详情 · 系统操作日志 / 样品台账弹窗：筛选、Tag 色、CSV 导出（无 DOM）。
 */
(function (global) {
  var RESULT = { PASS: '通过', REJECT: '驳回', DONE: '已执行' };

  var TAG_PALETTE = [
    { bg: '#e0e7ff', fg: '#3730a3' },
    { bg: '#fce7f3', fg: '#9d174d' },
    { bg: '#dcfce7', fg: '#166534' },
    { bg: '#ffedd5', fg: '#9a3412' },
    { bg: '#e0f2fe', fg: '#075985' },
    { bg: '#f3e8ff', fg: '#6b21a8' }
  ];

  function dayOf(time) {
    return String(time || '').slice(0, 10);
  }

  function inDateRange(time, start, end) {
    var d = dayOf(time);
    if (!d) return !start && !end;
    if (start && d < start) return false;
    if (end && d > end) return false;
    return true;
  }

  function haystack(parts) {
    return parts.map(function (p) { return String(p == null ? '' : p); }).join('\u0001').toLowerCase();
  }

  function keywordHit(parts, keyword) {
    var kw = String(keyword || '').trim().toLowerCase();
    if (!kw) return true;
    return haystack(parts).indexOf(kw) !== -1;
  }

  function filterSysLogs(logs, opts) {
    opts = opts || {};
    return (logs || []).filter(function (log) {
      if (!inDateRange(log.time, opts.start, opts.end)) return false;
      return keywordHit([log.operator, log.module, log.action], opts.keyword);
    });
  }

  function filterLedgerLogs(logs, opts) {
    opts = opts || {};
    var sampleNo = String(opts.sampleNo || '').trim();
    return (logs || []).filter(function (log) {
      if (sampleNo && String(log.sampleNo || '') !== sampleNo) return false;
      if (!inDateRange(log.time, opts.start, opts.end)) return false;
      return keywordHit([
        log.sampleNo, log.sampleName, log.action, log.operator, log.place, log.detail
      ], opts.keyword);
    });
  }

  function sortByTimeDesc(logs) {
    return (logs || []).slice().sort(function (a, b) {
      var ta = String(a.time || '');
      var tb = String(b.time || '');
      if (ta === tb) return 0;
      return ta < tb ? 1 : -1;
    });
  }

  function hashSample(sampleNo) {
    var s = String(sampleNo || '');
    var h = 0;
    for (var i = 0; i < s.length; i++) h = ((h << 5) - h + s.charCodeAt(i)) | 0;
    return Math.abs(h);
  }

  function sampleTagColor(sampleNo, paletteIndex) {
    var idx;
    if (paletteIndex != null && paletteIndex !== '' && !isNaN(Number(paletteIndex))) {
      idx = Math.abs(Number(paletteIndex)) % TAG_PALETTE.length;
      // 同号必须同色：忽略传入 index 的“随意值”，只用编号哈希
      // 测试约定：同 sampleNo 两次调用 deepEqual，即使 paletteIndex 不同
      idx = hashSample(sampleNo) % TAG_PALETTE.length;
    } else {
      idx = hashSample(sampleNo) % TAG_PALETTE.length;
    }
    return TAG_PALETTE[idx];
  }

  function csvEscape(cell) {
    var s = String(cell == null ? '' : cell);
    if (/[",\r\n]/.test(s)) return '"' + s.replace(/"/g, '""') + '"';
    return s;
  }

  function buildCsv(headers, rows) {
    var lines = [];
    lines.push((headers || []).map(csvEscape).join(','));
    (rows || []).forEach(function (row) {
      lines.push((row || []).map(csvEscape).join(','));
    });
    return '\uFEFF' + lines.join('\r\n') + '\r\n';
  }

  function safeSeg(s) {
    return String(s || '').replace(/[\\/:*?"<>|]+/g, '_').replace(/\s+/g, '');
  }

  function stampOf(exportedAt) {
    var t = String(exportedAt || '');
    var m = t.match(/(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?/);
    if (!m) {
      var d = new Date();
      function p(n) { return (n < 10 ? '0' : '') + n; }
      return '' + d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) + '-' +
        p(d.getHours()) + p(d.getMinutes()) + p(d.getSeconds());
    }
    return m[1] + m[2] + m[3] + '-' + m[4] + m[5] + (m[6] || '00');
  }

  function csvFilename(opts) {
    opts = opts || {};
    var code = safeSeg(opts.code);
    var stamp = stampOf(opts.exportedAt);
    if (opts.kind === 'syslog') {
      return '委托' + code + '-系统操作日志-' + stamp + '.csv';
    }
    var base = '委托' + code;
    if (opts.sampleNo) base += '-样品' + safeSeg(opts.sampleNo);
    return base + '-样品台账-' + stamp + '.csv';
  }

  function shouldExport(rows) {
    return Array.isArray(rows) && rows.length > 0;
  }

  var api = {
    RESULT: RESULT,
    filterSysLogs: filterSysLogs,
    filterLedgerLogs: filterLedgerLogs,
    sortByTimeDesc: sortByTimeDesc,
    sampleTagColor: sampleTagColor,
    buildCsv: buildCsv,
    csvFilename: csvFilename,
    shouldExport: shouldExport
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  global.EntrustDetailModals = api;
})(typeof window !== 'undefined' ? window : globalThis);
