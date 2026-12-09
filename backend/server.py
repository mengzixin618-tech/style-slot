"""HTTP/1.1 transport; run with python -m backend.server."""
import argparse
import importlib
import json
import math
import os
import secrets
import socket
import sys
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit, parse_qs

from .catalog import Catalog
from .config import validate
from .engine import Engine, APIError

ROOT = Path(__file__).resolve().parent.parent
MAX_BODY = 256 * 1024


def json_fields(pairs):
    fields = {}
    for key, value in pairs:
        if key in fields:
            raise ValueError('JSON 字段不能重复')
        fields[key] = value
    return fields


def json_float(value):
    number = float(value)
    if not math.isfinite(number):
        raise ValueError('JSON 数字必须是有限值')
    return number


def campaign_details(body):
    details = body.get('details')
    if details is not None and not isinstance(details, dict):
        raise ValueError('活动扩展配置必须为对象')
    return details


def _load_markets_helper():
    try:
        from ai_engine.reference_data import get_market_events, get_market_profile, list_all_markets
        return list_all_markets, get_market_profile, get_market_events
    except Exception:
        return None, None, None


class Server(ThreadingHTTPServer):
    daemon_threads = True
    request_queue_size = 256
    allow_reuse_address = True

    def get_request(self):
        sock, address = super().get_request()
        sock.setsockopt(socket.IPPROTO_TCP, socket.TCP_NODELAY, 1)
        sock.settimeout(30)
        return sock, address


class Handler(BaseHTTPRequestHandler):
    protocol_version = 'HTTP/1.1'
    server_version = 'StyleSlot/1.0'

    def log_message(self, *_):
        pass

    def send_json(self, status, obj):
        body = json.dumps(obj, ensure_ascii=False, allow_nan=False).encode('utf-8')
        self.send_response(status)
        self.send_header('Content-Type', 'application/json; charset=utf-8')
        self.send_header('Content-Length', str(len(body)))
        self.send_header('Cache-Control', 'no-store')
        origin = self.headers.get('Origin')
        if origin in self.server.origins:
            self.send_header('Access-Control-Allow-Origin', origin)
            self.send_header('Vary', 'Origin')
        self.end_headers()
        self.wfile.write(body)

    def auth(self, kind):
        token = getattr(self.server, kind + '_token')
        provided = self.headers.get('X-Reset-Token' if kind == 'reset' else 'X-Admin-Token', '')
        if not token or not secrets.compare_digest(provided.encode(), token.encode()):
            raise APIError(401, 'unauthorized')

    def body(self):
        try:
            if self.headers.get('Transfer-Encoding'):
                raise ValueError('不支持 Transfer-Encoding')
            lengths = self.headers.get_all('Content-Length', [])
            if len(lengths) != 1 or not lengths[0].isascii() or not lengths[0].isdecimal():
                raise ValueError('需要唯一 Content-Length')
            size = int(lengths[0])
            if not 0 < size <= MAX_BODY:
                raise ValueError('请求体大小无效')
            data = self.rfile.read(size)
            if len(data) != size:
                raise ValueError('请求体长度与 Content-Length 不符')
            obj = json.loads(data.decode('utf-8'), parse_float=json_float, parse_constant=json_float,
                             object_pairs_hook=json_fields)
            if not isinstance(obj, dict):
                raise ValueError('JSON 必须是对象')
            return obj
        except (ValueError, RecursionError) as exc:
            self.close_connection = True
            raise APIError(400, 'bad_request', message=str(exc)) from exc

    def do_OPTIONS(self):
        self.send_response(204)
        origin = self.headers.get('Origin')
        if origin in self.server.origins:
            self.send_header('Access-Control-Allow-Origin', origin)
            self.send_header('Vary', 'Origin')
        self.send_header('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
        self.send_header('Access-Control-Allow-Headers', 'Content-Type, X-Admin-Token, X-Reset-Token')
        self.send_header('Content-Length', '0')
        self.end_headers()

    def do_GET(self):
        self.dispatch('GET')

    def do_POST(self):
        self.dispatch('POST')

    def dispatch(self, method):
        try:
            url = urlsplit(self.path)
            path = url.path
            params = parse_qs(url.query, keep_blank_values=True, max_num_fields=100)
            if any(len(values) != 1 for values in params.values()):
                raise APIError(400, 'invalid_request', message='查询参数不能重复')
            query = {key: values[0] for key, values in params.items()}
            e = self.server.engine
            if path.startswith('/api/admin/'):
                self.auth('admin')
            if path == '/api/reset':
                self.auth('reset')
            b = self.body() if method == 'POST' else {}
            if method == 'GET' and path == '/health':
                result = {'ok': True, 'service': 'style-slot', 'api_version': '1.0', 'ai_connected': bool(self.server.ai)}
            elif method == 'POST' and path == '/api/draw':
                result = e.draw(b.get('user_id'))
            elif method == 'GET' and path == '/api/stats':
                result = e.stats()
            elif method == 'POST' and path == '/api/reset':
                result = e.publish(b, reset=True, approver='reset')
            elif method == 'GET' and path == '/api/game/state':
                result = e.state(query.get('user_id'), query.get('activity_id'), query.get('market'))
            elif method == 'GET' and path == '/api/game/catalog':
                with e.lock:
                    _, cfg = e.active(query.get('activity_id'))
                    if 'version' in query:
                        version = e.db.execute('SELECT config FROM versions WHERE activity=? AND version=?',(cfg['activity_id'],int(query['version']))).fetchone()
                        if not version:
                            raise APIError(404,'version_not_found')
                        cfg = json.loads(version[0])
                    result = e.merchandise.catalog_response(cfg.get('gameplay_rules',{}).get('product_pool'))
            elif method == 'GET' and path == '/api/markets':
                list_all, _, _ = _load_markets_helper()
                result = {'markets': list_all() if list_all else []}
            elif method == 'GET' and path == '/api/admin/market-research':
                from ai_engine.market_knowledge import overview
                from ai_engine.rag import documents
                result={**overview(),'documents':documents()}
            elif method == 'GET' and path == '/api/admin/market-knowledge':
                from ai_engine.rag import documents, search_entries
                result={'entries':search_entries(query.get('market'),query.get('language'),query.get('node'),
                                                 query.get('year'),query.get('type'),query.get('q','')),
                        'documents':documents()}
            elif method == 'POST' and path == '/api/admin/studio/compose':
                from ai_engine.operations import compose
                from ai_engine.studio_assistant import assist
                if not isinstance(b.get('input_text',''),str):
                    raise ValueError('运营需求须为文字。')
                result=assist(compose(b,e.clock(),e.market_pack_template),b)
            elif method == 'GET' and path == '/api/admin/studio/status':
                from ai_engine.studio_assistant import model_state
                result=model_state()
            elif method == 'GET' and path == '/api/admin/activities/list':
                result={'activities':e.list_activities(query.get('gameplay'))}
            elif method == 'GET' and path.startswith('/api/markets/') and path.endswith('/events'):
                parts = [p for p in path.split('/') if p]
                region_id = parts[2] if len(parts) == 4 else ''
                _, get_profile, get_events = _load_markets_helper()
                if not region_id or not get_profile or not get_events:
                    raise APIError(404, 'market_not_found')
                profile = get_profile(region_id)
                if profile is None:
                    raise APIError(404, 'market_not_found')
                result = {'market': profile, 'events': get_events(region_id)}
            elif method == 'GET' and path == '/api/admin/products':
                result = e.merchandise.catalog_response()
            elif method == 'POST' and path == '/api/game/prize-preview':
                result = e.preview_prize(b.get('activity_id'), b.get('expected_version'))
            elif method == 'POST' and path == '/api/game/spin':
                result = e.draw(b.get('user_id'), b.get('request_id'), spin=True, aid=b.get('activity_id'),
                                locale=b.get('locale'), presentation=b.get('presentation'),
                                character_id=b.get('character_id'), held_item_id=b.get('held_item_id'),
                                expected_version=b.get('expected_version'), invite_id=b.get('invite_id'))
            elif method == 'POST' and path == '/api/game/share/start':
                result = e.share_start(b.get('activity_id'), b.get('user_id'), b.get('play_id'))
            elif method == 'POST' and path == '/api/game/share/claim':
                result = e.share_claim(b.get('share_token'), b.get('request_id'))
            elif method == 'POST' and path == '/api/game/invite/link':
                result = e.invite_link(b.get('activity_id'), b.get('user_id'))
            elif method == 'POST' and path == '/api/game/invite/accept':
                result = e.invite_accept(b.get('activity_id'), b.get('friend_user_id'), b.get('invite_code'))
            elif method == 'GET' and path == '/api/game/invite/progress':
                state = e.state(query.get('user_id'), query.get('activity_id'))
                if 'invite' not in state:
                    raise APIError(409, 'five_tier_activity_required')
                result = state['invite']
            elif method == 'POST' and path == '/api/game/rewards/redeem':
                result = e.redeem_product(b.get('activity_id'), b.get('user_id'), b.get('play_id'))
            elif method == 'POST' and path == '/api/game/share':
                result = e.share(b.get('user_id'), b.get('play_id'), b.get('activity_id'))
            elif method == 'POST' and path == '/api/game/commentary':
                fn = getattr(self.server.ai, 'commentary', None)
                result = e.enrich_play(b.get('user_id'), b.get('request_id'), b.get('activity_id'), fn, locale=b.get('locale'))
            elif method == 'GET' and path == '/api/game/play':
                result = e.play(query.get('user_id'), query.get('request_id'), query.get('activity_id'), locale=query.get('locale'))
            elif method == 'GET' and path == '/api/admin/activities':
                result = e.versions(query.get('activity_id'))
            elif method == 'GET' and path == '/api/admin/activities/stats':
                result = e.stats(query.get('activity_id'))
            elif method == 'POST' and path == '/api/admin/activities/validate':
                details = campaign_details(b)
                if details:
                    config, details = e.validate_campaign(b.get('config'), details)
                    result = {'valid': True, 'config': config, 'details': details}
                else:
                    result = {'valid': True, 'config': e.validate_draft(b.get('config'))}
            elif method == 'POST' and path == '/api/admin/activities/publish':
                result = e.publish(b.get('config'), b.get('expected_version'), b.get('in_progress', False),
                                   details=campaign_details(b), approver='admin')
            elif method == 'POST' and path == '/api/admin/activities/rollback':
                if type(b.get('version')) is not int or type(b.get('expected_version')) is not int:
                    raise APIError(400, 'version_required')
                result = e.rollback(b.get('activity_id'), b['version'], b['expected_version'], approver='admin')
            elif method == 'POST' and path in ('/api/admin/ai/generate', '/api/admin/ai/modify'):
                if not self.server.ai:
                    raise APIError(503, 'ai_not_configured', message='请接入同学乙的配置模块，或直接校验并发布 JSON 配置')
                if not isinstance(b.get('input_text'), str) or not b['input_text'].strip():
                    raise APIError(400, 'input_text_required')
                fn = getattr(self.server.ai, path.rsplit('/',1)[-1])
                from inspect import signature
                options = {'market_template': e.market_pack_template} if 'market_template' in signature(fn).parameters else {}
                result = fn(b, **options)  # adapter enforces its network timeout
                if result.get('config') is not None:
                    validate(result['config'], full=True)  # never publish AI drafts automatically
            else:
                raise APIError(404, 'not_found')
            self.send_json(200, result)
        except APIError as exc:
            if method == 'POST' and exc.status == 401:
                self.close_connection = True
            self.send_json(exc.status, exc.body)
        except (ValueError, TypeError, KeyError) as exc:
            self.send_json(400, {'error': 'invalid_request', 'message': str(exc)})
        except (BrokenPipeError, ConnectionResetError, TimeoutError):
            self.close_connection = True
        except Exception:
            import traceback
            traceback.print_exc(file=sys.stderr)
            self.send_json(500, {'error': 'internal_error'})


def make_server(engine, host='127.0.0.1', port=8000, reset_token='', admin_token='', origins=(), ai=None):
    s = Server((host,port), Handler)
    s.engine, s.reset_token, s.admin_token, s.origins, s.ai = engine, reset_token, admin_token, set(origins), ai
    return s


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--host', default='127.0.0.1')
    ap.add_argument('--port', type=int, default=8000)
    ap.add_argument('--config', default=str(ROOT/'configs/style_slot_v11.json'))
    ap.add_argument('--db', default=str(ROOT/'data/style_slot.sqlite3'))
    a = ap.parse_args()
    Path(a.db).parent.mkdir(parents=True, exist_ok=True)
    # Prevent two server processes from owning the same DB/config state.
    guard = open(str(a.db)+'.lock', 'a+b')
    try:
        if os.name == 'nt':
            import msvcrt
            guard.seek(0); guard.write(b'0'); guard.flush(); guard.seek(0)
            msvcrt.locking(guard.fileno(), msvcrt.LK_NBLCK, 1)
        else:
            import fcntl
            fcntl.flock(guard, fcntl.LOCK_EX | fcntl.LOCK_NB)
    except OSError:
        raise SystemExit('同一数据库已有服务运行，请停止旧进程或使用其他 --db')
    with open(a.config, encoding='utf-8') as f:
        config = json.load(f)
    engine = Engine(a.db, config, Catalog())
    module = os.environ.get('STYLE_SLOT_AI_MODULE')
    ai = importlib.import_module(module) if module else None
    srv = make_server(engine, a.host, a.port, os.environ.get('O4_RESET_TOKEN',''),
                      os.environ.get('STYLE_SLOT_ADMIN_TOKEN',''),
                      os.environ.get('STYLE_SLOT_CORS_ORIGINS','http://localhost:5173,http://127.0.0.1:5173').split(','), ai)
    print(f'Style Slot: http://{a.host}:{a.port} (SQLite WAL; single process; AI {"connected" if ai else "not configured"})', flush=True)
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        srv.server_close()
        engine.db.close()
        guard.close()


if __name__ == '__main__':
    main()
