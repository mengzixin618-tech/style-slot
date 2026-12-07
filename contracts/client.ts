/** Shared client, API v1.0. Use a Vite /api proxy for same-origin integration. */
export type Slot = "top" | "bottom" | "dress" | "shoes" | "socks" | "acc";
export interface Item {
  item_id: string; slot_type: Slot; name_zh: string; name_en: string;
  sku: string; photo_key: string; color: string; tags: string[];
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
export interface ShareInvite { invite_id?: string|null; granted: number; remaining_chances: number }
export interface PackChances {
  base_remaining:number; share_remaining:number; invite_remaining:number; total_remaining:number; daily_max:number;
}
export interface InviteProgress {
  valid_friends:number; completed_groups:number; friends_to_next_reward:number; next_reward_after:number;
  bonus_draws_issued_today:number; bonus_draws_remaining_today:number; pending_bonus_draws:number;
}
export interface PackAward {
  play_id:string; prize_id:string; reward:Reward; region:string; simulated:true; issued_at:string;
  timezone:string; expires_at?:string; catalog_item_id?:string; product_name?:string; local_purchase_price?:number;
  currency?:string; original_price?:number|null; original_currency?:string|null; redemption_status?:"eligible"|"redeemed";
}
export interface VersionChange { path: string; before: unknown; after: unknown }
export interface ActivityVersion {
  version: number; created: string; source: string|null; approver: string|null;
  restored_from: number|null; changes: VersionChange[]|null;
}
export interface Play {
  activity_id: string; play_id: string; request_id: string; config_version: number;
  prize_id: string|null; remaining_chances: number; reward: Reward|null;
  photo_look: string; character_id?: number; outfit_items: Item[]; collection: Collection; created_at: string;
  chance_type?: "base"|"bonus"|"share"|"invite"; reward_award?:PackAward;
  outfit?:Partial<Record<Slot|"accessory",string>>&{main_item_id:string};
  draw?:{prize_id:string|null; is_win:boolean; reward:Reward|null};
  daily_wins_used?:number; daily_wins_remaining?:number; invite_bonus_granted?: number;
  commentary_data: { outfit_title: string; style_tag: string; rarity_label: "R"|"SR"|"SSR";
    commentary: string; roast?: string; styling_tip?: string; share_caption: string;
    source: "preset"|"ai"; label: string; rarity_affects_rewards: false };
}
export type PhotoItem = Item;
export type PhotoPlay = Play;
export interface GameState {
  activity_id: string; config_version: number; config: Config; status: "active"|"not_started"|"ended";
  remaining_chances: number; base_chances: number; bonus_chances: number; used_chances: number;
  base_used_chances: number; bonus_used_chances: number;
  chances?:PackChances; invite?:InviteProgress; wins?:{daily_limit:number; used:number; remaining:number};
  reward_awards?:PackAward[]; points_balance?:number;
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
    spin: (user_id:string, request_id:string, activity_id:string, invite_id?:string) =>
      request<Play>("/api/game/spin",{user_id,request_id,activity_id,invite_id}),
    spinPhoto: (user_id:string, request_id:string, activity_id:string, locale?:string,
      options?: {character_id: number; held_item_id?: string; invite_id?: string; expected_version?: number}) =>
      request<PhotoPlay>("/api/game/spin",{user_id,request_id,activity_id,locale,presentation:"ai-photo",...options}),
    recoverPhoto: (user_id:string, request_id:string, activity_id:string, locale?:string) =>
      request<PhotoPlay>("/api/game/play?"+query({user_id,request_id,activity_id,...(locale?{locale}:{})})),
    photoCommentary: (user_id:string, request_id:string, activity_id:string, locale?:string) =>
      request<PhotoPlay>("/api/game/commentary",{user_id,request_id,activity_id,locale}),
    recover: (user_id:string, request_id:string, activity_id:string) => request<Play>("/api/game/play?"+query({user_id,request_id,activity_id})),
    commentary: (user_id:string, request_id:string, activity_id:string) => request<Play>("/api/game/commentary",{user_id,request_id,activity_id}),
    share: (user_id:string, play_id:string, activity_id:string) =>
      request<ShareInvite>("/api/game/share",{user_id,play_id,activity_id}),
    shareStart: (user_id:string, play_id:string, activity_id:string) =>
      request<{share_token:string; share_url:string; expires_in:number}>("/api/game/share/start",{user_id,play_id,activity_id}),
    shareClaim: (share_token:string,request_id:string) =>
      request<PackChances&{success:boolean;bonus_draws_awarded:number}>("/api/game/share/claim",{share_token,request_id}),
    inviteLink: (user_id:string,activity_id:string) =>
      request<{invite_code:string;invite_url:string}>("/api/game/invite/link",{user_id,activity_id}),
    inviteAccept: (friend_user_id:string,invite_code:string,activity_id:string) =>
      request<{status:"pending_first_pack_open"|"completed"}>("/api/game/invite/accept",{friend_user_id,invite_code,activity_id}),
    inviteProgress: (user_id:string,activity_id:string) =>
      request<InviteProgress>("/api/game/invite/progress?"+query({user_id,activity_id})),
    redeemProduct: (user_id:string,activity_id:string,play_id:string) =>
      request<PackAward>("/api/game/rewards/redeem",{user_id,activity_id,play_id}),
    activity: (activity_id?:string) => request<{activity_id:string;version:number;config:Config;versions:ActivityVersion[]}>("/api/admin/activities"+(activity_id?"?"+query({activity_id}):""),undefined,true),
    publish: (config:Config, expected_version:number, in_progress=false) => request<{ok:true;version:number}>("/api/admin/activities/publish",{config,expected_version,in_progress},true),
    rollback: (activity_id:string,version:number,expected_version:number) => request<{ok:true;version:number}>("/api/admin/activities/rollback",{activity_id,version,expected_version},true),
    generate: (input_text:string) => request<Record<string,unknown>>("/api/admin/ai/generate",{input_text},true),
    modify: (input_text:string,base_config:Config,in_progress=false) => request<Record<string,unknown>>("/api/admin/ai/modify",{input_text,base_config,in_progress},true),
  };
}
