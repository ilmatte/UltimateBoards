var cards  = [];
var editId = null;
var dragId = null;
var ph     = null;

// ── HELPERS ───────────────────────────────────────────────
function esc(s){return String(s||'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/\n/g,'<br>');}
function setStatus(ok){document.getElementById('statusDot').className='status-dot '+(ok?'ok':'err');document.getElementById('statusTxt').textContent=ok?'Connesso':'Disconnesso';}
function hideLoader(){var el=document.getElementById('loader');el.classList.add('hidden');setTimeout(function(){el.style.display='none';},350);}
function showErr(msg){var b=document.getElementById('errBanner');b.textContent=msg;b.classList.add('show');setTimeout(function(){b.classList.remove('show');},4000);}
function showOk(msg){var b=document.getElementById('okBanner');b.textContent=msg;b.style.display='block';setTimeout(function(){b.style.display='none';},3000);}

// ── RENDER ────────────────────────────────────────────────
// ── CARD STATUS SELECT HELPER ────────────────────────────────
function buildCardStatusSelect(card) {
  var sel = document.createElement('select');
  sel.className = 'card-status-select';
  var curCol = columns.find(function(c){ return c.id === card.status; });
  var color  = curCol ? curCol.color : 'var(--muted)';
  sel.style.color       = color;
  sel.style.borderColor = color + '66';
  var ordered = columns.filter(function(c){ return c.isBacklog; })
    .concat(columns.filter(function(c){ return !c.isBacklog; }));
  ordered.forEach(function(col) {
    var opt = document.createElement('option');
    opt.value       = col.id;
    opt.textContent = col.label;
    if (col.id === card.status) opt.selected = true;
    sel.appendChild(opt);
  });
  sel.addEventListener('mousedown', function(e){ e.stopPropagation(); });
  sel.addEventListener('change', function(e) {
    e.stopPropagation();
    var newStatus = sel.value;
    if (newStatus === card.status) return;
    var old = card.status;
    card.status = newStatus;
    render();
    apiFetch('PATCH', '/api/cards/'+card.id, { status: newStatus })
      .catch(function(){ card.status = old; render(); });
  });
  return sel;
}

function cardGoalTagsHtml(card) {
  if (!card.sprint_id || !card.goal_ids || !card.goal_ids.length) return '';
  var sp = sprints.find(function(s){ return s.id === card.sprint_id; });
  if (!sp || !sp.goals || !sp.goals.length) return '';
  var titles = [];
  sp.goals.forEach(function(g){
    if (card.goal_ids.indexOf(g.id) !== -1) titles.push(g.title);
  });
  if (!titles.length) return '';
  return '<div class="card-goal-section"><span class="card-goal-section-label">Sprint Goals</span><div class="card-goal-tags">' +
    titles.map(function(t){ return '<span class="card-goal-tag">' + esc(t) + '</span>'; }).join('') +
  '</div></div>';
}

function render(){
  var byCol={}; columns.forEach(function(col){ byCol[col.id]=[]; });
  cards.forEach(function(c){if(byCol[c.status])byCol[c.status].push(c);});
  columns.forEach(function(colCfg){ var col=colCfg.id;
    var list=document.getElementById('list-'+col);
    if(!list) return;
    var empty=document.getElementById('emp-'+col);
    var cntEl=document.getElementById('cnt-'+col);

    // In sprint mode: split by sprint_id
    var colCards = byCol[col] || [];
    var _sv = currentSprintView || activeSprint;
    // sprint columns: only cards explicitly assigned to this sprint
    // parking lot: cards with no sprint_id (pre-existing) or assigned to a different sprint
    var sprintCards  = _sv ? colCards.filter(function(c){ return c.sprint_id===_sv.id; }) : colCards;
    var parkingCards = _sv ? colCards.filter(function(c){ return !c.sprint_id || c.sprint_id===_sv.id ? false : !sprints.find(function(s){ return s.id===c.sprint_id; }) || sprints.find(function(s){ return s.id===c.sprint_id; }).status==='completed'; }) : [];

    // For backlog columns: aggregate cards from ALL backlog cols into the first backlog sidebar
    var backlogCols = columns.filter(function(c){ return c.isBacklog; });
    var isFirstBacklog = colCfg.isBacklog && backlogCols.length && backlogCols[0].id === col;
    var isNonFirstBacklog = colCfg.isBacklog && backlogCols.length && backlogCols[0].id !== col;
    if (isNonFirstBacklog) return; // skip — cards folded into first backlog

    var allBacklogCards = isFirstBacklog
      ? cards.filter(function(c){ return backlogCols.some(function(bc){ return bc.id === c.status; }); })
      : null;
    var displayCards = isFirstBacklog ? allBacklogCards : (colCfg.isBacklog ? [] : null);

    if(cntEl) cntEl.textContent = isFirstBacklog ? allBacklogCards.length : sprintCards.length;

    // parking lot counts
    if(_sv){
      var pcnt = document.getElementById('pcnt-'+col);
      var ppc  = document.getElementById('parkingCount');
      if(pcnt) pcnt.textContent = parkingCards.length;
      if(ppc)  ppc.textContent  = cards.filter(function(c){ return !c.sprint_id && columns.some(function(sc){ return !sc.isBacklog && sc.id===c.status; }); }).length;
    }

    // render sprint list
    list.innerHTML='';
    var cardsToRender = isFirstBacklog ? allBacklogCards : (_sv && !colCfg.isBacklog ? sprintCards : colCards);
    cardsToRender.forEach(function(c){
      var el=document.createElement('div');
      el.className='card';el.draggable=true;el.dataset.id=c.id;
      el.innerHTML='<div class="card-header"><span class="card-top-id">#'+String(c.id).slice(-6).toUpperCase()+'</span><span class="card-title">'+esc(c.title)+'</span></div>'+
        (c.description?'<div class="card-desc">'+esc(c.description)+'</div>':'')+
        '<div class="card-foot">'+
        cardGoalTagsHtml(c)+
        '<div class="card-btns">'+
          '<div class="cbtn del" data-action="delete" data-id="'+c.id+'" title="Elimina"><svg viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><line x1="1" y1="3" x2="11" y2="3"/><path d="M4 3V2h4v1"/><path d="M2 3l.8 7.5h6.4L10 3"/></svg></div>'+
        '</div></div>';
      if (colCfg.isBacklog) {
        var hd = el.querySelector('.card-header');
        var statusSel = buildCardStatusSelect(c);
        statusSel.style.marginTop = '4px';
        hd.parentNode.insertBefore(statusSel, hd.nextSibling);
      }
      el.addEventListener('dragstart',onDragStart);
      el.addEventListener('dragend',onDragEnd);
      el.addEventListener('click',function(e){
        if(e.target.closest('[data-action]'))return;
        openDetail(c.id);
      });
      list.appendChild(el);
    });
    var showEmpty = isFirstBacklog ? allBacklogCards.length===0 : (_sv && !colCfg.isBacklog ? sprintCards.length===0 : colCards.length===0);
    if(empty) empty.style.display=showEmpty?'block':'none';

    // render parking list
    if(_sv && !colCfg.isBacklog){
      var plist = document.getElementById('plist-'+col);
      var pemp  = document.getElementById('pemp-'+col);
      if(plist){
        plist.innerHTML='';
        parkingCards.forEach(function(c){
          var el2=document.createElement('div');
          el2.className='card';el2.draggable=true;el2.dataset.id=c.id;
          el2.innerHTML='<div class="card-header"><span class="card-top-id">#'+String(c.id).slice(-6).toUpperCase()+'</span><span class="card-title">'+esc(c.title)+'</span></div>'+
            (c.description?'<div class="card-desc">'+esc(c.description)+'</div>':'')+
            '<div class="card-foot">'+
            cardGoalTagsHtml(c)+
            '<div class="card-btns">'+
              '<div class="cbtn del" data-action="delete" data-id="'+c.id+'"><svg viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><line x1="1" y1="3" x2="11" y2="3"/><path d="M4 3V2h4v1"/><path d="M2 3l.8 7.5h6.4L10 3"/></svg></div>'+
            '</div></div>';
          el2.addEventListener('dragstart',onDragStart);
          el2.addEventListener('dragend',onDragEnd);
          el2.addEventListener('click',function(e){ if(e.target.closest('[data-action]'))return; openDetail(c.id); });
          plist.appendChild(el2);
        });
        if(pemp) pemp.style.display=parkingCards.length===0?'block':'none';
      }
    }
  });
  document.getElementById('cardCount').textContent=cards.length+' card';
}

// ── API ───────────────────────────────────────────────────
async function apiFetch(method,path,body){
  var opts={method:method,headers:{'Content-Type':'application/json'}};
  if(body)opts.body=JSON.stringify(body);
  var res=await fetch(path,opts);
  if(!res.ok){var t=await res.text();throw new Error(t);}
  return res.json();
}

// ── REALTIME (SSE) ────────────────────────────────────────
function connectSSE(){
  var es=new EventSource('/events');
  es.addEventListener('insert',function(e){
    var card=JSON.parse(e.data);
    if(!cards.find(function(c){return c.id===card.id;})){
      cards.push(card);
      var sv = currentSprintView || activeSprint;
      if (card.sprint_id && sv && card.sprint_id !== sv.id) { renderApp(); } else { render(); }
    }
  });
  es.addEventListener('update',function(e){
    var card=JSON.parse(e.data);
    var idx=cards.findIndex(function(c){return c.id===card.id;});
    if(idx!==-1){
      var prev=cards[idx];
      cards[idx]=card;
      var sv=currentSprintView||activeSprint;
      var affectsFuture = (prev.sprint_id && sv && prev.sprint_id!==sv.id) ||
                         (card.sprint_id && sv && card.sprint_id!==sv.id);
      if(affectsFuture){renderApp();}else{render();}
    }
  });
  es.addEventListener('delete',function(e){
    var d=JSON.parse(e.data);
    var deleted=cards.find(function(c){return c.id===d.id;});
    cards=cards.filter(function(c){return c.id!==d.id;});
    var sv=currentSprintView||activeSprint;
    if(deleted&&deleted.sprint_id&&sv&&deleted.sprint_id!==sv.id){renderApp();}else{render();}
  });
  es.addEventListener('config', function(e){
    var cfg = JSON.parse(e.data);
    columns   = cfg.columns   || columns;
    lightMode = cfg.lightMode !== undefined ? cfg.lightMode : lightMode;
    STATUS_LABELS = {};
    columns.forEach(function(col){ STATUS_LABELS[col.id] = col.label; });
    applyTheme();
    renderBoard();
    render();
    populateStatusSelects();
    if (document.getElementById('cfgOverlay').classList.contains('open') && !_cfgLocalUpdate) renderCfgColumns();
    _cfgLocalUpdate = false;
  });
  es.addEventListener('sprint', function(e){
    var data=JSON.parse(e.data);
    var idx=sprints.findIndex(function(s){return s.id===data.sprint.id;});
    var incoming = data.sprint;
    // if we already applied this change locally, just sync the data silently
    if (idx !== -1 && sprints[idx]._local) {
      delete sprints[idx]._local;
      sprints[idx] = incoming; // sync server data without re-render
      return;
    }
    if(idx!==-1) sprints[idx]=incoming; else sprints.push(incoming);
    syncActiveSprint();
    if(!currentSprintView || currentSprintView.id===incoming.id) currentSprintView=incoming.status==='completed'?getLatestSprint():incoming;
    renderApp();
    updateSprintBtn();
    // refresh goals if the updated sprint goals area is visible
    renderGoalsArea(incoming.id);
  });
  es.onopen=function(){setStatus(true);};
  es.onerror=function(){setStatus(false);};
}

// ── CRUD ──────────────────────────────────────────────────
document.addEventListener('click',function(e){
  var btn=e.target.closest('[data-action]');
  if(!btn)return;
  e.stopPropagation();
  if(btn.dataset.action==='edit')editCard(btn.dataset.id);
  if(btn.dataset.action==='delete')deleteCard(btn.dataset.id);
});

async function deleteCard(id){
  if(!confirm('Eliminare questa card?'))return;
  var deleted=cards.find(function(c){return c.id===id;});
  cards=cards.filter(function(c){return c.id!==id;});
  var sv=currentSprintView||activeSprint;
  if(deleted&&deleted.sprint_id&&sv&&deleted.sprint_id!==sv.id){renderApp();}else{render();}
  try{await apiFetch('DELETE','/api/cards/'+id);}
  catch(err){showErr('Errore eliminazione');await loadCards();}
}
function editCard(id){
  var c=cards.find(function(x){return x.id===id;});if(!c)return;
  editId=id;
  document.getElementById('mTitle').textContent='Modifica card';
  document.getElementById('iTitle').value=c.title;
  document.getElementById('iDesc').value=c.description||'';
  document.getElementById('iStatus').value=c.status;
  document.getElementById('backdrop').classList.add('open');
  setTimeout(function(){document.getElementById('iTitle').focus();},130);
}

// ── MODAL ─────────────────────────────────────────────────
function openModal(status, sprintId){
  editId=null;
  openModal._sprintId = sprintId || null;
  document.getElementById('mTitle').textContent='Nuova card';
  document.getElementById('iTitle').value='';
  document.getElementById('iDesc').value='';
  document.getElementById('iStatus').value=status||'todo';
  document.getElementById('backdrop').classList.add('open');
  setTimeout(function(){document.getElementById('iTitle').focus();},130);
}
function closeModal(){document.getElementById('backdrop').classList.remove('open');editId=null;}
function onBgClick(e){if(e.target===document.getElementById('backdrop'))closeModal();}

async function saveCard(){
  var title=document.getElementById('iTitle').value.trim();
  var desc=document.getElementById('iDesc').value.trim();
  var status=document.getElementById('iStatus').value;
  if(!title){var inp=document.getElementById('iTitle');inp.style.borderColor='#ff6b6b';inp.focus();setTimeout(function(){inp.style.borderColor='';},1400);return;}
  var btn=document.getElementById('btnSave');
  btn.classList.add('loading');btn.disabled=true;
  try{
    if(editId){
      await apiFetch('PATCH','/api/cards/'+editId,{title:title,description:desc,status:status});
      // l'SSE 'update' aggiorna lo stato
    }else{
      var newCard = {title:title,description:desc,status:status};
      if(openModal._sprintId) newCard.sprint_id = openModal._sprintId;
      await apiFetch('POST','/api/cards', newCard);
      // l'SSE 'insert' aggiunge la card
    }
    closeModal();
  }catch(err){showErr('Errore salvataggio: '+err.message);}
  finally{btn.classList.remove('loading');btn.disabled=false;}
}

// ── KEYBOARD ──────────────────────────────────────────────
document.addEventListener('keydown',function(e){
  if(e.key==='Escape')closeModal();
  if(e.key==='Enter'&&(e.metaKey||e.ctrlKey)&&document.getElementById('backdrop').classList.contains('open'))saveCard();
});

// ── DRAG & DROP ───────────────────────────────────────────
function onDragStart(e){dragId=e.currentTarget.dataset.id;e.currentTarget.classList.add('dragging');e.dataTransfer.effectAllowed='move';e.dataTransfer.setData('text/plain',dragId);}
function onDragEnd(e){e.currentTarget.classList.remove('dragging');removePh();document.querySelectorAll('.column,.sprint-row-col').forEach(function(c){c.classList.remove('over');});dragId=null;}
function isDragAllowed(fromStatus, toStatus) {
  var fromCol = columns.find(function(c){ return c.id === fromStatus; });
  if (fromCol && fromCol.isBacklog) {
    // backlog can only drop onto the first workflow column
    var firstWorkflow = columns.find(function(c){ return !c.isBacklog; });
    if (!firstWorkflow || toStatus !== firstWorkflow.id) return false;
  }
  return true;
}
function onDragOver(e){
  e.preventDefault();
  var col=e.currentTarget;
  var toStatus=col.dataset.col;
  var draggingCard=cards.find(function(x){return x.id===dragId;});
  var fromStatus=draggingCard?draggingCard.status:null;
  if(fromStatus && !isDragAllowed(fromStatus,toStatus)){
    e.dataTransfer.dropEffect='none';
    return;
  }
  e.dataTransfer.dropEffect='move';
  col.classList.add('over');
  var list=col.querySelector('.cards-list');
  if(!ph){ph=document.createElement('div');ph.className='drop-ph';}
  var after=getDragAfter(list,e.clientY);
  if(after===null)list.appendChild(ph);else list.insertBefore(ph,after);
}
function onDragLeave(e){var col=e.currentTarget;if(!col.contains(e.relatedTarget)){col.classList.remove('over');removePh();}}
async function onDrop(e,status,intoSprint){
  e.preventDefault();
  var col=e.currentTarget;col.classList.remove('over');removePh();
  if(!dragId)return;
  var c=cards.find(function(x){return x.id===dragId;});
  if(!c){dragId=null;return;}
  if(!isDragAllowed(c.status,status)){dragId=null;return;}

  var oldStatus   = c.status;
  var oldSprintId = c.sprint_id;

  // determine new sprint_id
  var newSprintId = c.sprint_id;
  var _activeSprint = currentSprintView || activeSprint;
  if(_activeSprint){
    var targetColCfg = columns.find(function(cl){ return cl.id===status; });
    if(targetColCfg && targetColCfg.isBacklog){
      newSprintId = null; // moving to backlog removes from sprint
    } else if(intoSprint===true){
      newSprintId = _activeSprint.id; // dropped into sprint area
    } else if(intoSprint===false){
      newSprintId = null; // dropped into parking
    }
  }

  if(c.status===status && c.sprint_id===newSprintId){dragId=null;return;}

  // detect if move involves a future sprint (not the current view)
  var sv = currentSprintView || activeSprint;
  var touchesFuture = (oldSprintId && sv && oldSprintId !== sv.id) ||
                      (newSprintId && sv && newSprintId !== sv.id);

  c.status    = status;
  c.sprint_id = newSprintId;
  if (touchesFuture) { renderApp(); } else { render(); }

  var patch = {status:status};
  if(newSprintId !== oldSprintId) patch.sprint_id = newSprintId;
  try{await apiFetch('PATCH','/api/cards/'+dragId, patch);}
  catch(err){showErr('Errore aggiornamento');c.status=oldStatus;c.sprint_id=oldSprintId;if(touchesFuture){renderApp();}else{render();}}
  dragId=null;
}
function removePh(){if(ph&&ph.parentNode)ph.parentNode.removeChild(ph);ph=null;}
function getDragAfter(list,y){
  var els=Array.prototype.slice.call(list.querySelectorAll('.card:not(.dragging)'));
  var closest=null,off=-Infinity;
  els.forEach(function(el){var b=el.getBoundingClientRect();var o=y-b.top-b.height/2;if(o<0&&o>off){off=o;closest=el;}});
  return closest;
}


// ── DETAIL MODAL ──────────────────────────────────────────
var detailCardId = null;
var STATUS_LABELS = {}; // populated from columns config

function fmtDate(iso){
  if(!iso)return '—';
  var d=new Date(iso);
  return d.toLocaleDateString('it-IT',{day:'2-digit',month:'short',year:'numeric'})+' '+d.toLocaleTimeString('it-IT',{hour:'2-digit',minute:'2-digit'});
}

function openDetail(id){
  var c=cards.find(function(x){return x.id===id;});
  if(!c)return;
  detailCardId=id;

  document.getElementById('detailTitle').textContent=c.title;

  var badge=document.getElementById('detailBadge');
  badge.className='status-badge '+c.status;
  document.getElementById('detailBadgeLabel').textContent=STATUS_LABELS[c.status]||c.status;

  var descEl=document.getElementById('detailDesc');
  if(c.description&&c.description.trim()){descEl.textContent=c.description;descEl.className='detail-desc';}
  else{descEl.textContent='Nessuna descrizione';descEl.className='detail-desc empty';}

  document.getElementById('detailCreated').textContent=fmtDate(c.created_at);
  document.getElementById('detailUpdated').textContent=fmtDate(c.updated_at);
  document.getElementById('detailId').textContent='#'+String(c.id).slice(-6).toUpperCase();

  // populate sprint goals section
  var goalsSection = document.getElementById('detailGoalsSection');
  var goalsList    = document.getElementById('detailGoalsList');
  var goalIds = c.goal_ids || [];
  var sprintGoals = [];
  if (c.sprint_id && goalIds.length) {
    var goalSprint = sprints.find(function(s){ return s.id === c.sprint_id; });
    if (goalSprint) sprintGoals = (goalSprint.goals || []).filter(function(g){ return goalIds.indexOf(g.id) !== -1; });
  }
  if (sprintGoals.length) {
    goalsSection.style.display = '';
    goalsList.innerHTML = '';
    sprintGoals.forEach(function(goal) {
      var row = document.createElement('div');
      row.className = 'detail-goal-row';
      var dot = document.createElement('div'); dot.className = 'detail-goal-dot';
      var title = document.createElement('span'); title.className = 'detail-goal-title'; title.textContent = goal.title;
      var unlink = document.createElement('div');
      unlink.className = 'goal-assoc-unlink';
      unlink.title = 'Rimuovi associazione';
      unlink.innerHTML = '<svg viewBox="0 0 10 10" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><line x1="1" y1="1" x2="9" y2="9"/><line x1="9" y1="1" x2="1" y2="9"/></svg>';
      (function(cardId, goalId, sprintId){
        unlink.addEventListener('click', function(){
          disassociateCardFromGoal(cardId, goalId, sprintId);
          row.remove();
          if (!goalsList.children.length) goalsSection.style.display = 'none';
        });
      })(c.id, goal.id, c.sprint_id);
      row.appendChild(dot); row.appendChild(title); row.appendChild(unlink);
      goalsList.appendChild(row);
    });
  } else {
    goalsSection.style.display = 'none';
  }
  // reset to detail view
  cancelInlineEdit();
  // close any open expand panel first
  var section=document.getElementById('expandSection');
  if(section){section.classList.remove('open');}
  document.getElementById('historyPanel').classList.remove('visible');
  document.getElementById('infoPanel').classList.remove('visible');
  activePanel=null;

  // populate sprint history in info panel
  var shList = document.getElementById('detailSprintHistory');
  if (shList) {
    var sprintsToShow = [];
    var seenIds = {};

    // Show completed sprints only if the card was present when the sprint closed
    // (flagged by endSprint as closed_with_sprint: true)
    (c.sprint_history || []).forEach(function(e) {
      if (seenIds[e.sprint_id]) return;
      if (!e.closed_with_sprint) return;
      var sp = sprints.find(function(s){ return s.id===e.sprint_id; });
      if (sp && sp.status === 'completed') {
        seenIds[e.sprint_id] = true;
        sprintsToShow.push({ sprint_id: e.sprint_id, isCurrent: false });
      }
    });

    // Also show current assignment (active or planned sprint), not yet closed
    if (c.sprint_id && !seenIds[c.sprint_id]) {
      var curSp = sprints.find(function(s){ return s.id===c.sprint_id; });
      if (curSp && curSp.status !== 'completed') {
        seenIds[c.sprint_id] = true;
        sprintsToShow.push({ sprint_id: c.sprint_id, isCurrent: true });
      }
    }

    if (sprintsToShow.length === 0) {
      shList.innerHTML = '<div class="sprint-history-item no-sprint">Nessuno sprint assegnato</div>';
    } else {
      // current first, then completed sorted by started_at desc
      sprintsToShow.sort(function(a, b) {
        if (a.isCurrent && !b.isCurrent) return -1;
        if (!a.isCurrent && b.isCurrent) return 1;
        var sa = sprints.find(function(s){ return s.id===a.sprint_id; });
        var sb = sprints.find(function(s){ return s.id===b.sprint_id; });
        if (!sa || !sb) return 0;
        return new Date(sb.started_at) - new Date(sa.started_at);
      });
      shList.innerHTML = sprintsToShow.map(function(item) {
        var sp = sprints.find(function(s){ return s.id===item.sprint_id; });
        if (!sp) return '';
        var dotColor   = sp.status==='active' ? 'var(--accent)' : sp.status==='planned' ? 'var(--prog)' : 'var(--subtle)';
        var badgeClass = item.isCurrent ? (sp.status==='active' ? 'current-sprint' : sp.status) : sp.status;
        var badgeLabel = sp.status==='completed' ? 'completato' : sp.status==='active' ? (item.isCurrent ? 'corrente' : 'attivo') : 'pianificato';
        return '<div class="sprint-history-item'+(item.isCurrent?' current':'')+'">' +
          '<div class="shi-dot" style="background:'+dotColor+'"></div>' +
          '<span class="shi-name">'+esc(sp.name)+'</span>' +
          '<span class="shi-badge '+badgeClass+'">'+badgeLabel+'</span>' +
        '</div>';
      }).filter(Boolean).join('');
      if (!shList.innerHTML) shList.innerHTML = '<div class="sprint-history-item no-sprint">Nessuno sprint assegnato</div>';
    }
  }

  var hb=document.getElementById('historyLinkBtn');
  var ib=document.getElementById('infoLinkBtn');
  if(hb)hb.style.opacity='';
  if(ib)ib.style.opacity='';

  // auto-open info panel
  document.getElementById('infoPanel').classList.add('visible');
  if(section) section.classList.add('open');
  activePanel = 'info';
  if(ib) ib.style.opacity='1';
  if(hb) hb.style.opacity='.45';

  // wire inline edit on click
  setTimeout(function(){
    var tf = document.getElementById('detailTitle');
    var df = document.getElementById('detailDesc');
    tf.onclick = function(){ enterInlineEdit(); setTimeout(function(){ if(titleInput) titleInput.focus(); },50); };
    df.onclick = function(){ enterInlineEdit(); setTimeout(function(){ if(descInput){ descInput.focus(); descInput.setSelectionRange(descInput.value.length,descInput.value.length); } },50); };
  }, 0);

  document.getElementById('detailBackdrop').classList.add('open');
}

function closeDetail(){
  cancelInlineEdit();
  document.getElementById('detailBackdrop').classList.remove('open');
  detailCardId=null;
}
function onDetailBgClick(e){if(e.target===document.getElementById('detailBackdrop'))closeDetail();}

function editFromDetail(){
  var id = detailCardId;
  closeDetail();
  setTimeout(function(){ editCard(id); }, 80);
}

// EXPAND PANELS (history / info)
var activePanel = null;

async function togglePanel(name) {
  var section = document.getElementById('expandSection');
  var histBtn = document.getElementById('historyLinkBtn');
  var infoBtn = document.getElementById('infoLinkBtn');

  // Closing the same panel
  if (activePanel === name) {
    section.classList.remove('open');
    document.getElementById('historyPanel').classList.remove('visible');
    document.getElementById('infoPanel').classList.remove('visible');
    histBtn.style.opacity = ''; infoBtn.style.opacity = '';
    activePanel = null;
    return;
  }

  // Switch or open
  document.getElementById('historyPanel').classList.remove('visible');
  document.getElementById('infoPanel').classList.remove('visible');
  activePanel = name;

  if (name === 'history') {
    histBtn.style.opacity = '1'; infoBtn.style.opacity = '.45';
    var list = document.getElementById('historyList');
    list.innerHTML = '<div class="history-empty">Caricamento...</div>';
    document.getElementById('historyPanel').classList.add('visible');
    section.classList.add('open');
    try {
      var entries = await apiFetch('GET', '/api/cards/' + detailCardId + '/history');
      if (entries.length === 0) { list.innerHTML = '<div class="history-empty">Nessuna modifica registrata</div>'; return; }
      var ACTION_LABELS = {created:'Card creata', updated:'Card modificata', deleted:'Card eliminata'};
      list.innerHTML = entries.map(function(e, i) {
        var changesHtml = '';
        if (e.changes && e.changes.length > 0) {
          changesHtml = '<div class="h-changes">' + e.changes.map(function(ch) {
            return '<div class="h-change"><span class="field-name">'+esc(ch.label)+'</span><span class="arrow">&#8594;</span><span class="val-from">'+esc(ch.from)+'</span><span class="arrow">&#8594;</span><span class="val-to">'+esc(ch.to)+'</span></div>';
          }).join('') + '</div>';
        }
        var isLast = (i === entries.length - 1);
        return '<div class="h-entry">'+
          '<div class="h-timeline"><div class="h-dot '+e.action+'"></div>'+(isLast?'':'<div class="h-line"></div>')+'</div>'+
          '<div class="h-content">'+
            '<div class="h-action">'+(ACTION_LABELS[e.action]||e.action)+'</div>'+
            '<div class="h-time">'+fmtDate(e.timestamp)+'</div>'+
            changesHtml+
          '</div>'+
        '</div>';
      }).join('');
    } catch(err) { list.innerHTML = '<div class="history-empty">Errore nel caricamento</div>'; }

  } else if (name === 'info') {
    infoBtn.style.opacity = '1'; histBtn.style.opacity = '.45';
    document.getElementById('infoPanel').classList.add('visible');
    section.classList.add('open');
  }
}

function hidePanel() {
  if (activePanel) togglePanel(activePanel);
}



// ── INLINE EDIT ───────────────────────────────────────────
var inlineEditing = false;
var titleInput = null;
var descInput  = null;

function enterInlineEdit() {
  if (inlineEditing) return;
  inlineEditing = true;

  var c = cards.find(function(x){ return x.id === detailCardId; });
  if (!c) return;

  // Title: hide display div, insert input in its place
  var titleEl = document.getElementById('detailTitle');
  titleEl.style.display = 'none';
  titleInput = document.createElement('input');
  titleInput.type = 'text';
  titleInput.className = 'detail-inline-input title-input';
  titleInput.value = c.title;
  titleInput.maxLength = 120;
  titleEl.parentNode.insertBefore(titleInput, titleEl.nextSibling);

  // Desc: hide display div, insert textarea in its place
  var descEl = document.getElementById('detailDesc');
  descEl.style.display = 'none';
  descInput = document.createElement('textarea');
  descInput.className = 'detail-inline-input desc-input';
  descInput.value = c.description || '';
  descEl.parentNode.insertBefore(descInput, descEl.nextSibling);

  // Status select
  document.getElementById('detailStatusSel').value = c.status;

  // Show edit bar, hide footer
  document.getElementById('detailEditBar').classList.add('visible');
  document.getElementById('detailFooter').style.display = 'none';
}

function cancelInlineEdit() {
  if (!inlineEditing) return;
  inlineEditing = false;

  // Restore title
  var titleEl = document.getElementById('detailTitle');
  titleEl.style.display = '';
  if (titleInput && titleInput.parentNode) titleInput.parentNode.removeChild(titleInput);
  titleInput = null;

  // Restore desc
  var descEl = document.getElementById('detailDesc');
  descEl.style.display = '';
  if (descInput && descInput.parentNode) descInput.parentNode.removeChild(descInput);
  descInput = null;

  // Hide edit bar, show footer
  document.getElementById('detailEditBar').classList.remove('visible');
  document.getElementById('detailFooter').style.display = '';
}

async function saveInlineEdit() {
  if (!inlineEditing || !detailCardId) return;
  var title = titleInput ? titleInput.value.trim() : '';
  if (!title) {
    titleInput.style.borderColor = '#ff6b6b';
    titleInput.focus();
    setTimeout(function(){ titleInput.style.borderColor = ''; }, 1400);
    return;
  }
  var desc   = descInput ? descInput.value.trim() : '';
  var status = document.getElementById('detailStatusSel').value;

  var btn = document.getElementById('detailSaveBtn');
  btn.classList.add('loading'); btn.disabled = true;
  try {
    await apiFetch('PATCH', '/api/cards/' + detailCardId, { title: title, description: desc, status: status });
    // SSE will update cards array; update detail view immediately
    cancelInlineEdit();
    // re-open with updated data once SSE fires — or update manually now
    var idx = cards.findIndex(function(x){ return x.id === detailCardId; });
    if (idx !== -1) {
      cards[idx].title = title;
      cards[idx].description = desc;
      cards[idx].status = status;
      render();
      openDetail(detailCardId);
    }
  } catch(err) {
    showErr('Errore salvataggio: ' + err.message);
  } finally {
    btn.classList.remove('loading'); btn.disabled = false;
  }
}



// ── CONFIG (columns + theme) ──────────────────────────────────────────
var COLOR_PALETTE = ['#4f7cff','#f5a623','#36c98e','#9b7fe8','#ff6b6b','#20c9d1','#ff9f40','#a3e635','#f472b6','#64748b'];

var DEFAULT_SPRINT_DURATION = 'biweekly';

var DEFAULT_COLUMNS = [
  {id:'backlog',    label:'Backlog',     color:'#9b7fe8', isBacklog:true,  status_category:'todo'},
  {id:'todo',       label:'To Do',       color:'#4f7cff', isBacklog:false, status_category:'todo'},
  {id:'inprogress', label:'In Progress', color:'#f5a623', isBacklog:false, status_category:'in_progress'},
  {id:'done',       label:'Done',        color:'#36c98e', isBacklog:false, status_category:'done'}
];

var columns   = [];
var lightMode = false;

async function loadConfig() {
  try {
    var cfg = await apiFetch('GET', '/api/config');
    columns               = cfg.columns               || JSON.parse(JSON.stringify(DEFAULT_COLUMNS));
    lightMode             = cfg.lightMode             || false;
    defaultSprintDuration = cfg.defaultSprintDuration || DEFAULT_SPRINT_DURATION;
  } catch(e) {
    columns               = JSON.parse(JSON.stringify(DEFAULT_COLUMNS));
    lightMode             = false;
    defaultSprintDuration = DEFAULT_SPRINT_DURATION;
  }
  STATUS_LABELS = {};
  columns.forEach(function(c){ STATUS_LABELS[c.id] = c.label; });
}

var _cfgLocalUpdate = false;
async function saveConfig() {
  STATUS_LABELS = {};
  columns.forEach(function(c){ STATUS_LABELS[c.id] = c.label; });
  try {
    _cfgLocalUpdate = true;
    await apiFetch('PUT', '/api/config', { columns: columns, lightMode: lightMode, defaultSprintDuration: defaultSprintDuration });
  } catch(e) {
    _cfgLocalUpdate = false;
    showErr('Errore salvataggio configurazione');
  }
}

function applyTheme() {
  if (lightMode) document.body.classList.add('light');
  else document.body.classList.remove('light');
  var t = document.getElementById('themeToggle');
  if (t) { if (lightMode) t.classList.add('on'); else t.classList.remove('on'); }
}

// ── DYNAMIC BOARD RENDER ──────────────────────────────────────────────
function renderBoard() {
  var board = document.getElementById('boardEl');
  if(!board) return;
  board.innerHTML = '';

  var addIconSvg = '<svg viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><line x1="6" y1="1" x2="6" y2="11"/><line x1="1" y1="6" x2="11" y2="6"/></svg>';

  var nonBacklogCols = columns.filter(function(c){ return !c.isBacklog; });
  nonBacklogCols.forEach(function(col, i) {

    var el = document.createElement('div');
    el.className = 'column';
    el.dataset.col = col.id;
    el.style.setProperty('--col-accent', col.color);
    el.innerHTML =
      '<div class="col-head">' +
        '<div class="col-label">' +
          '<div class="dot" style="background:'+col.color+'"></div>' +
          '<span class="col-title">'+esc(col.label)+'</span>' +
        '</div>' +
        '<span class="col-count" id="cnt-'+col.id+'">—</span>' +
      '</div>' +
      '<div class="cards-list" id="list-'+col.id+'"></div>' +
      '<div class="empty" id="emp-'+col.id+'">Nessuna card</div>' +
      '<button class="col-add" data-add-col="'+col.id+'">'+addIconSvg+'Aggiungi card</button>';

    el.addEventListener('dragover',  function(e){ onDragOver(e); });
    el.addEventListener('drop',      function(e){ onDrop(e, col.id); });
    el.addEventListener('dragleave', function(e){ onDragLeave(e); });
    board.appendChild(el);
  });

  // col-add click delegation
  board.addEventListener('click', function(e) {
    var btn = e.target.closest('[data-add-col]');
    if (btn) openModal(btn.dataset.addCol);
  });
}

function populateStatusSelects() {
  var ordered = columns.filter(function(c){ return c.isBacklog; })
    .concat(columns.filter(function(c){ return !c.isBacklog; }));
  ['iStatus','detailStatusSel'].forEach(function(selId) {
    var sel = document.getElementById(selId);
    if (!sel) return;
    var cur = sel.value;
    sel.innerHTML = ordered.map(function(c){
      return '<option value="'+c.id+'"'+(c.id===cur?' selected':'')+'>'+esc(c.label)+'</option>';
    }).join('');
  });
}

// ── SETTINGS DRAWER ───────────────────────────────────────────────────
function openSettings() {
  renderCfgColumns();
  // highlight active default duration
  document.querySelectorAll('#cfgDurGrid .dur-btn').forEach(function(b){
    b.classList.toggle('selected', b.dataset.cdur === (defaultSprintDuration || 'biweekly'));
  });
  document.getElementById('cfgOverlay').classList.add('open');
}
function setCfgDur(btn) {
  document.querySelectorAll('#cfgDurGrid .dur-btn').forEach(function(b){ b.classList.remove('selected'); });
  btn.classList.add('selected');
  defaultSprintDuration = btn.dataset.cdur;
  saveConfig();
}
function closeSettings() {
  document.getElementById('cfgOverlay').classList.remove('open');
  closeColorPop();
}
function onCfgOverlayClick(e) {
  if (e.target === document.getElementById('cfgOverlay')) closeSettings();
}

function toggleTheme() {
  lightMode = !lightMode;
  applyTheme();
  saveConfig();
}

// ── COLUMNS CONFIG UI ─────────────────────────────────────────────────
// Status categories — loaded from server at startup
var STATUS_CATEGORIES = [
  {value: 'todo',        label: 'To Do'},
  {value: 'in_progress', label: 'In Progress'},
  {value: 'done',        label: 'Done'}
];
async function loadStatusCategories() {
  try {
    STATUS_CATEGORIES = await apiFetch('GET', '/api/config/categories');
  } catch(e) { /* keep defaults */ }
}

function renderCfgColumns() {
  var zoneBacklog = document.getElementById('cfgZoneBacklog');
  var zoneBoard   = document.getElementById('cfgZoneBoard');
  zoneBacklog.innerHTML = '';
  zoneBoard.innerHTML   = '';

  var cfgDragId = null; // idx of dragged column

  function buildRow(col, idx) {
    var row = document.createElement('div');
    row.className  = 'col-row';
    row.draggable  = true;
    row.dataset.idx = idx;
    // Show delete control for backlog and board columns when there is more than one column overall.
    // Keep at least one backlog and one board column by guarding delete action later.
    var canDelete = columns.length > 1;

    // drag handle hint
    var grip = document.createElement('div');
    grip.style.cssText = 'width:10px;height:10px;flex-shrink:0;color:var(--subtle);display:flex;align-items:center';
    grip.innerHTML = '<svg width="8" height="12" viewBox="0 0 8 12" fill="currentColor"><circle cx="2" cy="2" r="1.2"/><circle cx="6" cy="2" r="1.2"/><circle cx="2" cy="6" r="1.2"/><circle cx="6" cy="6" r="1.2"/><circle cx="2" cy="10" r="1.2"/><circle cx="6" cy="10" r="1.2"/></svg>';

    var swatch = document.createElement('div');
    swatch.className = 'col-swatch';
    swatch.style.background = col.color;
    swatch.dataset.swatch = idx;
    swatch.title = 'Cambia colore';

    var nameInp = document.createElement('input');
    nameInp.className   = 'col-name-input';
    nameInp.type        = 'text';
    nameInp.value       = col.label;
    nameInp.dataset.name = idx;
    nameInp.maxLength   = 30;

    row.appendChild(grip);
    row.appendChild(swatch);
    row.appendChild(nameInp);

    // status category select for all columns
    var catSel = document.createElement('select');
    catSel.className   = 'col-cat-select';
    catSel.dataset.cat = idx;
    catSel.title       = 'Status category';
    STATUS_CATEGORIES.forEach(function(sc) {
      var opt = document.createElement('option');
      opt.value       = sc.value;
      opt.textContent = sc.label;
      if ((col.status_category || 'todo') === sc.value) opt.selected = true;
      catSel.appendChild(opt);
    });
    row.appendChild(catSel);

    if (canDelete) {
      var delBtn = document.createElement('button');
      delBtn.className   = 'col-del-btn';
      delBtn.dataset.del = idx;
      delBtn.title       = 'Rimuovi colonna';
      // Keep the X icon fully inside the button border.
      delBtn.innerHTML   = '<svg viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><line x1="3" y1="3" x2="9" y2="9"/><line x1="9" y1="3" x2="3" y2="9"/></svg>';
      row.appendChild(delBtn);
    } else {
      var sp = document.createElement('div'); sp.style.width = '22px';
      row.appendChild(sp);
    }

    // ── drag events ──
    row.addEventListener('dragstart', function(e) {
      cfgDragId = idx;
      setTimeout(function(){ row.classList.add('dragging'); }, 0);
      e.dataTransfer.effectAllowed = 'move';
    });

    row.addEventListener('dragover', function(e) {
      e.preventDefault();
      if (cfgDragId === null) return;
      row.classList.add('drag-over');
    });
    row.addEventListener('dragleave', function(e) {
      if (!row.contains(e.relatedTarget)) row.classList.remove('drag-over');
    });
    row.addEventListener('drop', function(e) {
      e.preventDefault();
      row.classList.remove('drag-over');
      if (cfgDragId === null) return;
      var targetIdx = parseInt(row.dataset.idx, 10);
      if (targetIdx === cfgDragId) return;

      var source = columns[cfgDragId];
      var target = columns[targetIdx];
      if (source.isBacklog !== target.isBacklog) return; // only reorder within same section

      // Reorder source into target position
      var item = columns.splice(cfgDragId, 1)[0];
      var insertIdx = targetIdx;
      if (cfgDragId < targetIdx) insertIdx -= 1;
      columns.splice(insertIdx, 0, item);

      _cfgLocalUpdate = true;
      saveConfig();
      renderBoard();
      render();
      populateStatusSelects();
      renderCfgColumns();
    });

    row.addEventListener('dragend', function() {
      row.classList.remove('dragging');
      row.classList.remove('drag-over');
      cfgDragId = null;
      zoneBacklog.classList.remove('drag-over');
      zoneBoard.classList.remove('drag-over');
    });

     // ── field events ──
    nameInp.addEventListener('input', function() {
      var idx = parseInt(nameInp.dataset.name);
      columns[idx].label = nameInp.value;

      // Update board headers live without re-rendering the config UI (prevents losing focus)
      var colEl = document.querySelector('.column[data-col="'+columns[idx].id+'"] .col-title');
      if (colEl) colEl.textContent = nameInp.value;

      // Early update selects (e.g. new card form) so the label stays in sync.
      populateStatusSelects();
    });

    nameInp.addEventListener('blur', function() {
      // Save config only when the user finishes editing the name.
      _cfgLocalUpdate = true;
      saveConfig();
    });

    swatch.addEventListener('click', function(e) {
      e.stopPropagation();
      openColorPop(parseInt(swatch.dataset.swatch), swatch);
    });
    row.querySelector('[data-cat]').addEventListener('change', function(sel) {
      columns[parseInt(sel.target.dataset.cat)].status_category = sel.target.value;
      _cfgLocalUpdate = true;
      saveConfig();
    });
    if (canDelete) {
      row.querySelector('[data-del]').addEventListener('click', function() {
        var i = parseInt(row.querySelector('[data-del]').dataset.del);
        var col = columns[i];
        var backlogCount = columns.filter(function(c){ return c.isBacklog; }).length;
        var boardCount = columns.filter(function(c){ return !c.isBacklog; }).length;

        if (col.isBacklog && backlogCount <= 1) {
          showErr('Deve esserci almeno una colonna nel Backlog');
          return;
        }
        if (!col.isBacklog && boardCount <= 1) {
          showErr('Deve esserci almeno una colonna nella Board');
          return;
        }

        var colId = col.id;
        var fallback = columns.find(function(c){ return c.isBacklog; }) || columns[0];
        cards.forEach(function(card){ if(card.status === colId) card.status = fallback.id; });
        columns.splice(i, 1);
        _cfgLocalUpdate = true;
        saveConfig(); renderBoard(); render(); populateStatusSelects(); renderCfgColumns();
      });
    }

    return row;
  }

  // populate zones
  columns.forEach(function(col, idx) {
    var row  = buildRow(col, idx);
    var zone = col.isBacklog ? zoneBacklog : zoneBoard;
    zone.appendChild(row);
  });

  // ── drop zones ──
  function setupZone(zone, targetIsBacklog) {
    zone.addEventListener('dragover', function(e) {
      e.preventDefault();
      if (cfgDragId === null) return;
      var col = columns[cfgDragId];
      // can't drop into backlog zone if it already has isBacklog==true AND we're not moving
      zone.classList.add('drag-over');
    });
    zone.addEventListener('dragleave', function(e) {
      if (!zone.contains(e.relatedTarget)) zone.classList.remove('drag-over');
    });
    zone.addEventListener('drop', function(e) {
      e.preventDefault();
      zone.classList.remove('drag-over');
      if (cfgDragId === null) return;
      var col = columns[cfgDragId];
      if (col.isBacklog === targetIsBacklog) return; // no change
      // prevent moving last backlog column to board zone
      if (!targetIsBacklog && columns.filter(function(c){ return c.isBacklog; }).length <= 1) {
        showErr('Deve esserci almeno una colonna nel Backlog');
        return;
      }
      col.isBacklog = targetIsBacklog;
      if (!col.status_category) {
        col.status_category = (STATUS_CATEGORIES[0] && STATUS_CATEGORIES[0].value) || 'todo';
      }
      _cfgLocalUpdate = true;
      saveConfig();
      renderBoard(); render(); populateStatusSelects();
      renderCfgColumns();
    });
  }

  setupZone(zoneBacklog, true);
  setupZone(zoneBoard,   false);
}

function addColumn(isBacklog) {
  var usedColors = columns.map(function(c){ return c.color; });
  var color = COLOR_PALETTE.find(function(c){ return usedColors.indexOf(c)===-1; }) || COLOR_PALETTE[0];
  var newId = 'col_' + Date.now().toString(36);
  columns.push({id: newId, label: 'Nuova colonna', color: color, isBacklog: !!isBacklog, status_category: 'todo'});
  _cfgLocalUpdate = true;
  saveConfig();
  renderBoard();
  render();
  populateStatusSelects();
  renderCfgColumns();
}

// ── COLOR PICKER POPOVER ──────────────────────────────────────────────
var colorPopTarget = null;
function openColorPop(colIdx, anchorEl) {
  colorPopTarget = colIdx;
  var pop = document.getElementById('colorPop');
  pop.innerHTML = COLOR_PALETTE.map(function(c){
    var sel = columns[colIdx].color === c ? ' selected' : '';
    return '<div class="cpick'+sel+'" style="background:'+c+'" data-color="'+c+'"></div>';
  }).join('');
  pop.querySelectorAll('.cpick').forEach(function(cp){
    cp.addEventListener('click', function(e){
      e.stopPropagation();
      columns[colorPopTarget].color = cp.dataset.color;
      saveConfig();
      renderBoard();
      render();
      renderCfgColumns();
      closeColorPop();
    });
  });
  var rect = anchorEl.getBoundingClientRect();
  pop.style.top  = (rect.bottom + 6 + window.scrollY) + 'px';
  pop.style.left = (rect.left + window.scrollX) + 'px';
  pop.classList.remove('hidden');
}
function closeColorPop() {
  document.getElementById('colorPop').classList.add('hidden');
  colorPopTarget = null;
}
document.addEventListener('click', function(){ closeColorPop(); });



// ── SPRINT STATE ──────────────────────────────────────────────────────
var sprints               = [];
var activeSprint      = null;  // the running sprint
var currentSprintView = null; // the sprint shown in layout (planned or active)
var defaultSprintDuration  = 'biweekly';
var futureSprintsOpen  = true;
var expandedFutures   = {}; // {sprint_id: bool}
var parkingOpen  = true;

function getActiveSprint() {
  return sprints.find(function(s){ return s.status==='active'; }) || null;
}
// Always keep activeSprint in sync with sprints array reference
function syncActiveSprint() {
  activeSprint = getActiveSprint();
}
function getLatestSprint() {
  // returns active sprint if present, otherwise the earliest-starting planned sprint
  var active = getActiveSprint();
  if (active) return active;
  var planned = sprints.filter(function(s){ return s.status==='planned'; });
  if (!planned.length) return null;
  planned.sort(function(a, b){ return new Date(a.started_at) - new Date(b.started_at); });
  return planned[0];
}

async function loadSprints() {
  sprints           = await apiFetch('GET', '/api/sprints');
  syncActiveSprint();
  currentSprintView = getLatestSprint();
}


// ── SPRINT EDIT ───────────────────────────────────────────────────────
var editingSprintId = null;

function openSprintEditById(id) {
  var sv = sprints.find(function(s){ return s.id === id; });
  if (!sv) return;
  editingSprintId = sv.id;

  document.getElementById('sprintModalTitle').textContent = 'Modifica Sprint';
  document.getElementById('sprintName').value = sv.name;

  selectedDur = sv.duration || defaultSprintDuration || 'biweekly';
  document.querySelectorAll('#sprintBackdrop .dur-btn').forEach(function(b){
    b.classList.toggle('selected', b.dataset.dur === selectedDur);
  });

  if (sv.started_at) document.getElementById('sprintStartDate').value = toDateInputValue(new Date(sv.started_at));
  if (sv.ends_at)    document.getElementById('sprintEndDate').value   = toDateInputValue(new Date(sv.ends_at));

  // populate inline goals
  var section = document.getElementById('sprintEditGoalsSection');
  var list    = document.getElementById('sprintEditGoalsList');
  var goals   = sv.goals || [];
  list.innerHTML = '';
  if (goals.length === 0) {
    section.classList.remove('visible');
  } else {
    section.classList.add('visible');
    goals.forEach(function(goal) {
      var row = document.createElement('div');
      row.className = 'sprint-edit-goal-row';
      row.dataset.goalId = goal.id;

      var titleLabel = document.createElement('div');
      titleLabel.className = 'sprint-edit-goal-sublabel';
      titleLabel.textContent = 'Titolo';

      var titleInput = document.createElement('input');
      titleInput.className = 'sprint-edit-goal-input';
      titleInput.type = 'text';
      titleInput.maxLength = 80;
      titleInput.value = goal.title || '';
      titleInput.dataset.field = 'title';

      var descLabel = document.createElement('div');
      descLabel.className = 'sprint-edit-goal-sublabel';
      descLabel.textContent = 'Descrizione';

      var descInput = document.createElement('textarea');
      descInput.className = 'sprint-edit-goal-textarea';
      descInput.value = goal.description || '';
      descInput.dataset.field = 'description';
      descInput.placeholder = 'Descrizione opzionale...';

      row.appendChild(titleLabel);
      row.appendChild(titleInput);
      row.appendChild(descLabel);
      row.appendChild(descInput);
      list.appendChild(row);
    });
  }

  var saveBtn = document.querySelector('#sprintBackdrop .btn-save');
  saveBtn.onclick = saveSprintEdit;

  document.getElementById('sprintBackdrop').classList.add('open');
  setTimeout(function(){ document.getElementById('sprintName').focus(); }, 130);
}

function openSprintEdit() {
  var sv = currentSprintView || activeSprint;
  if (!sv) return;
  openSprintEditById(sv.id);
}

async function saveSprintEdit() {
  var name      = document.getElementById('sprintName').value.trim();
  var startDate = document.getElementById('sprintStartDate').value;
  var endDate   = document.getElementById('sprintEndDate').value;

  if (!name) {
    document.getElementById('sprintName').style.borderColor = '#ff6b6b';
    document.getElementById('sprintName').focus();
    setTimeout(function(){ document.getElementById('sprintName').style.borderColor = ''; }, 1400);
    return;
  }

  var saveBtn = document.querySelector('#sprintBackdrop .btn-save');
  saveBtn.disabled = true;
  saveBtn.textContent = '...';

  try {
    // save sprint fields
    var updated = await apiFetch('PATCH', '/api/sprints/' + editingSprintId, {
      name:       name,
      duration:   selectedDur,
      started_at: startDate ? new Date(startDate + 'T00:00:00').toISOString() : undefined,
      ends_at:    endDate   ? new Date(endDate   + 'T00:00:00').toISOString() : undefined
    });

    // save modified goals in parallel
    var goalRows = document.querySelectorAll('#sprintEditGoalsList .sprint-edit-goal-row');
    var goalPatches = [];
    goalRows.forEach(function(row) {
      var goalId   = row.dataset.goalId;
      var title    = row.querySelector('[data-field="title"]').value.trim();
      var desc     = row.querySelector('[data-field="description"]').value.trim();
      if (goalId && title) goalPatches.push(apiFetch('PATCH', '/api/sprints/' + editingSprintId + '/goals/' + goalId, { title: title, description: desc }));
    });
    if (goalPatches.length) {
      var savedGoals = await Promise.all(goalPatches);
      // merge updated goals back into local sprint
      var sp = sprints.find(function(s){ return s.id === editingSprintId; });
      if (sp) savedGoals.forEach(function(g){ var gi = (sp.goals||[]).findIndex(function(x){ return x.id===g.id; }); if (gi!==-1) sp.goals[gi]=g; });
    }

    updated._local = true;
    var idx = sprints.findIndex(function(s){ return s.id === editingSprintId; });
    if (idx !== -1) {
      // preserve local goals we already merged
      var localGoals = sprints[idx].goals;
      sprints[idx] = updated;
      if (localGoals && localGoals.length) sprints[idx].goals = localGoals;
    }
    if (currentSprintView && currentSprintView.id === editingSprintId) currentSprintView = sprints.find(function(s){ return s.id===editingSprintId; }) || updated;
    if (activeSprint     && activeSprint.id     === editingSprintId) activeSprint     = sprints.find(function(s){ return s.id===editingSprintId; }) || updated;
    closeSprintModal();
    renderApp();
    updateSprintBtn();
    showOk('Sprint aggiornato.');
  } catch(err) {
    showErr('Errore aggiornamento sprint: ' + err.message);
  } finally {
    saveBtn.disabled = false;
    saveBtn.textContent = 'OK';
    editingSprintId = null;
  }
}

// ── SPRINT MODAL ──────────────────────────────────────────────────────
var selectedDur = 'weekly';
var DAYS_MAP    = { weekly:7, biweekly:14, monthly:30 };

function toDateInputValue(date) {
  var y = date.getFullYear();
  var m = String(date.getMonth()+1).padStart(2,'0');
  var d = String(date.getDate()).padStart(2,'0');
  return y+'-'+m+'-'+d;
}
function updateSprintEndDate() {
  var startVal = document.getElementById('sprintStartDate').value;
  if (!startVal) return;
  var start = new Date(startVal+'T00:00:00');
  var days  = DAYS_MAP[selectedDur] || 7;
  var end   = new Date(start.getTime() + days*24*60*60*1000);
  document.getElementById('sprintEndDate').value = toDateInputValue(end);
}
function openSprintModal() {
  // reset duration selection to configured default
  selectedDur = defaultSprintDuration || 'biweekly';
  document.querySelectorAll('#sprintBackdrop .dur-btn').forEach(function(b){
    b.classList.toggle('selected', b.dataset.dur===selectedDur);
  });
  document.getElementById('sprintName').value = 'Sprint ' + (sprints.length + 1);
  // start date = end date of last sprint, or today if no sprints exist
  var lastSprint = sprints.length ? sprints[sprints.length-1] : null;
  var startDate  = lastSprint && lastSprint.ends_at ? new Date(lastSprint.ends_at) : new Date();
  document.getElementById('sprintStartDate').value = toDateInputValue(startDate);
  updateSprintEndDate();
  // ensure save button is wired to create (not edit)
  document.getElementById('sprintModalTitle').textContent = 'Crea Sprint';
  var saveBtn = document.querySelector('#sprintBackdrop .btn-save');
  saveBtn.onclick = createSprint;
  editingSprintId = null;
  // hide goals section in create mode
  document.getElementById('sprintEditGoalsSection').classList.remove('visible');

  document.getElementById('sprintBackdrop').classList.add('open');
  setTimeout(function(){ document.getElementById('sprintName').focus(); document.getElementById('sprintName').select(); }, 130);
}
function closeSprintModal() { document.getElementById('sprintBackdrop').classList.remove('open'); }
function onSprintBgClick(e) { if(e.target===document.getElementById('sprintBackdrop')) closeSprintModal(); }
function selectDur(btn) {
  document.querySelectorAll('#sprintBackdrop .dur-btn').forEach(function(b){ b.classList.remove('selected'); });
  btn.classList.add('selected');
  selectedDur = btn.dataset.dur;
  updateSprintEndDate();
}
async function createSprint() {
  var name      = document.getElementById('sprintName').value.trim() || ('Sprint '+(sprints.length+1));
  var startDate = document.getElementById('sprintStartDate').value;
  var endDate   = document.getElementById('sprintEndDate').value;

  var saveBtn = document.querySelector('#sprintBackdrop .btn-save');
  saveBtn.disabled = true;
  saveBtn.textContent = '...';

  try {
    var sprint = await apiFetch('POST', '/api/sprints', {
      name:       name,
      duration:   selectedDur,
      started_at: startDate ? new Date(startDate+'T00:00:00').toISOString() : new Date().toISOString(),
      ends_at:    endDate   ? new Date(endDate+'T00:00:00').toISOString()   : null,
      status:     'planned'
    });
    // mark as locally handled so SSE doesn't double-process
    sprint._local = true;
    if (!sprints.find(function(s){ return s.id === sprint.id; })) {
      sprints.push(sprint);
    }
    // only set as current view if no sprint is already being shown
    if (!currentSprintView) currentSprintView = sprint;
    closeSprintModal();
    renderApp();
    updateSprintBtn();
    showOk('Sprint "' + sprint.name + '" creato.');
  } catch(err) {
    showErr('Errore creazione sprint: ' + err.message);
  } finally {
    saveBtn.disabled = false;
    saveBtn.textContent = 'OK';
  }
}
async function endSprint() {
  if (!activeSprint) return;
  if (!confirm('Terminare lo sprint "'+activeSprint.name+'"?')) return;

  var sprintId      = activeSprint.id;
  var backlogCol    = columns.find(function(col){ return col.isBacklog; });
  var backlogId     = backlogCol ? backlogCol.id : 'backlog';
  var firstWorkflow = columns.find(function(col){ return !col.isBacklog; });
  var todoId        = firstWorkflow ? firstWorkflow.id : 'todo';

  // ── mutate the object IN the sprints array (not the activeSprint reference
  //    which may have become stale after SSE replacements) ──
  var sprintInArray = sprints.find(function(s){ return s.id === sprintId; });
  if (sprintInArray) {
    sprintInArray.status = 'completed';
    sprintInArray._local = true;
  }
  activeSprint = null;

  // update cards locally
  var modifiedCardIds = [];
  cards.forEach(function(card) {
    if (card.sprint_id !== sprintId) return;
    if (card.status === todoId) { card.status = backlogId; }
    card.sprint_id = null;
    modifiedCardIds.push(card.id);
  });

  // promote next non-completed sprint as current view
  var nextSprint = sprints.find(function(s){ return s.id !== sprintId && s.status !== 'completed'; });
  currentSprintView = nextSprint || null;

  renderApp();
  updateSprintBtn();

  // ── persist to server in background ──
  try {
    await apiFetch('PATCH', '/api/sprints/'+sprintId, { status:'completed' });
    var patchPromises = modifiedCardIds.map(function(cardId){
      var card = cards.find(function(c){ return c.id===cardId; });
      return apiFetch('PATCH', '/api/cards/'+cardId, { status: card ? card.status : backlogId, sprint_id: null });
    });
    await Promise.all(patchPromises);
  } catch(err) {
    showErr('Errore terminazione sprint: ' + err.message);
  }
}
function updateSprintBtn() {
  // header button always opens the modal and always says "Crea Sprint"
  var btn   = document.getElementById('btnSprint');
  var label = document.getElementById('sprintBtnLabel');
  btn.style.opacity = '';
  btn.onclick = openSprintModal;
  label.textContent = 'Crea Sprint';

  // update the in-sprint action button if the sprint layout is visible
  var actionBtn = document.getElementById('sprintActionBtn');
  if (!actionBtn) return;
  var sv = currentSprintView || activeSprint;
  if (!sv) return;
  if (sv.status === 'active') {
    actionBtn.textContent = 'Termina sprint';
    actionBtn.className   = 'btn-end-sprint';
    actionBtn.onclick     = endSprint;
  } else {
    actionBtn.textContent = 'Avvia Sprint';
    actionBtn.className   = 'btn-end-sprint btn-start-sprint';
    actionBtn.onclick     = function(){ activateSprint(sv); };
  }
}
async function activateSprint(sprint) {
  // set state eagerly before any await so SSE race doesn't reset it
  sprint.status = 'active';
  activeSprint  = sprint;
  sprints.forEach(function(s){ if(s.id !== sprint.id && s.status==='active') s.status='completed'; });
  renderApp();
  updateSprintBtn();

  // persist to server (SSE events from these will be ignored via _local flag)
  try {
    for (var i=0; i<sprints.length; i++) {
      if (sprints[i].id !== sprint.id && sprints[i].status==='completed') {
        await apiFetch('PATCH', '/api/sprints/'+sprints[i].id, {status:'completed'});
      }
    }
    var updated = await apiFetch('PATCH', '/api/sprints/'+sprint.id, {status:'active'});
    updated._local = true;
    var idx = sprints.findIndex(function(s){ return s.id===sprint.id; });
    if (idx !== -1) sprints[idx] = updated;
  } catch(err) {
    showErr('Errore avvio sprint: ' + err.message);
  }
}

// ── APP RENDER (decides board layout) ─────────────────────────────────
function renderApp() {
  var container = document.getElementById('appContainer');
  var toShow = currentSprintView || activeSprint;
  if (toShow) {
    renderSprintLayout(container, toShow);
  } else {
    renderClassicLayout(container);
  }
  updateSprintBtn();
}

// ── CLASSIC LAYOUT (no sprint) ────────────────────────────────────────
function renderClassicLayout(container) {
  container.innerHTML = '';

  var backlogCols = columns.filter(function(c){ return c.isBacklog; });
  var backlogCol  = backlogCols[0] || {id:'backlog', label:'Backlog', color:'#9b7fe8', isBacklog:true};

  var layout = document.createElement('div');
  layout.className = 'app-layout';
  container.appendChild(layout);

  // Backlog sidebar — always present
  var sidebar = document.createElement('div');
  sidebar.className = 'backlog-sidebar column';
  sidebar.dataset.col = backlogCol.id;
  sidebar.style.setProperty('--col-accent', backlogCol.color);
  sidebar.innerHTML =
    '<div class="col-head">' +
      '<div class="col-label"><div class="dot" style="background:'+backlogCol.color+'"></div><span class="col-title">'+esc(backlogCol.label)+'</span></div>' +
      '<span class="col-count" id="cnt-'+backlogCol.id+'">—</span>' +
    '</div>' +
    '<div class="cards-list" id="list-'+backlogCol.id+'"></div>' +
    '<div class="empty" id="emp-'+backlogCol.id+'">Nessuna card</div>' +
    (backlogCols.length ? '<button class="col-add" data-add-col="'+backlogCol.id+'"><svg viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><line x1="6" y1="1" x2="6" y2="11"/><line x1="1" y1="6" x2="11" y2="6"/></svg>Aggiungi card</button>' : '');
  sidebar.addEventListener('dragover',  function(e){ onDragOver(e); });
  sidebar.addEventListener('drop',      function(e){ onDrop(e, backlogCol.id); });
  sidebar.addEventListener('dragleave', function(e){ onDragLeave(e); });
  sidebar.addEventListener('click', function(e){ var b=e.target.closest('[data-add-col]'); if(b) openModal(b.dataset.addCol); });
  layout.appendChild(sidebar);

  // Board columns area
  var boardWrap = document.createElement('div');
  boardWrap.className = 'sprint-main';
  var board = document.createElement('div');
  board.className = 'board';
  board.id = 'boardEl';
  boardWrap.appendChild(board);
  layout.appendChild(boardWrap);

  renderBoard();
  render();
}

// ── SPRINT LAYOUT ─────────────────────────────────────────────────────
function renderSprintLayout(container, displaySprint) {
  displaySprint = displaySprint || currentSprintView || activeSprint;
  container.innerHTML = '';

  var layout = document.createElement('div');
  layout.className = 'app-layout';
  container.appendChild(layout);

  // ── Backlog sidebar (aggregates all isBacklog columns — always visible) ──
  var backlogCols = columns.filter(function(c){ return c.isBacklog; });
  var backlogCol  = backlogCols[0] || {id:'backlog', label:'Backlog', color:'#9b7fe8', isBacklog:true};
  var sidebar = document.createElement('div');
  sidebar.className = 'backlog-sidebar column';
  sidebar.dataset.col = backlogCol.id;
  sidebar.style.setProperty('--col-accent', backlogCol.color);
  sidebar.innerHTML =
    '<div class="col-head">' +
      '<div class="col-label"><div class="dot" style="background:'+backlogCol.color+'"></div><span class="col-title">'+esc(backlogCol.label)+'</span></div>' +
      '<span class="col-count" id="cnt-'+backlogCol.id+'">—</span>' +
    '</div>' +
    '<div class="cards-list" id="list-'+backlogCol.id+'"></div>' +
    '<div class="empty" id="emp-'+backlogCol.id+'">Nessuna card</div>' +
    (backlogCols.length ? '<button class="col-add" data-add-col="'+backlogCol.id+'"><svg viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><line x1="6" y1="1" x2="6" y2="11"/><line x1="1" y1="6" x2="11" y2="6"/></svg>Aggiungi card</button>' : '');
  sidebar.addEventListener('dragover',  function(e){ onDragOver(e); });
  sidebar.addEventListener('drop',      function(e){ onDrop(e, backlogCol.id); });
  sidebar.addEventListener('dragleave', function(e){ onDragLeave(e); });
  sidebar.addEventListener('click', function(e){ var b=e.target.closest('[data-add-col]'); if(b) openModal(b.dataset.addCol); });
  layout.appendChild(sidebar);

  // ── Sprint main ──
  var main = document.createElement('div');
  main.className = 'sprint-main';
  layout.appendChild(main);

  // sprint header
  var daysLeft = Math.ceil((new Date(displaySprint.ends_at) - new Date()) / (1000*60*60*24));
  var durLabels = {weekly:'7 giorni', biweekly:'14 giorni', monthly:'30 giorni'};
  var hdr = document.createElement('div');
  hdr.className = 'sprint-header';
  hdr.innerHTML =
    '<div class="sprint-header-left">' +
      '<div class="sprint-chip"><div class="sprint-chip-dot" style="'+(displaySprint.status==="active"?"":"background:var(--prog);animation:none")+'"></div><span class="sprint-chip-label" style="'+(displaySprint.status==="active"?"":"color:var(--prog)")+'">'+( displaySprint.status==="active" ? "Sprint attivo" : "Sprint pianificato")+"</span></div>" +
      '<span class="sprint-name">'+esc(displaySprint.name)+'</span>' +
      '<span class="sprint-dates">'+durLabels[displaySprint.duration]+' &nbsp;·&nbsp; '+(daysLeft>0?daysLeft+' giorni rimanenti':'Scaduto')+'</span>' +
    '</div>' +
    '<div style="display:flex;align-items:center;gap:8px">' +
    '<button class="btn-gear" onclick="openSprintEdit()" title="Modifica sprint" style="flex-shrink:0">' +
      '<svg viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" style="width:13px;height:13px"><path d="M8.5 1.5l2 2-7 7H1.5v-2l7-7z"/></svg>' +
    '</button>' +
    '<button class="btn-end-sprint" id="sprintActionBtn">Termina sprint</button>' +
    '</div>';
  main.appendChild(hdr);

  // sprint goals
  var goalsAreaEl = buildGoalsArea(displaySprint.id);
  if (goalsAreaEl) main.appendChild(goalsAreaEl);

  // sprint columns
  var sprintCols = columns.filter(function(c){ return !c.isBacklog; });
  var colsArea = document.createElement('div');
  colsArea.className = 'sprint-columns';
  sprintCols.forEach(function(col) {
    var el = document.createElement('div');
    el.className = 'sprint-col';
    el.dataset.col = col.id;
    el.dataset.sprintArea = '1';
    el.style.setProperty('--col-accent', col.color);
    el.innerHTML =
      '<div class="col-head">' +
        '<div class="col-label"><div class="dot" style="background:'+col.color+'"></div><span class="col-title">'+esc(col.label)+'</span></div>' +
        '<span class="col-count" id="cnt-'+col.id+'">—</span>' +
      '</div>' +
      '<div class="cards-list" id="list-'+col.id+'"></div>' +
      '<div class="empty" id="emp-'+col.id+'">Nessuna card</div>' +
      '<button class="col-add" data-add-col="'+col.id+'"><svg viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><line x1="6" y1="1" x2="6" y2="11"/><line x1="1" y1="6" x2="11" y2="6"/></svg>Aggiungi card</button>';
    el.addEventListener('dragover',  function(e){ onDragOver(e); });
    el.addEventListener('drop',      function(e){ onDrop(e, col.id, true); });
    el.addEventListener('dragleave', function(e){ onDragLeave(e); });
    el.addEventListener('click', function(e){ var b=e.target.closest('[data-add-col]'); if(b) openModal(b.dataset.addCol, displaySprint.id); });
    colsArea.appendChild(el);
  });
  main.appendChild(colsArea);

  // ── Future sprints section ──
  var futureSprints = sprints.filter(function(s){
    return s.id !== displaySprint.id && s.status !== 'completed';
  });
  if (futureSprints.length > 0) {
    var fsSection = document.createElement('div');
    fsSection.className = 'future-sprints';
    var durLabelsShort = {weekly:'7gg', biweekly:'14gg', monthly:'30gg'};
    var fmtD = function(iso){ if(!iso) return '—'; var d=new Date(iso); return d.toLocaleDateString('it-IT',{day:'2-digit',month:'short'}); };
    var fsChevron = '<div class="future-sprints-chevron '+(futureSprintsOpen?'open':'')+'" id="fsChevron"><svg viewBox="0 0 12 8" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="1,1 6,7 11,1"/></svg></div>';
    fsSection.innerHTML =
      '<div class="future-sprints-hd" onclick="toggleFutureSprints()">' +
        '<span class="future-sprints-hd-label">Sprint futuri</span>' +
        '<span class="future-sprints-hd-count">'+futureSprints.length+'</span>' +
        fsChevron +
      '</div>' +
      '<div id="fsBody" class="future-sprints-body" style="'+(futureSprintsOpen?'':'display:none')+'"></div>';
    main.appendChild(fsSection);

    var fsBody = fsSection.querySelector('#fsBody');
    futureSprints.forEach(function(fs) {
      var isOpen    = !!expandedFutures[fs.id];
      var dotColor  = fs.status==='active' ? 'var(--accent)' : 'var(--prog)';
      var durLabel  = durLabelsShort[fs.duration] || '';
      var cardCount = cards.filter(function(card){ return card.sprint_id===fs.id; }).length;

      var wrapper = document.createElement('div');
      wrapper.className = 'sprint-row-expanded';

      // header row (always visible, click to toggle)
      var hd = document.createElement('div');
      hd.className = 'sprint-row-hd';
      hd.innerHTML =
        '<div class="sprint-row-dot" style="background:'+dotColor+'"></div>' +
        '<span class="sprint-row-name">'+esc(fs.name)+'</span>' +
        '<span class="sprint-row-dur">'+durLabel+'</span>' +
        '<span class="sprint-row-dates">'+fmtD(fs.started_at)+' → '+fmtD(fs.ends_at)+'</span>' +
        '<span class="sprint-row-status '+fs.status+'">'+(fs.status==='active'?'Attivo':'Pianificato')+'</span>' +
        '<button class="btn-gear fs-edit-btn" title="Modifica sprint" style="margin-left:auto;flex-shrink:0">' +
          '<svg viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" style="width:12px;height:12px"><path d="M8.5 1.5l2 2-7 7H1.5v-2l7-7z"/></svg>' +
        '</button>' +
        '<div class="sprint-row-chevron'+(isOpen?' open':'')+'"><svg viewBox="0 0 12 8" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><polyline points="1,1 6,7 11,1"/></svg></div>';

      // edit button: open sprint edit modal for this sprint
      (function(sprintId){
        hd.querySelector('.fs-edit-btn').addEventListener('click', function(e){
          e.stopPropagation(); // prevent row toggle
          openSprintEditById(sprintId);
        });
      })(fs.id);

      // goals area (inside expanded row, hidden when collapsed)
      var goalsWrap = document.createElement('div');
      goalsWrap.style.display = isOpen ? '' : 'none';
      goalsWrap.style.borderTop = '1px solid var(--border)';
      goalsWrap.style.paddingTop = '4px';
      (function(sid){
        var ga = buildGoalsArea(sid);
        if (ga) goalsWrap.appendChild(ga);
      })(fs.id);

      // columns area (shown when expanded)
      var colsWrap = document.createElement('div');
      colsWrap.className = 'sprint-row-cols';
      colsWrap.style.display = isOpen ? '' : 'none';

      sprintCols.forEach(function(col) {
        var isTodo    = col.id === sprintCols[0].id; // first workflow col is interactive
        var colCards  = cards.filter(function(card){ return card.sprint_id===fs.id && card.status===col.id; });

        var colEl = document.createElement('div');
        colEl.className = 'sprint-row-col';
        colEl.style.setProperty('--col-accent', col.color);
        // tag the todo col so global drag-end cleanup works
        if (isTodo) {
          colEl.dataset.futureSprint = fs.id;
          colEl.dataset.col = col.id;
        }

        // header
        colEl.innerHTML =
          '<div class="col-head">' +
            '<div class="col-label"><div class="dot" style="background:'+col.color+'"></div><span class="col-title">'+esc(col.label)+'</span></div>' +
            '<span class="col-count">'+colCards.length+'</span>' +
          '</div>' +
          '<div class="cards-list" id="fslist-'+fs.id+'-'+col.id+'"></div>';

        var colList = colEl.querySelector('.cards-list');

        // populate cards
        if (colCards.length === 0) {
          colList.innerHTML = '<div class="empty" id="fsemp-'+fs.id+'-'+col.id+'">Nessuna card</div>';
        } else {
          colCards.forEach(function(card) {
            var cardEl = document.createElement('div');
            cardEl.className = 'card';
            cardEl.dataset.id = card.id;
            cardEl.innerHTML =
              '<div class="card-header"><span class="card-top-id">#'+String(card.id).slice(-6).toUpperCase()+'</span><span class="card-title">'+esc(card.title)+'</span></div>'+
              (card.description?'<div class="card-desc">'+esc(card.description)+'</div>':'')+
              '<div class="card-foot"><span></span><div class="card-btns">'+
                '<div class="cbtn del" data-action="delete" data-id="'+card.id+'" title="Elimina"><svg viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><line x1="1" y1="3" x2="11" y2="3"/><path d="M4 3V2h4v1"/><path d="M2 3l.8 7.5h6.4L10 3"/></svg></div>'+
              '</div></div>';
            if (isTodo) {
              cardEl.draggable = true;
              cardEl.addEventListener('dragstart', onDragStart);
              cardEl.addEventListener('dragend',   onDragEnd);
            } else {
              cardEl.style.cursor = 'pointer';
            }
            cardEl.addEventListener('click', function(e){ if(!e.target.closest('[data-action]')) openDetail(card.id); });
            colList.appendChild(cardEl);
          });
        }

        // make todo col a drop target + add button
        if (isTodo) {
          (function(fsId, colId) {
            colEl.addEventListener('dragover', function(e){
              e.preventDefault();
              if (!dragId) { e.dataTransfer.dropEffect='none'; return; }
              e.dataTransfer.dropEffect='move';
              colEl.classList.add('over');
              if (!ph){ ph=document.createElement('div'); ph.className='drop-ph'; }
              var after = getDragAfter(colList, e.clientY);
              if (after===null) colList.appendChild(ph); else colList.insertBefore(ph, after);
            });
            colEl.addEventListener('dragleave', function(e){
              if (!colEl.contains(e.relatedTarget)){ colEl.classList.remove('over'); removePh(); }
            });
            colEl.addEventListener('drop', function(e){
              e.preventDefault();
              colEl.classList.remove('over'); removePh();
              var did = dragId;
              dragId = null;
              if (!did) return;
              var c = cards.find(function(x){ return x.id===did; });
              if (!c) return;
              var oldStatus = c.status, oldSprint = c.sprint_id;
              c.status = colId; c.sprint_id = fsId;
              renderApp();
              apiFetch('PATCH', '/api/cards/'+did, { status: colId, sprint_id: fsId })
                .catch(function(){ c.status=oldStatus; c.sprint_id=oldSprint; renderApp(); });
            });

          })(fs.id, col.id);
        }

        // add-card button only on todo col
        if (isTodo) {
          (function(fsId, colId){
            var btn = document.createElement('button');
            btn.className = 'col-add';
            btn.innerHTML =
              '<svg viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><line x1="6" y1="1" x2="6" y2="11"/><line x1="1" y1="6" x2="11" y2="6"/></svg>' +
              'Aggiungi card';
            btn.addEventListener('click', function(){ openModal(colId, fsId); });
            colEl.appendChild(btn);
          })(fs.id, col.id);
        }

        colsWrap.appendChild(colEl);
      });

      hd.addEventListener('click', function(){
        expandedFutures[fs.id] = !expandedFutures[fs.id];
        var chevron = hd.querySelector('.sprint-row-chevron');
        if (expandedFutures[fs.id]) {
          goalsWrap.style.display = '';
          colsWrap.style.display = '';
          chevron.classList.add('open');
        } else {
          goalsWrap.style.display = 'none';
          colsWrap.style.display = 'none';
          chevron.classList.remove('open');
        }
      });

      wrapper.appendChild(hd);
      wrapper.appendChild(goalsWrap);
      wrapper.appendChild(colsWrap);
      fsBody.appendChild(wrapper);
    });
  }

  // parking lot
  var parkingCards = cards.filter(function(c){ return !c.sprint_id && sprintCols.some(function(sc){ return sc.id===c.status; }); });
  var parking = document.createElement('div');
  parking.className = 'parking-lot';
  var chevronHtml = '<div class="parking-lot-chevron '+(parkingOpen?'open':'')+'" id="parkingChevron"><svg viewBox="0 0 12 8" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="1,1 6,7 11,1"/></svg></div>';
  parking.innerHTML =
    '<div class="parking-lot-hd" onclick="toggleParking()">' +
      '<span class="parking-lot-hd-label">Non assegnate allo sprint</span>' +
      '<span class="parking-lot-hd-count" id="parkingCount">'+parkingCards.length+'</span>' +
      chevronHtml +
    '</div>' +
    '<div id="parkingCols" style="'+(parkingOpen?'':'display:none')+'">' +
      '<div class="parking-lot-cols" id="parkingColsInner"></div>' +
    '</div>';
  main.appendChild(parking);

  // build parking columns
  var pcInner = parking.querySelector('#parkingColsInner');
  sprintCols.forEach(function(col) {
    var el = document.createElement('div');
    el.className = 'parking-col';
    el.dataset.col = col.id;
    el.dataset.parkingArea = '1';
    el.style.setProperty('--col-accent', col.color);
    el.innerHTML =
      '<div class="col-head">' +
        '<div class="col-label"><div class="dot" style="background:'+col.color+'"></div><span class="col-title">'+esc(col.label)+'</span></div>' +
        '<span class="col-count" id="pcnt-'+col.id+'">—</span>' +
      '</div>' +
      '<div class="cards-list" id="plist-'+col.id+'"></div>' +
      '<div class="empty" id="pemp-'+col.id+'">Nessuna card</div>';
    el.addEventListener('dragover',  function(e){ onDragOver(e); });
    el.addEventListener('drop',      function(e){ onDrop(e, col.id, false); });
    el.addEventListener('dragleave', function(e){ onDragLeave(e); });
    pcInner.appendChild(el);
  });

  render();
}

function toggleFutureSprints() {
  futureSprintsOpen = !futureSprintsOpen;
  var body    = document.getElementById('fsBody');
  var chevron = document.getElementById('fsChevron');
  if (body)    body.style.display = futureSprintsOpen ? '' : 'none';
  if (chevron) { if(futureSprintsOpen) chevron.classList.add('open'); else chevron.classList.remove('open'); }
}

function toggleParking() {
  parkingOpen = !parkingOpen;
  var cols    = document.getElementById('parkingCols');
  var chevron = document.getElementById('parkingChevron');
  if (cols)    cols.style.display    = parkingOpen ? '' : 'none';
  if (chevron) { if(parkingOpen) chevron.classList.add('open'); else chevron.classList.remove('open'); }
}

// ── OVERRIDE renderBoard for classic layout ───────────────────────────
var _origRenderBoard = null; // set after renderBoard is defined

// ── OVERRIDE render() to handle sprint / parking ─────────────────────
var _origRender = null;


// ── SPRINT GOALS ──────────────────────────────────────────────────────
var goalModalSprintId = null;
var goalModalEditId   = null;
var goalsAreaOpen     = {};

function openGoalModal(sprintId, editGoal) {
  goalModalSprintId = sprintId;
  goalModalEditId   = editGoal ? editGoal.id : null;
  document.getElementById('goalModalTitle').textContent = editGoal ? 'Modifica Goal' : 'Aggiungi Sprint Goal';
  document.getElementById('goalTitle').value = editGoal ? editGoal.title : '';
  document.getElementById('goalDesc').value  = editGoal ? (editGoal.description||'') : '';

  // populate associated cards section (edit only)
  var section = document.getElementById('goalModalCardsSection');
  var list    = document.getElementById('goalModalCardsList');
  if (editGoal && section && list) {
    var goalCards = cards.filter(function(c){ return c.sprint_id===sprintId && (c.goal_ids||[]).indexOf(editGoal.id)!==-1; });
    section.style.display = '';
    list.innerHTML = '';
    if (goalCards.length === 0) {
      list.innerHTML = '<div class="goal-assoc-empty" style="padding:10px">Nessuna card associata</div>';
    } else {
      goalCards.forEach(function(card){
        var row = document.createElement('div');
        row.className = 'goal-assoc-card';
        row.style.cssText = 'padding:7px 10px;border-bottom:1px solid var(--border)';
        var label = document.createElement('span');
        label.className = 'goal-assoc-card-title';
        label.style.fontSize = '12px';
        label.textContent = card.title;
        var unlink = document.createElement('div');
        unlink.className = 'goal-assoc-unlink';
        unlink.title = 'Rimuovi associazione';
        unlink.innerHTML = '<svg viewBox="0 0 10 10" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><line x1="1" y1="1" x2="9" y2="9"/><line x1="9" y1="1" x2="1" y2="9"/></svg>';
        (function(cardId){
          unlink.addEventListener('click', function(e){
            e.stopPropagation();
            disassociateCardFromGoal(cardId, editGoal.id, sprintId);
            // remove row from modal list immediately
            row.remove();
            if (list.children.length === 0) {
              list.innerHTML = '<div class="goal-assoc-empty" style="padding:10px">Nessuna card associata</div>';
            }
          });
        })(card.id);
        row.appendChild(label);
        row.appendChild(unlink);
        list.appendChild(row);
      });
      // remove border from last row
      if (list.lastElementChild) list.lastElementChild.style.borderBottom = 'none';
    }
  } else if (section) {
    section.style.display = 'none';
  }

  document.getElementById('goalBackdrop').classList.add('open');
  setTimeout(function(){ document.getElementById('goalTitle').focus(); }, 120);
}
function closeGoalModal() {
  document.getElementById('goalBackdrop').classList.remove('open');
  goalModalSprintId = null; goalModalEditId = null;
}
function onGoalBgClick(e){ if(e.target===document.getElementById('goalBackdrop')) closeGoalModal(); }

async function saveGoal() {
  var title = document.getElementById('goalTitle').value.trim();
  var desc  = document.getElementById('goalDesc').value.trim();
  if (!title) {
    var inp = document.getElementById('goalTitle');
    inp.style.borderColor='#ff6b6b'; inp.focus();
    setTimeout(function(){ inp.style.borderColor=''; }, 1400);
    return;
  }
  var btn = document.getElementById('goalSaveBtn');
  btn.disabled = true; btn.textContent = '...';
  try {
    if (goalModalEditId) {
      var updated = await apiFetch('PATCH', '/api/sprints/'+goalModalSprintId+'/goals/'+goalModalEditId, {title:title, description:desc});
      var sp = sprints.find(function(s){ return s.id===goalModalSprintId; });
      if (sp) {
        sp._local = true;
        var gi = (sp.goals||[]).findIndex(function(g){ return g.id===goalModalEditId; });
        if (gi!==-1) sp.goals[gi] = updated;
      }
    } else {
      var created = await apiFetch('POST', '/api/sprints/'+goalModalSprintId+'/goals', {title:title, description:desc});
      var sp2 = sprints.find(function(s){ return s.id===goalModalSprintId; });
      if (sp2) {
        sp2._local = true;
        if(!sp2.goals) sp2.goals=[];
        if (!sp2.goals.find(function(g){ return g.id===created.id; })) sp2.goals.push(created);
      }
    }
    closeGoalModal();
    renderApp();
  } catch(err) { showErr('Errore salvataggio goal: '+err.message); }
  finally { btn.disabled=false; btn.textContent='Salva'; }
}

async function deleteGoal(sprintId, goalId) {
  if (!confirm('Eliminare questo sprint goal?')) return;
  try {
    // mutate locally first, mark _local so SSE skips re-render
    var sp = sprints.find(function(s){ return s.id===sprintId; });
    if (sp) {
      sp._local = true;
      sp.goals = (sp.goals||[]).filter(function(g){ return g.id!==goalId; });
    }
    cards.forEach(function(card){
      if (card.goal_ids) card.goal_ids = card.goal_ids.filter(function(gid){ return gid!==goalId; });
    });
    renderApp();
    await apiFetch('DELETE', '/api/sprints/'+sprintId+'/goals/'+goalId);
  } catch(err) { showErr('Errore eliminazione goal: '+err.message); }
}

// drag-to-goal drop handler
async function onDropToGoal(e, goalId, sprintId) {
  e.preventDefault();
  e.stopPropagation();
  var el = e.currentTarget;
  el.classList.remove('goal-over');
  if (!dragId) return;
  var card = cards.find(function(x){ return x.id===dragId; });
  if (!card || card.sprint_id !== sprintId) { dragId=null; return; }
  if (!card.goal_ids) card.goal_ids = [];
  var idx = card.goal_ids.indexOf(goalId);
  if (idx !== -1) {
    card.goal_ids.splice(idx, 1); // toggle off
  } else {
    card.goal_ids.push(goalId);   // associate
  }
  // do NOT change card.status — card stays in its column
  render();
  renderGoalsArea(sprintId);
  try {
    await apiFetch('PATCH', '/api/cards/'+dragId, { goal_ids: card.goal_ids });
  } catch(err) { showErr('Errore associazione goal'); }
  dragId = null;
}

function buildGoalsArea(sprintId) {
  var sp = sprints.find(function(s){ return s.id===sprintId; });
  if (!sp) return null;
  var goals = sp.goals || [];
  var isOpen = goalsAreaOpen[sprintId] !== false; // default open

  var area = document.createElement('div');
  area.className = 'sprint-goals-area';
  area.id = 'goals-area-'+sprintId;

  // collapsible bar
  var bar = document.createElement('div');
  bar.className = 'sprint-goals-bar';
  bar.style.marginBottom = isOpen ? '8px' : '0';

  var labelEl = document.createElement('span');
  labelEl.className = 'sprint-goals-label';
  labelEl.textContent = 'Sprint Goals';

  var countEl = document.createElement('span');
  countEl.className = 'sprint-goals-count';
  countEl.textContent = goals.length;
  countEl.style.display = isOpen ? 'none' : '';

  var chevronEl = document.createElement('div');
  chevronEl.className = 'sprint-goals-chevron' + (isOpen ? ' open' : '');
  chevronEl.innerHTML = '<svg viewBox="0 0 12 8" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="1,1 6,7 11,1"/></svg>';

  var addBtn = document.createElement('button');
  addBtn.className = 'btn-add-goal';
  addBtn.style.marginLeft = 'auto';
  addBtn.innerHTML = '<svg viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><line x1="6" y1="1" x2="6" y2="11"/><line x1="1" y1="6" x2="11" y2="6"/></svg>Aggiungi goal';
  (function(sid){
    addBtn.addEventListener('click', function(e){
      e.stopPropagation();
      openGoalModal(sid);
    });
  })(sprintId);

  bar.appendChild(labelEl);
  bar.appendChild(countEl);
  bar.appendChild(chevronEl);
  bar.appendChild(addBtn);
  area.appendChild(bar);

  var list = document.createElement('div');
  list.className = 'goals-list';
  list.style.display = isOpen ? '' : 'none';

  if (goals.length === 0) {
    list.innerHTML = '<span style="font-size:11px;color:var(--subtle);padding:4px 0">Nessun goal definito</span>';
  } else {
    goals.forEach(function(goal) {
      var gc = buildGoalCard(goal, sprintId);
      list.appendChild(gc);
    });
  }
  area.appendChild(list);

  bar.addEventListener('click', function(){
    goalsAreaOpen[sprintId] = !goalsAreaOpen[sprintId];
    var open = goalsAreaOpen[sprintId];
    list.style.display = open ? '' : 'none';
    bar.style.marginBottom = open ? '8px' : '0';
    countEl.style.display = open ? 'none' : '';
    if (open) chevronEl.classList.add('open'); else chevronEl.classList.remove('open');
  });

  return area;
}
function disassociateCardFromGoal(cardId, goalId, sprintId) {
  var card = cards.find(function(c){ return c.id===cardId; });
  if (!card) return;
  card.goal_ids = (card.goal_ids||[]).filter(function(gid){ return gid!==goalId; });
  renderGoalsArea(sprintId);
  apiFetch('PATCH', '/api/cards/'+cardId, { goal_ids: card.goal_ids })
    .catch(function(err){ showErr('Errore rimozione associazione: '+err.message); });
}

function buildGoalCard(goal, sprintId) {
  var goalCards = cards.filter(function(card){ return card.sprint_id===sprintId && (card.goal_ids||[]).indexOf(goal.id)!==-1; });
  var gc = document.createElement('div');
  gc.className = 'goal-card';
  gc.dataset.goalId = goal.id;

  var hd = document.createElement('div');
  hd.className = 'goal-card-hd';

  // build inline action buttons as DOM nodes to avoid quote-escaping issues
  var hdActions = document.createElement('div');
  hdActions.className = 'goal-card-hd-actions';

  var editBtn = document.createElement('div');
  editBtn.className = 'cbtn';
  editBtn.title = 'Modifica';
  editBtn.innerHTML = '<svg viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M8.5 1.5l2 2-7 7H1.5v-2l7-7z"/></svg>';
  editBtn.addEventListener('click', function(e){
    e.stopPropagation();
    openGoalModal(sprintId, {id: goal.id, title: goal.title, description: goal.description||''});
  });

  var delBtn = document.createElement('div');
  delBtn.className = 'cbtn del';
  delBtn.title = 'Elimina';
  delBtn.innerHTML = '<svg viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><line x1="1" y1="3" x2="11" y2="3"/><path d="M4 3V2h4v1"/><path d="M2 3l.8 7.5h6.4L10 3"/></svg>';
  delBtn.addEventListener('click', function(e){
    e.stopPropagation();
    deleteGoal(sprintId, goal.id);
  });

  hdActions.appendChild(editBtn);
  hdActions.appendChild(delBtn);

  var dotEl = document.createElement('div');
  dotEl.className = 'goal-card-dot';
  var titleEl = document.createElement('span');
  titleEl.className = 'goal-card-title';
  titleEl.textContent = goal.title;
  var countEl = document.createElement('span');
  countEl.className = 'goal-card-count';
  countEl.textContent = goalCards.length;

  hd.appendChild(dotEl);
  hd.appendChild(titleEl);
  hd.appendChild(hdActions);
  hd.appendChild(countEl);

  // ── Expandable body (description + card list with unlink) ──
  var body = document.createElement('div');
  body.className = 'goal-expanded-body';

  if (goal.description) {
    var descEl = document.createElement('div');
    descEl.className = 'goal-card-desc visible';
    descEl.style.paddingBottom = goalCards.length ? '4px' : '0';
    descEl.textContent = goal.description;
    body.appendChild(descEl);
  }

  if (goal.description && goalCards.length) {
    var sep = document.createElement('div');
    sep.style.cssText = 'height:1px;background:var(--border);margin:0 2px 6px';
    body.appendChild(sep);
  }

  if (goalCards.length === 0) {
    var emptyEl = document.createElement('div');
    emptyEl.className = 'goal-assoc-empty';
    emptyEl.textContent = 'Nessuna card associata';
    body.appendChild(emptyEl);
  } else {
    goalCards.forEach(function(card){
      var row = document.createElement('div');
      row.className = 'goal-assoc-card';
      var label = document.createElement('span');
      label.className = 'goal-assoc-card-title';
      label.textContent = card.title;
      var unlink = document.createElement('div');
      unlink.className = 'goal-assoc-unlink';
      unlink.title = 'Rimuovi associazione';
      unlink.innerHTML = '<svg viewBox="0 0 10 10" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><line x1="1" y1="1" x2="9" y2="9"/><line x1="9" y1="1" x2="1" y2="9"/></svg>';
      (function(cardId){
        unlink.addEventListener('click', function(e){
          e.stopPropagation();
          disassociateCardFromGoal(cardId, goal.id, sprintId);
        });
      })(card.id);
      row.appendChild(label);
      row.appendChild(unlink);
      body.appendChild(row);
    });
  }

  // click on header: accordion — close siblings, toggle self
  hd.addEventListener('click', function(){
    var isOpening = !body.classList.contains('visible');
    if (isOpening) {
      var list = gc.closest('.goals-list');
      if (list) {
        list.querySelectorAll('.goal-expanded-body.visible').forEach(function(el){
          el.classList.remove('visible');
        });
      }
      body.classList.add('visible');
    } else {
      body.classList.remove('visible');
    }
  });

  // drag-over / drop: only highlight border, body stays collapsed
  gc.addEventListener('dragover', function(e){
    e.preventDefault();
    var dragCard = cards.find(function(x){ return x.id===dragId; });
    if (!dragCard || dragCard.sprint_id!==sprintId) { e.dataTransfer.dropEffect='none'; return; }
    e.dataTransfer.dropEffect='copy';
    gc.classList.add('goal-over');
  });
  gc.addEventListener('dragleave', function(){ gc.classList.remove('goal-over'); });
  gc.addEventListener('drop', function(e){ onDropToGoal(e, goal.id, sprintId); });

  gc.appendChild(hd);
  gc.appendChild(body);
  return gc;
}

function renderGoalsArea(sprintId) {
  var old = document.getElementById('goals-area-'+sprintId);
  if (!old) return;
  var newArea = buildGoalsArea(sprintId);
  if (newArea) old.parentNode.replaceChild(newArea, old);
}

// ── INIT ──────────────────────────────────────────────────
async function loadCards(){
  cards=await apiFetch('GET','/api/cards');
  render();
}
(async function(){
  try{
    await loadConfig();
    applyTheme();
    await loadStatusCategories();
    await loadSprints();
    await loadCards();
    populateStatusSelects();
    renderApp();
    updateSprintBtn();
    connectSSE();
    document.getElementById('btnNew').disabled=false;
  }catch(err){
    setStatus(false);
    showErr('Impossibile connettersi al server.\nAssicurati che node server.js sia in esecuzione.');
    console.error(err);
  }finally{
    hideLoader();
  }
})();
