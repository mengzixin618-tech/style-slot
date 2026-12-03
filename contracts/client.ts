/** Shared client, API v1.0. Use a Vite /api proxy for same-origin integration. */
export type Slot = "top" | "bottom" | "shoes";
export interface Item {
  item_id: string; slot_type: Slot; name_zh: string; name_en: string;
  price_usd: number; currency: "USD"; color: string; tags: string[]; layer_svg: null;
}
export interface Reward { type: "coupon"|"product"|"points"|"gift"|"free_shipping"; value: number; currency?: string; min_spend?: number }
export interface Tier { prize_id: string; probability: number; stock_total: number; reward: Reward }
export interface Config {
  schema_version: string; activity_id: string; source_prompt?: string; gameplay: string;
  region: string; locales: string[]; default_locale: string;
  time_window: { start: string; end: string; timezone: string };
  limits: { per_user_draws: number; per_user_wins: number|null; reset_period: "daily"|"none" };
  tiers: Tier[]; gameplay_rules?: Record<string, unknown>; [key: string]: unknown;
}
export interface Collection { unlocked_badge_ids: number[]; play_count: number }
export interface Play {
  activity_id: string; play_id: string; request_id: string; config_version: number;
  prize_id: string|null; remaining_chances: number; reward: Reward|null;
  outfit_items: Item[]; collection: Collection; created_at: string;
  commentary_data: { outfit_title: string; style_tag: string; rarity_label: "R"|"SR"|"SSR";
    commentary: string; share_caption: string; source: "preset"|"ai"; label: string; rarity_affects_rewards: false };
}
export interface PhotoItem extends Pick<Item, "item_id"|"name_zh"|"name_en"|"color"|"tags"> {
  slot_type: Slot|"dress"|"socks"|"acc"; photo_key: string; sku: string;
}
export interface PhotoPlay extends Omit<Play, "outfit_items"> {
  photo_look: string; outfit_items: PhotoItem[];
}
export interface GameState {
  activity_id: string; config_version: number; config: Config; status: "active"|"not_started"|"ended";
  remaining_chances: number; base_chances: number; bonus_chances: number; used_chances: number;
  collection: Collection; tiers: (Tier & { issued: number; stock_remaining: number })[];
}
export class APIError extends Error {
  constructor(public status: number, public body: {error:string; message?:string}) { super(body.message ?? body.error); }
}
export function createClient(baseURL = "", adminToken?: string) {
  async function request<T>(path: string, body?: unknown, admin = false): Promise<T> {
    const response = await fetch(baseURL + path, {
      method: body === undefined ? "GET" : "POST",
      headers: { ...(body === undefined ? {} : {"Content-Type":"application/json"}),
        ...(admin && adminToken ? {"X-Admin-Token":adminToken} : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const data = await response.json();
    if (!response.ok) throw new APIError(response.status, data);
    return data as T;
  }
  const query = (params: Record<string,string>) => new URLSearchParams(params).toString();
  return {
    state: (user_id:string, activity_id?:string) => request<GameState>("/api/game/state?"+query({user_id,...(activity_id?{activity_id}:{})})),
    spin: (user_id:string, request_id:string, activity_id:string) => request<Play>("/api/game/spin",{user_id,request_id,activity_id}),
    spinPhoto: (user_id:string, request_id:string, activity_id:string, locale?:string) =>
      request<PhotoPlay>("/api/game/spin",{user_id,request_id,activity_id,locale,presentation:"ai-photo"}),
    recoverPhoto: (user_id:string, request_id:string, activity_id:string, locale?:string) =>
      request<PhotoPlay>("/api/game/play?"+query({user_id,request_id,activity_id,...(locale?{locale}:{})})),
    photoCommentary: (user_id:string, request_id:string, activity_id:string, locale?:string) =>
      request<PhotoPlay>("/api/game/commentary",{user_id,request_id,activity_id,locale}),
    recover: (user_id:string, request_id:string, activity_id:string) => request<Play>("/api/game/play?"+query({user_id,request_id,activity_id})),
    commentary: (user_id:string, request_id:string, activity_id:string) => request<Play>("/api/game/commentary",{user_id,request_id,activity_id}),
    share: (user_id:string, play_id:string, activity_id:string) => request<{granted:number;remaining_chances:number}>("/api/game/share",{user_id,play_id,activity_id}),
    activity: (activity_id?:string) => request<{activity_id:string;version:number;config:Config;versions:{version:number;created:string}[]}>("/api/admin/activities"+(activity_id?"?"+query({activity_id}):""),undefined,true),
    publish: (config:Config, expected_version:number, in_progress=false) => request<{ok:true;version:number}>("/api/admin/activities/publish",{config,expected_version,in_progress},true),
    rollback: (activity_id:string,version:number,expected_version:number) => request<{ok:true;version:number}>("/api/admin/activities/rollback",{activity_id,version,expected_version},true),
    generate: (input_text:string) => request<Record<string,unknown>>("/api/admin/ai/generate",{input_text},true),
    modify: (input_text:string,base_config:Config,in_progress=false) => request<Record<string,unknown>>("/api/admin/ai/modify",{input_text,base_config,in_progress},true),
  };
}
