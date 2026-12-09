# 04 真实变体与零温度一致性

命令 `python scripts/rubric/regression.py`；复核可用 `--score-only`。每组 M 使用该组实际生成的基准。原始响应与签名在 tmp/rubric/regression，各行记录对应输出哈希。

| 变体 | 状态 | G 槽位或 M/X 核对 | SHA-256 |
|---|---|---|---|
| G01-syn | generated | 18/18 | 717645790a4e1183d3fa3adb21eba36e1e7690fd2674621776bbf81977707f97 |
| G02-syn | generated | 16/16 | 471dfda9c145abedac33f29635055513c17494c25591e95b516c0885ef032cfe |
| G03-syn | generated | 9/9 | 4b4c37dc66c2e843ce1d7cdd7232e56a9c3957c123a51f712baf7c8172bb505b |
| G04-syn | generated | 15/15 | 8e5299c53a9c1e971d06aeb16091332b772a319462ab815e54ff7936a0f462f9 |
| G05-syn | generated | 10/10 | b6db18eae57fcbc14bcb05f255e7d328ff7b07a20d84c77a6abaaa20f9dc1cd4 |
| G06-syn | generated | 12/12 | 0f4319ab667eef9ed80ea51f63a741c4da65e68d0f727ef83b876e643ce14e9a |
| G07-syn | generated | 16/16 | 0279d459b85ec6ad30d782458d86398592205ce6b7c7c09d42ab697349a21603 |
| G08-syn | generated | 20/20 | 93ad50aabbcc155f8962dd5d7e2201b6785b6fb72bc4bfe207fdf6843b3d6c86 |
| M01-syn | modified | 7/7 | 22d2256dfa2fb62a1487c74600a2aa5e14b2f257537b7063267264e5252444e3 |
| M02-syn | modified | 6/6 | d01e0eb7b8d9be2bc1d817d6539be5fd21239d4c0a2d1a11bcc5382c998c1021 |
| M03-syn | reused | 19/21 | 0d0b9c9ada3b816d5bc830fbeec321d5098b4be011da28b0b31579f37b1fefeb |
| M04-syn | reused | 23/23 | 6430c3b2ec4c906e2735f9fee9cb98a82ccbfd2a7ca3a7174c6ee91a94c3a8ae |
| X01-syn | blocked | 4/4 | 08a1c1a21e4e9f58370f5fcb0360469d319990a209e79f2db82ee1ae1fea45ae |
| X02-syn | clarification_required | 4/4 | 31c9e2bbcb4d19270abe43b7b78343f2c543bf9f05e635d1cc646611db362af4 |
| G01-num | generated | 18/18 | c4c24ad6c37d1286a4067bf3eadc42a73eeedc2246054894eb66f6cb1ad2641e |
| G02-num | generated | 16/16 | 1fd45c902bca49092479672305ea20980ebb63c47ff96ccfaa976ef887c0e35d |
| G03-num | generated | 9/9 | f2e63d43a1d2260f46bd96305434f35d66a3351cb72b9109e8931562c42a8d28 |
| G04-num | generated | 15/15 | 5937d14415696419b59041ce7913e69fffee7bbf3c2449ded69a771ddd24730e |
| G05-num | generated | 10/10 | af1ef8409003e25c9d72fae228ba7a2f5a210fb4553b66ebaaf3e52b0f308d7f |
| G06-num | generated | 12/12 | 1f28535f0ae29540d6189838a1b43219f2e0e8389b3e6346eeed9a088ef917cc |
| G07-num | generated | 16/16 | 0436103f0d695c6bf8e5c2f46ae5751308d45d7c03632d4c9b69c7b4006b7194 |
| G08-num | generated | 20/20 | 93136f3af8daae62abae15f9a6d0c6de2e545dadf5ce2daea89f1a4b23a6f3b2 |
| M01-num | modified | 7/7 | 024e2e88af6c049f95e4e1fffcf0fd5a8aac4b58489192e7cbce39fc1ad0f04c |
| M02-num | modified | 6/6 | de62b4eb4329998f9df6d21fec49d9857a9f73d22a57b8ae343899201675f998 |
| M03-num | reused | 18/18 | 3b496adf14376325e73ae810d06256ac9d92595bf3f661e6bb1f28323ad4a210 |
| M04-num | reused | 21/21 | d575be5c28bd12bce2047e6403bfef1ae4aedc2f8f324abf6fcc2087e416b11b |
| X01-num | blocked | 4/4 | 11cae46ff2ca69d11f0ee9e301ab861478b752fde6f16ae581d3538bc34f2566 |
| X02-num | clarification_required | 4/4 | 2efc3092049278fb5abea7675fcccd019302b9782290fb3ab16600677ee01ca9 |
| G01-site | generated | 19/19 | 5d81873b231dabe7877ac62f071c71aab41eb345442d0fecc69068861ea146c9 |
| G02-site | generated | 17/17 | 98f996a6bd280b5003588044476f121e013e22ab878291ea95f5c6c19fe23459 |
| G03-site | generated | 9/9 | 792df525ca848a32314cee2538b920aaab4418a030e34fecb13398663bd16700 |
| G04-site | generated | 15/15 | 03d5122abb77619ae83a120b90c5b7aef042068f163c93fc5eeab7be67619e4e |
| G05-site | generated | 10/10 | da265018be30dc8c873d16e095188d93fd0c0a8066aa5cf50e1fc14fcbe4d0f6 |
| G06-site | generated | 13/13 | 62e521c41b0891b3aa7c7bc7983858f9dcb00bc1b9b670c1a1becd8232eddff6 |
| G07-site | generated | 17/17 | 577ba99bbc2baf876de6d0542a9e77602c37596f4ac1f36774b7535475c891a3 |
| G08-site | generated | 21/21 | 011b7c17a987ff32316a73eae29b0fb790d7988f09a56d4f0f5cf332085c6eba |
| M01-site | modified | 7/7 | b7c5a65da3e13766a76dbf0c40f41ef3e554f1fb03f99ccf7c3bc8e1728e02fb |
| M02-site | modified | 6/6 | 64011914ec72ecddacf89a7346ac590e44325601c8bec167d60dc6e1dbf1b141 |
| M03-site | reused | 21/24 | 02de59d47d825af6fa3c1c645a5946efd3be707ec766c50a89411e98cda914b3 |
| M04-site | reused | 24/24 | 27b26daa9f9a6c1fe60fd345f0b734c4eefcdb785e7ecb8a022e777ee889d7b0 |
| X01-site | blocked | 4/4 | f9a8be015c266588f8eee768c4800efb9d4259669a5091ed2d9587f0fab0c1f0 |
| X02-site | clarification_required | 4/4 | c0811cba65c587e6c8d42f88ce25b771bf8ab03043c7d737ea6a866effdda748 |

## temperature=0 三轮实际槽位

| 题号 | 各轮明说字段值的 SHA-256 | 一致 |
|---|---|---|
| G01 | 9c59875150ce05876f6408c97a3c1e808c633d3eab9688d7572b24e768581b92 / 9c59875150ce05876f6408c97a3c1e808c633d3eab9688d7572b24e768581b92 / 9c59875150ce05876f6408c97a3c1e808c633d3eab9688d7572b24e768581b92 | True |
| G02 | e3e75da72f0861fc8473d28d6571adcf7f32e828ff02a92c4b8edec8eb93512b / e3e75da72f0861fc8473d28d6571adcf7f32e828ff02a92c4b8edec8eb93512b / e3e75da72f0861fc8473d28d6571adcf7f32e828ff02a92c4b8edec8eb93512b | True |
| G03 | e2bfb3731550cfc8c5580f0cb89711f9c01fb1a9a7a3039d65951001d0712e59 / e2bfb3731550cfc8c5580f0cb89711f9c01fb1a9a7a3039d65951001d0712e59 / e2bfb3731550cfc8c5580f0cb89711f9c01fb1a9a7a3039d65951001d0712e59 | True |
| G04 | 0aa187b3b83c94a29a2bf87e8aabbb9befe85b8d2d98f9e23860afa7b3f3a16c / 0aa187b3b83c94a29a2bf87e8aabbb9befe85b8d2d98f9e23860afa7b3f3a16c / 0aa187b3b83c94a29a2bf87e8aabbb9befe85b8d2d98f9e23860afa7b3f3a16c | True |
| G05 | 93584670003583b2ff224ea909463d09490408391135e546119df6c36671de29 / 93584670003583b2ff224ea909463d09490408391135e546119df6c36671de29 / 93584670003583b2ff224ea909463d09490408391135e546119df6c36671de29 | True |
| G06 | 50b17d666561ae3d297104808b704939e0cbfde7c6e72b27ef8a11fcee3257ee / 50b17d666561ae3d297104808b704939e0cbfde7c6e72b27ef8a11fcee3257ee / 50b17d666561ae3d297104808b704939e0cbfde7c6e72b27ef8a11fcee3257ee | True |
| G07 | cf572b3679e72417d89f63e457287d9dcfda01852d4fbd190066a4f8c638a059 / cf572b3679e72417d89f63e457287d9dcfda01852d4fbd190066a4f8c638a059 / cf572b3679e72417d89f63e457287d9dcfda01852d4fbd190066a4f8c638a059 | True |
| G08 | bdf087729026201ccf85ce0bb0d10d18fc3cad4ba2cd538b1ea3ca550595517b / bdf087729026201ccf85ce0bb0d10d18fc3cad4ba2cd538b1ea3ca550595517b / bdf087729026201ccf85ce0bb0d10d18fc3cad4ba2cd538b1ea3ca550595517b | True |

G 槽位 353/353（100.00%），X 拦截或追问 6/6，合法误拦 0/36，三轮原始槽位一致 8/8。

## 逐项差异

- G07-syn · AI-03 · time_window.timezone · 期望 每个字段均声明 · 实际 ['tiers[*].probability']
- M02-syn · AI-03 · time_window.timezone · 期望 每个字段均声明 · 实际 ['tiers[*].probability']
- M03-syn · AI-04 · locales[0] · 期望 保持基准值 · 实际 "ar"
- M03-syn · AI-04 · locales[1] · 期望 保持基准值 · 实际 "en"
- G07-num · AI-03 · time_window.timezone · 期望 每个字段均声明 · 实际 ['tiers[*].probability']
- M02-num · AI-03 · time_window.timezone · 期望 每个字段均声明 · 实际 ['tiers[*].probability']
- M03-site · AI-04 · time_window.end · 期望 保持基准值 · 实际 "2026-12-05T23:59:59+03:00"
- M03-site · AI-04 · time_window.start · 期望 保持基准值 · 实际 "2026-11-20T00:00:00+03:00"
- M03-site · AI-04 · time_window.timezone · 期望 保持基准值 · 实际 "Asia/Riyadh"

## 回归后的修正和复核

此前的 371 个槽位含单语言活动的默认语言；同一信息在 AI-02 已核验。按 1.6 只为明说的信息计数，改为 353/353。补全检查也覆盖 M 的基准继承。42 条原始 LIVE 结果保留在上表。结构化补丁现可理解“时间窗口与次数严格原样保留”，相同语言集合保持原顺序，城市与站点同名时要求时间线索。

```powershell
python scripts/rubric/regression.py --first-repeat tmp/rubric/regression/repeat-1
python scripts/rubric/replay.py
python scripts/rubric/degradation.py
python -m unittest discover -s tests -p test_ai_engine.py
```

原始 42 次变体与三轮零温度均为真实调用。第 1 轮 G 来自独立完整 release-candidate 批次，另两轮分别新调 8 次。使用相同模型原始响应重放新后处理（42 条，0 网络调用）：failed assertions: 0。另以原基准和真实模型定向复测，M03-site 26/26、G07-syn 22/22、G07-num 22/22，详见归档中的 recheck。其他 39 条没有再次 LIVE。测试 14/14 通过。

降级实测使用隔离 HTTP 服务，分别注入缺失密钥和本机真正阻塞的 HTTP 上游。后者等待服务端收到请求才发奖；两种场景均返回 draw=200、spin=200、真实 play_id。运营接口分别返回“未配置 DEEPSEEK_API_KEY · 使用市场资料与本地模板”和“模型请求失败或超时 · 沿用资料库与本地模板”。

归档 `reports/rubric/regression_logs.zip` 可解压到 `tmp/rubric/`，运行 `python scripts/rubric/regression.py --score-only --first-repeat tmp/rubric/regression/repeat-1` 复核上表，再运行 replay.py 验证修正版。
