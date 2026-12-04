"""Model-assisted editorial suggestions grounded in the operations draft."""
import json

from .llm_client import DeepSeekClient, LLMProviderError, LLMConfigurationError
from .market_knowledge import FR_WORDS, RESTRICTED_THEME


def model_state(client=None):
    client = client or DeepSeekClient()
    if not client.is_configured:
        return {'status': 'unconfigured', 'label': '未配置 DEEPSEEK_API_KEY · 使用市场资料与本地模板'}
    return {'status': 'ready', 'label': f'{client.model} 已配置，等待首次调用'}


def assist(result, body, client=None):
    client = client or DeepSeekClient()
    state = model_state(client)
    result['model'] = state
    if state['status'] != 'ready' or not body.get('input_text', '').strip():
        return result
    config = result.get('config', {})
    try:
        message, _ = client.chat_json(
            '你是服装活动运营编辑。以输入的草稿和资料为事实。返回 JSON 对象，'
            '只允许 summary（中文一句话）、copy（按给出的 locales 提供 title、subtitle，可选）。'
            '文案禁止承诺真实券、库存、法规结论、节日许可或添加价格、概率和时间。'
            '保留人群、节点、玩法与语言。资料中受限主题只能作为背景。'
            '节点有内容限制时沿用草稿的合规主题。修改轮次仅解释本轮变动，不提供新文案。',
            json.dumps({
                'market': config.get('region') or body.get('market'),
                'input': body['input_text'],
                'intent': body.get('intent'),
                'draft': config,
                'previous': body.get('config'),
                'details': result.get('details'),
                'manual_fields': body.get('manual_fields', []),
                'provenance': body.get('provenance', {}),
                'history': body.get('history', [])[-8:] if isinstance(body.get('history'), list) else [],
                'sources': result.get('sources', []),
            }, ensure_ascii=False), max_tokens=650, timeout_s=5,
        )
    except (LLMConfigurationError, LLMProviderError, TypeError, ValueError, AttributeError):
        result['model'] = {'status': 'failed', 'label': '模型请求失败或超时 · 沿用资料库与本地模板'}
        return result
    result['model'] = {'status': 'used', 'label': f'{client.model} 已回复 · 配置值以资料和当前草稿为准'}
    if isinstance(message.get('summary'), str):
        result['model_summary'] = message['summary'][:240]
    if (not config or body.get('intent') != 'generate' or result.get('details', {}).get('culture_intent')
            or result.get('provenance', {}).get('copy')=='specified'):
        return result
    editorial = message.get('copy')
    if not isinstance(editorial, dict):
        return result
    for locale, copy in config['copy'].items():
        fields = editorial.get(locale)
        if not isinstance(fields, dict):
            continue
        for key in ('title', 'subtitle'):
            value = fields.get(key)
            if (isinstance(value, str) and 0 < len(value) <= 160 and not any(ch.isdigit() for ch in value)
                    and not RESTRICTED_THEME.search(value) and not (config['region'] == 'FR' and FR_WORDS.search(value))):
                copy[key] = value
    return result
