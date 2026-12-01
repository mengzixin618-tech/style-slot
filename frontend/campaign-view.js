import {title} from './client.js';

// Shared by the published game and the operator's draft preview.
export function paintCampaign(cfg, nodes, remaining){
  const copy=cfg.copy?.[cfg.default_locale]||{};
  nodes.title.textContent=title(cfg);
  nodes.subtitle.textContent=copy.subtitle||'摇出上衣、下装和鞋履，收藏造型并参与活动抽奖。';
  nodes.cta.textContent='✳ '+(copy.cta||'摇出我的穿搭');
  nodes.remaining.textContent=remaining;
  const color=cfg.theme?.primary;
  nodes.stage.style.backgroundColor=/^#[0-9a-f]{6}$/i.test(color||'')?color+'70':'';
}