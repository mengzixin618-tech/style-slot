import copy
import inspect
import json
import random
import sqlite3
import threading
import uuid
from contextlib import contextmanager
from datetime import datetime, timezone
from zoneinfo import ZoneInfo

from .merchandise import Merchandise
from .pack_ledger import PackLedger
from .prize_pool import five_tier, issuance, upgrade_invite_rules, validate_pool
from .config import validate, diff
from .catalog import commentary, locale_bucket
from .coupons import normalize_schedule, validate_details, expired, award_for


class APIError(Exception):
    def __init__(self, status, error, **extra):
        self.status, self.body = status, dict(error=error, **extra)


def user_id(value):
    if not isinstance(value, str) or not 1 <= len(value) <= 128:
        raise APIError(400, 'invalid_user_id')
    return value


class Engine:
    """One process, concurrent threads. Every mutation uses the same lock and SQL transaction."""
    def __init__(self, db_path, config, catalog, clock=None):
        self.lock = threading.RLock()
        self.db = sqlite3.connect(str(db_path), check_same_thread=False, isolation_level=None)
        self.db.row_factory = sqlite3.Row
        self.db.execute('PRAGMA journal_mode=WAL')
        self.db.execute('PRAGMA synchronous=NORMAL')
        self.db.executescript('''
        CREATE TABLE IF NOT EXISTS activities(id TEXT PRIMARY KEY, config TEXT, version INTEGER, total INTEGER DEFAULT 0);
        CREATE TABLE IF NOT EXISTS meta(key TEXT PRIMARY KEY, value TEXT);
        CREATE TABLE IF NOT EXISTS stock(activity TEXT, prize TEXT, issued INTEGER DEFAULT 0, PRIMARY KEY(activity,prize));
        CREATE TABLE IF NOT EXISTS users(activity TEXT, uid TEXT, plays INTEGER DEFAULT 0, badges TEXT DEFAULT '[]', PRIMARY KEY(activity,uid));
        CREATE TABLE IF NOT EXISTS counters(activity TEXT, uid TEXT, period TEXT, draws INTEGER DEFAULT 0, wins INTEGER DEFAULT 0,
            bonus INTEGER DEFAULT 0, shared INTEGER DEFAULT 0, bonus_used INTEGER DEFAULT 0, PRIMARY KEY(activity,uid,period));
        CREATE TABLE IF NOT EXISTS versions(activity TEXT, version INTEGER, config TEXT, created TEXT, PRIMARY KEY(activity,version));
        CREATE TABLE IF NOT EXISTS version_audit(activity TEXT, version INTEGER, source TEXT, approver TEXT, changes TEXT, restored_from INTEGER,
            PRIMARY KEY(activity,version));
        CREATE TABLE IF NOT EXISTS campaign_details(activity TEXT, version INTEGER, details TEXT, PRIMARY KEY(activity,version));
        CREATE TABLE IF NOT EXISTS plays(activity TEXT, uid TEXT, request TEXT, play_id TEXT UNIQUE, result TEXT,
            PRIMARY KEY(activity,uid,request));
        CREATE TABLE IF NOT EXISTS share_invites(id TEXT PRIMARY KEY, activity TEXT NOT NULL, owner TEXT NOT NULL,
            period TEXT NOT NULL, play_id TEXT NOT NULL, created TEXT NOT NULL, UNIQUE(activity, owner, play_id));
        CREATE TABLE IF NOT EXISTS share_grants(activity TEXT NOT NULL, friend TEXT NOT NULL, owner TEXT NOT NULL,
            period TEXT NOT NULL, invite_id TEXT NOT NULL, play_id TEXT NOT NULL, bonus INTEGER NOT NULL, created TEXT NOT NULL,
            PRIMARY KEY(activity,friend), UNIQUE(activity,owner,period));
        ''')
        self.pack = PackLedger(self.db)
        self.merchandise = Merchandise()
        self.catalog, self.clock = catalog, clock or (lambda: datetime.now(timezone.utc))
        self.rng = random.SystemRandom()
        with self.transaction():
            self.pack.upgrade_invites()
            columns = {row['name'] for row in self.db.execute('PRAGMA table_info(counters)')}
            if 'bonus_used' not in columns:
                self.db.execute('ALTER TABLE counters ADD COLUMN bonus_used INTEGER DEFAULT 0')
                # Older draws only recorded the combined count. Preserve the former available quota on upgrade.
                self.db.execute("""
                    UPDATE counters SET bonus_used=MIN(bonus, MAX(0, draws-COALESCE(
                        (SELECT json_extract(config,'$.limits.per_user_draws')
                         FROM activities WHERE activities.id=counters.activity), draws
                    ))) WHERE bonus>0
                """)
            current = self.db.execute("SELECT value FROM meta WHERE key='active'").fetchone()
            # Move untouched demo installations to the new activity. Historical links retain their ledger.
            legacy_demo = (current and current[0] == 'us_bf_style_slot_2026' and five_tier(config)
                           and config['activity_id'] == 'us_style_slot_v11'
                           and self.active()[0]['version'] == 1
                           and not self.db.execute('SELECT 1 FROM activities WHERE id=?', (config['activity_id'],)).fetchone())
            if not current or legacy_demo:
                self._publish(self.validate_draft(config), None, None, False, False, 'initial', None)

    @contextmanager
    def transaction(self):
        with self.lock:
            self.db.execute('BEGIN IMMEDIATE')
            try:
                yield
                self.db.execute('COMMIT')
            except BaseException:
                if self.db.in_transaction:
                    self.db.execute('ROLLBACK')
                raise

    def active(self, activity_id=None):
        if activity_id is not None and (not isinstance(activity_id, str) or not activity_id.strip()):
            raise APIError(400, 'invalid_activity_id')
        if activity_id is None:
            activity_id = self.db.execute("SELECT value FROM meta WHERE key='active'").fetchone()[0]
        row = self.db.execute('SELECT * FROM activities WHERE id=?', (activity_id,)).fetchone()
        if row is None:
            raise APIError(404, 'activity_not_found')
        return row, upgrade_invite_rules(self.merchandise.read_config(json.loads(row['config'])))

    def period(self, config, now=None):
        return (now or self.clock()).astimezone(ZoneInfo(config['time_window']['timezone'])).date().isoformat() if config['limits']['reset_period'] == 'daily' else 'all'

    def validate_draft(self, raw, *, allow_legacy_timezone=False):
        cfg = validate(raw, full=True, allow_legacy_timezone=allow_legacy_timezone)
        self.merchandise.validate(cfg)
        if five_tier(cfg):
            validate_pool(upgrade_invite_rules(cfg))
        return cfg

    def details(self, activity_id, version):
        record=self.db.execute('SELECT details FROM campaign_details WHERE activity=? AND version=?',
                               (activity_id,version)).fetchone()
        return json.loads(record[0]) if record else {}

    def validate_campaign(self, raw, details):
        cfg=self.validate_draft(normalize_schedule(raw))
        return cfg, validate_details(details,cfg)

    def publish(self, raw, expected_version=None, in_progress=False, reset=False, details=None, *, source=None, approver=None):
        if expected_version is not None and (type(expected_version) is not int or expected_version < 0):
            raise APIError(400, 'invalid_expected_version')
        if type(in_progress) is not bool:
            raise APIError(400, 'invalid_in_progress')
        if details:
            c,details=self.validate_campaign(raw,details)
        else:
            c = validate(raw) if reset else self.validate_draft(raw)
        if reset:
            c['limits']['reset_period'] = 'none'
            c['gameplay_rules'] = {}  # minimum checker config never grants extra chances
        with self.transaction():
            return self._publish(c, details, expected_version, in_progress, reset, source or ('reset' if reset else 'publish'), approver)

    def _publish(self, config, details, expected_version, in_progress, reset, source, approver, restored_from=None):
        aid = config['activity_id']
        old = self.db.execute('SELECT * FROM activities WHERE id=?', (aid,)).fetchone()
        if reset:
            for table in ('stock', 'users', 'counters', 'versions', 'plays',
                          'campaign_details', 'version_audit', 'share_invites', 'share_grants', *self.pack.tables):
                self.db.execute(f'DELETE FROM {table} WHERE activity=?', (aid,))
            self.db.execute('DELETE FROM activities WHERE id=?', (aid,))
            old = None
        if old and expected_version is None:
            raise APIError(409, 'expected_version_required', current_version=old['version'])
        if expected_version is not None and expected_version != (old['version'] if old else 0):
            raise APIError(409, 'version_conflict')
        if in_progress and old is None:
            raise APIError(409, 'activity_not_found_for_update')
        previous = json.loads(old['config']) if old else {}
        previous_details = self.details(aid,old['version']) if old else {}
        if five_tier(config) and not old and details is None:
            details = dict(currency=config['tiers'][0]['reward']['currency'], event_id=None, node_confirmed=True,
                           audience='all', coupons={t['prize_id']: dict(kind='fixed', name='', scope='all', simulated=True,
                           validity=dict(mode='hours', hours=168)) for t in config['tiers'] if t['reward']['type']=='coupon'})
        if old and details is None and previous_details:
            details = validate_details(previous_details,config)
        if old and five_tier(previous) != five_tier(config):
            raise APIError(409, 'unsafe_hot_update', field='prize_system', message='切换奖池规则请使用新的活动编号。')
        if old:
            # These changes could reset caps or reinterpret already issued rewards.
            for path, a, b in [('reset_period', previous['limits']['reset_period'], config['limits']['reset_period']),
                               ('timezone', previous['time_window'].get('timezone'), config['time_window'].get('timezone')),
                               ('region', previous.get('region'), config.get('region'))]:
                if a != b:
                    raise APIError(409, 'unsafe_hot_update', field=path, message='请用新的 activity_id 跨站复用')
            new = {tier['prize_id']: tier for tier in config['tiers']}
            issued = dict(self.db.execute('SELECT prize,issued FROM stock WHERE activity=?', (aid,)))
            for tier in previous['tiers']:
                pid = tier['prize_id']
                next_tier = new.get(pid)
                if issued.get(pid, 0) and (
                        next_tier is None or next_tier['stock_total'] < issued[pid] or tier.get('reward') != next_tier.get('reward')):
                    raise APIError(409, 'unsafe_inventory_update', prize_id=pid)
        version = old['version'] + 1 if old else 1
        raw_json = json.dumps(config, ensure_ascii=False)
        changes = diff(previous, config) + diff(previous_details, details or {}, 'details')
        self.db.execute('INSERT INTO activities(id,config,version) VALUES(?,?,?) ON CONFLICT(id) DO UPDATE SET config=excluded.config,version=excluded.version', (aid, raw_json, version))
        for tier in config['tiers']:
            self.db.execute('INSERT OR IGNORE INTO stock(activity,prize) VALUES(?,?)', (aid, tier['prize_id']))
        self.db.execute('INSERT INTO versions VALUES(?,?,?,?)', (aid, version, raw_json, self.clock().isoformat()))
        self.db.execute('INSERT INTO version_audit VALUES(?,?,?,?,?,?)',
                        (aid, version, source, approver, json.dumps(changes, ensure_ascii=False), restored_from))
        if details:
            self.db.execute('INSERT INTO campaign_details VALUES(?,?,?)',
                            (aid,version,json.dumps(details,ensure_ascii=False)))
        self.db.execute("INSERT OR REPLACE INTO meta VALUES('active',?)", (aid,))
        return {'ok': True, 'activity_id': aid, 'version': version, 'changes': changes}

    def rollback(self, aid, version, expected_version, *, approver=None):
        if type(expected_version) is not int or expected_version < 0:
            raise APIError(400, 'invalid_expected_version')
        if type(version) is not int or version < 1:
            raise APIError(400, 'invalid_version')
        with self.transaction():
            row = self.db.execute('SELECT config FROM versions WHERE activity=? AND version=?', (aid, version)).fetchone()
            if not row:
                raise APIError(404, 'version_not_found')
            # Rollback restores config only; issued prizes and user history cannot be undone.
            config = self.merchandise.read_config(json.loads(row[0]))
            details = self.details(aid, version)
            if details:
                config, details = self.validate_campaign(config, details)
            else:
                config = self.validate_draft(config, allow_legacy_timezone=True)
            return self._publish(config, details, expected_version, True, False, 'rollback', approver, version)

    def stats(self, aid=None):
        with self.lock:
            row, c = self.active(aid)
            issued = dict(self.db.execute('SELECT prize,issued FROM stock WHERE activity=?', (row['id'],)))
            return {'activity_id': row['id'], 'tiers': [dict(prize_id=t['prize_id'], stock_total=t['stock_total'], issued=issued[t['prize_id']]) for t in c['tiers']],
                    'total_draws': row['total'], 'unique_users': self.db.execute('SELECT COUNT(*) FROM users WHERE activity=?', (row['id'],)).fetchone()[0]}

    def _counter(self, aid, uid, period):
        r = self.db.execute('SELECT * FROM counters WHERE activity=? AND uid=? AND period=?', (aid, uid, period)).fetchone()
        return dict(r) if r else dict(draws=0, wins=0, bonus=0, shared=0, bonus_used=0)

    @staticmethod
    def _chances_left(config, counter):
        base_used = counter['draws'] - counter['bonus_used']
        return (max(0, config['limits']['per_user_draws'] - base_used),
                max(0, counter['bonus'] - counter['bonus_used']))

    def _sample_tier(self, config, details, now, modern):
        sample = self.rng.random()
        cumulative = 0.0
        for tier in config['tiers']:
            cumulative += tier['probability']
            if sample < cumulative:
                prize_id = tier['prize_id']
                if modern and prize_id in config['gameplay_rules'].get('disabled_prizes', []):
                    return None
                if expired(details.get('coupons', {}).get(prize_id), now):
                    return None
                return tier
        return None

    def preview_prize(self, aid, expected_version):
        with self.lock:
            row, config = self.active(aid)
            if not five_tier(config):
                raise APIError(409, 'five_tier_activity_required')
            if row['version'] != expected_version:
                raise APIError(409, 'version_conflict', current_version=row['version'])
            tier = self._sample_tier(config, self.details(row['id'], row['version']), self.clock(), True)
            if tier:
                stock = self.db.execute('SELECT issued FROM stock WHERE activity=? AND prize=?',
                                        (row['id'], tier['prize_id'])).fetchone()
                if stock and stock['issued'] < tier['stock_total']:
                    return {'prize_id': tier['prize_id']}
            return {'prize_id': None}

    def draw(self, uid, request_id=None, spin=False, aid=None, locale=None, presentation=None,
             character_id=None, held_item_id=None, expected_version=None, invite_id=None):
        user_id(uid)
        if spin and (not isinstance(request_id, str) or not 1 <= len(request_id) <= 128):
            raise APIError(400, 'request_id_required')
        if spin and expected_version is not None and (type(expected_version) is not int or expected_version < 1):
            raise APIError(400, 'invalid_expected_version')
        with self.transaction():
            row, c = self.active(aid)
            aid = row['id']
            if spin:
                saved = self.db.execute('SELECT result FROM plays WHERE activity=? AND uid=? AND request=?', (aid, uid, request_id)).fetchone()
                if saved:
                    return json.loads(saved[0])
                if expected_version is not None and expected_version != row['version']:
                    raise APIError(409, 'version_conflict', current_version=row['version'])
                if c.get('gameplay') != 'style_slot':
                    raise APIError(409, 'not_style_slot')
            now = self.clock()
            details=self.details(aid,row['version'])
            start, end = [datetime.fromisoformat(c['time_window'][k].replace('Z', '+00:00')) for k in ('start', 'end')]
            if not start <= now < end:
                raise APIError(403, 'activity_not_open')
            period = self.period(c, now)
            modern = five_tier(c)
            if modern:
                self.pack.settle(aid, uid, period)
            u = self._counter(aid, uid, period)
            base_left, bonus_left = self._chances_left(c, u)
            remaining = base_left + (bonus_left if spin else 0)
            if not remaining:
                raise APIError(429, 'no_chances_left', remaining_chances=0)
            use_bonus = base_left == 0
            chance_type = 'bonus' if use_bonus else 'base'
            if modern and use_bonus:
                chances = self.pack.chances(aid, uid, period, u, base_left)
                chance_type = 'share' if chances['share_remaining'] else 'invite'
                if chance_type == 'share':
                    self.pack.use_share(aid, uid, period)
            if spin:
                pool = c.get('gameplay_rules', {}).get('product_pool')
                try:
                    eligible = self.catalog.matching_photo_ids(self.merchandise.photo_looks(pool),
                                                               character_id, held_item_id)
                except ValueError as exc:
                    raise APIError(400, str(exc)) from exc
                if not eligible:
                    raise APIError(409, 'no_matching_photo')
                photo_look, items = self.catalog.pick_photo(eligible)
            # ATOMIC DRAW: RNG, cap check, inventory and all counters share one transaction.
            wins_limit = c['limits']['per_user_wins']
            wins = u['wins']
            if not modern and wins_limit is not None and period != 'all':
                wins = self.db.execute(
                    'SELECT COALESCE(SUM(wins),0) FROM counters WHERE activity=? AND uid=?',
                    (aid, uid),
                ).fetchone()[0]
            selected = None
            if wins_limit is None or wins < wins_limit:
                tier = self._sample_tier(c, details, now, modern)
                if tier:
                    updated = self.db.execute(
                        'UPDATE stock SET issued=issued+1 WHERE activity=? AND prize=? AND issued<?',
                        (aid, tier['prize_id'], tier['stock_total'])).rowcount
                    if updated:
                        selected = tier
            self.db.execute('INSERT OR IGNORE INTO counters(activity,uid,period) VALUES(?,?,?)', (aid, uid, period))
            self.db.execute(
                'UPDATE counters SET draws=draws+1,wins=wins+?,bonus_used=bonus_used+? WHERE activity=? AND uid=? AND period=?',
                (int(selected is not None), int(use_bonus), aid, uid, period))
            self.db.execute('UPDATE activities SET total=total+1 WHERE id=?', (aid,))
            self.db.execute('INSERT INTO users(activity,uid,plays) VALUES(?,?,1) ON CONFLICT(activity,uid) DO UPDATE SET plays=plays+1', (aid, uid))
            result = {'prize_id': selected['prize_id'] if selected else None, 'remaining_chances': remaining - 1}
            play_id = uuid.uuid4().hex if spin or (modern and selected) else None
            award = None
            if modern and selected:
                if not spin and selected['reward']['type'] == 'product':
                    pool = c['gameplay_rules'].get('product_pool')
                    _, items = self.catalog.pick_photo(self.merchandise.photo_looks(pool))
                coupon = award_for(selected, details, now, c['time_window']['timezone'])
                award = issuance(play_id, selected, items if spin or selected['reward']['type'] == 'product' else [], c, now, coupon)
                self.pack.save_award(aid, uid, award)
            if spin:
                progress = self.db.execute('SELECT * FROM users WHERE activity=? AND uid=?', (aid, uid)).fetchone()
                badges = set(json.loads(progress['badges'])) | {1}
                tags = '|'.join(tag for item in items for tag in item['tags'])
                for badge, words in [(2, ('通勤', '商务休闲')), (3, ('派对', '亮片', '质感')), (4, ('运动', '户外', '透气'))]:
                    if any(word in tags for word in words):
                        badges.add(badge)
                theme = c.get('gameplay_rules', {}).get('theme', '')
                if any(word in theme for word in ('黑五', '年末大促', '新年倒计时', 'Black Friday', 'Mega Sale')):
                    badges.add(5)
                play_count = self.db.execute('SELECT COUNT(*) FROM plays WHERE activity=? AND uid=?', (aid, uid)).fetchone()[0] + 1
                if len(badges & {1, 2, 3, 4, 5}) == 5 or play_count >= 5:
                    badges.add(6)
                self.db.execute('UPDATE users SET badges=? WHERE activity=? AND uid=?', (json.dumps(sorted(badges)), aid, uid))
                active_locale = locale if isinstance(locale, str) and locale.strip() else c.get('default_locale', 'zh')
                result = dict(result, activity_id=aid, play_id=play_id, request_id=request_id,
                              config_version=row['version'], outfit_items=items, commentary_data=commentary(items, locale=active_locale),
                              reward=copy.deepcopy(selected.get('reward')) if selected else None,
                              chance_type=chance_type,
                              collection={'unlocked_badge_ids': sorted(badges), 'play_count': play_count}, created_at=now.isoformat())
                if photo_look:
                    result['photo_look'] = photo_look
                    result['character_id'] = self.catalog.photo_character(photo_look)
                if modern:
                    main = next(i for i in items if i['slot_type'] in ('dress','top'))
                    outfit = {('accessory' if i['slot_type'] == 'acc' else i['slot_type']): i['item_id'] for i in items}
                    result.update(outfit=dict(outfit, main_item_id=main['item_id']),
                                  draw=dict(prize_id=result['prize_id'], is_win=bool(selected), reward=result['reward']),
                                  daily_wins_used=u['wins']+bool(selected), daily_wins_remaining=2-u['wins']-bool(selected))
                    if award:
                        result['reward_award'] = award
                        if selected['reward']['type'] == 'coupon':
                            result['coupon_award'] = award
                    if invite_id and isinstance(invite_id, str):
                        self.pack.bind(aid, uid, invite_id)
                    self.pack.finish_friend(aid, uid, period, play_id)
                else:
                    if selected and (award:=award_for(selected,details,now,c['time_window'].get('timezone'))):
                        award['play_id']=play_id
                        result['coupon_award']=award
                    grant = self._grant_invite(c, aid, uid, invite_id, period, play_id, now)
                    if grant:
                        result['invite_bonus_granted'] = grant
                self.db.execute('INSERT INTO plays VALUES(?,?,?,?,?)', (aid, uid, request_id, result['play_id'], json.dumps(result, ensure_ascii=False)))
            return result

    def _grant_invite(self, config, aid, friend, invite_id, period, play_id, now):
        bonus = config.get('gameplay_rules', {}).get('share_bonus_draws', 0)
        if not bonus or not isinstance(invite_id, str) or not 1 <= len(invite_id) <= 128:
            return 0
        invite = self.db.execute(
            'SELECT owner FROM share_invites WHERE activity=? AND id=? AND period=?', (aid, invite_id, period)).fetchone()
        if not invite or invite['owner'] == friend:
            return 0
        owner = invite['owner']
        if self._counter(aid, owner, period)['shared']:
            return 0
        granted = self.db.execute("""
            INSERT OR IGNORE INTO share_grants(activity,friend,owner,period,invite_id,play_id,bonus,created)
            VALUES(?,?,?,?,?,?,?,?)
        """, (aid, friend, owner, period, invite_id, play_id, bonus, now.isoformat())).rowcount
        if not granted:
            return 0
        self.db.execute('INSERT OR IGNORE INTO counters(activity,uid,period) VALUES(?,?,?)', (aid, owner, period))
        self.db.execute('UPDATE counters SET bonus=bonus+?,shared=1 WHERE activity=? AND uid=? AND period=?',
                        (bonus, aid, owner, period))
        return bonus

    def state(self, uid, aid=None, market=None):
        user_id(uid)
        with self.transaction():
            if aid is None and market:
                # Resolve legacy market links against the latest publication in that market.
                match = self.db.execute(
                    "SELECT a.id FROM activities a JOIN versions v ON v.activity=a.id AND v.version=a.version "
                    "WHERE upper(json_extract(a.config,'$.region'))=? ORDER BY v.rowid DESC LIMIT 1",
                    (market.upper(),)).fetchone()
                if not match:
                    raise APIError(404, 'activity_not_found')
                aid = match[0]
            row, c = self.active(aid)
            now=self.clock()
            if market and c.get('region','').upper() != market.upper():
                raise APIError(400, 'market_mismatch')
            period = self.period(c,now)
            modern = five_tier(c)
            extra = {}
            if modern:
                active = self._is_open(c, now)
                extra['invite'] = self.pack.settle(row['id'], uid, period, active)
            u = self._counter(row['id'], uid, period)
            base_left, bonus_left = self._chances_left(c, u)
            p = self.db.execute('SELECT badges FROM users WHERE activity=? AND uid=?', (row['id'], uid)).fetchone()
            start, end = [datetime.fromisoformat(c['time_window'][k].replace('Z', '+00:00')) for k in ('start', 'end')]
            stats = self.stats(row['id'])
            details=self.details(row['id'],row['version'])
            tiers=[]
            for t,s in zip(c['tiers'],stats['tiers']):
                terms=details.get('coupons',{}).get(t['prize_id'])
                remaining=t['stock_total']-s['issued']
                enabled = not modern or t['prize_id'] not in c['gameplay_rules'].get('disabled_prizes', [])
                tiers.append(dict(t,issued=s['issued'],stock_remaining=remaining,terms=terms,enabled=enabled,
                                  availability='unavailable' if not enabled else 'expired' if expired(terms,now) else
                                  'exhausted' if remaining==0 else 'unavailable' if not t['probability'] else 'available'))
            if modern:
                awards = self.pack.wallet(row['id'], uid)
                extra.update(chances=self.pack.chances(row['id'], uid, period, u, base_left),
                             share_bonus_awarded_today=bool(u['shared']),
                             wins=dict(daily_limit=2, used=u['wins'], remaining=2-u['wins']),
                             region=c['region'], currency=c['tiers'][0]['reward']['currency'], reward_awards=awards,
                             points_balance=sum(a['reward']['value'] for a in awards if a['reward']['type']=='points'
                                                and now < datetime.fromisoformat(a['expires_at'])),
                             activity_status='not_started' if now < start else 'ended' if now >= end else 'active')
            coupons=[award for award in extra.get('reward_awards', []) if award['reward']['type']=='coupon']
            for record in (() if modern else self.db.execute('SELECT result FROM plays WHERE activity=? AND uid=? ORDER BY rowid DESC',
                                              (row['id'],uid))):
                award=json.loads(record[0]).get('coupon_award')
                if award:
                    coupons.append(award)
            return {'activity_id': row['id'], 'config_version': row['version'], 'config': c,
                    'status': 'not_started' if now < start else 'ended' if now >= end else 'active',
                    'server_now':now.isoformat(),'campaign_details':details,'coupon_awards':coupons,
                    'remaining_chances': base_left + bonus_left,
                    'base_chances': c['limits']['per_user_draws'], 'bonus_chances': u['bonus'], 'used_chances': u['draws'],
                    'base_used_chances': u['draws'] - u['bonus_used'], 'bonus_used_chances': u['bonus_used'],
                    'collection': {'unlocked_badge_ids': json.loads(p[0]) if p else [],
                                   'play_count': self.db.execute('SELECT COUNT(*) FROM plays WHERE activity=? AND uid=?', (row['id'], uid)).fetchone()[0]},
                    'tiers': tiers, **extra}

    @staticmethod
    def _is_open(cfg, now):
        start, end = [datetime.fromisoformat(cfg['time_window'][key].replace('Z', '+00:00')) for key in ('start', 'end')]
        return start <= now < end

    def _pack_activity(self, aid, now):
        _, cfg = self.active(aid)
        if not five_tier(cfg):
            raise APIError(409, 'five_tier_activity_required')
        if not self._is_open(cfg, now):
            raise APIError(403, 'activity_not_open')
        return cfg

    def market_pack_template(self, region):
        with self.lock:
            row = self.db.execute("""SELECT a.config FROM activities a JOIN versions v
                ON v.activity=a.id AND v.version=a.version
                WHERE json_extract(a.config,'$.region')=? AND json_extract(a.config,'$.gameplay_rules.prize_system')='v1.1'
                ORDER BY v.rowid DESC LIMIT 1""", (region,)).fetchone()
            return json.loads(row[0]) if row else None

    def invite_link(self, aid, uid):
        user_id(uid)
        with self.transaction():
            cfg = self._pack_activity(aid, self.clock())
            return self.pack.link(cfg['activity_id'], uid)

    def invite_accept(self, aid, friend, code):
        user_id(friend)
        if not isinstance(code, str) or len(code) != 32:
            raise APIError(400, 'invalid_invite')
        with self.transaction():
            cfg = self._pack_activity(aid, self.clock())
            status = self.pack.bind(cfg['activity_id'], friend, code)
            if status not in ('pending_first_pack_open', 'completed'):
                raise APIError(409, status)
            return dict(status=status)

    def share_start(self, aid, uid, play_id=None):
        user_id(uid)
        if play_id is not None:
            user_id(play_id)
        with self.transaction():
            now = self.clock()
            cfg = self._pack_activity(aid, now)
            aid = cfg['activity_id']
            if play_id is None:
                play = self.db.execute('''SELECT play_id FROM plays WHERE activity=? AND uid=? AND play_id IS NOT NULL
                    ORDER BY rowid DESC LIMIT 1''', (aid, uid)).fetchone()
                if not play:
                    raise APIError(409, 'share_play_required')
                play_id = play[0]
            if not self.db.execute('SELECT 1 FROM plays WHERE activity=? AND uid=? AND play_id=?',
                                   (aid, uid, play_id)).fetchone():
                raise APIError(404, 'play_not_found')
            return self.pack.share_task(aid, uid, self.period(cfg, now), play_id, now)

    def share_claim(self, token, request):
        user_id(request)
        if not isinstance(token, str) or len(token) != 32:
            raise APIError(400, 'invalid_share_token')
        with self.transaction():
            task = self.db.execute('SELECT * FROM pack_shares WHERE token=?', (token,)).fetchone()
            if not task:
                raise APIError(404, 'share_not_found')
            if task['response']:
                result = json.loads(task['response'])
                if request != task['request']:
                    result['bonus_draws_awarded'] = 0
                return result
            aid, uid, period = task['activity'], task['uid'], task['period']
            previous = self.db.execute('SELECT response FROM pack_shares WHERE activity=? AND uid=? AND request=?',
                                       (aid, uid, request)).fetchone()
            if previous:
                return json.loads(previous[0])
            now = self.clock()
            cfg = self._pack_activity(aid, now)
            if now.timestamp() >= task['expires'] or period != self.period(cfg, now):
                raise APIError(409, 'share_expired')
            self.pack.settle(aid, uid, period)
            awarded = int(not self._counter(aid, uid, period)['shared'])
            if awarded:
                self.pack.add_bonus(aid, uid, period, 1, shared=1)
            counter = self._counter(aid, uid, period)
            base, _ = self._chances_left(cfg, counter)
            chances = self.pack.chances(aid, uid, period, counter, base)
            response = dict(success=True, bonus_draws_awarded=awarded, **chances)
            self.db.execute('UPDATE pack_shares SET request=?, response=? WHERE token=?',
                            (request, json.dumps(response), token))
            return response

    def redeem_product(self, aid, uid, play_id):
        user_id(uid)
        user_id(play_id)
        with self.transaction():
            activity, _ = self.active(aid)
            row = self.db.execute('SELECT snapshot FROM pack_awards WHERE activity=? AND uid=? AND play_id=?',
                                  (activity['id'], uid, play_id)).fetchone()
            if not row:
                raise APIError(404, 'award_not_found')
            award = json.loads(row[0])
            if award['reward']['type'] != 'product':
                raise APIError(400, 'not_product_offer')
            if award['redemption_status'] != 'redeemed':
                award.update(redemption_status='redeemed', redeemed_at=self.clock().isoformat())
                self.db.execute('UPDATE pack_awards SET snapshot=? WHERE play_id=?',
                                (json.dumps(award, ensure_ascii=False), play_id))
            return award

    def share(self, uid, play_id, aid=None):
        user_id(uid)
        if not isinstance(play_id, str) or not 1 <= len(play_id) <= 128:
            raise APIError(400, 'invalid_play_id')
        with self.transaction():
            row, c = self.active(aid)
            if five_tier(c):
                raise APIError(409, 'share_start_required')
            record = self.db.execute('SELECT result FROM plays WHERE activity=? AND uid=? AND play_id=?', (row['id'],uid,play_id)).fetchone()
            if not record:
                raise APIError(404, 'play_not_found')
            now = self.clock()
            period = self.period(c, now)
            u = self._counter(row['id'], uid, period)
            start,end = [datetime.fromisoformat(c['time_window'][k].replace('Z','+00:00')) for k in ('start','end')]
            if not start <= now < end:
                raise APIError(403, 'activity_not_open')
            if c['limits']['reset_period'] == 'daily':
                created = datetime.fromisoformat(json.loads(record[0])['created_at'])
                if created.astimezone(ZoneInfo(c['time_window']['timezone'])).date().isoformat() != period:
                    raise APIError(409, 'play_not_in_current_period')
            invite = self.db.execute('SELECT id FROM share_invites WHERE activity=? AND owner=? AND play_id=?',
                                     (row['id'], uid, play_id)).fetchone()
            invite_id = invite['id'] if invite else uuid.uuid4().hex
            if not invite:
                self.db.execute('INSERT INTO share_invites(id,activity,owner,period,play_id,created) VALUES(?,?,?,?,?,?)',
                                (invite_id, row['id'], uid, period, play_id, now.isoformat()))
            return dict(granted=0, remaining_chances=sum(self._chances_left(c, u)), invite_id=invite_id)

    def play(self, uid, request_id, aid=None, locale=None):
        user_id(uid)
        if not isinstance(request_id, str) or not 1 <= len(request_id) <= 128:
            raise APIError(400, 'invalid_request_id')
        with self.lock:
            row,_ = self.active(aid)
            saved = self.db.execute('SELECT result FROM plays WHERE activity=? AND uid=? AND request=?', (row['id'],uid,request_id)).fetchone()
            if not saved:
                raise APIError(404, 'play_not_found')
            play = json.loads(saved[0])
        if locale and locale_bucket(locale) != locale_bucket(play['commentary_data'].get('locale')):
            play['commentary_data'] = commentary(play['outfit_items'], locale=locale)
        return play

    def enrich_play(self, uid, request_id, aid, generate, locale=None):
        play = self.play(uid, request_id, aid)
        req_locale = locale.strip() if isinstance(locale, str) and locale.strip() else None
        req_primary = locale_bucket(req_locale) if req_locale else None
        cur_data = play.get('commentary_data') or {}
        if cur_data.get('source') == 'ai' and (req_primary is None or locale_bucket(cur_data.get('locale')) == req_primary):
            return play
        with self.lock:
            version = self.db.execute('SELECT config FROM versions WHERE activity=? AND version=?',
                                      (play['activity_id'], play['config_version'])).fetchone()
        if version is None:
            raise APIError(404, 'version_not_found')
        ver_cfg = json.loads(version[0])
        target_locale = req_locale or ver_cfg.get('default_locale', 'zh')
        if generate is None:
            if req_primary and locale_bucket(cur_data.get('locale')) != req_primary:
                return dict(play, commentary_data=commentary(play['outfit_items'], locale=target_locale))
            return play
        theme = ver_cfg.get('gameplay_rules', {}).get('theme', '穿搭挑战')
        # Model calls run outside the draw lock. Save only text for this exact saved play.
        sig = inspect.signature(generate)
        accepts_locale = 'locale' in sig.parameters or any(
            p.kind == inspect.Parameter.VAR_KEYWORD for p in sig.parameters.values()
        )
        if accepts_locale:
            result = generate(play['outfit_items'], event_theme=theme, timeout_s=3.0, locale=target_locale)
        else:
            result = generate(play['outfit_items'], event_theme=theme, timeout_s=3.0)
        if result.get('source') != 'ai':
            if req_primary and locale_bucket(cur_data.get('locale')) != req_primary:
                return dict(play, commentary_data=commentary(play['outfit_items'], locale=target_locale))
            return play
        with self.transaction():
            current = self.play(uid, request_id, play['activity_id'])
            if current['play_id'] != play['play_id']:
                raise APIError(409, 'play_changed')
            cur_ai = current['commentary_data'].get('source') == 'ai'
            cur_loc = current['commentary_data'].get('locale')
            if (not cur_ai) or (req_primary is not None and locale_bucket(cur_loc) != locale_bucket(result.get('locale'))):
                current['commentary_data'] = result
                self.db.execute('UPDATE plays SET result=? WHERE play_id=?',
                                (json.dumps(current, ensure_ascii=False), current['play_id']))
            return current

    def list_activities(self, gameplay=None):
        with self.lock:
            sql='SELECT id,config,version FROM activities'
            params=()
            if gameplay:
                sql+=" WHERE json_extract(config,'$.gameplay')=?"
                params=(gameplay,)
            rows=self.db.execute(sql+' ORDER BY rowid DESC',params).fetchall()
            return [{'id':row['id'],'version':row['version'],'region':json.loads(row['config'])['region']}
                    for row in rows]

    def versions(self, aid=None):
        with self.lock:
            row,c = self.active(aid)
            history = []
            records = self.db.execute("""
                SELECT v.version,v.created,a.source,a.approver,a.changes,a.restored_from
                FROM versions v LEFT JOIN version_audit a ON a.activity=v.activity AND a.version=v.version
                WHERE v.activity=? ORDER BY v.version DESC
            """, (row['id'],))
            for record in records:
                entry = dict(record)
                changes = entry['changes']
                entry['changes'] = json.loads(changes) if changes is not None else None
                history.append(entry)
            return {'activity_id': row['id'], 'version': row['version'], 'config': c,
                    'details': self.details(row['id'],row['version']),
                    'versions': history}
