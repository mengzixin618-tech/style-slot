import {dictKey,playerLanguage,siteLanguageKey} from './i18n.js';

const packs={
  en: {chooseCharacter:'Choose a fitting character', confirmCharacter:'Confirm character', packTitle:'Outfit pack', spin:'Pull the ribbon', flipAll:'Reveal all', save:'Save look', collection:'My looks', close:'Close', language:'Language'},
  zh: {chooseCharacter:'选择试衣角色', confirmCharacter:'确认角色', packTitle:'穿搭卡包', spin:'拉开丝带', flipAll:'一键翻开', save:'收藏造型', collection:'我的造型', close:'关闭', language:'语言'},
  fr:{
    roundRecorded:'Votre résultat a été enregistré. Synchronisez pour charger la tenue.',syncRound:'Synchroniser la tenue',roundAwards:'Voir les lots obtenus',
    drawCost:'1 tirage',freeRibbon:'Essayage gratuit · Illimité',requestingRound:'Récupération du résultat…',tagsReady:'Les étiquettes sont prêtes. Retournez-les une par une ou toutes ensemble.',
    copyInvite:'Copier le lien d’invitation',inviteCopied:'Lien d’invitation copié',socialHint:"Partagez sur Instagram, WhatsApp ou Facebook. Vos amis comptent après leur premier pack.",localLink:"Adresse de test locale. Utilisez l’adresse publique sur Instagram, WhatsApp ou Facebook.",
    exitPreview:'Retour à l’activité',testDraw:'Tester le tirage',previewWin:'Lot du tirage de test',
    winHeading:'Vous avez gagné !',previewChances:'Tirages illimités aux probabilités publiées',previewCount:'Sur cette page : {draws} tirages · {wins} gains',
    freeStyling:'Composer ma tenue',stylingGuide:'Essayez des pièces de la garde-robe. Touchez « Retirer » sous le mannequin pour en enlever une.',
    wardrobeGuide:'Sélectionnez une pièce pour l’essayer. Sélectionnez-la à nouveau pour la retirer.',
    currentlyWorn:'Pièces portées',takeOff:'Retirer',removedItem:'Pièce retirée · {name}',
    livePreview:'Essayage en direct',clearOutfit:'Retirer toute la tenue',clearedOutfit:'Tenue retirée.',
    previewLabel:'Aperçu de l’essayage',assetPending:'Image d’essayage en préparation',
    avatarBodySize:'Gabarit',avatarBodySmall:'Petit',avatarBodyMedium:'Moyen',avatarBodyLarge:'Grand',
    outfitPending:'Des images d’essayage sont encore en préparation pour cette tenue.',unavailable:'Impossible de charger une image d’essayage.',
    fitting:'Cabine',wardrobe:'Garde-robe',saved:'Favoris',collection:'Looks sauvegardés',
    dex:'Collection de tenues',trophyRoom:'Trophées',history:'Historique',spin:'Tirer le ruban',
    packTitle:'Sac de tenues',packContents:'Contenu du sac',packTop:'Haut',packBottom:'Bas',packAccessory:'Accessoire surprise',
    packDress:'Une robe occupe les deux emplacements',packHelp:'Faites pivoter le sac ou tirez le ruban vers la droite',
    skip:'Passer l’ouverture',flipAll:'Tout retourner',flipOne:'Retourner',sweepHint:'Maintenez et glissez de gauche à droite pour révéler les étiquettes',
    viewResult:'Voir la carte du look',turnLeft:'Tourner le sac à gauche',turnRight:'Tourner le sac à droite',
    chooseCharacter:'Choisir un mannequin',changeCharacter:'Changer de mannequin',confirmCharacter:'Confirmer',
    pickerHelp:'Le personnage choisi détermine les tenues du sac. Tous les essayages utilisent le même mannequin.',gender:'Genre',shape:'Silhouette',tone:'Teint',
    female:'Femme',slim:'Fine',curvy:'Pulpeuse',regular:'Moyenne',light:'Clair',medium:'Moyen',deep:'Foncé',
    all:'Tout',top:'Hauts',bottom:'Bas',shoes:'Chaussures',socks:'Chaussettes',acc:'Accessoires',dress:'Robes',
    full:'Plein pied',torso:'Haut',legs:'Bas',feet:'Chaussures',photo:'Essayage IA',drag:'Glissez pour pivoter',
    intro:'articles',sets:'tenues',copy:'Choisissez un article pour l’essayer.',
    save:'Sauvegarder le look',savedLook:'Sauvegardé ✓',card:'Télécharger le PNG',roastCard:'Carte du look',
    dexCount:'Collectés',newPiece:'Nouveau',uncollected:'À trouver',viewNew:'Voir les nouveautés',allCollected:'Tous déjà collectés',
    firstLook:'Premier look',shoeBadge:'Collection de chaussures',tenBadge:'Dix articles',badgeLocked:'Verrouillé',
    badgeWon:'Trophée débloqué',badgeUnlocked:'Débloqué',firstGoal:'Ouvrir le premier sac',shoeGoal:'Trouver 3 chaussures différentes',tenGoal:'Trouver 10 articles différents',
    locked:'Confirmé',oldLook:'Historique',backToCharacter:'Revenir au mannequin choisi',previous:'Dernier look du tirage',
    note:'Avis styliste',share:'Partager ce look',bonus:'Essais bonus',release:'Libérer la pièce',kept:'Pièce gardée',
    sku:'Référence',source:'Voir sur SHEEN ↗',details:'Détails',try:'Essayer cette pièce',zoom:'Agrandir',reset:'Taille initiale',
    empty:'Vos looks sauvegardés apparaîtront ici.',noHistory:'Vos cartes apparaîtront ici.',
    failed:'Chargement impossible. Réessayez.',retryFree:'Réessayer',needCharacter:'Choisissez un mannequin.',
    noMatch:'Aucun look compatible. Choisissez un autre mannequin.',
    opening:'Préparation de votre tenue…',pairedDress:'Même robe que dans le haut',noAccessory:'Sans accessoire',
    savedCard:'Carte créée.',offline:'Reconnecter le tirage',close:'Fermer',packMute:'Couper le son',
    views:['Face','Avant gauche','Profil gauche','Arrière gauche','Dos','Arrière droit','Profil droit','Avant droit'],
  },
  es:{
    roundRecorded:'Tu resultado se ha guardado. Sincroniza para cargar el conjunto.',syncRound:'Sincronizar conjunto',roundAwards:'Ver premios obtenidos',
    drawCost:'1 tirada',freeRibbon:'Prueba gratis · Ilimitada',requestingRound:'Solicitando el resultado…',tagsReady:'Ya puedes revelar las etiquetas una por una o todas a la vez.',
    copyInvite:'Copiar enlace de invitación',inviteCopied:'Enlace de invitación copiado',socialHint:"Comparte en Instagram, WhatsApp o Facebook. Cada amigo cuenta al abrir su primer paquete.",localLink:"Dirección de prueba local. Usa la URL pública en Instagram, WhatsApp o Facebook.",
    exitPreview:'Volver a la actividad',testDraw:'Probar el sorteo',previewWin:'Premio de prueba',
    winHeading:'¡Has ganado!',previewChances:'Sorteos ilimitados con las probabilidades publicadas',previewCount:'En esta página: {draws} sorteos · {wins} premios',
    freeStyling:'Crea tu look',stylingGuide:'Pruébate prendas del armario. Pulsa «Quitar» debajo del modelo para quitarte una.',
    wardrobeGuide:'Elige una prenda para probártela. Tócala de nuevo para quitártela.',
    currentlyWorn:'Prendas que llevas',takeOff:'Quitar',removedItem:'Has quitado {name}',
    livePreview:'Prueba en directo',clearOutfit:'Quitar todo',clearedOutfit:'Has quitado todas las prendas.',
    previewLabel:'Vista previa del probador',assetPending:'Imagen de prueba en preparación',
    avatarBodySize:'Complexión',avatarBodySmall:'Pequeña',avatarBodyMedium:'Mediana',avatarBodyLarge:'Grande',
    outfitPending:'Algunas imágenes de prueba de este conjunto siguen en preparación.',unavailable:'No se pudo cargar una imagen de prueba.',
    fitting:'Probador',wardrobe:'Armario',saved:'Favoritos',collection:'Looks guardados',
    dex:'Colección de looks',trophyRoom:'Trofeos',history:'Historial',spin:'Tirar del lazo',
    packTitle:'Bolsa de looks',packContents:'Contenido de la bolsa',packTop:'Parte superior',packBottom:'Parte inferior',
    packAccessory:'Accesorio sorpresa',packDress:'Un vestido ocupa ambos espacios',
    packHelp:'Gira la bolsa o tira del lazo hacia la derecha',skip:'Saltar apertura',flipAll:'Voltear todo',flipOne:'Voltear',
    sweepHint:'Mantén presionado y desliza de izquierda a derecha para revelar las etiquetas',viewResult:'Ver tarjeta del look',
    turnLeft:'Girar a la izquierda',turnRight:'Girar a la derecha',chooseCharacter:'Elige un modelo',
    changeCharacter:'Cambiar modelo',confirmCharacter:'Confirmar',pickerHelp:'El personaje determina la selección de la bolsa. Todas las pruebas usan la misma modelo.',
    gender:'Género',shape:'Complexión',tone:'Tono de piel',female:'Mujer',slim:'Delgada',curvy:'Curvilínea',regular:'Media',
    light:'Claro',medium:'Medio',deep:'Oscuro',all:'Todos',top:'Partes superiores',bottom:'Partes inferiores',
    shoes:'Calzado',socks:'Calcetines',acc:'Accesorios',dress:'Vestidos',full:'Completo',torso:'Torso',legs:'Piernas',feet:'Calzado',
    intro:'artículos',sets:'looks',copy:'Elige una prenda para probarla.',
    save:'Guardar look',savedLook:'Guardado ✓',card:'Descargar PNG',roastCard:'Tarjeta del look',dexCount:'Coleccionados',
    newPiece:'Nuevo',uncollected:'Por descubrir',viewNew:'Ver artículos nuevos',allCollected:'Ya están en tu colección',
    locked:'Confirmado',oldLook:'Historial',backToCharacter:'Volver al modelo actual',previous:'Último look del sorteo',note:'Nota de estilo',
    share:'Compartir look',bonus:'Intentos adicionales',release:'Soltar prenda',kept:'Prenda conservada',sku:'Referencia',
    source:'Ver en SHEEN ↗',details:'Detalles',try:'Probar esta prenda',zoom:'Ampliar',reset:'Tamaño original',empty:'Aquí aparecen tus looks guardados.',
    noHistory:'Aquí aparecen tus tarjetas.',failed:'No se pudo cargar. Inténtalo de nuevo.',retryFree:'Volver a intentar',
    needCharacter:'Elige un modelo.',noMatch:'No hay un look compatible para este modelo.',opening:'Preparando tu look…',
    pairedDress:'El mismo vestido de arriba',noAccessory:'Sin accesorio',savedCard:'Tarjeta creada.',offline:'Volver a conectar',close:'Cerrar',packMute:'Silenciar',
    views:['Frente','Frente izquierdo','Perfil izquierdo','Trasera izquierda','Espalda','Trasera derecha','Perfil derecho','Frente derecho'],
  },
  ja:{
    roundRecorded:'結果は記録済みです。同期して最新のコーデを読み込んでください。',syncRound:'コーデを同期',roundAwards:'獲得した賞品を見る',
    drawCost:'1回分',freeRibbon:'無料試着 · 回数無制限',requestingRound:'今回の結果を取得中…',tagsReady:'タグを1枚ずつ、またはまとめてめくれます。',
    inviteProgress:'次の招待ボーナスまで {friends} / 3 人 · 本日の獲得 {bonus} / 2 回',carryBonus:'繰り越し {count} 回',
    shareLook:'コーデカードをシェア',inviteFriends:'友達を招待する',myRewards:'獲得した賞品',pointsUnit:'ポイント',redeemed:'引き換え済み（デモ）',redeemOffer:'アイテムを引き換える（デモ）',
    copyInvite:'招待リンクをコピー',inviteCopied:'招待リンクをコピーしました',socialHint:"Instagram、WhatsApp、Facebookでシェアできます。友達が初めてパックを開くとカウントされます。",localLink:"このアドレスはテスト用です。Instagram、WhatsApp、Facebookでは公開URLを使ってください。",
    exitPreview:'キャンペーンに戻る',testDraw:'試しに引く',previewWin:'お試し抽選の賞品',
    winHeading:'当選おめでとうございます！',previewChances:'回数無制限・設定された当選確率で抽選',previewCount:'このページ：抽選 {draws} 回・当選 {wins} 回',
    freeStyling:'自由にコーデ',stylingGuide:'ワードローブで試着。モデルの下の「外す」でアイテムを外せます。',
    wardrobeGuide:'商品画像を選ぶと試着できます。もう一度選ぶと外せます。',
    currentlyWorn:'着用中のアイテム',takeOff:'外す',removedItem:'{name}を外しました',
    livePreview:'リアルタイム試着',clearOutfit:'すべて外す',clearedOutfit:'すべてのアイテムを外しました。',
    previewLabel:'試着プレビュー',assetPending:'試着画像を準備中',
    avatarBodySize:'体型',avatarBodySmall:'小柄',avatarBodyMedium:'標準',avatarBodyLarge:'大柄',
    outfitPending:'このコーデの一部の試着画像は準備中です。',unavailable:'試着画像を読み込めませんでした。',
    fitting:'試着室',wardrobe:'ワードローブ',saved:'お気に入り',collection:'保存したコーデ',
    dex:'コーデ図鑑',trophyRoom:'トロフィー',history:'履歴',spin:'リボンを引く',packTitle:'コーデバッグ',
    packContents:'バッグの中身',packTop:'トップス',packBottom:'ボトムス',packAccessory:'ランダム小物',packDress:'ワンピースは上下2枠',
    packHelp:'バッグをドラッグして回転、リボンを右に引いて開ける',skip:'開封をスキップ',flipAll:'すべてめくる',flipOne:'めくる',
    sweepHint:'押したまま左から右へスライドしてタグをめくる',viewResult:'コーデカードを見る',turnLeft:'左へ回す',turnRight:'右へ回す',
    chooseCharacter:'モデルを選択',changeCharacter:'モデルを変更',confirmCharacter:'決定',pickerHelp:'キャラクターによってバッグのコーデ候補が変わります。試着プレビューには共通のモデルを使用します。',
    gender:'性別',shape:'体型',tone:'肌の色',female:'女性',slim:'細身',curvy:'曲線的',regular:'標準',light:'明るめ',medium:'中間',deep:'濃いめ',
    all:'すべて',top:'トップス',bottom:'ボトムス',shoes:'シューズ',socks:'靴下',acc:'小物',dress:'ワンピース',
    full:'全身',torso:'上半身',legs:'下半身',feet:'足元',photo:'AI 試着',drag:'ドラッグで回転',intro:'点',sets:'コーデ',
    copy:'アイテムを選んで試着できます。',save:'コーデを保存',savedLook:'保存済み ✓',
    card:'PNG を保存',roastCard:'コーデカード',dexCount:'収集済み',newPiece:'新着',uncollected:'未収集',viewNew:'今回の収集品',
    allCollected:'すべて収集済み',locked:'確定',oldLook:'履歴',backToCharacter:'現在のモデルへ',previous:'前回の抽選コーデ',
    note:'スタイルコメント',share:'コーデを共有',bonus:'追加回数',release:'アイテムを解除',kept:'キープ中',sku:'商品番号',
    source:'SHEEN で見る ↗',details:'商品詳細',try:'試着する',zoom:'拡大',reset:'元の大きさ',empty:'保存したコーデがここに表示されます。',
    noHistory:'開封したカードがここに表示されます。',failed:'読み込みに失敗しました。',retryFree:'もう一度試す',
    needCharacter:'モデルを選択してください。',noMatch:'このモデルに対応するコーデがありません。',opening:'コーデを準備中…',
    pairedDress:'上の枠と同じワンピース',noAccessory:'小物なし',savedCard:'カードができました。',offline:'抽選に再接続',close:'閉じる',packMute:'ミュート',
    views:['正面','左前','左側','左後','背面','右後','右側','右前'],
  },
  ar:{
    roundRecorded:'تم تسجيل نتيجتك. زامن لعرض أحدث إطلالة.',syncRound:'مزامنة الإطلالة',roundAwards:'عرض الجوائز المكتسبة',
    drawCost:'محاولة واحدة',freeRibbon:'تجربة مجانية · بلا حدود',requestingRound:'جارٍ طلب نتيجة هذه الجولة…',tagsReady:'البطاقات جاهزة. اكشفها واحدة تلو الأخرى أو كلها معًا.',
    copyInvite:'نسخ رابط الدعوة',inviteCopied:'تم نسخ رابط الدعوة',socialHint:"شارك على Instagram أو WhatsApp أو Facebook. يُحتسب الصديق عند فتح أول حزمة.",localLink:"عنوان اختبار محلي. استخدم عنوان الحملة العام على Instagram أو WhatsApp أو Facebook.",
    exitPreview:'العودة إلى الحملة',testDraw:'تجربة السحب',previewWin:'جائزة السحب التجريبي',
    winHeading:'مبارك الفوز!',previewChances:'سحوبات غير محدودة وفق الاحتمالات المنشورة',previewCount:'في هذه الصفحة: {draws} سحوبات · {wins} مرات فوز',
    freeStyling:'نسّقي إطلالتك',stylingGuide:'جرّبي قطعًا من الخزانة. اضغطي على «خلع» أسفل العارضة لخلع إحداها.',
    wardrobeGuide:'اختاري قطعة لتجربتها. اختاريها مرة أخرى لخلعها.',
    currentlyWorn:'القطع التي ترتدينها',takeOff:'خلع',removedItem:'تم خلع {name}',
    livePreview:'معاينة القياس المباشرة',clearOutfit:'خلع كل القطع',clearedOutfit:'تم خلع جميع القطع.',
    previewLabel:'معاينة القياس',assetPending:'صورة القياس قيد التحضير',
    avatarBodySize:'بنية الجسم',avatarBodySmall:'صغيرة',avatarBodyMedium:'متوسطة',avatarBodyLarge:'كبيرة',
    outfitPending:'بعض صور القياس لهذه الإطلالة قيد التحضير.',unavailable:'تعذّر تحميل إحدى صور القياس.',
    fitting:'غرفة القياس',wardrobe:'خزانة الملابس',saved:'المفضلة',collection:'الإطلالات المحفوظة',
    dex:'مجموعة الإطلالات',trophyRoom:'الجوائز',history:'السجل',spin:'اسحب الشريط',packTitle:'حقيبة الأزياء',
    packContents:'محتويات الحقيبة',packTop:'القطعة العلوية',packBottom:'القطعة السفلية',packAccessory:'إكسسوار مفاجئ',packDress:'يشغل الفستان خانتين',
    packHelp:'حرّك الحقيبة لتدويرها واسحب الشريط إلى اليمين',skip:'تخطّي الفتح',flipAll:'اكشف الكل',flipOne:'اكشف',
    sweepHint:'اضغط واسحب من اليسار إلى اليمين لكشف البطاقات',viewResult:'اعرض بطاقة الإطلالة',turnLeft:'تدوير لليسار',turnRight:'تدوير لليمين',
    chooseCharacter:'اختر العارضة',changeCharacter:'تغيير العارضة',confirmCharacter:'تأكيد',pickerHelp:'تحدد الشخصية تشكيلة الحقيبة. تُستخدم نفس العارضة في جميع معاينات القياس.',
    all:'الكل',top:'قطع علوية',bottom:'قطع سفلية',shoes:'أحذية',socks:'جوارب',acc:'إكسسوارات',dress:'فساتين',
    full:'كامل',torso:'الأعلى',legs:'الأسفل',feet:'الأحذية',photo:'قياس افتراضي',drag:'اسحب للتدوير',intro:'قطعة',sets:'إطلالة',
    copy:'اختاري قطعة لتجربتها.',save:'حفظ الإطلالة',savedLook:'تم الحفظ ✓',card:'تنزيل PNG',
    roastCard:'بطاقة الإطلالة',newPiece:'جديد',uncollected:'غير مكتشف',viewNew:'اعرض القطع الجديدة',allCollected:'جميع القطع في مجموعتك',
    locked:'تم التأكيد',previous:'آخر إطلالة',note:'ملاحظة تنسيق',share:'مشاركة الإطلالة',bonus:'محاولات إضافية',release:'إلغاء الاحتفاظ',
    sku:'رمز المنتج',source:'عرض على SHEEN ↗',details:'تفاصيل القطعة',try:'جرّبي هذه القطعة',failed:'تعذّر التحميل. حاول مجدداً.',
    retryFree:'حاول مجدداً',needCharacter:'اختر العارضة أولاً.',noMatch:'لا توجد إطلالة متوافقة مع العارضة.',opening:'جارٍ تجهيز الإطلالة…',
    pairedDress:'الفستان نفسه في الخانة العلوية',noAccessory:'بلا إكسسوار',offline:'إعادة الاتصال بالسحب',close:'إغلاق',packMute:'كتم الصوت',
    views:['الأمام','أمام يسار','يسار','خلف يسار','الخلف','خلف يمين','يمين','أمام يمين'],
  },
};
Object.assign(packs.fr,{
  shareMore:"Partager ou enregistrer la carte",
  shareTo:"Partager sur",
  boostLinkLabel:"Lien pour inviter des amis",
  previewInviteHint:"Exemple de prévisualisation. Le lien personnel qui comptabilise les invitations est créé après publication.",
  sharedInstagram:"PNG téléchargé, légende et lien copiés. Collez-les dans une publication ou un message Instagram.",
  sharedWhatsapp:"Légende et lien copiés.",
  sharedFacebook:"Légende et lien copiés.",
  generateInvitePlaceholder:"Copiez pour créer votre lien personnel",
});
Object.assign(packs.es,{
  shareMore:"Compartir o guardar la tarjeta",
  shareTo:"Compartir en",
  boostLinkLabel:"Enlace para invitar a amigos",
  previewInviteHint:"Enlace de ejemplo. Al publicar se generará un enlace personal que contabiliza las invitaciones.",
  sharedInstagram:"PNG descargado y texto y enlace copiados. Pégalos en una publicación o mensaje de Instagram.",
  sharedWhatsapp:"Texto y enlace copiados.",
  sharedFacebook:"Texto y enlace copiados.",
  generateInvitePlaceholder:"Copia para generar tu enlace personal",
});
Object.assign(packs.ja,{
  shareMore:"共有・カードを保存",
  shareTo:"シェア先",
  boostLinkLabel:"友達招待リンク",
  previewInviteHint:"プレビュー用のリンクです。公開後に招待を集計できる専用リンクが生成されます。",
  sharedInstagram:"PNGを保存し、文面とリンクをコピーしました。Instagramの投稿やDMに貼り付けられます。",
  sharedWhatsapp:"文面とリンクをコピーしました。",
  sharedFacebook:"文面とリンクをコピーしました。",
  generateInvitePlaceholder:"コピーを押して専用リンクを生成",
});
Object.assign(packs.ar,{
  shareMore:"المشاركة أو حفظ البطاقة",
  shareTo:"مشاركة عبر",
  boostLinkLabel:"رابط دعوة الأصدقاء",
  previewInviteHint:"رابط للمعاينة فقط. بعد النشر يُنشأ رابط شخصي تُحتسب الدعوات من خلاله.",
  sharedInstagram:"تم تنزيل PNG ونسخ النص والرابط. ألصقهما في منشور أو رسالة على Instagram.",
  sharedWhatsapp:"تم نسخ النص والرابط.",
  sharedFacebook:"تم نسخ النص والرابط.",
  generateInvitePlaceholder:"اضغط نسخ لإنشاء رابطك الشخصي",
});
const applications={
  fr:['Pour une tenue décontractée','Pour une tenue de bureau','Une touche streetwear','Pour un look sportif','Pour une tenue de soirée','Détail rétro','Pour les sorties en plein air'],
  es:['Para un look casual','Para un look de oficina','Un toque urbano','Para un look deportivo','Para una salida nocturna','Detalle retro','Para salidas al aire libre'],
  ja:['カジュアルコーデ向け','通勤コーデ向け','ストリート風','スポーティーな装いに','パーティーコーデ向け','レトロなアクセント','屋外のお出かけに'],
  ar:['لإطلالة يومية','لإطلالة العمل','لمسة بأسلوب الشارع','لإطلالة رياضية','لإطلالة مسائية','تفصيل كلاسيكي','للخروج في الهواء الطلق'],
  en:['Casual styling','Workwear styling','Streetwear accent','Sporty styling','Evening styling','Retro detail','Outdoor styling'],
};
const uses=['休闲','通勤','街头','运动','派对','复古','户外'];
const key=locale=>(locale||'').toLowerCase().split('-')[0];
export function fittingText(locale,id){return packs[dictKey(locale)]?.[id]||playerLanguage(locale)?.ui?.[id];}
const modelNames={
  'zh-hant':['林','瑪雅','諾爾','阿爾芭'], ja:['リン','マヤ','ヌール','アルバ'],
  ar:['لين','مايا','نور','ألبا'], he:['לין','מאיה','נור','אלבה'],
  ko:['린','마야','누르','알바'], th:['ลิน','มายา','นูร์','อัลบา'], hi:['लिन','माया','नूर','आल्बा'],
};
export function modelName(locale,character){
  const language=dictKey(locale);
  return modelNames[language]?.[['Lin','Maya','Noor','Alba'].indexOf(character.name.en)]||
    (language==='zh'?character.name.zh:character.name.en);
}
const lookTitles={
  'Argyle afternoon':['Après-midi à losanges','Tarde de rombos','アーガイルの午後','ظهيرة بنقشة المعينات'],
  'The burgundy edit':['En bordeaux','En burdeos','ボルドーの着こなし','إطلالة باللون العنابي'],
  'Butterfly study':['Étude de papillons','Estudio de mariposas','蝶のスケッチ','دراسة الفراشات'],
  'Gingham on the corner':['Vichy au coin de la rue','Cuadros en la esquina','街角のギンガム','نقشة المربعات عند الزاوية'],
  'An olive weekend':['Week-end en vert olive','Fin de semana en verde oliva','オリーブ色の週末','عطلة نهاية أسبوع بلون الزيتون'],
  'The tiger print edit':['Imprimé tigre','Estampado de tigre','タイガープリント','نقشة النمر'],
  'Sunflower season':['La saison des tournesols','Temporada de girasoles','ひまわりの季節','موسم دوار الشمس'],
  'Varsity club':['Club universitaire','Club universitario','バーシティクラブ','النادي الجامعي'],
  'Soft lilac':['Lilas tout doux','Lila suave','やわらかなライラック','ليلكي ناعم'],
  'Red stripe rhythm':['Au rythme des rayures rouges','Ritmo de rayas rojas','赤いボーダーのリズム','إيقاع الخطوط الحمراء'],
  'Forest walk':['Balade en forêt','Paseo por el bosque','森の散歩','نزهة في الغابة'],
  'Burgundy overture':['Ouverture en bordeaux','Obertura en burdeos','ボルドーの序曲','افتتاحية باللون العنابي'],
};
export function localizedLookTitle(locale,titles){
  const language=key(locale);
  const index=['fr','es','ja','ar'].indexOf(language);
  const local=playerLanguage(locale);
  const common=titles.en==='Base outfit'?'baseOutfit':titles.en==='Your outfit'?'yourOutfit':null;
  return local?.looks?.[titles.en]||(common && local?.ui?.[common])||titles[language]||lookTitles[titles.en]?.[index]||titles.en;
}
const englishSlots={top:'Top',bottom:'Bottom',dress:'Dress',shoes:'Shoes',socks:'Socks',acc:'Accessory'};
export function localizedProduct(locale,productKey,item){
  if(!item)return {name:'',description:''};
  const lang=key(locale);
  if(item.design){
    const chinese=['zh','zh-hant'].includes(dictKey(locale));
    return {name:playerLanguage(locale)?.products?.[productKey]||(chinese?item.name:item.en),description:chinese?item.description:item.description_en};
  }
  if(dictKey(locale)==='zh')return {name:item.name,description:item.tags.join(' · ')};
  const local=playerLanguage(locale);
  const name=local?.products?.[productKey]||item.short_en||item.en;
  const use=uses.findIndex(tag=>item.tags.includes(tag));
  return {name,description:[fittingText(locale,item.slot)||englishSlots[item.slot],
    local?.uses?.[use]||(applications[lang]||applications.en)[use]].filter(Boolean).join(' · ')};
}

const roastScenarios={
  "zh-hant": {
    "bridge_with": "搭配「{accent}」恰好穩穩接住了戲，",
    "bridge_plain": "整體色調其實相當合拍，",
    "titles": [
      "各過各的季節",
      "奇妙同框現場",
      "誰也不讓誰組",
      "新衣都要出場"
    ],
    "roasts": [
      "看著上半身的「{top}」已經在認真換季，再低頭看看腳上的「{shoes}」還留在悠閒假日——全身上下像沒對過劇本一樣各演各的，看著真有點哭笑不得。",
      "單看「{top}」和「{shoes}」明明都是衣櫃裡的好脾氣單品，誰能想到有一天它倆會被抽進同一套裡——第一眼看著愣了一下，第二眼忍不住笑出聲。",
      "這身最逗的地方在於每件單品都挺有主見：「{top}」想走自己的主場路線，「{shoes}」偏要跳出來搶個鏡頭，湊一塊兒熱鬧得讓人直樂。",
      "這搭配像極了剛拆完新衣服時的我們——既捨不得放下剛看上的「{top}」，又非要同一天把喜歡的「{shoes}」一起穿出門，照鏡子自己都覺得好笑。"
    ],
    "tips": [
      "偏偏{bridge}讓「{top}」和「{shoes}」同框一點不違和，反而穿出了不按套路出牌的自在靈氣。",
      "好在{bridge}仔細看一會兒，「{top}」配「{shoes}」居然越看越有種意料之外的順眼。",
      "妙就妙在{bridge}既留住了「{top}」原本的質感，又沒辜負「{shoes}」這份鮮活勁兒。",
      "沒想到貪心一回還真搭成了：{bridge}讓「{top}」和「{shoes}」湊在一起不僅不亂，還挺有個人風格。"
    ]
  },
  "fr": {
    "bridge_with": "« {accent} » fait parfaitement le trait d’union et ",
    "bridge_plain": "la palette de couleurs tombe pile juste et ",
    "titles": [
      "Deux Météos en Un Look",
      "Duo Surprise au Tirage",
      "Chacun Veut la Vedette",
      "Tout Porter d’un Coup"
    ],
    "roasts": [
      "En haut, « {top} » a déjà changé de saison, tandis qu’aux pieds « {shoes} » est encore en vacances — comme si les deux moitiés du look n’avaient jamais lu le même scénario.",
      "Pris séparément, « {top} » et « {shoes} » sont deux valeurs sûres du dressing ; les voir réunis par un tirage surprise fait d’abord écarquiller les yeux avant de faire sourire.",
      "Ici, chaque pièce a son franc-parler : « {top} » veut mener la danse pendant que « {shoes} » s’invite au premier plan pour voler la vedette.",
      "On dirait exactement l’euphorie d’un colis tout juste ouvert : impossible de laisser « {top} » sur le cintre et hors de question d’attendre demain pour inaugurer « {shoes} »."
    ],
    "tips": [
      "Et pourtant, {bridge}permet à « {top} » et « {shoes} » de signer un décalage plein d’allure.",
      "Au deuxième coup d’œil, {bridge}rend ce duo entre « {top} » et « {shoes} » étonnamment naturel.",
      "Le plus fort, c’est que {bridge}garde le caractère de « {top} » sans rien enlever au peps de « {shoes} ».",
      "Finalement, vouloir tout porter a du bon : {bridge}transforme « {top} » et « {shoes} » en vraie signature perso."
    ]
  },
  "de": {
    "bridge_with": "„{accent}“ hält den ganzen Look entspannt zusammen, sodass ",
    "bridge_plain": "die Farbstimmung passt erstaunlich rund zusammen, sodass ",
    "titles": [
      "Zwei Wetterberichte",
      "Blind-Box-Plot-Twist",
      "Beide Wollen die Hauptrolle",
      "Alle Lieblinge auf Einmal"
    ],
    "roasts": [
      "Obenrum ist „{top}“ schon voll im Saisonwechsel, während „{shoes}“ noch im Urlaubsmodus steckt – als hätten beide Hälften morgens zwei verschiedene Drehbücher gelesen.",
      "Einzeln sind „{top}“ und „{shoes}“ echte Lieblingsstücke; dass die Überraschungsbox beide ins selbe Outfit wirft, sorgt erst für verdutztes Blinzeln und dann für ein breites Grinsen.",
      "Hier hat jedes Teil seinen eigenen Kopf: „{top}“ gibt den Ton an und „{shoes}“ drängelt sich charmant ins Rampenlicht.",
      "Das schreit nach frisch ausgepacktem Paket: „{top}“ wollte man auf keinen Fall hängen lassen und „{shoes}“ musste unbedingt am selben Tag mit vor die Tür."
    ],
    "tips": [
      "Gerade weil {bridge}„{top}“ und „{shoes}“ zusammen herrlich unverkrampft und eigenständig wirken.",
      "Auf den zweiten Blick merkt man, wie {bridge}„{top}“ und „{shoes}“ überraschend stimmig aussehen.",
      "Das Beste daran: {bridge}„{top}“ behält seinen Stil, ohne „{shoes}“ die frische Note zu nehmen.",
      "Ein bisschen Ungeduld zahlt sich eben aus, weil {bridge}„{top}“ und „{shoes}“ wie ein gewolltes Statement wirken."
    ]
  },
  "es": {
    "bridge_with": "«{accent}» conecta todo el conjunto con soltura y ",
    "bridge_plain": "la paleta de tonos encaja de maravilla y ",
    "titles": [
      "Dos Climas Distintos",
      "Giro de Caja Sorpresa",
      "Duelo de Protagonistas",
      "Estreno por Partida Doble"
    ],
    "roasts": [
      "Arriba, «{top}» ya entró en modo cambio de temporada, mientras que «{shoes}» sigue de vacaciones: parece que ninguna mitad del look se puso de acuerdo en el grupo de chat.",
      "Por separado, «{top}» y «{shoes}» son favoritos indiscutibles; verlos caer juntos en el mismo paquete sorpresa primero desconcierta un segundo y luego saca una risa cómplice.",
      "Aquí ninguna prenda quiso pasar desapercibida: «{top}» reclama foco propio y «{shoes}» entra directo a robar cámara.",
      "Pura emoción de paquete recién abierto: cero ganas de guardar «{top}» en el armario y toda la prisa por estrenar «{shoes}» el mismo día frente al espejo."
    ],
    "tips": [
      "Lo curioso es que {bridge}hace que «{top}» y «{shoes}» funcionen con una frescura fuera de guion.",
      "En cuanto lo miras dos veces, {bridge}logra que «{top}» con «{shoes}» se vea inesperadamente redondo.",
      "El truco está en que {bridge}respeta la presencia de «{top}» sin apagar la chispa de «{shoes}».",
      "Al final, querer estrenarlo todo salió bien: {bridge}une «{top}» y «{shoes}» con muchísimo estilo propio."
    ]
  },
  "it": {
    "bridge_with": "«{accent}» lega l’intero abbinamento con naturalezza e ",
    "bridge_plain": "l’equilibrio dei colori regge benissimo il gioco e ",
    "titles": [
      "Due Stagioni in Uno",
      "Colpo di Scena Fashion",
      "Sfida da Protagonisti",
      "Tutto Subito allo Specchio"
    ],
    "roasts": [
      "Sopra, «{top}» ha già cambiato stagione, mentre ai piedi «{shoes}» si gode ancora le vacanze: due metà del look che chiaramente non si erano messe d’accordo.",
      "Presi da soli, «{top}» e «{shoes}» sono due pezzi adorabili; trovarli pescati insieme nella stessa blind box strappa prima uno sguardo perplesso e subito dopo un sorriso.",
      "Qui ogni capo ha personalità da vendere: «{top}» vuole dettare il ritmo e «{shoes}» entra in scena per prendersi gli applausi.",
      "Tipica euforia da shopping appena scartato: impossibile lasciare «{top}» nell’armadio e troppa voglia di sfoggiare «{shoes}» nello stesso identico giorno."
    ],
    "tips": [
      "E invece {bridge}permette a «{top}» e «{shoes}» di creare un contrasto spontaneo e riuscitissimo.",
      "Al secondo sguardo, {bridge}rende l’incontro tra «{top}» e «{shoes}» sorprendentemente armonioso.",
      "Il bello è che {bridge}valorizza il taglio di «{top}» lasciando tutta la vivacità a «{shoes}».",
      "Volere tutto insieme ha funzionato: {bridge}trasforma «{top}» e «{shoes}» in un look pieno di carattere."
    ]
  },
  "pt": {
    "bridge_with": "«{accent}» amarra a produção inteira com leveza e ",
    "bridge_plain": "a sintonia das cores segura a cena e ",
    "titles": [
      "Dois Climas no Mesmo Look",
      "Plot Twist do Cabide",
      "Disputa de Holofote",
      "Estreando Tudo Hoje"
    ],
    "roasts": [
      "Na parte de cima, «{top}» já virou a estação, enquanto nos pés «{shoes}» ainda está em clima de folga — parece que cada metade do look olhou uma previsão do tempo diferente.",
      "Separados, «{top}» e «{shoes}» são queridinhos fáceis do guarda-roupa; cair com os dois na mesma sacola surpresa dá aquele sustinho divertido seguido de risada.",
      "Aqui toda peça veio com energia de protagonista: «{top}» quer comandar a cena e «{shoes}» já chega roubando o close.",
      "Puro espírito de quem acabou de abrir pacote novo: zero paciência para guardar «{top}» e vontade imediata de sair usando «{shoes}» no mesmo dia."
    ],
    "tips": [
      "O melhor é que {bridge}faz «{top}» e «{shoes}» entregarem uma mistura leve e cheia de bossa.",
      "Olhando pela segunda vez, {bridge}deixa a dupla «{top}» com «{shoes}» surpreendentemente bem resolvida.",
      "A graça é justamente como {bridge}mantém a presença de «{top}» sem tirar o brilho de «{shoes}».",
      "Querer usar tudo de uma vez deu super certo: {bridge}une «{top}» e «{shoes}» com personalidade de sobra."
    ]
  },
  "pt-PT": {
    "bridge_with": "«{accent}» liga todo o conjunto na medida certa e ",
    "bridge_plain": "a harmonia de tons segura o conjunto e ",
    "titles": [
      "Duas Estações num Só Dia",
      "Surpresa do Sorteio",
      "Duelo de Protagonistas",
      "Estrear Tudo de Uma Vez"
    ],
    "roasts": [
      "Em cima, «{top}» já entrou na mudança de estação, enquanto nos pés «{shoes}» continua em ritmo de férias — duas metades que claramente não combinaram o guião.",
      "Vistos à parte, «{top}» e «{shoes}» são peças bem fáceis de gostar; vê-los sair juntos no mesmo saco surpresa faz estranhar no primeiro segundo e sorrir logo a seguir.",
      "Neste conjunto cada peça tem opinião própria: «{top}» quer marcar o tom e «{shoes}» salta logo para roubar o protagonismo.",
      "Retrato fiel de encomenda acabada de abrir: ninguém quis deixar «{top}» no cabide nem esperar por amanhã para estrear «{shoes}»."
    ],
    "tips": [
      "Curiosamente, {bridge}faz com que «{top}» e «{shoes}» resultem num contraste descontraído e cheio de pinta.",
      "Ao segundo olhar, {bridge}torna a combinação de «{top}» com «{shoes}» inesperadamente equilibrada.",
      "O segredo é que {bridge}preserva a linha de «{top}» sem apagar a vivacidade de «{shoes}».",
      "A pressa de estrear tudo valeu a pena: {bridge}junta «{top}» e «{shoes}» num visual com assinatura própria."
    ]
  },
  "nl": {
    "bridge_with": "„{accent}” verbindt het hele plaatje precies goed, waardoor ",
    "bridge_plain": "het kleurenpalet valt verrassend mooi op zijn plek, waardoor ",
    "titles": [
      "Twee Weerberichten",
      "Verrassingsbox-Twist",
      "Strijd om de Spotlight",
      "Alles Tegelijk Aan"
    ],
    "roasts": [
      "Bovenin zit „{top}” al helemaal in een nieuw seizoen, terwijl „{shoes}” nog lekker in vakantiestemming is — alsof beide helften een ander script kregen.",
      "Los van elkaar zijn „{top}” en „{shoes}” allebei fijne favorieten; dat één verrassingspakket ze samenbrengt zorgt eerst voor een verbaasde blik en meteen daarna voor een lach.",
      "Elk item heeft hier een eigen mening: „{top}” wil de toon zetten en „{shoes}” pakt vrolijk zijn eigen podiummoment.",
      "Typisch het gevoel van net uitgepakte nieuwe aanwinsten: „{top}” mocht niet in de kast blijven hangen en „{shoes}” moest per se dezelfde dag nog mee naar buiten."
    ],
    "tips": [
      "Juist doordat {bridge}„{top}” en „{shoes}” samen een speelse, ongedwongen uitstraling krijgen.",
      "Kijk je een seconde langer, dan merk je hoe {bridge}„{top}” en „{shoes}” onverwacht goed bij elkaar passen.",
      "Het leuke is dat {bridge}„{top}” zijn karakter houdt zonder de frisse energie van „{shoes}” te temperen.",
      "Alles tegelijk willen dragen pakt hier prima uit, omdat {bridge}„{top}” en „{shoes}” één eigenwijs geheel vormen."
    ]
  },
  "pl": {
    "bridge_with": "„{accent}” zgrabnie spina całą stylizację, dzięki czemu ",
    "bridge_plain": "paleta barw świetnie trzyma całość w ryzach, dzięki czemu ",
    "titles": [
      "Dwie Pory Roku Naraz",
      "Zwrot Akcji z Paczki",
      "Pojedynek o Pierwszy Plan",
      "Wszystkie Nowości Naraz"
    ],
    "roasts": [
      "U góry „{top}” jest już w trybie zmiany sezonu, a na dole „{shoes}” wciąż żyje wakacyjnym luzem — zupełnie jakby góra i dół nie uzgodniły scenariusza.",
      "Osobno „{top}” oraz „{shoes}” to pewniaki z szafy, ale wylosowanie ich w jednym pakiecie najpierw wywołuje zdziwienie, a sekundę później szczery uśmiech.",
      "Tu każda rzecz ma charakter pierwszoplanowy: „{top}” chce nadawać ton, a „{shoes}” bez wahania kradnie kadr.",
      "Czysta radość świeżo rozpakowanej paczki — żal było odwiesić „{top}” do szafy, a „{shoes}” koniecznie musiał zadebiutować tego samego dnia."
    ],
    "tips": [
      "Co najlepsze, {bridge}„{top}” oraz „{shoes}” tworzą razem lekki zestaw z przymrużeniem oka.",
      "Już po chwili widać, że {bridge}duet „{top}” i „{shoes}” wygląda zaskakująco spójnie.",
      "Cały urok w tym, że {bridge}„{top}” zachowuje swój fason, nie gasząc energii, jaką daje „{shoes}”.",
      "Odrobina modowej zachłanności popłaciła: {bridge}„{top}” oraz „{shoes}” składają się na bardzo autorski look."
    ]
  },
  "sv": {
    "bridge_with": "”{accent}” binder ihop hela stilen precis lagom så att ",
    "bridge_plain": "färgskalan håller ihop helheten oväntat fint så att ",
    "titles": [
      "Två Olika Väderappar",
      "Oväntad Blind-Box-Duo",
      "Kamp om Rampljuset",
      "Alla Favoriter på En Gång"
    ],
    "roasts": [
      "Upptill har ”{top}” redan bytt säsong, medan ”{shoes}” fortfarande är kvar på ledig semester – som två halvor som aldrig hann synka manus.",
      "Var för sig är ”{top}” och ”{shoes}” självklara favoriter i garderoben; att dra dem i samma paket ger först en sekunds förvåning och sedan ett skratt i spegeln.",
      "Här har varje plagg egen huvudrollskänsla: ”{top}” vill sätta stämningen medan ”{shoes}” kliver rakt in och stjäl uppmärksamheten.",
      "Ren nyöppnad-paket-energi – omöjligt att lämna ”{top}” på galgen och minst lika omöjligt att vänta till imorgon med ”{shoes}”."
    ],
    "tips": [
      "Det roliga är att {bridge}”{top}” och ”{shoes}” får till en avslappnad stil som känns helt rätt.",
      "Vid andra anblicken märks det hur {bridge}”{top}” tillsammans med ”{shoes}” faktiskt sitter oväntat snyggt.",
      "Poängen är att {bridge}”{top}” behåller sin skärpa utan att ta udden av ”{shoes}”.",
      "Att vilja bära allt samma dag lönade sig: {bridge}”{top}” och ”{shoes}” landar i en personlig fullträff."
    ]
  },
  "ja": {
    "bridge_with": "さらに「{accent}」がいい繋ぎ役になってくれて、",
    "bridge_plain": "全体の色味のまとまりが意外と良くて、",
    "titles": [
      "上下で別シーズン",
      "まさかの同枠デビュー",
      "主役ゆずらず対決",
      "お気に入り全部乗せ"
    ],
    "roasts": [
      "上半身の「{top}」はすっかり季節先取りなのに、足元の「{shoes}」はまだ休日リゾート気分——打ち合わせなしで集合したみたいな温度差に思わず笑ってしまいます。",
      "単体ならどっちも優秀な「{top}」と「{shoes}」が、まさか同じバッグから飛び出すとは——最初は二度見、次の瞬間にはクスッと笑える組み合わせです。",
      "このコーデ、どのアイテムも主張がしっかり。「{top}」が主役を張ろうとした横から「{shoes}」も視線を奪いにきて、鏡の前がなんだか賑やかです。",
      "届いたばかりの新作を開けた日のテンションそのもの——「{top}」も着たいし「{shoes}」も今日おろしたい、そんな欲張りっぷりに自分でも笑みがこぼれます。"
    ],
    "tips": [
      "ところが{bridge}「{top}」と「{shoes}」が並ぶと不思議とこなれた遊び心に変わります。",
      "もう一度よく見ると、{bridge}「{top}」と「{shoes}」の相性がじわじわ癖になるバランスです。",
      "絶妙なのは、{bridge}「{top}」の存在感も「{shoes}」の軽快さも両方ちゃんと生きているところ。",
      "欲張った甲斐ありです。{bridge}「{top}」と「{shoes}」が散らからず自分らしい一着にまとまっています。"
    ]
  },
  "ko": {
    "bridge_with": "여기에 「{accent}」 아이템이 균형을 딱 잡아준 덕분에 ",
    "bridge_plain": "전체 색감 합이 은근히 잘 맞아떨어져서 ",
    "titles": [
      "상하의 각자 다른 계절",
      "뜻밖의 랜덤박스 동석",
      "주인공 자리 쟁탈전",
      "새 옷 오늘 다 개시"
    ],
    "roasts": [
      "상의인 「{top}」 쪽은 벌써 계절을 앞서가는데 발끝의 「{shoes}」 쪽은 아직 여유로운 휴일 모드라니—서로 대본도 안 맞춰보고 만난 것 같아 피식 웃음이 납니다.",
      "따로 보면 둘 다 옷장 속 효자템인 「{top}」 그리고 「{shoes}」, 이 둘이 한 팩에서 같이 나올 줄이야—첫눈엔 멈칫하고 두 번째엔 웃음이 터지네요.",
      "이 조합의 포인트는 아이템마다 자기주장이 확실하다는 점! 「{top}」 혼자 분위기 잡나 했더니 「{shoes}」까지 시선 강탈로 끼어들어 거울 앞이 꽤 유쾌합니다.",
      "택배 뜯자마자 신난 우리 모습 그대로예요—방금 꽂힌 「{top}」도 포기 못 하겠고 아끼던 「{shoes}」도 꼭 같은 날 신고 나가야 직성이 풀리는 귀여운 욕심이 보입니다."
    ],
    "tips": [
      "그런데도 {bridge}「{top}」랑 「{shoes}」 조합이 틀에 박히지 않은 센스처럼 자연스럽게 살아납니다.",
      "다시 한 번 찬찬히 보면 {bridge}「{top}」 옆의 「{shoes}」 배치가 볼수록 은근히 매력적이에요.",
      "묘미는 바로 {bridge}「{top}」 특유의 무드도 살리고 「{shoes}」의 경쾌한 포인트도 놓치지 않았다는 거죠.",
      "한 번쯤 욕심내길 잘했네요. {bridge}「{top}」에 「{shoes}」까지 어수선함 없이 개성 있는 룩으로 완성됐어요."
    ]
  },
  "th": {
    "bridge_with": "ได้ «{accent}» มาช่วยเชื่อมจังหวะทั้งลุคไว้พอดี ",
    "bridge_plain": "โทนสีโดยรวมดันรับส่งกันได้ลงตัวพอดี ",
    "titles": [
      "คนละฤดูในลุคเดียว",
      "จับคู่พลิกโผจากกล่องสุ่ม",
      "ศึกชิงซีนหน้ากระจก",
      "เห่อของใหม่ใส่พร้อมกัน"
    ],
    "roasts": [
      "ท่อนบนอย่าง «{top}» เตรียมเปลี่ยนฤดูไปเรียบร้อย แต่ก้มดู «{shoes}» ที่เท้ายังชิลเหมือนอยู่วันหยุด—เหมือนนัดคิวกันคนละสคริปต์จนอดขำหน้ากระจกไม่ได้",
      "แยกกันอยู่ทั้ง «{top}» และ «{shoes}» ต่างก็เป็นชิ้นโปรดนิสัยดีในตู้ แต่พอสุ่มมาเจอกันในเซ็ตเดียว แวบแรกมีงง แวบสองมีหลุดยิ้มแน่นอน",
      "ความสนุกของลุคนี้คือทุกชิ้นมีคาแรกเตอร์ชัดมาก «{top}» ก็จะนำขบวน ส่วน «{shoes}» ก็ขอโดดมาแย่งซีนไม่มีใครยอมใคร",
      "ฟีลเหมือนเพิ่งแกะถุงช้อปปิ้งเสร็จใหม่ๆ เลย จะวาง «{top}» ไว้ก่อนก็เสียดาย แถมยังอยากใส่ «{shoes}» ออกไปอวดวันเดียวกันอีก เห็นตัวเองแล้วยังแอบขำ"
    ],
    "tips": [
      "แต่กลายเป็นว่า{bridge}ทำให้ «{top}» กับ «{shoes}» อยู่ด้วยกันแล้วดูเก๋แบบไม่ตามสูตรสำเร็จ",
      "พอมองซ้ำอีกรอบ {bridge}ช่วยให้คู่ของ «{top}» และ «{shoes}» ดูเข้าตากว่าที่คิดไว้เยอะเลย",
      "ความลงตัวอยู่ตรงที่{bridge}เก็บเสน่ห์ของ «{top}» ไว้ครบโดยไม่กลบความสดใสของ «{shoes}»",
      "นับว่าเห่อพร้อมกันแล้วรอดสวยงาม เพราะ{bridge}มัดรวม «{top}» กับ «{shoes}» ให้กลายเป็นสไตล์เฉพาะตัวสุดๆ"
    ]
  },
  "id": {
    "bridge_with": "«{accent}» berhasil menyatukan keseluruhan gayanya dengan pas, sehingga ",
    "bridge_plain": "palet warnanya ternyata saling menyatu dengan apik, sehingga ",
    "titles": [
      "Dua Musim Satu Cermin",
      "Plot Twist Kotak Kejutan",
      "Adu Bintang Utama",
      "Semua Favorit Dipakai Hari Ini"
    ],
    "roasts": [
      "Di bagian atas, «{top}» sudah siap ganti musim, tapi melirik ke bawah «{shoes}» masih santai ala liburan—seperti dua potong pakaian yang lupa briefing bareng.",
      "Kalau dilihat sendiri-sendiri, «{top}» dan «{shoes}» sama-sama favorit lemari; siapa sangka tarikan paket kejutan menyatukan keduanya sampai bikin senyum geli.",
      "Serunya look ini, tiap item punya karakter kuat: «{top}» ingin jadi pemeran utama, sementara «{shoes}» ikut maju mencuri perhatian.",
      "Persis momen baru buka paket belanjaan: tidak rela menyimpan «{top}» dulu dan tetap ngotot memakai «{shoes}» di hari yang sama sampai ketawa sendiri di depan kaca."
    ],
    "tips": [
      "Uniknya, {bridge}«{top}» bersama «{shoes}» justru melahirkan gaya lepas yang segar dan beda dari biasanya.",
      "Begitu diperhatikan lagi, {bridge}duet «{top}» dan «{shoes}» makin dilihat makin enak dipandang.",
      "Kerennya lagi, {bridge}karakter «{top}» tetap terjaga tanpa meredupkan aksen hidup dari «{shoes}».",
      "Ternyata sedikit serakah pilih baju ada untungnya: {bridge}«{top}» dan «{shoes}» menyatu jadi ciri khas yang seru."
    ]
  },
  "ms": {
    "bridge_with": "«{accent}» menyatukan keseluruhan gaya dengan kemas, jadi ",
    "bridge_plain": "gabungan rona keseluruhannya rupa-rupanya cukup sekata, jadi ",
    "titles": [
      "Dua Musim Satu Gaya",
      "Kejutan Kotak Misteri",
      "Berebut Jadi Watak Utama",
      "Semua Baru Nak Pakai Hari Ini"
    ],
    "roasts": [
      "Di bahagian atas, «{top}» sudah bersedia tukar musim, tetapi pandang ke bawah «{shoes}» masih dalam mood bercuti—macam dua bahagian yang tak sempat bincang skrip.",
      "Kalau diasingkan, «{top}» dan «{shoes}» memang pilihan kegemaran almari; bila dicabut dalam satu pek yang sama, sekali pandang terkejut, dua kali pandang terus tergelak kecil.",
      "Paling menghiburkan sebab setiap helaian ada gaya tersendiri: «{top}» mahu memimpin suasana manakala «{shoes}» pula muncul mencuri tumpuan.",
      "Memang gaya baru lepas buka bungkusan baru—sayang nak simpan «{top}» dalam almari dan tetap nak rasmi «{shoes}» pada hari yang sama."
    ],
    "tips": [
      "Menariknya, {bridge}«{top}» dan «{shoes}» nampak bersahaja dengan kelainan yang segar.",
      "Bila tengok kali kedua, {bridge}padanan «{top}» bersama «{shoes}» rupa-rupanya makin sedap mata memandang.",
      "Cantiknya di sini, {bridge}tekstur «{top}» kekal menyerlah tanpa menenggelamkan seri «{shoes}».",
      "Tak sangka pakai semua kegemaran serentak terus menjadi: {bridge}«{top}» dan «{shoes}» membentuk gaya peribadi yang hidup."
    ]
  },
  "vi": {
    "bridge_with": "«{accent}» đã khéo léo kết nối cả tổng thể, nhờ vậy ",
    "bridge_plain": "tổng thể bảng màu lại ăn ý bất ngờ, nhờ vậy ",
    "titles": [
      "Mỗi Nửa Một Mùa",
      "Cú Twist Từ Túi Mù",
      "Ai Cũng Muốn Chiếm Spotlight",
      "Đồ Mới Phải Diện Cùng Lúc"
    ],
    "roasts": [
      "Nhìn phần trên thì «{top}» đã sẵn sàng chuyển mùa, cúi xuống chân thấy «{shoes}» vẫn còn đang đi nghỉ mát—hai nửa bộ đồ cứ như chưa kịp khớp kịch bản làm ai nhìn cũng bật cười.",
      "Đứng riêng thì «{top}» và «{shoes}» đều là món cưng dễ tính trong tủ, ai ngờ bốc túi mù lại cho chung một khung hình—nhìn giây đầu hơi ngơ ngác, giây sau cười thích thú.",
      "Điểm vui nhất là món nào cũng đầy cá tính: «{top}» muốn làm nhân vật chính còn «{shoes}» nhất quyết nhảy vào giật spotlight.",
      "Đúng chuẩn tâm lý vừa khui đồ mới: chẳng nỡ cất «{top}» lên móc mà cũng nhất định phải diện luôn «{shoes}» trong cùng một ngày, soi gương tự thấy buồn cười."
    ],
    "tips": [
      "Ấy thế mà {bridge}«{top}» cùng «{shoes}» lại tạo nên nét phóng khoáng chẳng theo lối mòn nào.",
      "Ngắm kỹ thêm chút nữa, {bridge}sự kết hợp giữa «{top}» và «{shoes}» càng nhìn càng thấy thuận mắt lạ kỳ.",
      "Hay ở chỗ {bridge}vẫn giữ trọn phom dáng của «{top}» mà không làm mất vẻ tươi tắn của «{shoes}».",
      "Hóa ra tham diện đồ yêu thích một chút lại thành công: {bridge}«{top}» đi với «{shoes}» vừa gọn gàng vừa đậm dấu ấn riêng."
    ]
  },
  "fil": {
    "bridge_with": "ang «{accent}» ang swak na nagbuklod sa buong porma kaya ",
    "bridge_plain": "maganda ang bagsak ng kulay ng buong suot kaya ",
    "titles": [
      "Magkaibang Panahon sa Isang OOTD",
      "Plot Twist sa Blind Box",
      "Agawan ng Spotlight",
      "Sabay Rampa ang mga Bago"
    ],
    "roasts": [
      "Sa pang-itaas, handa nang magpalit-panahon ang «{top}», habang nasa bakasyon mode pa rin ang «{shoes}» sa paa—parang dalawang bida na hindi nag-usap sa group chat.",
      "Kapag hiwalay, parehong paborito sa aparador ang «{top}» at «{shoes}»; sinong mag-aakalang mabubunot sila sa iisang pack—mapapatitig ka muna bago matawa.",
      "Ang saya ng suot na ito dahil bawat piyesa may sariling eksena: gustong bumida ng «{top}» habang humahabol sa kamera ang «{shoes}».",
      "Kuhang-kuha ang excitement pagkabukas ng bagong parcel—ayaw iwan sa hanger ang «{top}» at ipinilit ding isabay sa parehong araw ang «{shoes}»."
    ],
    "tips": [
      "Nakakatuwa dahil {bridge}nagmukhang presko at kakaiba ang tambalan ng «{top}» at «{shoes}».",
      "Sa pangalawang tingin, {bridge}mas lalong gumaganda sa mata ang pagsasama ng «{top}» at «{shoes}».",
      "Ang galing dahil {bridge}nanatili ang dating ng «{top}» nang hindi nababawasan ang sigla ng «{shoes}».",
      "Sulit ang pagsasabay ng lahat ng paborito: {bridge}buo at may sariling karakter ang «{top}» kasama ng «{shoes}»."
    ]
  },
  "hi": {
    "bridge_with": "साथ में «{accent}» ने पूरे लुक का तालमेल संभाल लिया है, जिससे ",
    "bridge_plain": "पूरे लुक के रंग आपस में इतने बढ़िया बैठ गए हैं कि ",
    "titles": [
      "एक लुक में दो मौसम",
      "ब्लाइंड-बॉक्स का मज़ेदार ट्विस्ट",
      "स्पॉटलाइट की मीठी टक्कर",
      "सारे नए पसंदीदा आज ही"
    ],
    "roasts": [
      "ऊपर «{top}» पूरी तरह बदलते मौसम के मूड में है और नीचे «{shoes}» अभी भी छुट्टियों की मस्ती में—जैसे दोनों हिस्सों ने अलग-अलग स्क्रिप्ट पढ़ ली हो, देखकर ही हँसी आ जाए।",
      "अलग-अलग देखें तो «{top}» और «{shoes}» दोनों अलमारी के प्यारे पीस हैं, पर एक ही पैक में साथ निकल आएँगे यह किसी ने नहीं सोचा था—पहली नज़र में हैरानी और दूसरी में मुस्कान पक्की है।",
      "इस लुक की सबसे मज़ेदार बात यही है कि हर पीस हीरो बनने आया है: «{top}» अपना जलवा दिखाना चाहता है और «{shoes}» कैमरे का सारा ध्यान खींचने को तैयार है।",
      "यह बिल्कुल नया पार्सल खुलने वाले जोश जैसा है—न «{top}» को हैंगर पर छोड़ने का मन हुआ और न ही «{shoes}» को अगले दिन के लिए टालने का, आईना देखकर खुद ही हँसी छूट जाए।"
    ],
    "tips": [
      "मज़े की बात यह है कि {bridge}«{top}» और «{shoes}» एक साथ लीक से हटकर बड़ा सहज और कूल अंदाज़ देते हैं।",
      "दोबारा गौर से देखें तो {bridge}«{top}» के साथ «{shoes}» की जोड़ी उम्मीद से कहीं ज़्यादा जँचती है।",
      "खूबसूरती इसी में है कि {bridge}«{top}» की अपनी शान भी बनी रहती है और «{shoes}» की ताज़गी भी पूरी दिखती है।",
      "सारी पसंदीदा चीज़ें एक साथ पहनने का शौक कामयाब रहा: {bridge}«{top}» और «{shoes}» मिलकर एकदम अलग पहचान बनाते हैं।"
    ]
  },
  "ar": {
    "bridge_with": "تربط «{accent}» تفاصيل الإطلالة بتوازن ذكي بحيث ",
    "bridge_plain": "تتناغم ألوان الإطلالة بسلاسة لافتة بحيث ",
    "titles": [
      "فصلان في إطلالة واحدة",
      "مفاجأة السحب العشوائي",
      "سباق على الأضواء",
      "كل القطع المفضلة دفعة واحدة"
    ],
    "roasts": [
      "في الأعلى تبدو «{top}» مستعدة لتبدّل المواسم، بينما تعيش «{shoes}» أجواء عطلة مسترخية تمامًا—كأن نصفي الإطلالة لم يتفقا على النص قبل الظهور معًا.",
      "كل قطعة وحدها من «{top}» و«{shoes}» محبوبة في الخزانة، لكن اجتماعهما في حزمة مفاجآت واحدة يصنع دهشة طريفة في النظرة الأولى وابتسامة فورية في الثانية.",
      "أطرف ما في هذه الإطلالة أن لكل قطعة حضورًا قياديًا: «{top}» تريد تصدّر المشهد، و«{shoes}» تخطف الكاميرا بحماس لا يقل عنها.",
      "تشبه تمامًا لحظة فتح مشتريات جديدة؛ فلا القلب طاوعك لترك «{top}» على الشماعة ولا صبرتَ إلى الغد لتجربة «{shoes}»، فتبتسم أمام المرآة من فرط الحماس."
    ],
    "tips": [
      "والجميل أن {bridge}تجمع «{top}» و«{shoes}» في تناقض عفوي أنيق خارج القوالب المعتادة.",
      "ومع نظرة ثانية، {bridge}يبدو اللقاء بين «{top}» و«{shoes}» مريحًا للعين على نحو غير متوقع.",
      "يكمن السر في أن {bridge}تحفظ لقطعة «{top}» طابعها المميز دون أن تطفئ حيوية «{shoes}».",
      "اتضح أن جمع كل المفضلات في يوم واحد فكرة ناجحة، إذ {bridge}تمنح «{top}» مع «{shoes}» بصمة شخصية لافتة."
    ]
  },
  "he": {
    "bridge_with": "«{accent}» מחברת את כל הלוק בדיוק במידה הנכונה כך ש",
    "bridge_plain": "הרמוניית הצבעים מחזיקה את הכול יחד כך ש",
    "titles": [
      "שתי עונות בלוק אחד",
      "טוויסט מהמארז",
      "קרב על אור הזרקורים",
      "חוגגים על כל החדשים יחד"
    ],
    "roasts": [
      "למעלה «{top}» כבר לגמרי במצב של חילופי עונות, בזמן שלמטה «{shoes}» עדיין בחופשה רגועה — כמו שני חצאים שלא תיאמו תסריט לפני שיצאו למראה.",
      "כל אחד לחוד, «{top}» ו-«{shoes}» הם פייבוריטים מובהקים בארון; לראות אותם נשלפים יחד באותה חבילה גורם קודם למצמץ בהפתעה ואז לפרוץ בחיוך.",
      "הכי משעשע כאן שלכל פריט יש אנרגיה של כוכב ראשי: «{top}» רוצה להוביל את ההצגה ו-«{shoes}» קופצת ישר לגנוב את הפריים.",
      "זה בדיוק הרגע שאחרי פתיחת חבילה חדשה — אי אפשר להשאיר את «{top}» על הקולב וחייבים לחנוך גם את «{shoes}» באותו יום ממש."
    ],
    "tips": [
      "ודווקא בזכות זה ש{bridge}«{top}» ו-«{shoes}» יוצרים יחד שילוב קליל, שובב ומלא קסם.",
      "במבט שני מגלים איך {bridge}השידוך בין «{top}» לבין «{shoes}» מסתדר בעין בצורה מפתיעה.",
      "היופי הוא ש{bridge}האופי של «{top}» נשמר במלואו בלי לעמעם את הנוכחות החיה של «{shoes}».",
      "מסתבר שהחשק ללבוש הכול יחד השתלם: {bridge}«{top}» עם «{shoes}» הופכים ללוק עם חתימה אישית."
    ]
  }
};

export function localizedReview(locale,top,shoes,accent='',index=0){
  const langKey=siteLanguageKey(locale);
  const pack=roastScenarios[langKey];
  if(pack){
    const slot=((Number(index)%4)+4)%4;
    const bridge=accent?pack.bridge_with.replace(/\{accent\}/g,accent):pack.bridge_plain;
    const fill=line=>line.replace(/\{(bridge|top|shoes)\}/g,(_,token)=>token==='bridge'?bridge:token==='top'?top:shoes);
    return {title:pack.titles[slot],roast:fill(pack.roasts[slot]),tip:fill(pack.tips[slot])};
  }
  const ui=playerLanguage(locale)?.ui;
  if(!ui?.reviewTitle)return null;
  const format=line=>line.replace(/\{(top|shoes)\}/g,(_,slot)=>slot==='top'?top:shoes);
  return {title:ui.reviewTitle,roast:format(ui.reviewRoast),tip:format(ui.reviewTip)};
}
