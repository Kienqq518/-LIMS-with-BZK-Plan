/* 列表页查询条件记忆
 * 按页面（pathname 文件名）把主查询区 input/select 存进 sessionStorage；
 * 切到其它页再回来时回填上一次条件，点「查询」写入，点「重置」清空。
 * <body data-filter-mem="off"> 可关闭本页记忆。
 */
(function (global) {
  'use strict';
  var doc = global.document;
  var NS = 'lims.filterMem.v1.';

  function pageKey() {
    return (global.location.pathname.split('/').pop() || 'index').replace(/\.html?$/i, '');
  }
  function storeKey() { return NS + pageKey(); }

  function inOverlay(el) {
    return !!(el && el.closest && (
      el.closest('.fixed') || el.closest('[id$="Modal"]') ||
      el.closest('[class*="modal"]') || el.closest('#pa-doc')
    ));
  }

  function findSearchRoot() {
    var grid = doc.querySelector('.ui-search-grid');
    if (grid && !inOverlay(grid)) return grid.closest('.rounded') || grid.parentElement || grid;
    var qBtn = [].slice.call(doc.querySelectorAll('button')).find(function (b) {
      return !inOverlay(b) && /查询/.test(b.textContent || '') && !/重置/.test(b.textContent || '');
    });
    if (!qBtn) return null;
    var el = qBtn.parentElement;
    for (var i = 0; i < 8 && el; i++) {
      var n = el.querySelectorAll('input, select, textarea').length;
      if (n >= 2) return el;
      el = el.parentElement;
    }
    return qBtn.closest('.rounded') || null;
  }

  function fieldKey(el, i) {
    if (el.id) return 'id:' + el.id;
    if (el.name) return 'name:' + el.name;
    var box = el.closest('div.flex, div.rf-item, .ui-search-grid > div, .grid > div');
    var lab = box && box.querySelector('label');
    if (lab) return 'lab:' + String(lab.textContent || '').replace(/\s+/g, '');
    return 'idx:' + i + ':' + (el.getAttribute('placeholder') || el.tagName);
  }

  function fields(root) {
    return [].slice.call(root.querySelectorAll('input, select, textarea')).filter(function (el) {
      if (inOverlay(el)) return false;
      var t = (el.type || '').toLowerCase();
      if (t === 'button' || t === 'submit' || t === 'reset' || t === 'file' || t === 'hidden') return false;
      if (t === 'checkbox' || t === 'radio') return false;
      return true;
    });
  }

  function save(root) {
    if (!root) return;
    var data = {};
    fields(root).forEach(function (el, i) { data[fieldKey(el, i)] = el.value; });
    try { global.sessionStorage.setItem(storeKey(), JSON.stringify(data)); } catch (e) {}
  }

  function load() {
    try { return JSON.parse(global.sessionStorage.getItem(storeKey()) || 'null'); } catch (e) { return null; }
  }

  function restore(root, data) {
    if (!root || !data) return false;
    var hit = false;
    fields(root).forEach(function (el, i) {
      var k = fieldKey(el, i);
      if (Object.prototype.hasOwnProperty.call(data, k) && data[k] != null && data[k] !== '') {
        el.value = data[k];
        hit = true;
      } else if (Object.prototype.hasOwnProperty.call(data, k)) {
        el.value = data[k];
      }
    });
    return hit;
  }

  function clearStore() {
    try { global.sessionStorage.removeItem(storeKey()); } catch (e) {}
  }

  function wire(root) {
    var btns = [].slice.call(doc.querySelectorAll('button')).filter(function (b) { return !inOverlay(b); });
    btns.filter(function (b) { return /查询/.test(b.textContent || '') && !/重置/.test(b.textContent || ''); })
      .forEach(function (b) { b.addEventListener('click', function () { save(root); }); });
    btns.filter(function (b) { return /重置/.test(b.textContent || ''); })
      .forEach(function (b) { b.addEventListener('click', function () { clearStore(); }); });
  }

  function init() {
    if (doc.body && doc.body.getAttribute('data-filter-mem') === 'off') return null;
    var root = findSearchRoot();
    if (!root) return null;
    var data = load();
    var had = restore(root, data);
    wire(root);
    if (had) {
      setTimeout(function () {
        if (global.SampleCatFilter && typeof SampleCatFilter.apply === 'function') SampleCatFilter.apply();
        var q = [].slice.call(doc.querySelectorAll('button')).find(function (b) {
          return !inOverlay(b) && /查询/.test(b.textContent || '') && !/重置/.test(b.textContent || '');
        });
        /* 回填后静默重查一次，让列表与条件一致；用 data 标记避免递归 */
        if (q && !q.getAttribute('data-fm-replaying')) {
          q.setAttribute('data-fm-replaying', '1');
          try { q.click(); } catch (e) {}
          q.removeAttribute('data-fm-replaying');
        }
      }, 30);
    }
    return { root: root, restored: !!had };
  }

  function boot(retries) {
    var left = retries == null ? 24 : retries;
    var r = init();
    if (!r && left > 0) setTimeout(function () { boot(left - 1); }, 50);
    return r;
  }

  global.FilterMemory = { init: init, boot: boot, save: function () { save(findSearchRoot()); }, clear: clearStore };
  doc.addEventListener('DOMContentLoaded', function () { setTimeout(function () { boot(24); }, 0); });
})(window);
