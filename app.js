const $=id=>document.getElementById(id);
let appData=null, screen='meal', selectedExercise='', selectedWorkoutDate='', monthCursor=new Date();
const DEFAULT_GOALS={kcal:1750,ratioP:17.4,ratioF:31.4,ratioC:51.2};
function goalsFromRatios(kcal,ratioP,ratioF,ratioC){return {kcal,ratioP,ratioF,ratioC,p:kcal*ratioP/100/4,f:kcal*ratioF/100/9,c:kcal*ratioC/100/4};}
function loadGoals(){
 try{
  const saved=JSON.parse(localStorage.getItem('mealLogGoalsV2')||'null');
  if(saved&&Number(saved.kcal)>0){
   const ratioP=Number(saved.ratioP??saved.p??DEFAULT_GOALS.ratioP);
   const ratioF=Number(saved.ratioF??saved.f??DEFAULT_GOALS.ratioF);
   const ratioC=Number(saved.ratioC??saved.c??DEFAULT_GOALS.ratioC);
   if([ratioP,ratioF,ratioC].every(Number.isFinite)&&Math.abs(ratioP+ratioF+ratioC-100)<0.1)
    return goalsFromRatios(Number(saved.kcal),ratioP,ratioF,ratioC);
  }
 }catch(e){}
 return goalsFromRatios(DEFAULT_GOALS.kcal,DEFAULT_GOALS.ratioP,DEFAULT_GOALS.ratioF,DEFAULT_GOALS.ratioC);
}
let goals=loadGoals();
const mealHeaders={date:'日付',mealType:'食事区分',kcal:'カロリー(kcal)',p:'たんぱく質P(g)',f:'脂質F(g)',c:'炭水化物C(g)',water:'水分量(mL)',food:'食品・メニュー'};
const workoutHeaders={date:'日付',name:'種目',part:'部位',weight:'重量(kg)',reps:'回数',sets:'セット数',note:'メモ'};
const fmt=(v,d=0)=>Number(v||0).toLocaleString('ja-JP',{maximumFractionDigits:d,minimumFractionDigits:d});
function num(v){if(v===''||v===null||v===undefined)return 0;const n=Number(String(v).replace(/,/g,''));return Number.isFinite(n)?n:0}
function dateKey(v){
 if(v instanceof Date&&!isNaN(v))return `${v.getFullYear()}-${String(v.getMonth()+1).padStart(2,'0')}-${String(v.getDate()).padStart(2,'0')}`;
 const s=String(v??'').trim();let m=s.match(/^(\d{4})[\/-](\d{1,2})[\/-](\d{1,2})/);if(m)return `${m[1]}-${m[2].padStart(2,'0')}-${m[3].padStart(2,'0')}`;
 if(typeof v==='number'&&v>20000){const d=new Date(Math.round((v-25569)*86400*1000));return dateKey(d)}return '';
}
function parseRows(rows,kind){
 return (rows||[]).map(r=>({
  raw:r,date:dateKey(r[kind==='meal'?mealHeaders.date:workoutHeaders.date]),
  name:String(r[kind==='meal'?mealHeaders.food:workoutHeaders.name]||'').trim(),
  mealType:kind==='meal'?String(r[mealHeaders.mealType]||'').trim():'',
  part:String(r[workoutHeaders.part]||'').trim(),
  kcal:num(r[mealHeaders.kcal]),p:num(r[mealHeaders.p]),f:num(r[mealHeaders.f]),c:num(r[mealHeaders.c]),water:num(r[mealHeaders.water]),
  weight:r[workoutHeaders.weight]===''||r[workoutHeaders.weight]===null||r[workoutHeaders.weight]===undefined?'':num(r[workoutHeaders.weight]),
  reps:r[workoutHeaders.reps]===''||r[workoutHeaders.reps]===null||r[workoutHeaders.reps]===undefined?'':num(r[workoutHeaders.reps]),
  sets:r[workoutHeaders.sets]===''||r[workoutHeaders.sets]===null||r[workoutHeaders.sets]===undefined?'':num(r[workoutHeaders.sets]),
  note:String(r[workoutHeaders.note]||'').trim()
 })).filter(r=>r.date);
}
function isWaterOnlyMealRow(row){
 const waterEntry=row.name==='水分摂取'||(!row.name&&row.water>0);
 return waterEntry&&row.kcal===0&&row.p===0&&row.f===0&&row.c===0;
}
function dayAggregate(rows,date){
 const matched=rows.filter(r=>r.date===date);if(!matched.length)return {date,recorded:false,entries:0,kcal:0,p:0,f:0,c:0,water:0};
 const sum=k=>matched.reduce((s,r)=>s+r[k],0);
 return {date,recorded:true,entries:matched.length,kcal:sum('kcal'),p:sum('p'),f:sum('f'),c:sum('c'),water:sum('water')};
}
function dateOffset(offset){const d=new Date();d.setHours(12,0,0,0);d.setDate(d.getDate()+offset);return keyFromDate(d)}
function keyFromDate(d){return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`}
function displayDate(key,withWeek=true){const d=new Date(key+'T12:00:00');return `${d.getMonth()+1}/${d.getDate()}${withWeek?' ('+'日月火水木金土'[d.getDay()]+')':''}`}
function aggregateRange(rows,n){const days=[];for(let i=n-1;i>=0;i--)days.push(dayAggregate(rows,dateOffset(-i)));return days}
function sumAvg(days,key){const recorded=days.filter(d=>d.recorded);return {days:recorded.length,value:recorded.length?recorded.reduce((s,d)=>s+d[key],0)/recorded.length:null}}
function setText(id,v){$(id).textContent=v}
function renderMeal(){
 const rows=appData.meals,today=dayAggregate(rows,dateOffset(0)),g=goals;
 setText('goalKcal',fmt(g.kcal));setText('goalP',fmt(g.p));setText('goalF',fmt(g.f));setText('goalC',fmt(g.c));
 setText('kcal',today.recorded?fmt(today.kcal):'—');setText('p',today.recorded?fmt(today.p)+' g':'—');setText('f',today.recorded?fmt(today.f)+' g':'—');setText('c',today.recorded?fmt(today.c)+' g':'—');setText('water',today.recorded?fmt(today.water)+' mL':'—');
 setText('kcalDiff',today.recorded?diffLabel(today.kcal,g.kcal,'kcal'):'未記録');
 const pk=today.p*4,fk=today.f*9,ck=today.c*4,macro=pk+fk+ck,gramsPfc=Math.max(0,today.p)+Math.max(0,today.f)+Math.max(0,today.c);
 $('pfcProgress').style.width=today.recorded?Math.min(100,Math.max(0,today.kcal/g.kcal*100))+'%':'0%';
 $('pSeg').style.width=gramsPfc?Math.max(0,today.p)/gramsPfc*100+'%':'0%';$('fSeg').style.width=gramsPfc?Math.max(0,today.f)/gramsPfc*100+'%':'0%';$('cSeg').style.width=gramsPfc?Math.max(0,today.c)/gramsPfc*100+'%':'0%';
 setText('pfcCurrent',`PFC合計 ${today.recorded?fmt(gramsPfc):'—'} g`);setText('pfcGoal',`目標 ${fmt(g.kcal)} kcal`);
 setText('pLegend',today.recorded?`${fmt(today.p)}g · ${gramsPfc?fmt(today.p/gramsPfc*100):'0'}%`:'—');setText('fLegend',today.recorded?`${fmt(today.f)}g · ${gramsPfc?fmt(today.f/gramsPfc*100):'0'}%`:'—');setText('cLegend',today.recorded?`${fmt(today.c)}g · ${gramsPfc?fmt(today.c/gramsPfc*100):'0'}%`:'—');
 setText('pDiff',today.recorded?diffLabel(today.p,g.p,'g'):'—');setText('fDiff',today.recorded?diffLabel(today.f,g.f,'g'):'—');setText('cDiff',today.recorded?diffLabel(today.c,g.c,'g'):'—');
 for(const key of ['p','f','c']){const target=g[key],actual=today[key];$(key+'GoalFill').style.width=today.recorded&&target>0?Math.min(100,Math.max(0,actual/target*100))+'%':'0%';}
 setText('todayNote',today.recorded?`食事記録 ${today.entries} 件`:'今日はまだ記録がありません（0として扱いません）。');
 renderTrend();renderMealAverage();
}
function diffLabel(actual,target,unit){const diff=target-actual;if(Math.abs(diff)<0.5)return '目標達成';return diff>0?`あと ${fmt(diff)} ${unit}`:`${fmt(Math.abs(diff))} ${unit} 超過`}

function renderMealDetail(rows){
 const groups=[{label:'朝',match:/朝|breakfast/i},{label:'昼',match:/昼|ランチ|lunch/i},{label:'晩',match:/夜|晩|夕食|夕飯|dinner/i},{label:'間食',match:/間食|おやつ|snack/i},{label:'その他'}];
 const buckets=groups.map(()=>[]);
 for(const r of rows){const i=groups.findIndex(g=>g.match&&g.match.test(r.mealType));buckets[i<0?4:i].push(r);}
 const number=v=>fmt(v);
 return '<div class="meal-detail-wrap"><table class="meal-detail-table"><colgroup><col class="meal-detail-category"><col><col class="meal-detail-kcal"><col class="meal-detail-macro"><col class="meal-detail-macro"><col class="meal-detail-macro"></colgroup><thead><tr><th scope="col">区分</th><th scope="col">食品名</th><th scope="col">kcal</th><th scope="col" class="detail-p">P</th><th scope="col" class="detail-f">F</th><th scope="col" class="detail-c">C</th></tr></thead>'+buckets.map((items,i)=>items.length?'<tbody>'+items.map((r,j)=>'<tr>'+(j===0?'<th scope="rowgroup" rowspan="'+items.length+'">'+groups[i].label+'</th>':'')+'<td class="meal-detail-name">'+escapeHtml(r.name||'名称未入力')+'</td>'+['kcal','p','f','c'].map(k=>'<td>'+number(r[k])+'</td>').join('')+'</tr>').join('')+'</tbody>':'').join('')+'</table><div class="meal-detail-unit">PFC：g</div></div>';
}
function renderTrend(){
 const n=Number(document.querySelector('[data-range].active').dataset.range),days=aggregateRange(appData.meals,n),recorded=days.filter(d=>d.recorded);
 if(n===7)days.reverse();
  setText('trendTitle',`直近${n}日間`);const goalMacro=goals.p*4+goals.f*9+goals.c*4;
  $('trendList').innerHTML=days.map(d=>{const foods=appData.meals.filter(r=>r.date===d.date&&!isWaterOnlyMealRow(r));const grams=Math.max(0,d.p)+Math.max(0,d.f)+Math.max(0,d.c),progress=d.recorded?Math.min(100,Math.max(0,d.kcal/goals.kcal*100)):0;const pp=grams?Math.max(0,d.p)/grams*100:0,fp=grams?Math.max(0,d.f)/grams*100:0,cp=grams?Math.max(0,d.c)/grams*100:0;const summary=`<div class="day-row ${d.recorded?'':'missing'}"><span class="day-date">${displayDate(d.date,false)}</span><div class="trend-pfc" title="カロリー進捗 ${fmt(d.kcal)} / ${fmt(goals.kcal)} kcal。内訳 P ${fmt(d.p)}g / F ${fmt(d.f)}g / C ${fmt(d.c)}g"><div class="trend-pfc-fill" style="width:${progress}%"><span style="width:${pp}%;background:var(--p)"></span><span style="width:${fp}%;background:var(--f)"></span><span style="width:${cp}%;background:var(--c)"></span></div></div><span style="text-align:right">${d.recorded?fmt(d.kcal)+' kcal':'未記録'}</span></div>${d.recorded?`<div class="trend-legend"><span>P ${fmt(d.p,0)}g · F ${fmt(d.f,0)}g · C ${fmt(d.c,0)}g</span><span class="daily-water"><svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M12 3C9 8 5 12 5 15a7 7 0 0 0 14 0c0-3-4-7-7-12Z"/></svg>${d.water>0?fmt(d.water):"—"} mL</span></div>`:''}`;return foods.length?`<details class="meal-day-detail"><summary aria-label="${displayDate(d.date,false)} の食事明細">${summary}<span class="meal-day-chevron" aria-hidden="true"></span></summary>${renderMealDetail(foods)}</details>`:summary}).join('');
 setText('trendNote',`記録日 ${recorded.length} / ${n} 日。未記録日は平均から除外。`);

}
function setScreen(next){
 screen=next;$('photoScreen').classList.toggle('hidden',next!=='photo');$('navPhoto').classList.toggle('active',next==='photo');const meal=next==='meal',detail=next==='detail';$('mealScreen').classList.toggle('hidden',!meal);$('workoutScreen').classList.toggle('hidden',next!=='workout');$('detailScreen').classList.toggle('hidden',!detail);
 $('navMeal').classList.toggle('active',meal);$('navWorkout').classList.toggle('active',next==='workout'||detail);$('navWeight').classList.toggle('active',next==='weight');$('weightScreen').classList.toggle('hidden',next!=='weight');setText('pageTitle',meal?'食事':detail?'種目詳細':next==='weight'?'体重':next==='photo'?'食事写真':'筋トレ');
}
function monthKey(d){return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`}
function renderWorkoutList(){
 const key=monthKey(monthCursor);setText('monthLabel',`${monthCursor.getFullYear()}年${monthCursor.getMonth()+1}月`);
 const rows=appData.workouts.filter(r=>r.date.startsWith(key)).sort((a,b)=>a.date.localeCompare(b.date));
 const dates=new Set(rows.map(r=>r.date));
 const first=new Date(monthCursor.getFullYear(),monthCursor.getMonth(),1),daysInMonth=new Date(monthCursor.getFullYear(),monthCursor.getMonth()+1,0).getDate();
 const offset=first.getDay();
 const weekdays=['日','月','火','水','木','金','土'];
 $('workoutCalendar').innerHTML=weekdays.map(d=>`<div class="calendar-weekday">${d}</div>`).join('')+
   Array.from({length:offset},()=>'<div></div>').join('')+
   Array.from({length:daysInMonth},(_,i)=>{const d=new Date(monthCursor.getFullYear(),monthCursor.getMonth(),i+1),date=keyFromDate(d),has=dates.has(date),selected=date===selectedWorkoutDate;return `<button class="calendar-day ${has?'has-workout':''} ${selected?'selected':''}" data-date="${date}" aria-label="${date}${has?' トレーニングあり':''}">${i+1}</button>`}).join('');
 $('workoutCalendar').querySelectorAll('[data-date]').forEach(btn=>btn.addEventListener('click',()=>{selectedWorkoutDate=btn.dataset.date;renderWorkoutList()}));
 if(!selectedWorkoutDate||!selectedWorkoutDate.startsWith(key)){
   const today=keyFromDate(new Date());selectedWorkoutDate=dates.has(today)?today:(Array.from(dates).sort().reverse()[0]||keyFromDate(new Date(monthCursor.getFullYear(),monthCursor.getMonth(),1)));
   $('workoutCalendar').querySelectorAll('[data-date]').forEach(btn=>btn.classList.toggle('selected',btn.dataset.date===selectedWorkoutDate));
 }
 const dayRows=rows.filter(r=>r.date===selectedWorkoutDate).sort((a,b)=>a.name.localeCompare(b.name));
 const groupedDay=groupByExercise(dayRows);
 setText('selectedDateLabel',displayDate(selectedWorkoutDate));setText('selectedDayCount',groupedDay.length?`${groupedDay.length}種目・${dayRows.length}記録`:'');
 $('workoutEmpty').classList.toggle('hidden',groupedDay.length>0);
 $('workoutList').innerHTML=groupedDay.map(g=>`<button class="exercise" data-exercise="${escapeAttr(g.name)}"><span><span class="exercise-name">${escapeHtml(g.name||'名称未入力')}</span>${g.weights.map(w=>`<div class="exercise-meta">${w.weightLabel}：${w.records.map(formatWorkoutEntry).join(' ／ ')}</div>`).join('')}</span><span class="chevron">›</span></button>`).join('');
 $('workoutList').querySelectorAll('[data-exercise]').forEach(btn=>btn.addEventListener('click',()=>openDetail(btn.dataset.exercise)));
 $('nextMonth').disabled=key>=monthKey(new Date());
}
function openDetail(name){
 selectedExercise=name;const rows=appData.workouts.filter(r=>r.name===name).sort((a,b)=>b.date.localeCompare(a.date));
 if(!rows.length)return;setScreen('detail');setText('detailName',name);setText('detailPart',rows.find(r=>r.part)?.part||'種目詳細');
 const dates=groupByDate(rows);
 $('historyList').innerHTML=`<table class="history-table"><thead><tr><th>日付</th><th>重量</th><th>回数</th><th>セット数</th></tr></thead><tbody>${dates.map(day=>{
  const records=day.weights.flatMap(w=>w.records.map(r=>({weight:r.weight,reps:r.reps,sets:r.sets,note:r.note})));
  return records.map((r,index)=>`<tr><td class="history-date">${index===0?displayDate(day.date,false):''}</td><td>${r.weight===''?'自重':fmt(r.weight,Number.isInteger(r.weight)?0:1)+'kg'}</td><td>${r.reps!==''?fmt(r.reps)+'回':'—'}</td><td>${r.sets!==''?fmt(r.sets):'—'}</td></tr>${r.note?`<tr class="history-note-row"><td></td><td colspan="3">${escapeHtml(r.note)}</td></tr>`:''}`).join('');
 }).join('')}</tbody></table>`;
}
function weightLabel(r){return r.weight!==''?`${fmt(r.weight,1)} kg`:'自重・重量記録なし'}
function groupByExercise(rows){
 const map=new Map();
 rows.forEach(r=>{if(!map.has(r.name))map.set(r.name,{name:r.name,weights:[]});const item=map.get(r.name);const key=r.weight===''?'bodyweight':String(r.weight);let w=item.weights.find(x=>x.key===key);if(!w){w={key,weightLabel:weightLabel(r),records:[]};item.weights.push(w)}w.records.push(r)});
 return [...map.values()].map(g=>({...g,weights:g.weights.sort((a,b)=>{const av=a.key==='bodyweight'?-Infinity:Number(a.key),bv=b.key==='bodyweight'?-Infinity:Number(b.key);return av-bv})}));
}
function groupByDate(rows){
 const map=new Map();
 rows.forEach(r=>{if(!map.has(r.date))map.set(r.date,{date:r.date,weights:[]});const day=map.get(r.date);const key=r.weight===''?'bodyweight':String(r.weight);let w=day.weights.find(x=>x.key===key);if(!w){w={key,weightLabel:weightLabel(r),records:[]};day.weights.push(w)}w.records.push(r)});
 return [...map.values()].sort((a,b)=>b.date.localeCompare(a.date)).map(day=>({...day,weights:day.weights.sort((a,b)=>{const av=a.key==='bodyweight'?-Infinity:Number(a.key),bv=b.key==='bodyweight'?-Infinity:Number(b.key);return av-bv})}));
}
function formatWorkoutEntry(r){
 const reps=r.reps!==''?`${fmt(r.reps)}回`:'回数未記録';
 const sets=r.sets!==''?`${fmt(r.sets)}セット`:'セット数未記録';
 return `${reps} × ${sets}`;
}
function escapeHtml(s){return String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
function escapeAttr(s){return escapeHtml(s)}
function updateGoalPreview(){const kcal=Number($('inputGoalKcal').value),p=Number($('inputRatioP').value),f=Number($('inputRatioF').value),c=Number($('inputRatioC').value),sum=p+f+c;const valid=kcal>0&&p>=0&&f>=0&&c>=0;const pk=kcal*p/100,fk=kcal*f/100,ck=kcal*c/100;setText('goalCalcPreview',valid?`P ${fmt(pk/4)} g（${fmt(pk)} kcal） / F ${fmt(fk/9)} g（${fmt(fk)} kcal） / C ${fmt(ck/4)} g（${fmt(ck)} kcal）`:'目標値を入力してください。');setText('ratioSumNote',`PFC比率の合計：${fmt(sum,1)}%${Math.abs(sum-100)<0.01?'（OK）':'（100%にしてください）'}`);$('ratioSumNote').style.color=Math.abs(sum-100)<0.01?'var(--green)':'var(--red)';}
function openSettings(){ $('inputGoalKcal').value=goals.kcal;$('inputRatioP').value=goals.ratioP;$('inputRatioF').value=goals.ratioF;$('inputRatioC').value=goals.ratioC;updateGoalPreview();$('settingsPanel').classList.remove('hidden');$('toggleSettings').textContent='目標設定を閉じる';}
function closeSettings(){$('settingsPanel').classList.add('hidden');$('toggleSettings').textContent='目標を変更';}
$('toggleSettings').addEventListener('click',()=>{$('settingsPanel').classList.contains('hidden')?openSettings():closeSettings()});
$('cancelSettings').addEventListener('click',closeSettings);
['inputGoalKcal','inputRatioP','inputRatioF','inputRatioC'].forEach(id=>$(id).addEventListener('input',updateGoalPreview));
$('saveSettings').addEventListener('click',()=>{const kcal=Number($('inputGoalKcal').value),ratioP=Number($('inputRatioP').value),ratioF=Number($('inputRatioF').value),ratioC=Number($('inputRatioC').value),sum=ratioP+ratioF+ratioC;if(!Number.isFinite(kcal)||kcal<=0||![ratioP,ratioF,ratioC].every(v=>Number.isFinite(v)&&v>=0&&v<=100)){alert('目標値を正しく入力してください。');return;}if(Math.abs(sum-100)>0.01){alert('PFC比率の合計を100%にしてください。');return;}const next={kcal,ratioP,ratioF,ratioC};$('saveSettings').disabled=true;$('saveSettings').textContent='保存中…';
 try{
  localStorage.setItem('mealLogGoalsV2',JSON.stringify(next));
  goals=goalsFromRatios(kcal,ratioP,ratioF,ratioC);
  $('saveSettings').disabled=false;$('saveSettings').textContent='保存';closeSettings();renderMeal();alert('目標設定をこのブラウザに保存しました。');
 }catch(e){$('saveSettings').disabled=false;$('saveSettings').textContent='保存';alert('設定を保存できませんでした。ブラウザの保存設定を確認してください。');}});
$('navMeal').addEventListener('click',()=>setScreen('meal'));$('navWorkout').addEventListener('click',()=>{setScreen('workout');renderWorkoutList()});$('backToList').addEventListener('click',()=>{setScreen('workout');renderWorkoutList()});
$('prevMonth').addEventListener('click',()=>{monthCursor=new Date(monthCursor.getFullYear(),monthCursor.getMonth()-1,1);selectedWorkoutDate='';renderWorkoutList()});
$('nextMonth').addEventListener('click',()=>{monthCursor=new Date(monthCursor.getFullYear(),monthCursor.getMonth()+1,1);selectedWorkoutDate='';renderWorkoutList()});
document.querySelectorAll('[data-range]').forEach(b=>b.addEventListener('click',()=>{document.querySelectorAll('[data-range]').forEach(x=>x.classList.toggle('active',x===b));renderTrend()}));

function showError(message){$('error').textContent=message;$('error').classList.remove('hidden');setText('stamp','接続エラー');}
function rowsAsObjects(values){
 if(!Array.isArray(values)||!values.length)return [];
 const headers=values[0].map(v=>String(v??'').trim());
 return values.slice(1).filter(row=>row.some(v=>v!==''&&v!=null)).map(row=>Object.fromEntries(headers.map((h,i)=>[h,row[i]??''])));
}
function connectGoogle(){
 const cfg=window.MEAL_CONFIG||{};
 if(!cfg.googleClientId){showError('OAuthクライアントIDが設定されていません。');return;}
 if(!window.google?.accounts?.oauth2){showError('Google認証を読み込めませんでした。ページを再読み込みしてください。');return;}
 $('connectBtn').disabled=true;$('connectBtn').textContent='接続中…';
 google.accounts.oauth2.initTokenClient({
  client_id:cfg.googleClientId,
  scope:'https://www.googleapis.com/auth/spreadsheets.readonly openid email',
  callback:async response=>{
   if(response.error){showError('認証エラー: '+response.error);$('connectBtn').disabled=false;$('connectBtn').textContent='Googleに接続';return;}
   try{
    const url='https://sheets.googleapis.com/v4/spreadsheets/'+encodeURIComponent(cfg.spreadsheetId)+'/values:batchGet?'+['食事記録!A:J','筋トレ記録!A:G','健康データ!A:F'].map(x=>'ranges='+encodeURIComponent(x)).join('&');
    const res=await fetch(url,{headers:{Authorization:'Bearer '+response.access_token}});
    const data=await res.json();
    if(!res.ok)throw new Error(data.error?.message||'スプレッドシートを取得できませんでした');
    appData={
     meals:parseRows(rowsAsObjects(data.valueRanges?.[0]?.values||[]),'meal'),
     workouts:parseRows(rowsAsObjects(data.valueRanges?.[1]?.values||[]),'workout'),
     health:parseHealth(rowsAsObjects(data.valueRanges?.[2]?.values||[]))
    };
    $('error').classList.add('hidden');
    $('connectBtn').disabled=false;$('connectBtn').textContent='再読み込み';
    setText('stamp','更新 '+new Date().toLocaleString('ja-JP',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'}));
    renderMeal();renderWorkoutList();renderWeight();if(window.mealPhotoConnect)window.mealPhotoConnect(response);
   }catch(e){
    showError('データを読み込めませんでした：'+(e&&e.message?e.message:String(e))+'。シート名と読み取り権限を確認してください。');
    $('connectBtn').disabled=false;$('connectBtn').textContent='再試行';
   }
  }
 }).requestAccessToken({prompt:''});
}
$('connectBtn').addEventListener('click',connectGoogle);
setText('stamp','Googleアカウント未接続');

let weightRange=7;
function healthNumber(v){
 if(v==null||String(v).trim()==='')return null;
 const n=Number(String(v).replace(/,/g,'').replace(/%$/,''));
 return Number.isFinite(n)&&n>0?n:null;
}
function parseHealth(rows){
 return rows.map(r=>({date:dateKey(r['日付']),weight:healthNumber(r['体重(kg)']),fat:healthNumber(r['体脂肪率(%)'])}))
 .filter(r=>r.date&&(r.weight!==null||r.fat!==null)).sort((a,b)=>b.date.localeCompare(a.date));
}
function healthAxis(values){
 if(!values.length)return {min:0,max:1};
 const lo=Math.min(...values),hi=Math.max(...values);
 const raw=Math.max((hi-lo)*1.2/4,0.25),power=10**Math.floor(Math.log10(raw));
 const step=([1,2,2.5,5,10].find(v=>v*power>=raw)||10)*power;
 const min=Math.floor((lo-step*0.1)/step)*step;
 return {min,max:Math.max(min+4*step,Math.ceil((hi+step*0.1)/step)*step)};
}
function renderWeight(){
 const rows=appData?.health||[], byDate=new Map(rows.map(r=>[r.date,r]));
 const days=Array.from({length:weightRange},(_,i)=>{const date=dateOffset(i-weightRange+1);return byDate.get(date)||{date,weight:null,fat:null};});
 const has=days.some(r=>r.weight!==null||r.fat!==null);
 $('weightChart').classList.toggle('hidden',!has);
 $('weightEmpty').classList.toggle('hidden',has);
 setText('weightEmpty',appData?'この期間の測定記録がありません。':'Googleに接続してください。');
 setText('weightPoint','グラフの点をタップすると測定値を表示します。');
 const value=(v,unit)=>v===null?'—':fmt(v,1)+unit;
 $('weightHistory').innerHTML=rows.length?'<table class="history-table"><thead><tr><th>日付</th><th>体重 (kg)</th><th>体脂肪率 (%)</th></tr></thead><tbody>'+rows.map(r=>'<tr><td class="history-date">'+escapeHtml(r.date.replace(/-/g,'/'))+'</td><td>'+value(r.weight,'')+'</td><td>'+value(r.fat,'')+'</td></tr>').join('')+'</tbody></table>':'<p class="summary">測定記録がありません。</p>';
 if(!has)return;
 const left=healthAxis(days.map(r=>r.weight).filter(v=>v!==null)),right=healthAxis(days.map(r=>r.fat).filter(v=>v!==null));
 const x=i=>40+i*270/(days.length-1), y=(v,a)=>22+(a.max-v)/(a.max-a.min)*164;
 let svg='<text x="4" y="12" fill="#4285c5">kg</text><text x="346" y="12" text-anchor="end" fill="#c87925">%</text>';
 for(let i=0;i<=4;i++){
  const yy=22+i*41;
  svg+='<line x1="40" x2="310" y1="'+yy+'" y2="'+yy+'" stroke="#e9ede9" stroke-dasharray="3 3"/>';
  svg+='<text x="34" y="'+(yy+4)+'" text-anchor="end" fill="#4285c5">'+fmt(left.max-(left.max-left.min)*i/4,1)+'</text>';
  svg+='<text x="316" y="'+(yy+4)+'" fill="#c87925">'+fmt(right.max-(right.max-right.min)*i/4,1)+'</text>';
 }
 svg+='<path d="M40 22V186H310V22" fill="none" stroke="#bfc7c1"/>';
 for(const [key,axis,color] of [['weight',left,'#4285c5'],['fat',right,'#c87925']]){
  const points=days.map((r,i)=>r[key]===null?null:[x(i),y(r[key],axis),i]).filter(Boolean);
  svg+='<polyline fill="none" stroke="'+color+'" stroke-width="2.3" stroke-linejoin="round" points="'+points.map(p=>p.slice(0,2).join(',')).join(' ')+'"/>';
  for(const p of points)svg+='<circle cx="'+p[0]+'" cy="'+p[1]+'" r="3" fill="'+color+'"/>';
 }
 for(const i of [0,Math.round((days.length-1)/3),Math.round((days.length-1)*2/3),days.length-1])svg+='<text x="'+x(i)+'" y="207" text-anchor="middle" fill="#727a75">'+displayDate(days[i].date,false)+'</text>';
 const measured=days.map((r,i)=>({r,i})).filter(o=>o.r.weight!==null||o.r.fat!==null);
 measured.forEach((o,j)=>{
  const start=j? (x(measured[j-1].i)+x(o.i))/2:36;
  const end=j<measured.length-1?(x(measured[j+1].i)+x(o.i))/2:314;
  svg+='<rect x="'+start+'" y="18" width="'+(end-start)+'" height="172" fill="transparent" data-health-index="'+o.i+'" tabindex="0" role="button" aria-label="'+o.r.date+' '+value(o.r.weight,'kg')+' '+value(o.r.fat,'%')+'"/>';
 });
 $('weightChart').innerHTML=svg;
 $('weightChart').querySelectorAll('[data-health-index]').forEach(el=>{
  const select=()=>{const r=days[Number(el.dataset.healthIndex)];setText('weightPoint',r.date.replace(/-/g,'/')+'　体重 '+value(r.weight,' kg')+'　体脂肪率 '+value(r.fat,'%'));};
  el.addEventListener('click',select);el.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();select();}});
 });
}
$('navWeight').addEventListener('click',()=>{setScreen('weight');renderWeight();});
document.querySelectorAll('[data-weight-range]').forEach(b=>b.addEventListener('click',()=>{
 weightRange=Number(b.dataset.weightRange);
 document.querySelectorAll('[data-weight-range]').forEach(x=>{x.classList.toggle('active',x===b);x.setAttribute('aria-pressed',String(x===b));});
 renderWeight();
}));

let mealAverageRange=7;
function calculateMealAverage(rows,from,to){
 const selected=rows.filter(r=>r.date>=from&&r.date<=to);
 const count=new Set(selected.map(r=>r.date)).size;
 const groups=[{label:'朝',match:/朝|朝食|breakfast/i},{label:'昼',match:/昼|昼食|ランチ|lunch/i},{label:'夜',match:/夜|晩|夕食|夕飯|dinner/i},{label:'間食',match:/間食|おやつ|snack/i}];
 const buckets=[{label:'合計',kcal:0,p:0,f:0,c:0},...groups.map(g=>({label:g.label,kcal:0,p:0,f:0,c:0})),{label:'その他',kcal:0,p:0,f:0,c:0}];
 let other=false;
 for(const r of selected){
  const i=groups.findIndex(g=>g.match.test(r.mealType));
  if(i<0)other=true;
  for(const key of ['kcal','p','f','c']){
   buckets[0][key]+=r[key];
   buckets[i<0?5:i+1][key]+=r[key];
  }
 }
 return {count,rows:buckets.filter((r,i)=>i!==5||other).map(r=>({label:r.label,...Object.fromEntries(['kcal','p','f','c'].map(k=>[k,count?r[k]/count:null]))}))};
}
function renderMealAverage(){
 const result=calculateMealAverage(appData?.meals||[],dateOffset(1-mealAverageRange),dateOffset(0));
 $('mealAverageRows').innerHTML=result.rows.map((r,i)=>'<tr'+(i===0?' class="meal-average-total"':'')+'><th scope="row">'+r.label+'</th>'+['kcal','p','f','c'].map(k=>'<td>'+(r[k]===null?'—':fmt(r[k]))+'</td>').join('')+'</tr>').join('');
 setText('mealAverageNote',appData?'1日あたりの平均摂取量（記録日 '+result.count+' / '+mealAverageRange+' 日）':'Googleに接続してください。');
}
document.querySelectorAll('[data-meal-average-range]').forEach(b=>b.addEventListener('click',()=>{
 mealAverageRange=Number(b.dataset.mealAverageRange);
 document.querySelectorAll('[data-meal-average-range]').forEach(x=>{x.classList.toggle('active',x===b);x.setAttribute('aria-pressed',String(x===b));});
 renderMealAverage();
}));
