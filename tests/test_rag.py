import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from ai_engine import rag
from ai_engine.market_knowledge import study


PRD = 'Style_Slot_奖池系统_PRD_V1.1_开发执行版.docx'


class RagTest(unittest.TestCase):
    def test_prd_sections_and_table_values(self):
        for question, section, excerpts in (
            ('每天最多中奖几次', '§2.4', ('每天最多获得2次',)),
            ('总开包上限是多少', '§2.1', ('每日总上限 | 基础＋分享＋助力 | 5',)),
            ('1元购 local 策略是什么', '§3.2', ('当地货币指定价格', '商品ID')),
            ('有效好友助力规则是什么', '§2.3', ('每累计3个有效好友', '每天最多发放2次')),
            ('美国站T2金券面额和门槛是多少', '§3.3', ('优惠金额 | $50', '最低消费 | $199')),
            ('库存耗尽会顺延吗', '§9.3', ('返回未中奖', '不得自动把该档概率转给其他奖品')),
        ):
            with self.subTest(question=question):
                result = rag.retrieve(question, 'US')
                self.assertEqual(result['rag_coverage'], 'grounded')
                hit = result['rag_hits'][0]
                self.assertTrue(hit['section'].startswith(section), hit['source'])
                self.assertEqual(hit['doc_title'], PRD)
                self.assertEqual(hit['source'], f'{PRD} · {hit["section"]}')
                for excerpt in excerpts:
                    self.assertIn(excerpt, hit['text'])

    def test_market_research_and_source_coverage(self):
        for region, query, text, citation in (
            ('MX', '墨西哥站有哪些本地节日活动', 'Buen Fin', '市场研究 第2节 · 表3'),
            ('AU', '澳大利亚 EOFY 夏日购物季', 'EOFY', '市场研究 第2节 · 表3'),
            ('FR', '法国 Soldes 有什么要求', 'Soldes', '市场研究 第3节 · 表4'),
        ):
            with self.subTest(region=region):
                result = rag.retrieve(query, region)
                self.assertEqual(result['rag_coverage'], 'grounded')
                passages = [row for row in result['rag_hits'] if row['type'] in ('commercial','culture')]
                self.assertTrue(any(text.casefold() in row['text'].casefold() and citation in row['source'] and row['url']
                                    and row['market'] == region for row in passages))
        rows = list(rag._market_entries())
        self.assertEqual(len({row['market'] for row in rows if row['type']=='commercial'}), 32)
        references = {row['id'].split(':')[-1] for row in rows if row['url']}
        self.assertTrue({ref for ref in study()['sources'] if ref.startswith(('E','H','L'))} <= references)

    def test_missing_data(self):
        for market, question, coverage, notice in (
            ('FR', '挪威站有哪些本地节日活动', 'missing', '官方商业日历'),
            ('BR', '巴西站金券面额和门槛是多少', 'partial_needs_supplement', '本币奖品价格表'),
            ('KR', '2027年韩国 K-Sale Festa 具体哪天开始', 'partial_needs_supplement', '主办方或主管部门公告'),
            ('IT', '2027年意大利 Saldi 哪天开始', 'partial_needs_supplement', '公告'),
            ('US', '月球采矿激光波长', 'missing', '未找到'),
        ):
            with self.subTest(market=market):
                result = rag.retrieve(question, market)
                self.assertEqual(result['rag_coverage'], coverage)
                self.assertIn(notice, result['missing_notice'])

    def test_scan_local_documents_and_search(self):
        self.assertIn(PRD, rag.documents())
        hits = rag.search_entries('FR', kind='product', query='每日中奖次数')
        self.assertEqual(hits[0]['doc_title'], PRD)
        self.assertIn('§2.4', hits[0]['section'])
        with tempfile.TemporaryDirectory() as directory:
            with patch.object(rag, 'KNOWLEDGE_DIR', Path(directory)):
                (Path(directory) / 'ops.md').write_text('# 发货\n资料暗号是海盐暴风雪。', encoding='utf-8')
                (Path(directory) / 'ops.txt').write_text('1. 人工物流\n临时凭证为蓝色银河。', encoding='utf-8')
                self.assertEqual(rag.retrieve('海盐暴风雪')['rag_hits'][0]['section'], '发货')
                self.assertEqual(rag.retrieve('蓝色银河')['rag_hits'][0]['doc_title'], 'ops.txt')


if __name__ == '__main__':
    unittest.main()
