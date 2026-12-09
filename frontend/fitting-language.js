import {dictKey,playerLanguage} from './i18n.js';

const packs={
  en: {chooseCharacter:'Choose a fitting character', confirmCharacter:'Confirm character', packTitle:'Outfit pack', spin:'Pull the ribbon', flipAll:'Reveal all', save:'Save look', collection:'My looks', close:'Close', language:'Language'},
  zh: {chooseCharacter:'选择试衣角色', confirmCharacter:'确认角色', packTitle:'穿搭卡包', spin:'拉开丝带', flipAll:'一键翻开', save:'收藏造型', collection:'我的造型', close:'关闭', language:'语言'},
  fr:{
    roundRecorded:'Votre résultat a été enregistré. Synchronisez pour charger la tenue.',syncRound:'Synchroniser la tenue',roundAwards:'Voir les lots obtenus',
    drawCost:'1 tirage',freeRibbon:'Essayage gratuit · Illimité',requestingRound:'Récupération du résultat…',tagsReady:'Les étiquettes sont prêtes. Retournez-les une par une ou toutes ensemble.',
    copyInvite:'Copier le lien d’invitation',inviteCopied:'Lien d’invitation copié',socialHint:"Partagez sur Instagram, WhatsApp ou Facebook. Vos amis comptent après leur premier pack.",localLink:"Adresse de test locale. Utilisez l’adresse publique sur Instagram, WhatsApp ou Facebook.",
    enterPreview:'Tirages de test illimités',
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
    sku:'Référence',source:'Voir sur SHEIN ↗',details:'Détails',try:'Essayer cette pièce',zoom:'Agrandir',reset:'Taille initiale',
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
    enterPreview:'Sorteos de prueba ilimitados',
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
    source:'Ver en SHEIN ↗',details:'Detalles',try:'Probar esta prenda',zoom:'Ampliar',reset:'Tamaño original',empty:'Aquí aparecen tus looks guardados.',
    noHistory:'Aquí aparecen tus tarjetas.',failed:'No se pudo cargar. Inténtalo de nuevo.',retryFree:'Volver a intentar',
    needCharacter:'Elige un modelo.',noMatch:'No hay un look compatible para este modelo.',opening:'Preparando tu look…',
    pairedDress:'El mismo vestido de arriba',noAccessory:'Sin accesorio',savedCard:'Tarjeta creada.',offline:'Volver a conectar',close:'Cerrar',packMute:'Silenciar',
    views:['Frente','Frente izquierdo','Perfil izquierdo','Trasera izquierda','Espalda','Trasera derecha','Perfil derecho','Frente derecho'],
  },
  ja:{
    roundRecorded:'結果は記録済みです。同期して最新のコーデを読み込んでください。',syncRound:'コーデを同期',roundAwards:'獲得した賞品を見る',
    drawCost:'1回分',freeRibbon:'無料試着 · 回数無制限',requestingRound:'今回の結果を取得中…',tagsReady:'タグを1枚ずつ、またはまとめてめくれます。',
    winProgress:'本日の当選 {wins} / 2 · 残り回数：基本 {base}、シェア {share}、招待 {invite}',
    inviteProgress:'次の招待ボーナスまで {friends} / 3 人 · 本日の獲得 {bonus} / 2 回',carryBonus:'繰り越し {count} 回',
    shareLook:'コーデカードをシェア',inviteFriends:'友達を招待する',myRewards:'獲得した賞品',pointsUnit:'ポイント',redeemed:'引き換え済み（デモ）',redeemOffer:'アイテムを引き換える（デモ）',
    copyInvite:'招待リンクをコピー',inviteCopied:'招待リンクをコピーしました',socialHint:"Instagram、WhatsApp、Facebookでシェアできます。友達が初めてパックを開くとカウントされます。",localLink:"このアドレスはテスト用です。Instagram、WhatsApp、Facebookでは公開URLを使ってください。",
    enterPreview:'回数無制限で試す',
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
    source:'SHEIN で見る ↗',details:'商品詳細',try:'試着する',zoom:'拡大',reset:'元の大きさ',empty:'保存したコーデがここに表示されます。',
    noHistory:'開封したカードがここに表示されます。',failed:'読み込みに失敗しました。',retryFree:'もう一度試す',
    needCharacter:'モデルを選択してください。',noMatch:'このモデルに対応するコーデがありません。',opening:'コーデを準備中…',
    pairedDress:'上の枠と同じワンピース',noAccessory:'小物なし',savedCard:'カードができました。',offline:'抽選に再接続',close:'閉じる',packMute:'ミュート',
    views:['正面','左前','左側','左後','背面','右後','右側','右前'],
  },
  ar:{
    roundRecorded:'تم تسجيل نتيجتك. زامن لعرض أحدث إطلالة.',syncRound:'مزامنة الإطلالة',roundAwards:'عرض الجوائز المكتسبة',
    drawCost:'محاولة واحدة',freeRibbon:'تجربة مجانية · بلا حدود',requestingRound:'جارٍ طلب نتيجة هذه الجولة…',tagsReady:'البطاقات جاهزة. اكشفها واحدة تلو الأخرى أو كلها معًا.',
    copyInvite:'نسخ رابط الدعوة',inviteCopied:'تم نسخ رابط الدعوة',socialHint:"شارك على Instagram أو WhatsApp أو Facebook. يُحتسب الصديق عند فتح أول حزمة.",localLink:"عنوان اختبار محلي. استخدم عنوان الحملة العام على Instagram أو WhatsApp أو Facebook.",
    enterPreview:'سحوبات تجريبية غير محدودة',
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
    sku:'رمز المنتج',source:'عرض على SHEIN ↗',details:'تفاصيل القطعة',try:'جرّبي هذه القطعة',failed:'تعذّر التحميل. حاول مجدداً.',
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
const names={
  top1:['Sweat à motif tournesol','Sudadera con girasol','ひまわり柄スウェット','سترة بطبعة دوار الشمس'],
  top4:['Sweat rouge zippé à motif','Sudadera roja estampada con cierre','赤いプリントジップパーカー','هودي أحمر مطبوع بسحّاب'],
  top5:['T-shirt blanc à motif papillon','Camiseta blanca con mariposa','白い蝶柄Tシャツ','قميص أبيض بطبعة فراشة'],
  top6:['Pull bordeaux à manches longues','Suéter borgoña de manga larga','ボルドーの長袖ニット','كنزة عنابية بأكمام طويلة'],
  top8:['Chemise cintrée vichy noir et blanc','Camisa entallada de cuadros blancos y negros','白黒ギンガムのウエストシェイプシャツ','قميص ضيق الخصر بمربعات سوداء وبيضاء'],
  top9:['Cardigan rayé vert olive','Cárdigan verde oliva a rayas','オリーブ色のボーダーカーディガン','كارديغان زيتوني مخطط'],
  top10:['Veste universitaire bicolore','Chamarra universitaria bicolor','バイカラーのスタジャン','سترة جامعية بلونين'],
  top15:['Cardigan beige à losanges','Cárdigan beige de rombos','ベージュのアーガイルカーディガン','كارديغان بيج بنقشة المعينات'],
  bottom1:['Short à volants vichy','Short de cuadros con volantes','ギンガムのフリルショーツ','شورت مربعات بكشكش'],
  bottom2:['Jean évasé ivoire','Jeans acampanados marfil','アイボリーのフレアデニム','جينز عاجي بأرجل واسعة'],
  bottom6:['Jean à broderies florales','Jeans con bordado floral','花刺繍デニム','جينز بتطريز زهور'],
  bottom7:['Jupe de sport noire','Falda deportiva negra','黒いスポーツスカート','تنورة رياضية سوداء'],
  bottom11:['Jupe-short plissée blanche','Falda-short blanca plisada','白いプリーツスコート','تنورة شورت بيضاء بطيات'],
  bottom12:['Mini-jupe noire à fleurs en relief','Minifalda negra con flores en relieve','立体花飾りの黒いミニスカート','تنورة سوداء قصيرة بزهور بارزة'],
  bottom14:['Jean slim bleu marine','Jeans entallados azul marino','ネイビーのスキニーデニム','جينز ضيق كحلي'],
  bottom15:['Jupe-short blanche à bandes vertes','Falda-short blanca con franjas verdes','緑ラインの白いスコート','تنورة شورت بيضاء بخطوط خضراء'],
  shoes0:['Mules noires froncées','Mules negros fruncidos','黒いギャザーミュール','حذاء مفتوح أسود بكشكش'],
  shoes1:['Mocassins noirs à boucle','Mocasines negros con hebilla','黒い金具付きローファー','لوفر أسود بإبزيم'],
  shoes3:['Baskets noires à bride','Tenis negros con tira','黒いストラップシューズ','حذاء أسود بحزام'],
  shoes6:['Mules crème en résille','Mules color crema de malla','クリーム色のメッシュミュール','حذاء كريمي مفتوح بشبك'],
  shoes7:['Mocassins souples marron','Mocasines cafés suaves','茶色のソフトローファー','لوفر بني ناعم'],
  shoes9:['Ballerines marron à brides croisées','Balerinas café de tiras cruzadas','茶色のクロスストラップバレエ靴','حذاء باليه بني بأحزمة متقاطعة'],
  shoes13:['Sabots jaune moutarde à boucle','Zuecos mostaza con hebilla','マスタード色のバックルサボ','حذاء خردلي مفتوح بإبزيم'],
  shoes15:['Babies bleu clair tressées','Zapatos azul claro de tejido trenzado','水色のメッシュメリージェーン','حذاء أزرق فاتح منسوج بحزام'],
  socks0:['Chaussettes mi-hautes roses','Calcetines rosas de media caña','ピンクのクルーソックス','جوارب وردية متوسطة الطول'],
  socks3:['Chaussettes damier à oursons','Calcetines de cuadros con osos','くま柄チェッカーソックス','جوارب مربعة برسوم دببة'],
  socks6:['Chaussettes grises à nœuds','Calcetines grises con lazos','グレーのリボン柄ソックス','جوارب رمادية بربطات'],
  socks7:['Chaussettes bleues à motifs géométriques','Calcetines azules geométricos','青い幾何柄ソックス','جوارب زرقاء بنقشة هندسية'],
  socks10:['Chaussettes à oursons et bord rouge','Calcetines con osos y borde rojo','赤い縁のくま柄ソックス','جوارب برسوم دببة وحافة حمراء'],
  socks12:['Chaussettes noires à motifs','Calcetines negros estampados','黒い柄入りソックス','جوارب سوداء مطبوعة'],
  socks14:['Chaussettes blanches à bandes vertes','Calcetines blancos con rayas verdes','緑ボーダーの白ソックス','جوارب بيضاء بخطوط خضراء'],
  socks15:['Chaussettes à cœurs rouges et verts','Calcetines de corazones rojos y verdes','赤と緑のハート柄ソックス','جوارب بقلوب حمراء وخضراء'],
  acc0:['Casquette noire délavée','Gorra negra lavada','黒いウォッシュ加工キャップ','قبعة سوداء مغسولة'],
  acc1:['Béret vert délavé','Boina verde lavada','緑のウォッシュ加工ベレー帽','بيريه أخضر مغسول'],
  acc3:['Cabas rose mauve','Bolsa tote rosa malva','モーヴピンクのトートバッグ','حقيبة توت وردية بنفسجية'],
  acc4:['Sac rose à anse ronde','Bolsa rosa con asa redonda','ピンクの丸ハンドルバッグ','حقيبة وردية بمقبض دائري'],
  acc8:['Bob bleu marine à cordon','Sombrero azul marino con cordón','ネイビーのあご紐付きハット','قبعة كحلية برباط'],
  acc9:['Sac blanc à rabat','Bolsa blanca con solapa','白いフラップショルダーバッグ','حقيبة كتف بيضاء بغطاء'],
  acc13:['Casquette gavroche noire','Gorra boina negra','黒いキャスケット','قبعة صحف سوداء'],
  acc15:['Sac bandoulière sombre zippé','Bolsa oscura de hombro con cierre','ダークカラーのジップショルダーバッグ','حقيبة كتف داكنة بسحّاب'],
  dress2:['Robe en maille vert forêt','Vestido tejido verde bosque','深緑のニットワンピース','فستان محبوك أخضر داكن'],
  dress4:['Robe courte en maille à rayures rouges','Vestido corto tejido de rayas rojas','赤白ボーダーのニットミニワンピース','فستان قصير محبوك بخطوط حمراء'],
  dress11:['Robe lilas en maille à épaules dénudées','Vestido tejido lila con hombros descubiertos','ライラック色の肩出しニットワンピース','فستان محبوك بنفسجي فاتح مكشوف الكتفين'],
  dress13:['Robe bordeaux à manches longues','Vestido borgoña de manga larga','ボルドーの長袖ワンピース','فستان عنابي بأكمام طويلة'],
};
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
  if(dictKey(locale)==='zh')return {name:item.name,description:item.tags.join(' · ')};
  const index=['fr','es','ja','ar'].indexOf(lang);
  const local=playerLanguage(locale);
  const name=local?.products?.[productKey]||names[productKey]?.[index]||item.short_en||item.en;
  const use=uses.findIndex(tag=>item.tags.includes(tag));
  return {name,description:[fittingText(locale,item.slot)||englishSlots[item.slot],
    local?.uses?.[use]||(applications[lang]||applications.en)[use]].filter(Boolean).join(' · ')};
}

export function localizedReview(locale,top,shoes){
  switch(key(locale)){
    case 'fr': return {
      title:'Les chaussures ont le dernier mot',
      roast:`« ${top} » propose une sortie tranquille. « ${shoes} » a déjà réservé la terrasse.`,
      tip:`Laissez « ${top} » et « ${shoes} » mener le look. Pour une sortie en journée, ajoutez un seul accessoire mat et neutre.`,
    };
    case 'es': return {
      title:'El calzado tiene la última palabra',
      roast:`«${top}» propone un paseo tranquilo. «${shoes}» ya reservó mesa en la terraza.`,
      tip:`Deja que «${top}» y «${shoes}» destaquen. Para el día, añade un solo accesorio mate en un tono neutro.`,
    };
    case 'ja': return {
      title:'最後に決めるのは足元',
      roast:`「${top}」は散歩のつもり。でも「${shoes}」はテラス席まで予約済み。`,
      tip:`「${top}」と「${shoes}」を主役に。昼のお出かけなら、マットな質感のニュートラルカラーの小物を一点だけ足しましょう。`,
    };
    case 'ar': return {
      title:'الكلمة الأخيرة للحذاء',
      roast:`اقترح «${top}» نزهة هادئة، لكن «${shoes}» حجز طاولة في الشرفة بالفعل.`,
      tip:`أبرز «${top}» و«${shoes}» بإضافة قطعة واحدة غير لامعة بلون محايد لإطلالة نهارية.`,
    };
    default:{
      const ui=playerLanguage(locale)?.ui;
      if(!ui?.reviewTitle)return null;
      const format=line=>line.replace(/\{(top|shoes)\}/g,(_,slot)=>slot==='top'?top:shoes);
      return {title:ui.reviewTitle,roast:format(ui.reviewRoast),tip:format(ui.reviewTip)};
    }
  }
}
