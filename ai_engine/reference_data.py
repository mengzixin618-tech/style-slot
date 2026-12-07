# -*- coding: utf-8 -*-
"""
Standard ISO 3166 / ISO 4217 / BCP 47 / IANA timezone reference table and local catalog loader.
No organizer files are bundled in Git; local data/catalog.csv is loaded dynamically when present.
"""
import csv
import os
import re
from datetime import datetime
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

REPO_ROOT = Path(__file__).resolve().parent.parent

STANDARD_GAMEPLAYS = (
    "wheel",
    "scratch",
    "checkin",
    "group_buy",
    "quiz",
    "mystery_box",
    "calendar",
    "assist",
)

GAMEPLAY_NAMES_ZH: Dict[str, str] = {
    "wheel": "幸运转盘",
    "scratch": "刮刮卡",
    "checkin": "连续签到",
    "group_buy": "拼团开奖",
    "quiz": "测试导购",
    "mystery_box": "惊喜盲盒",
    "calendar": "倒数日历",
    "assist": "好友助力",
    "style_slot": "SHEIN STYLE 奇葩穿搭拉霸机",
}

REWARD_TYPES = ("coupon", "free_shipping", "points", "gift", "product")

REWARD_NAMES_ZH: Dict[str, str] = {
    "coupon": "优惠券",
    "free_shipping": "免邮权益",
    "points": "平台积分",
    "gift": "实物小礼品",
    "product": "指定商品优惠购",
}

# ISO 3166-1 / ISO 4217 / BCP 47 / IANA standard site metadata (config_schema.md 1.5.1)
STANDARD_SITES: Dict[str, Dict[str, Any]] = {
    "AE": {"region": "AE", "name_zh": "阿联酋站", "currency": "AED", "main_locale": "ar", "locales": ["ar", "en"], "default_timezone": "Asia/Dubai", "multi_timezone": False, "aliases": []},
    "AU": {"region": "AU", "name_zh": "澳大利亚站", "currency": "AUD", "main_locale": "en", "locales": ["en"], "default_timezone": "Australia/Sydney", "multi_timezone": True, "aliases": []},
    "BR": {"region": "BR", "name_zh": "巴西站", "currency": "BRL", "main_locale": "pt", "locales": ["pt"], "default_timezone": "America/Sao_Paulo", "multi_timezone": True, "aliases": []},
    "CA": {"region": "CA", "name_zh": "加拿大站", "currency": "CAD", "main_locale": "en", "locales": ["en", "fr"], "default_timezone": "America/Toronto", "multi_timezone": True, "aliases": []},
    "CH": {"region": "CH", "name_zh": "瑞士站", "currency": "CHF", "main_locale": "de", "locales": ["de", "fr", "it"], "default_timezone": "Europe/Zurich", "multi_timezone": False, "aliases": []},
    "CL": {"region": "CL", "name_zh": "智利站", "currency": "CLP", "main_locale": "es", "locales": ["es"], "default_timezone": "America/Santiago", "multi_timezone": True, "aliases": []},
    "DE": {"region": "DE", "name_zh": "德国站", "currency": "EUR", "main_locale": "de", "locales": ["de"], "default_timezone": "Europe/Berlin", "multi_timezone": False, "aliases": []},
    "ES": {"region": "ES", "name_zh": "西班牙站", "currency": "EUR", "main_locale": "es", "locales": ["es"], "default_timezone": "Europe/Madrid", "multi_timezone": True, "aliases": []},
    "FR": {"region": "FR", "name_zh": "法国站", "currency": "EUR", "main_locale": "fr", "locales": ["fr"], "default_timezone": "Europe/Paris", "multi_timezone": False, "aliases": []},
    "GB": {"region": "GB", "name_zh": "英国站", "currency": "GBP", "main_locale": "en", "locales": ["en"], "default_timezone": "Europe/London", "multi_timezone": False, "aliases": ["UK"]},
    "HK": {"region": "HK", "name_zh": "中国香港站", "currency": "HKD", "main_locale": "zh-HK", "locales": ["zh-HK", "en"], "default_timezone": "Asia/Hong_Kong", "multi_timezone": False, "aliases": []},
    "ID": {"region": "ID", "name_zh": "印度尼西亚站", "currency": "IDR", "main_locale": "id", "locales": ["id"], "default_timezone": "Asia/Jakarta", "multi_timezone": True, "aliases": []},
    "IE": {"region": "IE", "name_zh": "爱尔兰站", "currency": "EUR", "main_locale": "en", "locales": ["en"], "default_timezone": "Europe/Dublin", "multi_timezone": False, "aliases": []},
    "IL": {"region": "IL", "name_zh": "以色列站", "currency": "ILS", "main_locale": "he", "locales": ["he", "en", "ar"], "default_timezone": "Asia/Jerusalem", "multi_timezone": False, "aliases": []},
    "IN": {"region": "IN", "name_zh": "印度站", "currency": "INR", "main_locale": "hi", "locales": ["hi", "en"], "default_timezone": "Asia/Kolkata", "multi_timezone": False, "aliases": []},
    "IT": {"region": "IT", "name_zh": "意大利站", "currency": "EUR", "main_locale": "it", "locales": ["it"], "default_timezone": "Europe/Rome", "multi_timezone": False, "aliases": []},
    "JP": {"region": "JP", "name_zh": "日本站", "currency": "JPY", "main_locale": "ja", "locales": ["ja"], "default_timezone": "Asia/Tokyo", "multi_timezone": False, "aliases": []},
    "KR": {"region": "KR", "name_zh": "韩国站", "currency": "KRW", "main_locale": "ko", "locales": ["ko"], "default_timezone": "Asia/Seoul", "multi_timezone": False, "aliases": []},
    "MA": {"region": "MA", "name_zh": "摩洛哥站", "currency": "MAD", "main_locale": "ar", "locales": ["ar", "fr"], "default_timezone": "Africa/Casablanca", "multi_timezone": False, "aliases": []},
    "MENA": {"region": "MENA", "name_zh": "中东与北非站", "currency": "USD", "main_locale": "ar", "locales": ["ar", "en", "fr"], "default_timezone": "Asia/Riyadh", "multi_timezone": True, "aliases": []},
    "MX": {"region": "MX", "name_zh": "墨西哥站", "currency": "MXN", "main_locale": "es", "locales": ["es"], "default_timezone": "America/Mexico_City", "multi_timezone": True, "aliases": []},
    "MY": {"region": "MY", "name_zh": "马来西亚站", "currency": "MYR", "main_locale": "ms", "locales": ["ms", "en"], "default_timezone": "Asia/Kuala_Lumpur", "multi_timezone": False, "aliases": []},
    "NL": {"region": "NL", "name_zh": "荷兰站", "currency": "EUR", "main_locale": "nl", "locales": ["nl"], "default_timezone": "Europe/Amsterdam", "multi_timezone": False, "aliases": []},
    "NZ": {"region": "NZ", "name_zh": "新西兰站", "currency": "NZD", "main_locale": "en", "locales": ["en"], "default_timezone": "Pacific/Auckland", "multi_timezone": True, "aliases": []},
    "PH": {"region": "PH", "name_zh": "菲律宾站", "currency": "PHP", "main_locale": "en", "locales": ["en"], "default_timezone": "Asia/Manila", "multi_timezone": False, "aliases": []},
    "PL": {"region": "PL", "name_zh": "波兰站", "currency": "PLN", "main_locale": "pl", "locales": ["pl"], "default_timezone": "Europe/Warsaw", "multi_timezone": False, "aliases": []},
    "PT": {"region": "PT", "name_zh": "葡萄牙站", "currency": "EUR", "main_locale": "pt", "locales": ["pt"], "default_timezone": "Europe/Lisbon", "multi_timezone": True, "aliases": []},
    "SA": {"region": "SA", "name_zh": "沙特阿拉伯站", "currency": "SAR", "main_locale": "ar", "locales": ["ar", "en"], "default_timezone": "Asia/Riyadh", "multi_timezone": False, "aliases": ["KSA"]},
    "SE": {"region": "SE", "name_zh": "瑞典站", "currency": "SEK", "main_locale": "sv", "locales": ["sv"], "default_timezone": "Europe/Stockholm", "multi_timezone": False, "aliases": []},
    "SG": {"region": "SG", "name_zh": "新加坡站", "currency": "SGD", "main_locale": "en", "locales": ["en"], "default_timezone": "Asia/Singapore", "multi_timezone": False, "aliases": []},
    "TH": {"region": "TH", "name_zh": "泰国站", "currency": "THB", "main_locale": "th", "locales": ["th"], "default_timezone": "Asia/Bangkok", "multi_timezone": False, "aliases": []},
    "TW": {"region": "TW", "name_zh": "中国台湾站", "currency": "TWD", "main_locale": "zh-TW", "locales": ["zh-TW"], "default_timezone": "Asia/Taipei", "multi_timezone": False, "aliases": []},
    "US": {"region": "US", "name_zh": "美国站", "currency": "USD", "main_locale": "en", "locales": ["en"], "default_timezone": "America/New_York", "multi_timezone": True, "aliases": []},
    "VN": {"region": "VN", "name_zh": "越南站", "currency": "VND", "main_locale": "vi", "locales": ["vi"], "default_timezone": "Asia/Ho_Chi_Minh", "multi_timezone": False, "aliases": []},
    "ZA": {"region": "ZA", "name_zh": "南非站", "currency": "ZAR", "main_locale": "en", "locales": ["en"], "default_timezone": "Africa/Johannesburg", "multi_timezone": False, "aliases": []},
}

SITE_NAME_ALIASES: Dict[str, str] = {
    "阿联酋": "AE", "阿联酋站": "AE", "UAE": "AE",
    "澳大利亚": "AU", "澳大利亚站": "AU", "澳洲": "AU", "澳洲站": "AU",
    "巴西": "BR", "巴西站": "BR",
    "加拿大": "CA", "加拿大站": "CA",
    "瑞士": "CH", "瑞士站": "CH",
    "智利": "CL", "智利站": "CL",
    "德国": "DE", "德国站": "DE",
    "西班牙": "ES", "西班牙站": "ES",
    "法国": "FR", "法国站": "FR",
    "英国": "GB", "英国站": "GB", "UK": "GB",
    "中国香港": "HK", "中国香港站": "HK", "香港": "HK", "香港站": "HK",
    "印度尼西亚": "ID", "印度尼西亚站": "ID", "印尼": "ID", "印尼站": "ID",
    "爱尔兰": "IE", "爱尔兰站": "IE",
    "以色列": "IL", "以色列站": "IL",
    "印度": "IN", "印度站": "IN",
    "意大利": "IT", "意大利站": "IT",
    "日本": "JP", "日本站": "JP",
    "韩国": "KR", "韩国站": "KR",
    "摩洛哥": "MA", "摩洛哥站": "MA",
    "中东": "MENA", "中东站": "MENA", "中东与北非": "MENA", "中东与北非站": "MENA",
    "墨西哥": "MX", "墨西哥站": "MX",
    "马来西亚": "MY", "马来西亚站": "MY", "大马": "MY", "大马站": "MY",
    "荷兰": "NL", "荷兰站": "NL",
    "新西兰": "NZ", "新西兰站": "NZ",
    "菲律宾": "PH", "菲律宾站": "PH",
    "波兰": "PL", "波兰站": "PL",
    "葡萄牙": "PT", "葡萄牙站": "PT",
    "沙特": "SA", "沙特站": "SA", "沙特阿拉伯": "SA", "沙特阿拉伯站": "SA", "KSA": "SA",
    "瑞典": "SE", "瑞典站": "SE",
    "新加坡": "SG", "新加坡站": "SG",
    "泰国": "TH", "泰国站": "TH",
    "中国台湾": "TW", "中国台湾站": "TW", "台湾": "TW", "台湾站": "TW",
    "美国": "US", "美国站": "US", "USA": "US",
    "越南": "VN", "越南站": "VN",
    "南非": "ZA", "南非站": "ZA",
}

CITY_TIMEZONE_MAP: Dict[str, str] = {
    "纽约": "America/New_York", "纽约时间": "America/New_York", "美东": "America/New_York", "美东时间": "America/New_York",
    "洛杉矶": "America/Los_Angeles", "洛杉矶时间": "America/Los_Angeles", "美西": "America/Los_Angeles", "美西时间": "America/Los_Angeles",
    "芝加哥": "America/Chicago", "芝加哥时间": "America/Chicago",
    "多伦多": "America/Toronto", "多伦多时间": "America/Toronto",
    "温哥华": "America/Vancouver", "温哥华时间": "America/Vancouver",
    "墨西哥城": "America/Mexico_City", "墨西哥城时间": "America/Mexico_City",
    "圣保罗": "America/Sao_Paulo", "圣保罗时间": "America/Sao_Paulo",
    "圣地亚哥": "America/Santiago", "圣地亚哥时间": "America/Santiago",
    "伦敦": "Europe/London", "伦敦时间": "Europe/London",
    "都柏林": "Europe/Dublin", "都柏林时间": "Europe/Dublin",
    "里斯本": "Europe/Lisbon", "里斯本时间": "Europe/Lisbon",
    "柏林": "Europe/Berlin", "柏林时间": "Europe/Berlin",
    "苏黎世": "Europe/Zurich", "苏黎世时间": "Europe/Zurich", "日内瓦": "Europe/Zurich",
    "巴黎": "Europe/Paris", "巴黎时间": "Europe/Paris",
    "马德里": "Europe/Madrid", "马德里时间": "Europe/Madrid",
    "罗马": "Europe/Rome", "罗马时间": "Europe/Rome",
    "阿姆斯特丹": "Europe/Amsterdam", "阿姆斯特丹时间": "Europe/Amsterdam",
    "华沙": "Europe/Warsaw", "华沙时间": "Europe/Warsaw",
    "斯德哥尔摩": "Europe/Stockholm", "斯德哥尔摩时间": "Europe/Stockholm",
    "卡萨布兰卡": "Africa/Casablanca", "卡萨布兰卡时间": "Africa/Casablanca",
    "约翰内斯堡": "Africa/Johannesburg", "约翰内斯堡时间": "Africa/Johannesburg",
    "耶路撒冷": "Asia/Jerusalem", "特拉维夫": "Asia/Jerusalem",
    "利雅得": "Asia/Riyadh", "利雅得时间": "Asia/Riyadh",
    "迪拜": "Asia/Dubai", "迪拜时间": "Asia/Dubai",
    "加尔各答": "Asia/Kolkata", "新德里": "Asia/Kolkata", "孟买": "Asia/Kolkata",
    "曼谷": "Asia/Bangkok", "曼谷时间": "Asia/Bangkok",
    "胡志明市": "Asia/Ho_Chi_Minh", "河内": "Asia/Ho_Chi_Minh",
    "雅加达": "Asia/Jakarta", "雅加达时间": "Asia/Jakarta",
    "吉隆坡": "Asia/Kuala_Lumpur", "吉隆坡时间": "Asia/Kuala_Lumpur",
    "新加坡": "Asia/Singapore", "新加坡时间": "Asia/Singapore",
    "马尼拉": "Asia/Manila", "马尼拉时间": "Asia/Manila",
    "香港": "Asia/Hong_Kong", "香港时间": "Asia/Hong_Kong",
    "台北": "Asia/Taipei", "台北时间": "Asia/Taipei",
    "东京": "Asia/Tokyo", "东京时间": "Asia/Tokyo",
    "首尔": "Asia/Seoul", "首尔时间": "Asia/Seoul",
    "悉尼": "Australia/Sydney", "悉尼时间": "Australia/Sydney",
    "墨尔本": "Australia/Melbourne", "墨尔本时间": "Australia/Melbourne",
    "珀斯": "Australia/Perth", "珀斯时间": "Australia/Perth",
    "奥克兰": "Pacific/Auckland", "奥克兰时间": "Pacific/Auckland",
}

LANGUAGE_NAME_MAP: Dict[str, str] = {
    "英语": "en", "英文": "en", "en": "en", "en-us": "en", "en-gb": "en", "en-au": "en", "en-nz": "en", "en-za": "en", "en-ph": "en",
    "阿拉伯语": "ar", "阿语": "ar", "ar": "ar", "ar-sa": "ar", "ar-ae": "ar", "ar-ma": "ar",
    "希伯来语": "he", "he": "he", "he-il": "he",
    "日语": "ja", "日文": "ja", "ja": "ja", "ja-jp": "ja",
    "葡萄牙语": "pt", "葡语": "pt", "pt": "pt", "pt-br": "pt", "pt-pt": "pt",
    "西班牙语": "es", "西语": "es", "es": "es", "es-mx": "es", "es-cl": "es",
    "德语": "de", "德文": "de", "de": "de", "de-ch": "de",
    "法语": "fr", "法文": "fr", "fr": "fr", "fr-ch": "fr", "fr-ca": "fr",
    "印尼语": "id", "印度尼西亚语": "id", "id": "id",
    "马来语": "ms", "ms": "ms", "ms-my": "ms",
    "越南语": "vi", "越语": "vi", "vi": "vi", "vi-vn": "vi",
    "印地语": "hi", "hi": "hi",
    "意大利语": "it", "意语": "it", "it": "it", "it-ch": "it",
    "韩语": "ko", "朝鲜语": "ko", "ko": "ko", "ko-kr": "ko",
    "荷兰语": "nl", "nl": "nl",
    "波兰语": "pl", "pl": "pl",
    "瑞典语": "sv", "sv": "sv",
    "泰语": "th", "th": "th",
    "中文": "zh", "简体中文": "zh", "汉语": "zh", "zh": "zh", "zh-cn": "zh",
    "繁体中文": "zh-TW", "台湾繁体": "zh-TW", "zh-tw": "zh-TW",
    "香港繁体": "zh-HK", "粤语": "zh-HK", "zh-hk": "zh-HK",
}

EVENT_DEFAULT_WINDOWS_2026: Dict[str, Tuple[str, str]] = {
    "双11": ("2026-11-09", "2026-11-11"),
    "双 11": ("2026-11-09", "2026-11-11"),
    "黑五": ("2026-11-27", "2026-11-30"),
    "黑色星期五": ("2026-11-27", "2026-11-30"),
    "网一": ("2026-11-30", "2026-12-01"),
    "双12": ("2026-12-10", "2026-12-12"),
    "双 12": ("2026-12-10", "2026-12-12"),
    "新年倒计时": ("2026-12-26", "2026-12-31"),
    "年末大促": ("2026-11-20", "2026-12-05"),
    "周年庆": ("2026-12-01", "2026-12-07"),
    "会员日": ("2026-12-08", "2026-12-10"),
    "返校季": ("2026-08-10", "2026-08-20"),
    "年中清仓": ("2026-06-15", "2026-06-21"),
    "夏季大促": ("2026-06-24", "2026-07-21"),
    "黄金周": ("2026-04-29", "2026-05-05"),
}

# Verified 2026 commercial retail calendar (strictly neutral commercial nodes, no religious holidays)
VERIFIED_MARKET_EVENTS: Dict[str, List[Dict[str, Any]]] = {
    "US": [
        {"event_id": "US_BLACK_FRIDAY_2026", "market_id": "US", "event_name": "Black Friday", "event_name_zh": "黑五狂欢", "event_type": "commercial", "start_date": "2026-11-27", "end_date": "2026-11-30", "suggested_themes": ["Black Friday Outfit Edit", "Winter Streetwear Mix"], "recommended_categories": ["top", "bottom", "shoes"], "source": "config_schema 1.5.5", "verified_at": "2026-12-02"},
        {"event_id": "US_CYBER_MONDAY_2026", "market_id": "US", "event_name": "Cyber Monday", "event_name_zh": "网一大促", "event_type": "commercial", "start_date": "2026-11-30", "end_date": "2026-12-01", "suggested_themes": ["Cyber Style Drop"], "recommended_categories": ["top", "bottom", "shoes"], "source": "config_schema 1.5.5", "verified_at": "2026-12-02"},
        {"event_id": "US_NEW_YEAR_2026", "market_id": "US", "event_name": "New Year Countdown", "event_name_zh": "新年倒计时", "event_type": "commercial", "start_date": "2026-12-26", "end_date": "2026-12-31", "suggested_themes": ["Countdown Party Lookbook"], "recommended_categories": ["top", "bottom", "shoes"], "source": "config_schema 1.5.5", "verified_at": "2026-12-02"},
    ],
    "FR": [
        {"event_id": "FR_YEAR_END_2026", "market_id": "FR", "event_name": "Ventes de Fin d'Année", "event_name_zh": "法国站年末大促", "event_type": "commercial", "start_date": "2026-12-15", "end_date": "2026-12-31", "suggested_themes": ["Atelier Chic Fin d'Année", "Atelier Parisien"], "recommended_categories": ["top", "bottom", "shoes"], "source": "commercial_calendar_2026", "verified_at": "2026-12-02"},
        {"event_id": "FR_BLACK_FRIDAY_2026", "market_id": "FR", "event_name": "Black Friday", "event_name_zh": "黑五狂欢", "event_type": "commercial", "start_date": "2026-11-27", "end_date": "2026-11-30", "suggested_themes": ["Black Friday Mode"], "recommended_categories": ["top", "bottom", "shoes"], "source": "config_schema 1.5.5", "verified_at": "2026-12-02"},
        {"event_id": "FR_SUMMER_SALE_2026", "market_id": "FR", "event_name": "Soldes d'Été", "event_name_zh": "夏季促销季", "event_type": "commercial", "start_date": "2026-06-24", "end_date": "2026-07-21", "suggested_themes": ["Escapade d'Été"], "recommended_categories": ["top", "bottom", "shoes"], "source": "commercial_calendar_2026", "verified_at": "2026-12-02"},
    ],
    "JP": [
        {"event_id": "JP_DOUBLE_12_2026", "market_id": "JP", "event_name": "12.12 ビッグセール", "event_name_zh": "双 12 大促", "event_type": "commercial", "start_date": "2026-12-06", "end_date": "2026-12-12", "suggested_themes": ["ウィンターコーデ抽選"], "recommended_categories": ["top", "bottom", "shoes"], "source": "config_schema 1.5.5", "verified_at": "2026-12-02"},
        {"event_id": "JP_NEW_YEAR_2026", "market_id": "JP", "event_name": "ニューイヤーカウントダウン", "event_name_zh": "新年倒计时", "event_type": "commercial", "start_date": "2026-12-26", "end_date": "2026-12-31", "suggested_themes": ["カウントダウン・ルック"], "recommended_categories": ["top", "bottom", "shoes"], "source": "config_schema 1.5.5", "verified_at": "2026-12-02"},
        {"event_id": "JP_GOLDEN_WEEK_2026", "market_id": "JP", "event_name": "ゴールデンウィークセール", "event_name_zh": "黄金周大促", "event_type": "commercial", "start_date": "2026-04-29", "end_date": "2026-05-05", "suggested_themes": ["トラベルコーデ挑戦"], "recommended_categories": ["top", "bottom", "shoes"], "source": "commercial_calendar_2026", "verified_at": "2026-12-02"},
    ],
    "DE": [
        {"event_id": "DE_DOUBLE_12_2026", "market_id": "DE", "event_name": "12.12 Mega-Sale", "event_name_zh": "双 12 大促", "event_type": "commercial", "start_date": "2026-12-10", "end_date": "2026-12-12", "suggested_themes": ["Winter-Style-Challenge"], "recommended_categories": ["top", "bottom", "shoes"], "source": "config_schema 1.5.5", "verified_at": "2026-12-02"},
        {"event_id": "DE_BLACK_FRIDAY_2026", "market_id": "DE", "event_name": "Black Friday", "event_name_zh": "黑五狂欢", "event_type": "commercial", "start_date": "2026-11-27", "end_date": "2026-11-30", "suggested_themes": ["Black Friday Lookbook"], "recommended_categories": ["top", "bottom", "shoes"], "source": "config_schema 1.5.5", "verified_at": "2026-12-02"},
        {"event_id": "DE_YEAR_END_2026", "market_id": "DE", "event_name": "Jahresend-Sale", "event_name_zh": "年末大促", "event_type": "commercial", "start_date": "2026-12-18", "end_date": "2026-12-31", "suggested_themes": ["Silvester-Styling"], "recommended_categories": ["top", "bottom", "shoes"], "source": "commercial_calendar_2026", "verified_at": "2026-12-02"},
    ],
    "GB": [
        {"event_id": "GB_NEW_YEAR_2026", "market_id": "GB", "event_name": "New Year Countdown", "event_name_zh": "新年倒计时", "event_type": "commercial", "start_date": "2026-12-26", "end_date": "2026-12-31", "suggested_themes": ["London Countdown Edit"], "recommended_categories": ["top", "bottom", "shoes"], "source": "config_schema 1.5.5", "verified_at": "2026-12-02"},
        {"event_id": "GB_BLACK_FRIDAY_2026", "market_id": "GB", "event_name": "Black Friday", "event_name_zh": "黑五狂欢", "event_type": "commercial", "start_date": "2026-11-27", "end_date": "2026-11-30", "suggested_themes": ["Black Friday Outfit Edit"], "recommended_categories": ["top", "bottom", "shoes"], "source": "config_schema 1.5.5", "verified_at": "2026-12-02"},
    ],
    "MENA": [
        {"event_id": "MENA_YEAR_END_2026", "market_id": "MENA", "event_name": "تخفيضات نهاية العام", "event_name_zh": "年末大促", "event_type": "commercial", "start_date": "2026-11-20", "end_date": "2026-12-05", "suggested_themes": ["Year-End Luxe Look"], "recommended_categories": ["top", "bottom", "shoes"], "source": "commercial_calendar_2026", "verified_at": "2026-12-02"},
        {"event_id": "MENA_NEW_YEAR_2026", "market_id": "MENA", "event_name": "العد التنازلي للعام الجديد", "event_name_zh": "新年倒计时", "event_type": "commercial", "start_date": "2026-12-26", "end_date": "2026-12-31", "suggested_themes": ["New Year Countdown Edit"], "recommended_categories": ["top", "bottom", "shoes"], "source": "config_schema 1.5.5", "verified_at": "2026-12-02"},
    ],
    "SA": [
        {"event_id": "SA_YEAR_END_2026", "market_id": "SA", "event_name": "تخفيضات نهاية العام", "event_name_zh": "年末大促", "event_type": "commercial", "start_date": "2026-11-20", "end_date": "2026-12-05", "suggested_themes": ["Riyadh Year-End Edit"], "recommended_categories": ["top", "bottom", "shoes"], "source": "commercial_calendar_2026", "verified_at": "2026-12-02"},
    ],
    "BR": [
        {"event_id": "BR_ANNIVERSARY_2026", "market_id": "BR", "event_name": "Aniversário da Loja", "event_name_zh": "周年庆", "event_type": "commercial", "start_date": "2026-12-01", "end_date": "2026-12-07", "suggested_themes": ["Festa de Aniversário"], "recommended_categories": ["top", "bottom", "shoes"], "source": "commercial_calendar_2026", "verified_at": "2026-12-02"},
    ],
    "AU": [
        {"event_id": "AU_MIDYEAR_2026", "market_id": "AU", "event_name": "Mid-Year Clearance", "event_name_zh": "年中清仓", "event_type": "commercial", "start_date": "2026-06-15", "end_date": "2026-06-21", "suggested_themes": ["Sydney Clearance Spin"], "recommended_categories": ["top", "bottom", "shoes"], "source": "commercial_calendar_2026", "verified_at": "2026-12-02"},
    ],
    "SG": [
        {"event_id": "SG_MEMBER_DAY_2026", "market_id": "SG", "event_name": "Member Day", "event_name_zh": "会员日", "event_type": "commercial", "start_date": "2026-12-08", "end_date": "2026-12-10", "suggested_themes": ["Member Style Drop"], "recommended_categories": ["top", "bottom", "shoes"], "source": "commercial_calendar_2026", "verified_at": "2026-12-02"},
    ],
    "MX": [
        {"event_id": "MX_BACK_TO_SCHOOL_2026", "market_id": "MX", "event_name": "Regreso a Clases", "event_name_zh": "返校季", "event_type": "commercial", "start_date": "2026-08-10", "end_date": "2026-08-20", "suggested_themes": ["Campus Style Mix"], "recommended_categories": ["top", "bottom", "shoes"], "source": "commercial_calendar_2026", "verified_at": "2026-12-02"},
    ],
    "IT": [
        {"event_id": "IT_BLACK_FRIDAY_2026", "market_id": "IT", "event_name": "Black Friday Moda", "event_name_zh": "黑五狂欢", "event_type": "commercial", "start_date": "2026-11-27", "end_date": "2026-11-30", "suggested_themes": ["Milano Street Remix"], "recommended_categories": ["top", "bottom", "shoes"], "source": "commercial_calendar_2026", "verified_at": "2026-12-02"},
    ],
    "NL": [
        {"event_id": "NL_YEAR_END_2026", "market_id": "NL", "event_name": "Eindejaarssale", "event_name_zh": "年末大促", "event_type": "commercial", "start_date": "2026-12-18", "end_date": "2026-12-31", "suggested_themes": ["Winter Stijl Mix"], "recommended_categories": ["top", "bottom", "shoes"], "source": "commercial_calendar_2026", "verified_at": "2026-12-02"},
    ],
    "PL": [
        {"event_id": "PL_BLACK_FRIDAY_2026", "market_id": "PL", "event_name": "Black Friday", "event_name_zh": "黑五狂欢", "event_type": "commercial", "start_date": "2026-11-27", "end_date": "2026-11-30", "suggested_themes": ["Zimowy Lookbook"], "recommended_categories": ["top", "bottom", "shoes"], "source": "commercial_calendar_2026", "verified_at": "2026-12-02"},
    ],
    "CH": [
        {"event_id": "CH_YEAR_END_2026", "market_id": "CH", "event_name": "Jahresend-Sale", "event_name_zh": "年末大促", "event_type": "commercial", "start_date": "2026-12-18", "end_date": "2026-12-31", "suggested_themes": ["Alpine Winter Edit"], "recommended_categories": ["top", "bottom", "shoes"], "source": "commercial_calendar_2026", "verified_at": "2026-12-02"},
    ],
    "SE": [
        {"event_id": "SE_YEAR_END_2026", "market_id": "SE", "event_name": "Årsavslutningsrea", "event_name_zh": "年末大促", "event_type": "commercial", "start_date": "2026-12-18", "end_date": "2026-12-31", "suggested_themes": ["Nordic Minimal Look"], "recommended_categories": ["top", "bottom", "shoes"], "source": "commercial_calendar_2026", "verified_at": "2026-12-02"},
    ],
    "PT": [
        {"event_id": "PT_BLACK_FRIDAY_2026", "market_id": "PT", "event_name": "Black Friday", "event_name_zh": "黑五狂欢", "event_type": "commercial", "start_date": "2026-11-27", "end_date": "2026-11-30", "suggested_themes": ["Lisboa Style Mix"], "recommended_categories": ["top", "bottom", "shoes"], "source": "commercial_calendar_2026", "verified_at": "2026-12-02"},
    ],
    "KR": [
        {"event_id": "KR_DOUBLE_11_2026", "market_id": "KR", "event_name": "11.11 메가 세일", "event_name_zh": "双 11 大促", "event_type": "commercial", "start_date": "2026-11-09", "end_date": "2026-11-11", "suggested_themes": ["서울 데일리 룩북"], "recommended_categories": ["top", "bottom", "shoes"], "source": "commercial_calendar_2026", "verified_at": "2026-12-02"},
    ],
    "TH": [
        {"event_id": "TH_DOUBLE_12_2026", "market_id": "TH", "event_name": "12.12 เมกะเซล", "event_name_zh": "双 12 大促", "event_type": "commercial", "start_date": "2026-12-10", "end_date": "2026-12-12", "suggested_themes": ["12.12 Style Mix"], "recommended_categories": ["top", "bottom", "shoes"], "source": "commercial_calendar_2026", "verified_at": "2026-12-02"},
    ],
    "MY": [
        {"event_id": "MY_DOUBLE_12_2026", "market_id": "MY", "event_name": "Jualan Mega 12.12", "event_name_zh": "双 12 大促", "event_type": "commercial", "start_date": "2026-12-10", "end_date": "2026-12-12", "suggested_themes": ["Gaya 12.12"], "recommended_categories": ["top", "bottom", "shoes"], "source": "commercial_calendar_2026", "verified_at": "2026-12-02"},
    ],
    "ID": [
        {"event_id": "ID_DOUBLE_12_2026", "market_id": "ID", "event_name": "Promo 12.12", "event_name_zh": "双 12 大促", "event_type": "commercial", "start_date": "2026-12-10", "end_date": "2026-12-12", "suggested_themes": ["Mix & Match 12.12"], "recommended_categories": ["top", "bottom", "shoes"], "source": "commercial_calendar_2026", "verified_at": "2026-12-02"},
    ],
    "VN": [
        {"event_id": "VN_DOUBLE_12_2026", "market_id": "VN", "event_name": "Siêu Sale 12.12", "event_name_zh": "双 12 大促", "event_type": "commercial", "start_date": "2026-12-10", "end_date": "2026-12-12", "suggested_themes": ["Phối Đồ 12.12"], "recommended_categories": ["top", "bottom", "shoes"], "source": "commercial_calendar_2026", "verified_at": "2026-12-02"},
    ],
    "PH": [
        {"event_id": "PH_DOUBLE_12_2026", "market_id": "PH", "event_name": "12.12 Mega Sale", "event_name_zh": "双 12 大促", "event_type": "commercial", "start_date": "2026-12-10", "end_date": "2026-12-12", "suggested_themes": ["12.12 Outfit Spin"], "recommended_categories": ["top", "bottom", "shoes"], "source": "commercial_calendar_2026", "verified_at": "2026-12-02"},
    ],
    "HK": [
        {"event_id": "HK_DOUBLE_12_2026", "market_id": "HK", "event_name": "雙 12 穿搭狂歡", "event_name_zh": "双 12 大促", "event_type": "commercial", "start_date": "2026-12-10", "end_date": "2026-12-12", "suggested_themes": ["都會混搭企劃"], "recommended_categories": ["top", "bottom", "shoes"], "source": "commercial_calendar_2026", "verified_at": "2026-12-02"},
    ],
    "TW": [
        {"event_id": "TW_DOUBLE_11_2026", "market_id": "TW", "event_name": "雙 11 購物節", "event_name_zh": "双 11 大促", "event_type": "commercial", "start_date": "2026-11-09", "end_date": "2026-11-11", "suggested_themes": ["秋冬季穿搭圖鑑"], "recommended_categories": ["top", "bottom", "shoes"], "source": "commercial_calendar_2026", "verified_at": "2026-12-02"},
    ],
    "NZ": [
        {"event_id": "NZ_MIDYEAR_2026", "market_id": "NZ", "event_name": "Mid-Year Clearance", "event_name_zh": "年中清仓", "event_type": "commercial", "start_date": "2026-06-15", "end_date": "2026-06-21", "suggested_themes": ["Auckland Style Drop"], "recommended_categories": ["top", "bottom", "shoes"], "source": "commercial_calendar_2026", "verified_at": "2026-12-02"},
    ],
    "IL": [
        {"event_id": "IL_YEAR_END_2026", "market_id": "IL", "event_name": "מבצע סוף שנה", "event_name_zh": "年末大促", "event_type": "commercial", "start_date": "2026-12-18", "end_date": "2026-12-31", "suggested_themes": ["Year-End Style Mix"], "recommended_categories": ["top", "bottom", "shoes"], "source": "commercial_calendar_2026", "verified_at": "2026-12-02"},
    ],
    "MA": [
        {"event_id": "MA_YEAR_END_2026", "market_id": "MA", "event_name": "Soldes de Fin d'Année", "event_name_zh": "年末大促", "event_type": "commercial", "start_date": "2026-12-18", "end_date": "2026-12-31", "suggested_themes": ["Casablanca Style Mix"], "recommended_categories": ["top", "bottom", "shoes"], "source": "commercial_calendar_2026", "verified_at": "2026-12-02"},
    ],
    "ZA": [
        {"event_id": "ZA_BLACK_FRIDAY_2026", "market_id": "ZA", "event_name": "Black Friday", "event_name_zh": "黑五狂欢", "event_type": "commercial", "start_date": "2026-11-27", "end_date": "2026-11-30", "suggested_themes": ["Summer Street Style"], "recommended_categories": ["top", "bottom", "shoes"], "source": "commercial_calendar_2026", "verified_at": "2026-12-02"},
    ],
    "CL": [
        {"event_id": "CL_CYBER_SALE_2026", "market_id": "CL", "event_name": "Cyber Mega Sale", "event_name_zh": "网一大促", "event_type": "commercial", "start_date": "2026-11-27", "end_date": "2026-12-01", "suggested_themes": ["Santiago Style Drop"], "recommended_categories": ["top", "bottom", "shoes"], "source": "commercial_calendar_2026", "verified_at": "2026-12-02"},
    ],
}


def get_market_events(region: str) -> List[Dict[str, Any]]:
    norm = normalize_region(region) or region.upper()
    if norm in VERIFIED_MARKET_EVENTS:
        return VERIFIED_MARKET_EVENTS[norm][:3]
    return [
        {"event_id": f"{norm}_BLACK_FRIDAY_2026", "market_id": norm, "event_name": "Black Friday", "event_name_zh": "黑五狂欢", "event_type": "commercial", "start_date": "2026-11-27", "end_date": "2026-11-30", "suggested_themes": ["Black Friday Outfit Edit"], "recommended_categories": ["top", "bottom", "shoes"], "source": "config_schema 1.5.5", "verified_at": "2026-12-02"},
        {"event_id": f"{norm}_NEW_YEAR_2026", "market_id": norm, "event_name": "New Year Countdown", "event_name_zh": "新年倒计时", "event_type": "commercial", "start_date": "2026-12-26", "end_date": "2026-12-31", "suggested_themes": ["New Year Countdown Lookbook"], "recommended_categories": ["top", "bottom", "shoes"], "source": "config_schema 1.5.5", "verified_at": "2026-12-02"},
    ]


def get_market_profile(region: str) -> Optional[Dict[str, Any]]:
    site = get_site_info(region)
    if not site:
        return None
    norm = site["region"]
    return {
        "region": norm,
        "market_id": norm,
        "country_code": norm,
        "site_code": norm,
        "site_name": site["name_zh"],
        "name_zh": site["name_zh"],
        "default_locale": site["main_locale"],
        "locales": list(site["locales"]),
        "supported_locales": list(site["locales"]),
        "currency": site["currency"],
        "default_timezone": site["default_timezone"],
        "timezone": site["default_timezone"],
        "multi_timezone": site["multi_timezone"],
        "rtl": site["main_locale"].split("-")[0].lower() in ("ar", "he"),
        "events": get_market_events(norm),
    }


def list_all_markets() -> List[Dict[str, Any]]:
    return [get_market_profile(code) for code in sorted(STANDARD_SITES.keys())]

# Aligned with backend/catalog.py SLOTS
STYLE_SLOT_IDS = {
    "top": ["C003", "C004", "C007", "C008", "C010", "C011", "C013", "C014", "C015", "C017", "C018"],
    "bottom": ["C002", "C006", "C012", "C016"],
    "shoes": ["C025", "C026", "C027", "C028", "C029", "C030"],
}


def load_sites() -> Dict[str, Dict[str, Any]]:
    return STANDARD_SITES


def normalize_region(raw: Optional[str]) -> Optional[str]:
    if not raw or not isinstance(raw, str):
        return None
    cleaned = raw.strip()
    upper = cleaned.upper()
    if upper in STANDARD_SITES:
        return upper
    if upper in SITE_NAME_ALIASES:
        return SITE_NAME_ALIASES[upper]
    if cleaned in SITE_NAME_ALIASES:
        return SITE_NAME_ALIASES[cleaned]
    if cleaned.endswith("站") and cleaned[:-1] in SITE_NAME_ALIASES:
        return SITE_NAME_ALIASES[cleaned[:-1]]
    if re.match(r"^[A-Z]{2,4}$", upper):
        return upper
    return None


def mentioned_regions(input_text: str) -> List[str]:
    """扫描输入文本中是否同时点名了多个不同的国家站点（先剥离语种词与币种词，避免“西班牙语”误判为西班牙站）。"""
    cleaned = input_text.replace("中东与北非站", "MENA站").replace("中东与北非", "MENA")
    # 剥离常见语言名称与货币名称，防止“西班牙语”“巴西雷亚尔”“墨西哥比索”被当作额外站点
    noise_terms = (
        "印度尼西亚语", "西班牙语", "葡萄牙语", "阿拉伯语", "希伯来语", "意大利语", "印尼语", "印地语",
        "荷兰语", "波兰语", "瑞典语", "马来语", "越南语", "菲律宾语", "台湾繁体", "香港繁体", "繁体中文",
        "英语", "英文", "法语", "法文", "德语", "德文", "日语", "日文", "韩语", "泰语", "粤语",
        "以色列新谢克尔", "马来西亚林吉特", "沙特里亚尔", "摩洛哥迪拉姆", "巴西雷亚尔", "墨西哥比索",
        "菲律宾比索", "智利比索", "波兰兹罗提", "新加坡元", "新西兰元", "瑞士法郎", "瑞典克朗", "南非兰特",
        "新台币", "印尼盾", "越南盾", "美元", "澳元", "英镑", "欧元", "日元", "韩元", "加元", "泰铢", "卢比", "港币", "港元", "台币", "纽元",
    )
    for nt in noise_terms:
        cleaned = cleaned.replace(nt, " ")

    found: List[str] = []
    for alias in sorted(SITE_NAME_ALIASES.keys(), key=len, reverse=True):
        if len(alias) < 2 or alias.isascii():
            continue
        if alias in cleaned:
            reg = SITE_NAME_ALIASES[alias]
            if reg not in found:
                found.append(reg)
            cleaned = cleaned.replace(alias, " ")
    cleaned = re.sub(r"\b[a-z]{2,3}[-_][A-Z]{2}\b", " ", cleaned)
    for code in re.findall(r"(?<![A-Za-z0-9_])(?:[A-Z]{2}|MENA|UAE|KSA)(?![A-Za-z0-9_])", cleaned):
        region = normalize_region(code)
        if region and region not in found:
            found.append(region)
    return found


def get_site_info(region: str) -> Optional[Dict[str, Any]]:
    norm = normalize_region(region)
    return STANDARD_SITES.get(norm) if norm else None


def is_valid_iana_tz(tz_name: str) -> bool:
    if not tz_name or not isinstance(tz_name, str):
        return False
    try:
        ZoneInfo(tz_name)
        return True
    except (ZoneInfoNotFoundError, ValueError, OSError):
        return False


def resolve_timezone(region: str, tz_or_city_hint: Optional[str] = None) -> Tuple[str, bool]:
    if tz_or_city_hint and isinstance(tz_or_city_hint, str):
        hint = tz_or_city_hint.strip()
        if is_valid_iana_tz(hint):
            return hint, True
        if hint in CITY_TIMEZONE_MAP:
            return CITY_TIMEZONE_MAP[hint], True
        for city_key, iana_val in CITY_TIMEZONE_MAP.items():
            if city_key in hint:
                return iana_val, True

    site = get_site_info(region)
    default_tz = site["default_timezone"] if site else "UTC"
    return default_tz, False


def format_offset(td) -> str:
    total_minutes = int(td.total_seconds() // 60)
    sign = "+" if total_minutes >= 0 else "-"
    abs_min = abs(total_minutes)
    return f"{sign}{abs_min // 60:02d}:{abs_min % 60:02d}"


def format_rfc3339_in_tz(date_or_iso: str, tz_name: str, is_end: bool = False) -> str:
    s = date_or_iso.strip()
    zone = ZoneInfo(tz_name)

    if re.match(r"^\d{1,2}-\d{1,2}$", s):
        parts = s.split("-")
        s = f"2026-{int(parts[0]):02d}-{int(parts[1]):02d}"

    m_date = re.match(r"^(\d{4})-(\d{1,2})-(\d{1,2})$", s)
    if m_date:
        y, mo, d = int(m_date.group(1)), int(m_date.group(2)), int(m_date.group(3))
        hh, mm, ss = (23, 59, 59) if is_end else (0, 0, 0)
        dt = datetime(y, mo, d, hh, mm, ss, tzinfo=zone)
        off = format_offset(dt.utcoffset())
        return f"{y:04d}-{mo:02d}-{d:02d}T{hh:02d}:{mm:02d}:{ss:02d}{off}"

    clean = s[:-1] if s.endswith("Z") else re.sub(r"[+-]\d{2}:\d{2}$", "", s)
    dt_naive = datetime.fromisoformat(clean)
    if dt_naive.year < 2025:
        dt_naive = dt_naive.replace(year=2026)
    dt_local = datetime(
        dt_naive.year, dt_naive.month, dt_naive.day,
        dt_naive.hour, dt_naive.minute, dt_naive.second,
        tzinfo=zone,
    )
    off = format_offset(dt_local.utcoffset())
    return f"{dt_local.strftime('%Y-%m-%dT%H:%M:%S')}{off}"


def current_iso_now() -> str:
    now = datetime.now().astimezone()
    off = format_offset(now.utcoffset())
    return f"{now.strftime('%Y-%m-%dT%H:%M:%S')}{off}"


def _locate_local_catalog() -> Optional[Path]:
    env_p = os.environ.get("STYLE_SLOT_CATALOG_PATH")
    if env_p and Path(env_p).is_file():
        return Path(env_p)
    direct = REPO_ROOT / "data" / "catalog.csv"
    if direct.is_file():
        return direct
    official_dir = REPO_ROOT / "official"
    if official_dir.is_dir():
        matches = list(official_dir.rglob("catalog.csv"))
        if matches:
            return matches[0]
    return None


def load_catalog(catalog_path: Optional[str] = None) -> List[Dict[str, Any]]:
    path = Path(catalog_path) if catalog_path else _locate_local_catalog()
    if not path or not path.is_file():
        return []
    items: List[Dict[str, Any]] = []
    with open(path, "r", encoding="utf-8-sig", newline="") as f:
        for row in csv.DictReader(f):
            tags = [t.strip() for t in (row.get("tags") or "").split("|") if t.strip()]
            items.append({
                "item_id": row["item_id"].strip(),
                "name_zh": row["name_zh"].strip(),
                "name_en": row["name_en"].strip(),
                "category": (row.get("category") or "").strip(),
                "price_usd": float(row["price_usd"]),
                "currency": "USD",
                "color": row["color"].strip(),
                "tags": tags,
                "layer_svg": None,
            })
    return items


def get_style_slot_pools(catalog_path: Optional[str] = None) -> Dict[str, List[Dict[str, Any]]]:
    by_id = {it["item_id"]: it for it in load_catalog(catalog_path)}
    pools: Dict[str, List[Dict[str, Any]]] = {}
    for slot, ids in STYLE_SLOT_IDS.items():
        pools[slot] = [dict(by_id[i], slot_type=slot) for i in ids if i in by_id]
    return pools


def find_catalog_item(item_id: str, catalog_path: Optional[str] = None) -> Optional[Dict[str, Any]]:
    target = item_id.strip().upper()
    for it in load_catalog(catalog_path):
        if it["item_id"].upper() == target:
            return it
    return None
