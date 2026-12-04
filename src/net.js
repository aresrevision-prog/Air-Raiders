// Air Raiders — online crews via Supabase Realtime (broadcast + presence; no database tables, nothing stored)
import { createClient } from '@supabase/supabase-js';
const URL = 'https://lakjmdyzuqrwcncxybcw.supabase.co';
const KEY = 'sb_publishable__m0zTZ3-ThJVk0pktI65Ag_yDFPPD5s'; // publishable key: safe in the browser
let sb = null;
export function joinCrew(code, me, on) {
  sb = sb || createClient(URL, KEY, { realtime: { params: { eventsPerSecond: 20 } } });
  const ch = sb.channel('air-raiders:' + code.toLowerCase(), { config: { presence: { key: me.id }, broadcast: { self: false } } });
  ch.on('broadcast', { event: 'pos' }, ({ payload }) => on.pos(payload));
  ch.on('broadcast', { event: 'chat' }, ({ payload }) => on.chat(payload));
  ch.on('presence', { event: 'sync' }, () => on.roster(Object.values(ch.presenceState()).map(l => l[0])));
  ch.subscribe(async st => { if (st === 'SUBSCRIBED') await ch.track({ id: me.id, name: me.name, color: me.color }); on.status(st); });
  return { send: (event, payload) => ch.send({ type: 'broadcast', event, payload }), leave: () => sb.removeChannel(ch) };
}

// ---- always-online public world: shared sky (motherships), world chat, presence; auto-reconnect handled by caller ----
const client = () => (sb = sb || createClient(URL, KEY, { realtime: { params: { eventsPerSecond: 20 } } }));
export function joinWorld(me, on) {
  const ch = client().channel('air-raiders:world', { config: { presence: { key: me.id }, broadcast: { self: false } } });
  ch.on('broadcast', { event: 'ship' }, ({ payload }) => on.ship(payload));
  ch.on('broadcast', { event: 'spos' }, ({ payload }) => on.spos(payload));
  ch.on('broadcast', { event: 'wchat' }, ({ payload }) => on.chat(payload));
  ch.on('presence', { event: 'sync' }, () => on.roster(Object.values(ch.presenceState()).map(l => l[0])));
  ch.subscribe(async st => { if (st === 'SUBSCRIBED') await ch.track({ id: me.id, name: me.name, color: me.color }); on.status(st); });
  return { send: (event, payload) => ch.send({ type: 'broadcast', event, payload }), leave: () => client().removeChannel(ch) };
}
// global leaderboard (table air_raiders_leaderboard; scores are self-reported by clients)
export const submitScore = row => client().from('air_raiders_leaderboard').upsert({ ...row, updated_at: new Date().toISOString() });
export const topScores = async () => { const { data } = await client().from('air_raiders_leaderboard').select('name,rep,raids,day,ship').order('rep', { ascending: false }).limit(10); return data || []; };
