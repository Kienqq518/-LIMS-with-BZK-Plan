/**
 * 试验检测 · 携带型短路接地线「线缆成组直流电阻」· 第一种配法演示
 * 样品数据侧：试样数量 = 端数（演示 3）→ 检测页展开 3 行，每行一套参数、换一个线鼻对
 */
(function (global) {
  'use strict';

  var ENTRUST_CODES = { 'SC2026/0399': 1 };
  var LIMIT = 0.79; /* 25mm² 表16 限值 mΩ/m */

  var ROWS = [
    { specimen: 'SC2026/03990101-01', pair: '接地端－A', L: '3.20', R: '2.40' },
    { specimen: 'SC2026/03990102-01', pair: '接地端－B', L: '3.18', R: '2.35' },
    { specimen: 'SC2026/03990103-01', pair: '接地端－C', L: '3.22', R: '2.48' }
  ];

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }

  function perMeter(L, R) {
    var l = parseFloat(L), r = parseFloat(R);
    if (!l || isNaN(l) || isNaN(r)) return '';
    return (r / l).toFixed(2);
  }

  function isGroundwireEntrust(code) {
    return !!ENTRUST_CODES[String(code || '')];
  }

  function buildSample(entrustCode) {
    return {
      id: 'groundwire',
      name: '携带型短路接地线',
      model: '10kV · 25mm² 组合式',
      category: '安全工器具',
      templateKey: 'groundwire',
      qty: 1, /* 一组接地线，表内多行是各端 */
      standard: 'DLT 1476-2023',
      groups: [
        {
          key: 'appear',
          title: '外观检查',
          columns: ['试样编号', '试验设备', '外观结论', '结论', '状态', '操作'],
          rows: [['SC2026/03990101-02', '目视', '线夹完好、护层无龟裂', '合格', '已完成']]
        },
        {
          key: 'dcR',
          title: '线缆成组直流电阻试验',
          columns: ['试样编号', '试验设备', '线鼻对', '长度/m', '电阻/mΩ', '每米电阻/(mΩ/m)', '结论', '状态', '操作'],
          note: '第一种配法：样品数据里「试样数量=3」→ 本表 3 行；测量参数只配一套（线鼻对/长度/电阻），每行换一个端。不要把 线鼻对1..N 全塞进同一行。',
          rows: ROWS.map(function (r) {
            var rm = perMeter(r.L, r.R);
            var ok = parseFloat(rm) < LIMIT;
            return [
              r.specimen, '成组直流电阻测试仪', r.pair, r.L, r.R, rm,
              ok ? '合格' : '不合格', '已完成'
            ];
          })
        },
        {
          key: 'rodAc',
          title: '接地操作杆工频耐压试验',
          columns: ['试样编号', '试验设备', '额定电压/kV', '试验电压/kV', '时间/min', '结论', '状态', '操作'],
          rows: [1, 2, 3].map(function (n) {
            return [
              'SC2026/0399010' + n + '-02',
              '工频耐压装置', '10', '45', '1', '合格', '已完成'
            ];
          })
        }
      ]
    };
  }

  function renderHint(group) {
    if (!group || group.key !== 'dcR') return '';
    return '<div data-annotate="demo-hint" class="mb-2 rounded border border-sky-200 bg-sky-50 px-3 py-2 text-[12px] text-sky-900 leading-relaxed">' +
      '<i class="fa fa-info-circle mr-1"></i>' + esc(group.note || '') +
      ' 限值按 25mm²：&lt; ' + LIMIT + ' mΩ/m。' +
      '</div>';
  }

  global.DetectGroundwireDemo = {
    isGroundwireEntrust: isGroundwireEntrust,
    buildSample: buildSample,
    renderHint: renderHint,
    ENTRUST_CODES: ENTRUST_CODES
  };
})(window);
