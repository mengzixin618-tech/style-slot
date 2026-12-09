"""All methods run inside the calling engine's SQLite transaction."""
import json
import uuid
from urllib.parse import urlencode

INVITE_DAILY_LIMIT = 3


class PackLedger:
    tables = ('pack_links', 'pack_friends', 'pack_days', 'pack_shares', 'pack_awards')

    def __init__(self, db):
        self.db = db
        db.executescript("""
            CREATE TABLE IF NOT EXISTS pack_links(activity TEXT, owner TEXT, code TEXT UNIQUE,
                PRIMARY KEY(activity,owner));
            CREATE TABLE IF NOT EXISTS pack_friends(activity TEXT, friend TEXT, owner TEXT, first_play TEXT,
                PRIMARY KEY(activity,friend));
            CREATE INDEX IF NOT EXISTS pack_friends_owner ON pack_friends(activity,owner,first_play);
            CREATE TABLE IF NOT EXISTS pack_days(activity TEXT, uid TEXT, period TEXT, invites INTEGER DEFAULT 0,
                share_used INTEGER DEFAULT 0, invite_friends INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(activity,uid,period));
            CREATE TABLE IF NOT EXISTS pack_shares(token TEXT PRIMARY KEY, activity TEXT, uid TEXT, period TEXT,
                play_id TEXT, expires REAL, request TEXT, response TEXT, UNIQUE(activity,uid,request));
            CREATE TABLE IF NOT EXISTS pack_awards(activity TEXT, uid TEXT, play_id TEXT PRIMARY KEY, snapshot TEXT);
            CREATE INDEX IF NOT EXISTS pack_wallet ON pack_awards(activity,uid);
        """)

    def upgrade_invites(self):
        columns = {row['name'] for row in self.db.execute('PRAGMA table_info(pack_days)')}
        if 'invite_friends' not in columns:
            self.db.execute('ALTER TABLE pack_days ADD COLUMN invite_friends INTEGER NOT NULL DEFAULT 0')
            # A previous grant already covered three friends. Credit only the unawarded friends under the new rule.
            self.db.execute('UPDATE pack_days SET invite_friends=invites*3 WHERE invites>0')

    def link(self, aid, owner):
        row = self.db.execute('SELECT code FROM pack_links WHERE activity=? AND owner=?', (aid, owner)).fetchone()
        if row:
            code = row[0]
        else:
            code = uuid.uuid4().hex
            self.db.execute('INSERT INTO pack_links VALUES(?,?,?)', (aid, owner, code))
        return dict(invite_code=code, invite_url='./ai-fitting.html?' + urlencode(dict(activity_id=aid, invite=code)))

    def bind(self, aid, friend, code):
        link = self.db.execute('SELECT owner FROM pack_links WHERE activity=? AND code=?', (aid, code)).fetchone()
        if not link or link[0] == friend:
            return 'invalid_invite'
        bound = self.db.execute('SELECT owner, first_play FROM pack_friends WHERE activity=? AND friend=?',
                                (aid, friend)).fetchone()
        if bound:
            if bound['owner'] != link[0]:
                return 'already_bound'
            return 'completed' if bound['first_play'] else 'pending_first_pack_open'
        if self.db.execute('SELECT 1 FROM plays WHERE activity=? AND uid=? LIMIT 1', (aid, friend)).fetchone():
            return 'already_played'
        self.db.execute('INSERT INTO pack_friends VALUES(?,?,?,NULL)', (aid, friend, link[0]))
        return 'pending_first_pack_open'

    def settle(self, aid, uid, period, active=True):
        count = self.db.execute('SELECT COUNT(first_play) FROM pack_friends WHERE activity=? AND owner=?',
                                (aid, uid)).fetchone()[0]
        covered, today = self.db.execute('''SELECT COALESCE(SUM(invite_friends),0),
            COALESCE(SUM(CASE WHEN period=? THEN invites ELSE 0 END),0)
            FROM pack_days WHERE activity=? AND uid=?''', (period, aid, uid)).fetchone()
        pending = max(0, count-covered)
        remaining = max(0, INVITE_DAILY_LIMIT-today)
        grant = min(pending, remaining) if active else 0
        if grant:
            self.db.execute('''INSERT INTO pack_days(activity,uid,period,invites,invite_friends) VALUES(?,?,?,?,?)
                ON CONFLICT(activity,uid,period) DO UPDATE SET invites=invites+excluded.invites,
                    invite_friends=invite_friends+excluded.invite_friends''', (aid, uid, period, grant, grant))
            self.add_bonus(aid, uid, period, grant)
        return dict(valid_friends=count, completed_groups=count, friends_to_next_reward=1, next_reward_after=1,
                    daily_limit=INVITE_DAILY_LIMIT, bonus_draws_issued_today=today+grant,
                    bonus_draws_remaining_today=remaining-grant, pending_bonus_draws=pending-grant)

    def finish_friend(self, aid, friend, period, play_id):
        row = self.db.execute('SELECT owner FROM pack_friends WHERE activity=? AND friend=? AND first_play IS NULL',
                              (aid, friend)).fetchone()
        if row:
            self.db.execute('UPDATE pack_friends SET first_play=? WHERE activity=? AND friend=?', (play_id, aid, friend))
            self.settle(aid, row[0], period)

    def add_bonus(self, aid, uid, period, number, shared=0):
        self.db.execute('''INSERT INTO counters(activity,uid,period,bonus,shared) VALUES(?,?,?,?,?)
            ON CONFLICT(activity,uid,period) DO UPDATE SET bonus=bonus+excluded.bonus, shared=shared+excluded.shared''',
            (aid, uid, period, number, shared))

    def chances(self, aid, uid, period, counter, base):
        row = self.db.execute('SELECT share_used FROM pack_days WHERE activity=? AND uid=? AND period=?',
                              (aid, uid, period)).fetchone()
        share = counter['shared'] - (row[0] if row else 0)
        extra = counter['bonus'] - counter['bonus_used']
        return dict(base_remaining=base, share_remaining=share, invite_remaining=extra-share,
                    total_remaining=base+extra, daily_max=3+INVITE_DAILY_LIMIT)

    def use_share(self, aid, uid, period):
        self.db.execute('''INSERT INTO pack_days(activity,uid,period,share_used) VALUES(?,?,?,1)
            ON CONFLICT(activity,uid,period) DO UPDATE SET share_used=share_used+1''', (aid, uid, period))

    def share_task(self, aid, uid, period, play_id, now):
        token = uuid.uuid4().hex
        self.db.execute('INSERT INTO pack_shares(token,activity,uid,period,play_id,expires) VALUES(?,?,?,?,?,?)',
                        (token, aid, uid, period, play_id, now.timestamp()+600))
        return dict(share_token=token, share_url=self.link(aid, uid)['invite_url'], expires_in=600)

    def save_award(self, aid, uid, award):
        self.db.execute('INSERT INTO pack_awards VALUES(?,?,?,?)',
                        (aid, uid, award['play_id'], json.dumps(award, ensure_ascii=False)))

    def wallet(self, aid, uid):
        return [json.loads(row[0]) for row in self.db.execute(
            'SELECT snapshot FROM pack_awards WHERE activity=? AND uid=? ORDER BY rowid DESC', (aid, uid))]
