import {dictKey,intlTag,isRtl,localeLabel,t as campaignText} from './i18n.js';

const keys='promotion fitting tops bottoms shoes accessories marketLabel language saved edit hero demo drag reset full face fabric feet model modelHint styled chances instruction tryAccessories viewAll spin recover retry ai savePng share shopTitle shopCaption more rulesTitle rewardNote collection album localAlbum studio standalone details close tryOn saveProduct all loading3d webglFailed currentLook color sku displayAsset editorialItem savedItem ear neck eyes hair noSelection pearl hoop drop silk scarf tie amber wire original chestnut busy recovered ended early exhausted unsupported pending won lost noAlbum stylingPending offline localizedLook localizedText aiFallback shareDone shareBonus lookTitle subtotal hand'.split(' ');
const lines={
  en:'Play & discover the edit|Fitting Room|Tops|Bottoms|Shoes|Accessories|Market|Language|Saved|The Style Edit|The Fitting Room|Demo activity|Drag to rotate|Reset view|Full look|Face & jewelry|Fabric|Shoes|Choose your model|See the same pieces on different silhouettes.|STYLED FOR YOU|plays left|Tap a piece to see its details.|Try on accessories|View all|Shuffle my look|Recover this play|Retry|Ask AI for styling notes|Save PNG|Share look|Shop the edit|Explore the pieces and see how they style together.|View more pieces|Activity rules & rewards|Rewards are simulated for the competition demo.|Style collection|My saved looks|Looks saved in this browser.|Campaign studio|Standalone demo|Product details|Close|Try on in 3D|Save product|All|Loading 3D model…|3D is unavailable. You can still browse the items in this look.|Your look|Color|SKU|3D sample made for this fictional item.|The 3D preview illustrates the design.|Product saved|Earrings|Scarves & ties|Eyewear|Hair|None|Green pearls|Gold hoops|Crystal drops|Silk scarf|Printed scarf|Burgundy tie|Amber sunglasses|Gold frames|Original style|Chestnut waves|Styling your look…|Your play was recovered.|This activity has ended.|This activity has not started.|You have used all your plays.|This activity uses a different game.|A previous play needs to be recovered.|You received|No reward this round. Your look is saved.|Your looks will appear here after you play.|Loading preview…|The activity could not be loaded. Please retry.|Your latest look|Explore the silhouette, texture and accessories in the fitting room.|A preset note is shown for this look.|Share ready.|Extra plays added|Your look|Look total|Hand & cuff',
  zh:'参与活动并探索单品|试衣间|上衣|下装|鞋履|配饰|站点|语言|收藏|活动选品|3D 试衣间|演示活动|拖动查看侧面与背面|回到正面|全身|脸部与配饰|手部与面料|鞋履|选择模特|比较同款在不同体型上的效果。|今日搭配|次机会|点击单品可查看详情。|试戴配饰|查看全部|摇出我的穿搭|找回本轮结果|刷新活动|请 AI 点评这套穿搭|保存 PNG|分享造型|探索活动单品|挑选商品，在模特身上查看搭配效果。|查看更多单品|奖池与玩法规则|奖品为比赛模拟权益。|风格图鉴|我的穿搭记录|本浏览器保存的造型。|运营工作台|独立演示|商品详情|关闭|在模特身上试看|收藏商品|全部|正在载入 3D 模型…|暂时无法显示 3D，可以继续浏览这套商品。|你的搭配|颜色|款号|根据虚构商品制作的 3D 样品。|3D 用于展示商品设计。|商品已收藏|耳饰|颈饰|眼镜|发型|无|墨绿珍珠耳环|细金圈|水晶长耳坠|墨绿真丝方巾|印花长围巾|酒红斜纹领带|猫眼墨镜|细金框眼镜|原发型|栗棕波浪|正在搭配…|已找回本轮记录。|活动已结束。|活动尚未开始。|本期机会已用完。|当前活动使用其他玩法。|有一轮结果待确认，请先找回。|本轮获得|本次未中奖，穿搭卡已收藏。|完成一轮后，作品会出现在这里。|正在加载预览…|无法连接活动，请重试。|本轮搭配|在试衣间查看版型、面料和配饰。|已保留本套搭配的预设评语。|分享已就绪。|已增加机会|你的搭配|搭配合计|手部与袖口',
  fr:'Jouez et découvrez la sélection|Cabine d’essayage|Hauts|Bas|Chaussures|Accessoires|Marché|Langue|Favoris|La sélection style|La cabine d’essayage|Activité de démonstration|Faites glisser pour pivoter|Vue de face|Tenue complète|Visage et bijoux|Matière|Chaussures|Choisir un modèle|Comparez les mêmes pièces sur différentes silhouettes.|VOTRE SÉLECTION|essais restants|Touchez une pièce pour voir ses détails.|Essayer les accessoires|Tout voir|Composer ma tenue|Récupérer cet essai|Réessayer|Demander un conseil à l’IA|Enregistrer le PNG|Partager la tenue|Explorer la sélection|Découvrez les pièces et leurs associations.|Voir plus de pièces|Règles et récompenses|Les récompenses sont simulées pour la démonstration.|Collection de styles|Mes tenues enregistrées|Tenues enregistrées dans ce navigateur.|Studio de campagne|Démo autonome|Détails du produit|Fermer|Essayer en 3D|Ajouter aux favoris|Tout|Chargement du modèle 3D…|La 3D est indisponible. Vous pouvez parcourir les articles.|Votre tenue|Couleur|Référence|Modèle 3D conçu pour ce produit fictif.|L’aperçu 3D illustre le design.|Produit ajouté aux favoris|Boucles d’oreilles|Foulards et cravates|Lunettes|Coiffure|Aucun|Perles vertes|Créoles dorées|Pendants en cristal|Carré de soie|Foulard imprimé|Cravate bordeaux|Lunettes ambrées|Monture dorée|Coupe d’origine|Ondulations châtain|Composition de la tenue…|Votre essai a été retrouvé.|Cette activité est terminée.|Cette activité n’a pas encore commencé.|Vous avez utilisé tous vos essais.|Cette activité propose un autre jeu.|Un essai précédent doit être récupéré.|Vous avez reçu|Aucune récompense. Votre tenue est enregistrée.|Jouez pour retrouver vos tenues ici.|Chargement de l’aperçu…|Impossible de charger l’activité. Réessayez.|Votre dernière tenue|Explorez la coupe, la matière et les accessoires dans la cabine.|Un conseil prédéfini est affiché.|Partage prêt.|Essais supplémentaires|Votre tenue|Total de la tenue|Main et manche',
  ja:'コーディネートを楽しむ|試着室|トップス|ボトムス|シューズ|アクセサリー|マーケット|言語|保存済み|スタイル特集|3D 試着室|デモイベント|ドラッグで回転|正面に戻す|全身|顔とアクセサリー|素材|シューズ|モデルを選ぶ|同じアイテムを異なる体型で比較できます。|あなたのスタイル|回プレイ可能|気になるアイテムをタップして詳細を見ましょう。|アクセサリーを試す|すべて見る|ランダムコーデ|結果を復元|再試行|AIにスタイルを相談|PNGを保存|コーデをシェア|アイテムを見る|アイテムの組み合わせを楽しみましょう。|もっと見る|ルールと特典|特典はデモ用です。|スタイル図鑑|保存したコーデ|このブラウザーに保存されます。|運営スタジオ|スタンドアロンデモ|商品詳細|閉じる|3Dで試着|商品を保存|すべて|3Dモデルを読み込み中…|3Dは利用できません。商品は引き続きご覧いただけます。|あなたのコーデ|カラー|商品番号|架空の商品をもとに制作した3Dモデルです。|デザインのプレビューです。|商品を保存しました|イヤリング|スカーフ・ネクタイ|アイウェア|ヘアスタイル|なし|グリーンパール|ゴールドフープ|クリスタル|シルクスカーフ|柄スカーフ|バーガンディネクタイ|アンバーサングラス|ゴールドフレーム|オリジナル|栗色のウェーブ|コーデを作成中…|結果を復元しました。|イベントは終了しました。|イベント開始前です。|プレイ回数を使い切りました。|別のゲームが設定されています。|前回の結果を復元してください。|獲得した特典|特典はありません。コーデは保存済みです。|プレイ後にコーデが表示されます。|プレビューを読み込み中…|イベントを読み込めません。|最新のコーデ|試着室でシルエットや素材を確認しましょう。|定型コメントを表示しています。|共有の準備ができました。|追加プレイ回数|あなたのコーデ|合計|手元と袖口',
  ar:'العب واكتشف التشكيلة|غرفة القياس|ملابس علوية|ملابس سفلية|أحذية|إكسسوارات|السوق|اللغة|المحفوظات|تشكيلة الأزياء|غرفة القياس ثلاثية الأبعاد|فعالية تجريبية|اسحب للتدوير|إعادة ضبط العرض|الإطلالة الكاملة|الوجه والمجوهرات|القماش|الأحذية|اختر عارض الأزياء|قارن القطع نفسها على أشكال مختلفة.|اختيارات لك|محاولات متبقية|اضغط على قطعة لعرض تفاصيلها.|جرّب الإكسسوارات|عرض الكل|نسّق إطلالتي|استرد المحاولة|أعد المحاولة|اطلب اقتراحًا من الذكاء الاصطناعي|حفظ PNG|مشاركة الإطلالة|تصفّح التشكيلة|اكتشف تنسيقات القطع معًا.|عرض المزيد|قواعد الفعالية والمكافآت|المكافآت تجريبية.|مجموعة الإطلالات|إطلالاتي المحفوظة|الإطلالات محفوظة في هذا المتصفح.|استوديو الحملات|نسخة تجريبية مستقلة|تفاصيل المنتج|إغلاق|جرّب بتقنية 3D|حفظ المنتج|الكل|جارٍ تحميل النموذج…|العرض ثلاثي الأبعاد غير متاح. يمكنك تصفح المنتجات.|إطلالتك|اللون|رمز المنتج|نموذج ثلاثي الأبعاد لمنتج افتراضي.|المعاينة توضح التصميم.|تم حفظ المنتج|أقراط|أوشحة وربطات عنق|نظارات|تصفيفة الشعر|بدون|لؤلؤ أخضر|حلقات ذهبية|كريستال متدلٍ|وشاح حريري|وشاح مطبوع|ربطة عنق عنابية|نظارات كهرمانية|إطار ذهبي|التصفيفة الأصلية|تموّجات كستنائية|جارٍ تنسيق الإطلالة…|تم استرداد المحاولة.|انتهت الفعالية.|لم تبدأ الفعالية بعد.|نفدت المحاولات.|تستخدم هذه الفعالية لعبة أخرى.|استرد المحاولة السابقة.|حصلت على|لا توجد مكافأة هذه المرة. تم حفظ إطلالتك.|ستظهر الإطلالات هنا بعد اللعب.|جارٍ التحميل…|تعذّر تحميل الفعالية.|أحدث إطلالة|استكشف القصة والقماش والإكسسوارات في غرفة القياس.|تظهر ملاحظة جاهزة لهذه الإطلالة.|المشاركة جاهزة.|محاولات إضافية|إطلالتك|إجمالي الإطلالة|اليد والكُم',
  es:'Juega y descubre la selección|Probador|Partes de arriba|Partes de abajo|Calzado|Accesorios|Mercado|Idioma|Guardados|La selección de estilo|Probador 3D|Actividad de demostración|Arrastra para girar|Restablecer vista|Conjunto completo|Rostro y joyas|Tejido|Calzado|Elige tu modelo|Compara las mismas prendas en distintas siluetas.|HECHO PARA TI|intentos disponibles|Toca una prenda para ver sus detalles.|Prueba accesorios|Ver todo|Combinar mi conjunto|Recuperar intento|Reintentar|Pedir consejos a la IA|Guardar PNG|Compartir conjunto|Explora la selección|Descubre las prendas y cómo combinarlas.|Ver más prendas|Reglas y recompensas|Las recompensas son simuladas.|Colección de estilos|Mis conjuntos guardados|Conjuntos guardados en este navegador.|Estudio de campañas|Demo independiente|Detalles del producto|Cerrar|Probar en 3D|Guardar producto|Todo|Cargando modelo 3D…|La vista 3D no está disponible. Puedes explorar las prendas.|Tu conjunto|Color|Referencia|Modelo 3D de un producto ficticio.|La vista 3D ilustra el diseño.|Producto guardado|Aretes|Pañuelos y corbatas|Lentes|Peinado|Ninguno|Perlas verdes|Aros dorados|Cristales colgantes|Pañuelo de seda|Bufanda estampada|Corbata burdeos|Lentes ámbar|Montura dorada|Estilo original|Ondas castañas|Creando tu conjunto…|Se recuperó tu intento.|Esta actividad ha terminado.|La actividad aún no empieza.|Usaste todos tus intentos.|Esta actividad usa otro juego.|Recupera el intento anterior.|Recibiste|Sin premio esta vez. Tu conjunto quedó guardado.|Tus conjuntos aparecen aquí después de jugar.|Cargando vista previa…|No se pudo cargar la actividad.|Tu último conjunto|Explora el corte, el tejido y los accesorios en el probador.|Se muestra un comentario predefinido.|Compartir listo.|Intentos adicionales|Tu conjunto|Total del conjunto|Mano y puño'
};
const dictionaries=Object.fromEntries(Object.entries(lines).map(([lang,line])=>[lang,Object.fromEntries(line.split('|').map((v,i)=>[keys[i],v]))]));
const photoAndSockLabels={
  en:['Socks','Cream ribbed ankle socks','Forest double-stripe crew socks','Enlarge photo','Reduce photo','Bags','Burgundy tote','Wristwear','Lavender watch'],
  zh:['袜饰','奶油白罗纹短袜','森林绿双杠中筒袜','放大商品图','缩小商品图','手袋','酒红托特包','腕饰','薰衣草紫手表'],
  fr:['Chaussettes','Socquettes côtelées crème','Chaussettes vert forêt à deux bandes','Agrandir la photo','Réduire la photo','Sacs','Cabas bordeaux','Poignet','Montre lavande'],
  es:['Calcetines','Tobilleros de canalé crema','Calcetines verde bosque con dos rayas','Ampliar foto','Reducir foto','Bolsos','Bolso tote burdeos','Muñeca','Reloj lavanda'],
  ja:['ソックス','クリーム色のリブソックス','深緑のダブルラインソックス','商品写真を拡大','商品写真を縮小','バッグ','ボルドーのトート','腕まわり','ラベンダーの腕時計'],
  ar:['الجوارب','جوارب كريمية مضلعة قصيرة','جوارب خضراء بخطين','تكبير صورة المنتج','تصغير الصورة','حقائب','حقيبة عنابية','إكسسوارات المعصم','ساعة لافندر']
};
for(const [lang,words] of Object.entries(photoAndSockLabels)){
  ['socks','crew','varsity','enlargePhoto','reducePhoto','bag','tote','wrist','watch'].forEach((key,i)=>{dictionaries[lang][key]=words[i];});
}
export const languages={en:'English',fr:'Français',es:'Español',ja:'日本語',ar:'العربية',zh:'简体中文'};
export const markets={
  US:{label:'United States',lang:'en',locale:'en-US',currency:'USD',timezone:'America/New_York'},
  FR:{label:'France',lang:'fr',locale:'fr-FR',currency:'EUR',timezone:'Europe/Paris'},
  JP:{label:'日本',lang:'ja',locale:'ja-JP',currency:'JPY',timezone:'Asia/Tokyo'},
  MX:{label:'México',lang:'es',locale:'es-MX',currency:'MXN',timezone:'America/Mexico_City'},
  AU:{label:'Australia',lang:'en',locale:'en-AU',currency:'AUD',timezone:'Australia/Sydney'},
  AE:{label:'الإمارات',lang:'ar',locale:'ar-AE',currency:'AED',timezone:'Asia/Dubai'}
};
// Campaign translations shared with Ops Studio also drive the matching controls in the 3D storefront.
const campaignKeys={fitting:'lookStage',hero:'lookStage',tops:'catTop',bottoms:'catBottom',shoes:'catShoes',
  language:'langLabel',drag:'orbitHelp',reset:'orbitResetTitle',full:'viewFull',face:'viewFace',fabric:'viewFabric',
  feet:'viewFeet',tryAccessories:'stylingHeading',spin:'defaultCta',recover:'recoverBtn',retry:'retryBtn',
  ai:'enrichBtn',savePng:'saveBtn',share:'shareBtn',rulesTitle:'rulesSummary',rewardNote:'rulesDisclaimer',
  collection:'collectionHeading',album:'albumSummary',localAlbum:'albumDesc',studio:'navStudio',standalone:'demoLink',
  ear:'accGroup_ear',neck:'accGroup_neck',eyes:'accGroup_eyes',hair:'accGroup_hair',noSelection:'acc_ear_none',
  pearl:'acc_ear_pearl',hoop:'acc_ear_hoop',drop:'acc_ear_drop',silk:'acc_neck_silk',scarf:'acc_neck_scarf',
  tie:'acc_neck_tie',amber:'acc_eyes_amber',wire:'acc_eyes_wire',original:'acc_hair_bun',chestnut:'acc_hair_wave',
  early:'statusNotStarted',ended:'statusEnded',unsupported:'otherGameplay',exhausted:'statusExhausted',
  pending:'confirmPending',busy:'spinning',recovered:'confirmedRecord',noAlbum:'albumEmpty',aiFallback:'aiFallback'};

export function storeText(key,locale){
  const language=dictKey(locale);
  if(dictionaries[language]?.[key])return dictionaries[language][key];
  if(campaignKeys[key])return campaignText(locale,campaignKeys[key]);
  return dictionaries[language==='zh-hant'?'zh':'en'][key]||key;
}

class StoreLocale{
  constructor(){
    this.explicit=new URLSearchParams(globalThis.location?.search).get('lang');
    this.chooseMarket('US');
  }
  chooseMarket(region,configured,activityLocales=[]){
    this.region=region;
    const options=new Map(Object.entries(languages));
    for(const code of [configured,...activityLocales].filter(Boolean)){
      if(!options.has(code))options.set(code,localeLabel(code));
    }
    this.options=options;
    const requested=this.explicit||configured||markets[region]?.lang||'en';
    const key=dictKey(requested);
    this.selection=Array.from(options.keys()).find(code=>code.toLowerCase()===requested.toLowerCase())||
      Array.from(options.keys()).find(code=>dictKey(code)===key)||configured||markets[region]?.lang||'en';
    this.language=dictKey(this.selection);
    this.locale=this.selection.includes('-')?intlTag(this.selection):
      markets[region]?.lang===this.selection?markets[region].locale:intlTag(this.selection);
  }
  text(key){return storeText(key,this.locale);}
  apply(){
    document.title='Style Slot | '+this.text('hero');
    document.documentElement.lang=this.locale;
    document.documentElement.dir=isRtl(this.locale)?'rtl':'ltr';
    for(const node of document.querySelectorAll('[data-t]'))node.textContent=this.text(node.dataset.t);
    for(const node of document.querySelectorAll('[data-label]'))node.setAttribute('aria-label',this.text(node.dataset.label));
  }
  amount(number,currency='USD'){
    return new Intl.NumberFormat(this.locale||this.language,{style:'currency',currency,currencyDisplay:'code'}).format(number);
  }
}
export const localize=new StoreLocale();
export const t=key=>localize.text(key);
