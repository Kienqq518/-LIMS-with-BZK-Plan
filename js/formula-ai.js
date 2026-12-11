/**
 * 公式库 AI 转译前端适配器
 * 优先级：
 *   1. 用户浏览器本地配置（Base URL + Model + API Key）直连 OpenAI 兼容多模态接口
 *   2. Vercel Serverless 代理（/api/formula-translate，读环境变量，免暴露 Key）
 *   3. 自动降级为内置示例/规则转译（演示模式），确保原型随时可跑通
 */
(function (global) {
  'use strict';

  var CFG_KEY = 'lims_formula_ai_cfg_v1';

  var PRESETS = {
    dashscope: { label: '通义千问 (DashScope)', baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1', model: 'qwen-vl-max' },
    openai: { label: 'OpenAI', baseUrl: 'https://api.openai.com/v1', model: 'gpt-4o-mini' },
    deepseek: { label: 'DeepSeek (仅文本)', baseUrl: 'https://api.deepseek.com/v1', model: 'deepseek-chat' },
    openrouter: { label: 'OpenRouter', baseUrl: 'https://openrouter.ai/api/v1', model: 'openai/gpt-4o-mini' }
  };

  var SYSTEM_PROMPT =
    '你是检测实验室 LIMS 系统的标准公式转译专家。请将用户提供的公式图片或文本转译为严格 JSON（不要输出 markdown 代码块）：\n' +
    '{"normalExpr":"机器可读规范公式，变量写成 {参数名称|符号}","humanExpr":"人可读数学式","uncertain":false,"uncertainNote":"","symbols":[{"key":"符号","kind":"参数变量|下标变量|条件变量|常量|单位|数值","meaning":"中文含义","unit":"单位","defaultType":"实测值|计算值|预设值|规格参数|标称值|常量","constValue":"","bindLevel":""}]}';

  function getConfig() {
    try {
      var raw = localStorage.getItem(CFG_KEY);
      if (raw) return JSON.parse(raw);
    } catch (e) {}
    return { baseUrl: '', model: '', apiKey: '' };
  }

  function saveConfig(cfg) {
    var clean = {
      baseUrl: String((cfg && cfg.baseUrl) || '').trim(),
      model: String((cfg && cfg.model) || '').trim(),
      apiKey: String((cfg && cfg.apiKey) || '').trim()
    };
    try { localStorage.setItem(CFG_KEY, JSON.stringify(clean)); } catch (e) {}
    return clean;
  }

  function extractJson(raw) {
    var s = String(raw || '').trim();
    var m = s.match(/```(?:json)?\s*([\s\S]*?)```/i);
    var cand = m ? m[1].trim() : s;
    var a = cand.indexOf('{'), b = cand.lastIndexOf('}');
    if (a === -1 || b === -1 || b <= a) throw new Error('模型未返回有效 JSON');
    return JSON.parse(cand.slice(a, b + 1));
  }

  function normalizeResult(data) {
    var syms = Array.isArray(data.symbols) ? data.symbols : [];
    return {
      normalExpr: String(data.normalExpr || '').trim(),
      humanExpr: String(data.humanExpr || data.normalExpr || '').trim(),
      uncertain: !!data.uncertain,
      uncertainNote: String(data.uncertainNote || ''),
      symbols: syms.map(function (s) {
        return {
          key: String(s.key || '').trim(),
          kind: s.kind || '参数变量',
          meaning: String(s.meaning || '').trim(),
          unit: String(s.unit || '').trim(),
          defaultType: s.defaultType || '实测值',
          constValue: String(s.constValue || '').trim(),
          bindLevel: String(s.bindLevel || '').trim(),
          confirmed: !!(s.key && s.meaning && s.kind)
        };
      }).filter(function (s) { return s.key; })
    };
  }

  /* ── 图片压缩：避免大图超出 Serverless 4.5MB 限制 ── */
  function compressImage(file) {
    return new Promise(function (resolve, reject) {
      var reader = new FileReader();
      reader.onerror = function () { reject(new Error('读取图片失败')); };
      reader.onload = function () {
        var img = new Image();
        img.onerror = function () { resolve(reader.result); };
        img.onload = function () {
          var maxW = 800;
          var w = img.width, h = img.height;
          if (w > maxW) { h = Math.round(h * maxW / w); w = maxW; }
          var cv = document.createElement('canvas');
          cv.width = w; cv.height = h;
          cv.getContext('2d').drawImage(img, 0, 0, w, h);
          resolve(cv.toDataURL('image/jpeg', 0.75));
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  /* ── 降级演示转译：根据关键词/文本自动拆解符号 ── */
  function mockTranslate(payload) {
    return new Promise(function (resolve) {
      setTimeout(function () {
        var txt = String((payload && payload.text) || '').trim();
        var nm = String((payload && payload.name) || '');
        var hint = (txt + ' ' + nm).toLowerCase();

        if (hint.indexOf('密度') >= 0 || hint.indexOf('ρ') >= 0 || hint.indexOf('m_s') >= 0) {
          return resolve({
            ok: true,
            source: 'mock',
            notice: '当前未配置 AI Key，已使用内置演示转译（点击右上角「AI 模型设置」可接真实大模型）',
            data: normalizeResult({
              normalExpr: '({试样空气中质量|m_S,A} * {23℃水的密度|ρ_w}) / ({试样空气中质量|m_S,A} - {试样浸渍液中表观质量|m_S,IL})',
              humanExpr: 'ρ = (m_S,A × ρ_w) / (m_S,A − m_S,IL)',
              uncertain: false,
              symbols: [
                { key: 'm_S,A', kind: '下标变量', meaning: '试样空气中质量', unit: 'g', defaultType: '实测值', bindLevel: '试样多次测量 [a]/[b]/[c]' },
                { key: 'ρ_w', kind: '参数变量', meaning: '23℃水的密度', unit: 'g/cm³', defaultType: '预设值' },
                { key: 'm_S,IL', kind: '下标变量', meaning: '试样浸渍液中表观质量', unit: 'g', defaultType: '实测值', bindLevel: '试样多次测量 [a]/[b]/[c]' }
              ]
            })
          });
        }

        if (hint.indexOf('偏心') >= 0 || hint.indexOf('t_max') >= 0 || payload.mode === 'image') {
          return resolve({
            ok: true,
            source: 'mock',
            notice: '当前未配置 AI Key，已使用内置演示转译（点击右上角「AI 模型设置」可接真实大模型）',
            data: normalizeResult({
              normalExpr: '({绝缘厚度最大值|t_max} - {绝缘厚度最小值|t_min}) / {绝缘厚度最大值|t_max} * 100',
              humanExpr: 'e = (t_max − t_min) / t_max × 100%',
              uncertain: false,
              symbols: [
                { key: 't_max', kind: '参数变量', meaning: '绝缘厚度最大值', unit: 'mm', defaultType: '计算值' },
                { key: 't_min', kind: '参数变量', meaning: '绝缘厚度最小值', unit: 'mm', defaultType: '计算值' },
                { key: '100', kind: '数值', meaning: '百分比换算系数', unit: '%', defaultType: '常量', constValue: '100' }
              ]
            })
          });
        }

        // 通用文本拆解：提取拉丁/希腊标识符
        var tokens = [];
        var seen = {};
        var re = /[a-zA-Zα-ωΑ-ΩρπΔμ][a-zA-Z0-9_,]*/g;
        var match;
        while ((match = re.exec(txt)) !== null) {
          var k = match[0];
          if (!seen[k] && ['sin', 'cos', 'tan', 'ln', 'lg', 'log', 'sqrt'].indexOf(k.toLowerCase()) === -1) {
            seen[k] = true;
            tokens.push(k);
          }
        }
        var normal = txt;
        var syms = tokens.map(function (k) {
          var isConst = k === 'π' || k === 'pi' || k === 'e';
          normal = normal.replace(new RegExp('\\b' + k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b', 'g'), '{' + k + '|' + k + '}');
          return {
            key: k,
            kind: isConst ? '常量' : (k.indexOf('_') >= 0 ? '下标变量' : '参数变量'),
            meaning: isConst ? '数学常数' : ('参数 ' + k),
            unit: '',
            defaultType: isConst ? '常量' : '实测值',
            constValue: k === 'π' || k === 'pi' ? '3.1415926' : (k === 'e' ? '2.7182818' : ''),
            bindLevel: k.indexOf('_') >= 0 ? '试验/试样' : ''
          };
        });
        resolve({
          ok: true,
          source: 'mock',
          notice: '当前未配置 AI Key，已使用规则演示转译（可在「AI 模型设置」填入 Key 启用真实多模态模型）',
          data: normalizeResult({
            normalExpr: normal || txt,
            humanExpr: txt,
            uncertain: !syms.length,
            uncertainNote: syms.length ? '' : '未识别出变量符号，请人工补充',
            symbols: syms
          })
        });
      }, 450);
    });
  }

  /* ── 统一转译入口 ── */
  function translate(payload) {
    var cfg = getConfig();

    // 1. 浏览器本地配置了 API Key：直连 OpenAI 兼容接口
    if (cfg.apiKey && cfg.baseUrl) {
      var base = cfg.baseUrl.replace(/\/+$/, '');
      var model = cfg.model || 'gpt-4o-mini';
      var content = [];
      var extra = [payload.name ? '公式名：' + payload.name : '', payload.note ? '符号说明：' + payload.note : ''].filter(Boolean).join('；');
      if (payload.mode === 'image' && payload.imageDataUrl) {
        content.push({ type: 'text', text: '请识别下图中的标准计算公式并按 JSON 格式返回。' + (extra ? ' ' + extra : '') });
        content.push({ type: 'image_url', image_url: { url: payload.imageDataUrl } });
      } else {
        content.push({ type: 'text', text: '请转译以下标准公式并拆解符号清单：' + (extra ? '\n' + extra : '') + '\n' + (payload.text || '') });
      }
      return fetch(base + '/chat/completions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + cfg.apiKey },
        body: JSON.stringify({
          model: model,
          temperature: 0.1,
          messages: [
            { role: 'system', content: SYSTEM_PROMPT },
            { role: 'user', content: content }
          ]
        })
      }).then(function (r) {
        if (!r.ok) return r.text().then(function (t) { throw new Error('接口错误 ' + r.status + '：' + t.slice(0, 160)); });
        return r.json();
      }).then(function (res) {
        var txt = res && res.choices && res.choices[0] && res.choices[0].message && res.choices[0].message.content;
        return { ok: true, source: 'local', model: model, data: normalizeResult(extractJson(txt)) };
      });
    }

    // 2. 尝试调用 Vercel Serverless 代理 /api/formula-translate
    return fetch('/api/formula-translate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload || {})
    }).then(function (r) {
      if (!r.ok) throw new Error('server_unavailable');
      return r.json();
    }).then(function (res) {
      if (res && res.ok && res.data) {
        return { ok: true, source: 'server', model: res.model || '', data: normalizeResult(res.data) };
      }
      if (res && res.fallback) return mockTranslate(payload);
      throw new Error((res && res.error) || '服务端转译失败');
    }).catch(function () {
      // 3. 本地静态预览或未部署后端时平滑降级
      return mockTranslate(payload);
    });
  }

  /* ── AI 模型设置弹窗 ── */
  function openConfigModal(onSaved) {
    var old = document.getElementById('formulaAiCfgModal');
    if (old) old.remove();
    var cfg = getConfig();
    var wrap = document.createElement('div');
    wrap.id = 'formulaAiCfgModal';
    wrap.style.cssText = 'position:fixed;inset:0;z-index:9999;background:rgba(15,23,42,.45);display:flex;align-items:center;justify-content:center;padding:16px;';
    wrap.innerHTML =
      '<div style="background:#fff;border-radius:8px;width:520px;max-width:100%;box-shadow:0 20px 50px rgba(15,23,42,.22);overflow:hidden;font-size:13px;">' +
        '<div style="padding:14px 18px;border-bottom:1px solid #e2e8f0;display:flex;align-items:center;justify-content:space-between;">' +
          '<div style="font-weight:600;color:#1e293b;font-size:14px;"><i class="fa fa-magic" style="color:#2563eb;margin-right:6px;"></i>AI 公式转译模型设置</div>' +
          '<button type="button" id="faiClose" style="border:none;background:none;color:#94a3b8;font-size:16px;cursor:pointer;">&times;</button>' +
        '</div>' +
        '<div style="padding:16px 18px;display:flex;flex-direction:column;gap:12px;">' +
          '<div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:6px;padding:10px 12px;color:#475569;font-size:12px;line-height:1.6;">' +
            '<b>调用优先级：</b>① 本页填入的 Key（仅存你本地浏览器）→ ② Vercel 环境变量 <code>FORMULA_AI_API_KEY</code> → ③ 内置演示转译。支持图片识别需选用多模态模型（如 <code>qwen-vl-max</code> / <code>gpt-4o-mini</code>）。' +
          '</div>' +
          '<div style="display:flex;flex-wrap:wrap;gap:6px;">' +
            Object.keys(PRESETS).map(function (k) {
              return '<button type="button" data-preset="' + k + '" style="border:1px solid #cbd5e1;background:#fff;border-radius:4px;padding:4px 10px;font-size:12px;color:#334155;cursor:pointer;">' + PRESETS[k].label + '</button>';
            }).join('') +
          '</div>' +
          '<div><label style="display:block;color:#64748b;margin-bottom:4px;">Base URL（OpenAI 兼容接口地址）</label>' +
            '<input id="faiBase" type="text" value="' + (cfg.baseUrl || '').replace(/"/g, '&quot;') + '" placeholder="https://dashscope.aliyuncs.com/compatible-mode/v1" style="width:100%;border:1px solid #cbd5e1;border-radius:4px;padding:7px 10px;outline:none;" /></div>' +
          '<div><label style="display:block;color:#64748b;margin-bottom:4px;">模型名称（Model）</label>' +
            '<input id="faiModel" type="text" value="' + (cfg.model || '').replace(/"/g, '&quot;') + '" placeholder="qwen-vl-max / gpt-4o-mini" style="width:100%;border:1px solid #cbd5e1;border-radius:4px;padding:7px 10px;outline:none;" /></div>' +
          '<div><label style="display:block;color:#64748b;margin-bottom:4px;">API Key（留空则走服务端代理或演示模式）</label>' +
            '<input id="faiKey" type="password" value="' + (cfg.apiKey || '').replace(/"/g, '&quot;') + '" placeholder="sk-..." style="width:100%;border:1px solid #cbd5e1;border-radius:4px;padding:7px 10px;outline:none;" /></div>' +
        '</div>' +
        '<div style="padding:12px 18px;border-top:1px solid #e2e8f0;display:flex;justify-content:space-between;align-items:center;background:#f8fafc;">' +
          '<button type="button" id="faiClear" style="border:1px solid #fca5a5;background:#fff;color:#dc2626;border-radius:4px;padding:6px 12px;cursor:pointer;">清空本地 Key</button>' +
          '<div style="display:flex;gap:8px;">' +
            '<button type="button" id="faiCancel" style="border:1px solid #cbd5e1;background:#fff;color:#334155;border-radius:4px;padding:6px 14px;cursor:pointer;">取消</button>' +
            '<button type="button" id="faiSave" style="border:none;background:#2563eb;color:#fff;border-radius:4px;padding:6px 16px;cursor:pointer;">保存配置</button>' +
          '</div>' +
        '</div>' +
      '</div>';
    document.body.appendChild(wrap);

    wrap.querySelectorAll('[data-preset]').forEach(function (btn) {
      btn.onclick = function () {
        var p = PRESETS[btn.getAttribute('data-preset')];
        document.getElementById('faiBase').value = p.baseUrl;
        document.getElementById('faiModel').value = p.model;
      };
    });
    document.getElementById('faiClose').onclick = function () { wrap.remove(); };
    document.getElementById('faiCancel').onclick = function () { wrap.remove(); };
    document.getElementById('faiClear').onclick = function () {
      saveConfig({ baseUrl: '', model: '', apiKey: '' });
      wrap.remove();
      if (onSaved) onSaved(getConfig());
    };
    document.getElementById('faiSave').onclick = function () {
      var saved = saveConfig({
        baseUrl: document.getElementById('faiBase').value,
        model: document.getElementById('faiModel').value,
        apiKey: document.getElementById('faiKey').value
      });
      wrap.remove();
      if (onSaved) onSaved(saved);
    };
  }

  global.FormulaAI = {
    getConfig: getConfig,
    saveConfig: saveConfig,
    compressImage: compressImage,
    translate: translate,
    openConfigModal: openConfigModal
  };
})(typeof window !== 'undefined' ? window : globalThis);
