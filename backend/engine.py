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
            bonus INTEGER DEFAULT 0, shared INTEGER DEFAULT 0, PRIMARY KEY(activity,uid,period));
        CREATE TABLE IF NOT EXISTS versions(activity TEXT, version INTEGER, config TEXT, created TEXT, PRIMARY KEY(activity,version));
        CREATE TABLE IF NOT EXISTS campaign_details(activity TEXT, version INTEGER, details TEXT, PRIMARY KEY(activity,version));
        CREATE TABLE IF NOT EXISTS plays(activity TEXT, uid TEXT, request TEXT, play_id TEXT UNIQUE, result TEXT,
            PRIMARY KEY(activity,uid,request));
        ''')
        self.db.executescript('''
        CREATE TABLE IF NOT EXISTS product_events(activity TEXT, event_id TEXT, version INTEGER,
            session TEXT, kind TEXT, subject TEXT, look_id TEXT, PRIMARY KEY(activity,event_id));
        CREATE INDEX IF NOT EXISTS product_metrics ON product_events(activity,subject,session,kind);
        ''')
        self.merchandise = Merchandise()
        self.catalog, self.clock = catalog, clock or (lambda: datetime.now(timezone.utc))
        self.rng = random.SystemRandom()
        if not self.db.execute("SELECT value FROM meta WHERE key='active'").fetchone():
            self.publish(config)

    @contextmanager
    def transaction(self):
        with self.lock:
            self.db.execute('BEGIN IMMEDIATE')
            try:
                yield
                self.db.execute('COMMIT')
            except BaseException:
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
        return row, self.merchandise.read_config(json.loads(row['config']))

    def period(self, config, now=None):
        return (now or self.clock()).astimezone(ZoneInfo(config['time_window']['timezone'])).date().isoformat() if config['limits']['reset_period'] == 'daily' else 'all'

    def validate_draft(self, raw):
        cfg = validate(raw, full=True)
        self.merchandise.validate(cfg)
        return cfg

    def details(self, activity_id, version):
        record=self.db.execute('SELECT details FROM campaign_details WHERE activity=? AND version=?',
                               (activity_id,version)).fetchone()
        return json.loads(record[0]) if record else {}

    def validate_campaign(self, raw, details):
        cfg=self.validate_draft(normalize_schedule(raw))
        return cfg, validate_details(details,cfg)

    def publish(self, raw, expected_version=None, in_progress=False, reset=False, details=None):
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
        aid = c['activity_id']
        with self.transaction():
            old = self.db.execute('SELECT * FROM activities WHERE id=?', (aid,)).fetchone()
            if reset:
                for table in ('stock', 'users', 'counters', 'versions', 'plays', 'product_events', 'campaign_details'):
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
            previous_details=self.details(aid,old['version']) if old else {}
            if old and details is None and previous_details:
                details=validate_details(previous_details,c)
            if old:
                # These changes could reset caps or reinterpret already issued rewards.
                for path, a, b in [('reset_period', previous['limits']['reset_period'], c['limits']['reset_period']),
                                   ('timezone', previous['time_window'].get('timezone'), c['time_window'].get('timezone')),
                                   ('region', previous.get('region'), c.get('region'))]:
                    if a != b:
                        raise APIError(409, 'unsafe_hot_update', field=path, message='请用新的 activity_id 跨站复用')
                new = {t['prize_id']: t for t in c['tiers']}
                for t in previous['tiers']:
                    issued = self.db.execute('SELECT issued FROM stock WHERE activity=? AND prize=?', (aid, t['prize_id'])).fetchone()[0]
                    n = new.get(t['prize_id'])
                    if issued and (n is None or n['stock_total'] < issued or t.get('reward') != n.get('reward')):
                        raise APIError(409, 'unsafe_inventory_update', prize_id=t['prize_id'])
            version = old['version'] + 1 if old else 1
            raw_json = json.dumps(c, ensure_ascii=False)
            self.db.execute('INSERT INTO activities(id,config,version) VALUES(?,?,?) ON CONFLICT(id) DO UPDATE SET config=excluded.config,version=excluded.version', (aid, raw_json, version))
            for t in c['tiers']:
                self.db.execute('INSERT OR IGNORE INTO stock(activity,prize) VALUES(?,?)', (aid, t['prize_id']))
            self.db.execute('INSERT INTO versions VALUES(?,?,?,?)', (aid, version, raw_json, self.clock().isoformat()))
            if details:
                self.db.execute('INSERT INTO campaign_details VALUES(?,?,?)',
                                (aid,version,json.dumps(details,ensure_ascii=False)))
            self.db.execute("INSERT OR REPLACE INTO meta VALUES('active',?)", (aid,))
            return {'ok': True, 'activity_id': aid, 'version': version, 'changes': diff(previous, c)}

    def rollback(self, aid, version, expected_version):
        with self.lock:
            row = self.db.execute('SELECT config FROM versions WHERE activity=? AND version=?', (aid, version)).fetchone()
            if not row:
                raise APIError(404, 'version_not_found')
            # Rollback restores config only; issued prizes and user history cannot be undone.
            return self.publish(self.merchandise.read_config(json.loads(row[0])), expected_version=expected_version,
                                details=self.details(aid,version))

    def stats(self, aid=None):
        with self.lock:
            row, c = self.active(aid)
            issued = dict(self.db.execute('SELECT prize,issued FROM stock WHERE activity=?', (row['id'],)))
            return {'activity_id': row['id'], 'tiers': [dict(prize_id=t['prize_id'], stock_total=t['stock_total'], issued=issued[t['prize_id']]) for t in c['tiers']],
                    'total_draws': row['total'], 'unique_users': self.db.execute('SELECT COUNT(*) FROM users WHERE activity=?', (row['id'],)).fetchone()[0]}

    def record_product_events(self, body):
        aid = body.get('activity_id')
        sid = user_id(body.get('session_id'))
        version = body.get('version')
        events = body.get('events')
        if not isinstance(aid,str) or type(version) is not int or not isinstance(events,list) or not 1 <= len(events) <= 50:
            raise ValueError('无效的商品事件批次。')
        with self.transaction():
            row = self.db.execute('SELECT config FROM versions WHERE activity=? AND version=?',(aid,version)).fetchone()
            if not row:
                raise APIError(404,'version_not_found')
            pool = json.loads(row[0]).get('gameplay_rules',{}).get('product_pool')
            products = self.merchandise.products
            eligible = set(pool['photo']) if pool else products.keys()
            looks = set(self.merchandise.photo_looks(pool))
            rows = []
            for ev in events:
                if not isinstance(ev,dict):
                    raise ValueError('无效的商品事件。')
                eid = user_id(ev.get('id'))
                kind, subject, look = ev.get('kind'), ev.get('subject'), ev.get('look_id')
                if not isinstance(subject,str) or kind not in ('impression','detail','outbound','save_product','save_look'):
                    raise ValueError('无效的事件类型或商品编号。')
                if kind == 'save_look':
                    if subject not in looks or look != subject:
                        raise ValueError('未知造型。')
                elif subject not in eligible:
                    raise ValueError('商品不在该版本的活动池内。')
                elif look is not None and (not isinstance(look,str) or look not in looks or subject not in self.merchandise.looks[look]):
                    raise ValueError('商品与造型不匹配。')
                rows.append((aid,eid,version,sid,kind,subject,look))
            self.db.executemany('INSERT OR IGNORE INTO product_events VALUES(?,?,?,?,?,?,?)', rows)
        return {'ok': True}

    def product_report(self, aid=None):
        with self.lock:
            activity, cfg = self.active(aid)
            rows = self.db.execute("""
                WITH sessions AS (
                    SELECT subject,session, MAX(kind='impression') seen, MAX(kind='detail') opened,
                        MAX(kind='outbound') outbound, MAX(kind='save_product') saved
                    FROM product_events WHERE activity=? AND kind!='save_look' GROUP BY subject,session
                ) SELECT subject, SUM(seen) impressions, SUM(opened) details, SUM(outbound) outbound,
                    SUM(saved) saves, SUM(seen*opened) seen_and_opened FROM sessions GROUP BY subject
            """, (activity['id'],))
            tracked = {r['subject']: dict(r) for r in rows}
            pool = cfg.get('gameplay_rules',{}).get('product_pool')
            selected = set(pool['photo']) if pool else self.merchandise.products.keys()
            result = []
            for key in sorted(set(selected) | (tracked.keys() & self.merchandise.products.keys())):
                m = self.merchandise.products.get(key,{})
                counts = tracked.get(key,dict(impressions=0,details=0,outbound=0,saves=0,seen_and_opened=0))
                result.append(dict(counts, subject=key, name=m.get('name',key), edition=m.get('edition'), selected=key in selected))
            saves = self.db.execute("SELECT COUNT(*) FROM product_events WHERE activity=? AND kind='save_look'",(activity['id'],)).fetchone()[0]
            return dict(activity_id=activity['id'], products=result, look_saves=saves)

    def _counter(self, aid, uid, period):
        r = self.db.execute('SELECT * FROM counters WHERE activity=? AND uid=? AND period=?', (aid, uid, period)).fetchone()
        return dict(r) if r else dict(draws=0, wins=0, bonus=0, shared=0)

    def draw(self, uid, request_id=None, spin=False, aid=None, locale=None, presentation=None,
             character_id=None, held_item_id=None, expected_version=None):
        user_id(uid)
        if spin and (not isinstance(request_id, str) or not 1 <= len(request_id) <= 128):
            raise APIError(400, 'request_id_required')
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
            u = self._counter(aid, uid, period)
            cap = c['limits']['per_user_draws'] + u['bonus']
            if u['draws'] >= cap:
                raise APIError(429, 'no_chances_left', remaining_chances=0)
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
            r, acc, selected = self.rng.random(), 0.0, None
            for t in c['tiers']:
                acc += t['probability']
                if r < acc:
                    if not expired(details.get('coupons',{}).get(t['prize_id']),now):
                        selected = t
                    break
            wins_limit = c['limits']['per_user_wins']
            wins = u['wins']
            if selected and wins_limit is not None and period != 'all':
                wins = self.db.execute(
                    'SELECT COALESCE(SUM(wins),0) FROM counters WHERE activity=? AND uid=?',
                    (aid, uid),
                ).fetchone()[0]
            if selected and (wins_limit is None or wins < wins_limit):
                updated = self.db.execute('UPDATE stock SET issued=issued+1 WHERE activity=? AND prize=? AND issued<?', (aid, selected['prize_id'], selected['stock_total'])).rowcount
                if not updated:
                    selected = None  # exhausted tiers never fall through to another tier
            else:
                selected = None
            self.db.execute('INSERT OR IGNORE INTO counters(activity,uid,period) VALUES(?,?,?)', (aid, uid, period))
            self.db.execute('UPDATE counters SET draws=draws+1,wins=wins+? WHERE activity=? AND uid=? AND period=?', (int(selected is not None), aid, uid, period))
            self.db.execute('UPDATE activities SET total=total+1 WHERE id=?', (aid,))
            self.db.execute('INSERT INTO users(activity,uid,plays) VALUES(?,?,1) ON CONFLICT(activity,uid) DO UPDATE SET plays=plays+1', (aid, uid))
            result = {'prize_id': selected['prize_id'] if selected else None, 'remaining_chances': cap-u['draws']-1}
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
                result = dict(result, activity_id=aid, play_id=uuid.uuid4().hex, request_id=request_id,
                              config_version=row['version'], outfit_items=items, commentary_data=commentary(items, locale=active_locale),
                              reward=copy.deepcopy(selected.get('reward')) if selected else None,
                              collection={'unlocked_badge_ids': sorted(badges), 'play_count': play_count}, created_at=now.isoformat())
                if photo_look:
                    result['photo_look'] = photo_look
                    result['character_id'] = self.catalog.photo_character(photo_look)
                if selected and (award:=award_for(selected,details,now,c['time_window'].get('timezone'))):
                    award['play_id']=result['play_id']
                    result['coupon_award']=award
                self.db.execute('INSERT INTO plays VALUES(?,?,?,?,?)', (aid, uid, request_id, result['play_id'], json.dumps(result, ensure_ascii=False)))
            return result

    def state(self, uid, aid=None, market=None):
        user_id(uid)
        with self.lock:
            if not aid and market:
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
            u = self._counter(row['id'], uid, self.period(c,now))
            p = self.db.execute('SELECT badges FROM users WHERE activity=? AND uid=?', (row['id'], uid)).fetchone()
            start, end = [datetime.fromisoformat(c['time_window'][k].replace('Z', '+00:00')) for k in ('start', 'end')]
            stats = self.stats(row['id'])
            details=self.details(row['id'],row['version'])
            tiers=[]
            for t,s in zip(c['tiers'],stats['tiers']):
                terms=details.get('coupons',{}).get(t['prize_id'])
                remaining=t['stock_total']-s['issued']
                tiers.append(dict(t,issued=s['issued'],stock_remaining=remaining,terms=terms,
                                  availability='expired' if expired(terms,now) else
                                  'exhausted' if remaining==0 else 'unavailable' if not t['probability'] else 'available'))
            coupons=[]
            for record in self.db.execute('SELECT result FROM plays WHERE activity=? AND uid=? ORDER BY rowid DESC',
                                              (row['id'],uid)):
                award=json.loads(record[0]).get('coupon_award')
                if award:
                    coupons.append(award)
            return {'activity_id': row['id'], 'config_version': row['version'], 'config': c,
                    'status': 'not_started' if now < start else 'ended' if now >= end else 'active',
                    'server_now':now.isoformat(),'campaign_details':details,'coupon_awards':coupons,
                    'remaining_chances': max(0, c['limits']['per_user_draws']+u['bonus']-u['draws']),
                    'base_chances': c['limits']['per_user_draws'], 'bonus_chances': u['bonus'], 'used_chances': u['draws'],
                    'collection': {'unlocked_badge_ids': json.loads(p[0]) if p else [],
                                   'play_count': self.db.execute('SELECT COUNT(*) FROM plays WHERE activity=? AND uid=?', (row['id'], uid)).fetchone()[0]},
                    'tiers': tiers}

    def share(self, uid, play_id, aid=None):
        user_id(uid)
        if not isinstance(play_id, str) or not 1 <= len(play_id) <= 128:
            raise APIError(400, 'invalid_play_id')
        with self.transaction():
            row, c = self.active(aid)
            record = self.db.execute('SELECT result FROM plays WHERE activity=? AND uid=? AND play_id=?', (row['id'],uid,play_id)).fetchone()
            if not record:
                raise APIError(404, 'play_not_found')
            period = self.period(c)
            u = self._counter(row['id'], uid, period)
            bonus = c.get('gameplay_rules', {}).get('share_bonus_draws', 0)
            start,end = [datetime.fromisoformat(c['time_window'][k].replace('Z','+00:00')) for k in ('start','end')]
            if not start <= self.clock() < end:
                raise APIError(403, 'activity_not_open')
            if c['limits']['reset_period'] == 'daily':
                created = datetime.fromisoformat(json.loads(record[0])['created_at'])
                if created.astimezone(ZoneInfo(c['time_window']['timezone'])).date().isoformat() != period:
                    raise APIError(409, 'play_not_in_current_period')
            granted = bonus if not u['shared'] else 0
            self.db.execute('INSERT OR IGNORE INTO counters(activity,uid,period) VALUES(?,?,?)', (row['id'],uid,period))
            if bonus:
                self.db.execute('UPDATE counters SET bonus=bonus+?, shared=1 WHERE activity=? AND uid=? AND period=?', (granted,row['id'],uid,period))
            return dict(granted=granted, remaining_chances=max(0,c['limits']['per_user_draws']+u['bonus']+granted-u['draws']))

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

    def list_activities(self):
        with self.lock:
            rows=self.db.execute('SELECT id,config,version FROM activities ORDER BY rowid DESC').fetchall()
            return [{'id':row['id'],'version':row['version'],'region':json.loads(row['config'])['region']}
                    for row in rows]

    def versions(self, aid=None):
        with self.lock:
            row,c = self.active(aid)
            return {'activity_id': row['id'], 'version': row['version'], 'config': c,
                    'details': self.details(row['id'],row['version']),
                    'versions': [dict(r) for r in self.db.execute('SELECT version,created FROM versions WHERE activity=? ORDER BY version DESC', (row['id'],))]}
