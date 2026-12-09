# -*- coding: utf-8 -*-
"""
SHEEN STYLE multi-locale outfit commentary and 6-slot badge evaluator.
Enforces a 3.0s timeout fallback to localized preset commentary and CX-E12 anti-promise guardrails.
Supports all 22 configured site languages (including pt-PT, hi, fil, zh-hant).
"""
from functools import lru_cache
import json
from pathlib import Path
import re
from typing import Any, Dict, List, Optional, Sequence, Union

from .llm_client import DeepSeekClient, LLMConfigurationError, LLMProviderError
from .prompts import COMMENTARY_SYSTEM_PROMPT
from .reference_data import find_catalog_item
from .validator import contains_prize_promise

PERSONAL_TRAITS = re.compile(
    r"肤色|膚色|身材|身形|体型|體型|性别|性別|年龄|年齡|民族|种族|種族|宗教|"
    r"\b(?:skin tone|body (?:shape|type)|gender|ethnicity|religion|race|age)\b",
    re.IGNORECASE,
)

REPO_ROOT = Path(__file__).resolve().parent.parent
LOCALES_DIR = REPO_ROOT / "frontend" / "assets" / "locales"

LOCALE_LABELS: Dict[str, Dict[str, str]] = {
    "zh": {
        "ai": "AI 实时趣味评语", "preset": "预设趣味评语", "style": "奇妙混搭", "title": "新衣都要出场", "join": "、",
        "body": "{names}同框登场，每件都很有主见，凑在一起反而越看越顺眼。",
        "roast": "这身像极了刚拆完新衣服时的我们——既舍不得放下刚看上的「{top}」，又非要同一天把喜欢的「{shoes}」一起穿出门，照镜子自己都忍不住笑出声。",
        "tip": "没想到贪心一回还真搭成了：整体色调完全接得住戏，让「{top}」和「{shoes}」同框不仅不乱，反而穿出了不按套路出牌的自在灵气。",
        "share": "今日份「新衣都要出场」奇妙混搭已生成，你也来抽一套看看！",
    },
    "zh-hant": {
        "ai": "AI 即時趣味評語", "preset": "預設趣味評語", "style": "奇妙混搭", "title": "新衣都要出場", "join": "、",
        "body": "{names}同框登場，每件都很有主見，湊在一起反而越看越順眼。",
        "roast": "這身像極了剛拆完新衣服時的我們——既捨不得放下剛看上的「{top}」，又非要同一天把喜歡的「{shoes}」一起穿出門，照鏡子自己都忍不住笑出聲。",
        "tip": "沒想到貪心一回還真搭成了：整體色調完全接得住戲，讓「{top}」和「{shoes}」同框不僅不亂，反而穿出了不按套路出牌的自在靈氣。",
        "share": "今日份「新衣都要出場」奇妙混搭已生成，快來試試你的手氣！",
    },
    "en": {
        "ai": "AI Live Style Note", "preset": "Preset Style Note", "style": "Plot-Twist Mix", "title": "Fresh-Haul Fever", "join": ", ",
        "body": "{names} land in the same frame with main-character confidence that grows on you fast.",
        "roast": "This has peak fresh-unboxing energy—refusing to leave the {top} on the hanger while insisting on debuting the {shoes} on the exact same day, and grinning at yourself in the mirror.",
        "tip": "Being a little greedy actually paid off: the palette clicks right into place so wearing the {top} alongside the {shoes} feels playful, cohesive, and totally your own.",
        "share": "My SHEEN STYLE blind-box pull put all the scene-stealers in one look—spin yours!",
    },
    "fr": {
        "ai": "Note Style IA", "preset": "Note Style Prédéfinie", "style": "Mix Surprise", "title": "Tout Porter d’un Coup", "join": ", ",
        "body": "{names} partagent l’affiche avec un caractère bien trempé qui fonctionne au premier regard.",
        "roast": "On dirait exactement l’euphorie d’un colis tout juste ouvert : impossible de laisser « {top} » sur le cintre et hors de question d’attendre demain pour inaugurer « {shoes} ».",
        "tip": "Finalement, vouloir tout porter a du bon : la palette tombe pile juste et transforme « {top} » et « {shoes} » en vraie signature perso.",
        "share": "Mon tirage SHEEN STYLE a réuni deux fortes têtes dans le même look — à vous de jouer !",
    },
    "de": {
        "ai": "KI-Styling-Notiz", "preset": "Voreingestellte Notiz", "style": "Überraschungs-Mix", "title": "Alle Lieblinge auf Einmal", "join": ", ",
        "body": "{names} treffen mit ordentlich Eigenleben aufeinander und passen auf den zweiten Blick verblüffend gut zusammen.",
        "roast": "Das schreit nach frisch ausgepacktem Paket: „{top}“ wollte man auf keinen Fall hängen lassen und „{shoes}“ musste unbedingt am selben Tag mit vor die Tür.",
        "tip": "Ein bisschen Ungeduld zahlt sich eben aus: Die Farbstimmung hält alles rund zusammen, sodass „{top}“ und „{shoes}“ wie ein gewolltes Statement wirken.",
        "share": "Mein SHEEN STYLE-Mix hat direkt zwei Hauptdarsteller kombiniert – probier deinen Zug!",
    },
    "it": {
        "ai": "Nota di Stile IA", "preset": "Nota Predefinita", "style": "Mix a Sorpresa", "title": "Tutto Subito allo Specchio", "join": ", ",
        "body": "{names} dividono la scena con una personalità vivace che conquista al secondo sguardo.",
        "roast": "Tipica euforia da shopping appena scartato: impossibile lasciare «{top}» nell’armadio e troppa voglia di sfoggiare «{shoes}» nello stesso identico giorno.",
        "tip": "Volere tutto insieme ha funzionato: l’equilibrio dei colori regge benissimo il gioco e trasforma «{top}» e «{shoes}» in un look pieno di carattere.",
        "share": "Il mio look SHEEN STYLE ha messo insieme due pezzi protagonisti—prova il tuo!",
    },
    "nl": {
        "ai": "AI Stijlnotitie", "preset": "Standaard Stijlnotitie", "style": "Verrassingsmix", "title": "Alles Tegelijk Aan", "join": ", ",
        "body": "{names} komen samen met elk een eigen mening en vormen verrassend snel één geheel.",
        "roast": "Typisch het gevoel van net uitgepakte nieuwe aanwinsten: „{top}” mocht niet in de kast blijven hangen en „{shoes}” moest per se dezelfde dag nog mee naar buiten.",
        "tip": "Alles tegelijk willen dragen pakt hier prima uit: het kleurenpalet valt mooi op zijn plek waardoor „{top}” en „{shoes}” één eigenwijs geheel vormen.",
        "share": "Mijn SHEEN STYLE-look bracht twee blikvangers tegelijk samen—probeer jouw mix!",
    },
    "pl": {
        "ai": "Notatka Stylu AI", "preset": "Domyślna Notatka", "style": "Zaskakujący Mix", "title": "Wszystkie Nowości Naraz", "join": ", ",
        "body": "{names} spotykają się w jednym kadrze z masą charakteru i zaskakująco dobrze do siebie pasują.",
        "roast": "Czysta radość świeżo rozpakowanej paczki — żal było odwiesić „{top}” do szafy, a „{shoes}” koniecznie musiał zadebiutować tego samego dnia.",
        "tip": "Odrobina modowej zachłanności popłaciła: paleta barw świetnie trzyma całość, dzięki czemu „{top}” oraz „{shoes}” tworzą bardzo autorski zestaw.",
        "share": "Mój traf w SHEEN STYLE połączył wszystkie ulubione nowości naraz—sprawdź swój zestaw!",
    },
    "sv": {
        "ai": "AI-stilkommentar", "preset": "Förvald stilkommentar", "style": "Överraskningsmix", "title": "Alla Favoriter på En Gång", "join": ", ",
        "body": "{names} hamnar i samma outfit med varsin stark personlighet som oväntat klickar direkt.",
        "roast": "Ren nyöppnad-paket-energi – omöjligt att lämna ”{top}” på galgen och minst lika omöjligt att vänta till imorgon med ”{shoes}”.",
        "tip": "Att vilja bära allt samma dag lönade sig: färgskalan håller ihop helheten så att ”{top}” och ”{shoes}” landar i en personlig fullträff.",
        "share": "Min SHEEN STYLE-dragning satte två huvudroller i samma look—testa din egen!",
    },
    "ja": {
        "ai": "AI リアルタイム講評", "preset": "プリセット講評", "style": "サプライズミックス", "title": "お気に入り全部乗せ", "join": "・",
        "body": "{names}が同じフレームに集合。どれも主張があるのに、並ぶと不思議としっくりきます。",
        "roast": "届いたばかりの新作を開けた日のテンションそのもの——「{top}」も着たいし「{shoes}」も今日おろしたい、そんな欲張りっぷりに鏡の前で思わず笑みがこぼれます。",
        "tip": "欲張った甲斐ありです。全体の色味のまとまりが意外と良くて、「{top}」と「{shoes}」が散らからず自分らしい遊び心コーデに仕上がっています。",
        "share": "今日のSHEEN STYLEは「お気に入り全部乗せ」コーデ！あなたも引いてみて。",
    },
    "ko": {
        "ai": "AI 실시간 스타일 노트", "preset": "기본 스타일 노트", "style": "서프라이즈 믹스", "title": "새 옷 오늘 다 개시", "join": ", ",
        "body": "{names} 아이템이 한 프레임에 모였는데, 각자 개성이 뚜렷한데도 볼수록 묘하게 잘 어울립니다.",
        "roast": "택배 뜯자마자 신난 우리 모습 그대로예요—방금 꽂힌 {top}도 포기 못 하겠고 아끼던 {shoes}도 꼭 같은 날 신고 나가야 직성이 풀리는 유쾌한 욕심이 보입니다.",
        "tip": "한 번쯤 욕심내길 잘했네요. 전체 색감 합이 은근히 잘 맞아서 {top}에 {shoes}까지 어수선함 없이 개성 있는 룩으로 완성됐어요.",
        "share": "오늘의 SHEEN STYLE 코디는 새 옷 오늘 다 개시하는 유쾌한 믹스! 나만의 조합도 뽑아보세요.",
    },
    "th": {
        "ai": "คำแนะนำสไตล์ AI", "preset": "คำแนะนำสไตล์พื้นฐาน", "style": "เซอร์ไพรส์มิกซ์", "title": "เห่อของใหม่ใส่พร้อมกัน", "join": ", ",
        "body": "{names} มาเจอกันแบบไม่มีใครยอมใคร แต่พอดูรวมๆ กลับเข้ากันอย่างน่าเอ็นดู",
        "roast": "ฟีลเหมือนเพิ่งแกะถุงช้อปปิ้งเสร็จใหม่ๆ เลย จะวาง {top} ไว้ก่อนก็เสียดาย แถมยังอยากใส่ {shoes} ออกไปอวดวันเดียวกันอีก เห็นตัวเองในกระจกแล้วยังแอบขำ",
        "tip": "นับว่าเห่อพร้อมกันแล้วรอดสวยงาม เพราะโทนสีโดยรวมรับส่งกันพอดี มัดรวม {top} กับ {shoes} ให้กลายเป็นสไตล์เฉพาะตัวสุดๆ",
        "share": "ลุค SHEEN STYLE วันนี้คือสายเห่อของใหม่ใส่พร้อมกันชัดๆ ลองสุ่มสไตล์ของคุณเลย!",
    },
    "id": {
        "ai": "Catatan Gaya AI", "preset": "Catatan Gaya Bawaan", "style": "Mix Kejutan", "title": "Semua Favorit Dipakai Hari Ini", "join": ", ",
        "body": "{names} tampil serempak dengan karakter masing-masing yang ternyata makin dilihat makin klop.",
        "roast": "Persis momen baru buka paket belanjaan: tidak rela menyimpan {top} dulu dan tetap ngotot memakai {shoes} di hari yang sama sampai senyum sendiri di depan kaca.",
        "tip": "Ternyata sedikit serakah pilih baju ada untungnya: palet warnanya menyatu apik sehingga {top} dan {shoes} jadi ciri khas yang seru.",
        "share": "Look SHEEN STYLE hari ini: semua favorit langsung dipakai serempak! Coba kombinasi gayamu!",
    },
    "ms": {
        "ai": "Nota Gaya AI", "preset": "Nota Gaya Pratetap", "style": "Gaya Kejutan", "title": "Semua Baru Nak Pakai Hari Ini", "join": ", ",
        "body": "{names} muncul serentak dengan karakter tersendiri yang rupa-rupanya makin dipandang makin serasi.",
        "roast": "Memang gaya baru lepas buka bungkusan baru—sayang nak simpan {top} dalam almari dan tetap nak rasmi {shoes} pada hari yang sama sampai tersenyum depan cermin.",
        "tip": "Tak sangka pakai semua kegemaran serentak terus menjadi: gabungan rona keseluruhannya sekata supaya {top} dan {shoes} membentuk gaya peribadi yang hidup.",
        "share": "Gaya SHEEN STYLE saya hari ini memang semangat rasmi semua pakaian baru—cuba padanan anda!",
    },
    "vi": {
        "ai": "Nhận Xét Phong Cách AI", "preset": "Nhận Xét Mặc Định", "style": "Phối Ngẫu Hứng", "title": "Đồ Mới Phải Diện Cùng Lúc", "join": ", ",
        "body": "{names} cùng xuất hiện đầy cá tính, tưởng lệch nhịp mà càng ngắm lại càng thấy ăn ý.",
        "roast": "Đúng chuẩn tâm lý vừa khui đồ mới: chẳng nỡ cất {top} lên móc mà cũng nhất định phải diện luôn {shoes} trong cùng một ngày, soi gương tự thấy buồn cười.",
        "tip": "Hóa ra tham diện đồ yêu thích một chút lại thành công: tổng thể bảng màu ăn ý bất ngờ giúp {top} đi với {shoes} vừa gọn gàng vừa đậm dấu ấn riêng.",
        "share": "Bộ đồ SHEEN STYLE hôm nay gom hết món cưng diện cùng một lúc—thử ngay cách phối của bạn!",
    },
    "es": {
        "ai": "Nota de Estilo IA", "preset": "Nota Preestablecida", "style": "Mix Sorpresa", "title": "Estreno por Partida Doble", "join": ", ",
        "body": "{names} coinciden con personalidad propia y al segundo vistazo encajan de maravilla.",
        "roast": "Pura emoción de paquete recién abierto: cero ganas de guardar «{top}» en el armario y toda la prisa por estrenar «{shoes}» el mismo día frente al espejo.",
        "tip": "Al final, querer estrenarlo todo salió bien: la paleta de tonos encaja genial y une «{top}» y «{shoes}» con muchísimo estilo propio.",
        "share": "¡Mi tirada de SHEEN STYLE juntó dos protagonistas en un solo look—prueba tu combinación!",
    },
    "pt": {
        "ai": "Nota de Estilo IA", "preset": "Nota Padrão", "style": "Mix Surpresa", "title": "Estreando Tudo Hoje", "join": ", ",
        "body": "{names} entram em cena cheios de personalidade e no segundo olhar ficam incríveis juntos.",
        "roast": "Puro espírito de quem acabou de abrir pacote novo: zero paciência para guardar «{top}» e vontade imediata de sair usando «{shoes}» no mesmo dia.",
        "tip": "Querer usar tudo de uma vez deu super certo: a sintonia das cores segura a cena e une «{top}» e «{shoes}» com personalidade de sobra.",
        "share": "Meu sorteio no SHEEN STYLE juntou todas as peças protagonistas de uma vez—tente o seu!",
    },
    "pt-pt": {
        "ai": "Nota de Estilo IA", "preset": "Nota Predefinida", "style": "Mix Surpresa", "title": "Estrear Tudo de Uma Vez", "join": ", ",
        "body": "{names} entram no mesmo conjunto cheios de opinião própria e resultam surpreendentemente bem.",
        "roast": "Retrato fiel de encomenda acabada de abrir: ninguém quis deixar «{top}» no cabide nem esperar por amanhã para estrear «{shoes}».",
        "tip": "A pressa de estrear tudo valeu a pena: a harmonia de tons segura o conjunto e junta «{top}» e «{shoes}» num visual com assinatura própria.",
        "share": "O meu conjunto SHEEN STYLE juntou duas peças protagonistas de uma só vez—experimenta o teu!",
    },
    "ar": {
        "ai": "تعليق الأناقة بالذكاء الاصطناعي", "preset": "تعليق أزياء افتراضي", "style": "تنسيق مفاجئ مرح", "title": "كل القطع المفضلة دفعة واحدة", "join": " و",
        "body": "تجتمع {names} في إطار واحد بحضور لافت لكل قطعة يزداد انسجامًا مع كل نظرة.",
        "roast": "تشبه تمامًا لحظة فتح مشتريات جديدة؛ فلا القلب طاوعك لترك «{top}» على الشماعة ولا صبرتَ إلى الغد لتجربة «{shoes}»، فتبتسم أمام المرآة من فرط الحماس.",
        "tip": "اتضح أن جمع كل المفضلات في يوم واحد فكرة ناجحة، إذ تتناغم الألوان بسلاسة لتمنح «{top}» مع «{shoes}» بصمة شخصية لافتة.",
        "share": "سحبي في SHEEN STYLE جمع كل القطع المفضلة في إطلالة واحدة—جرّب تنسيقك الآن!",
    },
    "he": {
        "ai": "הערת סטייל AI", "preset": "הערת סטייל מובנית", "style": "מיקס הפתעה", "title": "חוגגים על כל החדשים יחד", "join": ", ",
        "body": "{names} נפגשים באותו פריים עם המון אופי, ובמבט שני מתחברים בצורה מפתיעה.",
        "roast": "זה בדיוק הרגע שאחרי פתיחת חבילה חדשה — אי אפשר להשאיר את «{top}» על הקולב וחייבים לחנוך גם את «{shoes}» באותו יום ממש.",
        "tip": "מסתבר שהחשק ללבוש הכול יחד השתלם: הרמוניית הצבעים מחזיקה את הכול כך ש«{top}» עם «{shoes}» הופכים ללוק עם חתימה אישית.",
        "share": "השליפה שלי ב-SHEEN STYLE שילבה שני כוכבים בלוק אחד — נסו את שלכם!",
    },
    "hi": {
        "ai": "AI स्टाइल नोट", "preset": "प्रीसेट स्टाइल नोट", "style": "सरप्राइज़ मिक्स", "title": "सारे नए पसंदीदा आज ही", "join": ", ",
        "body": "{names} एक ही फ्रेम में अपने-अपने अंदाज़ के साथ आए हैं और दूसरी नज़र में खूब जँचते हैं।",
        "roast": "यह बिल्कुल नया पार्सल खुलने वाले जोश जैसा है—न «{top}» को हैंगर पर छोड़ने का मन हुआ और न ही «{shoes}» को अगले दिन के लिए टालने का, आईना देखकर खुद ही मुस्कान आ जाए।",
        "tip": "सारी पसंदीदा चीज़ें एक साथ पहनने का शौक कामयाब रहा: पूरे लुक के रंग आपस में बढ़िया बैठ गए हैं जिससे «{top}» और «{shoes}» मिलकर एकदम अलग पहचान बनाते हैं।",
        "share": "मेरे SHEEN STYLE पैक ने सारे पसंदीदा पीस एक ही लुक में मिला दिए—आप भी अपना लुक आज़माएँ!",
    },
    "fil": {
        "ai": "AI Tala sa Porma", "preset": "Nakatakdang Tala sa Porma", "style": "Sorpresang Mix", "title": "Sabay Rampa ang mga Bago", "join": ", ",
        "body": "Nagsama ang {names} na pare-parehong may sariling karakter pero lalong bumabagay habang tinitingnan.",
        "roast": "Kuhang-kuha ang excitement pagkabukas ng bagong parcel—ayaw iwan sa hanger ang «{top}» at ipinilit ding isabay sa parehong araw ang «{shoes}».",
        "tip": "Sulit ang pagsasabay ng lahat ng paborito: maganda ang bagsak ng kulay kaya buo at may sariling karakter ang «{top}» kasama ng «{shoes}».",
        "share": "Pinagsama ng SHEEN STYLE pull ko ang lahat ng agaw-eksena sa isang OOTD—subukan mo na rin!",
    },
}


def _primary_lang(locale: Optional[str]) -> str:
    if not locale or not isinstance(locale, str):
        return "zh"
    low = locale.strip().lower().replace("_", "-")
    if low in ("zh-tw", "zh-hk", "zh-mo", "zh-hant") or low.startswith("zh-hant-"):
        return "zh-hant"
    if low == "pt-pt" or low.startswith("pt-pt-"):
        return "pt-pt"
    base = low.split("-")[0] or "zh"
    return "fil" if base == "tl" else base


@lru_cache(maxsize=32)
def _locale_products(lang: str) -> Dict[str, str]:
    file_key = "pt-PT" if lang == "pt-pt" else lang
    path = LOCALES_DIR / f"{file_key}.json"
    if not path.is_file():
        return {}
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
        products = data.get("products")
        return products if isinstance(products, dict) else {}
    except (OSError, ValueError):
        return {}


def _localized_item_name(item: Dict[str, Any], lang: str) -> str:
    if lang == "zh":
        return item.get("name_zh") or item.get("name_en") or "时尚单品"
    photo_key = item.get("photo_key")
    if isinstance(photo_key, str) and photo_key:
        products = _locale_products(lang)
        if photo_key in products and products[photo_key]:
            return str(products[photo_key])
    if lang == "zh-hant":
        return item.get("name_zh") or item.get("name_en") or "時尚單品"
    return item.get("name_en") or item.get("name_zh") or "Fashion Piece"


def _resolve_item(item_or_id: Union[str, Dict[str, Any]], fallback_name: str) -> Dict[str, Any]:
    if isinstance(item_or_id, dict) and (item_or_id.get("name_zh") or item_or_id.get("name_en")):
        return item_or_id
    if isinstance(item_or_id, str):
        found = find_catalog_item(item_or_id)
        if found:
            return found
    return {
        "item_id": str(item_or_id) if isinstance(item_or_id, str) else "C001",
        "name_zh": fallback_name,
        "name_en": "Fashion Piece",
        "color": "Classic",
        "price_usd": 19.99,
        "currency": "USD",
        "tags": ["百搭"],
    }


def evaluate_style_badges(
    top: Dict[str, Any],
    bottom: Dict[str, Any],
    shoes: Dict[str, Any],
    event_theme: str = "",
    previous_unlocked: Optional[List[int]] = None,
    total_plays_after_this: int = 1,
) -> List[int]:
    unlocked = set(previous_unlocked or [])
    unlocked.add(1)
    tags = "|".join(tag for item in (top, bottom, shoes) for tag in (item.get("tags") or []))
    for badge_id, words in [
        (2, ("通勤", "商务休闲")),
        (3, ("派对", "亮片", "质感")),
        (4, ("运动", "户外", "透气")),
    ]:
        if any(w in tags for w in words):
            unlocked.add(badge_id)
    if any(w in (event_theme or "") for w in ("黑五", "年末大促", "新年倒计时", "Black Friday", "Year-End", "Countdown", "Fin d'Année")):
        unlocked.add(5)
    if len(unlocked & {1, 2, 3, 4, 5}) == 5 or total_plays_after_this >= 5:
        unlocked.add(6)
    return sorted(unlocked)


def _compute_rarity(items: Sequence[Dict[str, Any]]) -> str:
    colors = {it.get("color") for it in items}
    if len(colors) == 1:
        return "SSR"
    if len(colors) == 2:
        return "SR"
    return "R"


def _item_raw_name(item: Dict[str, Any], use_zh: bool) -> str:
    default_word = "时尚单品" if use_zh else "Fashion Piece"
    return (item.get("name_zh") if use_zh else (item.get("name_en") or item.get("name_zh"))) or default_word


def _pick_anchor_names(items: Sequence[Dict[str, Any]], use_zh: bool) -> tuple[str, str]:
    if not items:
        default_word = "时尚单品" if use_zh else "Fashion Piece"
        return default_word, default_word
    top_item = next((x for x in items if x.get("slot_type") in ("top", "dress")), items[0])
    shoe_item = next((x for x in items if x.get("slot_type") == "shoes" and x is not top_item), None)
    if shoe_item is None:
        shoe_item = items[1] if len(items) > 1 else items[0]
    return _item_raw_name(top_item, use_zh), _item_raw_name(shoe_item, use_zh)


def preset_commentary(
    items: Sequence[Dict[str, Any]],
    event_theme: str = "",
    locale: str = "zh",
) -> Dict[str, Any]:
    lang = _primary_lang(locale)
    pack = LOCALE_LABELS.get(lang, LOCALE_LABELS["en"])
    use_zh = lang in ("zh", "zh-hant")
    names = pack["join"].join(_item_raw_name(x, use_zh) for x in items)
    top_name, shoe_name = _pick_anchor_names(items, use_zh)
    rarity = _compute_rarity(items)
    if lang in ("zh", "zh-hant") and event_theme:
        title = f"{event_theme} · {pack['title']}"
    else:
        title = pack["title"]
    roast = pack["roast"].format(top=top_name, shoes=shoe_name)
    tip = pack["tip"].format(top=top_name, shoes=shoe_name)
    return {
        "outfit_title": title,
        "style_tag": pack["style"],
        "rarity_label": rarity,
        "commentary": pack["body"].format(names=names),
        "roast": roast,
        "styling_tip": tip,
        "share_caption": pack["share"],
        "source": "preset",
        "label": pack["preset"],
        "locale": locale,
        "rarity_affects_rewards": False,
    }


class OutfitCommentaryService:
    def __init__(self, llm_client: Optional[DeepSeekClient] = None) -> None:
        self.llm = llm_client or DeepSeekClient()

    def generate_from_items(
        self,
        outfit_items: Sequence[Dict[str, Any]],
        event_theme: str = "黑五狂欢",
        timeout_s: float = 3.0,
        locale: str = "zh",
    ) -> Dict[str, Any]:
        if outfit_items and isinstance(outfit_items[0], dict) and outfit_items[0].get("photo_key"):
            return self._describe(outfit_items, event_theme, timeout_s, locale)
        if len(outfit_items) < 3:
            return preset_commentary(outfit_items, event_theme, locale=locale)
        return self.generate_commentary(
            outfit_items[0],
            outfit_items[1],
            outfit_items[2],
            event_theme=event_theme,
            timeout_s=timeout_s,
            locale=locale,
        )

    def generate_commentary(
        self,
        top_item: Union[str, Dict[str, Any]],
        bottom_item: Union[str, Dict[str, Any]],
        shoes_item: Union[str, Dict[str, Any]],
        event_theme: str = "黑五狂欢",
        timeout_s: float = 3.0,
        locale: str = "zh",
    ) -> Dict[str, Any]:
        top = _resolve_item(top_item, "潮酷上装")
        bottom = _resolve_item(bottom_item, "百搭下装")
        shoes = _resolve_item(shoes_item, "休闲鞋履")
        return self._describe([top, bottom, shoes], event_theme, timeout_s, locale)

    def _describe(self, items, event_theme, timeout_s, locale):
        lang = _primary_lang(locale)
        pack = LOCALE_LABELS.get(lang, LOCALE_LABELS["en"])

        if not self.llm.is_configured:
            return preset_commentary(items, event_theme, locale=locale)

        slot_labels = {
            "top": "上衣", "bottom": "下装", "shoes": "鞋履", "socks": "袜子",
            "dress": "连衣裙", "acc": "配饰",
        }
        use_zh = lang in ("zh", "zh-hant")
        descriptions = []
        for index, item in enumerate(items):
            slot = item.get("slot_type") or ("top", "bottom", "shoes")[min(index, 2)]
            raw_name = item.get("name_zh") if use_zh else (item.get("name_en") or item.get("name_zh"))
            local_name = _localized_item_name(item, lang)
            display_name = f"{local_name} ({raw_name})" if raw_name and local_name != raw_name else (local_name or raw_name)
            descriptions.append(
                f"{slot_labels.get(slot, slot)}：{display_name}（颜色：{item.get('color', '')}，标签：{','.join(item.get('tags', []))}）"
            )
        user_prompt = "\n".join([f"目标输出语言 locale：{locale}", f"商业大促主题：{event_theme}", *descriptions])
        try:
            res, _ = self.llm.chat_json(
                system_prompt=COMMENTARY_SYSTEM_PROMPT,
                user_prompt=user_prompt,
                temperature=0.72,
                max_tokens=300,
                timeout_s=timeout_s,
            )
            title = str(res.get("outfit_title") or "").strip()[:48]
            style_tag = str(res.get("style_tag") or pack["style"]).strip()[:32]
            rarity = str(res.get("rarity_label") or _compute_rarity(items)).strip().upper()
            if rarity not in ("SSR", "SR", "R"):
                rarity = _compute_rarity(items)
            commentary = str(res.get("commentary") or "").strip()[:220]
            roast = str(res.get("roast") or "").strip()[:180]
            styling_tip = str(res.get("styling_tip") or "").strip()[:180]
            share_caption = str(res.get("share_caption") or "").strip()[:140]

            if not title or not commentary:
                return preset_commentary(items, event_theme, locale=locale)

            player_text = " ".join((title, style_tag, commentary, roast, styling_tip, share_caption))
            violated, _ = contains_prize_promise(player_text)
            if violated or PERSONAL_TRAITS.search(player_text):
                return preset_commentary(items, event_theme, locale=locale)

            return {
                "outfit_title": title,
                "style_tag": style_tag,
                "rarity_label": rarity,
                "commentary": commentary,
                "roast": roast,
                "styling_tip": styling_tip,
                "share_caption": share_caption or pack["share"],
                "source": "ai",
                "label": pack["ai"],
                "locale": locale,
                "rarity_affects_rewards": False,
            }
        except (LLMConfigurationError, LLMProviderError, Exception):
            return preset_commentary(items, event_theme, locale=locale)
