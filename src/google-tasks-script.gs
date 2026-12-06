// Lock In ↔ Google bridge (Google Tasks + adding to Google Calendar). Runs in YOUR Google account;
// only someone with the deployment link can use it. Paste into script.google.com, add the
// "Google Tasks API" service, and deploy as a Web app.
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
    // ---- Google Tasks ----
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
function out(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}
