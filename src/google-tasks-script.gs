// Lock In ↔ Google bridge (Google Tasks: what's due goes here and shows in Google Calendar's "Tasks"; backups, your Inbox, Canvas and your phone).
// Runs in YOUR Google account; only someone with the deployment link can use it. Paste into
// script.google.com, add the "Google Tasks API" service, and deploy as a Web app.
// Email: only reads your recent inbox (never sends, changes or deletes anything), and only when Lock In
// sends the private key below. Lock In fills the key in when you copy the script from its Settings.
// Backups: once a day Lock In saves a copy into a "Lock In backups" folder in your Google Drive and keeps the newest 14.
// It never opens, changes or deletes anything outside that folder. Run allowDrive (below) once so Google asks you first.
// Phone: if you link your phone, a copy of your planner is kept in this script's private storage for it (see phone below).
// Canvas: only reads your Canvas calendar feed (the link you paste in Lock In), to show your assignments.
var MAIL_KEY = '__LOCKIN_MAIL_KEY__';
function doGet(e) {
  var p = e.parameter || {};
  try {
    // ---- Google Calendar: add / remove something due ----
    if (p.action === 'addEvent') {
      var cal = (p.cal && CalendarApp.getCalendarById(p.cal)) || CalendarApp.getDefaultCalendar();
      var d = p.date.split('-').map(Number);
      var ev;
      // one at a time, and never a second copy: if that day already has it (same name), Lock In gets that one back
      var lock = LockService.getScriptLock();
      try { lock.waitLock(20000); } catch (err) {}
      try {
        var same = sameDay(cal, p.title, d);
        if (same.length) {
          var keep = same.filter(function (x) { return !/^\u2713/.test(x.getTitle()); })[0] || same[0];
          if (/^\u2713/.test(keep.getTitle())) keep.setTitle(keep.getTitle().replace(/^\u2713\s*/, ''));
          return out({ ok: true, id: keep.getId(), calendar: cal.getName(), existed: true });
        }
        if (p.time) {
          var t = p.time.split(':').map(Number);
          var start = new Date(d[0], d[1] - 1, d[2], t[0], t[1]);
          ev = cal.createEvent(p.title, start, new Date(start.getTime() + 30 * 60000));
        } else {
          ev = cal.createAllDayEvent(p.title, new Date(d[0], d[1] - 1, d[2]));
        }
        if (p.desc) ev.setDescription(String(p.desc));
        return out({ ok: true, id: ev.getId(), calendar: cal.getName() });
      } finally { try { lock.releaseLock(); } catch (err) {} }
    }
    // ---- Google Calendar: delete something (you finished it in Lock In, or pressed Undo on adding it) ----
    if (p.action === 'deleteEvent') {
      var c = (p.cal && CalendarApp.getCalendarById(p.cal)) || CalendarApp.getDefaultCalendar();
      var found = c.getEventById(p.id);
      if (!found) {
        var dcals = CalendarApp.getAllOwnedCalendars();
        for (var di = 0; di < dcals.length && !found; di++) found = dcals[di].getEventById(p.id);
      }
      if (!found) return out({ ok: true, gone: true });
      if (found.isRecurringEvent()) return out({ ok: false, error: 'repeating event: left alone' });   // would delete the whole series
      found.deleteEvent();
      return out({ ok: true });
    }
    // ---- Google Calendar: mark something done / not done (puts a ✓ in front of the title) ----
    if (p.action === 'doneEvent' || p.action === 'undoneEvent') {
      var ev = null;
      var first = (p.cal && CalendarApp.getCalendarById(p.cal)) || CalendarApp.getDefaultCalendar();
      ev = first.getEventById(p.id);
      if (!ev) {
        var cals = CalendarApp.getAllOwnedCalendars();
        for (var i = 0; i < cals.length && !ev; i++) ev = cals[i].getEventById(p.id);
      }
      if (!ev) return out({ ok: false, error: 'event not found' });
      var title = ev.getTitle().replace(/^\u2713\s*/, '');
      ev.setTitle(p.action === 'doneEvent' ? '\u2713 ' + title : title);
      return out({ ok: true, title: ev.getTitle() });
    }
    if (p.action === 'getBackup') return p.id ? driveBackup(p.id) : getBackup();
    if (p.action === 'listBackups') return listBackups();
    // ---- Google Calendar: move something to another day (keeps its time, if it has one) ----
    if (p.action === 'moveEvent') {
      var mv = null;
      var mc = (p.cal && CalendarApp.getCalendarById(p.cal)) || CalendarApp.getDefaultCalendar();
      mv = mc.getEventById(p.id);
      if (!mv) {
        var mcals = CalendarApp.getAllOwnedCalendars();
        for (var j = 0; j < mcals.length && !mv; j++) mv = mcals[j].getEventById(p.id);
      }
      if (!mv) return out({ ok: false, error: 'event not found' });
      var nd = p.date.split('-').map(Number);
      if (mv.isAllDayEvent()) {
        var days = Math.round((mv.getAllDayEndDate().getTime() - mv.getAllDayStartDate().getTime()) / 864e5) || 1;
        mv.setAllDayDates(new Date(nd[0], nd[1] - 1, nd[2]), new Date(nd[0], nd[1] - 1, nd[2] + days));
      } else {
        var s0 = mv.getStartTime(), e0 = mv.getEndTime();
        var ns = new Date(nd[0], nd[1] - 1, nd[2], s0.getHours(), s0.getMinutes());
        mv.setTime(ns, new Date(ns.getTime() + (e0.getTime() - s0.getTime())));
      }
      return out({ ok: true });
    }
    // ---- Google Calendar: stretch something over several days (start stays, last day = p.end) ----
    if (p.action === 'spanEvent') {
      var sv = null;
      var sc = (p.cal && CalendarApp.getCalendarById(p.cal)) || CalendarApp.getDefaultCalendar();
      sv = sc.getEventById(p.id);
      if (!sv) {
        var scals = CalendarApp.getAllOwnedCalendars();
        for (var k = 0; k < scals.length && !sv; k++) sv = scals[k].getEventById(p.id);
      }
      if (!sv) return out({ ok: false, error: 'event not found' });
      var a = p.start.split('-').map(Number), b = p.end.split('-').map(Number);
      if (sv.isAllDayEvent()) {
        sv.setAllDayDates(new Date(a[0], a[1] - 1, a[2]), new Date(b[0], b[1] - 1, b[2] + 1));
      } else {
        var st = sv.getStartTime(), en = sv.getEndTime();
        var ne = new Date(b[0], b[1] - 1, b[2], en.getHours(), en.getMinutes());
        if (ne <= st) ne = new Date(st.getTime() + (en.getTime() - st.getTime()));
        sv.setTime(st, ne);
      }
      return out({ ok: true });
    }
    // ---- Google Tasks (this is where Lock In puts what's due; it shows up in Google Calendar's "Tasks") ----
    if (p.action === 'addTask') {
      var lk = LockService.getScriptLock();
      try { lk.waitLock(20000); } catch (err) {}
      try { return out(addTaskCore(p.title, p.due, p.notes || '', p.list)); }
      finally { try { lk.releaseLock(); } catch (err) {} }
    }
    if (p.action === 'editTask') {
      var patch = {};
      if (p.title != null) patch.title = String(p.title);
      if (p.notes != null) patch.notes = String(p.notes).slice(0, 8000);
      if (p.due != null) patch.due = p.due ? p.due + 'T00:00:00.000Z' : null;
      Tasks.Tasks.patch(patch, p.list, p.id);
      return out({ ok: true });
    }
    // once: copy what's left on your old To-do calendar into Google Tasks (nothing on the calendar is changed)
    if (p.action === 'todoToTasks') {
      var tc = p.cal && CalendarApp.getCalendarById(p.cal);
      if (!tc) return out({ ok: true, moved: 0, none: true });
      var tz = Session.getScriptTimeZone(), moved = 0;
      var evs = tc.getEvents(new Date(Date.now() - 7 * 864e5), new Date(Date.now() + 366 * 864e5));
      var lk2 = LockService.getScriptLock();
      try { lk2.waitLock(20000); } catch (err) {}
      try {
        evs.forEach(function (ev) {
          if (/^\u2713/.test(ev.getTitle())) return;
          var allDay = ev.isAllDayEvent(), st = allDay ? ev.getAllDayStartDate() : ev.getStartTime();
          var notes = (allDay ? '' : 'Time: ' + Utilities.formatDate(st, tz, 'h:mm a') + '\n') + (ev.getDescription() || '');
          var r = addTaskCore(ev.getTitle(), Utilities.formatDate(st, tz, 'yyyy-MM-dd'), notes.trim());
          if (r.ok && !r.existed) moved++;
        });
      } finally { try { lk2.releaseLock(); } catch (err) {} }
      return out({ ok: true, moved: moved });
    }
    if (p.action === 'moveTask') {
      Tasks.Tasks.patch({ due: p.date + 'T00:00:00.000Z' }, p.list, p.id);
      return out({ ok: true });
    }
    if (p.action === 'complete') {
      Tasks.Tasks.patch({ status: 'completed' }, p.list, p.id);
      return out({ ok: true });
    }
    // only when you press Undo right after adding something in Lock In
    if (p.action === 'removeTask') {
      Tasks.Tasks.remove(p.list, p.id);
      return out({ ok: true });
    }
    if (p.action === 'add') {
      var task = { title: p.title };
      if (p.due) task.due = p.due + 'T00:00:00.000Z';
      var nt = Tasks.Tasks.insert(task, p.list || '@default');
      return out({ ok: true, id: nt.id });
    }
    // everything still open, plus what you checked off in the last 2 weeks (so Lock In can tell "done" from "deleted")
    var all = allTasks(true);
    return out({ v: 4, tasks: all.open, done: all.done });
  } catch (err) {
    return out({ ok: false, error: String(err && err.message || err) });
  }
}
// ---- Backup: Lock In keeps a copy of your schedule, tasks and settings here (in this script's private storage,
// in your Google account), so a reinstall doesn't mean starting over. Split into pieces: each one holds at most 9 KB.
function doPost(e) {
  try {
    var b = JSON.parse((e.postData && e.postData.contents) || '{}');
    if (b.action === 'getMail') return getMail(b);
    if (b.action === 'getCanvas') return getCanvas(b);
    if (String(b.action || '').indexOf('phone') === 0) return phone(b);
    if (b.action === 'saveBackup') {
      // 1) the newest copy, in this script's own storage (only holds about 400 KB)
      var data = String(b.data || ''), at = Date.now(), n = 0, small = data.length <= 400000;
      if (small) {
        var props = PropertiesService.getUserProperties(), old = Number(props.getProperty('lockinBackupParts') || 0), parts = {};
        for (var i = 0; i < data.length; i += 8000) parts['lockinBackup_' + (n++)] = data.slice(i, i + 8000);
        parts.lockinBackupParts = String(n); parts.lockinBackupAt = String(at);
        props.setProperties(parts);
        for (var j = n; j < old; j++) props.deleteProperty('lockinBackup_' + j);
      }
      // 2) one file per day in Google Drive, with everything in it
      var drive = false, driveError = '';
      if (b.full) { try { saveToDrive(String(b.full), String(b.day || '')); drive = true; } catch (err) { driveError = String(err && err.message || err); } }
      if (!small && !drive) return out({ ok: false, error: 'backup too big', driveError: driveError });
      return out({ ok: true, savedAt: at, parts: n, drive: drive, driveError: driveError });
    }
    return out({ ok: false, error: 'unknown action' });
  } catch (err) {
    return out({ ok: false, error: String(err) });
  }
}
// Run this once from the editor (pick allowDrive at the top, then Run) so Google asks you about the backups folder.
function allowDrive() { backupFolder(); Logger.log('All set. Backups will go in the "Lock In backups" folder in your Drive.'); }
var BACKUP_NAME = /^lock-in-backup-\d{4}-\d{2}-\d{2}\.json$/, BACKUP_KEEP = 14;
function backupFolder() {
  var props = PropertiesService.getUserProperties(), id = props.getProperty('lockinBackupFolder');
  if (id) { try { var f = DriveApp.getFolderById(id); if (!f.isTrashed()) return f; } catch (err) {} }
  var made = DriveApp.createFolder('Lock In backups');
  props.setProperty('lockinBackupFolder', made.getId());
  return made;
}
function backupFiles() {                                   // newest day first; only files Lock In named
  var it = backupFolder().getFiles(), list = [];
  while (it.hasNext()) { var f = it.next(); if (BACKUP_NAME.test(f.getName())) list.push(f); }
  return list.sort(function (a, b) { return a.getName() < b.getName() ? 1 : -1; });
}
function saveToDrive(full, day) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) day = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd');
  var name = 'lock-in-backup-' + day + '.json', lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var same = backupFiles().filter(function (f) { return f.getName() === name; })[0];
    if (same) same.setContent(full); else backupFolder().createFile(name, full, 'application/json');
    backupFiles().slice(BACKUP_KEEP).forEach(function (f) { f.setTrashed(true); });
  } finally { lock.releaseLock(); }
}
function listBackups() {
  return out({ ok: true, backups: backupFiles().map(function (f) {
    return { id: f.getId(), day: f.getName().slice(15, 25), at: f.getLastUpdated().getTime(), size: f.getSize() }; }) });
}
function driveBackup(id) {                                 // only files in the backups folder can be read this way
  var f = backupFiles().filter(function (x) { return x.getId() === id; })[0];
  if (!f) return out({ ok: false, error: 'backup not found' });
  return out({ ok: true, savedAt: f.getLastUpdated().getTime(), data: f.getBlob().getDataAsString('UTF-8') });
}
function getBackup() {
  var props = PropertiesService.getUserProperties(), n = Number(props.getProperty('lockinBackupParts') || 0), s = '';
  for (var i = 0; i < n; i++) s += props.getProperty('lockinBackup_' + i) || '';
  return out({ ok: true, savedAt: Number(props.getProperty('lockinBackupAt') || 0), data: s });
}
// recent inbox emails, newest first: subject, sender, date, unread, and the start of the text (for the summary)
function getMail(b) {
  if (MAIL_KEY.indexOf('__') === 0) return out({ ok: false, error: 'no-key' });
  if (String(b.key || '') !== MAIL_KEY) return out({ ok: false, error: 'bad-key' });
  var days = Math.min(30, Math.max(1, Number(b.days) || 7));
  var threads = GmailApp.search('in:inbox newer_than:' + days + 'd', 0, 40);
  var promo = {};
  GmailApp.search('in:inbox newer_than:' + days + 'd (category:promotions OR category:social)', 0, 100).forEach(function (t) { promo[t.getId()] = 1; });
  var list = threads.map(function (t) {
    var ms = t.getMessages(), m = ms[ms.length - 1], body = '';
    try { body = m.getPlainBody().replace(/\s+/g, ' ').slice(0, 1500); } catch (err) {}
    return { id: t.getId(), subject: t.getFirstMessageSubject() || '(no subject)', from: m.getFrom(),
             date: m.getDate().getTime(), unread: t.isUnread(), promo: !!promo[t.getId()], body: body };
  });
  return out({ ok: true, at: Date.now(), items: list });
}
// ---- Lock In on your phone: the browser leaves a copy of your planner here, the phone reads it and leaves its changes. ----
// The phone never overwrites the planner. It sends small changes ("checked off this task", "added this note") that wait in
// a list here until Lock In in your browser has made each one, so nothing gets lost if one of them is offline.
// The phone has its own key, which only works for this (not your email). "Unlink my phone" in Lock In's Settings turns it off.
function phone(b) {
  var props = PropertiesService.getScriptProperties();
  if (b.action === 'phoneSync') {                          // from your phone
    var pk = props.getProperty('lockinPhoneKey');
    if (!pk || String(b.key || '') !== pk) return out({ ok: false, error: 'bad-phone-key' });
    var got = [];
    if (b.ops && b.ops.length) phoneOps(props, function (list) {
      var have = {}; list.forEach(function (o) { have[o.id] = 1; });
      b.ops.slice(0, 200).forEach(function (o) {
        if (!o || !/^[\w-]{6,40}$/.test(String(o.id || ''))) return;
        if (!have[o.id]) { list.push(o); have[o.id] = 1; }
        got.push(o.id);
      });
      return list;
    });
    var at = Number(props.getProperty('lockinPhoneAt') || 0), r = { ok: true, at: at, got: got };
    if (at && at !== Number(b.have || 0)) r.data = bigGet(props, 'lockinPhoneSnap');
    return out(r);
  }
  // from Lock In in your browser
  if (MAIL_KEY.indexOf('__') === 0) return out({ ok: false, error: 'no-key' });
  if (String(b.key || '') !== MAIL_KEY) return out({ ok: false, error: 'bad-key' });
  if (b.action === 'phonePair') {                          // link a phone, or unlink it (no phoneKey)
    if (b.phoneKey && String(b.phoneKey).length < 20) return out({ ok: false, error: 'short key' });
    if (b.phoneKey) { props.setProperty('lockinPhoneKey', String(b.phoneKey)); return out({ ok: true, on: true }); }
    ['lockinPhoneKey', 'lockinPhoneAt'].forEach(function (k) { props.deleteProperty(k); });
    bigDelete(props, 'lockinPhoneSnap'); bigDelete(props, 'lockinPhoneOps');
    return out({ ok: true, on: false });
  }
  if (b.action === 'phoneMac') {                           // save the newest copy, clear changes it has made, hand over new ones
    if (!props.getProperty('lockinPhoneKey')) return out({ ok: false, error: 'not-linked' });
    if (b.data) { bigSet(props, 'lockinPhoneSnap', String(b.data)); props.setProperty('lockinPhoneAt', String(Date.now())); }
    var done = {}; (b.ack || []).forEach(function (id) { done[id] = 1; });
    var ops = phoneOps(props, (b.ack || []).length ? function (list) { return list.filter(function (o) { return !done[o.id]; }); } : null);
    return out({ ok: true, ops: ops });
  }
  return out({ ok: false, error: 'unknown action' });
}
// the list of waiting changes. One request at a time can change it, so two at once can't drop each other's.
function phoneOps(props, change) {
  var read = function () { try { return JSON.parse(bigGet(props, 'lockinPhoneOps') || '[]'); } catch (err) { return []; } };
  if (!change) return read();
  var lock = LockService.getScriptLock(); lock.waitLock(20000);   // busy: this fails, and whoever asked tries again
  try { var list = change(read()); bigSet(props, 'lockinPhoneOps', JSON.stringify(list)); return list; }
  finally { lock.releaseLock(); }
}
// Text longer than one property can hold (9 KB). The new copy is written next to the old one and only then switched to,
// so a reader never sees half of each.
function bigSet(props, name, text) {
  if (text.length > 160000) throw new Error('too big to save');
  var old = String(props.getProperty(name) || ''), slot = old.charAt(0) === 'a' ? 'b' : 'a', n = 0, parts = {};
  for (var i = 0, end; i < text.length; i = end) {
    end = Math.min(text.length, i + 2900);
    if (end < text.length && /[\ud800-\udbff]/.test(text.charAt(end - 1))) end--;      // never cut an emoji in half
    parts[name + '_' + slot + (n++)] = text.slice(i, end);
  }
  if (n) props.setProperties(parts);
  props.setProperty(name, slot + n);
}
function bigGet(props, name) {
  for (var go = 0; go < 3; go++) {
    var all = props.getProperties(), at = String(all[name] || ''), n = Number(at.slice(1) || 0), s = '', whole = true;
    for (var i = 0; i < n; i++) { var p = all[name + '_' + at.charAt(0) + i]; if (p == null) whole = false; else s += p; }
    if (whole) return s;
  }
  throw new Error('busy, try again');
}
function bigDelete(props, name) {
  Object.keys(props.getProperties()).forEach(function (k) { if (k === name || (k.indexOf(name + '_') === 0 && /^[ab]\d+$/.test(k.slice(name.length + 1)))) props.deleteProperty(k); });
}
// ---- Canvas: your assignments, from Canvas's calendar feed (read only). Lock In sends the feed link. ----
// Each one comes back with its class tag (like [Biology 2026-2027]) split off the title, the notes cleaned up
// (no HTML, no \n or \, leftovers) and a direct link to the assignment / quiz / discussion in Canvas.
function getCanvas(b) {
  if (MAIL_KEY.indexOf('__') === 0) return out({ ok: false, error: 'no-key' });
  if (String(b.key || '') !== MAIL_KEY) return out({ ok: false, error: 'bad-key' });
  var url = String(b.url || '').trim();
  if (!/^https:\/\/[^\/\s]+\/feeds\/calendars\/[^\/\s]+\.ics(\?.*)?$/.test(url)) return out({ ok: false, error: 'bad-url' });
  var r = UrlFetchApp.fetch(url, { muteHttpExceptions: true, followRedirects: true }), code = r.getResponseCode();
  if (code === 401 || code === 403 || code === 404) return out({ ok: false, error: 'canvas-link' });
  if (code >= 400) return out({ ok: false, error: 'Canvas said ' + code });
  var domain = url.match(/^(https:\/\/[^\/]+)/)[1], from = Date.now() - 21 * 864e5, to = Date.now() + 200 * 864e5;
  var items = [];
  canvasParse(r.getContentText()).forEach(function (ev) {
    var when = canvasWhen(ev.DTSTART || ev.DUE || ev.DTEND || '');
    if (!when || !ev.UID) return;
    var t = when.at || new Date(when.local || (when.date + 'T12:00')).getTime();
    if (t < from || t > to) return;
    var title = canvasText(ev.SUMMARY || '') || 'Untitled assignment', cls = '';
    var m = title.match(/\s*\[([^\]]*)\]\s*$/);
    if (m) { cls = m[1].trim(); title = title.slice(0, m.index).trim() || title; }
    var notes = canvasText(ev.DESCRIPTION || '')
      .replace(/<br\s*\/?>|<\/p>|<\/div>|<\/li>/gi, '\n').replace(/<[^>]*>?/g, '')
      .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'")
      .replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim().slice(0, 3000);
    items.push({ id: ev.UID, title: title, cls: cls, date: when.date, at: when.at || null, local: when.local || null,
                 notes: notes, url: canvasLink(ev, domain), t: t });
  });
  items.sort(function (x, y) { return x.t - y.t; });
  if (b.toTasks) canvasToTasks(items);
  items.forEach(function (x) { delete x.t; });
  return out({ ok: true, at: Date.now(), items: items });
}
// Canvas → Google Tasks: each assignment due in the next 2 weeks is added once. If you check it off or delete it in
// Google Tasks, it's not added again. Each item that has a task gets item.task = {id, list}.
function canvasToTasks(items) {
  var props = PropertiesService.getUserProperties(), map = {};
  try { map = JSON.parse(props.getProperty('lockinCanvasTasks') || '{}'); } catch (err) {}
  var tz = Session.getScriptTimeZone(), soon = Date.now() + 14 * 864e5, today = Date.now() - 864e5, changed = false;
  var lk = LockService.getScriptLock();
  try { lk.waitLock(20000); } catch (err) {}
  try {
    items.forEach(function (x) {
      if (map[x.id]) { x.task = { id: map[x.id].id, list: map[x.id].list }; return; }
      if (x.t > soon || x.t < today) return;
      if (/^\W*(no school|no classes|school closed|student holiday)\b/i.test(x.title) && x.title.length <= 60) return;   // a day off, not a task
      var timed = x.at || x.local, at = x.at ? new Date(x.at) : x.local ? new Date(x.local) : null;
      var due = at ? Utilities.formatDate(at, tz, 'yyyy-MM-dd') : x.date;
      var notes = ((timed ? 'Time: ' + Utilities.formatDate(at, tz, 'h:mm a') + '\n' : '') + (x.cls ? 'Class: ' + x.cls + '\n' : '') +
                   (x.url ? x.url + '\n' : '') + (x.notes ? '\n' + x.notes : '')).trim();
      var r = addTaskCore(x.title, due, notes);
      if (r.ok) { map[x.id] = { id: r.id, list: r.list, d: due }; x.task = { id: r.id, list: r.list }; changed = true; }
    });
  } finally { try { lk.releaseLock(); } catch (err) {} }
  var old = Utilities.formatDate(new Date(Date.now() - 45 * 864e5), tz, 'yyyy-MM-dd');
  for (var k in map) if (map[k].d < old) { delete map[k]; changed = true; }
  var keys = Object.keys(map).sort(function (a, b) { return map[a].d < map[b].d ? -1 : 1; });
  while (JSON.stringify(map).length > 8500 && keys.length) { delete map[keys.shift()]; changed = true; }
  if (changed) props.setProperty('lockinCanvasTasks', JSON.stringify(map));
}
// the BEGIN:VEVENT ... END:VEVENT blocks, as {KEY: value} (folded lines joined back up)
function canvasParse(ics) {
  var lines = String(ics || '').split(/\r\n|\n|\r/), events = [], cur = null, last = null;
  for (var i = 0; i < lines.length; i++) {
    var line = lines[i];
    if (/^[ \t]/.test(line)) { if (cur && last) cur[last] += line.substring(1); continue; }
    var c = line.indexOf(':'); if (c < 0) continue;
    var head = line.substring(0, c), key = head.split(';')[0].toUpperCase(), val = line.substring(c + 1);
    if (key === 'BEGIN' && val === 'VEVENT') { cur = {}; last = null; }
    else if (key === 'END' && val === 'VEVENT') { if (cur) events.push(cur); cur = null; last = null; }
    else if (cur) { cur[key] = val; last = key; if (/VALUE=DATE(;|$)/i.test(head) && /^DT|^DUE/.test(key)) cur[key + '_DAY'] = 1; }
  }
  return events;
}
function canvasText(s) { return String(s || '').replace(/\\n/gi, '\n').replace(/\\([,;\\])/g, '$1').trim(); }
// 20261219 → all day; 20261219T045900Z → an exact time; 20261219T235900 (no Z) → that time where you are
function canvasWhen(v) {
  var m = String(v).match(/^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})(Z)?)?/);
  if (!m) return null;
  var date = m[1] + '-' + m[2] + '-' + m[3];
  if (!m[4]) return { date: date };
  if (m[7]) return { date: date, at: Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6]) };
  return { date: date, local: date + 'T' + m[4] + ':' + m[5] };
}
// straight to the assignment page (the feed's own link opens the Canvas calendar instead)
function canvasLink(ev, domain) {
  var link = String(ev.URL || '').trim(), uid = String(ev.UID || '');
  var course = link.match(/course_(\d+)/), kind = uid.match(/event-(assignment|quiz|discussion_topic)(?:-[a-z]+)?-(\d+)/);
  if (course && kind) {
    var plural = { assignment: 'assignments', quiz: 'quizzes', discussion_topic: 'discussion_topics' }[kind[1]];
    return domain + '/courses/' + course[1] + '/' + plural + '/' + kind[2];
  }
  return /^https:\/\//.test(link) ? link : '';
}
// ---- Google Tasks helpers ----
function allTasks(withDone) {
  var lists = Tasks.Tasklists.list({ maxResults: 100 }).items || [], open = [], done = [];
  var since = new Date(Date.now() - 14 * 864e5).toISOString();
  var each = function (listId, q, fn) {
    var token;
    do { q.pageToken = token; var r = Tasks.Tasks.list(listId, q); (r.items || []).forEach(fn); token = r.nextPageToken; } while (token);
  };
  lists.forEach(function (l) {
    each(l.id, { showCompleted: false, showHidden: false, maxResults: 100 }, function (t) {
      if (!t.title || t.deleted) return;
      open.push({ id: t.id, list: l.id, listName: l.title, title: t.title, notes: t.notes || '', due: t.due || null, updated: t.updated || null });
    });
    // what you checked off in the last 2 weeks (so Lock In can tell "done" from "deleted")
    if (withDone) each(l.id, { showCompleted: true, showHidden: true, completedMin: since, maxResults: 100 }, function (t) {
      if (t.status === 'completed' && !t.deleted) done.push({ id: t.id, list: l.id });
    });
  });
  return { open: open, done: done, lists: lists };
}
function taskKey(t) { return String(t || '').replace(/^\s*\u2713\s*/, '').replace(/\s*\[[^\]]*\]\s*/g, ' ').replace(/\s+/g, ' ').trim().toLowerCase(); }
var openCache = null;   // one look at your tasks per request, even when adding a lot at once
// add a task due that day, unless one with the same name is already due that day (then that one comes back)
function addTaskCore(title, due, notes, list) {
  title = String(title || '').trim(); if (!title) return { ok: false, error: 'no title' };
  if (!openCache) openCache = allTasks(false).open;
  var want = taskKey(title), d = due ? String(due).slice(0, 10) : '';
  var have = openCache.filter(function (t) { return taskKey(t.title) === want && String(t.due || '').slice(0, 10) === d; })[0];
  if (have) return { ok: true, id: have.id, list: have.list, existed: true };
  var task = { title: title };
  if (d) task.due = d + 'T00:00:00.000Z';
  if (notes) task.notes = String(notes).slice(0, 8000);
  var nt = Tasks.Tasks.insert(task, list || '@default');
  var lid = list || Tasks.Tasklists.get('@default').id;
  openCache.push({ id: nt.id, list: lid, title: title, due: task.due || null });
  return { ok: true, id: nt.id, list: lid };
}
// events on that day in this calendar with the same name (ignoring caps, spaces and a \u2713 in front)
function sameDay(cal, title, d) {
  var key = function (t) { return String(t || '').replace(/^\s*\u2713\s*/, '').replace(/\s+/g, ' ').trim().toLowerCase(); };
  var want = key(title), day0 = new Date(d[0], d[1] - 1, d[2]), day1 = new Date(d[0], d[1] - 1, d[2] + 1);
  return cal.getEvents(day0, day1).filter(function (x) {
    var st = x.isAllDayEvent() ? x.getAllDayStartDate() : x.getStartTime();
    return st >= day0 && st < day1 && !x.isRecurringEvent() && key(x.getTitle()) === want;
  });
}
function out(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}
