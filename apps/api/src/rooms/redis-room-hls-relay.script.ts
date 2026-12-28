import {
  ROOM_HLS_IDLE_MS, ROOM_HLS_MAX_SESSION_BYTES, ROOM_HLS_MAX_SESSION_FILES, ROOM_HLS_MAX_SESSIONS,
} from './room-hls-relay-store.js';

// One bounded hash keeps creation, expiry, replacement, and publication atomic.
// File values are binary and never decoded by Lua.
export const ROOM_HLS_REDIS_SCRIPT = `
local key = KEYS[1]
local action, room, id, owner, current, name, data = unpack(ARGV)
local time = redis.call('TIME')
local now = tonumber(time[1]) * 1000 + math.floor(tonumber(time[2]) / 1000)
local ids = cjson.decode(redis.call('HGET', key, 'ids') or '[]')
local function meta(id)
  local raw = redis.call('HGET', key, 's:' .. id)
  return raw and cjson.decode(raw) or nil
end
local function remove(id, session)
  if session then
    for file, _ in pairs(session.files) do redis.call('HDEL', key, 'f:' .. id .. ':' .. file) end
  end
  redis.call('HDEL', key, 's:' .. id)
end
local live = {}
for _, existing in ipairs(ids) do
  local session = meta(existing)
  if not session or now - session.touched >= ${ROOM_HLS_IDLE_MS} then
    remove(existing, session)
  else
    table.insert(live, existing)
  end
end
ids = live
local function saveIds()
  if #ids == 0 then redis.call('DEL', key)
  else redis.call('HSET', key, 'ids', cjson.encode(ids)) end
end
local function save(id, session)
  redis.call('HSET', key, 's:' .. id, cjson.encode(session))
  saveIds()
  redis.call('PEXPIRE', key, ${ROOM_HLS_IDLE_MS})
end
local function forget(id)
  local next = {}
  for _, existing in ipairs(ids) do if existing ~= id then table.insert(next, existing) end end
  ids = next
end
if action == 'create' then
  local next = {}
  for _, existing in ipairs(ids) do
    local session = meta(existing)
    if session and session.roomId == room then remove(existing, session)
    else table.insert(next, existing) end
  end
  ids = next
  if #ids >= ${ROOM_HLS_MAX_SESSIONS} then saveIds(); return {'capacity'} end
  table.insert(ids, id)
  save(id, {roomId=room, ownerId=owner, touched=now, bytes=0, published=false, files={}})
  return {'ok'}
end
local session = meta(id)
if not session or session.roomId ~= room or (action ~= 'discard' and session.ownerId ~= owner) then
  saveIds(); return {'missing'}
end
if action == 'remove' or action == 'discard' then
  remove(id, session); forget(id); saveIds(); return {'ok'}
end
if action == 'read' then
  saveIds()
  local bytes = redis.call('HGET', key, 'f:' .. id .. ':' .. name)
  if not bytes then return {'missing'} end
  return {'ok', bytes}
end
if action == 'prepare' then
  if not session.files['master.m3u8'] then saveIds(); return {'not-ready'} end
  session.published = true; session.touched = now; save(id, session); return {'ok'}
end
if session.published and current ~= '1' then saveIds(); return {'changed'} end
if action == 'inspect' then saveIds(); return {'ok'} end
if action ~= 'put' or not name or not data then saveIds(); return {'missing'} end
local track, sequence = string.match(name, '^segment%-(%d+)%-(%d+)%.m4s$')
local obsolete, removedBytes, count = {}, 0, 0
for file, size in pairs(session.files) do
  local oldTrack, oldSequence = string.match(file, '^segment%-(%d+)%-(%d+)%.m4s$')
  if track and oldTrack == track and tonumber(oldSequence) < tonumber(sequence) - 8 then
    table.insert(obsolete, file); removedBytes = removedBytes + size
  else count = count + 1 end
end
local size = string.len(data)
local previous = session.files[name] or 0
local total = session.bytes - removedBytes - previous + size
if not session.files[name] then count = count + 1 end
if total > ${ROOM_HLS_MAX_SESSION_BYTES} then saveIds(); return {'too-large'} end
if count > ${ROOM_HLS_MAX_SESSION_FILES} then saveIds(); return {'file-limit'} end
for _, file in ipairs(obsolete) do
  session.files[file] = nil; redis.call('HDEL', key, 'f:' .. id .. ':' .. file)
end
session.files[name] = size; session.bytes = total; session.touched = now
redis.call('HSET', key, 'f:' .. id .. ':' .. name, data)
save(id, session)
return {'ok'}
`;
