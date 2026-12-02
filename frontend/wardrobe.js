import {primaryLang,t} from './i18n.js';

// 模拟接口和画布共享单品编号。以后可以改为加载团队的素材清单。
export const wardrobe = [
  [
    {id:'jacket', name:'钴蓝飞行夹克', name_en:'Cobalt Bomber Jacket', color:'#3558c9', style:'街头'},
    {id:'sweater', name:'珊瑚高领毛衣', name_en:'Coral Turtleneck Sweater', color:'#e77964', style:'复古'},
    {id:'tee', name:'海盐条纹衫', name_en:'Sea-Salt Striped Tee', color:'#f6e9cc', style:'休闲'}
  ],
  [
    {id:'pants', name:'墨色阔腿裤', name_en:'Ink Wide-Leg Pants', color:'#343743', style:'街头'},
    {id:'skirt', name:'青柠百褶裙', name_en:'Lime Pleated Skirt', color:'#d0de76', style:'学院'},
    {id:'denim', name:'水洗直筒牛仔裤', name_en:'Washed Straight Jeans', color:'#7ca1c1', style:'休闲'}
  ],
  [
    {id:'sneakers', name:'云白厚底跑鞋', name_en:'Cloud Platform Sneakers', color:'#f1eee1', style:'运动'},
    {id:'boots', name:'栗色短靴', name_en:'Chestnut Ankle Boots', color:'#9f604b', style:'复古'},
    {id:'loafers', name:'黑漆乐福鞋', name_en:'Patent Black Loafers', color:'#34303d', style:'学院'}
  ]
];

export const categories = ['上衣','下装','鞋履'];
export function categoryLabels(locale='zh'){
  return [t(locale,'catTop'),t(locale,'catBottom'),t(locale,'catShoes')];
}
export const initialOutfit = ['jacket','pants','sneakers'];
const officialItems = new Map();
const colors = {'酒红':'#813c51','燕麦色':'#d3c5a8','墨绿':'#315b51','藏青':'#303c59','焦糖':'#be8459','浅粉':'#dbadb5','雾霾蓝':'#869eaf','象牙白':'#eae5d4','浅灰':'#b9bec2','薰衣草紫':'#aea0c4'};
const cuts = {
  C003:'cardigan', C004:'shirt', C007:'puffer', C008:'sparkle', C010:'coat',
  C011:'plain', C013:'shirt', C014:'hoodie', C015:'jacket', C017:'shirt', C018:'polo',
  C002:'pants', C006:'skirt', C012:'cargo', C016:'denim',
  C025:'sneakers', C026:'flats', C027:'slippers', C028:'boots', C029:'sandals', C030:'runner'
};
export function registerItems(items){
  for(const item of items){
    officialItems.set(item.item_id,{
      id:item.item_id,
      name:item.name_zh,
      name_zh:item.name_zh,
      name_en:item.name_en||item.name_zh,
      color:colors[item.color]||'#9c9eae',
      cut:cuts[item.item_id]||({top:'plain',bottom:'pants',shoes:'sneakers'})[item.slot_type]
    });
  }
}
export function itemAt(slot, id) {
  return officialItems.get(id)||wardrobe[slot].find(item => item.id === id);
}
export function itemName(slot, id, locale='zh') {
  const item = itemAt(slot, id);
  if (!item) return id;
  return primaryLang(locale) === 'zh' ? (item.name_zh || item.name) : (item.name_en || item.name);
}
