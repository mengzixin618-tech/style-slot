"""Player-facing campaign templates for additional site languages."""

# Each entry supplies the same public fields as the original six-language templates.
from typing import NamedTuple


class MarketCopy(NamedTuple):
    year_end: str
    subtitle: str
    cta: str
    school: str
    season: str
    black_friday: str
    valentine: str
    double_12: str
    anniversary: str
    win: str
    miss: str
    rules: str


MARKET_COPY = {
    'de': MarketCopy('Outfits zum Jahresende','Stelle ein Outfit zusammen und entdecke die Gewinne.','An der Verlosung teilnehmen','Looks zum Schulstart','Looks der Saison','November-Looks','Looks zum Valentinstag','Looks zum 12.12.','Jubiläums-Looks','Du hast einen Preis gewonnen.','Diesmal hast du nichts gewonnen.','Prüfe vor der Teilnahme die Bedingungen der Gewinne.'),
    'pt': MarketCopy('Looks de fim de ano','Monte seu look e confira os prêmios do sorteio.','Participar do sorteio','Looks de volta às aulas','Guarda-roupa da estação','Looks de novembro','Looks para um encontro','Looks de 12.12','Looks de aniversário','Você ganhou um prêmio.','Desta vez você não ganhou.','Confira as condições dos prêmios antes de participar.'),
    'pt-pt': MarketCopy('Looks de fim de ano','Cria o teu conjunto e descobre os prémios em sorteio.','Participar no sorteio','Looks de regresso às aulas','Guarda-roupa da estação','Looks de novembro','Looks para um encontro','Looks de 12.12','Looks de aniversário','Ganhaste um prémio.','Desta vez não ganhaste.','Consulta as condições dos prémios antes de participar.'),
    'it': MarketCopy('Look di fine anno','Componi un look e scopri i premi in palio.','Partecipa all’estrazione','Look per il rientro a scuola','Guardaroba di stagione','Look di novembre','Look per San Valentino','Look del 12.12','Look per l’anniversario','Hai vinto un premio.','Questa volta non hai vinto.','Controlla le condizioni dei premi prima di partecipare.'),
    'id': MarketCopy('Gaya akhir tahun','Padukan busanamu dan lihat hadiah undian.','Ikuti undian','Gaya kembali ke sekolah','Busana musim ini','Gaya November','Gaya untuk kencan','Gaya 12.12','Gaya hari jadi','Kamu mendapatkan hadiah.','Kali ini kamu belum menang.','Periksa ketentuan hadiah sebelum mengikuti undian.'),
    'ko': MarketCopy('연말 코디','코디를 완성하고 추첨 경품을 확인하세요.','추첨 참여','새 학기 코디','시즌 옷장','11월 코디','데이트 코디','12.12 코디','기념일 코디','경품에 당첨됐어요.','이번에는 당첨되지 않았어요.','참여하기 전에 경품 이용 조건을 확인하세요.'),
    'nl': MarketCopy('Outfits voor de feestdagen','Stel je outfit samen en bekijk de prijzen.','Meedoen aan de trekking','Looks voor het nieuwe schooljaar','Garderobe van het seizoen','Novemberlooks','Looks voor een date','Looks voor 12.12','Jubileumlooks','Je hebt een prijs gewonnen.','Deze keer heb je niets gewonnen.','Bekijk de prijsvoorwaarden voordat je meedoet.'),
    'pl': MarketCopy('Stylizacje na koniec roku','Ułóż stylizację i sprawdź nagrody w losowaniu.','Weź udział w losowaniu','Stylizacje na początek szkoły','Sezonowa garderoba','Listopadowe stylizacje','Stylizacje na randkę','Stylizacje na 12.12','Stylizacje jubileuszowe','Wygrywasz nagrodę!','Tym razem bez wygranej.','Przed udziałem sprawdź warunki przyznawania nagród.'),
    'sv': MarketCopy('Stilar för årets slut','Sätt ihop en outfit och se vilka priser du kan vinna.','Delta i dragningen','Stilar för skolstarten','Säsongens garderob','Novemberstilar','Stilar för dejten','Stilar för 12.12','Jubileumsstilar','Du har vunnit ett pris.','Ingen vinst den här gången.','Läs villkoren för priserna innan du deltar.'),
    'th': MarketCopy('ลุคส่งท้ายปี','จัดลุคของคุณและดูรางวัลที่มีให้ลุ้น','ร่วมจับรางวัล','ลุคเปิดเทอม','ตู้เสื้อผ้าประจำฤดู','ลุคเดือนพฤศจิกายน','ลุคไปเดต','ลุค 12.12','ลุคฉลองครบรอบ','คุณได้รับรางวัล','ครั้งนี้ยังไม่ถูกรางวัล','ตรวจสอบเงื่อนไขของรางวัลก่อนเข้าร่วม'),
    'he': MarketCopy('לוקים לסוף השנה','הרכיבו לוק וגלו אילו פרסים משתתפים בהגרלה.','השתתפות בהגרלה','לוקים לחזרה ללימודים','מלתחה עונתית','לוקים לנובמבר','לוקים לדייט','לוקים ל־12.12','לוקים ליום השנה','זכית בפרס.','הפעם לא זכית.','כדאי לבדוק את תנאי הפרסים לפני ההשתתפות.'),
    'ms': MarketCopy('Gaya akhir tahun','Padankan pakaian anda dan lihat hadiah cabutan.','Sertai cabutan','Gaya kembali ke sekolah','Almari pakaian musim ini','Gaya November','Gaya untuk janji temu','Gaya 12.12','Gaya ulang tahun','Anda memenangi hadiah.','Tiada hadiah kali ini.','Semak syarat hadiah sebelum menyertai cabutan.'),
    'vi': MarketCopy('Phối đồ cuối năm','Phối một bộ đồ và khám phá các phần thưởng.','Tham gia bốc thăm','Phối đồ mùa tựu trường','Tủ đồ theo mùa','Phối đồ tháng 11','Phối đồ hẹn hò','Phối đồ ngày 12.12','Phối đồ ngày kỷ niệm','Bạn đã trúng thưởng.','Lần này bạn chưa trúng thưởng.','Xem điều kiện nhận thưởng trước khi tham gia.'),
    'hi': MarketCopy('साल के अंत के परिधान','अपनी पोशाक तैयार करें और ड्रॉ के इनाम देखें।','ड्रॉ में भाग लें','स्कूल वापसी के परिधान','मौसम के परिधान','नवंबर के परिधान','डेट के लिए परिधान','12.12 के परिधान','सालगिरह के परिधान','आपने इनाम जीता है।','इस बार इनाम नहीं मिला।','भाग लेने से पहले इनाम की शर्तें देखें।'),
    'fil': MarketCopy('Mga pormang pangwakas ng taon','Bumuo ng porma at tingnan ang mga premyo sa bunutan.','Sumali sa bunutan','Mga porma sa pasukan','Mga damit para sa panahon','Mga porma sa Nobyembre','Mga porma para sa date','Mga porma sa 12.12','Mga porma para sa anibersaryo','Nanalo ka ng premyo.','Walang premyo sa pagkakataong ito.','Tingnan ang mga kondisyon ng premyo bago sumali.'),
    'zh-hant': MarketCopy('年末穿搭','搭配一套造型，查看本場可獲得的獎品。','參加抽獎','開學穿搭','換季衣櫥','十一月穿搭','情人節穿搭','雙12穿搭','週年穿搭','已獲得本輪獎品。','本輪未中獎。','參加抽獎前請查看各獎項的使用條件。'),
}


def template(locale):
    tag = locale.lower().replace('_', '-')
    if tag.startswith(('zh-hant', 'zh-hk', 'zh-tw', 'zh-mo')):
        return MARKET_COPY['zh-hant']
    return MARKET_COPY.get(tag) or MARKET_COPY.get(tag.split('-')[0])
