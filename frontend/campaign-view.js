import {title} from './client.js';
import {isRtl,pickLocalized,t} from './i18n.js';

// Shared by the published game and the operator's draft preview.
export function paintCampaign(cfg, nodes, remaining, locale){
  const loc=locale||cfg.default_locale||'zh';
  const copy=pickLocalized(cfg.copy,loc,cfg.default_locale)||{};
  nodes.title.textContent=title(cfg,loc);
  nodes.subtitle.textContent=copy.subtitle||t(loc,'defaultSubtitle');
  nodes.cta.textContent='✳ '+(copy.cta||t(loc,'defaultCta'));
  nodes.remaining.textContent=remaining;
  const color=cfg.theme?.primary;
  nodes.stage.style.backgroundColor=/^#[0-9a-f]{6}$/i.test(color||'')?color+'70':'';
  if(nodes.container)nodes.container.dir=isRtl(loc)?'rtl':'ltr';
}