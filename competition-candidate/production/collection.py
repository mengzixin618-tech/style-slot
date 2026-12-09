"""Design briefs for the remaining items, in their existing wardrobe categories."""
from prepare import read, write
from pathlib import Path

CATALOG = [
    ("top1","TP","sweatshirt","丁香紫撞边圆领卫衣","Lilac Contrast-Cuff Sweatshirt","紫","#8C789D","#59476C","#CDBBDD","pin"),
    ("top4","TP","hoodie","深青灰衬连帽外套","Deep Teal Zip Hoodie with Grey Lining","青","#285B65","#193A43","#91A7B5","plain"),
    ("top6","TP","sweatshirt","栗棕三点提纹毛衫","Chestnut Three-Dot Sweater","棕","#A16B54","#7D4E3B","#E2B995","seed"),
    ("top8","TP","shirt","鼠尾草绿尖领短袖衬衫","Sage Point-Collar Shirt","绿","#90B2A6","#3B6A5D","#DFEBCE","check"),
    ("top9","TP","cardigan","林绿弧纹宽袖开衫","Forest Arc Wide-Sleeve Cardigan","绿","#527363","#2E5145","#B1C9A7","arc"),
    ("top10","TP","jacket","焦糖棕按扣棒球夹克","Caramel Snap-Front Bomber","橙","#C78B4D","#724C40","#FFE0A2","dash"),
    ("top15","TP","cardigan","沙褐菱纹圆领开衫","Sand Diamond Button Cardigan","米","#B5A286","#715D54","#E9DBBF","diamond"),
    ("top16","TP","tank","杏桃色罗纹细肩背心","Apricot Ribbed Camisole","橙","#D89E83","#9E6252","#F5D5B0","pin"),
    ("bottom1","BT","shorts","紫梅碎格木耳边短裤","Plum Check Ruffle Shorts","紫","#57485F","#382F43","#BBA8BB","check"),
    ("bottom2","BT","pants","燕麦色微喇长裤","Oatmeal Flared Trousers","棕","#BBB09B","#8B7B66","#E7DECC","pin"),
    ("bottom6","BT","pants","石蓝高腰直筒裤","Slate Blue Straight-Leg Trousers","蓝","#647D8E","#3E596B","#B7CBD1","dash"),
    ("bottom7","BT","skirt","苔绿波线A字裙","Moss Wave-Hem A-Line Skirt","绿","#414F43","#293A31","#769181","wave"),
    ("bottom11","BT","skirt","藕粉折裥运动裙裤","Dusty Rose Pleated Skort","粉","#D4A6A5","#AD797A","#FADED1","seed"),
    ("bottom12","BT","skirt","靛蓝花边半身短裙","Indigo Floral-Border Mini Skirt","蓝","#435477","#263654","#98A5C5","petal"),
    ("bottom14","BT","pants","松绿锥形长裤","Pine Green Tapered Trousers","绿","#405A50","#273B33","#74937C","diamond"),
    ("bottom15","BT","skirt","麦金白边运动裙裤","Golden Wheat Contrast-Stripe Skort","黄","#DEBB7B","#9C654A","#FFF0CB","plain"),
    ("dress2","DR","dress","鸢尾灰蓝收腰连衣裙","Blue Iris Fit-and-Flare Dress","蓝","#777E9E","#505B79","#C2C6DC","arc"),
    ("dress4","DR","dress","孔雀绿横条纹针织裙","Teal Breton-Stripe Knit Dress","青","#3D8080","#235158","#B3D1C2","stripe"),
    ("dress11","DR","dress","珊瑚杏灯笼袖露肩裙","Coral Off-Shoulder Balloon-Sleeve Dress","橙","#CA9584","#955F58","#F3CAB0","petal"),
    ("dress13","DR","dress","桑葚紫翻领长袖裙","Mulberry Collared Dress","紫","#60435E","#39283D","#B686A2","diamond"),
    ("shoes0","SH","mule","橄榄绿尖头穆勒鞋","Olive Pointed Mules","绿","#415E4F","#263B35","#8EAA8F","wave"),
    ("shoes1","SH","loafer","红栗金饰厚底乐福鞋","Russet Lug-Sole Loafers with Gold Trim","棕","#875C58","#493D3A","#E1B48D","arc"),
    ("shoes3","SH","ballet","岩蓝双搭带平底鞋","Slate Double-Strap Flats","青","#4F6D78","#2C444E","#A8C1C5","pin"),
    ("shoes6","SH","mule","米沙镂孔半拖鞋","Sand Perforated Clogs","米","#D0B597","#8C6F56","#F3DDC7","seed"),
    ("shoes7","SH","loafer","浅紫围缝乐福鞋","Lilac Moc-Toe Loafers","紫","#907C99","#554761","#D9C4DE","dash"),
    ("shoes9","SH","ballet","莓酒色交叉带单鞋","Berry Cross-Strap Flats","紫","#674959","#432E3D","#BE8BA0","diamond"),
    ("shoes13","SH","ballet","姜黄侧扣圆头平底鞋","Ochre Side-Buckle Flats","黄","#B19D62","#786442","#F1DBAC","check"),
    ("shoes15","SH","ballet","灰绿网眼玛丽珍鞋","Sage Mesh Mary Janes","绿","#83A08C","#4F715D","#D4DFB6","wave"),
    ("shoes16","SH","ballet","烟蓝花饰芭蕾平底鞋","Dusty Blue Floral Ballet Flats","蓝","#778DA9","#485D7A","#BECDE1","petal"),
    ("socks3","SK","crew","青瓷绿菱格中筒袜","Celadon Diamond Crew Socks","绿","#75A498","#46665C","#E2EBCB","check"),
    ("socks6","SK","crew","奶咖双色罗纹袜","Latte Two-Tone Ribbed Socks","米","#E0CBB2","#A5826F","#916962","seed"),
    ("socks7","SK","ankle","海蓝点线浅口短袜","Ocean Blue Dash-Trim Ankle Socks","蓝","#57749F","#324C72","#BED6DB","dash"),
    ("socks10","SK","crew","蜜桃双色波纹袜","Peach Double-Wave Socks","橙","#E8B6A5","#A86B64","#F9E2CC","wave"),
    ("socks12","SK","crew","云灰藏蓝拼跟袜","Cloud Grey Socks with Navy Heels","灰","#8C94A4","#4C566B","#CCD4DF","arc"),
    ("socks14","SK","crew","开心果绿细条中筒袜","Pistachio Stripe Crew Socks","绿","#CDD2AE","#576D57","#8CA376","stripe"),
    ("socks15","SK","crew","豆沙粉小花针织袜","Dusty Rose Blossom Socks","粉","#D3A1B2","#8F586E","#FFF1E6","petal"),
    ("acc0","AC","cap","藏蓝三道线棒球帽","Navy Triple-Dash Baseball Cap","蓝","#4C6181","#2C3E57","#B5C1D8","dash"),
    ("acc1","AC","beret","肉桂色短柄贝雷帽","Cinnamon Stem Beret","橙","#AF7D5F","#764F3F","#EBC2A0","diamond"),
    ("acc3","AC","tote","水鸭青宽带托特包","Teal Wide-Handle Tote","青","#65949A","#37666C","#AECFCD","pin"),
    ("acc4","AC","purse","陶土色弧口手提包","Terracotta Crescent Handbag","棕","#AD796D","#72483E","#E5BC9D","arc"),
    ("acc8","AC","bucket","湖蓝双色系带渔夫帽","Lake Blue Two-Tone Tie Bucket Hat","蓝","#607E93","#36586F","#A5C4C9","wave"),
    ("acc9","AC","satchel","拿铁色翻盖斜挎包","Latte Flap Crossbody Bag","米","#C2A080","#856C56","#ECD4B3","seed"),
    ("acc13","AC","cap","胡桃棕拼片报童帽","Walnut Panelled Newsboy Cap","棕","#60524E","#3C3339","#AB9385","stripe"),
    ("acc15","AC","satchel","烟紫棋格翻盖小方包","Mauve Checkerboard Crossbody","紫","#967991","#5E435C","#DFC0C4","check"),
    ("acc16","AC","beanie","橄榄双色翻边针织帽","Two-Tone Olive Cuff Beanie","绿","#8F9B72","#5F6E50","#C6D0A1","petal"),
]

COLORS = dict(紫="violet",青="teal",棕="brown",绿="green",橙="apricot",
              米="oat",蓝="blue",粉="pink",黄="gold",灰="gray")
COLOR_NAMES = dict(紫="雾紫色",青="青色",棕="暖棕色",绿="苔绿色",橙="杏橙色",
                   米="燕麦米色",蓝="蓝色",粉="柔粉色",黄="金麦色",灰="烟灰色")
PATTERNS = {
    "pin":("成对斜针","paired diagonal stitches"),"wave":("起伏短波","short rolling waves"),
    "seed":("三籽点纹","clusters of three seed stitches"),"check":("错列陶片方格","staggered tile squares"),
    "arc":("双弧针迹","paired embroidered arcs"),"dash":("阶梯短划","stepped dash stitches"),
    "diamond":("内有一点的细菱格","diamond outlines with a center stitch"),"petal":("四瓣环纹","four-petal rings"),
    "stripe":("横向窄条","fine horizontal stripes"),
}
TAGS = {
    'TP': ['休闲','织纹'], 'BT': ['日常','织纹'], 'DR': ['连衣裙','织纹'],
    'SH': ['平底','日常'], 'SK': ['针织','织纹'], 'AC': ['配饰','日常'],
}

DESIGN_UPDATES = {
    "top4": dict(name="深青灰衬连帽外套",en="Deep Teal Zip Hoodie with Grey Lining",
        description="深海青棉绒衣身与袖子，帽里为雾灰蓝，保留拉链和深青袋口包边。",
        description_en="Solid deep sea teal cotton fleece with mist-gray blue hood lining, a front zip and dark teal pocket binding.",
        body="#285B65",trim="#193A43",thread="#91A7B5",lining="#91A7B5",motif="plain",
        placement_mode="colorblock",material="拉绒棉布",placement="帽里撞色，深青仅用于袋口与收边，背面帽壳保持深海青",
        tags=["连帽","棉绒","撞色","户外"],
        surface_regions={
            "0": [
                ["fill","lining",[(420,248),(435,229),(459,228),(468,247),(459,258),(468,273),(500,299),(471,292),(438,277),(405,261)]],
                ["fill","lining",[(596,249),(578,229),(560,228),(552,247),(567,258),(558,274),(524,299),(555,290),(584,275),(617,261)]],
                ["line","trim",7,[(433,567),(428,583),(421,604),(412,623),(402,639)]],
                ["line","trim",7,[(590,567),(595,583),(602,603),(611,623),(621,639)]],
                ["zip",4,[(513,311),(512,425),(511,543),(512,626),(512,691)]],
            ],
            "90": [
                ["fill","lining",[(557,253),(570,254),(563,269),(542,281),(519,300),(501,319),(497,312),(509,292),(535,276)]],
                ["line","trim",5,[(466,570),(456,589),(447,609)]],
            ],
            "270": [
                ["fill","lining",[(475,254),(489,255),(507,268),(531,281),(548,297),(558,316),(549,316),(531,295),(510,282),(479,268)]],
                ["line","trim",5,[(575,575),(586,594),(592,614)]],
            ],
        }),
    "bottom15": dict(name="麦金白边运动裙裤",en="Golden Wheat Contrast-Stripe Skort",
        description="麦芽黄运动裙裤，保留腰线和棕色下摆包边，左右侧缝各一道奶油白侧条。",
        description_en="A plain malt-yellow athletic skort with the original waist and brown hem binding, with one cream stripe along each side seam.",
        body="#DEBB7B",trim="#9C654A",thread="#FFF0CB",stripe="#FFF0CB",motif="plain",
        placement_mode="side_stripe",material="细斜纹运动布",placement="左右侧缝各一条奶油白单条，正面中心和背片纯色",
        tags=["裙裤","侧条","运动"],
        surface_regions={
            "0":[
                ["line","stripe",8,[(418,579),(401,609),(392,640),(381,675),(375,705),(366,740),(359,770),(352,800),(347,825),(342,850),(337,880),(332,907)]],
                ["line","stripe",8,[(599,579),(612,610),(622,640),(634,675),(641,705),(648,740),(655,770),(659,800),(661,825),(665,850),(671,879),(680,907)]],
            ],
            "90":[["line","stripe",15,[(572,605),(578,628),(583,648),(587,674),(597,705),(605,740),(609,770),(607,799),(605,820)]]],
            "270":[["line","stripe",14,[(549,609),(551,625),(553,646),(556,676),(560,702),(563,735),(566,770),(568,811)]]],
        }),
    "top6": dict(placement_mode="repeat",material="细针距棉针织"),
    "socks0": dict(placement_mode="repeat"),
    "top5": dict(placement_mode="local"),
}

# Concrete briefs for the unapproved wardrobe. The active design is assigned
# only when the next item's shape and motif placement have been reviewed.
PENDING_BRIEFS = {
    "top1": "雾紫重磅抓绒卫衣做素面，领口、袖口和束腰以深葡萄紫罗纹收边。",
    "top8": "薄荷色短袖衬衫保留前襟与收腰，方格织纹集中在两个袖口，衣身纯色。",
    "top9": "雪松绿开衫做两道宽横带，下半身和袖子对齐，领缘保留纯深绿。",
    "top10": "松脂橙棒球外套配烟棕袖子，领与袖口织双道窄线，胸背留白。",
    "top15": "雨沙色扣前开衫以较大的细线菱格铺满衣身，袖和罗纹边使用素色纱线。",
    "top16": "蜜柚色针织背心依靠纵向坑条呈现质感，领缘用深柚色窄条包边。",
    "bottom1": "墨梅色荷叶短裤保留哑光纯色裤身，裤脚荷叶边用浅梅紫撞色。",
    "bottom2": "雾榛微喇裤采用素色洗水斜纹，侧缝与裤口露出同色双车线。",
    "bottom6": "海蚀蓝直筒牛仔裤只在穿着者右腿外袋下绣三道较长的浅蓝刻线。",
    "bottom7": "炭苔色运动短裙做素面，裙摆内侧露出一条压暗的苔绿包边。",
    "bottom11": "粉贝百褶裙裤用同色组织表现褶线，宽腰头单独用深粉贝色做色块。",
    "bottom12": "蓝李色短裙保留原位置的立体布花，裙片使用无印花哑光缎面。",
    "bottom14": "沉松绿修身长裤沿两侧裤缝各压一道低对比深松绿线，布面保留牛仔斜纹。",
    "dress2": "鸢尾灰蓝收腰连衣裙做纯色垂坠针织，收窄的袖口与圆领以同色密针织纹表现厚度。",
    "dress4": "岛礁青针织裙只在裙身下半部安排两道宽层线，袖子保留原长袖轮廓和素色。",
    "dress11": "杏色露肩裙以蓬松杏绒处理已有横向领缘，裙身用平整素色针织作衬。",
    "dress13": "夜果紫长袖裙保留收腰线，腰前绣一组尺寸较大的同色菱格，背片纯色。",
    "shoes0": "深苔绿穆勒鞋用细绒皮革，鞋底加深一档，鞋头保留天然松褶。",
    "shoes1": "赤茶色厚底乐福鞋做素色油蜡皮，突出原扣件和深色厚底的分层。",
    "shoes3": "石青搭带鞋只在原双搭带上加浅灰蓝压线，鞋头整片保持纯色。",
    "shoes6": "燕麦色便鞋保留原有穿孔与鞋口，搭扣带和鞋底使用焦燕麦色。",
    "shoes7": "雾紫软面鞋用磨砂皮表现反光，沿原鞋头围缝走一圈浅紫手工明线。",
    "shoes9": "乌莓交叉带平底鞋用深莓鞋身与更深的细皮带区分受力位置，鞋面留空。",
    "shoes13": "麦秆色搭扣便鞋用哑光细纹皮，原搭扣旁侧保留一枚抛光小方扣作为重点。",
    "shoes15": "茶绿色网面鞋保留疏密可见的网织鞋面，鞋口与鞋底包深茶绿。",
    "shoes16": "冷瓷蓝芭蕾鞋用柔和缎面与原鞋头蝴蝶结，鞋侧素色。",
    "socks3": "碧陶色中筒袜只在袜筒上半部做一圈中等尺寸的错列方格，往脚踝过渡到纯色。",
    "socks6": "燕麦中筒袜做素色罗纹，袜口与脚跟用烘烤燕麦色，袜底留空。",
    "socks7": "夜海踝袜在脚背前段加一道短灰蓝带，鞋内的袜底保留深蓝。",
    "socks10": "桃雾中筒袜在穿着者小腿外侧各绣一道较大的涟漪弧线，内侧和后跟纯色。",
    "socks12": "月灰中筒袜用灰色粗针罗纹和深月灰袜跟，靠针织明暗识别。",
    "socks14": "抹茶中筒袜只在袜口下排列两道宽窄不同的横带，其余浅茶色。",
    "socks15": "霜莓针织袜在筒部稀疏满绣四瓣小花，保留雾粉袜底和深莓收针。",
    "acc0": "黛蓝棒球帽用清爽纯色帆布，只在左前片缝上三道浅蓝短划。",
    "acc1": "焦杏贝雷帽依靠洗水斜纹和原有分片车线表现质感，采用深杏腰围。",
    "acc3": "雾青托特包采用宽深青包底色块，包带与包身上半部保持雾青。",
    "acc4": "桂糖圆柄包用细纹软皮做素色主体，圆柄与原五金保留较琥珀的光泽。",
    "acc8": "雨湖系带帽做纯色哑光帽顶，宽檐边缘加一道更深雨蓝色织带。",
    "acc9": "薄杏斜挎包将浅杏翻盖和焦杏包身分成两块，背面纯焦杏。",
    "acc13": "榛墨报童帽用深棕人字细纹表达呢料，只有帽檐用同调纯色。",
    "acc15": "杏紫小方包正前袋采用一组较大的陶片方格，侧边和背面为纯杏紫。",
    "acc16": "雾柳翻边帽采用粗细交替的罗纹，翻边用深柳绿，帽顶留素色。",
}


def lock_designs(path):
    designs = read(path)
    for key, category, shape, name, en, hue, body, trim, thread, motif in CATALOG:
        if key in designs:
            continue
        motif_cn,motif_en=PATTERNS.get(motif,("素色","solid fabric"))
        sock=category=="SK"
        shoe=category=="SH"
        placement = "袜筒交错连续排布，袜底留空" if sock else "鞋面连续排布，沿鞋底外缘收边" if shoe else "面料连续排布，沿版型纵向对齐"
        edge_cn="袜口、袜跟和袜尖" if sock else "鞋底" if shoe else "收边"
        edge_en="cuffs, heels and toes" if sock else "outsole trim" if shoe else "edge trim"
        number=4 if key=="top4" else int(''.join(filter(str.isdigit,key)))+1
        designs[key]=dict(id=f"SS-{category}-{number:03}",name=name,en=en,
            description=f"{COLOR_NAMES[hue]}搭配{motif_cn}，{edge_cn}使用配套撞色。",
            description_en=f"{motif_en.capitalize()} on a {COLORS[hue]} base with contrasting {edge_en}.",
            body=body,trim=trim,thread=thread,color=hue,shape=shape,motif=motif,
            placement=placement,motif_scale=.16 if sock else .12 if shoe else .11,
            repeat_width=.76 if sock else .53 if shoe else .57,tags=TAGS[category])
    for key,updates in DESIGN_UPDATES.items():
        designs[key].update(updates)
    write(path,designs)


if __name__=="__main__":
    lock_designs(Path(__file__).with_name("designs.json"))
