/**
 * Vercel Serverless Function: /api/formula-translate
 * 支持图片（标准公式截图 base64 DataURL）或文本输入，调用 OpenAI 兼容多模态大模型
 * 输出结构化的：规范公式（{参数名称|符号}）、人可读公式、符号清单（含下标/条件变量/单位/常量）。
 *
 * 环境变量（在 Vercel 项目设置中配置即可生效）：
 *   FORMULA_AI_API_KEY  (或回退读取 OPENAI_API_KEY / DASHSCOPE_API_KEY)
 *   FORMULA_AI_BASE_URL (默认 https://api.openai.com/v1，通义千问可填 https://dashscope.aliyuncs.com/compatible-mode/v1)
 *   FORMULA_AI_MODEL    (默认 gpt-4o-mini，通义千问可填 qwen-vl-max)
 */

const SYSTEM_PROMPT = [
  '你是检测实验室 LIMS 系统的标准公式转译专家。',
  '用户会提供一张检测标准中的公式图片，或一段公式原文文本。',
  '请将公式转译为严格 JSON（不要输出任何 markdown 代码块或额外解释），格式如下：',
  '{',
  '  "normalExpr": "机器可读规范表达式，所有变量统一写成 {参数名称|符号}，例如 ({绝缘厚度最大值|t_max} - {绝缘厚度最小值|t_min}) / {绝缘厚度最大值|t_max} * 100",',
  '  "humanExpr": "人可读数学表达式，例如 (t_max − t_min) / t_max × 100%",',
  '  "uncertain": false,',
  '  "uncertainNote": "",',
  '  "symbols": [',
  '    {',
  '      "key": "符号，如 t_max 或 ρ_w 或 m_S,A",',
  '      "kind": "参数变量 | 下标变量 | 条件变量 | 常量 | 单位 | 数值",',
  '      "meaning": "该符号的中文业务含义",',
  '      "unit": "推荐单位，无则空字符串",',
  '      "defaultType": "实测值 | 计算值 | 预设值 | 规格参数 | 标称值 | 常量",',
  '      "constValue": "仅常量/数值填具体数值，否则空字符串",',
  '      "bindLevel": "仅条件变量/下标变量（如多次测量[a][b][c]）说明绑定层级，否则空字符串"',
  '    }',
  '  ]',
  '}',
  '规则：',
  '1. normalExpr 中的每一个 {参数名称|符号} 都必须在 symbols 中有对应项，且 key 完全一致；',
  '2. 保留标准公式中的下标、希腊字母、条件变量与常数（如 π、100、20℃）；',
  '3. 若图片模糊或公式含义不明确，将 uncertain 设为 true 并在 uncertainNote 说明存疑点，不要硬猜。'
].join('\n');

function extractJson(raw) {
  const s = String(raw || '').trim();
  const fenced = s.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : s;
  const start = candidate.indexOf('{');
  const end = candidate.lastIndexOf('}');
  if (start === -1 || end === -1 || end <= start) {
    throw new Error('模型未返回有效 JSON');
  }
  return JSON.parse(candidate.slice(start, end + 1));
}

module.exports = async function handler(req, res) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  if (req.method === 'OPTIONS') {
    res.statusCode = 200;
    return res.end(JSON.stringify({ ok: true }));
  }
  if (req.method !== 'POST') {
    res.statusCode = 405;
    return res.end(JSON.stringify({ ok: false, error: 'Method Not Allowed' }));
  }

  const apiKey =
    process.env.FORMULA_AI_API_KEY ||
    process.env.OPENAI_API_KEY ||
    process.env.DASHSCOPE_API_KEY ||
    '';

  if (!apiKey) {
    res.statusCode = 200;
    return res.end(
      JSON.stringify({
        ok: false,
        fallback: true,
        message: '服务端未配置 FORMULA_AI_API_KEY，已自动切换本地演示转译'
      })
    );
  }

  const baseUrl = (process.env.FORMULA_AI_BASE_URL || 'https://api.openai.com/v1').replace(/\/+$/, '');
  const model = process.env.FORMULA_AI_MODEL || 'gpt-4o-mini';

  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
    const { mode, imageDataUrl, text, name, standardNo, clause, note } = body;

    const metaHint = [
      name ? `公式名称：${name}` : '',
      standardNo ? `标准号：${standardNo}` : '',
      clause ? `条款：${clause}` : '',
      note ? `备注/符号说明：${note}` : ''
    ]
      .filter(Boolean)
      .join('；');

    const userContent = [];
    if (metaHint) {
      userContent.push({ type: 'text', text: `背景信息：${metaHint}` });
    }
    if (mode === 'image' && imageDataUrl) {
      userContent.push({
        type: 'text',
        text: '请识别下图中的标准计算公式，按要求输出严格 JSON（包含 normalExpr、humanExpr、symbols）。'
      });
      userContent.push({ type: 'image_url', image_url: { url: imageDataUrl } });
    } else if (text && String(text).trim()) {
      userContent.push({
        type: 'text',
        text: `请转译以下公式原文并拆解符号清单，按要求输出严格 JSON：\n${String(text).trim()}`
      });
    } else {
      res.statusCode = 400;
      return res.end(JSON.stringify({ ok: false, error: '请提供公式图片或公式原文' }));
    }

    const upstream = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`
      },
      body: JSON.stringify({
        model,
        temperature: 0.1,
        messages: [
          { role: 'system', content: SYSTEM_PROMPT },
          { role: 'user', content: userContent }
        ]
      })
    });

    if (!upstream.ok) {
      const errText = await upstream.text();
      res.statusCode = 502;
      return res.end(
        JSON.stringify({
          ok: false,
          error: `模型接口调用失败 (${upstream.status}): ${errText.slice(0, 240)}`
        })
      );
    }

    const result = await upstream.json();
    const content =
      result &&
      result.choices &&
      result.choices[0] &&
      result.choices[0].message &&
      result.choices[0].message.content;

    const parsed = extractJson(content);
    res.statusCode = 200;
    return res.end(JSON.stringify({ ok: true, source: 'server', model, data: parsed }));
  } catch (err) {
    res.statusCode = 500;
    return res.end(JSON.stringify({ ok: false, error: err.message || '转译异常' }));
  }
};
