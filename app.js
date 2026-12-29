/* GymLog — personal workout tracker (offline PWA)
 * All data lives in localStorage on the device. Seed workouts extracted from
 * OneNote are loaded from data/seed.js and merged in on first run / version bump.
 */
(() => {
  'use strict';

  const STORE_KEY = 'gymlog.v1';
  const SYNC_KEY = 'gymlog.sync.v1';
  const SYNC_FILENAME = 'gymlog-data.json';
  const SEED = window.GYM_SEED || { version: 0, equipment: [], workouts: [], logs: [] };

  // ---------- Constants ----------
  const MAIN_LOG_TYPES = [
    { id: 'workout', name: 'Workout', emoji: '🏋️' },
    { id: 'run', name: 'Run', emoji: '🏃' },
    { id: 'cycle', name: 'Cycle', emoji: '🚴' },
    { id: 'grit', name: 'Grit', emoji: '🔥' },
    { id: 'bodypump', name: 'BodyPump', emoji: '💪' },
    { id: 'core', name: 'Core', emoji: '🎯' },
    { id: 'bodypump-heavy', name: 'BodyPump Heavy', emoji: '🦍' },
    { id: 'bodybalance', name: 'BodyBalance', emoji: '🧘' },
    { id: 'weighted-walk', name: 'Weighted Walk', emoji: '🎒' },
    { id: 'crosstrainer', name: 'Crosstrainer', emoji: '👟' },
    { id: 'strength-dev', name: 'Strength Development', emoji: '📈' },
    { id: 'functional', name: 'Functional Strength', emoji: '⚙️' },
  ];
  const HABIT_TYPES = [
    { id: 'dead-hang', name: 'Dead Hang', emoji: '👐' },
    { id: 'deep-squat', name: 'Deep Squat', emoji: '🧎' },
    { id: 'balance', name: 'Balance', emoji: '⚖️' },
    { id: 'back-walk', name: 'Back Walk', emoji: '🚶‍♂️' },
    { id: 'calf-raises', name: 'Calf Raises', emoji: '🦵' },
  ];
  const LOG_TYPES = [...MAIN_LOG_TYPES, ...HABIT_TYPES];
  const HABIT_TYPE_IDS = new Set(HABIT_TYPES.map(t => t.id));
  const isHabitLog = l => l && HABIT_TYPE_IDS.has(l.type);
  const TYPE = Object.fromEntries(LOG_TYPES.map(t => [t.id, t]));
  const DISTANCE_TYPES = new Set(['run']);
  const DISTANCE_ONLY_TYPES = new Set(['back-walk']);
  const DATE_ONLY_TYPES = new Set(['dead-hang', 'deep-squat', 'balance']);
  const NO_DURATION_TYPES = new Set(['dead-hang', 'deep-squat', 'balance', 'back-walk', 'calf-raises']);
  const RELEASE_ONLY_TYPES = new Set(['cycle', 'core', 'grit', 'bodybalance', 'crosstrainer']);
  const WEIGHT_ONLY_TYPES = new Set(['weighted-walk', 'calf-raises']);
  const NO_LIBRARY_TYPES = new Set(['cycle', 'core', 'grit', 'bodybalance', 'weighted-walk', 'crosstrainer', 'bodypump', 'bodypump-heavy', 'strength-dev', 'functional', 'dead-hang', 'deep-squat', 'balance', 'back-walk', 'calf-raises']);
  const PUMP_TYPES = new Set(['bodypump', 'bodypump-heavy']);
  const DEFAULT_LIFT_PBS = [];
  const DEFAULT_TRACKS = ['Warm-up', 'Squats', 'Chest', 'Back', 'Triceps', 'Biceps', 'Lunges', 'Shoulders'];
  const RELEASE_META = {
    cycle: { label: 'RPM Release', placeholder: 'e.g. RPM 104' },
    core: { label: 'Core Release', placeholder: 'e.g. Core 52' },
    grit: { label: 'Grit Release', placeholder: 'e.g. Grit 48' },
    bodybalance: { label: 'BodyBalance Release', placeholder: 'e.g. BodyBalance 104' },
    bodypump: { label: 'BodyPump Release (optional)', placeholder: 'e.g. BodyPump 130' },
    'bodypump-heavy': { label: 'Release / Track (optional)', placeholder: 'e.g. BodyPump Heavy 1' },
    'strength-dev': { label: 'Release / Workout (optional)', placeholder: 'e.g. Strength Development #4' },
    functional: { label: 'Release / Workout (optional)', placeholder: 'e.g. Functional Strength #3' },
  };
  const WORKOUT_SECTIONS = ['CrossFit Style', 'Kettlebells', 'Custom'];

  const CATEGORIES = ['Strength', 'HIIT / Circuit', 'Conditioning', 'Core', 'Cardio', 'Mobility', 'Class', 'Other'];
  const CAT_EMOJI = { 'Strength': '🏋️', 'HIIT / Circuit': '⚡', 'Conditioning': '🔥', 'Core': '🎯', 'Cardio': '❤️', 'Mobility': '🧘', 'Class': '👥', 'Other': '📝' };
  const RESULT_TYPES = {
    weights: 'Weights & reps per exercise',
    emom_split: 'EMOM rounds by weight (1 or 2 weights)',
    time: 'Time to complete (for time)',
    rounds: 'Rounds + reps (AMRAP)',
    reps: 'Total reps',
    distance: 'Distance',
    none: 'Just mark as done',
  };

  // ---------- Utils ----------
  const $ = s => document.querySelector(s);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const pad = n => String(n).padStart(2, '0');
  const dateStr = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const todayStr = () => dateStr(new Date());
  const parseDate = s => { const [y, m, d] = String(s).split('-').map(Number); return new Date(y, (m || 1) - 1, d || 1); };
  const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const MONTHS_FULL = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const fmtDate = s => {
    const d = parseDate(s);
    const yr = d.getFullYear() !== new Date().getFullYear() ? ' ' + d.getFullYear() : '';
    return `${DAYS[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]}${yr}`;
  };
  const fmtShort = s => { const d = parseDate(s); return `${d.getDate()} ${MONTHS[d.getMonth()]}${d.getFullYear() !== new Date().getFullYear() ? ' ' + String(d.getFullYear()).slice(2) : ''}`; };
  const fmtClock = sec => {
    sec = Math.round(sec || 0);
    const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
    return h ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
  };
  const fmtDur = sec => {
    if (!sec) return '';
    sec = Math.round(sec);
    if (sec % 60 !== 0) return fmtClock(sec);
    const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60);
    return h ? `${h}h ${pad(m)}m` : `${m} min`;
  };
  const num = v => {
    if (v === '' || v == null) return null;
    const n = parseFloat(String(v).replace(',', '.'));
    return isFinite(n) ? n : null;
  };
  const clean = n => (n == null ? '' : String(Math.round(n * 100) / 100));
  const s = v => (v == null ? '' : String(v));
  const clone = o => JSON.parse(JSON.stringify(o));
  const norm = n => String(n || '').trim().toLowerCase();

  function toast(msg) {
    const t = $('#toast');
    t.textContent = msg;
    t.classList.remove('hidden');
    clearTimeout(toast._t);
    toast._t = setTimeout(() => t.classList.add('hidden'), 2200);
  }

  // ---------- Storage ----------
  function blank() {
    return { seedVersion: 0, equipment: [], workouts: [], logs: [], deletedSeedIds: [], deletedIds: {}, prefs: {} };
  }

  function recordDelete(id) {
    if (!id) return;
    db.deletedIds = db.deletedIds || {};
    db.deletedIds[id] = Date.now();
  }

  // ---------- Cloud Sync (GitHub Gist) ----------
  function defaultSyncCfg() {
    return { token: '', gistId: '', lastSyncAt: 0, lastStatus: '', lastError: '', pendingPush: false };
  }
  function loadSyncCfg() {
    let c = null;
    try { c = JSON.parse(localStorage.getItem(SYNC_KEY)); } catch (e) { c = null; }
    return Object.assign(defaultSyncCfg(), c && typeof c === 'object' ? c : {});
  }
  let syncCfg = loadSyncCfg();
  function saveSyncCfg() {
    try { localStorage.setItem(SYNC_KEY, JSON.stringify(syncCfg)); } catch (e) {}
  }

  let syncInFlight = false;
  let syncAgain = false;
  let syncTimer = null;

  function scheduleSync(delayMs) {
    if (!syncCfg.token) return;
    clearTimeout(syncTimer);
    syncTimer = setTimeout(() => { syncNow({ interactive: false }); }, delayMs == null ? 1200 : delayMs);
  }

  function fmtSyncAgo(ts) {
    if (!ts) return 'never';
    const sec = Math.max(0, Math.round((Date.now() - ts) / 1000));
    if (sec < 45) return 'just now';
    const min = Math.round(sec / 60);
    if (min < 60) return `${min}m ago`;
    const hr = Math.round(min / 60);
    if (hr < 24) return `${hr}h ago`;
    const d = new Date(ts);
    return `${d.getDate()} ${MONTHS[d.getMonth()]} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }

  function syncBarHtml() {
    if (!syncCfg.token) {
      return `<button class="sync-bar warn" data-act="open-sync"><span>☁️ Cloud backup off — phone only</span><span class="sync-cta">Set up GitHub →</span></button>`;
    }
    if (syncInFlight) {
      return `<button class="sync-bar busy" data-act="sync-now"><span>☁️ Syncing with GitHub…</span><span class="sync-cta">Working</span></button>`;
    }
    if (syncCfg.lastStatus === 'error') {
      return `<button class="sync-bar err" data-act="open-sync"><span>⚠️ Cloud sync failed: ${esc(syncCfg.lastError || 'Check token')}</span><span class="sync-cta">Fix →</span></button>`;
    }
    if (syncCfg.lastStatus === 'offline' || syncCfg.pendingPush) {
      return `<button class="sync-bar warn" data-act="sync-now"><span>☁️ Changes waiting to back up</span><span class="sync-cta">Sync now</span></button>`;
    }
    return `<button class="sync-bar ok" data-act="sync-now"><span>☁️ Backed up to GitHub · ${esc(fmtSyncAgo(syncCfg.lastSyncAt))}</span><span class="sync-cta">↻ Sync</span></button>`;
  }

  function refreshSyncUi() {
    const v = cur() && cur().v;
    if (v === 'home' || v === 'more') render();
  }

  function serializeDbForCloud() {
    return JSON.stringify({ app: 'GymLog', schemaVersion: 1, data: db }, null, 1);
  }

  function itemTs(x) {
    return (x && (x.updatedAt || x.createdAt)) || 0;
  }

  function mergeById(localArr, remoteArr, deletedIds) {
    const map = new Map();
    const consider = (item) => {
      if (!item || !item.id) return;
      const delTs = deletedIds[item.id] || 0;
      const ts = itemTs(item);
      if (delTs && delTs >= ts) return;
      const prev = map.get(item.id);
      if (!prev) { map.set(item.id, clone(item)); return; }
      const prevTs = itemTs(prev);
      if (ts > prevTs) { map.set(item.id, clone(item)); return; }
      if (ts === prevTs && item.userEdited && !prev.userEdited) { map.set(item.id, clone(item)); }
    };
    for (const x of localArr || []) consider(x);
    for (const x of remoteArr || []) consider(x);
    return [...map.values()];
  }

  function mergeRemoteData(parsed) {
    const remote = (parsed && parsed.data && typeof parsed.data === 'object') ? parsed.data : parsed;
    if (!remote || !Array.isArray(remote.workouts) || !Array.isArray(remote.logs)) {
      throw new Error('Gist file does not contain valid GymLog data');
    }
    const before = JSON.stringify(db);

    const deletedIds = Object.assign({}, db.deletedIds || {});
    for (const [k, v] of Object.entries(remote.deletedIds || {})) {
      if (!deletedIds[k] || v > deletedIds[k]) deletedIds[k] = v;
    }
    const deletedSeedIds = [...new Set([...(db.deletedSeedIds || []), ...(remote.deletedSeedIds || [])])];

    const equipment = [...(db.equipment || [])];
    for (const e of remote.equipment || []) {
      if (!equipment.some(x => norm(x) === norm(e))) equipment.push(e);
    }

    const workouts = mergeById(db.workouts, remote.workouts, deletedIds);
    const logs = mergeById(db.logs, remote.logs, deletedIds);

    const prefs = Object.assign({}, db.prefs || {});
    const rPrefs = remote.prefs || {};

    // Merge Lift PBs
    const localPbs = Array.isArray(prefs.liftPbs) ? prefs.liftPbs : clone(SEED.liftPbs || DEFAULT_LIFT_PBS);
    const remotePbs = Array.isArray(rPrefs.liftPbs) ? rPrefs.liftPbs : [];
    const mergedPbs = mergeById(localPbs, remotePbs, deletedIds);
    if (mergedPbs.length) prefs.liftPbs = mergedPbs;

    // Merge hidden CrossFit PB IDs (newest update wins)
    const lCfTs = prefs.hiddenCfPbUpdatedAt || 0;
    const rCfTs = rPrefs.hiddenCfPbUpdatedAt || 0;
    if (Array.isArray(rPrefs.hiddenCfPbIds) && (rCfTs > lCfTs || (!Array.isArray(prefs.hiddenCfPbIds) && rPrefs.hiddenCfPbIds.length))) {
      prefs.hiddenCfPbIds = clone(rPrefs.hiddenCfPbIds);
      prefs.hiddenCfPbUpdatedAt = rCfTs;
    }

    // Merge track presets (BodyPump / BodyPump Heavy)
    const lTrTs = prefs.tracksUpdatedAt || 0;
    const rTrTs = rPrefs.tracksUpdatedAt || 0;
    for (const k of Object.keys(rPrefs)) {
      if (k.startsWith('tracks_') && Array.isArray(rPrefs[k])) {
        if (!Array.isArray(prefs[k]) || rTrTs > lTrTs) prefs[k] = clone(rPrefs[k]);
      }
    }
    if (rTrTs > lTrTs) prefs.tracksUpdatedAt = rTrTs;
    if ((rPrefs.lastExport || 0) > (prefs.lastExport || 0)) prefs.lastExport = rPrefs.lastExport;

    db.equipment = equipment;
    db.workouts = workouts;
    db.logs = logs;
    db.deletedIds = deletedIds;
    db.deletedSeedIds = deletedSeedIds;
    db.prefs = prefs;
    db.seedVersion = Math.max(db.seedVersion || 0, remote.seedVersion || 0);
    mergeSeed(db);

    // Ensure anything deleted in deletedIds stays removed even if mergeSeed ran
    db.workouts = db.workouts.filter(w => !(deletedIds[w.id] && deletedIds[w.id] >= itemTs(w)));
    db.logs = db.logs.filter(l => !(deletedIds[l.id] && deletedIds[l.id] >= itemTs(l)));

    return JSON.stringify(db) !== before;
  }

  function ghHeaders(token) {
    return {
      'Authorization': 'Bearer ' + token,
      'Accept': 'application/vnd.github+json',
    };
  }

  async function ghFetch(url, opts) {
    const o = opts || {};
    const method = (o.method || 'GET').toUpperCase();
    const finalUrl = method === 'GET' ? url + (url.includes('?') ? '&' : '?') + '_=' + Date.now() : url;
    const res = await fetch(finalUrl, o);
    if (!res.ok) {
      let detail = `HTTP ${res.status}`;
      try {
        const j = await res.json();
        if (j && j.message) detail = j.message;
      } catch (e) {}
      if (res.status === 401) detail = 'Invalid token (check or regenerate it)';
      else if (res.status === 403) detail = 'Token lacks "gist" permission';
      const err = new Error(detail);
      err.status = res.status;
      throw err;
    }
    return res.json();
  }

  async function findOrCreateGist(token) {
    const gists = await ghFetch('https://api.github.com/gists?per_page=100', { headers: ghHeaders(token) });
    const matches = (Array.isArray(gists) ? gists : [])
      .filter(g => g && g.files && g.files[SYNC_FILENAME])
      .sort((a, b) => String(b.updated_at || '').localeCompare(String(a.updated_at || '')));
    if (matches.length) return { id: matches[0].id, created: false };

    const created = await ghFetch('https://api.github.com/gists', {
      method: 'POST',
      headers: Object.assign({ 'Content-Type': 'application/json' }, ghHeaders(token)),
      body: JSON.stringify({
        description: 'GymLog automatic cloud backup',
        public: false,
        files: { [SYNC_FILENAME]: { content: serializeDbForCloud() } },
      }),
    });
    return { id: created.id, created: true };
  }

  async function syncNow(opts) {
    const o = opts || {};
    if (!syncCfg.token) return false;
    if (syncInFlight) { syncAgain = true; return false; }
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      syncCfg.lastStatus = 'offline';
      syncCfg.lastError = '';
      saveSyncCfg();
      refreshSyncUi();
      if (o.interactive) toast('Offline — will sync automatically when online');
      return false;
    }

    syncInFlight = true;
    syncAgain = false;
    refreshSyncUi();

    try {
      let createdFresh = false;
      if (!syncCfg.gistId) {
        const res = await findOrCreateGist(syncCfg.token);
        syncCfg.gistId = res.id;
        createdFresh = res.created;
        saveSyncCfg();
      }

      if (!createdFresh) {
        let gist;
        try {
          gist = await ghFetch(`https://api.github.com/gists/${encodeURIComponent(syncCfg.gistId)}`, { headers: ghHeaders(syncCfg.token) });
        } catch (e) {
          if (e && e.status === 404) {
            syncCfg.gistId = '';
            const res = await findOrCreateGist(syncCfg.token);
            syncCfg.gistId = res.id;
            createdFresh = res.created;
            saveSyncCfg();
            if (!createdFresh) {
              gist = await ghFetch(`https://api.github.com/gists/${encodeURIComponent(syncCfg.gistId)}`, { headers: ghHeaders(syncCfg.token) });
            }
          } else {
            throw e;
          }
        }

        if (gist) {
          const file = gist.files && gist.files[SYNC_FILENAME];
          let remoteContent = '';
          if (file) {
            if (file.truncated && file.raw_url) {
              const rawRes = await fetch(file.raw_url);
              if (!rawRes.ok) throw new Error(`Could not read Gist content (HTTP ${rawRes.status})`);
              remoteContent = await rawRes.text();
            } else {
              remoteContent = file.content || '';
            }
          }

          let localChanged = false;
          if (remoteContent && remoteContent.trim()) {
            try {
              const parsed = JSON.parse(remoteContent);
              localChanged = mergeRemoteData(parsed);
            } catch (parseErr) {
              throw new Error('Cloud backup file is corrupted: ' + parseErr.message);
            }
          }

          if (localChanged) save({ skipSync: true });

          const mergedPayload = serializeDbForCloud();
          if (o.forcePush || syncCfg.pendingPush || mergedPayload !== remoteContent) {
            await ghFetch(`https://api.github.com/gists/${encodeURIComponent(syncCfg.gistId)}`, {
              method: 'PATCH',
              headers: Object.assign({ 'Content-Type': 'application/json' }, ghHeaders(syncCfg.token)),
              body: JSON.stringify({
                description: 'GymLog automatic cloud backup',
                files: { [SYNC_FILENAME]: { content: mergedPayload } },
              }),
            });
          }

          if (localChanged) render();
        }
      }

      syncCfg.lastSyncAt = Date.now();
      syncCfg.lastStatus = 'ok';
      syncCfg.lastError = '';
      syncCfg.pendingPush = false;
      saveSyncCfg();
      syncInFlight = false;
      refreshSyncUi();
      if (o.interactive) toast('☁️ Synced with GitHub!');
      if (syncAgain) { syncAgain = false; scheduleSync(400); }
      return true;
    } catch (e) {
      syncCfg.lastStatus = 'error';
      syncCfg.lastError = (e && e.message) || 'Sync failed';
      saveSyncCfg();
      syncInFlight = false;
      refreshSyncUi();
      if (o.interactive) toast('⚠️ ' + syncCfg.lastError);
      return false;
    }
  }

  function mergeSeed(d, force) {
    if (!force && (d.seedVersion || 0) >= (SEED.version || 0)) return;
    if (!((SEED.workouts || []).length || (SEED.logs || []).length || (SEED.equipment || []).length || (SEED.liftPbs || []).length)) return;
    const del = new Set(d.deletedSeedIds || []);
    for (const e of SEED.equipment || []) {
      if (!d.equipment.some(x => norm(x) === norm(e))) d.equipment.push(e);
    }
    const seedWorkouts = SEED.workouts || [];
    if (seedWorkouts.length) {
      const seedWorkoutIds = new Set(seedWorkouts.map(w => w.id));
      d.workouts = d.workouts.filter(w => w.source !== 'onenote' || w.userEdited || seedWorkoutIds.has(w.id));
      for (const w of seedWorkouts) {
        if (del.has(w.id)) continue;
        const i = d.workouts.findIndex(x => x.id === w.id);
        if (i < 0) d.workouts.push(clone(w));
        else if (!d.workouts[i].userEdited) d.workouts[i] = clone(w);
      }
    }
    const seedLogs = SEED.logs || [];
    if (seedLogs.length) {
      const seedLogIds = new Set(seedLogs.map(l => l.id));
      d.logs = d.logs.filter(l => l.source !== 'onenote' || l.userEdited || seedLogIds.has(l.id));
      for (const l of seedLogs) {
        if (del.has(l.id)) continue;
        const i = d.logs.findIndex(x => x.id === l.id);
        if (i < 0) d.logs.push(clone(l));
        else if (!d.logs[i].userEdited) d.logs[i] = clone(l);
      }
    }
    // Migrate any existing Skip, Jump, Push (n Rounds) logs to the split 5 / 10 round workouts
    for (const l of d.logs) {
      if (l.workoutId === 'on-combo-skip-jump-push') {
        const is5 = String(l.modality || l.notes || '').includes('5');
        l.workoutId = is5 ? 'on-sjp-5' : 'on-sjp-10';
        l.title = is5 ? 'Skip, Jump, Push (5 Rounds)' : 'Skip, Jump, Push (10 Rounds)';
        l.modality = null;
      }
    }
    d.prefs = d.prefs || {};
    if (!Array.isArray(d.prefs.liftPbs) || !d.prefs.liftPbs.length) {
      d.prefs.liftPbs = clone(SEED.liftPbs || DEFAULT_LIFT_PBS);
    }
    d.seedVersion = SEED.version || 0;
  }

  function load() {
    let d = null;
    try { d = JSON.parse(localStorage.getItem(STORE_KEY)); } catch (e) { d = null; }
    if (!d || typeof d !== 'object') d = blank();
    const b = blank();
    for (const k of Object.keys(b)) if (d[k] == null) d[k] = b[k];
    mergeSeed(d);
    return d;
  }

  let db = load();
  function save(opts) {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(db)); }
    catch (e) { alert('Could not save data: ' + e.message); }
    if (!(opts && opts.skipSync) && syncCfg.token) {
      syncCfg.pendingPush = true;
      saveSyncCfg();
      scheduleSync(1200);
    }
  }
  save({ skipSync: true });
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});

  // ---------- Queries ----------
  const workoutById = id => db.workouts.find(w => w.id === id);
  const sortLogs = arr => [...arr].sort((a, b) => b.date.localeCompare(a.date) || (b.createdAt || 0) - (a.createdAt || 0));
  const logsSorted = () => sortLogs(db.logs);
  const logsForWorkout = id => sortLogs(db.logs.filter(l => l.workoutId === id));

  function workoutSectionKey(w) {
    const sec = norm(w && w.section);
    const pg = norm(w && w.sourcePage);
    if (sec.includes('kettle') || pg.includes('kb')) return 'kettlebells';
    if (sec.includes('crossfit') || pg.includes('crossfit')) return 'crossfit';
    return 'custom';
  }
  function workoutSectionLabel(w) {
    const k = workoutSectionKey(w);
    return k === 'kettlebells' ? 'Kettlebells' : k === 'crossfit' ? 'CrossFit Style' : 'Custom';
  }
  function workoutSectionBadge(w) {
    const k = workoutSectionKey(w);
    if (k === 'kettlebells') return '<span class="sec-badge kb">🔔 Kettlebells</span>';
    if (k === 'crossfit') return '<span class="sec-badge cf">🏋️ CrossFit Style</span>';
    return '<span class="sec-badge custom">✨ Custom</span>';
  }

  function logTitle(l) {
    const w = l.workoutId && workoutById(l.workoutId);
    const wName = w ? w.name : l.title;
    if (l.type === 'workout') return wName || 'Workout';
    const t = TYPE[l.type];
    const base = t ? t.name : (l.title || l.type);
    const extra = l.release || (wName && wName !== base ? wName : '');
    return extra ? `${base} · ${extra}` : base;
  }
  const logEmoji = l => (TYPE[l.type] || TYPE.workout).emoji;

  function paceText(l) {
    if (!l.distanceKm || !l.durationSec) return '';
    if (l.type === 'cycle') return `${clean(l.distanceKm / (l.durationSec / 3600))} km/h`;
    return `${fmtClock(l.durationSec / l.distanceKm)} /km`;
  }

  function resultText(r) {
    if (!r) return '';
    if (r.kind === 'time') return `⏱ ${fmtClock(r.sec)}`;
    if (r.kind === 'rounds') return `${r.rounds} rounds${r.reps ? ' + ' + r.reps + ' reps' : ''}`;
    if (r.kind === 'reps') return `${r.reps} reps`;
    if (r.kind === 'weight') return `${clean(r.kg)}kg`;
    if (r.kind === 'emom_split') {
      const p1 = r.w1 != null ? `${clean(r.w1)}kg${r.r1 != null ? ' (' + clean(r.r1) + ' rds)' : ''}` : '';
      const p2 = r.w2 != null ? `${clean(r.w2)}kg${r.r2 != null ? ' (' + clean(r.r2) + ' rds)' : ''}` : '';
      return [p1, p2].filter(Boolean).join(' / ');
    }
    if (r.kind === 'text') return r.text;
    return '';
  }

  function logSummary(l) {
    const parts = [];
    if (l.release && !logTitle(l).includes(l.release)) parts.push(l.release);
    if (l.modality) parts.push(l.modality === 'Ski-Erg' ? '⛷️ Ski-Erg' : l.modality === 'Rower' ? '🚣 Rower' : l.modality);
    if (l.distanceKm) parts.push(`${clean(l.distanceKm)} km`);
    if (l.durationSec) parts.push(DISTANCE_TYPES.has(l.type) ? fmtClock(l.durationSec) : fmtDur(l.durationSec));
    const p = paceText(l); if (p) parts.push(p);
    const r = resultText(l.result); if (r) parts.push(r);
    if (l.exercises && l.exercises.length && !r) {
      const ws = l.exercises.flatMap(e => (e.sets || []).map(x => x.w)).filter(x => x != null);
      if (ws.length) parts.push(`${clean(Math.max(...ws))}kg`);
      else parts.push(`${l.exercises.length} exercise${l.exercises.length > 1 ? 's' : ''}`);
    }
    if (l.tracks && l.tracks.some(t => t.w != null) && !parts.length) parts.push(`${l.tracks.filter(t => t.w != null).length} tracks`);
    if (l.rpe) parts.push(`RPE ${l.rpe}`);
    if (!parts.length && l.notes) parts.push(l.notes.length > 42 ? l.notes.slice(0, 40) + '…' : l.notes);
    return parts.join(' · ');
  }

  function setsText(sets) {
    const groups = [];
    for (const st of sets || []) {
      const g = groups[groups.length - 1];
      if (g && g.w === st.w && g.r === st.r) g.n++;
      else groups.push({ w: st.w, r: st.r, n: 1 });
    }
    return groups.map(g => {
      if (g.r == null && g.n === 1 && g.w != null) return `${clean(g.w)}kg`;
      const reps = g.r != null ? `${g.n}×${clean(g.r)}` : `${g.n} set${g.n > 1 ? 's' : ''}`;
      return g.w != null ? `${reps} @ ${clean(g.w)}kg` : reps;
    }).join(', ');
  }

  function exerciseHistory(name) {
    const key = norm(name);
    if (!key) return [];
    const out = [];
    for (const l of logsSorted()) {
      for (const e of l.exercises || []) {
        if (norm(e.name) !== key) continue;
        const sets = (e.sets || []).filter(x => x.w != null || x.r != null);
        if (sets.length) out.push({ date: l.date, sets, logId: l.id });
      }
    }
    return out; // newest first
  }
  const maxW = sets => { const ws = sets.map(x => x.w).filter(x => x != null); return ws.length ? Math.max(...ws) : null; };

  function allExerciseNames() {
    const set = new Map();
    for (const w of db.workouts) for (const e of w.exercises || []) if (e.name) set.set(norm(e.name), e.name.trim());
    for (const l of db.logs) for (const e of l.exercises || []) if (e.name) set.set(norm(e.name), e.name.trim());
    return [...set.values()].sort((a, b) => a.localeCompare(b));
  }

  function parsePresc(p) {
    const m = /(\d+)\s*[x×]\s*(\d+)/i.exec(p || '');
    return m ? { sets: +m[1], reps: +m[2] } : null;
  }

  function bestLogForWorkout(w, logs) {
    let best = null, bestV = null;
    for (const l of logs) {
      let v = null;
      if (w.resultType === 'time' && l.result && l.result.kind === 'time') v = -l.result.sec;
      else if (w.resultType === 'rounds' && l.result && l.result.kind === 'rounds') v = l.result.rounds * 1000 + (l.result.reps || 0);
      else if (w.resultType === 'reps' && l.result && l.result.kind === 'reps') v = l.result.reps;
      else if (w.resultType === 'emom_split' && l.result && l.result.kind === 'emom_split') {
        const w1 = l.result.w1 || 0, r1 = l.result.r1 || 20;
        const w2 = l.result.w2 || 0, r2 = l.result.r2 || 0;
        v = Math.max(w1, w2) * 1000 + (w1 >= w2 ? r1 : r2);
      }
      else if (w.resultType === 'distance' && l.distanceKm) v = l.distanceKm;
      if (v != null && (bestV == null || v > bestV)) { bestV = v; best = l; }
    }
    return best;
  }

  function pbLogId(w, logs) {
    const best = bestLogForWorkout(w, logs);
    return logs.length > 1 && best ? best.id : null;
  }

  function spark(vals) {
    if (vals.length < 2) return '';
    const W = 300, H = 60, P = 6;
    const mn = Math.min(...vals), mx = Math.max(...vals), rng = mx - mn || 1;
    const pts = vals.map((v, i) => [P + (i * (W - 2 * P)) / (vals.length - 1), H - P - ((v - mn) / rng) * (H - 2 * P)]);
    return `<svg class="spark" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none">
      <polyline style="fill:none;stroke:#ff6b35;stroke-width:2.5;vector-effect:non-scaling-stroke" points="${pts.map(p => p.map(n => n.toFixed(1)).join(',')).join(' ')}"/>
      ${pts.map(p => `<circle cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="3" style="fill:#ffb347"/>`).join('')}
    </svg>`;
  }

  function startOfWeek(d) {
    const x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
    const off = (x.getDay() + 6) % 7; // Monday = 0
    x.setDate(x.getDate() - off);
    return x;
  }

  // ---------- Navigation ----------
  let stack = [{ v: 'home' }];
  let topAction = null;
  const cur = () => stack[stack.length - 1];
  function go(state) { stack.push(state); render(); window.scrollTo(0, 0); }
  function back() { if (stack.length > 1) stack.pop(); render(); }
  function switchTab(t, extra) { stack = [Object.assign({ v: t }, extra || {})]; render(); window.scrollTo(0, 0); }

  function render() {
    const st = cur();
    const fn = VIEWS[st.v];
    if (!fn) { stack = [{ v: 'home' }]; return render(); }
    const r = fn(st);
    if (!r) { stack.pop(); return render(); }
    $('#viewTitle').textContent = r.title;
    $('#view').innerHTML = r.html;
    $('#btnBack').classList.toggle('hidden', false);
    $('#btnBack').classList.toggle('invisible', stack.length <= 1);
    topAction = r.action || null;
    const tb = $('#btnTopAction');
    tb.classList.toggle('invisible', !topAction);
    if (topAction) { tb.textContent = topAction.icon || '＋'; tb.setAttribute('aria-label', topAction.label || 'Add'); }
    document.querySelectorAll('.tabbar button').forEach(b => b.classList.toggle('active', b.dataset.tab === stack[0].v));
  }

  // ---------- Views ----------
  function rowHtml({ act, data, emoji, title, sub, right }) {
    const attrs = Object.entries(data || {}).map(([k, v]) => `data-${k}="${esc(v)}"`).join(' ');
    return `<button class="row" data-act="${act}" ${attrs}>
      <div class="badge-ico">${emoji}</div>
      <div class="grow"><div class="title">${title}</div>${sub ? `<div class="sub">${sub}</div>` : ''}</div>
      ${right || '<span class="chev">›</span>'}
    </button>`;
  }

  function logRow(l, opts) {
    const o = opts || {};
    const sub = [o.noDate ? '' : fmtDate(l.date), esc(logSummary(l))].filter(Boolean).join(' · ');
    return rowHtml({ act: 'open-log', data: { id: l.id }, emoji: logEmoji(l), title: esc(o.title || logTitle(l)) + (o.pb ? ' <span class="pb">🏆 PB</span>' : ''), sub });
  }

  function renderHome() {
    const now = new Date();
    const wk = startOfWeek(now);
    const wkStr = dateStr(wk);
    const monthPrefix = todayStr().slice(0, 7);
    const mainLogs = db.logs.filter(l => !isHabitLog(l));
    const weekLogs = mainLogs.filter(l => l.date >= wkStr);
    const monthLogs = mainLogs.filter(l => l.date.startsWith(monthPrefix));
    const weekMin = Math.round(weekLogs.reduce((a, l) => a + (l.durationSec || 0), 0) / 60);
    const dayHas = new Set(mainLogs.map(l => l.date));
    const tdy = todayStr();
    let strip = '';
    for (let i = 0; i < 7; i++) {
      const d = new Date(wk); d.setDate(wk.getDate() + i);
      const ds = dateStr(d);
      strip += `<div><div class="d">${DAYS[d.getDay()][0]}</div><div class="dot ${dayHas.has(ds) ? 'on' : ''} ${ds === tdy ? 'today' : ''}">${d.getDate()}</div></div>`;
    }
    const recent = logsSorted().filter(l => !isHabitLog(l)).slice(0, 5);
    const lastExport = db.prefs.lastExport || 0;
    const needBackup = !syncCfg.token && db.logs.some(l => l.source !== 'onenote') && Date.now() - lastExport > 1000 * 60 * 60 * 24 * 21;

    const html = `
      <div class="stats">
        <div class="stat"><div class="v">${weekLogs.length}</div><div class="l">This week</div></div>
        <div class="stat"><div class="v">${weekMin}</div><div class="l">Mins this wk</div></div>
        <div class="stat"><div class="v">${monthLogs.length}</div><div class="l">${MONTHS[now.getMonth()]} sessions</div></div>
      </div>
      <div class="week-strip">${strip}</div>
      ${syncBarHtml()}

      <div class="section-title">Log a session</div>
      <div class="type-grid">
        ${MAIN_LOG_TYPES.map(t => `<button class="type-btn ${t.id === 'workout' ? 'primary' : ''}" data-act="log" data-type="${t.id}"><span class="e">${t.emoji}</span>${esc(t.name)}</button>`).join('')}
      </div>

      ${needBackup ? `<div class="card" style="margin-top:14px;border-color:rgba(255,179,71,.4)"><b>☁️ Protect your workout history</b><p class="muted small">Your logs are stored only on this phone and can be cleared by iOS updates. Connect automatic GitHub cloud backup (free) or export a file.</p><div class="btn-row"><button class="btn primary" data-act="open-sync">Set up GitHub Sync</button><button class="btn" data-act="export">Export file</button></div></div>` : ''}

      <div class="section-title">Recent sessions</div>
      ${recent.length ? `<div class="list">${recent.map(l => logRow(l)).join('')}</div>` : `<div class="empty">No sessions yet — tap a button above to log one.</div>`}
    `;
    return { title: 'Today', html, action: { icon: '＋', label: 'Log session', fn: () => openLogForm({ type: 'workout' }) } };
  }

  function workoutSub(w) {
    const parts = [];
    if (w.exercises && w.exercises.length) parts.push(`${w.exercises.length} exercise${w.exercises.length > 1 ? 's' : ''}`);
    if (w.equipment && w.equipment.length) parts.push(w.equipment.slice(0, 3).join(', ') + (w.equipment.length > 3 ? '…' : ''));
    const logs = logsForWorkout(w.id);
    if (logs.length) parts.push(`${logs.length}× · Last: ${fmtShort(logs[0].date)}`);
    return esc(parts.join(' · '));
  }

  function workoutRowHtml(w) {
    const secKey = workoutSectionKey(w);
    const ico = secKey === 'kettlebells' ? '🔔' : (CAT_EMOJI[w.category] || '🏋️');
    return rowHtml({
      act: 'open-workout', data: { id: w.id }, emoji: ico,
      title: `${esc(w.name)} ${workoutSectionBadge(w)}`, sub: workoutSub(w),
    });
  }

  function workoutListHtml(st) {
    const q = norm(st.q);
    let list = db.workouts.filter(w => {
      if (st.sec && workoutSectionKey(w) !== st.sec) return false;
      if (st.cat && w.category !== st.cat) return false;
      if (st.eq && !(w.equipment || []).some(e => norm(e) === norm(st.eq))) return false;
      if (q) {
        const hay = [w.name, w.category, w.section, w.sourcePage, w.description, ...(w.equipment || []), ...(w.exercises || []).map(e => e.name)].join(' ').toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    list.sort((a, b) => a.name.localeCompare(b.name));
    if (!list.length) return `<div class="empty">${db.workouts.length ? 'No workouts match.' : 'No workouts yet. Tap ＋ to add one.'}</div>`;
    if (!st.sec && !q) {
      const groups = [
        { key: 'crossfit', title: '🏋️ CrossFit Style (OneNote)', items: list.filter(w => workoutSectionKey(w) === 'crossfit') },
        { key: 'kettlebells', title: '🔔 Kettlebells (KB Workouts 2026)', items: list.filter(w => workoutSectionKey(w) === 'kettlebells') },
        { key: 'custom', title: '✨ Custom Workouts', items: list.filter(w => workoutSectionKey(w) === 'custom') },
      ].filter(g => g.items.length > 0);
      if (groups.length > 1) {
        return groups.map(g => `
          <div class="wsec-head ${g.key}">${g.title} <span>${g.items.length}</span></div>
          <div class="list" style="margin-bottom:14px">${g.items.map(workoutRowHtml).join('')}</div>
        `).join('');
      }
    }
    return `<div class="list">${list.map(workoutRowHtml).join('')}</div>`;
  }

  function renderWorkouts(st) {
    const cfCount = db.workouts.filter(w => workoutSectionKey(w) === 'crossfit').length;
    const kbCount = db.workouts.filter(w => workoutSectionKey(w) === 'kettlebells').length;
    const cuCount = db.workouts.filter(w => workoutSectionKey(w) === 'custom').length;
    const cats = [...new Set(db.workouts.map(w => w.category).filter(Boolean))].sort();
    const eqs = [...new Set(db.workouts.flatMap(w => w.equipment || []))].sort((a, b) => a.localeCompare(b));
    const html = `
      <div class="seg" style="margin-bottom:10px">
        <button class="${!st.sec ? 'on' : ''}" data-act="wsec" data-sec="">All (${db.workouts.length})</button>
        <button class="${st.sec === 'crossfit' ? 'on' : ''}" data-act="wsec" data-sec="crossfit">🏋️ CrossFit (${cfCount})</button>
        <button class="${st.sec === 'kettlebells' ? 'on' : ''}" data-act="wsec" data-sec="kettlebells">🔔 Kettlebells (${kbCount})</button>
        ${cuCount ? `<button class="${st.sec === 'custom' ? 'on' : ''}" data-act="wsec" data-sec="custom">✨ Custom (${cuCount})</button>` : ''}
      </div>
      <input class="search" type="search" placeholder="Search workouts, exercises, equipment…" value="${esc(st.q || '')}" data-input="wsearch" />
      ${cats.length > 1 ? `<div class="scroll-chips">
        <button class="chip ${!st.cat ? 'on' : ''}" data-act="wcat" data-cat="">All categories</button>
        ${cats.map(c => `<button class="chip ${st.cat === c ? 'on' : ''}" data-act="wcat" data-cat="${esc(c)}">${esc(c)}</button>`).join('')}
      </div>` : ''}
      ${eqs.length ? `<div class="scroll-chips">
        <button class="chip eq ${!st.eq ? 'on' : ''}" data-act="weq" data-eq="">Any equipment</button>
        ${eqs.map(e => `<button class="chip eq ${norm(st.eq) === norm(e) ? 'on' : ''}" data-act="weq" data-eq="${esc(e)}">${esc(e)}</button>`).join('')}
      </div>` : ''}
      <div id="wlist">${workoutListHtml(st)}</div>
    `;
    return { title: 'Workouts', html, action: { icon: '＋', label: 'Add workout', fn: () => openWorkoutForm() } };
  }

  function renderWorkoutDetail(st) {
    const w = workoutById(st.id);
    if (!w) return null;
    const logs = logsForWorkout(w.id);
    const pb = pbLogId(w, logs);

    const exHtml = (w.exercises || []).map(e => {
      const hist = exerciseHistory(e.name);
      const last = hist[0];
      const weights = hist.map(h => maxW(h.sets)).filter(x => x != null);
      const best = weights.length ? Math.max(...weights) : null;
      const series = hist.slice().reverse().map(h => maxW(h.sets)).filter(x => x != null);
      return `<li>
        <div class="exn">${esc(e.name)}</div>
        ${e.presc ? `<div class="exp">${esc(e.presc)}</div>` : ''}
        ${e.note ? `<div class="exnote">${esc(e.note)}</div>` : ''}
        ${last ? `<div class="exlast">Last: ${esc(setsText(last.sets))} · ${fmtShort(last.date)}${best != null ? ` &nbsp;·&nbsp; Best: ${clean(best)}kg` : ''}</div>` : ''}
        ${series.length >= 2 ? spark(series.slice(-20)) : ''}
      </li>`;
    }).join('');

    const html = `
      <div class="card">
        <h3>${esc(w.name)} ${workoutSectionBadge(w)}${w.source === 'onenote' ? '<span class="source-tag">OneNote</span>' : ''}</h3>
        <div class="muted small">${esc(w.category || 'Other')} · ${esc(RESULT_TYPES[w.resultType] || RESULT_TYPES.weights)}${w.sourcePage ? ` · ${esc(w.sourcePage)}` : ''}</div>
        ${w.description ? `<p class="desc" style="margin-top:10px">${esc(w.description)}</p>` : ''}
      </div>

      <div class="section-title">Equipment</div>
      <div class="card">${(w.equipment || []).length ? `<div class="chips">${w.equipment.map(e => `<span class="chip eq static">${esc(e)}</span>`).join('')}</div>` : '<span class="muted">No equipment needed</span>'}</div>

      ${(w.exercises || []).length ? `<div class="section-title">Exercises</div><div class="card"><ul class="ex-list">${exHtml}</ul></div>` : ''}

      <button class="btn primary block" data-act="log-workout" data-id="${esc(w.id)}" style="margin-top:6px">▶ Log this workout</button>

      <div class="section-title">Previous results (${logs.length})</div>
      ${logs.length ? `<div class="list">${logs.map(l => logRow(l, { title: fmtDate(l.date), noDate: true, pb: l.id === pb })).join('')}</div>` : '<div class="empty">Not logged yet.</div>'}

      ${w.sourceNotes ? `<div class="section-title">Original OneNote notes</div><div class="card"><details><summary class="muted small">Show extracted notes${w.sourcePage ? ' — ' + esc(w.sourcePage) : ''}</summary><p class="desc small" style="margin-top:8px">${esc(w.sourceNotes)}</p></details></div>` : ''}

      <div class="btn-row">
        <button class="btn" data-act="edit-workout" data-id="${esc(w.id)}">✏️ Edit</button>
        <button class="btn danger" data-act="delete-workout" data-id="${esc(w.id)}">🗑 Delete</button>
      </div>
    `;
    return { title: w.name, html, action: { icon: '✏️', label: 'Edit workout', fn: () => openWorkoutForm(w.id) } };
  }

  function shiftYm(ym, delta) {
    const [y, m] = String(ym).split('-').map(Number);
    const d = new Date(y, (m || 1) - 1 + delta, 1);
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
  }

  function renderHistory(st) {
    const presentTypes = new Set(db.logs.map(l => l.type));
    const mainCount = db.logs.filter(l => !isHabitLog(l)).length;
    let logs = logsSorted();
    if (st.type) logs = logs.filter(l => l.type === st.type);
    else logs = logs.filter(l => !isHabitLog(l));

    const tdy = todayStr();
    const curYm = tdy.slice(0, 7);
    if (!st.ym) {
      const hasCur = logs.some(l => l.date.startsWith(curYm));
      st.ym = hasCur || !logs.length ? curYm : logs[0].date.slice(0, 7);
    }
    const [calY, calM] = st.ym.split('-').map(Number);
    const firstDay = new Date(calY, calM - 1, 1);
    const daysInMonth = new Date(calY, calM, 0).getDate();
    const startOffset = (firstDay.getDay() + 6) % 7; // Mon = 0 .. Sun = 6

    const byDate = new Map();
    for (const l of logs) {
      if (!byDate.has(l.date)) byDate.set(l.date, []);
      byDate.get(l.date).push(l);
    }
    const monthLogs = logs.filter(l => l.date.startsWith(st.ym));

    if (!st.selDate || !st.selDate.startsWith(st.ym)) {
      if (st.ym === curYm && byDate.has(tdy)) st.selDate = tdy;
      else if (monthLogs.length) st.selDate = monthLogs[0].date;
      else st.selDate = st.ym === curYm ? tdy : `${st.ym}-01`;
    }

    let cells = '';
    for (let i = 0; i < startOffset; i++) cells += `<div class="cal-cell empty-cell"></div>`;
    for (let d = 1; d <= daysInMonth; d++) {
      const ds = `${st.ym}-${pad(d)}`;
      const dLogs = byDate.get(ds) || [];
      const classes = ['cal-cell'];
      if (dLogs.length) classes.push('has');
      if (ds === tdy) classes.push('today');
      if (ds === st.selDate) classes.push('sel');
      const emojis = dLogs.slice(0, 3).map(l => logEmoji(l)).join('');
      cells += `<button class="${classes.join(' ')}" data-act="cal-day" data-date="${ds}">
        <span class="cal-num">${d}</span>
        <span class="cal-dots">${emojis}${dLogs.length > 3 ? `<span class="cal-more">+${dLogs.length - 3}</span>` : ''}</span>
      </button>`;
    }

    const selLogs = byDate.get(st.selDate) || [];
    const selDayHtml = `
      <div class="card day-card">
        <div class="day-card-head">
          <div>
            <div class="day-card-title">📅 ${fmtDate(st.selDate)}</div>
            <div class="muted small">${selLogs.length ? `${selLogs.length} session${selLogs.length > 1 ? 's' : ''} logged` : 'No sessions logged on this day'}</div>
          </div>
          <button class="btn primary small-btn" data-act="log-date" data-date="${esc(st.selDate)}">＋ Log on day</button>
        </div>
        ${selLogs.length ? `<div class="list" style="margin-top:10px">${selLogs.map(l => logRow(l, { noDate: true })).join('')}</div>` : ''}
      </div>
    `;

    let summary = '';
    if (st.type && DISTANCE_TYPES.has(st.type) && logs.length) {
      const total = logs.reduce((a, l) => a + (l.distanceKm || 0), 0);
      const longest = Math.max(0, ...logs.map(l => l.distanceKm || 0));
      const paced = logs.filter(l => l.distanceKm && l.durationSec);
      const bestPace = paced.length ? `${fmtClock(Math.min(...paced.map(l => l.durationSec / l.distanceKm)))} /km` : '';
      summary = `<div class="stats" style="margin-bottom:10px">
        <div class="stat"><div class="v">${clean(total)}</div><div class="l">Total km</div></div>
        <div class="stat"><div class="v">${clean(longest)}</div><div class="l">Longest km</div></div>
        <div class="stat"><div class="v" style="font-size:1.05rem;padding:6px 0">${bestPace || '–'}</div><div class="l">Best pace</div></div>
      </div>`;
    }

    const mode = st.hmode || 'month';
    let body = '';
    if (mode === 'month') {
      const monthDays = [...new Set(monthLogs.map(l => l.date))].sort((a, b) => b.localeCompare(a));
      if (monthDays.length) {
        body = monthDays.map(ds => {
          const dLogs = byDate.get(ds) || [];
          return `<div class="day-group-head" data-act="cal-day" data-date="${ds}">
            <span>${fmtDate(ds)}</span>
            <span class="muted small">${dLogs.length} session${dLogs.length > 1 ? 's' : ''}</span>
          </div>
          <div class="list" style="margin-bottom:10px">${dLogs.map(l => logRow(l, { noDate: true })).join('')}</div>`;
        }).join('');
      } else {
        body = `<div class="empty">No sessions in ${MONTHS_FULL[calM - 1]} ${calY}. Use ‹ / › to browse other months or switch to All History below.</div>`;
      }
    } else {
      let lastMonth = '';
      for (const l of logs) {
        const m = l.date.slice(0, 7);
        if (m !== lastMonth) {
          if (lastMonth) body += '</div>';
          const d = parseDate(l.date);
          body += `<div class="month-head">${MONTHS_FULL[d.getMonth()]} ${d.getFullYear()}</div><div class="list">`;
          lastMonth = m;
        }
        body += logRow(l);
      }
      if (lastMonth) body += '</div>';
    }

    const html = `
      <div class="scroll-chips">
        <button class="chip ${!st.type ? 'on' : ''}" data-act="htype" data-type="">All (${mainCount})</button>
        ${LOG_TYPES.filter(t => presentTypes.has(t.id)).map(t => `<button class="chip ${st.type === t.id ? 'on' : ''}" data-act="htype" data-type="${t.id}">${t.emoji} ${esc(t.name)}</button>`).join('')}
      </div>
      ${summary}

      <div class="card cal-card">
        <div class="cal-head">
          <button class="icon-btn cal-nav" data-act="cal-prev" aria-label="Previous month">‹</button>
          <div class="cal-title">
            <div>${MONTHS_FULL[calM - 1]} ${calY}</div>
            <div class="muted small">${monthLogs.length} session${monthLogs.length === 1 ? '' : 's'} this month</div>
          </div>
          <div style="display:flex;gap:6px;align-items:center">
            <button class="chip" data-act="cal-today">Today</button>
            <button class="icon-btn cal-nav" data-act="cal-next" aria-label="Next month">›</button>
          </div>
        </div>
        <div class="cal-dow">
          <span>Mon</span><span>Tue</span><span>Wed</span><span>Thu</span><span>Fri</span><span>Sat</span><span>Sun</span>
        </div>
        <div class="cal-grid">${cells}</div>
      </div>

      ${selDayHtml}

      <div class="seg" style="margin:14px 0 10px">
        <button class="${mode === 'month' ? 'on' : ''}" data-act="hmode" data-mode="month">Day-by-day in ${MONTHS[calM - 1]} (${monthLogs.length})</button>
        <button class="${mode === 'all' ? 'on' : ''}" data-act="hmode" data-mode="all">All history (${logs.length})</button>
      </div>

      ${body || '<div class="empty">No sessions logged yet.</div>'}
    `;
    return { title: 'History', html, action: { icon: '＋', label: 'Log session', fn: () => openLogForm({ type: st.type || 'workout', date: st.selDate }) } };
  }

  function renderLogDetail(st) {
    const l = db.logs.find(x => x.id === st.id);
    if (!l) return null;
    const w = l.workoutId && workoutById(l.workoutId);
    const kv = [];
    kv.push(['Date', fmtDate(l.date)]);
    kv.push(['Type', `${logEmoji(l)} ${(TYPE[l.type] || {}).name || l.type}`]);
    if (l.release) {
      const rm = RELEASE_META[l.type];
      kv.push([rm ? rm.label.replace(' (optional)', '') : 'Release', esc(l.release)]);
    }
    if (w || (l.title && l.title !== (TYPE[l.type] || {}).name && l.title !== l.release)) {
      kv.push(['Workout', w ? `<a href="#" data-act="open-workout" data-id="${esc(w.id)}" style="color:var(--accent)">${esc(w.name)}</a>` : esc(l.title)]);
    }
    if (l.modality) kv.push([w && w.modalityLabel ? w.modalityLabel : 'Option', esc(l.modality)]);
    if (l.durationSec) kv.push(['Duration', DISTANCE_TYPES.has(l.type) ? fmtClock(l.durationSec) : fmtDur(l.durationSec)]);
    if (l.distanceKm) kv.push(['Distance', `${clean(l.distanceKm)} km`]);
    const p = paceText(l); if (p) kv.push([l.type === 'cycle' ? 'Avg speed' : 'Avg pace', p]);
    if (l.elevationM) kv.push(['Elevation', `${clean(l.elevationM)} m`]);
    if (l.avgHr) kv.push(['Avg HR', `${clean(l.avgHr)} bpm`]);
    if (l.result) kv.push(['Result', esc(resultText(l.result))]);
    if (l.rpe) kv.push(['Effort (RPE)', `${l.rpe}/10`]);
    if (l.source === 'onenote') kv.push(['Source', 'Imported from OneNote']);

    const html = `
      <div class="card"><div class="kv">${kv.map(([k, v]) => `<div class="k">${k}</div><div>${v}</div>`).join('')}</div></div>
      ${(l.exercises || []).length ? `<div class="section-title">Exercises</div><div class="card"><ul class="ex-list">
        ${l.exercises.map(e => `<li><div class="exn">${esc(e.name)}</div>${e.sets && e.sets.length ? `<div class="exp">${esc(setsText(e.sets))}</div>` : ''}${e.note ? `<div class="exnote">${esc(e.note)}</div>` : ''}</li>`).join('')}
      </ul></div>` : ''}
      ${(l.tracks || []).some(t => t.w != null) ? `<div class="section-title">Weights used</div><div class="card"><div class="kv">
        ${l.tracks.filter(t => t.w != null).map(t => `<div class="k">${esc(t.name)}</div><div>${clean(t.w)} kg</div>`).join('')}
      </div></div>` : ''}
      ${l.notes ? `<div class="section-title">Notes</div><div class="card"><p class="desc">${esc(l.notes)}</p></div>` : ''}
      <div class="btn-row">
        <button class="btn" data-act="edit-log" data-id="${esc(l.id)}">✏️ Edit</button>
        <button class="btn" data-act="repeat-log" data-id="${esc(l.id)}">🔁 Do again</button>
      </div>
      <button class="btn danger block" style="margin-top:8px" data-act="delete-log" data-id="${esc(l.id)}">🗑 Delete session</button>
    `;
    return { title: logTitle(l), html, action: { icon: '✏️', label: 'Edit session', fn: () => openLogForm({ logId: l.id }) } };
  }

  function getLiftPbs() {
    if (!Array.isArray(db.prefs.liftPbs) || !db.prefs.liftPbs.length) {
      db.prefs.liftPbs = JSON.parse(JSON.stringify(DEFAULT_LIFT_PBS));
    }
    return db.prefs.liftPbs;
  }

  function daysBetween(d1, d2) {
    const a = new Date(d1 + 'T00:00:00');
    const b = new Date(d2 + 'T00:00:00');
    return Math.round((b - a) / 86400000);
  }

  function dateDaysAgo(n) {
    const d = new Date();
    d.setDate(d.getDate() - n);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  function renderPbs(st) {
    const today = todayStr();
    const cutoff14 = dateDaysAgo(13); // last 14 days inclusive of today
    const cutoff30 = dateDaysAgo(29); // last 30 days inclusive of today
    const allLogs = logsSorted();

    // 1. Notices: Dead Hang, Back Walk, Calf Raises
    const noticesHtml = HABIT_TYPES.map(ht => {
      const logs = allLogs.filter(l => l.type === ht.id);
      const last = logs[0] || null;
      const count14 = logs.filter(l => l.date >= cutoff14 && l.date <= today).length;
      const count30 = logs.filter(l => l.date >= cutoff30 && l.date <= today).length;

      let lastLabel = 'Never';
      let lastSub = 'No entries yet';
      let statusCls = 'status-due';
      if (last) {
        const diff = daysBetween(last.date, today);
        if (diff <= 0) { lastLabel = 'Today'; statusCls = 'status-good'; }
        else if (diff === 1) { lastLabel = 'Yesterday'; statusCls = 'status-good'; }
        else if (diff <= 4) { lastLabel = `${diff}d ago`; statusCls = 'status-good'; }
        else if (diff <= 10) { lastLabel = `${diff}d ago`; statusCls = 'status-warn'; }
        else { lastLabel = `${diff}d ago`; statusCls = 'status-due'; }

        const valStr = ht.id === 'back-walk' && last.distanceKm != null
          ? ` · ${clean(last.distanceKm)} km`
          : ht.id === 'calf-raises' && last.result && last.result.kg != null
            ? ` · ${clean(last.result.kg)} kg`
            : '';
        lastSub = `${fmtShort(last.date)}${valStr}`;
      }

      const quickBtn = DATE_ONLY_TYPES.has(ht.id)
        ? `<div style="display:flex;gap:6px">
            <button class="btn" style="padding:7px 11px;font-size:13px" data-act="quick-date-only" data-type="${ht.id}" title="1-tap log ${esc(ht.name)} for today">✓ Today</button>
            <button class="btn primary" style="padding:7px 12px;font-size:13px" data-act="log" data-type="${ht.id}">＋ Log</button>
          </div>`
        : `<button class="btn primary" style="padding:7px 12px;font-size:13px" data-act="log" data-type="${ht.id}">＋ Log</button>`;

      const recentPills = logs.slice(0, 5).map(l => {
        const detail = ht.id === 'back-walk' && l.distanceKm != null
          ? ` (${clean(l.distanceKm)}km)`
          : ht.id === 'calf-raises' && l.result && l.result.kg != null
            ? ` (${clean(l.result.kg)}kg)`
            : '';
        return `<button class="chip" style="padding:4px 9px;font-size:11px" data-act="open-log" data-id="${esc(l.id)}">${fmtShort(l.date)}${esc(detail)}</button>`;
      }).join('');

      return `
        <div class="notice-card">
          <div class="notice-head">
            <div class="notice-title">
              <span class="emoji">${ht.emoji}</span>
              <div>
                <div>${esc(ht.name)}</div>
                <div class="muted" style="font-size:11px;font-weight:500">${esc(lastSub)}</div>
              </div>
            </div>
            ${quickBtn}
          </div>
          <div class="notice-stats">
            <div class="notice-stat ${statusCls}">
              <div class="ns-val">${esc(lastLabel)}</div>
              <div class="ns-lbl">Last Done</div>
            </div>
            <div class="notice-stat">
              <div class="ns-val">${count14}</div>
              <div class="ns-lbl">Last 2 Weeks</div>
            </div>
            <div class="notice-stat">
              <div class="ns-val">${count30}</div>
              <div class="ns-lbl">Last Month</div>
            </div>
          </div>
          ${recentPills ? `<div class="chips" style="margin-top:8px">${recentPills}</div>` : ''}
        </div>
      `;
    }).join('');

    // 2. Lift PBs
    const liftPbs = getLiftPbs();
    const liftCards = liftPbs.map(p => `
      <div class="pb-card" data-act="edit-lift-pb" data-id="${esc(p.id)}">
        <span class="pb-edit-hint">✏️</span>
        <div class="pb-name">${esc(p.name)}</div>
        <div class="pb-val">${clean(p.kg)}<span class="pb-unit">kg</span></div>
        ${p.date ? `<div class="pb-sub">${fmtShort(p.date)}${p.notes ? ' · ' + esc(p.notes) : ''}</div>` : (p.notes ? `<div class="pb-sub">${esc(p.notes)}</div>` : '')}
      </div>
    `).join('');

    // 3. CrossFit Workout PBs with Show / Hide options
    const cfWorkouts = db.workouts
      .filter(w => workoutSectionKey(w) === 'crossfit')
      .sort((a, b) => a.name.localeCompare(b.name));

    const hiddenIds = new Set(Array.isArray(db.prefs.hiddenCfPbIds) ? db.prefs.hiddenCfPbIds : []);
    const showCfConfig = !!st.showCfConfig;

    const cfItems = cfWorkouts.map(w => {
      const wLogs = logsForWorkout(w.id);
      const best = bestLogForWorkout(w, wLogs);
      let pbStr = null;
      let pbDate = null;
      let pbLog = best;
      if (best && best.result) {
        pbStr = resultText(best.result) + (best.modality ? ` (${best.modality})` : '');
        pbDate = best.date;
      } else if (best && best.durationSec) {
        pbStr = fmtDuration(best.durationSec);
        pbDate = best.date;
      }
      return { w, wLogs, best: pbLog, pbStr, pbDate, hidden: hiddenIds.has(w.id) };
    });

    const visibleCf = cfItems.filter(x => !x.hidden);

    const cfConfigHtml = showCfConfig ? `
      <div class="card" style="margin-bottom:10px;padding:12px">
        <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px">
          <div style="font-weight:600;font-size:13px">Choose CrossFit workouts to show</div>
          <div style="display:flex;gap:6px">
            <button class="chip" style="padding:3px 9px;font-size:11px" data-act="cf-pb-show-all">All</button>
            <button class="chip" style="padding:3px 9px;font-size:11px" data-act="cf-pb-show-logged">Logged only</button>
          </div>
        </div>
        <div class="chips">
          ${cfItems.map(x => `<button class="chip ${!x.hidden ? 'on' : ''}" data-act="toggle-cf-pb" data-id="${esc(x.w.id)}">${!x.hidden ? '✓ ' : ''}${esc(x.w.name)}${x.pbStr ? ` (${esc(x.pbStr)})` : ''}</button>`).join('')}
        </div>
      </div>
    ` : '';

    const cfListHtml = visibleCf.length ? `<div class="list">${visibleCf.map(x => `
      <div class="row" data-act="open-workout" data-id="${esc(x.w.id)}">
        <div class="badge-ico">🔥</div>
        <div class="grow">
          <div class="title">${esc(x.w.name)}</div>
          <div class="sub">${x.pbDate ? `Set ${fmtDate(x.pbDate)} · ${x.wLogs.length} session${x.wLogs.length === 1 ? '' : 's'}` : 'No result logged yet'}</div>
        </div>
        <div class="right">
          ${x.pbStr ? `<div class="cf-pb-val">🏆 ${esc(x.pbStr)}</div>` : `<span class="muted small">–</span>`}
        </div>
      </div>
    `).join('')}</div>` : `<div class="empty">${cfWorkouts.length ? 'All CrossFit workouts are hidden. Tap “Show / Hide” above to choose which ones to display.' : 'No CrossFit workouts yet — connect GitHub Sync to load your library.'}</div>`;

    const html = `
      <div class="pb-head-row" style="margin-top:4px">
        <div class="section-title" style="margin:0">📌 Notices — Extra Activities</div>
        <span class="muted" style="font-size:11px">Excluded from session totals</span>
      </div>
      ${noticesHtml}

      <div class="pb-head-row">
        <div class="section-title" style="margin:0">🏋️ Lift PBs</div>
        <button class="chip" style="padding:4px 10px;font-size:12px" data-act="add-lift-pb">＋ Add lift</button>
      </div>
      ${liftPbs.length ? `<div class="pb-grid">${liftCards}</div>` : `<div class="empty">No lift PBs yet — tap “＋ Add lift” or connect GitHub Sync.</div>`}

      <div class="pb-head-row">
        <div class="section-title" style="margin:0">🔥 CrossFit Workout PBs (${visibleCf.length}/${cfWorkouts.length})</div>
        <button class="chip ${showCfConfig ? 'on' : ''}" style="padding:4px 10px;font-size:12px" data-act="toggle-cf-config">⚙️ Show / Hide</button>
      </div>
      ${cfConfigHtml}
      ${cfListHtml}
    `;

    return { title: 'PBs & Notices', html, action: null };
  }

  function renderMore() {
    const lastExport = db.prefs.lastExport ? new Date(db.prefs.lastExport).toLocaleDateString() : 'never';
    const mainLogs = db.logs.filter(l => !isHabitLog(l));
    const habitLogs = db.logs.filter(l => isHabitLog(l));

    const syncStatusCls = !syncCfg.token ? 'warn'
      : syncCfg.lastStatus === 'error' ? 'err'
      : (syncCfg.lastStatus === 'offline' || syncCfg.pendingPush) ? 'warn'
      : 'ok';
    const syncStatusText = !syncCfg.token ? 'Not connected'
      : syncInFlight ? 'Syncing with GitHub…'
      : syncCfg.lastStatus === 'error' ? `Error: ${syncCfg.lastError || 'Check token'}`
      : syncCfg.lastStatus === 'offline' ? 'Offline — changes queued'
      : syncCfg.pendingPush ? 'Changes waiting to sync'
      : `Synced · ${fmtSyncAgo(syncCfg.lastSyncAt)}`;

    const syncCard = syncCfg.token ? `
      <div class="card">
        <div class="sync-status-row ${syncStatusCls}">
          <span><b>${esc(syncStatusText)}</b></span>
          ${syncCfg.gistId ? `<a href="https://gist.github.com/${encodeURIComponent(syncCfg.gistId)}" target="_blank" rel="noopener" style="color:var(--blue);text-decoration:none;font-weight:700;font-size:0.8rem">View Gist ↗</a>` : ''}
        </div>
        <p class="muted small" style="margin-top:0">Every workout, edit, and PB is automatically backed up to your private GitHub Gist and merged across devices. Keep your token saved in iPhone Passwords so you can restore in one tap after any iOS update.</p>
        <div class="btn-row">
          <button class="btn primary" data-act="sync-now">🔄 Sync now</button>
          <button class="btn" data-act="open-sync">⚙️ Settings</button>
        </div>
      </div>
    ` : `
      <div class="card" style="border-color:rgba(255,179,71,.4)">
        <p class="muted small" style="margin-top:0"><b>Recommended:</b> Automatically back up every workout to a private GitHub Gist so iOS updates can never wipe your history, and stay synced between iPhone &amp; PC.</p>
        <button class="btn primary block" data-act="open-sync">☁️ Set up GitHub Cloud Sync</button>
      </div>
    `;

    const html = `
      <div class="section-title">☁️ Cloud Sync (GitHub Gist)</div>
      ${syncCard}

      <div class="section-title">Library</div>
      <div class="list">
        ${rowHtml({ act: 'open-equipment', emoji: '🧰', title: 'Equipment', sub: `${db.equipment.length} items` })}
      </div>

      <div class="section-title">Manual File Backup</div>
      <div class="card">
        <p class="muted small" style="margin-top:0">Export or import a local JSON snapshot anytime (Files / iCloud Drive). Last file export: <b>${esc(lastExport)}</b>.</p>
        <div class="btn-row">
          <button class="btn" data-act="export">⬆️ Export</button>
          <button class="btn" data-act="import">⬇️ Import</button>
        </div>
      </div>

      <div class="section-title">Stats</div>
      <div class="card"><div class="kv">
        <div class="k">Workouts in library</div><div>${db.workouts.length}</div>
        <div class="k">Sessions logged</div><div>${mainLogs.length}${habitLogs.length ? ` <span class="muted small">(+${habitLogs.length} extra activities)</span>` : ''}</div>
        <div class="k">First session</div><div>${mainLogs.length ? fmtDate(sortLogs(mainLogs).slice(-1)[0].date) : '–'}</div>
      </div></div>

      ${(SEED.workouts || []).length ? `
      <div class="section-title">OneNote workouts</div>
      <div class="card">
        <p class="muted small" style="margin-top:0">${(SEED.workouts || []).length} workouts were imported from your “Workouts - Antigravity” OneNote section. If you deleted any, you can bring them back.</p>
        <button class="btn block" data-act="restore-seed">♻️ Restore deleted OneNote workouts</button>
      </div>` : ''}

      <div class="section-title">Install on iPhone</div>
      <div class="card small muted">Open this page in <b>Safari</b> → tap the <b>Share</b> button → <b>Add to Home Screen</b>. GymLog then opens full-screen and works offline.</div>
    `;
    return { title: 'More', html, action: null };
  }

  function renderEquipment() {
    const items = [...db.equipment].sort((a, b) => a.localeCompare(b));
    const html = items.length ? `<div class="list">${items.map(e => {
      const n = db.workouts.filter(w => (w.equipment || []).some(x => norm(x) === norm(e))).length;
      return `<div class="row" style="cursor:default">
        <div class="badge-ico">🧰</div>
        <div class="grow" data-act="eq-workouts" data-eq="${esc(e)}" style="cursor:pointer"><div class="title">${esc(e)}</div><div class="sub">Used in ${n} workout${n === 1 ? '' : 's'}</div></div>
        <button class="mini-btn del" data-act="eq-del" data-eq="${esc(e)}" aria-label="Delete">✕</button>
      </div>`;
    }).join('')}</div>` : '<div class="empty">No equipment yet. Tap ＋ to add.</div>';
    return { title: 'Equipment', html, action: { icon: '＋', label: 'Add equipment', fn: addEquipmentPrompt } };
  }

  const VIEWS = { home: renderHome, workouts: renderWorkouts, pbs: renderPbs, history: renderHistory, more: renderMore, workout: renderWorkoutDetail, log: renderLogDetail, equipment: renderEquipment };

  function addEquipmentPrompt() {
    const name = (prompt('New equipment name (e.g. Kettlebell 16kg):') || '').trim();
    if (!name) return;
    if (db.equipment.some(e => norm(e) === norm(name))) { toast('Already in the list'); return; }
    db.equipment.push(name); save(); render(); toast('Equipment added');
  }

  // ---------- Bottom sheet ----------
  let sheet = null;
  function openSheet(cfg) {
    sheet = cfg;
    $('#sheetTitle').textContent = cfg.title;
    $('#sheetSave').textContent = cfg.saveLabel || 'Save';
    $('#sheetSave').disabled = false;
    $('#sheetBody').innerHTML = '';
    renderSheet();
    $('#sheet').classList.remove('hidden');
    $('#sheetBackdrop').classList.remove('hidden');
    document.body.style.overflow = 'hidden';
    $('#sheetBody').scrollTop = 0;
  }
  function renderSheet() {
    if (!sheet) return;
    const body = $('#sheetBody');
    const top = body.scrollTop;
    body.innerHTML = sheet.render(sheet.state);
    body.scrollTop = top;
  }
  function closeSheet() {
    sheet = null;
    $('#sheet').classList.add('hidden');
    $('#sheetBackdrop').classList.add('hidden');
    document.body.style.overflow = '';
  }
  function setPath(obj, path, val) {
    const parts = path.split('.');
    let o = obj;
    for (let i = 0; i < parts.length - 1; i++) o = o[/^\d+$/.test(parts[i]) ? +parts[i] : parts[i]];
    const last = parts[parts.length - 1];
    o[/^\d+$/.test(last) ? +last : last] = val;
  }

  // ---------- Log form ----------
  function lastLogOfType(type) { return logsSorted().find(l => l.type === type); }

  function exercisesFromWorkout(w) {
    return (w.exercises || []).map(e => ({
      name: e.name,
      presc: e.presc || '',
      note: '',
      sets: [{ w: '', r: '' }]
    }));
  }

  function newLogState(opts) {
    const o = opts || {};
    const f = {
      id: null, type: o.type || 'workout', date: o.date || todayStr(), workoutId: o.workoutId || '', title: '', release: '', modality: '',
      durMin: '', durH: '', durM: '', durS: '', distance: '', elev: '', hr: '', rpe: '', notes: '',
      resMin: '', resSec: '', resRounds: '', resReps: '', resTotal: '',
      w1: '', r1: '20', w2: '', r2: '', bulkW: '', walkWeight: '',
      exercises: [], tracks: [], showEx: false, showDesc: false,
    };
    const src = o.logId ? db.logs.find(l => l.id === o.logId) : o.repeatId ? db.logs.find(l => l.id === o.repeatId) : null;
    if (src) {
      if (o.logId) { f.id = src.id; f.date = src.date; f.notes = src.notes || ''; f.rpe = s(src.rpe); }
      f.type = src.type; f.workoutId = src.workoutId || ''; f.title = src.title || ''; f.release = src.release || ''; f.modality = src.modality || '';
      const d = src.durationSec || 0;
      if (o.logId && d) {
        f.durMin = clean(d / 60);
        f.durH = String(Math.floor(d / 3600) || ''); f.durM = String(Math.floor((d % 3600) / 60)); f.durS = String(d % 60);
      } else if (o.repeatId && d && !DISTANCE_TYPES.has(f.type)) {
        f.durMin = clean(d / 60);
      }
      if (o.logId) { f.distance = s(src.distanceKm); f.elev = s(src.elevationM); f.hr = s(src.avgHr); }
      const r = src.result;
      if (o.logId && r) {
        if (r.kind === 'time') { f.resMin = String(Math.floor(r.sec / 60)); f.resSec = String(r.sec % 60); }
        if (r.kind === 'rounds') { f.resRounds = s(r.rounds); f.resReps = s(r.reps); }
        if (r.kind === 'reps') f.resTotal = s(r.reps);
        if (r.kind === 'weight') f.walkWeight = s(r.kg);
        if (r.kind === 'emom_split') { f.w1 = s(r.w1); f.r1 = s(r.r1 != null ? r.r1 : 20); f.w2 = s(r.w2); f.r2 = s(r.r2); }
      } else if (o.repeatId && r && r.kind === 'weight') {
        f.walkWeight = s(r.kg);
      }
      if (o.logId) {
        f.exercises = (src.exercises || []).map(e => ({ name: e.name, presc: '', note: e.note || '', sets: (e.sets || []).map(x => ({ w: s(x.w), r: s(x.r) })) }));
        f.tracks = (src.tracks || []).map(t => ({ name: t.name, w: s(t.w) }));
      } else {
        const w = workoutById(f.workoutId);
        f.exercises = w && w.resultType !== 'emom_split' ? exercisesFromWorkout(w) : (src.exercises || []).map(e => ({ name: e.name, presc: '', note: '', sets: (e.sets || []).map(() => ({ w: '', r: '' })) }));
        f.tracks = (src.tracks || []).map(t => ({ name: t.name, w: '' }));
      }
      f.showEx = f.exercises.length > 0;
    } else {
      const w = workoutById(f.workoutId);
      if (w) {
        if (w.resultType !== 'emom_split') { f.exercises = exercisesFromWorkout(w); f.showEx = true; }
        if ((w.modalities || []).length && !f.modality) f.modality = w.modalities[0];
      }
    }
    if (PUMP_TYPES.has(f.type) && !f.tracks.length) f.tracks = defaultTracks(f.type);
    return f;
  }

  function defaultTracks(type) {
    const last = lastLogOfType(type);
    const names = last && last.tracks && last.tracks.length ? last.tracks.map(t => t.name) : (db.prefs['tracks_' + type] || DEFAULT_TRACKS);
    return names.map(n => ({ name: n, w: '' }));
  }

  function lastTrackWeight(type, name, excludeId) {
    for (const l of logsSorted()) {
      if (l.type !== type || l.id === excludeId) continue;
      const t = (l.tracks || []).find(x => norm(x.name) === norm(name));
      if (t && t.w != null) return t.w;
    }
    return null;
  }

  function previousReleasesForType(type) {
    const seen = new Set();
    const out = [];
    for (const l of logsSorted()) {
      if (l.type !== type || !l.release) continue;
      const k = norm(l.release);
      if (!seen.has(k)) { seen.add(k); out.push(l.release.trim()); }
    }
    return out;
  }

  function renderLogForm(f) {
    const isDist = DISTANCE_TYPES.has(f.type);
    const isDistOnly = DISTANCE_ONLY_TYPES.has(f.type);
    const isDateOnly = DATE_ONLY_TYPES.has(f.type);
    const noDuration = NO_DURATION_TYPES.has(f.type);
    const isReleaseOnly = RELEASE_ONLY_TYPES.has(f.type);
    const isWeightOnly = WEIGHT_ONLY_TYPES.has(f.type);
    const hasLibrarySelector = f.type === 'workout';
    const isPump = PUMP_TYPES.has(f.type);
    const w = hasLibrarySelector ? workoutById(f.workoutId) : null;
    const rt = w ? w.resultType : null;
    const workouts = [...db.workouts].sort((a, b) => a.name.localeCompare(b.name));
    const exNames = allExerciseNames();
    const relMeta = RELEASE_META[f.type];
    const prevReleases = relMeta ? previousReleasesForType(f.type) : [];

    let pace = '';
    const dsec = (num(f.durH) || 0) * 3600 + (num(f.durM) || 0) * 60 + (num(f.durS) || 0);
    const dist = num(f.distance);
    if (isDist && dist && dsec) pace = `Avg pace: ${fmtClock(dsec / dist)} /km`;

    let h = `
      <div class="field"><label>Session type</label>
        <select data-bind="type" data-rerender="type">${LOG_TYPES.map(x => `<option value="${x.id}" ${x.id === f.type ? 'selected' : ''}>${x.emoji} ${esc(x.name)}</option>`).join('')}</select>
      </div>
      <div class="field"><label>Date</label><input type="date" data-bind="date" value="${esc(f.date)}" /></div>
    `;

    if (isDateOnly) {
      h += `
        <div class="field" style="margin-top:10px"><label>Notes (optional)</label><textarea data-bind="notes" placeholder="Optional notes…">${esc(f.notes)}</textarea></div>
        ${f.id ? `<button class="btn danger block" data-act="delete-log-form">Delete session</button>` : ''}
      `;
      return h;
    }

    if (isDistOnly) {
      const prevDists = [...new Set(logsSorted().filter(l => l.type === f.type && l.distanceKm != null).map(l => clean(l.distanceKm)))];
      h += `
        <div class="field"><label>Distance (km)</label>
          <input inputmode="decimal" data-bind="distance" value="${esc(f.distance)}" placeholder="e.g. 0.5" />
          ${prevDists.length ? `<div class="hint">Recent: ${prevDists.slice(0, 4).map(dVal => `<button type="button" class="chip" style="padding:2px 8px;margin:2px 2px 0 0" data-act="pick-distance" data-d="${esc(dVal)}">${esc(dVal)}km</button>`).join('')}</div>` : ''}
        </div>
        <div class="field" style="margin-top:10px"><label>Notes (optional)</label><textarea data-bind="notes" placeholder="Optional notes…">${esc(f.notes)}</textarea></div>
        ${f.id ? `<button class="btn danger block" data-act="delete-log-form">Delete session</button>` : ''}
      `;
      return h;
    }

    if (hasLibrarySelector) {
      h += `<div class="field"><label>Workout</label>
        <select data-bind="workoutId" data-rerender="workout">
          <option value="">— Choose a workout —</option>
          ${workouts.map(x => `<option value="${esc(x.id)}" ${x.id === f.workoutId ? 'selected' : ''}>[${workoutSectionKey(x) === 'kettlebells' ? 'KB' : workoutSectionKey(x) === 'crossfit' ? 'CF' : 'Custom'}] ${esc(x.name)}</option>`).join('')}
        </select>
        ${!w ? `<input style="margin-top:8px" placeholder="…or type a one-off workout name" data-bind="title" value="${esc(f.title)}" />` : ''}
      </div>`;
      if (w && (w.description || (w.equipment || []).length)) {
        h += `<div class="card" style="padding:10px 12px">
          <details ${f.showDesc ? 'open' : ''} data-act="toggle-desc"><summary class="small" style="color:var(--accent2);cursor:pointer">📖 How to do “${esc(w.name)}”</summary>
          ${w.description ? `<p class="desc small">${esc(w.description)}</p>` : ''}
          ${(w.equipment || []).length ? `<div class="chips" style="margin-top:6px">${w.equipment.map(e => `<span class="chip eq static">${esc(e)}</span>`).join('')}</div>` : ''}
          </details></div>`;
      }
      if (w && (w.modalities || []).length) {
        const mLabel = w.modalityLabel || 'Option / Variant';
        h += `<div class="field"><label>${esc(mLabel)}</label>
          <div class="seg">${w.modalities.map(m => `<button type="button" class="${f.modality === m ? 'on' : ''}" data-act="pick-modality" data-mod="${esc(m)}">${m === 'Ski-Erg' ? '⛷️ ' : m === 'Rower' ? '🚣 ' : ''}${esc(m)}</button>`).join('')}</div>
        </div>`;
      }
    }

    if (isDist || rt === 'distance') {
      h += `<div class="two">
        <div class="field"><label>Distance (km)</label><input inputmode="decimal" data-bind="distance" data-live="1" value="${esc(f.distance)}" placeholder="5.0" /></div>
        ${isDist ? `<div class="field"><label>Avg heart rate</label><input inputmode="numeric" data-bind="hr" value="${esc(f.hr)}" placeholder="optional" /></div>` : '<div></div>'}
      </div>`;
    }

    if (!noDuration) {
      if (isDist) {
        h += `<div class="field"><label>Time (h : m : s)</label><div class="three">
            <input inputmode="numeric" data-bind="durH" data-live="1" value="${esc(f.durH)}" placeholder="h" />
            <input inputmode="numeric" data-bind="durM" data-live="1" value="${esc(f.durM)}" placeholder="min" />
            <input inputmode="numeric" data-bind="durS" data-live="1" value="${esc(f.durS)}" placeholder="sec" />
          </div><div class="hint" id="paceHint">${pace}</div></div>`;
      } else {
        const defPlaceholder = f.type === 'grit' || f.type === 'core' ? '30' : f.type !== 'workout' ? '45' : 'e.g. 40';
        h += `<div class="field"><label>Duration (minutes)</label><input inputmode="decimal" data-bind="durMin" value="${esc(f.durMin)}" placeholder="${defPlaceholder}" /></div>`;
      }
    }

    if (relMeta) {
      h += `<div class="field"><label>${esc(relMeta.label)}</label>
        <input list="rellist" data-bind="release" value="${esc(f.release)}" placeholder="${esc(relMeta.placeholder)}" />
        ${prevReleases.length ? `<datalist id="rellist">${prevReleases.map(r => `<option value="${esc(r)}"></option>`).join('')}</datalist>` : ''}
        ${prevReleases.length ? `<div class="hint">Recent: ${prevReleases.slice(0, 4).map(r => `<button class="chip" style="padding:2px 8px;margin:2px 2px 0 0" data-act="pick-release" data-rel="${esc(r)}">${esc(r)}</button>`).join('')}</div>` : ''}
      </div>`;
    }

    if (isReleaseOnly) {
      h += `
        <div class="field" style="margin-top:10px"><label>Notes (optional)</label><textarea data-bind="notes" placeholder="Optional notes…">${esc(f.notes)}</textarea></div>
        ${f.id ? `<button class="btn danger block" data-act="delete-log-form">Delete session</button>` : ''}
      `;
      return h;
    }

    if (isWeightOnly) {
      const prevWeights = [...new Set(logsSorted().filter(l => l.type === f.type && l.result && l.result.kind === 'weight' && l.result.kg != null).map(l => clean(l.result.kg)))];
      h += `
        <div class="field"><label>Weight (kg)</label>
          <input inputmode="decimal" data-bind="walkWeight" value="${esc(f.walkWeight)}" placeholder="e.g. 15" />
          ${prevWeights.length ? `<div class="hint">Recent: ${prevWeights.slice(0, 4).map(wVal => `<button type="button" class="chip" style="padding:2px 8px;margin:2px 2px 0 0" data-act="pick-walk-weight" data-w="${esc(wVal)}">${esc(wVal)}kg</button>`).join('')}</div>` : ''}
        </div>
        <div class="field" style="margin-top:10px"><label>Notes (optional)</label><textarea data-bind="notes" placeholder="Optional notes…">${esc(f.notes)}</textarea></div>
        ${f.id ? `<button class="btn danger block" data-act="delete-log-form">Delete session</button>` : ''}
      `;
      return h;
    }

    if (rt === 'time') {
      h += `<div class="field"><label>Finish time (min : sec)</label><div class="two">
        <input inputmode="numeric" data-bind="resMin" value="${esc(f.resMin)}" placeholder="min" />
        <input inputmode="numeric" data-bind="resSec" value="${esc(f.resSec)}" placeholder="sec" /></div>${prevResultHint(w, f.id)}</div>`;
    } else if (rt === 'rounds') {
      h += `<div class="field"><label>Rounds + extra reps</label><div class="two">
        <input inputmode="numeric" data-bind="resRounds" value="${esc(f.resRounds)}" placeholder="rounds" />
        <input inputmode="numeric" data-bind="resReps" value="${esc(f.resReps)}" placeholder="+ reps" /></div>${prevResultHint(w, f.id)}</div>`;
    } else if (rt === 'reps') {
      h += `<div class="field"><label>Total reps</label><input inputmode="numeric" data-bind="resTotal" value="${esc(f.resTotal)}" />${prevResultHint(w, f.id)}</div>`;
    } else if (rt === 'emom_split') {
      h += `<div class="field"><label>Weight 1 (kg) &amp; rounds completed</label><div class="two">
        <input inputmode="decimal" data-bind="w1" value="${esc(f.w1)}" placeholder="Weight 1 (kg)" />
        <input inputmode="numeric" data-bind="r1" value="${esc(f.r1)}" placeholder="Rounds (e.g. 20)" /></div></div>
        <div class="field"><label>Weight 2 (kg) &amp; rounds completed (optional if switched weight)</label><div class="two">
        <input inputmode="decimal" data-bind="w2" value="${esc(f.w2)}" placeholder="Weight 2 (kg)" />
        <input inputmode="numeric" data-bind="r2" value="${esc(f.r2)}" placeholder="Rounds (e.g. 11)" /></div>${prevResultHint(w, f.id)}</div>`;
    }

    if (isPump) {
      h += `<div class="section-title">Weights used (kg)</div>`;
      f.tracks.forEach((tr, i) => {
        const last = lastTrackWeight(f.type, tr.name, f.id);
        h += `<div class="ex-edit" style="display:flex;gap:6px;align-items:center;padding:6px 8px">
          <input class="inp" style="flex:1.4" data-bind="tracks.${i}.name" value="${esc(tr.name)}" placeholder="Track" />
          <input class="inp" style="flex:1" inputmode="decimal" data-bind="tracks.${i}.w" value="${esc(tr.w)}" placeholder="${last != null ? 'last ' + clean(last) : 'kg'}" />
          <button class="mini-btn del" data-act="track-del" data-i="${i}">✕</button>
        </div>`;
      });
      h += `<button class="btn block" data-act="track-add">＋ Add track</button>`;
    }

    // Exercises
    if (f.showEx || f.exercises.length) {
      h += `<div class="section-title">Exercises (weight per exercise)</div>
        <datalist id="exnames">${exNames.map(n => `<option value="${esc(n)}"></option>`).join('')}</datalist>`;
      if (f.exercises.length > 1) {
        h += `<div class="ex-edit" style="display:flex;gap:8px;align-items:center;padding:8px 10px">
          <span class="small" style="flex:1.3;color:var(--muted)">Same weight for all exercises?</span>
          <input class="inp" style="flex:0.8" inputmode="decimal" data-bind="bulkW" value="${esc(f.bulkW)}" placeholder="kg" />
          <button type="button" class="btn" style="padding:8px 12px" data-act="ex-fill-all">Fill all</button>
        </div>`;
      }
      f.exercises.forEach((e, i) => {
        const hist = exerciseHistory(e.name).filter(x => x.logId !== f.id);
        const last = hist[0];
        const singleSet = e.sets.length === 1;
        const ls0 = last && last.sets[0];
        const pr = parsePresc(e.presc);
        h += `<div class="ex-edit">
          <div class="top">
            <input class="inp" list="exnames" data-bind="exercises.${i}.name" data-rerender-change="ex" value="${esc(e.name)}" placeholder="Exercise name" />
            <button class="mini-btn del" data-act="ex-del" data-i="${i}" aria-label="Remove exercise">✕</button>
          </div>
          ${e.presc ? `<div class="presc">Target: ${esc(e.presc)}</div>` : ''}
          ${last ? `<div class="prev">Last (${fmtShort(last.date)}): ${esc(setsText(last.sets))} <button class="chip" style="padding:2px 8px;margin-left:4px" data-act="ex-copy" data-i="${i}">Use</button></div>` : ''}
          ${singleSet ? `
            <div class="two" style="margin-top:6px">
              <div class="field" style="margin:0"><label>Weight (kg) — all sets</label>
                <input inputmode="decimal" data-bind="exercises.${i}.sets.0.w" value="${esc(e.sets[0].w)}" placeholder="${ls0 && ls0.w != null ? clean(ls0.w) + ' kg' : 'kg'}" />
              </div>
              <div class="field" style="margin:0"><label>Reps per set (optional)</label>
                <input inputmode="numeric" data-bind="exercises.${i}.sets.0.r" value="${esc(e.sets[0].r)}" placeholder="${ls0 && ls0.r != null ? clean(ls0.r) : pr ? pr.reps : 'prescribed'}" />
              </div>
            </div>
            <div style="display:flex;gap:6px;align-items:center;margin-top:6px">
              <input class="inp" style="flex:1" data-bind="exercises.${i}.note" value="${esc(e.note)}" placeholder="Note (optional)" />
              <button type="button" class="btn" style="padding:7px 10px;font-size:12px;white-space:nowrap" data-act="set-add" data-i="${i}">＋ Split sets</button>
            </div>
          ` : `
            <table class="set-table"><thead><tr><th>Set</th><th>kg</th><th>Reps</th><th></th></tr></thead><tbody>
            ${e.sets.map((st, j) => {
              const ls = last && (last.sets[j] || last.sets[last.sets.length - 1]);
              return `<tr><td>${j + 1}</td>
                <td><input inputmode="decimal" data-bind="exercises.${i}.sets.${j}.w" value="${esc(st.w)}" placeholder="${ls && ls.w != null ? clean(ls.w) : ''}" /></td>
                <td><input inputmode="numeric" data-bind="exercises.${i}.sets.${j}.r" value="${esc(st.r)}" placeholder="${ls && ls.r != null ? clean(ls.r) : pr ? pr.reps : ''}" /></td>
                <td style="width:36px"><button class="mini-btn del" style="height:36px" data-act="set-del" data-i="${i}" data-j="${j}">−</button></td></tr>`;
            }).join('')}
            </tbody></table>
            <div class="btn-row" style="margin-top:6px">
              <button class="btn" style="padding:8px" data-act="set-add" data-i="${i}">＋ Set</button>
            </div>
            <input class="inp" style="margin-top:6px" data-bind="exercises.${i}.note" value="${esc(e.note)}" placeholder="Note (optional)" />
          `}
        </div>`;
      });
      h += `<button class="btn block" data-act="ex-add">＋ Add exercise</button>`;
    } else if (!isPump) {
      h += `<button class="btn block" style="margin-top:4px" data-act="ex-add">＋ Add exercises / weights</button>`;
    }

    h += `
      <div class="section-title">Effort (RPE 1–10)</div>
      <div class="rpe">${Array.from({ length: 10 }, (_, i) => `<button class="${String(i + 1) === String(f.rpe) ? 'on' : ''}" data-act="rpe" data-v="${i + 1}">${i + 1}</button>`).join('')}</div>
      <div class="field" style="margin-top:14px"><label>Notes</label><textarea data-bind="notes" placeholder="How did it go?">${esc(f.notes)}</textarea></div>
      ${f.id ? `<button class="btn danger block" data-act="delete-log-form">Delete session</button>` : ''}
    `;
    return h;
  }

  function prevResultHint(w, excludeId) {
    const logs = logsForWorkout(w.id).filter(l => l.id !== excludeId && l.result);
    if (!logs.length) return '';
    const pb = pbLogId(w, logs);
    const pbl = logs.find(l => l.id === pb) || logs[0];
    return `<div class="hint">Last: ${esc(resultText(logs[0].result))} (${fmtShort(logs[0].date)})${pbl && pbl !== logs[0] ? ` · PB: ${esc(resultText(pbl.result))}` : ''}</div>`;
  }

  const logFormActions = {
    'ex-add': f => { f.showEx = true; f.exercises.push({ name: '', presc: '', note: '', sets: [{ w: '', r: '' }] }); return true; },
    'ex-del': (f, d) => { f.exercises.splice(+d.i, 1); return true; },
    'ex-fill-all': f => {
      if (!f.bulkW) return false;
      for (const e of f.exercises) {
        for (const st of e.sets) st.w = f.bulkW;
      }
      return true;
    },
    'set-add': (f, d) => { const e = f.exercises[+d.i]; const lastSet = e.sets[e.sets.length - 1]; e.sets.push({ w: lastSet ? lastSet.w : '', r: lastSet ? lastSet.r : '' }); return true; },
    'set-del': (f, d) => { const e = f.exercises[+d.i]; e.sets.splice(+d.j, 1); return true; },
    'ex-copy': (f, d) => {
      const e = f.exercises[+d.i];
      const last = exerciseHistory(e.name).filter(x => x.logId !== f.id)[0];
      if (last) e.sets = last.sets.map(x => ({ w: s(x.w), r: s(x.r) }));
      return true;
    },
    'track-add': f => { f.tracks.push({ name: '', w: '' }); return true; },
    'track-del': (f, d) => { f.tracks.splice(+d.i, 1); return true; },
    'rpe': (f, d) => { f.rpe = f.rpe === d.v ? '' : d.v; return true; },
    'pick-release': (f, d) => { f.release = d.rel || ''; return true; },
    'pick-walk-weight': (f, d) => { f.walkWeight = d.w || ''; return true; },
    'pick-distance': (f, d) => { f.distance = d.d || ''; return true; },
    'pick-modality': (f, d) => { f.modality = d.mod || ''; return true; },
    'toggle-desc': (f) => { f.showDesc = !f.showDesc; return false; },
    'delete-log-form': f => {
      if (!confirm('Delete this session?')) return false;
      recordDelete(f.id);
      db.logs = db.logs.filter(l => l.id !== f.id); save(); closeSheet();
      if (cur().v === 'log') stack.pop();
      render(); toast('Session deleted');
      return false;
    },
  };

  function onLogFormRerender(f, kind) {
    if (kind === 'workout') {
      const w = workoutById(f.workoutId);
      // Keep any manually added exercises with data, replace the rest with the workout's
      const manual = f.exercises.filter(e => !e.presc && e.sets.some(x => x.w !== '' || x.r !== ''));
      f.exercises = w && w.resultType !== 'emom_split' ? exercisesFromWorkout(w).concat(manual) : manual;
      f.showEx = f.exercises.length > 0;
      f.modality = w && (w.modalities || []).length ? w.modalities[0] : '';
    }
    if (kind === 'type') {
      if (!f.id) $('#sheetTitle').textContent = `Log ${(TYPE[f.type] || TYPE.workout).name}`;
      if (NO_LIBRARY_TYPES.has(f.type) || DISTANCE_TYPES.has(f.type)) f.workoutId = '';
      if (RELEASE_ONLY_TYPES.has(f.type) || WEIGHT_ONLY_TYPES.has(f.type) || DATE_ONLY_TYPES.has(f.type) || DISTANCE_ONLY_TYPES.has(f.type)) { f.exercises = []; f.showEx = false; }
      if (PUMP_TYPES.has(f.type) && !f.tracks.length) f.tracks = defaultTracks(f.type);
      if (!PUMP_TYPES.has(f.type)) f.tracks = f.tracks.filter(t => t.w !== '');
      if (DISTANCE_TYPES.has(f.type) && f.durMin && !f.durM) { const sec = Math.round(num(f.durMin) * 60); f.durH = String(Math.floor(sec / 3600) || ''); f.durM = String(Math.floor((sec % 3600) / 60)); f.durS = String(sec % 60 || ''); }
      if (!DISTANCE_TYPES.has(f.type) && !f.durMin && (f.durM || f.durH)) { f.durMin = clean(((num(f.durH) || 0) * 3600 + (num(f.durM) || 0) * 60 + (num(f.durS) || 0)) / 60); }
    }
    return true;
  }

  function saveLogForm(f) {
    const hasLibrarySelector = f.type === 'workout';
    const w = hasLibrarySelector ? workoutById(f.workoutId) : null;
    if (f.type === 'workout' && !w && !f.title.trim()) { toast('Choose a workout or type a name'); return false; }
    const isDist = DISTANCE_TYPES.has(f.type);
    const isDistOnly = DISTANCE_ONLY_TYPES.has(f.type);
    const isDateOnly = DATE_ONLY_TYPES.has(f.type);
    const noDuration = NO_DURATION_TYPES.has(f.type);
    const isReleaseOnly = RELEASE_ONLY_TYPES.has(f.type);
    const isWeightOnly = WEIGHT_ONLY_TYPES.has(f.type);
    const durationSec = noDuration
      ? 0
      : isDist
        ? (num(f.durH) || 0) * 3600 + (num(f.durM) || 0) * 60 + (num(f.durS) || 0)
        : Math.round((num(f.durMin) || 0) * 60);
    const exercises = (isReleaseOnly || isWeightOnly || isDateOnly || isDistOnly) ? [] : f.exercises
      .map(e => ({ name: (e.name || '').trim(), note: (e.note || '').trim(), sets: e.sets.map(x => ({ w: num(x.w), r: num(x.r) })).filter(x => x.w != null || x.r != null) }))
      .filter(e => e.name && (e.sets.length || e.note));
    const tracks = PUMP_TYPES.has(f.type) ? f.tracks.map(t => ({ name: (t.name || '').trim(), w: num(t.w) })).filter(t => t.name) : [];
    let result = null;
    const rt = w ? w.resultType : null;
    if (isWeightOnly) {
      const kg = num(f.walkWeight);
      if (kg != null) result = { kind: 'weight', kg };
    } else if (rt === 'time') { const sec = (num(f.resMin) || 0) * 60 + (num(f.resSec) || 0); if (sec) result = { kind: 'time', sec }; }
    else if (rt === 'rounds') { if (f.resRounds !== '' || f.resReps !== '') result = { kind: 'rounds', rounds: num(f.resRounds) || 0, reps: num(f.resReps) || 0 }; }
    else if (rt === 'reps') { if (num(f.resTotal) != null) result = { kind: 'reps', reps: num(f.resTotal) }; }
    else if (rt === 'emom_split') {
      const w1 = num(f.w1), r1 = num(f.r1), w2 = num(f.w2), r2 = num(f.r2);
      if (w1 != null || w2 != null) result = { kind: 'emom_split', w1, r1: r1 != null ? r1 : 20, w2, r2 };
    }

    const release = (f.release || '').trim() || null;
    const modality = (w && (w.modalities || []).length && f.modality) ? f.modality : null;
    const existing = f.id ? db.logs.find(l => l.id === f.id) : null;
    const rec = {
      id: f.id || uid(),
      type: f.type,
      date: f.date || todayStr(),
      workoutId: (hasLibrarySelector && w) ? w.id : null,
      title: hasLibrarySelector ? (w ? w.name : f.title.trim()) : (release || (TYPE[f.type] || {}).name || ''),
      release,
      modality,
      durationSec: durationSec || null,
      distanceKm: (isDist || isDistOnly || rt === 'distance') ? num(f.distance) : null,
      elevationM: null,
      avgHr: f.type === 'run' ? num(f.hr) : null,
      rpe: (isReleaseOnly || isWeightOnly || isDateOnly || isDistOnly) ? null : num(f.rpe),
      notes: (f.notes || '').trim(),
      result,
      exercises,
      tracks,
      userEdited: true,
      source: existing ? existing.source : 'app',
      createdAt: existing ? existing.createdAt : Date.now(),
      updatedAt: Date.now(),
    };
    if (existing) Object.assign(existing, rec); else db.logs.push(rec);
    if (tracks.length) { db.prefs['tracks_' + f.type] = tracks.map(t => t.name); db.prefs.tracksUpdatedAt = Date.now(); }
    save();
    closeSheet();
    render();
    toast(existing ? 'Session updated' : `${TYPE[f.type].emoji} ${TYPE[f.type].name} logged!`);
    return true;
  }

  function openLogForm(opts) {
    const f = newLogState(opts);
    const t = TYPE[f.type] || TYPE.workout;
    openSheet({
      title: f.id ? 'Edit session' : `Log ${t.name}`,
      state: f,
      render: renderLogForm,
      actions: logFormActions,
      onRerender: onLogFormRerender,
      onLive: f2 => {
        const hint = document.getElementById('paceHint');
        if (!hint) return;
        const dsec = (num(f2.durH) || 0) * 3600 + (num(f2.durM) || 0) * 60 + (num(f2.durS) || 0);
        const dist = num(f2.distance);
        hint.textContent = dist && dsec ? (f2.type === 'cycle' ? `Avg speed: ${clean(dist / (dsec / 3600))} km/h` : `Avg pace: ${fmtClock(dsec / dist)} /km`) : '';
      },
      onSave: saveLogForm,
    });
  }

  // ---------- Lift PB form ----------
  function openLiftPbForm(id) {
    const pbs = getLiftPbs();
    const existing = id ? pbs.find(x => x.id === id) : null;
    const state = existing
      ? { id: existing.id, name: existing.name, kg: s(existing.kg), date: existing.date || '', notes: existing.notes || '', isNew: false }
      : { id: 'pb-' + uid(), name: '', kg: '', date: todayStr(), notes: '', isNew: true };

    openSheet({
      title: existing ? `Update ${existing.name} PB` : 'Add Lift PB',
      state,
      render: f => `
        <div class="field"><label>Lift name</label><input data-bind="name" value="${esc(f.name)}" placeholder="e.g. Overhead Squat" /></div>
        <div class="two">
          <div class="field"><label>PB Weight (kg)</label><input inputmode="decimal" data-bind="kg" value="${esc(f.kg)}" placeholder="e.g. 135" /></div>
          <div class="field"><label>Date set (optional)</label><input type="date" data-bind="date" value="${esc(f.date)}" /></div>
        </div>
        <div class="field"><label>Notes (optional)</label><input data-bind="notes" value="${esc(f.notes)}" placeholder="e.g. 1RM, belt, etc." /></div>
        ${!f.isNew ? `<button class="btn danger block" style="margin-top:16px" data-act="delete-lift-pb">Delete lift PB</button>` : ''}
      `,
      actions: {
        'delete-lift-pb': f => {
          if (!confirm(`Remove “${f.name}” from Lift PBs?`)) return false;
          recordDelete(f.id);
          db.prefs.liftPbs = getLiftPbs().filter(x => x.id !== f.id);
          save(); closeSheet(); render(); toast('Lift PB removed');
          return false;
        }
      },
      onSave: f => {
        if (!f.name.trim()) { toast('Enter a lift name'); return false; }
        const kgVal = num(f.kg);
        if (kgVal == null) { toast('Enter a weight in kg'); return false; }
        const list = getLiftPbs();
        const idx = list.findIndex(x => x.id === f.id);
        const rec = { id: f.id, name: f.name.trim(), kg: kgVal, date: f.date || '', notes: (f.notes || '').trim(), updatedAt: Date.now() };
        if (idx >= 0) list[idx] = rec; else list.push(rec);
        save(); closeSheet(); render();
        toast(`🏆 ${rec.name}: ${clean(rec.kg)}kg saved`);
        return true;
      }
    });
  }

  function quickLogDateOnly(typeId) {
    const t = TYPE[typeId] || TYPE['dead-hang'];
    const today = todayStr();
    const rec = {
      id: uid(),
      type: t.id,
      date: today,
      workoutId: null,
      title: t.name,
      release: null,
      modality: null,
      durationSec: null,
      distanceKm: null,
      elevationM: null,
      avgHr: null,
      rpe: null,
      notes: '',
      result: null,
      exercises: [],
      tracks: [],
      userEdited: true,
      source: 'app',
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    db.logs.push(rec);
    save();
    render();
    toast(`${t.emoji} ${t.name} logged for today!`);
  }

  // ---------- Workout form ----------
  function newWorkoutState(id) {
    const w = id ? workoutById(id) : null;
    if (w) {
      return {
        id: w.id, name: w.name, section: workoutSectionLabel(w), category: w.category || 'Other', description: w.description || '',
        resultType: w.resultType || 'weights', equipment: [...(w.equipment || [])],
        exercises: (w.exercises || []).map(e => ({ name: e.name || '', presc: e.presc || '', note: e.note || '' })),
      };
    }
    return { id: null, name: '', section: 'Custom', category: 'Strength', description: '', resultType: 'weights', equipment: [], exercises: [{ name: '', presc: '', note: '' }] };
  }

  function renderWorkoutForm(f) {
    const eqAll = [...new Set([...db.equipment, ...f.equipment])].sort((a, b) => a.localeCompare(b));
    const exNames = allExerciseNames();
    return `
      <div class="field"><label>Name</label><input data-bind="name" value="${esc(f.name)}" placeholder="e.g. Upper Body A" /></div>
      <div class="field"><label>Page / Section</label><select data-bind="section">${WORKOUT_SECTIONS.map(sec => `<option ${sec === f.section ? 'selected' : ''}>${esc(sec)}</option>`).join('')}</select></div>
      <div class="two">
        <div class="field"><label>Category</label><select data-bind="category">${CATEGORIES.map(c => `<option ${c === f.category ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select></div>
        <div class="field"><label>Track results as</label><select data-bind="resultType">${Object.entries(RESULT_TYPES).map(([k, v]) => `<option value="${k}" ${k === f.resultType ? 'selected' : ''}>${esc(v)}</option>`).join('')}</select></div>
      </div>
      <div class="field"><label>What the workout involves</label><textarea data-bind="description" placeholder="Instructions, format, rest times, tips…">${esc(f.description)}</textarea></div>

      <div class="section-title">Equipment needed</div>
      <div class="chips" style="margin-bottom:8px">
        ${eqAll.map(e => `<button class="chip ${f.equipment.some(x => norm(x) === norm(e)) ? 'on' : ''}" data-act="eq-toggle" data-eq="${esc(e)}">${esc(e)}</button>`).join('')}
        <button class="chip" data-act="eq-new">＋ New</button>
      </div>

      <div class="section-title">Exercises</div>
      <datalist id="exnames">${exNames.map(n => `<option value="${esc(n)}"></option>`).join('')}</datalist>
      ${f.exercises.map((e, i) => `<div class="ex-edit">
        <div class="top">
          <input class="inp" list="exnames" data-bind="exercises.${i}.name" value="${esc(e.name)}" placeholder="Exercise ${i + 1}" />
          <button class="mini-btn" data-act="wex-up" data-i="${i}" aria-label="Move up" ${i === 0 ? 'disabled style="opacity:.3"' : ''}>↑</button>
          <button class="mini-btn del" data-act="wex-del" data-i="${i}" aria-label="Remove">✕</button>
        </div>
        <div class="two">
          <input class="inp" data-bind="exercises.${i}.presc" value="${esc(e.presc)}" placeholder="Sets/reps e.g. 3x10" />
          <input class="inp" data-bind="exercises.${i}.note" value="${esc(e.note)}" placeholder="Note / tempo" />
        </div>
      </div>`).join('')}
      <button class="btn block" data-act="wex-add">＋ Add exercise</button>
      ${f.id ? `<button class="btn danger block" style="margin-top:20px" data-act="wdelete">Delete workout</button>` : ''}
    `;
  }

  const workoutFormActions = {
    'eq-toggle': (f, d) => {
      const i = f.equipment.findIndex(x => norm(x) === norm(d.eq));
      if (i >= 0) f.equipment.splice(i, 1); else f.equipment.push(d.eq);
      return true;
    },
    'eq-new': f => {
      const name = (prompt('New equipment name:') || '').trim();
      if (!name) return false;
      if (!db.equipment.some(e => norm(e) === norm(name))) { db.equipment.push(name); save(); }
      if (!f.equipment.some(e => norm(e) === norm(name))) f.equipment.push(name);
      return true;
    },
    'wex-add': f => { f.exercises.push({ name: '', presc: '', note: '' }); return true; },
    'wex-del': (f, d) => { f.exercises.splice(+d.i, 1); return true; },
    'wex-up': (f, d) => { const i = +d.i; if (i > 0) { const [x] = f.exercises.splice(i, 1); f.exercises.splice(i - 1, 0, x); } return true; },
    'wdelete': f => { closeSheet(); deleteWorkout(f.id); return false; },
  };

  function saveWorkoutForm(f) {
    if (!f.name.trim()) { toast('Give the workout a name'); return false; }
    const existing = f.id ? workoutById(f.id) : null;
    const rec = {
      id: f.id || 'w-' + uid(),
      name: f.name.trim(),
      section: f.section || 'Custom',
      category: f.category,
      description: f.description.trim(),
      resultType: f.resultType,
      equipment: f.equipment,
      exercises: f.exercises.map(e => ({ name: e.name.trim(), presc: e.presc.trim(), note: e.note.trim() })).filter(e => e.name),
      source: existing ? existing.source : 'user',
      sourcePage: existing ? existing.sourcePage : undefined,
      sourceNotes: existing ? existing.sourceNotes : undefined,
      userEdited: true,
      createdAt: existing ? existing.createdAt : Date.now(),
      updatedAt: Date.now(),
    };
    for (const e of rec.equipment) if (!db.equipment.some(x => norm(x) === norm(e))) db.equipment.push(e);
    if (existing) Object.assign(existing, rec); else db.workouts.push(rec);
    save();
    closeSheet();
    if (!existing) go({ v: 'workout', id: rec.id }); else render();
    toast(existing ? 'Workout updated' : 'Workout added');
    return true;
  }

  function openWorkoutForm(id) {
    openSheet({
      title: id ? 'Edit workout' : 'New workout',
      state: newWorkoutState(id),
      render: renderWorkoutForm,
      actions: workoutFormActions,
      onSave: saveWorkoutForm,
    });
  }

  function deleteWorkout(id) {
    const w = workoutById(id);
    if (!w) return;
    const n = db.logs.filter(l => l.workoutId === id).length;
    if (!confirm(`Delete “${w.name}”?${n ? `\n\nYour ${n} logged session${n > 1 ? 's' : ''} will be kept in History.` : ''}`)) return;
    for (const l of db.logs) if (l.workoutId === id) { l.title = l.title || w.name; l.workoutId = null; l.updatedAt = Date.now(); }
    db.workouts = db.workouts.filter(x => x.id !== id);
    recordDelete(id);
    if (w.source === 'onenote' && !db.deletedSeedIds.includes(id)) db.deletedSeedIds.push(id);
    save();
    if (cur().v === 'workout') stack.pop();
    render();
    toast('Workout deleted');
  }

  function openCloudSyncForm() {
    const state = {
      token: syncCfg.token || '',
      gistId: syncCfg.gistId || '',
      showToken: false,
      busy: false,
    };
    const tokenUrl = 'https://github.com/settings/tokens/new?scopes=gist&description=GymLog+Sync';
    openSheet({
      title: 'GitHub Cloud Sync',
      saveLabel: 'Connect & Sync',
      state,
      render: f => `
        <div class="card" style="padding:12px">
          <div style="font-weight:700;font-size:0.92rem;margin-bottom:4px">How to set up (2 minutes, free)</div>
          <ol class="step-list">
            <li>Tap the button below to open GitHub (sign in or create a free account).</li>
            <li>Set <b>Expiration</b> to <b>No expiration</b> and make sure <b>gist</b> is ticked.</li>
            <li>Tap <b>Generate token</b>, copy the token (starts with <code>ghp_…</code>), and <b>save it in iPhone Passwords or Notes</b>.</li>
            <li>Paste it below and tap <b>Connect &amp; Sync</b>. GymLog automatically finds your existing backup or creates a new secret Gist.</li>
          </ol>
          <a class="link-pill" href="${tokenUrl}" target="_blank" rel="noopener">🔑 Create GitHub Token (gist only) ↗</a>
        </div>

        <div class="field">
          <label>GitHub Personal Access Token</label>
          <div style="display:flex;gap:6px;align-items:center">
            <input type="${f.showToken ? 'text' : 'password'}" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" data-bind="token" value="${esc(f.token)}" placeholder="ghp_xxxxxxxxxxxxxxxxxxxx" style="flex:1" />
            <button type="button" class="btn" style="padding:9px 11px;font-size:13px" data-act="toggle-token">${f.showToken ? 'Hide' : 'Show'}</button>
          </div>
          <div class="hint">Stored only on this device (never uploaded to the Gist).</div>
        </div>

        <div class="field">
          <label>Gist ID (optional — auto-detected)</label>
          <input autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" data-bind="gistId" value="${esc(f.gistId)}" placeholder="Leave blank to find or create automatically" />
          ${syncCfg.gistId ? `<div class="hint">Linked Gist: <a href="https://gist.github.com/${encodeURIComponent(syncCfg.gistId)}" target="_blank" rel="noopener" style="color:var(--blue)">gist.github.com/${esc(syncCfg.gistId)} ↗</a></div>` : ''}
        </div>

        ${syncCfg.token ? `<button class="btn danger block" style="margin-top:14px" data-act="disconnect-sync">Disconnect GitHub Sync</button>` : ''}
      `,
      actions: {
        'toggle-token': f => { f.showToken = !f.showToken; return true; },
        'disconnect-sync': () => {
          if (!confirm('Disconnect GitHub Sync on this device?\n\nYour local workouts and your GitHub Gist backup will both be kept.')) return false;
          syncCfg = defaultSyncCfg();
          saveSyncCfg();
          closeSheet();
          render();
          toast('Cloud sync disconnected');
          return false;
        },
      },
      onSave: async f => {
        const tok = (f.token || '').trim();
        if (!tok) { toast('Paste your GitHub token first'); return false; }
        const gid = (f.gistId || '').trim().replace(/^https?:\/\/gist\.github\.com\/(?:[^/]+\/)?/i, '').replace(/\/.*$/, '');
        const saveBtn = $('#sheetSave');
        if (saveBtn) { saveBtn.textContent = 'Syncing…'; saveBtn.disabled = true; }
        const prev = Object.assign({}, syncCfg);
        syncCfg.token = tok;
        syncCfg.gistId = gid;
        syncCfg.pendingPush = true;
        saveSyncCfg();
        const ok = await syncNow({ interactive: true, forcePush: true });
        if (saveBtn) { saveBtn.textContent = 'Connect & Sync'; saveBtn.disabled = false; }
        if (ok) {
          closeSheet();
          render();
          return true;
        } else {
          // Keep token in form so user can fix it, but restore previous active config if it failed before connecting
          if (!prev.token) {
            syncCfg = prev;
            saveSyncCfg();
            refreshSyncUi();
          }
          return false;
        }
      },
    });
  }

  // ---------- Backup ----------
  async function exportData() {
    const payload = JSON.stringify({ app: 'GymLog', exportedAt: new Date().toISOString(), data: db }, null, 1);
    const name = `gymlog-backup-${todayStr()}.json`;
    try {
      const file = new File([payload], name, { type: 'application/json' });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file], title: 'GymLog backup' });
        db.prefs.lastExport = Date.now(); save(); render();
        return;
      }
    } catch (e) {
      if (e && e.name === 'AbortError') return;
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([payload], { type: 'application/json' }));
    a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    db.prefs.lastExport = Date.now(); save(); render();
    toast('Backup exported');
  }

  function importData() {
    const inp = document.createElement('input');
    inp.type = 'file';
    inp.accept = '.json,application/json';
    inp.onchange = () => {
      const file = inp.files && inp.files[0];
      if (!file) return;
      const r = new FileReader();
      r.onload = () => {
        try {
          const parsed = JSON.parse(r.result);
          const data = parsed.data || parsed;
          if (!Array.isArray(data.workouts) || !Array.isArray(data.logs)) throw new Error('Not a GymLog backup');
          const replace = confirm('Replace ALL current data with this backup?\n\nOK = replace\nCancel = merge (keeps existing, adds/updates from backup)');
          if (replace) {
            db = Object.assign(blank(), data);
          } else {
            const mergeArr = (a, b) => { for (const x of b) { const i = a.findIndex(y => y.id === x.id); if (i >= 0) a[i] = x; else a.push(x); } };
            mergeArr(db.workouts, data.workouts);
            mergeArr(db.logs, data.logs);
            for (const e of data.equipment || []) if (!db.equipment.some(x => norm(x) === norm(e))) db.equipment.push(e);
            if (data.prefs && Array.isArray(data.prefs.liftPbs)) mergeArr(getLiftPbs(), data.prefs.liftPbs);
            if (data.prefs && Array.isArray(data.prefs.hiddenCfPbIds)) db.prefs.hiddenCfPbIds = data.prefs.hiddenCfPbIds;
          }
          mergeSeed(db);
          save(); switchTab('home'); toast('Backup imported');
        } catch (e) { alert('Import failed: ' + e.message); }
      };
      r.readAsText(file);
    };
    inp.click();
  }

  // ---------- Event wiring ----------
  const ACTIONS = {
    'log': d => openLogForm({ type: d.type }),
    'log-date': d => openLogForm({ type: cur().type || 'workout', date: d.date }),
    'log-workout': d => openLogForm({ type: 'workout', workoutId: d.id }),
    'open-workout': d => go({ v: 'workout', id: d.id }),
    'open-log': d => go({ v: 'log', id: d.id }),
    'wsec': d => { cur().sec = d.sec; render(); },
    'wcat': d => { cur().cat = d.cat; render(); },
    'weq': d => { cur().eq = d.eq; render(); },
    'htype': d => { cur().type = d.type; render(); },
    'hmode': d => { cur().hmode = d.mode; render(); },
    'cal-prev': () => { cur().ym = shiftYm(cur().ym || todayStr().slice(0, 7), -1); cur().selDate = ''; render(); },
    'cal-next': () => { cur().ym = shiftYm(cur().ym || todayStr().slice(0, 7), 1); cur().selDate = ''; render(); },
    'cal-today': () => { const t = todayStr(); cur().ym = t.slice(0, 7); cur().selDate = t; render(); },
    'cal-day': d => { if (d.date) { cur().ym = d.date.slice(0, 7); cur().selDate = d.date; render(); } },
    'edit-workout': d => openWorkoutForm(d.id),
    'delete-workout': d => deleteWorkout(d.id),
    'edit-log': d => openLogForm({ logId: d.id }),
    'repeat-log': d => openLogForm({ repeatId: d.id }),
    'delete-log': d => {
      if (!confirm('Delete this session?')) return;
      recordDelete(d.id);
      db.logs = db.logs.filter(l => l.id !== d.id); save(); back(); toast('Session deleted');
    },
    'open-sync': () => openCloudSyncForm(),
    'sync-now': () => syncNow({ interactive: true }),
    'export': () => exportData(),
    'import': () => importData(),
    'open-equipment': () => go({ v: 'equipment' }),
    'eq-workouts': d => switchTab('workouts', { eq: d.eq }),
    'eq-del': d => {
      if (!confirm(`Remove “${d.eq}” from your equipment list?\n(Workouts that use it keep it.)`)) return;
      db.equipment = db.equipment.filter(e => norm(e) !== norm(d.eq)); save(); render();
    },
    'restore-seed': () => {
      const n = db.deletedSeedIds.length;
      for (const id of db.deletedSeedIds) { if (db.deletedIds) delete db.deletedIds[id]; }
      db.deletedSeedIds = [];
      mergeSeed(db, true); save(); render();
      toast(n ? `Restored ${n} workout${n > 1 ? 's' : ''}` : 'Nothing to restore');
    },
    'quick-dead-hang': () => quickLogDateOnly('dead-hang'),
    'quick-date-only': d => quickLogDateOnly(d.type),
    'edit-lift-pb': d => openLiftPbForm(d.id),
    'add-lift-pb': () => openLiftPbForm(null),
    'toggle-cf-config': () => { cur().showCfConfig = !cur().showCfConfig; render(); },
    'toggle-cf-pb': d => {
      const arr = Array.isArray(db.prefs.hiddenCfPbIds) ? [...db.prefs.hiddenCfPbIds] : [];
      const i = arr.indexOf(d.id);
      if (i >= 0) arr.splice(i, 1); else arr.push(d.id);
      db.prefs.hiddenCfPbIds = arr;
      db.prefs.hiddenCfPbUpdatedAt = Date.now();
      save(); render();
    },
    'cf-pb-show-all': () => {
      db.prefs.hiddenCfPbIds = [];
      db.prefs.hiddenCfPbUpdatedAt = Date.now();
      save(); render();
    },
    'cf-pb-show-logged': () => {
      const cfWorkouts = db.workouts.filter(w => workoutSectionKey(w) === 'crossfit');
      db.prefs.hiddenCfPbIds = cfWorkouts.filter(w => logsForWorkout(w.id).length === 0).map(w => w.id);
      db.prefs.hiddenCfPbUpdatedAt = Date.now();
      save(); render();
    },
  };

  $('#view').addEventListener('click', e => {
    const el = e.target.closest('[data-act]');
    if (!el) return;
    if (el.tagName === 'A') e.preventDefault();
    const fn = ACTIONS[el.dataset.act];
    if (fn) fn(el.dataset, el, e);
  });
  $('#view').addEventListener('input', e => {
    const el = e.target;
    if (el.dataset.input === 'wsearch') {
      cur().q = el.value;
      const list = document.getElementById('wlist');
      if (list) list.innerHTML = workoutListHtml(cur());
    }
  });

  document.querySelectorAll('.tabbar button').forEach(b => b.addEventListener('click', () => switchTab(b.dataset.tab)));
  $('#btnBack').addEventListener('click', back);
  $('#btnTopAction').addEventListener('click', () => topAction && topAction.fn());

  // Sheet events
  const sheetBody = $('#sheetBody');
  sheetBody.addEventListener('click', e => {
    if (!sheet) return;
    const el = e.target.closest('[data-act]');
    if (!el) return;
    if (el.tagName === 'BUTTON') e.preventDefault();
    const fn = sheet.actions && sheet.actions[el.dataset.act];
    if (!fn) return;
    if (el.dataset.act === 'toggle-desc') { setTimeout(() => { if (sheet) sheet.state.showDesc = el.open; }, 0); return; }
    if (fn(sheet.state, el.dataset, el) === true) renderSheet();
  });
  sheetBody.addEventListener('input', e => {
    if (!sheet) return;
    const el = e.target;
    if (!el.dataset.bind) return;
    setPath(sheet.state, el.dataset.bind, el.value);
    if (el.dataset.live && sheet.onLive) sheet.onLive(sheet.state);
  });
  sheetBody.addEventListener('change', e => {
    if (!sheet) return;
    const el = e.target;
    if (!el.dataset.bind) return;
    setPath(sheet.state, el.dataset.bind, el.value);
    const kind = el.dataset.rerender || el.dataset.rerenderChange;
    if (kind) {
      const go2 = sheet.onRerender ? sheet.onRerender(sheet.state, kind) : true;
      if (go2) renderSheet();
    }
  });
  $('#sheetCancel').addEventListener('click', closeSheet);
  $('#sheetBackdrop').addEventListener('click', closeSheet);
  $('#sheetSave').addEventListener('click', () => {
    if (!sheet) return;
    // Make sure the currently focused input's value is captured
    const a = document.activeElement;
    if (a && a.dataset && a.dataset.bind) setPath(sheet.state, a.dataset.bind, a.value);
    sheet.onSave(sheet.state);
  });

  // Service worker for offline use
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
  }

  // Automatic background cloud sync triggers
  window.addEventListener('online', () => { if (syncCfg.token) syncNow({ interactive: false }); });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && syncCfg.token) {
      if (syncCfg.pendingPush || Date.now() - (syncCfg.lastSyncAt || 0) > 30000) {
        syncNow({ interactive: false });
      }
    }
  });
  if (syncCfg.token) {
    setTimeout(() => syncNow({ interactive: false }), 400);
  }

  window.gymlog = { get db() { return db; }, get sync() { return syncCfg; }, syncNow, render, switchTab };
  render();
})();
