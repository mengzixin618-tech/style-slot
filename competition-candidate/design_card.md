# 穿搭开袋玩法设计卡

## 1 目标用户与场景

用户在单一市场活动页短暂停留，通过一轮开袋认识五件可试穿的单品。站点决定页面语言、时区和券种。见 screenshots/CX-E01_player.png 和 screenshots/OPS-07_GB.png。

## 2 核心玩法与一轮流程

选择模特，拉开购物袋丝带，翻开单品吊牌，查看造型卡和本轮抽奖结果。使用穿搭单品和个人收藏可以继续搭配。见 screenshots/CX-E05_no_coupon.png、src/frontend/ai-fitting.js。

## 3 吸引力来源

开袋前只能看到包装。翻牌逐件揭晓穿搭，造型卡给出针对这组单品的点评；用户可以收藏并导出穿搭。见 screenshots/CX-E05_no_coupon.png。

## 4 奖励设计

奖池由运营按站点配置。法国演示活动有两档模拟券，分别满 50 欧减 5 欧和满 80 欧减 10 欧，概率各 15%，初始名额为 30 和 15。两个奖档及有效期限在参与前展示。见 screenshots/CX-E02_E08_prizes.png。

## 5 结果反馈与情绪承接

中奖券显示面额、门槛和过期时间。没抽到券仍获得本轮的造型卡，并可保存、分享或查看新发现的单品。见 screenshots/CX-E04_award.png、screenshots/CX-E05_no_coupon.png。

## 6 回访与分享

有每日次数的活动按站点零点恢复机会。用户能分享自己的搭配；启用助力且符合资格时，受邀好友完成首次参与可给邀请人增加机会。见 screenshots/OPS-08_rules.png、src/backend/engine.py。

## 7 公平与透明

参与前可展开查看概率、剩余名额和活动规则；已得券记录与本轮结果分别显示。接口在同一事务更新库存和个人次数。见 screenshots/CX-E02_E08_prizes.png、screenshots/CX-E12_copy.png、src/backend/engine.py。

## 8 异常与边界状态

次数耗尽时显示 0 次，活动开始前或结束后会提示时间状态。手机宽度下可以进入玩家页。演示视频仍需展示断网恢复与防重复点击。见 screenshots/CX-E06_zero.png、screenshots/CX-E07_future.png、screenshots/CX-E07_ended.png、screenshots/CX-E11_mobile.png。
