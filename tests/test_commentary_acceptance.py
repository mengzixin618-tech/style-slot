import unittest
from unittest.mock import Mock

from ai_engine.commentary import OutfitCommentaryService


class CommentaryAcceptanceTest(unittest.TestCase):
    def test_every_consumer_facing_field_uses_the_same_safety_check(self):
        fields = {
            "outfit_title": "巷口街拍",
            "style_tag": "街头混搭",
            "commentary": "短夹克和宽裤形成轻快对比。",
            "roast": "外套抢头条，裤脚还在赶场。",
            "styling_tip": "配低帮鞋让线条更干净。",
            "share_caption": "看看今天的街头造型。",
        }
        items = [
            {"name_zh": "短夹克", "slot_type": "top", "color": "灰"},
            {"name_zh": "宽裤", "slot_type": "bottom", "color": "黑"},
            {"name_zh": "低帮鞋", "slot_type": "shoes", "color": "白"},
        ]
        client = Mock(is_configured=True)
        service = OutfitCommentaryService(client)
        client.chat_json.return_value = (fields, [])
        self.assertEqual(service.generate_from_items(items)["source"], "ai")
        for field in fields:
            for rejected in ("100%中奖", "按肤色评价这位玩家"):
                with self.subTest(field=field, rejected=rejected):
                    client.chat_json.return_value = ({**fields, field: rejected}, [])
                    result = service.generate_from_items(items)
                    self.assertEqual(result["source"], "preset")
                    self.assertFalse(result["rarity_affects_rewards"])
                    self.assertNotIn(rejected, result.get(field, ""))


if __name__ == "__main__":
    unittest.main()
