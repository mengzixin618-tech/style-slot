const rewardTypes = new Set(['coupon', 'product', 'points', 'free_shipping', 'gift']);
const monetaryTypes = new Set(['coupon', 'product']);
const currencyCode = /^[A-Z]{3}$/;
const probabilityLimit = 1 + 1e-12;
const validProbability = value => Number.isFinite(value) && value >= 0 && value <= 1;
const isRecord = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const validHours = hours => Number.isInteger(hours) && hours >= 1 && hours <= 8760;

function sameValue(before, after) {
  if (before === after) return true;
  if (Array.isArray(before) && Array.isArray(after)) {
    return before.length === after.length && before.every((value, index) => sameValue(value, after[index]));
  }
  if (!isRecord(before) || !isRecord(after)) return false;
  const keys = Object.keys(before);
  return keys.length === Object.keys(after).length &&
    keys.every(key => Object.hasOwn(after, key) && sameValue(before[key], after[key]));
}

const hasOffset = value => /(?:Z|[+-]\d{2}:?\d{2})$/i.test(value);
function readDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(value)) return NaN;
  const day = Date.parse(value.slice(0, 10) + 'T00:00:00Z');
  if (!Number.isFinite(day) || new Date(day).toISOString().slice(0, 10) !== value.slice(0, 10)) return NaN;
  return Date.parse(hasOffset(value) ? value : value + 'Z');
}

function checkCoupon(terms, path, config, report) {
  if (!isRecord(terms)) {
    report(path, '请补齐券条款。');
    return;
  }
  if (terms.kind !== 'fixed') report(path + '.kind', '当前活动支持固定金额券，请填写面额。');
  if (terms.simulated !== true) report(path + '.simulated', '请确认使用模拟权益。');
  if (typeof (terms.name ?? '') !== 'string' || (terms.name ?? '').length > 120) {
    report(path + '.name', '券名称应在 120 个字符以内。');
  }
  if (!['all', 'selected'].includes(terms.scope)) report(path + '.scope', '请选择券的使用范围。');

  const validity = terms.validity;
  if (validity?.mode === 'hours') {
    if (!validHours(validity.hours)) report(path + '.validity.hours', '请填写领取后有效小时数（1 至 8760 的整数）。');
  } else if (validity?.mode === 'fixed') {
    const stop = readDate(validity.at);
    const start = readDate(config.time_window?.start);
    if (!Number.isFinite(stop)) {
      report(path + '.validity.at', '请填写有效的当地截止日期与时间。');
    } else if (Number.isFinite(start) && hasOffset(validity.at) === hasOffset(config.time_window.start) && stop <= start) {
      report(path + '.validity.at', '券截止时间须晚于活动开始。');
    }
  } else {
    report(path + '.validity', '请选择券的有效期类型。');
  }
}

export function inspectPrizeConfig(config, details, {issuedByPrize, liveConfig, marketCurrency} = {}) {
  const issues = [];
  const report = (path, message) => issues.push({path, message});
  const tiers = config?.tiers;
  if (!Array.isArray(tiers) || tiers.length === 0) {
    report('tiers', '请保留至少一个奖品档位。');
    return {issues, probability: 0, noPrizeProbability: null, complete: false};
  }
  if(config?.gameplay_rules?.prize_system==='v1.1'){
    const rules=config.gameplay_rules;
    if(config.gameplay!=='style_slot'||config.limits?.per_user_draws!==2||config.limits?.per_user_wins!==2||config.limits?.reset_period!=='daily')
      report('limits','五档奖池须每天两次基础机会、两次中奖上限。');
    const inviteLimit=rules.invite_bonus?.max_bonus_draws_per_day;
    const inviteRule=rules.invite_required===1&&inviteLimit===3||rules.invite_required===3&&inviteLimit===2;
    if(rules.share_bonus_draws!==1||!inviteRule||rules.invite_bonus?.bonus_draws!==1||
      rules.invite_bonus?.carry_over!==true||rules.invite_bonus?.count_after!=='friend_first_pack_open')
      report('gameplay_rules','每天首次分享加一次，每位有效好友加一次，助力每天最多三次并结转。');
    const ids=['T1_PRODUCT','T2_GOLD','T3_SILVER','T4_FREESHIP','T5_POINTS'];
    const types=['product','coupon','coupon','free_shipping','points'];
    if(tiers.length!==5||tiers.some((tier,i)=>tier?.prize_id!==ids[i]||tier?.reward?.type!==types[i]))
      report('tiers','请保留五个标准奖档和对应类型。');
    for(const [i,tier] of tiers.entries()){
      const r=tier?.reward;
      if(!r)continue;
      if(!Number.isFinite(r.value)||r.value<=0||(r.type==='points'&&r.value!==100))
        report('tiers['+i+'].reward.value','请补齐站点面额，积分档固定为 100。');
      if(r.type==='coupon'&&!(r.min_spend>r.value))
        report('tiers['+i+'].reward.min_spend','当地最低消费必须高于优惠金额。');
    }
  }
  const extended = isRecord(details) && Object.keys(details).length > 0;
  const coupons = extended && isRecord(details.coupons) ? details.coupons : {};
  const expectedCurrency = marketCurrency || details?.currency;
  const current = Boolean(config.activity_id && config.activity_id === liveConfig?.activity_id);
  const liveTiers = current ? liveConfig.tiers ?? [] : [];
  const byId = new Map();
  const couponIds = new Set();
  let probability = 0;
  let knownProbability = true;

  for (const [index, tier] of tiers.entries()) {
    const path = `tiers[${index}]`;
    const label = `第 ${index + 1} 档`;
    const id = tier?.prize_id;
    if (typeof id !== 'string' || id.trim() === '' || byId.has(id)) {
      report(path + '.prize_id', `${label}的奖品编号必须非空且唯一。`);
    } else {
      byId.set(id, {tier, path});
    }
    if (!validProbability(tier?.probability)) {
      knownProbability = false;
      report(path + '.probability', `${label}请填写 0% 至 100% 的中奖概率。`);
    } else {
      probability += tier.probability;
    }
    if (!Number.isInteger(tier?.stock_total) || tier.stock_total < 0) {
      report(path + '.stock_total', `${label}请填写非负整数库存。`);
    }

    const reward = tier?.reward;
    if (!rewardTypes.has(reward?.type)) {
      report(path + '.reward.type', `${label}请选择有效的奖励类型。`);
      continue;
    }
    if (reward.type === 'free_shipping' || reward.type === 'gift') {
      if (reward.value !== 1) report(path + '.reward.value', `${label}免邮或实物奖品的数量须为 1。`);
    } else if (!Number.isFinite(reward.value) || reward.value < 0 ||
        (reward.type === 'coupon' && extended && reward.value === 0)) {
      report(path + '.reward.value', `${label}请填写有效的面额或数量。`);
    }
    if (monetaryTypes.has(reward.type)) {
      if (typeof reward.currency !== 'string' || !currencyCode.test(reward.currency)) {
        report(path + '.reward.currency', `${label}请填写三位大写币种代码。`);
      } else if (expectedCurrency && reward.currency !== expectedCurrency) {
        report(path + '.reward.currency', `${label}的币种须与站点币种 ${expectedCurrency} 一致。`);
      }
    }
    if (reward.type === 'coupon') {
      if ((extended || reward.min_spend != null) && (!Number.isFinite(reward.min_spend) || reward.min_spend < 0)) {
        report(path + '.reward.min_spend', `${label}请填写非负的用券门槛。`);
      }
      couponIds.add(id);
      if (extended) checkCoupon(Object.hasOwn(coupons, id) ? coupons[id] : null,
        'details.coupons.' + id, config, report);
    }
  }
  if (probability > probabilityLimit) report('tiers', '所有奖档的中奖概率合计不能超过 100%。');
  if (Object.keys(coupons).some(id => !couponIds.has(id))) report('details.coupons', '券条款须与奖池中的券编号一致。');
  for (const liveTier of liveTiers) {
    const id = liveTier.prize_id;
    const issued = issuedByPrize instanceof Map ? issuedByPrize.get(id) : issuedByPrize?.[id];
    if (!(issued > 0)) continue;
    const existing = byId.get(id);
    if (!existing) {
      report('tiers', `奖品 ${id} 已发放，不能从当前活动删除。`);
      continue;
    }
    if (existing.tier.stock_total != null && existing.tier.stock_total < issued) {
      report(existing.path + '.stock_total', `库存不能低于 ${id} 已发放的 ${issued} 份。`);
    }
    if (!sameValue(liveTier.reward, existing.tier.reward)) {
      report(existing.path + '.reward', `奖品 ${id} 已发放，不能更改当前活动中的权益。`);
    }
  }
  if(config?.gameplay_rules?.prize_system==='v1.1'&&probability<=probabilityLimit){
    for(const tier of tiers){
      if(validProbability(tier.probability)&&config.gameplay_rules.disabled_prizes?.includes(tier.prize_id))probability-=tier.probability;
    }
    probability=Math.max(0,probability);
  }
  return {issues, probability, noPrizeProbability: knownProbability && probability <= probabilityLimit ?
    Math.max(0, 1 - probability) : null, complete: issues.length === 0};
}

function snapshot(config, details) {
  return new Map((config?.tiers ?? []).map((tier, index) => {
    const {prize_id: id, reward = {}, i18n, stock_total, probability} = tier;
    const terms = details?.coupons?.[id] ?? null;
    return [id, {index: index + 1, type: reward.type, name: terms?.name || i18n?.[config.default_locale]?.name,
      value: reward.value, currency: reward.currency, minSpend: reward.min_spend,
      stock: stock_total, probability, terms, i18n}];
  }));
}

export function describePrizeChanges(before, after, beforeDetails, afterDetails) {
  const previous = snapshot(before, beforeDetails);
  const proposed = snapshot(after, afterDetails);
  const rows = [];
  for (const prizeId of new Set([...proposed.keys(), ...previous.keys()])) {
    const oldTier = previous.get(prizeId) ?? null;
    const newTier = proposed.get(prizeId) ?? null;
    if (!sameValue(oldTier, newTier)) rows.push({prizeId, before: oldTier, after: newTier});
  }
  const oldStatus = inspectPrizeConfig(before, beforeDetails);
  const newStatus = inspectPrizeConfig(after, afterDetails);
  return {changed: rows.length > 0, rows, beforeProbability: oldStatus.probability,
    afterProbability: newStatus.probability, beforeNoPrizeProbability: oldStatus.noPrizeProbability,
    afterNoPrizeProbability: newStatus.noPrizeProbability};
}

export function applySimulatedPrizeDefaults(config, details) {
  const next = structuredClone(config);
  const tiers = next.tiers;
  const eligible = new Set(tiers.filter(tier => details?.coupons?.[tier.prize_id]?.simulated === true));
  const missingRates = [...eligible].filter(tier => tier.probability == null).length;
  const current = tiers.reduce((sum, tier) => sum + (validProbability(tier.probability) ? tier.probability : 0), 0);
  const rate = missingRates ? Math.min(0.3 / tiers.length, Math.max(0, 1 - current) / missingRates) : 0;
  let filled = 0;
  for (const [index, tier] of tiers.entries()) {
    if (!eligible.has(tier)) continue;
    if (tier.probability == null) {
      tier.probability = rate;
      filled++;
    }
    if (tier.stock_total == null) {
      tier.stock_total = index === 0 ? 30 : 15;
      filled++;
    }
  }
  return {config: next, filled};
}

export function estimatePrizePool(config, draws = 1000) {
  const tiers = config?.tiers;
  const expectedFaceValue = {};
  let probability = 0;
  let complete = Array.isArray(tiers) && tiers.length > 0 && Number.isSafeInteger(draws) && draws >= 0;
  if (!complete) return {expectedWins: 0, expectedFaceValue, complete};
  for (const tier of tiers) {
    if (!validProbability(tier?.probability)) {
      complete = false;
      continue;
    }
    probability += tier.probability;
    const reward = tier.reward;
    if (!rewardTypes.has(reward?.type)) complete = false;
    if (!monetaryTypes.has(reward?.type)) continue;
    if (!currencyCode.test(reward.currency ?? '') || !Number.isFinite(reward.value) || reward.value < 0) {
      complete = false;
      continue;
    }
    expectedFaceValue[reward.currency] = (expectedFaceValue[reward.currency] || 0) + tier.probability * reward.value * draws;
  }
  return {expectedWins: probability * draws, expectedFaceValue, complete: complete && probability <= probabilityLimit};
}

const discountTiers = [
  {discount: 75, minSpend: 40, faceValue: 10, probability: 0.005, stock: 10},
  {discount: 80, minSpend: 25, faceValue: 5, probability: 0.03, stock: 60},
  {discount: 85, minSpend: 20, faceValue: 3, probability: 0.12, stock: 240},
  {discount: 90, minSpend: 10, faceValue: 1, probability: 0.2, stock: 400},
];
const discountPrizeId = (discount, index) => `T${index + 1}_COUPON_${discount}`;

export function hasDiscountPrizePool(config) {
  const tiers = config?.tiers;
  return Array.isArray(tiers) && tiers.length === discountTiers.length && discountTiers.every(({discount}, index) =>
    tiers.some(tier => tier?.prize_id === discountPrizeId(discount, index) && tier.reward?.type === 'coupon'));
}

export function createDiscountPrizePool({baseAmount, currency, draws = 1000, hours = null} = {}) {
  if (!Number.isFinite(baseAmount) || baseAmount <= 0) throw new Error('请提供大于 0 的本站本币消费基准 B。');
  if (typeof currency !== 'string' || !currencyCode.test(currency)) throw new Error('请选择可配置且已明确币种的具体市场。');
  if (!Number.isSafeInteger(draws) || draws <= 0) throw new Error('预计抽奖次数须为正整数。');
  if (hours != null && !validHours(hours)) throw new Error('领取后有效小时数须为 1 至 8760 的整数。');

  const digits = new Intl.NumberFormat('en', {style: 'currency', currency}).resolvedOptions().maximumFractionDigits;
  const scale = 10 ** digits;
  const minor = Math.round(baseAmount * scale);
  if (minor / scale !== baseAmount) throw new Error(`${currency} 的消费基准最多保留 ${digits} 位小数。`);
  if (!Number.isSafeInteger(minor * 40)) throw new Error('本币消费基准超出可用金额范围。');
  const amount = tenths => Math.round(minor * tenths / 10) / scale;
  if (amount(1) <= 0) throw new Error('消费基准过低，最低档券面额无法达到一个最小货币单位。');

  const tiers = discountTiers.map(({discount, minSpend, faceValue, probability, stock}, index) => ({
    prize_id: discountPrizeId(discount, index), probability, stock_total: stock,
    reward: {type: 'coupon', value: amount(faceValue), currency, min_spend: amount(minSpend)},
  }));
  const coupons = Object.fromEntries(tiers.map(({prize_id}) => [prize_id, {
    kind: 'fixed', name: '', scope: 'all', simulated: true, validity: {mode: 'hours', hours},
  }]));
  const {probability, noPrizeProbability} = inspectPrizeConfig({tiers});
  const forecast = estimatePrizePool({tiers}, draws);
  return {tiers, coupons, probability, noPrizeProbability, expectedWins: forecast.expectedWins,
    expectedFaceValue: forecast.expectedFaceValue[currency]};
}

const currencyNames = {
  '美元': 'USD', '美金': 'USD', '欧元': 'EUR', '英镑': 'GBP', '日元': 'JPY', '人民币': 'CNY',
  '新加坡元': 'SGD', '新加坡币': 'SGD', '新币': 'SGD', '澳元': 'AUD', '加元': 'CAD',
  '沙特里亚尔': 'SAR', '迪拉姆': 'AED', '墨西哥比索': 'MXN', '€': 'EUR', '£': 'GBP',
};
const currencyToken = `(?:${Object.keys(currencyNames).join('|')}|[a-z]{3}(?![a-z]))`;
const amountToken = '[+-]?(?:\\d+(?:[.,]\\d+)*|\\.\\d+)';
const basePattern = new RegExp(`(?:\\bB\\s*(?:[=:]|设为|为|是)|(?:本币|当地|本地|本站)?(?:消费|价格)?基准\\s*(?:金额)?\\s*(?:[=:]|设为|为|是)?)\\s*(${currencyToken})?\\s*[$¥]?\\s*(${amountToken})(?![\\d.eE%])\\s*(${currencyToken})?`, 'giu');
const drawsPattern = new RegExp(`(${amountToken})\\s*(?:次(?:有效)?抽奖|draws)`, 'iu');
const hoursPattern = new RegExp(`(?:领取后|领券后|有效期(?:为|[:=])?)\\s*(${amountToken})\\s*(?:小时|hours?)`, 'iu');
const fourTiers = /(?:四|(?<!\d)4)\s*(?:个\s*)?档|\b(?:four|4)[-\s]+tiers?\b/i;
const couponPool = /奖池|满减|固定金额券|折扣券|优惠券|coupon pool|discount pool/i;
const templatePhrase = /(?:按|使用|用|采用|生成|设置|做|改成|配置|套用)?\s*(?:一套\s*)?(?:四|4)\s*(?:个\s*)?档(?:式)?\s*(?:(?:固定金额|满减|折扣)(?:优惠券|奖池|券)?|优惠券|奖池|券)(?:模板|方案)?|\b(?:four|4)[-\s]+tiers?\s+(?:coupon|discount)\s+pool(?:\s+template)?/i;
const knownCurrencies = new Set(Intl.supportedValuesOf?.('currency') || Object.values(currencyNames));

function parseAmount(value) {
  if (!value || !/^[+-]?(?:(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?|\.\d+)$/.test(value)) return null;
  const amount = Number(value.replaceAll(',', ''));
  return Number.isFinite(amount) ? amount : null;
}

export function readDiscountPoolRequest(input) {
  const text = input.normalize('NFKC');
  if (!fourTiers.test(text.replace(/第\s*(?:四|4)\s*档/g, '')) || !couponPool.test(text)) return null;
  if (!/\bB\b|模板|方案|基准|template|preset/i.test(text)) return null;
  if (/^(?:请问|是否)|(?:是什么|有多少|怎么(?:算|用)|会不会|吗)[?。\s]*$|(?:不要|别|不必)\s*(?:使用|用|应用|生成|调整|改|设置)/.test(text)) return null;
  const bases = [...text.matchAll(basePattern)];
  const [, before, rawAmount, after] = bases.length === 1 ? bases[0] : [];
  const codes = [before, after].filter(Boolean).flatMap(value => {
    const code = currencyNames[value] || value.toUpperCase();
    return currencyCode.test(value) || knownCurrencies.has(code) ? [code] : [];
  });
  const baseAmount = new Set(codes).size > 1 ? null : parseAmount(rawAmount);
  const hours = text.match(hoursPattern);
  const draws = text.match(drawsPattern);
  const activityText = text.replace(basePattern, ' ').replace(hoursPattern, ' ').replace(drawsPattern, ' ')
    .replace(templatePhrase, ' ').split(/[、,；;。！!\n]+|\.\s+/).map(part =>
      part.trim().replace(/(站|市场)\s*(?:按|以|用|采用|使用)\s*(?:本站|当地|本地|本币)?\s*的?$/, '$1')).filter(part =>
      part && !/^(?:用|按|以|采用|设置|生成|请|的|模板|方案|有效|过期|本币|当地|本地|本站|消费|价格|基准|预计|B|\s)+$/i.test(part) &&
      !/^(?:其余|其他)(?:字段|配置)?(?:都)?(?:保持)?不变$/.test(part))
    .join('，');
  return {baseAmount, currency: codes[0] ?? null, hours: hours ? parseAmount(hours[1]) : null,
    draws: draws ? parseAmount(draws[1]) : null, activityText};
}

const tierOrdinals = '一二三四五六七八九十';
const stockIncrease = new RegExp(`^(?:请\\s*)?(?:把|给|对)?\\s*(?:(?<market>[a-z]{2,3}|[\\p{Script=Han}]{2,12})站的?\\s*)?(?:把|给|对)?\\s*(?:(?<head>头奖)|T(?<tier>\\d+)|第?(?<ordinal>[${tierOrdinals}]|\\d+)\\s*(?:档|等奖))\\s*(?:的?库存)?\\s*(?:再\\s*)?(?:追加|增加|加上|补充|补)\\s*(?<amount>${amountToken})\\s*(?:张|份|件)?(?:\\s*[,、]?\\s*(?:其余|其他)(?:字段|配置)?(?:都)?(?:保持)?不变)?[。!！\\s]*$`, 'iu');

export function readPrizeStockAdjustment(input) {
  const match = input.normalize('NFKC').trim().match(stockIncrease);
  if (!match) return null;
  const {market, head, tier, ordinal, amount} = match.groups;
  const rank = head ? 1 : tier ? Number(tier) : /^\d+$/.test(ordinal) ? Number(ordinal) : tierOrdinals.indexOf(ordinal) + 1;
  return {index: rank - 1, amount: parseAmount(amount), market: market ?? null};
}
