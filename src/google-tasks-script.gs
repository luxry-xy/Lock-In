// Lock In ↔ Google Tasks bridge. Runs in YOUR Google account; only someone with the
// deployment link can use it. Paste into script.google.com, add the "Google Tasks API" service, deploy as a Web app.
function doGet(e) {
  var p = e.parameter || {};
  if (p.action === 'complete') {
    Tasks.Tasks.patch({ status: 'completed' }, p.list, p.id);
    return out({ ok: true });
  }
  if (p.action === 'add') {
    var task = { title: p.title };
    if (p.due) task.due = p.due + 'T00:00:00.000Z';
    var t = Tasks.Tasks.insert(task, p.list || '@default');
    return out({ ok: true, id: t.id });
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
}
function out(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}
