(()=>{
const endpoint='https://script.google.com/macros/s/AKfycbz5CGWRV2rFcNGkxafDdiXCI8IZqBUMXK6Hb7PPTX1oBkCWc3lWXnCvl9Wy3lKFokZuWw/exec';
let token='',expires=0,images=[],processing=false,busy=false,budgetStopped=false; let analysis=null,pending=null,waterPending=null,saveConfirmed=false; $('mealDate').value=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Tokyo'}).format(new Date());
function showBudget(b){if(!b||!Number.isFinite(b.used)||b.used<0||!Number.isFinite(b.limit)||b.limit<=0||!Number.isFinite(b.remaining))return false;budgetStopped=b.stopped===true;$('budgetText').textContent=String(b.month||'')+'：'+b.used.toFixed(2)+' / '+b.limit+'円（残り '+b.remaining+'円）';const p=$('budgetProgress');p.hidden=false;p.max=b.limit;p.value=Math.min(b.used,b.limit);$('budgetNote').textContent=(budgetStopped?'安全余裕を確保するためAI分析を停止しました。':b.warning?'予算の注意水準に達しました。':'')+' 税金等は含まない概算です。';return true;}
function controls(){ $('openPhotoForm').classList.toggle('hidden',!$('photoForm').classList.contains('hidden')); $('closePhotoForm').disabled=busy||!!favoritePending||!!pending||!!waterPending; $('saveMeal').disabled=busy||processing||!!favoritePending||!token||!analysis||!!waterPending; for(const id of ['mealDate','mealType','meal','mealWater'])$(id).disabled=busy||!!favoritePending||!!pending||!!waterPending; for(const b of document.querySelectorAll('[data-water]'))b.disabled=busy||!!favoritePending||!!pending||!!waterPending; $('saveWater').disabled=busy||processing||!!favoritePending||!token||!!pending||(!waterPending&&(analysis||images.length||$('meal').value.trim()||!(Number($('mealWater').value)>0))); for(const el of $('results').querySelectorAll('input'))el.disabled=busy||!!favoritePending||!!pending;for(const id of ['cameraBtn','pickBtn'])$(id).disabled=processing||busy||!!favoritePending||!!pending||!!waterPending;$('analyze').disabled=processing||busy||!!favoritePending||!!pending||!!waterPending||!token||budgetStopped;for(const b of $('photos').querySelectorAll('button'))b.disabled=busy||processing||!!favoritePending||!!pending;syncFavoriteControls();}
function renderPhotos(){$('photos').replaceChildren();images.forEach((item,i)=>{const row=document.createElement('div');row.style.cssText='display:flex;align-items:center;gap:12px;margin:8px 0';const img=document.createElement('img');img.src=item;img.alt='写真 '+(i+1);img.style.cssText='width:88px;height:88px;object-fit:cover;border-radius:8px';const label=document.createElement('span');label.textContent='JPEG '+Math.round(item.length*0.75/1024)+' KB';const b=document.createElement('button');b.textContent='削除';b.onclick=()=>{if(busy||processing||pending)return;analysis=null;$('results').replaceChildren();images.splice(i,1);renderPhotos();controls();};row.append(img,label,b);$('photos').append(row);});}
async function convert(file){if(file.size>30*1024*1024)throw Error('元画像が30MBを超えています');const url=URL.createObjectURL(file);try{const img=new Image();img.src=url;await img.decode();if(!img.naturalWidth||!img.naturalHeight)throw Error('画像を読み込めません');const canvas=document.createElement('canvas');const scale=Math.min(1,1600/Math.max(img.naturalWidth,img.naturalHeight));canvas.width=Math.max(1,Math.round(img.naturalWidth*scale));canvas.height=Math.max(1,Math.round(img.naturalHeight*scale));const ctx=canvas.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(img,0,0,canvas.width,canvas.height);for(const q of [.86,.72,.55,.4]){const data=canvas.toDataURL('image/jpeg',q);if(data.startsWith('data:image/jpeg;base64,')&&data.length<=1200000)return data;}throw Error('画像を十分に圧縮できません');}finally{URL.revokeObjectURL(url);}}
async function addFiles(files){if(!files.length||processing||busy||pending)return;dismissSaveConfirmation();analysis=null;$('results').replaceChildren();processing=true;controls();let errors=[];try{for(const file of files){if(images.length>=5){errors.push('最大5枚までです');break;}try{const data=await convert(file);if(images.reduce((n,x)=>n+x.length,0)+data.length>6000000)throw Error('合計容量超過');images.push(data);}catch(e){errors.push(file.name+'：変換できません。HEIC非対応の場合はJPEGまたはPNGでお試しください。');}}}finally{processing=false;renderPhotos();controls();$('photoStatus').textContent=images.length+' / 5枚'+(errors.length?' — '+errors.join(' / '):'');}}
$('cameraBtn').onclick=()=>$('camera').click();$('pickBtn').onclick=()=>$('picker').click();for(const id of ['camera','picker'])$(id).onchange=async()=>{const files=Array.from($(id).files);$(id).value='';await addFiles(files);};
async function request(action,extra={}){const res=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'text/plain;charset=UTF-8'},body:JSON.stringify({action,accessToken:token,...extra}),redirect:'follow',credentials:'omit'});if(!res.ok)throw Error('HTTP '+res.status);return res.json();}
function reset(){token='';expires=0;budgetStopped=false;$('analyze').disabled=true;$('budgetText').textContent='分析後に表示します';$('budgetProgress').hidden=true;$('budgetNote').textContent='過去のテスト料金・税金等は含みません。';}
$('analyze').onclick=async()=>{const input=$('meal').value.trim();if((!input&&!images.length)||input.length>2000){$('photoAnalysisStatus').textContent='写真または食事内容（2000文字以内）を入力してください。';return;}if(!token||Date.now()>=expires){reset();$('photoAnalysisStatus').textContent='再認証してください。';return;}dismissSaveConfirmation();analysis=null;$('saveMeal').textContent='確認して保存する';busy=true;controls();$('results').replaceChildren();$('saveStatus').textContent='';$('photoAnalysisStatus').textContent='AI分析中…';try{const d=await request('analyzeMeal',{text:input,images:images.slice()});const hasBudget=showBudget(d.budget);if(!hasBudget){$('budgetText').textContent='最新の利用額は取得できませんでした';$('budgetProgress').hidden=true;}if(!d.ok)throw Error(d.error==='MONTHLY_BUDGET_LIMIT'?'月間予算のためAI分析を停止しました':d.error||'分析失敗');if(!Array.isArray(d.items)||!d.items.length)throw Error('分析結果がありません');for(const item of d.items){if(!item||typeof item.name!=='string'||!['kcal','p','f','c'].every(k=>typeof item[k]==='number'&&Number.isFinite(item[k])&&item[k]>=0))throw Error('分析結果の形式が不正です');}if(!d.analysisId)throw Error('分析IDがありません');analysis={id:d.analysisId,images:images.slice(),items:d.items};for(const item of d.items){const box=document.createElement('article');const masterRef=document.createElement('p');masterRef.textContent=item.master_name?'参照した食品マスタ：'+item.master_name:'食品マスタとの紐づけなし';const macros=document.createElement('div');macros.className='photo-macros';const details=document.createElement('details');const summary=document.createElement('summary');summary.textContent='メモ・参照元';details.append(summary);for(const [key,label] of [['name','食品名'],['amount','摂取量'],['kcal','kcal'],['p','P(g)'],['f','F(g)'],['c','C(g)'],['note','メモ']]){const l=document.createElement('label');l.style.display='block';l.textContent=label+' ';const input=document.createElement('input');input.style.cssText='box-sizing:border-box;width:100%;font:inherit';input.value=item[key]??'';input.dataset.key=key;if(item.master_id&&key!=='note')input.addEventListener('input',()=>{const unchanged=[...box.querySelectorAll('input')].filter(el=>el.dataset.key!=='note').every(el=>el.value===String(item[el.dataset.key]??''));masterRef.textContent=unchanged?'参照した食品マスタ：'+item.master_name:'食品マスタとの紐づけなし（分析結果から変更あり）';});if(['kcal','p','f','c'].includes(key)){input.type='number';input.min='0';input.step='any';}l.append(input);if(['kcal','p','f','c'].includes(key))macros.append(l);else if(key==='note')details.append(l);else box.append(l);}const p=document.createElement('p');p.textContent=(item.source==='official'?'公式情報':item.source==='label'?'栄養表示由来':'推定値')+(item.estimated?'（推定あり）':'');box.append(macros,p,masterRef);if(typeof item.source_url==='string'&&/^https:\/\/[^\s<>]+$/.test(item.source_url)){const a=document.createElement('a');a.href=item.source_url;a.textContent='参照元';a.target='_blank';a.rel='noopener noreferrer';details.append(a);}box.append(details);$('results').append(box);}$('photoAnalysisStatus').textContent='分析成功（未保存）';$('lastCost').textContent=Number.isFinite(d.cost)?'今回 '+d.cost.toFixed(3)+'円':'';}catch(e){$('photoAnalysisStatus').textContent='分析失敗：'+e.message;if(e.message==='ACCESS_DENIED')reset();}finally{busy=false;controls();}};$('meal').oninput=()=>{if(!pending){dismissSaveConfirmation();analysis=null;$('results').replaceChildren();controls();}};
function foodImageSaveText(image){
  if(!image)return '取得結果を確認できません';
  const labels=[];
  if(image.added)labels.push('公式画像を'+image.added+'件登録');
  if(image.existing)labels.push('登録済みの画像を使用');
  if(image.notFound)labels.push('対象商品の公式画像を確認できませんでした');
  if(image.pending)labels.push('画像取得が未完了');
  return labels.join('、')||'今回の取得対象なし';
}

function renderMealSaveResult(result){
  const photo=result.photoSaved
    ? (result.photoCount>0?result.photoCount+'枚保存しました':'添付なし')
    : '未完了';
  const master=[];
  if(result.pending)master.push('未完了');
  if(result.master?.added>0)master.push(result.master.added+'件を新規登録');
  if(result.master?.skipped>0)master.push(result.master.skipped+'件は登録済み');
  if(result.masterReason==='NO_CONFIRMED_MASTER')master.push('登録対象外（確認済みの栄養情報がないか、分析結果と保存内容が異なります）');
  if(result.master?.invalid>0)master.push(result.master.invalid+'件が登録対象外');
  const rows=[
    ['今回の食事写真',photo],
    ['食品マスタ',master.join('、')||'今回の登録結果は確認できません'],
    ['食品マスタの商品画像',foodImageSaveText(result.imageResult)]
  ];
  const panel=document.createElement('section');
  panel.className='meal-save-result';
  const heading=document.createElement('strong');
  heading.textContent='食事記録を保存しました';
  const list=document.createElement('dl');
  for(const [label,value] of rows){
    const line=document.createElement('div');
    const term=document.createElement('dt');
    term.textContent=label;
    const description=document.createElement('dd');
    description.textContent=value;
    line.append(term,description);
    list.append(line);
  }
  panel.append(heading,list);
  if(result.imageResult?.pending&&!result.pending&&result.photoSaved){
    const retry=document.createElement('button');
    retry.type='button';
    retry.className='photo-action';
    retry.textContent='画像取得を再試行';
    retry.onclick=async()=>{
      retry.disabled=true;
      try{
        const response=await request('retryFoodImages',{recordId:result.recordId});
        if(!response.ok)throw Error('IMAGE_RETRY_FAILED');
        if(panel.isConnected)renderMealSaveResult({...result,imageResult:response.imageResult});
        if(response.imageResult?.added)await refreshPhotoData({loadMaster:true});
      }catch(error){
        retry.textContent='画像取得を再試行';
        retry.disabled=false;
        const message=panel.querySelector('.photo-image-retry-error')||document.createElement('p');
        message.className='photo-image-retry-error';
        message.textContent='画像を取得できませんでした。もう一度お試しください。';
        panel.append(message);
      }
    };
    panel.append(retry);
  }
  $('saveStatus').replaceChildren(panel);
}
function dismissSaveConfirmation(){
  if(!saveConfirmed)return;
  saveConfirmed=false;
  $('saveStatus').replaceChildren();
}

function clearMealDraft(){
  analysis=null;
  pending=null;
  waterPending=null;
  images=[];
  for(const id of ['meal','mealWater','camera','picker'])$(id).value='';
  renderPhotos();
  $('photoStatus').textContent='最大5枚';
  $('photoAnalysisStatus').textContent='';
  $('results').replaceChildren();
  $('saveMeal').textContent='確認して保存する';
  $('saveWater').textContent='水分のみ登録する';
  saveConfirmed=true;
}

$('saveMeal').onclick=async()=>{
  if(busy||!analysis)return;
  if(!token||Date.now()>=expires){
    $('saveStatus').textContent='再認証してください';
    return;
  }
  if(!pending){
    const items=Array.from($('results').querySelectorAll('article'),box=>
      Object.fromEntries(Array.from(box.querySelectorAll('input'),input=>[
        input.dataset.key,input.type==='number'?(input.value===''?null:Number(input.value)):input.value.trim()
      ]))
    );
    const date=$('mealDate').value;
    if(!date||items.some(item=>!item.name||!item.amount||
      !['kcal','p','f','c'].every(key=>Number.isFinite(item[key])&&item[key]>=0))){
      $('saveStatus').textContent='日付・食品名・量・数値を確認してください';
      return;
    }
    const water=readWater();
    if(water===null){
      $('saveStatus').textContent='水分量を確認してください';
      return;
    }
    if(water>0)items[0].water=water;
    if(!confirm('実際の食事記録に保存します。よろしいですか？'))return;
    pending={analysisId:analysis.id,date,mealType:$('mealType').value,items,images:analysis.images,photoNote:$('meal').value.trim()};
  }
  busy=true;
  controls();
  $('saveStatus').textContent='保存中…';
  try{
    const result=await request('saveMeal',pending);
    if(!result.ok)throw Error(result.error||'保存失敗');
    renderMealSaveResult(result);
    if(!result.photoSaved||result.photoPending||result.pending){
      $('saveMeal').textContent='同じ内容で再試行';
      return;
    }
    const loadMaster=!!result.imageResult?.added||
      analysis.items.some(item=>item.master_id&&!foodMasterImagesById.has(item.master_id));
    clearMealDraft();
    await refreshPhotoData({loadMaster});
  }catch(error){
    $('saveStatus').textContent='保存結果未確認：'+error.message+'。同じ内容で再試行してください。';
    $('saveMeal').textContent='同じ内容で再試行';
  }finally{
    busy=false;
    controls();
  }
};

function readWater(){const el=$('mealWater');const v=Number(el.value);return el.validity.valid&&Number.isFinite(v)&&v>=0?v:null;}
for(const id of ['mealDate','mealType'])$(id).addEventListener('change',dismissSaveConfirmation);
$('mealWater').oninput=()=>{
  dismissSaveConfirmation();
  controls();
};
for(const b of document.querySelectorAll('[data-water]'))b.onclick=()=>{
  $('mealWater').value=b.dataset.water;
  dismissSaveConfirmation();
  controls();
};
$('saveWater').onclick=async()=>{if(busy||processing||pending||photoRole!=='owner')return;if(!token||Date.now()>=expires){$('saveStatus').textContent='再認証してください';return;}if(!waterPending){const water=readWater();if(!water||!$('mealDate').value||analysis||images.length||$('meal').value.trim()){ $('saveStatus').textContent='水分量と日付を確認してください。食事と一緒の場合はAI分析後に保存してください。';return;}if(!confirm('水分 '+water+' mL を登録しますか？'))return;waterPending={recordId:crypto.randomUUID(),date:$('mealDate').value,mealType:$('mealType').value,water};}busy=true;controls();$('saveStatus').textContent='水分を保存中…';try{const d=await request('saveWater',waterPending);if(!d.ok)throw Error(d.error||'保存失敗');clearMealDraft();$('saveStatus').textContent='水分登録完了';await refreshPhotoData();}catch(e){$('saveStatus').textContent='保存結果未確認：'+e.message+'。同じ内容で再試行してください。';$('saveWater').textContent='水分登録を再試行';}finally{busy=false;controls();}};
let photoRange=7,photoOffset=0,photoRows=[],photoRole='',photoGeneration=0;
let mealPhotosRange=7,mealPhotosReady=false,mealPhotosError='';
let photoCache=new Map();
let foodMasterImagesById=new Map();

function foodImageId(value){
  const input=String(value??'').trim();
  if(/^[A-Za-z0-9_-]{20,}$/.test(input))return input;
  const match=input.match(/^https:\/\/drive\.google\.com\/file\/d\/([A-Za-z0-9_-]{20,})(?:[/?#]|$)/);
  return match?.[1]||'';
}
function indexFoodMasterImages(rows){
  const images=new Map();
  for(const row of rows){
    const id=foodImageId(row['画像ファイルID']);
    const masterId=String(row['商品ID']??'').trim();
    if(masterId)images.set(masterId,images.has(masterId)&&images.get(masterId)!==id?'':id);
  }
  return images;
}
let favoriteFoods=new Map(),favoriteId='',favoritePending=null;
function favoriteBasis(value){
  const text=String(value??'').normalize('NFKC').trim();
  const matched=text.match(/^(\d+(?:\.\d+)?)\s*(g|kg|mL|L|杯|枚|個|食|本|袋|パック|切れ)(?![A-Za-z])/i);
  if(!matched)return {amount:1,unit:'基準量分'};
  const amount=Number(matched[1]);
  return amount>0&&Number.isFinite(amount)?{amount,unit:matched[2]}:{amount:1,unit:'基準量分'};
}
function loadFavoriteChoices(rows){
  const seen=new Map();
  for(const row of rows){
    const id=String(row['商品ID']??'').trim();
    if(!id)continue;
    if(seen.has(id)){seen.set(id,null);continue;}
    const name=String(row['商品名']??'').trim();
    const basis=String(row['基準量']??'').trim();
    const checked=row['よく使う']===true||String(row['よく使う']).trim().toUpperCase()==='TRUE';
    const columns={kcal:'カロリー(kcal)',p:'たんぱく質P(g)',f:'脂質F(g)',c:'炭水化物C(g)'};
    const values=Object.fromEntries(Object.entries(columns).map(([key,column])=>{
      const value=String(row[column]??'').trim();
      return [key,value===''?NaN:Number(value)];
    }));
    const valid=checked&&name&&basis&&['official','label'].includes(row['情報源'])&&Object.values(values).every(n=>Number.isFinite(n)&&n>=0);
    seen.set(id,valid?{id,name,basis,values,...favoriteBasis(basis)}:null);
  }
  favoriteFoods=new Map([...seen].filter(([,food])=>food));
  if(!favoriteFoods.has(favoriteId)&&!favoritePending)favoriteId='';
  const buttons=[];
  for(const [id,food] of favoriteFoods){
    const button=document.createElement('button');
    button.type='button';
    button.className='favorite-option';
    button.textContent=food.name;
    button.dataset.favoriteId=id;
    button.onclick=()=>{
      favoriteId=id;
      $('favoriteAmount').value=food.amount;
      $('favoriteStatus').textContent='';
      syncFavoriteControls();
    };
    buttons.push(button);
  }
  $('favoriteList').replaceChildren(...buttons);
  $('favoriteEmpty').hidden=buttons.length>0;
  syncFavoriteControls();
}

function favoriteQuantityStep(food){return ['g','ml'].includes(food.unit.toLowerCase())?1:0.5;}

function syncFavoriteControls(){
  const food=favoriteFoods.get(favoriteId);
  const input=$('favoriteAmount');
  const amount=input.valueAsNumber;
  const valid=!!food&&Number.isFinite(amount)&&amount>0;
  const locked=busy||processing||!!pending||!!waterPending||photoRole!=='owner'||!token;
  $('favoriteSelection').hidden=!food&&!favoritePending;
  $('favoriteSave').disabled=locked||(!valid&&!favoritePending);
  $('favoriteSave').textContent=favoritePending&&!busy?'同じ内容で再試行':'この内容で保存';
  input.disabled=locked||!!favoritePending;
  $('favoriteLess').disabled=input.disabled||!valid||amount<=favoriteQuantityStep(food);
  $('favoriteMore').disabled=input.disabled||!valid;
  for(const button of $('favoriteList').children){
    button.disabled=locked||!!favoritePending;
    button.setAttribute('aria-pressed',String(button.dataset.favoriteId===favoriteId));
  }
  if(!food)return;
  $('favoriteUnit').textContent='量（'+food.unit+'）';
  const fmtValue=key=>Number((food.values[key]*amount/food.amount).toFixed(2)).toLocaleString('ja-JP');
  $('favoriteMacros').textContent=valid?fmtValue('kcal')+' kcal　P '+fmtValue('p')+' g / F '+fmtValue('f')+' g / C '+fmtValue('c')+' g':'量を入力してください';
  $('favoriteBasisNote').textContent='食品マスタの基準量 '+food.basis;
}

const favoriteErrors={
  FAVORITE_UNAVAILABLE:'食品マスタのチェックや栄養値が変更されました。再読み込み後に選び直してください。',
  FAVORITE_CHANGED:'食品マスタの基準量か栄養値が変更されました。再読み込み後に選び直してください。',
  INVALID_FAVORITE_AMOUNT:'食品と量を確認してください。',
  INVALID_MEAL_RECORD:'食事日・区分・量を確認してください。',
  ACCESS_DENIED:'再認証してください。'
};
$('favoriteAmount').oninput=()=>{$('favoriteStatus').textContent='';syncFavoriteControls();};
for(const [id,direction] of [['favoriteLess',-1],['favoriteMore',1]]){
  $(id).onclick=()=>{
    const food=favoriteFoods.get(favoriteId);
    const input=$('favoriteAmount');
    const step=favoriteQuantityStep(food);
    input.value=Number((input.valueAsNumber+direction*step).toFixed(4));
    input.oninput();
  };
}
$('favoriteSave').onclick=async()=>{
  if($('favoriteSave').disabled)return;
  if(Date.now()>=expires){$('favoriteStatus').textContent='再認証してください。';return;}
  if(!favoritePending){
    if(!$('mealDate').value){$('favoriteStatus').textContent='食事日を入力してください。';return;}
    const food=favoriteFoods.get(favoriteId);
    favoritePending={recordId:crypto.randomUUID(),masterId:food.id,date:$('mealDate').value,mealType:$('mealType').value,amount:$('favoriteAmount').valueAsNumber,basis:food.basis,values:food.values};
  }
  busy=true;
  controls();
  $('favoriteStatus').textContent='保存中…';
  try{
    const result=await request('saveFavoriteMeal',favoritePending);
    if(!result.ok){
      const message=favoriteErrors[result.error];
      if(!message)throw Error(result.error||'保存結果未確認');
      if(result.error!=='ACCESS_DENIED')favoritePending=null;
      $('favoriteStatus').textContent=message;
      return;
    }
    favoritePending=null;
    $('favoriteStatus').textContent='食事記録に保存しました。';
    await refreshPhotoData();
  }catch(error){
    $('favoriteStatus').textContent='保存結果を確認できませんでした。同じ内容で再試行してください。';
  }finally{
    busy=false;
    controls();
  }
};

async function sheetRead(range){
  const cfg=window.MEAL_CONFIG;
  const activeToken=token;
  const res=await fetch('https://sheets.googleapis.com/v4/spreadsheets/'+encodeURIComponent(cfg.spreadsheetId)+'/values/'+encodeURIComponent(range),{headers:{Authorization:'Bearer '+activeToken}});
  if(res.status===401&&activeToken)expireGoogleConnection(activeToken);
  if(!res.ok)throw Error('シート取得失敗 '+res.status);
  return rowsAsObjects((await res.json()).values||[]);
}
async function refreshPhotoData({loadMaster=false}={}){
  const activeToken=token;
  try{
    const [meals,photos,master]=await Promise.all([
      sheetRead('食事記録!A:L'),
      sheetRead('食事写真!A:G'),
      loadMaster?sheetRead('食品マスタ!A:L').catch(()=>[]):null
    ]);
    if(token!==activeToken)return;
    appData.meals=parseRows(meals,'meal');
    photoRows=photos;
    mealPhotosReady=true;
    mealPhotosError='';
    if(master){foodMasterImagesById=indexFoodMasterImages(master);loadFavoriteChoices(master);}
    $('photoAuthStatus').textContent=photoRole==='owner'?'':'閲覧専用';
    renderMeal();
    renderMealPhotoViewer();
  }catch(e){
    if(token!==activeToken)return;
    $('photoAuthStatus').textContent='データ更新失敗：'+e.message+'。再読み込みしてください。';
    if(!mealPhotosReady){
      mealPhotosError='食事写真を取得できませんでした。再読み込みしてください。';
      renderMealPhotoViewer();
    }
  }
}
window.mealPhotoDisconnect=accessToken=>{
  if(token!==accessToken)return;
  token='';
  expires=0;
  mealPhotosReady=false;
  renderMealPhotoViewer();
  $('openPhotoForm').disabled=true;
  $('photoAuthStatus').textContent='Googleに再接続してください。';
  controls();
};
window.mealPhotoConnect=async(response,expiresAt)=>{
  const activeToken=response.access_token;
  if(token===activeToken&&photoRole)return refreshPhotoData({loadMaster:true});
  token=activeToken;
  expires=expiresAt??Date.now()+Number(response.expires_in||0)*1000;
  photoRole='';
  photoCache=new Map();
  foodMasterImagesById=new Map();
  photoRows=[];
  mealPhotosReady=false;
  mealPhotosError='';
  renderMealPhotoViewer();
  loadFavoriteChoices([]);
  $('openPhotoForm').disabled=true;
  try{
    const d=await request('checkAuth');
    if(token!==activeToken)return;
    if(!d.ok)throw Error('写真機能の権限がありません');
    photoRole=d.role;
    $('accessBadge').textContent=photoRole==='owner'?'OWNER':'READ ONLY';
    $('openPhotoForm').disabled=photoRole!=='owner';
    $('photoAuthStatus').textContent=photoRole==='owner'?'':'閲覧専用';
    if(photoRole==='owner'&&screen==='photo'&&$('photoForm').classList.contains('hidden'))$('openPhotoForm').click();
    await refreshPhotoData({loadMaster:true});
  }catch(e){
    if(token!==activeToken)return;
    $('photoAuthStatus').textContent=e.message;
    mealPhotosError='食事写真を取得できませんでした。再読み込みしてください。';
    renderMealPhotoViewer();
  }
  controls();
};
$('navPhoto').onclick=()=>{setScreen('photo');if($('photoForm').classList.contains('hidden'))$('openPhotoForm').click();};
$('openPhotoForm').onclick=()=>{
  if(photoRole!=='owner')return;
  $('photoForm').classList.remove('hidden');
  if(!analysis&&!pending&&!waterPending)$('mealDate').value=dateOffset(0);
  controls();
};
$('closePhotoForm').onclick=()=>{$('photoForm').classList.add('hidden');controls();};
document.querySelectorAll('[data-photo-range]').forEach(b=>b.onclick=()=>{photoRange=Number(b.dataset.photoRange);photoOffset=0;document.querySelectorAll('[data-photo-range]').forEach(x=>{x.classList.toggle('active',x===b);x.setAttribute('aria-pressed',String(x===b));});renderPhotoGallery();});
const mealPhotosRangeButtons=document.querySelectorAll('[data-meal-photos-range]');
for(const button of mealPhotosRangeButtons){
  button.onclick=()=>{
    const range=Number(button.dataset.mealPhotosRange);
    if(mealPhotosRange===range)return;
    mealPhotosRange=range;
    for(const choice of mealPhotosRangeButtons){
      choice.classList.toggle('active',choice===button);
      choice.setAttribute('aria-pressed',String(choice===button));
    }
    renderMealPhotoViewer();
    window.scrollTo(0,0);
  };
}
$('photoPrev').onclick=()=>{photoOffset-=photoRange;renderPhotoGallery();};$('photoNext').onclick=()=>{photoOffset=Math.min(0,photoOffset+photoRange);renderPhotoGallery();};
$('photoDialogClose').onclick=()=>$('photoDialog').close();
function category(v){return /朝|breakfast/i.test(v)?'朝':/昼|lunch/i.test(v)?'昼':/夜|晩|夕|dinner/i.test(v)?'夜':/間食|おやつ|snack/i.test(v)?'間食':'';}

let observer=null,photoJobs=[],photoActive=0;
function pumpPhotos(){while(photoActive<2&&photoJobs.length){const job=photoJobs.shift();if(job.gen!==photoGeneration||!job.btn.isConnected)continue;photoActive++;loadThumb(job).finally(()=>{photoActive--;pumpPhotos();});}}
function enqueuePhoto(job){if(job.gen!==photoGeneration||job.loading||job.loaded)return;job.loading=true;photoJobs.push(job);pumpPhotos();}
function cachedPhoto(id){
  const cache=photoCache;
  if(cache.has(id))return cache.get(id);
  const loading=request('getMealPhoto',{fileId:id}).then(result=>{
    if(!result.ok||typeof result.image!=='string'||!result.image.startsWith('data:image/jpeg;base64,'))throw Error('取得失敗');
    return result.image;
  }).catch(error=>{
    if(cache.get(id)===loading)cache.delete(id);
    throw error;
  });
  if(cache.size>=12)cache.delete(cache.keys().next().value);
  cache.set(id,loading);
  return loading;
}
async function loadThumb(job){
  const {id,btn,gen}=job;
  try{
    if(!token||Date.now()>=expires)throw Error('再接続');
    const data=await cachedPhoto(id);
    if(gen!==photoGeneration)return;
    const img=document.createElement('img');
    img.src=data;
    img.alt='';
    btn.replaceChildren(img);
    job.loaded=true;
    btn.onclick=job.open;
  }catch(e){
    if(gen===photoGeneration)btn.textContent='再試行';
  }finally{
    job.loading=false;
  }
}
let photoDialogRows=[],photoDialogIndex=0,photoDialogRequest=0;

async function showGalleryPhoto(){
  const sequence=++photoDialogRequest;
  const row=photoDialogRows[photoDialogIndex];
  const container=$('photoLarge');
  $('photoPosition').textContent=(photoDialogIndex+1)+' / '+photoDialogRows.length;
  $('photoDialogPrev').disabled=photoDialogIndex===0;
  $('photoDialogNext').disabled=photoDialogIndex===photoDialogRows.length-1;
  container.textContent='読み込み中…';
  try{
    const data=await cachedPhoto(String(row['写真ファイルID']));
    if(sequence!==photoDialogRequest||!$('photoDialog').open)return;
    const img=document.createElement('img');
    img.src=data;
    img.alt='食事写真';
    container.replaceChildren(img);
  }catch(e){
    if(sequence===photoDialogRequest&&$('photoDialog').open){
      const button=document.createElement('button');
      button.type='button';
      button.className='settings-btn';
      button.textContent='写真を再取得';
      button.onclick=showGalleryPhoto;
      container.replaceChildren(button);
    }
  }
}
$('photoDialogPrev').onclick=()=>{photoDialogIndex--;showGalleryPhoto();};
$('photoDialogNext').onclick=()=>{photoDialogIndex++;showGalleryPhoto();};
$('photoDialog').addEventListener('close',()=>{
  photoDialogRequest++;
  photoDialogRows=[];
  $('photoLarge').replaceChildren();
});

function makeMealPhotoGrid(photos,gen){
  const grid=document.createElement('div');
  grid.className='meal-photo-thumbnails';
  for(const [index,row] of photos.entries()){
    const btn=document.createElement('button');
    btn.type='button';
    btn.className='meal-thumbnail';
    btn.textContent='写真';
    btn.setAttribute('aria-label','写真 '+(index+1)+' / '+photos.length);
    const open=()=>{
      photoDialogRows=photos;
      photoDialogIndex=index;
      $('photoDialogNav').hidden=photos.length===1;
      $('photoDialog').showModal();
      showGalleryPhoto();
    };
    const job={id:String(row['写真ファイルID']),btn,gen,open,loading:false,loaded:false};
    btn.onclick=open;
    btn._photoJob=job;
    grid.append(btn);
  }
  return grid;
}

function makePhotoDayDetails(foods){
  const details=document.createElement('details');
  details.className='photo-day-details';
  const summary=document.createElement('summary');
  summary.innerHTML='<span class="photo-day-details-show">詳細を表示</span><span class="photo-day-details-hide">詳細を閉じる</span><svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m3 6 5 5 5-5"/></svg>';
  const panel=document.createElement('div');
  details.append(summary,panel);
  const populate=()=>{
    if(details.open&&!panel.childElementCount)panel.innerHTML=renderMealDetail(foods);
  };
  details.addEventListener('toggle',populate);
  return details;
}

function makeDailyPfc(daily){
  const bar=document.createElement('div');
  bar.className='trend-pfc';
  bar.setAttribute('aria-hidden','true');
  const fill=document.createElement('div');
  fill.className='trend-pfc-fill';
  fill.style.width=Math.max(0,Math.min(100,daily.kcal/goals.kcal*100))+'%';
  const keys=['p','f','c'];
  const total=keys.reduce((sum,key)=>sum+Math.max(0,daily[key]),0);
  for(const key of keys){
    const band=document.createElement('span');
    band.style.width=(total?Math.max(0,daily[key])/total*100:0)+'%';
    band.style.background='var(--'+key+')';
    fill.append(band);
  }
  bar.append(fill);
  return bar;
}

const mealWeekdays=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
function makeMealHistoryDate(date){
  const label=document.createElement('span');
  label.className='meal-date';
  const weekday=document.createElement('span');
  weekday.className='meal-weekday';
  weekday.lang='en';
  weekday.textContent=mealWeekdays[new Date(date+'T12:00:00').getDay()];
  label.append(displayDate(date,false),' ',weekday);
  return label;
}

function renderPhotoGallery(){
  const root=$('photoGallery');
  root.replaceChildren();
  const endDate=dateOffset(photoOffset);
  const period=photoRange===1?makeMealHistoryDate(endDate):
    displayDate(dateOffset(photoOffset-photoRange+1),false)+'〜'+displayDate(endDate,false);
  $('photoDateLabel').replaceChildren(period);
  $('photoNext').disabled=photoOffset===0;
  if(!appData){root.textContent='Googleに接続してください。';return;}
  for(let i=0;i<photoRange;i++){
    const date=dateOffset(photoOffset-i);
    const day=document.createElement('section');
    day.className='photo-day meal-simple-day';
    const heading=document.createElement('h3');
    const daily=dayAggregate(appData.meals,date);
    const kcal=document.createElement('span');
    kcal.className=daily.recorded?'meal-daily-kcal':'meal-daily-kcal meal-daily-unrecorded';
    kcal.textContent=daily.recorded?fmt(daily.kcal)+' kcal':'未記録';
    const water=document.createElement('span');
    water.className='daily-water';
    water.innerHTML='<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M12 3C9 8 5 12 5 15a7 7 0 0 0 14 0c0-3-4-7-7-12Z"/></svg>';
    water.append((daily.water>0?fmt(daily.water):'—')+' mL');
    heading.append(makeMealHistoryDate(date),kcal);
    const legend=document.createElement('div');
    legend.className='trend-legend';
    const macros=document.createElement('span');
    macros.textContent=daily.recorded?'P '+fmt(daily.p)+'g · F '+fmt(daily.f)+'g · C '+fmt(daily.c)+'g':'P — · F — · C —';
    legend.append(macros,water);

    day.append(heading,makeDailyPfc(daily),legend);
    const foods=appData.meals.filter(row=>row.date===date&&!isWaterOnlyMealRow(row));
    if(foods.length)day.append(makePhotoDayDetails(foods));
    root.append(day);
  }
}

function renderMealPhotoViewer(){
  const gen=++photoGeneration;
  photoJobs=[];
  observer?.disconnect();
  observer=null;
  if(screen!=='mealPhotos')return;
  const root=$('mealPhotoViewer');
  root.replaceChildren();
  if(!token||!mealPhotosReady){
    root.textContent=token?(mealPhotosError||'食事写真を読み込み中…'):'Googleに接続してください。';
    return;
  }

  if(typeof IntersectionObserver==='function'){
    observer=new IntersectionObserver((entries,currentObserver)=>{
      for(const entry of entries){
        if(!entry.isIntersecting)continue;
        currentObserver.unobserve(entry.target);
        enqueuePhoto(entry.target._photoJob);
      }
    });
  }
  const categories=[['朝','朝'],['昼','昼'],['夜','夜'],['間食','おやつ'],['','その他']];
  for(let i=0;i<mealPhotosRange;i++){
    const date=dateOffset(-i);
    const meals=appData.meals.filter(row=>row.date===date&&!isWaterOnlyMealRow(row));
    const photos=photoRows.filter(row=>dateKey(row['日付'])===date&&row['写真ファイルID']);
    if(!meals.length&&!photos.length)continue;
    const day=document.createElement('section');
    day.className='meal-photo-viewer-day';
    const heading=document.createElement('h2');
    heading.className='meal-photo-viewer-date';
    const time=document.createElement('time');
    time.dateTime=date;
    const dayDate=new Date(date+'T12:00:00');
    time.textContent=dayDate.getMonth()+1+'月'+dayDate.getDate()+'日';
    const weekday=document.createElement('small');
    weekday.textContent='（'+'日月火水木金土'[dayDate.getDay()]+'）';
    heading.append(time,weekday);
    const daily=dayAggregate(meals,date);
    if(daily.recorded){
      const calories=document.createElement('span');
      calories.className='meal-photo-viewer-kcal';
      calories.textContent=fmt(daily.kcal)+' kcal';
      heading.append(calories);
    }
    day.append(heading);
    let availableHalfRow=null;
    for(const [key,label] of categories){
      const rows=meals.filter(row=>category(row.mealType)===key);
      const images=photos.filter(row=>category(row['食事区分'])===key)
        .sort((a,b)=>num(a['写真順'])-num(b['写真順']));
      if(!rows.length&&!images.length)continue;

      const slot=document.createElement('section');
      slot.className='meal-photo-viewer-slot';
      const title=document.createElement('h3');
      title.textContent=label;
      slot.append(title);
      if(images.length)slot.append(makeMealPhotoGrid(images,gen));

      const photographedIds=new Set(images.map(row=>String(row['記録ID']??'').trim()));
      // Older photos without a record ID can only be matched to the meal category.
      const names=images.length?rows.filter(row=>{
        if(photographedIds.has(''))return false;
        const recordId=String(row.raw?.['記録ID']??'').trim();
        return !photographedIds.has(recordId);
      }):rows;
      if(names.length){
        const list=document.createElement('ul');
        list.className='meal-photo-fallback';
        for(const row of names){
          const item=document.createElement('li');
          item.textContent=row.name||'名称未入力';
          list.append(item);
        }
        slot.append(list);
      }
      const canShareRow=images.length===1&&!names.length;
      if(canShareRow&&availableHalfRow){
        availableHalfRow.append(slot);
        availableHalfRow=null;
      }else{
        const mealRow=document.createElement('div');
        mealRow.className='meal-photo-viewer-row';
        mealRow.append(slot);
        day.append(mealRow);
        availableHalfRow=canShareRow?mealRow:null;
      }
    }
    root.append(day);
  }
  if(!root.childElementCount)root.textContent='この期間に食事の記録はありません。';
  for(const button of root.querySelectorAll('.meal-thumbnail')){
    if(observer)observer.observe(button);
    else enqueuePhoto(button._photoJob);
  }
}
window.renderMealHistory=renderPhotoGallery;
window.renderMealPhotoViewer=renderMealPhotoViewer;
renderPhotoGallery();
})();
