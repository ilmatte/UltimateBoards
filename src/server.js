const express = require('express');
const fs      = require('fs');
const path    = require('path');

const app     = express();
const PORT    = process.env.PORT || 3000;
const DB_FILE = process.env.DB_FILE || path.join(__dirname, '..', 'data', 'db.json');

var DEFAULT_CONFIG = {
  lightMode: false,
  status_categories: [
    {value:'todo',        label:'To Do'},
    {value:'in_progress', label:'In Progress'},
    {value:'done',        label:'Done'}
  ],
  columns: [
    {id:'backlog',    label:'Backlog',     color:'#9b7fe8', isBacklog:true,  status_category:'todo'},
    {id:'todo',       label:'To Do',       color:'#4f7cff', isBacklog:false, status_category:'todo'},
    {id:'inprogress', label:'In Progress', color:'#f5a623', isBacklog:false, status_category:'in_progress'},
    {id:'done',       label:'Done',        color:'#36c98e', isBacklog:false, status_category:'done'}
  ]
};

function readDB() {
  if (!fs.existsSync(DB_FILE))
    fs.writeFileSync(DB_FILE, JSON.stringify({ cards:[], history:{}, config:DEFAULT_CONFIG, sprints:[] }));
  var db = JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
  if (!db.history) db.history = {};
  if (!db.config)  db.config  = JSON.parse(JSON.stringify(DEFAULT_CONFIG));
  if (!db.sprints) db.sprints = [];
  // backfill status_categories array if missing
  if (!db.config.status_categories) db.config.status_categories = JSON.parse(JSON.stringify(DEFAULT_CONFIG.status_categories));
  // backfill status_category for all columns that don't have it
  var validCatValues = db.config.status_categories.map(function(c){ return c.value; });
  (db.config.columns||[]).forEach(function(col){
    if (!col.status_category || validCatValues.indexOf(col.status_category) === -1)
      col.status_category = validCatValues[0] || 'todo';
  });
  // ensure every card has sprint_history and goal_ids
  (db.cards||[]).forEach(function(card){
    if (!card.sprint_history) card.sprint_history = [];
    if (!card.goal_ids)       card.goal_ids       = [];
    if (card.sprint_id && !card.sprint_history.find(function(e){ return e.sprint_id===card.sprint_id && !e.removed_at; })) {
      card.sprint_history.push({ sprint_id: card.sprint_id, assigned_at: card.updated_at || new Date().toISOString(), removed_at: null });
    }
  });
  // ensure every sprint has goals array
  (db.sprints||[]).forEach(function(sp){
    if (!sp.goals) sp.goals = [];
  });
  return db;
}
function writeDB(data) { fs.writeFileSync(DB_FILE, JSON.stringify(data, null, 2)); }
function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 9); }

var FIELD_LABELS = { title:'Titolo', description:'Descrizione', status:'Stato' };

function getLabelForStatus(db, statusId) {
  var col = (db.config.columns||[]).find(function(c){ return c.id===statusId; });
  return col ? col.label : statusId;
}
function labelValue(db, field, val) {
  if (field==='status') return getLabelForStatus(db, val);
  if (!val||val.trim()==='') return '(vuoto)';
  return val.length>60 ? val.slice(0,60)+'\u2026' : val;
}
function addHistory(db, cardId, action, changes) {
  if (!db.history[cardId]) db.history[cardId]=[];
  db.history[cardId].push({ id:uid(), action, changes, timestamp:new Date().toISOString() });
}

var clients = new Set();
function broadcast(event, data) {
  var msg = 'event: '+event+'\ndata: '+JSON.stringify(data)+'\n\n';
  clients.forEach(function(res){ res.write(msg); });
}

app.use(express.json());

app.use(express.static(path.join(__dirname, 'public')));

app.get('/events', function(req,res){
  res.setHeader('Content-Type','text/event-stream');
  res.setHeader('Cache-Control','no-cache');
  res.setHeader('Connection','keep-alive');
  res.flushHeaders();
  var hb = setInterval(function(){ res.write(':heartbeat\n\n'); }, 25000);
  clients.add(res);
  req.on('close', function(){ clearInterval(hb); clients.delete(res); });
});

// CONFIG
app.get('/api/config', function(req,res){ res.json(readDB().config); });
app.get('/api/config/categories', function(req,res){
  res.json(readDB().config.status_categories || []);
});
app.put('/api/config', function(req,res){
  var db=readDB();
  if (req.body.status_categories     !== undefined) db.config.status_categories = req.body.status_categories;
  if (req.body.columns               !== undefined) {
    // validate status_category values on non-backlog columns
    var validCats = (db.config.status_categories||[]).map(function(c){ return c.value; });
    var cols = req.body.columns;
    cols.forEach(function(col){
      if (!col.isBacklog && col.status_category && validCats.length && validCats.indexOf(col.status_category) === -1)
        col.status_category = validCats[0];
    });
    db.config.columns = cols;
  }
  if (req.body.lightMode             !== undefined) db.config.lightMode             = req.body.lightMode;
  if (req.body.defaultSprintDuration !== undefined) db.config.defaultSprintDuration = req.body.defaultSprintDuration;
  writeDB(db);
  broadcast('config', db.config);
  res.json(db.config);
});

// SPRINTS
app.get('/api/sprints', function(req,res){ res.json(readDB().sprints); });

app.post('/api/sprints', function(req,res){
  var db  = readDB();
  var now = new Date();
  var daysMap = { weekly:7, biweekly:14, monthly:30 };
  var days = daysMap[req.body.duration] || 7;
  var startedAt = req.body.started_at ? new Date(req.body.started_at) : now;
  var endsAt    = req.body.ends_at    ? new Date(req.body.ends_at)
                                      : new Date(startedAt.getTime() + days*24*60*60*1000);
  var sprint = {
    id:         uid(),
    name:       req.body.name     || 'Sprint',
    duration:   req.body.duration || 'weekly',
    started_at: startedAt.toISOString(),
    ends_at:    endsAt.toISOString(),
    status:     req.body.status   || 'planned'
  };
  db.sprints.push(sprint);
  writeDB(db);
  broadcast('sprint', { action:'created', sprint:sprint });
  res.status(201).json(sprint);
});

app.patch('/api/sprints/:id', function(req,res){
  var db  = readDB();
  // if activating, complete any other active sprint first
  if (req.body.status === 'active') {
    db.sprints.forEach(function(s){ if(s.status==='active') s.status='completed'; });
  }
  var idx = db.sprints.findIndex(function(s){ return s.id===req.params.id; });
  if (idx===-1) return res.status(404).json({error:'Sprint non trovato'});
  var sprint = db.sprints[idx];
  if (req.body.status     !== undefined) sprint.status     = req.body.status;
  if (req.body.name       !== undefined) sprint.name       = req.body.name;
  if (req.body.started_at !== undefined) sprint.started_at = req.body.started_at;
  if (req.body.ends_at    !== undefined) sprint.ends_at    = req.body.ends_at;
  db.sprints[idx] = sprint;
  writeDB(db);
  broadcast('sprint', { action:'updated', sprint:sprint });
  res.json(sprint);
});

// CARDS
app.get('/api/cards', function(req,res){ res.json(readDB().cards); });

app.post('/api/cards', function(req,res){
  var db   = readDB();
  var initSprintId = req.body.sprint_id || null;
  var card = {
    id:             uid(),
    title:          req.body.title,
    description:    req.body.description||'',
    status:         req.body.status||'todo',
    sprint_id:      initSprintId,
    sprint_history: initSprintId ? [{ sprint_id: initSprintId, assigned_at: new Date().toISOString(), removed_at: null }] : [],
    goal_ids:       [],
    created_at:     new Date().toISOString(),
    updated_at:     new Date().toISOString()
  };
  db.cards.push(card);
  addHistory(db, card.id, 'created', []);
  writeDB(db);
  broadcast('insert', card);
  res.status(201).json(card);
});

app.patch('/api/cards/:id', function(req,res){
  var db  = readDB();
  var idx = db.cards.findIndex(function(c){ return c.id===req.params.id; });
  if (idx===-1) return res.status(404).json({error:'Card non trovata'});
  var card    = db.cards[idx];
  var changes = [];
  ['title','description','status'].forEach(function(field){
    if (req.body[field]!==undefined && req.body[field]!==card[field]) {
      changes.push({ field, label:FIELD_LABELS[field], from:labelValue(db,field,card[field]), to:labelValue(db,field,req.body[field]) });
      card[field] = req.body[field];
    }
  });
  if (req.body.sprint_id !== undefined) {
    var oldSprintId = card.sprint_id;
    var newSprintId = req.body.sprint_id;
    var now         = new Date().toISOString();
    if (!card.sprint_history) card.sprint_history = [];

    if (newSprintId !== oldSprintId) {
      // close the open entry for the old sprint
      if (oldSprintId) {
        var oldEntry = card.sprint_history.find(function(e){ return e.sprint_id===oldSprintId && !e.removed_at; });
        if (oldEntry) {
          oldEntry.removed_at = now;
          // flag if sprint was already completed at removal time (card present at closure)
          var oldSprint = db.sprints.find(function(s){ return s.id===oldSprintId; });
          if (oldSprint && oldSprint.status === 'completed') oldEntry.closed_with_sprint = true;
        }
      }
      // open a new entry for the new sprint
      if (newSprintId) {
        card.sprint_history.push({ sprint_id: newSprintId, assigned_at: now, removed_at: null });
      }
      card.sprint_id = newSprintId;
    }
  }
  if (req.body.goal_ids !== undefined) {
    card.goal_ids = req.body.goal_ids;
  }
  card.updated_at = new Date().toISOString();
  db.cards[idx] = card;
  if (changes.length>0) addHistory(db, card.id, 'updated', changes);
  writeDB(db);
  broadcast('update', card);
  res.json(card);
});

app.delete('/api/cards/:id', function(req,res){
  var db  = readDB();
  var idx = db.cards.findIndex(function(c){ return c.id===req.params.id; });
  if (idx===-1) return res.status(404).json({error:'Card non trovata'});
  var card = db.cards[idx];
  db.cards.splice(idx,1);
  addHistory(db, card.id, 'deleted', []);
  writeDB(db);
  broadcast('delete', {id:card.id});
  res.json({ok:true});
});

app.get('/api/cards/:id/history', function(req,res){
  var db      = readDB();
  var entries = (db.history[req.params.id]||[]).slice().reverse();
  res.json(entries);
});

// SPRINT GOALS
app.get('/api/sprints/:id/goals', function(req,res){
  var db  = readDB();
  var sp  = db.sprints.find(function(s){ return s.id===req.params.id; });
  if (!sp) return res.status(404).json({error:'Sprint non trovato'});
  res.json(sp.goals || []);
});

app.post('/api/sprints/:id/goals', function(req,res){
  var db  = readDB();
  var idx = db.sprints.findIndex(function(s){ return s.id===req.params.id; });
  if (idx===-1) return res.status(404).json({error:'Sprint non trovato'});
  if (!db.sprints[idx].goals) db.sprints[idx].goals = [];
  var goal = {
    id:          uid(),
    sprint_id:   req.params.id,
    title:       req.body.title || 'Sprint Goal',
    description: req.body.description || ''
  };
  db.sprints[idx].goals.push(goal);
  writeDB(db);
  broadcast('sprint', { action:'updated', sprint:db.sprints[idx] });
  res.status(201).json(goal);
});

app.patch('/api/sprints/:id/goals/:goalId', function(req,res){
  var db  = readDB();
  var idx = db.sprints.findIndex(function(s){ return s.id===req.params.id; });
  if (idx===-1) return res.status(404).json({error:'Sprint non trovato'});
  var goals   = db.sprints[idx].goals || [];
  var gIdx    = goals.findIndex(function(g){ return g.id===req.params.goalId; });
  if (gIdx===-1) return res.status(404).json({error:'Goal non trovato'});
  if (req.body.title       !== undefined) goals[gIdx].title       = req.body.title;
  if (req.body.description !== undefined) goals[gIdx].description = req.body.description;
  db.sprints[idx].goals = goals;
  writeDB(db);
  broadcast('sprint', { action:'updated', sprint:db.sprints[idx] });
  res.json(goals[gIdx]);
});

app.delete('/api/sprints/:id/goals/:goalId', function(req,res){
  var db  = readDB();
  var idx = db.sprints.findIndex(function(s){ return s.id===req.params.id; });
  if (idx===-1) return res.status(404).json({error:'Sprint non trovato'});
  db.sprints[idx].goals = (db.sprints[idx].goals||[]).filter(function(g){ return g.id!==req.params.goalId; });
  // remove this goal_id from all cards
  db.cards.forEach(function(card){
    if (card.goal_ids) card.goal_ids = card.goal_ids.filter(function(gid){ return gid!==req.params.goalId; });
  });
  writeDB(db);
  broadcast('sprint', { action:'updated', sprint:db.sprints[idx] });
  res.json({ok:true});
});

// RESET (per testing)
app.post('/api/reset', function(req,res){
  var db = readDB();
  db.cards = [];
  db.history = {};
  db.sprints = [];
  db.config = JSON.parse(JSON.stringify(DEFAULT_CONFIG));  // Reset config to defaults
  writeDB(db);
  // Notify all clients to delete all cards and reload config
  clients.forEach(function(client) {
    client.write('event: delete\ndata: {"id":"all"}\n\n');
    client.write('event: config\ndata: '+JSON.stringify(db.config)+'\n\n');
  });
  res.json({ok:true, message:'Database resettato'});
});


if (require.main === module) {
  app.listen(PORT, function(){
    console.log('Kanban server avviato su http://localhost:'+PORT);
    console.log('Database: '+DB_FILE);
  });
}

module.exports = app;
module.exports.readDB = readDB;
module.exports.writeDB = writeDB;
module.exports.uid = uid;
module.exports.getLabelForStatus = getLabelForStatus;
module.exports.labelValue = labelValue;
module.exports.addHistory = addHistory;
module.exports.broadcast = broadcast;
module.exports.clients = clients;
