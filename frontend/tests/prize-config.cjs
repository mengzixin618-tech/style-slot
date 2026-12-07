const assert = require('node:assert/strict');
const test = require('node:test');

const prizeConfig = import('../prize-config.js');
const prizeIds = ['T1_COUPON_75', 'T2_COUPON_80', 'T3_COUPON_85', 'T4_COUPON_90'];

test('four fixed coupon tiers use the local baseline and leave an outfit-only outcome', async () => {
  const {createDiscountPrizePool, hasDiscountPrizePool, inspectPrizeConfig} = await prizeConfig;
  const usd = createDiscountPrizePool({baseAmount: 100, currency: 'USD', hours: 48});
  assert.deepEqual(usd.tiers.map(tier => tier.prize_id), prizeIds);
  assert.deepEqual(usd.tiers.map(tier => tier.reward), [
    {type: 'coupon', currency: 'USD', min_spend: 400, value: 100},
    {type: 'coupon', currency: 'USD', min_spend: 250, value: 50},
    {type: 'coupon', currency: 'USD', min_spend: 200, value: 30},
    {type: 'coupon', currency: 'USD', min_spend: 100, value: 10},
  ]);
  assert.deepEqual(usd.tiers.map(tier => tier.probability), [0.005, 0.03, 0.12, 0.2]);
  assert.deepEqual(usd.tiers.map(tier => tier.stock_total), [10, 60, 240, 400]);
  assert.equal(usd.probability, 0.355);
  assert.equal(usd.noPrizeProbability, 0.645);
  assert.equal(usd.expectedWins, 355);
  assert.equal(usd.expectedFaceValue, 7600);
  assert(hasDiscountPrizePool({tiers: usd.tiers}));
  assert(!hasDiscountPrizePool({tiers: [...usd.tiers.slice(1), usd.tiers[1]]}));
  assert.equal(inspectPrizeConfig({tiers: usd.tiers}, {currency: 'USD', coupons: usd.coupons}).complete, true);

  const gbp = createDiscountPrizePool({baseAmount: 80, currency: 'GBP'});
  assert.deepEqual(gbp.tiers.map(tier => tier.reward.value), [80, 40, 24, 8]);
  assert.equal(gbp.expectedFaceValue, 6080);
  assert.equal(gbp.coupons[prizeIds[0]].validity.hours, null);
  assert.equal(inspectPrizeConfig({tiers: gbp.tiers}, {currency: 'GBP', coupons: gbp.coupons}).issues.length, 4);
});

test('template rejects missing input and honors local minor units', async () => {
  const {createDiscountPrizePool} = await prizeConfig;
  assert.throws(() => createDiscountPrizePool({currency: 'USD'}), /本币消费基准/);
  assert.throws(() => createDiscountPrizePool({baseAmount: 100}), /具体市场/);
  assert.throws(() => createDiscountPrizePool({baseAmount: 100, currency: 'USD', hours: 0}), /有效小时数/);
  assert.throws(() => createDiscountPrizePool({baseAmount: 100, currency: 'USD', draws: 1.1}), /抽奖次数/);
  assert.throws(() => createDiscountPrizePool({baseAmount: 12.5, currency: 'JPY'}), /0 位小数/);
  assert.throws(() => createDiscountPrizePool({baseAmount: 4, currency: 'JPY'}), /最小货币单位/);
  const jpy = createDiscountPrizePool({baseAmount: 15, currency: 'JPY'});
  assert.deepEqual(jpy.tiers.map(tier => tier.reward.min_spend), [60, 38, 30, 15]);
  assert.deepEqual(jpy.tiers.map(tier => tier.reward.value), [15, 8, 5, 2]);
});

test('AI template input keeps mixed activity instructions and asks for the explicit local amount', async () => {
  const {readDiscountPoolRequest} = await prizeConfig;
  assert.deepEqual(readDiscountPoolRequest('按本站消费基准 B=100 生成四档满减奖池，领取后 24 小时有效'),
    {baseAmount: 100, currency: null, hours: 24, draws: null, activityText: ''});
  assert.deepEqual(readDiscountPoolRequest('生成英国站双12四档满减券，B=80 GBP，领取后 48 小时有效，每人每天两次'),
    {baseAmount: 80, currency: 'GBP', hours: 48, draws: null, activityText: '生成英国站双12，每人每天两次'});
  assert.deepEqual(readDiscountPoolRequest('给法国站生成四档满减奖池，B=100'),
    {baseAmount: 100, currency: null, hours: null, draws: null, activityText: '给法国站'});
  assert.equal(readDiscountPoolRequest('法国站按 B=100 生成四档满减券').activityText, '法国站');
  assert.deepEqual(readDiscountPoolRequest('采用本站四档满减奖池模板'),
    {baseAmount: null, currency: null, hours: null, draws: null, activityText: ''});
  assert.equal(readDiscountPoolRequest('四档满减奖池，基准 B＝１，０００ 美元').baseAmount, 1000);
  assert.equal(readDiscountPoolRequest('四档满减奖池，基准 B=1e2').baseAmount, null);
  assert.equal(readDiscountPoolRequest('四档满减奖池，基准 B=100 USD，基准 B=80 GBP').baseAmount, null);
  assert.equal(readDiscountPoolRequest('第四档优惠券的本地基准 B=100'), null);
  assert.equal(readDiscountPoolRequest('四档满减奖池模板是什么？'), null);
  assert.equal(readDiscountPoolRequest('不要使用四档满减奖池模板，B=100'), null);
});

test('AI inventory increase identifies the stated tier, local market and extra units', async () => {
  const {readPrizeStockAdjustment} = await prizeConfig;
  assert.deepEqual(readPrizeStockAdjustment('美国站头奖再追加20张'), {index: 0, amount: 20, market: '美国'});
  assert.deepEqual(readPrizeStockAdjustment('请给美国站的头奖再追加20张，其余保持不变'),
    {index: 0, amount: 20, market: '美国'});
  assert.deepEqual(readPrizeStockAdjustment('US站第2档库存增加1,000份'), {index: 1, amount: 1000, market: 'US'});
  assert.deepEqual(readPrizeStockAdjustment('T4的库存补充15件'), {index: 3, amount: 15, market: null});
  assert.equal(readPrizeStockAdjustment('第二档库存改成20张'), null);
  assert.equal(readPrizeStockAdjustment('第二档追加20张，第一档追加10张'), null);
});

test('draft validation locates invalid or missing prize terms and computes known probability', async () => {
  const {createDiscountPrizePool, inspectPrizeConfig} = await prizeConfig;
  const {tiers, coupons} = createDiscountPrizePool({baseAmount: 100, currency: 'USD'});
  tiers[0].stock_total = -1;
  tiers[0].probability = null;
  tiers[2].reward.currency = 'EUR';
  coupons[prizeIds[1]].validity = {mode: 'fixed', at: '2026-04-01T00:00:00+0000'};
  const config = {tiers, time_window: {start: '2026-05-01T00:00:00+00:00'}};
  const report = inspectPrizeConfig(config, {currency: 'USD', coupons});
  assert.equal(report.probability, 0.35);
  assert.equal(report.noPrizeProbability, null);
  assert.equal(report.complete, false);
  assert.deepEqual(report.issues.map(issue => issue.path), ['tiers[0].probability', 'tiers[0].stock_total',
    'details.coupons.T1_COUPON_75.validity.hours', 'details.coupons.T2_COUPON_80.validity.at',
    'tiers[2].reward.currency', 'details.coupons.T3_COUPON_85.validity.hours',
    'details.coupons.T4_COUPON_90.validity.hours']);
  tiers[0].probability = 0.9;
  assert.equal(inspectPrizeConfig(config).noPrizeProbability, null);
  assert(inspectPrizeConfig(config).issues.some(issue => issue.message.includes('100%')));
});

test('legacy terms remain optional and current-activity inventory protects issued prizes', async () => {
  const {inspectPrizeConfig} = await prizeConfig;
  const reward = {type: 'coupon', value: 10, currency: 'USD'};
  const liveConfig = {activity_id: 'live', tiers: [{prize_id: 'one', stock_total: 20, probability: 1, reward}]};
  assert.equal(inspectPrizeConfig(liveConfig).complete, true);
  assert.equal(inspectPrizeConfig(liveConfig, {}).complete, true);

  const draft = structuredClone(liveConfig);
  draft.tiers[0].reward.value = 11;
  draft.tiers[0].stock_total = 5;
  const issuedByPrize = new Map([['one', 10]]);
  assert.deepEqual(inspectPrizeConfig(draft, null, {liveConfig, issuedByPrize}).issues.map(issue => issue.path),
    ['tiers[0].stock_total', 'tiers[0].reward']);
  assert.equal(inspectPrizeConfig({...draft, activity_id: 'copy'}, null, {liveConfig, issuedByPrize}).complete, true);
});

test('presets fill simulated blanks conservatively and estimate configured monetary prizes by currency', async () => {
  const {applySimulatedPrizeDefaults, estimatePrizePool} = await prizeConfig;
  const reward = {type: 'coupon', value: 10, currency: 'USD'};
  const config = {tiers: [
    {prize_id: 'one', stock_total: 20, probability: 0.95, reward},
    {prize_id: 'two', stock_total: null, probability: null, reward: {...reward, currency: 'EUR'}},
  ]};
  const details = {coupons: {one: {simulated: true}, two: {simulated: true}}};
  const result = applySimulatedPrizeDefaults(config, details);
  assert.equal(result.filled, 2);
  assert.equal(result.config.tiers[1].stock_total, 15);
  assert.equal(result.config.tiers[0].probability, 0.95);
  assert.equal(result.config.tiers.reduce((sum, tier) => sum + tier.probability, 0), 1);
  assert.equal(config.tiers[1].probability, null);
  const forecast = estimatePrizePool(result.config);
  assert.equal(forecast.complete, true);
  assert.equal(forecast.expectedWins, 1000);
  assert.equal(forecast.expectedFaceValue.USD, 9500);
  assert(Math.abs(forecast.expectedFaceValue.EUR - 500) < 1e-10);
  assert.equal(estimatePrizePool(config).complete, false);
});

test('review lists changed prize IDs, before and after terms, additions and removals', async () => {
  const {createDiscountPrizePool, describePrizeChanges} = await prizeConfig;
  const {tiers, coupons} = createDiscountPrizePool({baseAmount: 100, currency: 'USD', hours: 48});
  const before = {tiers};
  const after = structuredClone(before);
  after.tiers[0].stock_total += 20;
  const review = describePrizeChanges(before, after, {coupons}, {coupons});
  assert(review.changed);
  assert.deepEqual(review.rows.map(({prizeId, before, after}) => [prizeId, before.stock, after.stock]),
    [['T1_COUPON_75', 10, 30]]);
  assert.equal(review.afterNoPrizeProbability, 0.645);
  assert.equal(describePrizeChanges(before, structuredClone(before), {coupons}, {coupons}).changed, false);
  after.tiers[3].prize_id = 'new';
  const modified = describePrizeChanges(before, after, {coupons}, {coupons}).rows;
  assert.equal(modified.find(row => row.prizeId === 'new').before, null);
  assert.equal(modified.find(row => row.prizeId === 'T4_COUPON_90').after, null);
});
