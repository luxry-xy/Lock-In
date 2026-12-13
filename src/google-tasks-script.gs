// Lock In ↔ Google bridge (Google Tasks, adding to Google Calendar, backups and your Inbox).
// Runs in YOUR Google account; only someone with the deployment link can use it. Paste into
// script.google.com, add the "Google Tasks API" service, and deploy as a Web app.
// Email: only reads your recent inbox (never sends, changes or deletes anything), and only when Lock In
// sends the private key below. Lock In fills the key in when you copy the script from its Settings.
var MAIL_KEY = '__LOCKIN_MAIL_KEY__';
function doGet(e) {
  var p = e.parameter || {};
  try {
    // ---- Google Calendar: add / remove something due ----
    if (p.action === 'addEvent') {
      var cal = (p.cal && CalendarApp.getCalendarById(p.cal)) || CalendarApp.getDefaultCalendar();
      var d = p.date.split('-').map(Number);
      var ev;
      if (p.time) {
        var t = p.time.split(':').map(Number);
        var start = new Date(d[0], d[1] - 1, d[2], t[0], t[1]);
        ev = cal.createEvent(p.title, start, new Date(start.getTime() + 30 * 60000));
      } else {
        ev = cal.createAllDayEvent(p.title, new Date(d[0], d[1] - 1, d[2]));
      }
      if (p.desc) ev.setDescription(String(p.desc));
      return out({ ok: true, id: ev.getId(), calendar: cal.getName() });
    }
    if (p.action === 'deleteEvent') {
      var c = (p.cal && CalendarApp.getCalendarById(p.cal)) || CalendarApp.getDefaultCalendar();
      var found = c.getEventById(p.id);
      if (found) found.deleteEvent();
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
    if (p.action === 'getBackup') return getBackup();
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
    // ---- Google Tasks ----
    if (p.action === 'moveTask') {
      Tasks.Tasks.patch({ due: p.date + 'T00:00:00.000Z' }, p.list, p.id);
      return out({ ok: true });
    }
    if (p.action === 'complete') {
      Tasks.Tasks.patch({ status: 'completed' }, p.list, p.id);
      return out({ ok: true });
    }
    if (p.action === 'add') {
      var task = { title: p.title };
      if (p.due) task.due = p.due + 'T00:00:00.000Z';
      var nt = Tasks.Tasks.insert(task, p.list || '@default');
      return out({ ok: true, id: nt.id });
    }
    var lists = Tasks.Tasklists.list({ maxResults: 100 }).items || [];
    var tasks = [];
    lists.forEach(function (l) {
      var token;
      do {
        var r = Tasks.Tasks.list(l.id, { showCompleted: false, showHidden: false, maxResults: 100, pageToken: token });
        (r.items || []).forEach(function (t) {
          if (!t.title) return;
          tasks.push({ id: t.id, list: l.id, listName: l.title, title: t.title, notes: t.notes || '', due: t.due || null });
        });
        token = r.nextPageToken;
      } while (token);
    });
    return out({ tasks: tasks });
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
    if (b.action === 'saveBackup') {
      var data = String(b.data || ''), props = PropertiesService.getUserProperties();
      if (data.length > 400000) return out({ ok: false, error: 'backup too big' });
      var old = Number(props.getProperty('lockinBackupParts') || 0), parts = {}, n = 0;
      for (var i = 0; i < data.length; i += 8000) parts['lockinBackup_' + (n++)] = data.slice(i, i + 8000);
      parts.lockinBackupParts = String(n); parts.lockinBackupAt = String(Date.now());
      props.setProperties(parts);
      for (var j = n; j < old; j++) props.deleteProperty('lockinBackup_' + j);
      return out({ ok: true, savedAt: Number(parts.lockinBackupAt), parts: n });
    }
    return out({ ok: false, error: 'unknown action' });
  } catch (err) {
    return out({ ok: false, error: String(err) });
  }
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
function out(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}
