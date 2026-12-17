'use strict';
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
const DB_NAME='benthic-survey-prototype',STORE='surveys',DRAFT='__draft__';
const basicHeaders=['調査地区','調査回','季節','調査年月日(開始)','調査年月日(終了)','調査時刻(開始)','調査時刻(終了)','水温(℃)','電気伝導度(μS/cm)','天候','天候その他','特記事項','コンクリ護岸','鋼矢板護岸','カゴ工','捨石工','木工','そだ工','その他護岸','コンクリブロック','木工沈床','そだ沈床','その他根固め','抽水植物','浮葉植物','沈水植物','浮遊植物','ヨシ類','その他の草本','ヤナギ低木林','ヤナギ高木林','低木林','広葉樹林','針葉樹林','竹林','根茎','岩盤','崖','石礫地','砂礫地','砂泥地'];
const shoreGroups=[['護岸',['コンクリ護岸','鋼矢板護岸','カゴ工','捨石工','木工','そだ工','その他護岸']],['根固め',['コンクリブロック','木工沈床','そだ沈床','その他根固め']],['植生・草本',['抽水植物','浮葉植物','沈水植物','浮遊植物','ヨシ類','その他の草本']],['植生・木本',['ヤナギ低木林','ヤナギ高木林','低木林','広葉樹林','針葉樹林','竹林','根茎']],['裸地',['岩盤','崖','石礫地','砂礫地','砂泥地']]];
const quantHeaders=['コドラート番号','規格(cm)1','規格(cm)2','規格(回)','水域','河床型','調査箇所','流速(cm/s)','河床材料1','河床材料2','河床材料3','礫の状況1','礫の状況2','礫の状況3','水深(cm)','備考'];
const qualHeaders=['水域','調査対象環境区分','詳細な環境','上記以外の環境','環境の有無','採集の実施','実施しなかった理由','採集面積(㎡)','環境全体の面積(㎡)'];
const master={
 river:['平瀬','早瀬','瀬不明','S型淵','R型淵','M型淵','D型淵','O型淵','その他'],
 freshPlaces:['早瀬','淵','湧水','ワンド・たまり・湛水域','その他(植生あり)','その他(植生なし)','その他'],
 brackishPlaces:['干潟','その他'],
 substrate:['不明','泥','砂','細礫','中礫','粗礫','小石','中石','大石','岩盤','砂礫','礫','その他'],
 mudflatSubstrate:['不明','泥','砂','砂礫','礫','その他'],
 stones:['不明','浮き石','沈み石','その他'],
 freshEnv:['早瀬','淵','湧水','ワンド・たまり・湛水域','その他(植生あり)','その他(植生なし)','その他'],
 brackishEnv:['干潟','その他'],
 freshDetail:['a.流速が速くて川底が石礫','b.流速が速くて落葉がたまっている','c.流速が遅くて川底が石礫','d.流速が遅くて川底が砂','e.ほとんど流速なく水中に落葉たまっている','f.水深が深い箇所','g.大きな石の下','h.河岸付近で水深が浅く川底が砂礫','i.沈水植物の群落内','j.植物などが水に浸かっている','k.ヨシ帯等の抽水植物内','l.蘚苔類のマット(モスマット)','m.倒木、木の根等が水に浸かっている','n.岩盤、コンクリートブロック','o.抽水植物や水際の植物のない河岸部','p.飛沫帯','q.湧水','r.ワンド、細流','s.池、水たまり','t.河川横断工作物による湛水区間','その他（上記以外の環境）'],
 brackishDetail:['a.干潟の砂、泥','b.潮だまり','c.転石','d.ヨシ原','e.海藻(草)類','f.大きなごみ周辺','g.細かいごみ周辺','h.杭、消波ブロック','i.淡水の流入する箇所','j.水深の深い箇所','その他（上記以外の環境）']
};
const uid=()=>crypto.randomUUID?crypto.randomUUID():String(Date.now())+Math.random();
function newDistrict(name=''){return {id:uid(),name,basic:{'調査地区':name},shore:{},shoreCounts:{},surveyPhotos:[],quant:[],qual:[]}}
function newSurvey(){return {id:uid(),name:'',districts:[newDistrict('調査地区1')],selectedDistrictId:null,updatedAt:Date.now()}}
let current=newSurvey(),db,saveTimer;
function district(){return current.districts.find(d=>d.id===current.selectedDistrictId)||current.districts[0]}
function normalize(x){
 if(!x.districts){const d=newDistrict(x.basic?.['調査地区']||'調査地区1');d.basic=x.basic||{};d.shore=x.shore||{};d.surveyPhotos=x.surveyPhotos||[];d.quant=x.quant||[];d.qual=x.qual||[];x.districts=[d];x.selectedDistrictId=d.id}
 x.districts.forEach((d,i)=>{d.id ||=uid();d.name ||=d.basic?.['調査地区']||`調査地区${i+1}`;d.basic ||= {};d.shore ||= {};d.shoreCounts ||= {};d.surveyPhotos ||= [];d.quant ||= [];d.qual ||= []});
 if(!x.districts.length)x.districts=[newDistrict('調査地区1')];
 if(!x.selectedDistrictId||!x.districts.some(d=>d.id===x.selectedDistrictId))x.selectedDistrictId=x.districts[0].id;
 return x;
}
function openDB(){return new Promise((res,rej)=>{const r=indexedDB.open(DB_NAME,1);r.onupgradeneeded=()=>r.result.createObjectStore(STORE,{keyPath:'id'});r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)})}
function dbPut(o){return new Promise((res,rej)=>{const tx=db.transaction(STORE,'readwrite');tx.objectStore(STORE).put(o);tx.oncomplete=()=>res();tx.onerror=()=>rej(tx.error)})}
function dbAll(){return new Promise((res,rej)=>{const r=db.transaction(STORE).objectStore(STORE).getAll();r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)})}
function dbDel(id){return new Promise((res,rej)=>{const tx=db.transaction(STORE,'readwrite');tx.objectStore(STORE).delete(id);tx.oncomplete=()=>res();tx.onerror=()=>rej(tx.error)})}
function schedule(){clearTimeout(saveTimer);$('#saveState').textContent='保存中…';saveTimer=setTimeout(async()=>{current.updatedAt=Date.now();await dbPut({...current,id:DRAFT});$('#saveState').textContent='自動保存済';},300)}
function esc(s){return String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
function opts(a,v=''){return `<option value=""></option>${a.map(x=>`<option value="${esc(x)}" ${x===v?'selected':''}>${esc(x)}</option>`).join('')}`}
function renderDistrictSelect(){const sel=$('#districtSelect');sel.innerHTML=current.districts.map((d,i)=>`<option value="${d.id}" ${d.id===current.selectedDistrictId?'selected':''}>${esc(d.name||`調査地区${i+1}`)}</option>`).join('');$('#districtCaption').textContent=`選択中：${district().name}`}
function renderShore(){const d=district();$('#shoreFields').innerHTML=shoreGroups.map(([title,items])=>`<div class="shore-group"><h4>${title}</h4><div class="shore-inputs">${items.map(key=>`<label>${esc(key)}<input type="text" inputmode="decimal" data-shore="${esc(key)}" value="${esc(d.shore[key]??'')}" placeholder="10刻み・＋"></label>`).join('')}</div></div>`).join('')}
function photoHTML(list,kind,idx){return list.length?list.map((p,i)=>`<div class="photo"><img src="${p.data}" alt="${esc(p.name)}"><button type="button" data-remove-photo="${kind}" data-index="${i}" ${idx!==undefined?`data-record="${idx}"`:''}>×</button><small>${p.lat!=null?`GPS ${Number(p.lat).toFixed(5)}, ${Number(p.lon).toFixed(5)}`:'位置情報なし'}</small></div>`).join(''):'<div class="empty">写真はまだありません</div>'}
function hydrate(){const d=district();renderDistrictSelect();$('#surveyName').value=current.name||'';$$('[data-basic]').forEach(e=>e.value=d.basic[e.dataset.basic]??'');renderShore();renderSurveyPhotos();renderRecords()}
function renderSurveyPhotos(){$('#surveyPhotoList').innerHTML=photoHTML(district().surveyPhotos,'survey')}
function labelField(key,type,r,kind,i){return `<label>${key}<input type="${type}" ${type==='number'?'step="any"':''} value="${esc(r[key]??'')}" data-record-field="${kind}|${i}|${key}"></label>`}
function selectField(key,list,r,kind,i){return `<label>${key}<select data-record-field="${kind}|${i}|${key}">${opts(list,r[key]||'')}</select></label>`}
function recordPhotoBlock(kind,i,r){return `<div class="row wrap between"><strong>この記録の写真</strong><label class="file-button">写真を追加<input type="file" accept="image/*" capture="environment" multiple hidden data-record-photo="${kind}" data-index="${i}"></label></div><div class="photo-grid">${photoHTML(r.photos||[],kind,i)}</div>`}
function renderQuant(){const d=district();$('#quantList').innerHTML=d.quant.length?d.quant.map((r,i)=>`<article class="record-card"><div class="record-title"><strong>定量採集 ${i+1}（コドラート ${esc(r['コドラート番号']||'未設定')}）</strong><button data-delete-record="quant" data-index="${i}">削除</button></div><div class="form-grid">
${labelField('コドラート番号','number',r,'quant',i)}${labelField('規格(cm)1','number',r,'quant',i)}${labelField('規格(cm)2','number',r,'quant',i)}${labelField('規格(回)','number',r,'quant',i)}
${selectField('水域',['淡水域','汽水域'],r,'quant',i)}${selectField('河床型',master.river,r,'quant',i)}${selectField('調査箇所',r['水域']==='汽水域'?master.brackishPlaces:master.freshPlaces,r,'quant',i)}${labelField('流速(cm/s)','number',r,'quant',i)}
<div class="wide material-stack"><strong>河床材料</strong>${[1,2,3].map(n=>`<label>河床材料${n}<select data-record-field="quant|${i}|河床材料${n}">${opts((r['水域']==='汽水域'&&r['調査箇所']==='干潟')?master.mudflatSubstrate:master.substrate,r['河床材料'+n]||'')}</select></label>`).join('')}</div>
${[1,2,3].map(n=>selectField('礫の状況'+n,master.stones,r,'quant',i)).join('')}${labelField('水深(cm)','number',r,'quant',i)}<label class="wide">備考<textarea data-record-field="quant|${i}|備考" rows="2">${esc(r['備考']||'')}</textarea></label>
</div>${recordPhotoBlock('quant',i,r)}</article>`).join(''):'<div class="empty">定量採集の記録はありません。</div>'}
function renderQual(){const d=district();$('#qualList').innerHTML=d.qual.length?d.qual.map((r,i)=>`<article class="record-card"><div class="record-title"><strong>定性採集 ${i+1}（${esc(r['調査対象環境区分']||'環境未選択')}）</strong><button data-delete-record="qual" data-index="${i}">削除</button></div><div class="form-grid">
${selectField('水域',['淡水域','汽水域'],r,'qual',i)}${selectField('調査対象環境区分',r['水域']==='汽水域'?master.brackishEnv:master.freshEnv,r,'qual',i)}${selectField('詳細な環境',r['水域']==='汽水域'?master.brackishDetail:master.freshDetail,r,'qual',i)}${labelField('上記以外の環境','text',r,'qual',i)}${selectField('環境の有無',['〇','×'],r,'qual',i)}${selectField('採集の実施',['〇','×'],r,'qual',i)}${labelField('実施しなかった理由','text',r,'qual',i)}${labelField('採集面積(㎡)','number',r,'qual',i)}${labelField('環境全体の面積(㎡)','number',r,'qual',i)}
</div>${recordPhotoBlock('qual',i,r)}</article>`).join(''):'<div class="empty">定性採集の記録はありません。</div>'}
function renderRecords(){renderQuant();renderQual()}
function renderPhotos(){renderSurveyPhotos();renderRecords()}
function setTab(n){$$('.tab').forEach(b=>b.classList.toggle('active',b.dataset.tab===n));$$('.panel').forEach(p=>p.classList.toggle('active',p.id===n))}
function setSub(n){$$('.subtab').forEach(b=>b.classList.toggle('active',b.dataset.subtab===n));$$('.subpanel').forEach(p=>p.classList.toggle('active',p.id===n))}
function cell(v){return '"'+String(v??'').replace(/"/g,'""')+'"'}
function csv(name,headers,rows){const content='\ufeff'+[headers,...rows].map(r=>r.map(cell).join(',')).join('\r\n');const a=document.createElement('a');const u=URL.createObjectURL(new Blob([content],{type:'text/csv;charset=utf-8'}));a.href=u;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),1000)}
function exportBasic(){const rows=[];for(const d of current.districts){rows.push(basicHeaders.map(k=>k in (d.basic||{})?d.basic[k]:(d.shore?.[k]??'')))}csv('調査基本情報_全地区.csv',basicHeaders,rows)}
function exportRecords(kind,headers){const rows=[];for(const d of current.districts)for(const r of d[kind])rows.push([d.name,...headers.map(k=>r[k]??'')]);csv(kind==='quant'?'調査環境詳細_定量採集_全地区.csv':'調査環境詳細_定性採集_全地区.csv',['調査地区',...headers],rows)}
function gps(){return new Promise((resolve,reject)=>{if(!navigator.geolocation)return reject(Error('この環境では位置情報を利用できません'));navigator.geolocation.getCurrentPosition(p=>resolve({lat:p.coords.latitude,lon:p.coords.longitude,accuracy:p.coords.accuracy,recordedAt:new Date().toISOString()}),e=>reject(e),{enableHighAccuracy:true,timeout:12000,maximumAge:0})})}
async function stampPhotos(list){try{const pos=await gps();list.forEach(p=>Object.assign(p,pos));schedule();renderPhotos();alert('写真に現在地を記録しました。')}catch(e){alert('位置情報を取得できませんでした。位置情報の利用を許可しているか確認してください。')}}
function readData(file){return new Promise((res,rej)=>{const r=new FileReader();r.onload=()=>res(r.result);r.onerror=rej;r.readAsDataURL(file)})}
async function compress(file){const data=await readData(file);return new Promise(resolve=>{const im=new Image();im.onload=()=>{const s=Math.min(1,1600/Math.max(im.width,im.height));const c=document.createElement('canvas');c.width=Math.round(im.width*s);c.height=Math.round(im.height*s);c.getContext('2d').drawImage(im,0,0,c.width,c.height);resolve({name:file.name,data:c.toDataURL('image/jpeg',.82),lat:null,lon:null})};im.onerror=()=>resolve({name:file.name,data,lat:null,lon:null});im.src=data})}
async function addPhotos(files,list){let pos=null;try{pos=await gps()}catch{}for(const f of files)if(f.type.startsWith('image/')){const p=await compress(f);if(pos)Object.assign(p,pos);list.push(p)}schedule();renderPhotos()}
function renderSaved(){dbAll().then(items=>{const html=items.filter(x=>x.id!==DRAFT).sort((a,b)=>(b.updatedAt||0)-(a.updatedAt||0)).map(x=>`<div class="saved-item"><div><strong>${esc(x.name||'名称未設定の調査')}</strong><small>${x.districts?.length||1}地区 · ${new Date(x.updatedAt||Date.now()).toLocaleString('ja-JP')}</small></div><div class="saved-actions"><button data-load="${x.id}">開く</button><button data-delete-survey="${x.id}">削除</button></div></div>`).join('')||'<div class="empty">保存済みの調査はありません。</div>';$('#savedList').innerHTML=html;$('#savedList2').innerHTML=html})}
document.addEventListener('click',async e=>{
 const b=e.target.closest('button');if(!b)return;
 if(b.dataset.tab){setTab(b.dataset.tab);return}if(b.dataset.subtab){setSub(b.dataset.subtab);return}
 if(b.id==='addDistrict'){const name=prompt('追加する調査地区名');if(name===null)return;const d=newDistrict(name.trim()||`調査地区${current.districts.length+1}`);current.districts.push(d);current.selectedDistrictId=d.id;hydrate();schedule();return}
 if(b.id==='renameDistrict'){const d=district(),name=prompt('調査地区名',d.name);if(name===null)return;d.name=name.trim()||d.name;d.basic['調査地区']=d.name;hydrate();schedule();return}
 if(b.id==='deleteDistrict'){if(current.districts.length===1){alert('調査地区は最低1つ必要です。');return}if(!confirm(`「${district().name}」を削除しますか？この地区の入力内容・写真も削除されます。`))return;current.districts=current.districts.filter(d=>d.id!==current.selectedDistrictId);current.selectedDistrictId=current.districts[0].id;hydrate();schedule();return}
 if(b.dataset.addShore){const d=district(),g=b.dataset.addShore;d.shoreCounts[g]=Math.max(10,+(d.shoreCounts[g]||10))+1;renderShore();schedule();return}
 if(b.dataset.time){const now=new Date(),v=`${String(now.getHours()).padStart(2,'0')}:${String(now.getMinutes()).padStart(2,'0')}`;const el=$(`[data-basic="${b.dataset.time}"]`);el.value=v;district().basic[b.dataset.time]=v;schedule();return}
 if(b.id==='gpsSurvey'){await stampPhotos(district().surveyPhotos);return}
 if(b.id==='addQuant'){district().quant.push({'コドラート番号':String(district().quant.length+1),photos:[]});renderQuant();schedule();return}
 if(b.id==='addQual'){district().qual.push({photos:[]});renderQual();schedule();return}
 if(b.id==='saveSurvey'){current.name=$('#surveyName').value.trim()||'名称未設定の調査';current.updatedAt=Date.now();await dbPut(current);$('#saveState').textContent='保存済';renderSaved();return}
 if(b.id==='newSurvey'){if(!confirm('新しい調査を開始しますか？現在の入力内容は下書きとして保存されます。'))return;await dbPut({...current,id:DRAFT});current=newSurvey();current.selectedDistrictId=current.districts[0].id;hydrate();setTab('basic');schedule();return}
 if(b.id==='exportBasic'){exportBasic();return}if(b.id==='exportQuant'){exportRecords('quant',quantHeaders);return}if(b.id==='exportQual'){exportRecords('qual',qualHeaders);return}
 if(b.id==='backup'){const all=await dbAll();const blob=new Blob([JSON.stringify({format:'benthic-survey-backup-v2',surveys:all},null,2)],{type:'application/json'});const a=document.createElement('a'),u=URL.createObjectURL(blob);a.href=u;a.download='底生生物調査バックアップ.json';a.click();setTimeout(()=>URL.revokeObjectURL(u),1000);return}
 if(b.dataset.deleteRecord){const d=district(),k=b.dataset.deleteRecord,i=+b.dataset.index;if(!confirm('この記録を削除しますか？'))return;d[k].splice(i,1);renderRecords();schedule();return}
 if(b.dataset.removePhoto){const d=district(),k=b.dataset.removePhoto,i=+b.dataset.index;if(k==='survey')d.surveyPhotos.splice(i,1);else d[k][+b.dataset.record].photos.splice(i,1);renderPhotos();schedule();return}
 if(b.dataset.load){const all=await dbAll(),found=all.find(x=>x.id===b.dataset.load);if(found){current=normalize(found);hydrate();setTab('basic');$('#saveState').textContent='保存済データ'}return}
 if(b.dataset.deleteSurvey){if(!confirm('保存済み調査を削除しますか？'))return;await dbDel(b.dataset.deleteSurvey);renderSaved();return}
});
document.addEventListener('change',async e=>{
 const el=e.target;
 if(el.id==='districtSelect'){current.selectedDistrictId=el.value;hydrate();schedule();return}
 if(el.dataset.basic){district().basic[el.dataset.basic]=el.value;schedule();return}
 if(el.id==='surveyName'){current.name=el.value;schedule();return}
 if(el.dataset.recordField){const [kind,idx,key]=el.dataset.recordField.split('|');district()[kind][+idx][key]=el.value;if((kind==='quant'&&(key==='水域'||key==='調査箇所'))||(kind==='qual'&&(key==='水域'||key==='調査対象環境区分')))renderRecords();schedule();return}
 if(el.dataset.shore){district().shore[el.dataset.shore]=el.value;schedule();return}
 if(el.id==='surveyPhotos'){await addPhotos(el.files,district().surveyPhotos);el.value='';return}
 if(el.dataset.recordPhoto){const kind=el.dataset.recordPhoto,idx=+el.dataset.index;await addPhotos(el.files,district()[kind][idx].photos);el.value='';return}
 if(el.id==='restore'&&el.files[0]){try{const data=JSON.parse(await el.files[0].text());if(!['benthic-survey-backup-v1','benthic-survey-backup-v2'].includes(data.format)||!Array.isArray(data.surveys))throw Error('形式が違います');if(!confirm('現在の保存データをバックアップ内容で置き換えます。よろしいですか？'))return;const tx=db.transaction(STORE,'readwrite');tx.objectStore(STORE).clear();data.surveys.forEach(x=>{if(x.id!==DRAFT)tx.objectStore(STORE).put(normalize(x));else tx.objectStore(STORE).put(x)});tx.oncomplete=()=>{alert('復元しました。画面を再読み込みします。');location.reload()}}catch(err){alert('復元できませんでした：'+err.message)}el.value=''}
});
document.addEventListener('input',e=>{const el=e.target;if(el.dataset.basic){district().basic[el.dataset.basic]=el.value;schedule()}else if(el.dataset.shore){district().shore[el.dataset.shore]=el.value;schedule()}else if(el.dataset.recordField){const [kind,idx,key]=el.dataset.recordField.split('|');district()[kind][+idx][key]=el.value;schedule()}else if(el.id==='surveyName'){current.name=el.value;schedule()}});
(async()=>{try{db=await openDB();const all=await dbAll(),draft=all.find(x=>x.id===DRAFT);if(draft)current=normalize(draft);else current.selectedDistrictId=current.districts[0].id;hydrate();renderSaved()}catch(e){alert('端末内保存を初期化できませんでした。IndexedDBを確認してください。');console.error(e)}})();
if('serviceWorker'in navigator&&location.protocol!=='file:')addEventListener('load',()=>navigator.serviceWorker.register('./sw.js').catch(console.warn));