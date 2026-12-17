'use strict';
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
const DB_NAME='benthic-survey-prototype-v2',STORE='surveys',DRAFT='__draft__';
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
function newSurvey(){return {id:'',name:'',districts:[newDistrict('調査地区1')],selectedDistrictId:null,updatedAt:Date.now()}}
let current=newSurvey(),db,saveTimer,saveTimerId=null,saveInFlight=Promise.resolve();
const deletedSurveyIds=new Set();let savedRenderVersion=0;
function district(){return current.districts.find(d=>d.id===current.selectedDistrictId)||current.districts[0]}
function normalize(x){
 if(!x.districts){const d=newDistrict(x.basic?.['調査地区']||'調査地区1');d.basic=x.basic||{};d.shore=x.shore||{};d.surveyPhotos=x.surveyPhotos||[];d.quant=x.quant||[];d.qual=x.qual||[];x.districts=[d];x.selectedDistrictId=d.id}
 x.districts.forEach((d,i)=>{d.id ||=uid();d.name ||=d.basic?.['調査地区']||`調査地区${i+1}`;d.basic ||= {};d.shore ||= {};d.shoreCounts ||= {};d.surveyPhotos ||= [];d.quant ||= [];d.qual ||= []});
 if(!x.districts.length)x.districts=[newDistrict('調査地区1')];
 if(!x.selectedDistrictId||!x.districts.some(d=>d.id===x.selectedDistrictId))x.selectedDistrictId=x.districts[0].id;
 return x;
}
function openDB(){return new Promise((res,rej)=>{const r=indexedDB.open(DB_NAME,1);r.onupgradeneeded=()=>r.result.createObjectStore(STORE,{keyPath:'id'});r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)})}
function localDay(){const d=new Date();return String(d.getFullYear())+String(d.getMonth()+1).padStart(2,'0')+String(d.getDate()).padStart(2,'0')}
function createSurvey(){return new Promise((resolve,reject)=>{const tx=db.transaction(STORE,'readwrite'),store=tx.objectStore(STORE),req=store.getAll();let survey;req.onsuccess=()=>{const day=localDay(),prefix=day+'-';let n=Number(req.result.find(x=>x.id==='__sequence__')?.days?.[day]||0);for(const x of req.result)if(String(x.id).startsWith(prefix))n=Math.max(n,Number(String(x.id).slice(prefix.length))||0);if(n>=9999){tx.abort();return}survey=newSurvey();survey.id=prefix+String(n+1).padStart(4,'0');survey.selectedDistrictId=survey.districts[0].id;const meta=req.result.find(x=>x.id==='__sequence__')||{id:'__sequence__',days:{}};meta.days[day]=n+1;store.put(meta);store.put(survey)};tx.oncomplete=()=>resolve(survey);tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error||Error('調査番号を発行できません'))})}
function dbPut(o){return new Promise((res,rej)=>{const tx=db.transaction(STORE,'readwrite');tx.objectStore(STORE).put(o);tx.oncomplete=()=>res();tx.onerror=()=>rej(tx.error);tx.onabort=()=>rej(tx.error||Error('保存が中断されました'))})}
function dbAll(){return new Promise((res,rej)=>{const r=db.transaction(STORE).objectStore(STORE).getAll();r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)})}
function dbDel(id){return new Promise((res,rej)=>{const tx=db.transaction(STORE,'readwrite');tx.objectStore(STORE).delete(id);tx.oncomplete=()=>res();tx.onerror=()=>rej(tx.error)})}
function queueSave(snapshot){const id=snapshot.id;if(!id||deletedSurveyIds.has(id))return Promise.resolve();saveInFlight=saveInFlight.catch(()=>{}).then(()=>{if(deletedSurveyIds.has(id))return;return dbPut(snapshot)});return saveInFlight}
function schedule(){clearTimeout(saveTimer);const snapshot=JSON.parse(JSON.stringify(current));saveTimerId=snapshot.id;$('#saveState').textContent='保存中…';saveTimer=setTimeout(async()=>{saveTimer=null;saveTimerId=null;try{if(deletedSurveyIds.has(snapshot.id))return;snapshot.updatedAt=Date.now();await queueSave(snapshot);if(current.id===snapshot.id)$('#saveState').textContent='自動保存済';renderSaved()}catch(e){if(current.id===snapshot.id)$('#saveState').textContent='保存エラー';console.error(e)}},300)}
async function flushSave(){clearTimeout(saveTimer);saveTimer=null;saveTimerId=null;const snapshot=JSON.parse(JSON.stringify(current));snapshot.updatedAt=Date.now();await queueSave(snapshot);if(current.id===snapshot.id)$('#saveState').textContent='自動保存済';renderSaved()}

function esc(s){return String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
function opts(a,v=''){return `<option value=""></option>${a.map(x=>`<option value="${esc(x)}" ${x===v?'selected':''}>${esc(x)}</option>`).join('')}`}
function renderDistrictSelect(){const sel=$('#districtSelect');sel.innerHTML=current.districts.map((d,i)=>`<option value="${d.id}" ${d.id===current.selectedDistrictId?'selected':''}>${esc(d.name||`調査地区${i+1}`)}</option>`).join('');$('#districtCaption').textContent=`選択中：${district().name}`}
function renderShore(){const d=district(),allowed=['10','20','30','40','50','60','70','80','90','100','+'];$('#shoreFields').innerHTML=shoreGroups.map(([title,items])=>`<div class="shore-group"><h4>${title}</h4><div class="shore-inputs">${items.map(key=>{const v=String(d.shore[key]??'');return `<label>${esc(key)}<select data-shore="${esc(key)}"><option value=""></option>${allowed.map(x=>`<option value="${x}" ${v===x?'selected':''}>${x}</option>`).join('')}${v&&!allowed.includes(v)?`<option value="${esc(v)}" selected>${esc(v)}（既存値）</option>`:''}</select></label>`}).join('')}</div></div>`).join('')}
function photoHTML(list,kind,idx){return list.length?list.map((p,i)=>`<div class="photo"><img src="${p.data}" alt="${esc(p.name)}"><button type="button" data-remove-photo="${kind}" data-index="${i}" ${idx!==undefined?`data-record="${idx}"`:''}>×</button><small>${p.lat!=null?`GPS ${Number(p.lat).toFixed(5)}, ${Number(p.lon).toFixed(5)}`:'位置情報なし'}</small></div>`).join(''):'<div class="empty">写真はまだありません</div>'}
function hydrate(){const d=district();renderDistrictSelect();$('#surveyName').value=current.name||'';$$('[data-basic]').forEach(e=>e.value=d.basic[e.dataset.basic]??'');renderShore();renderSurveyPhotos();renderRecords()}
function renderSurveyPhotos(){$('#surveyPhotoList').innerHTML=photoHTML(district().surveyPhotos,'survey')}
function labelField(key,type,r,kind,i){return `<label>${key}<input type="${type}" ${type==='number'?'step="any"':''} value="${esc(r[key]??'')}" data-record-field="${kind}|${i}|${key}"></label>`}
function selectField(key,list,r,kind,i){return `<label>${key}<select data-record-field="${kind}|${i}|${key}">${opts(list,r[key]||'')}</select></label>`}
function recordPhotoBlock(kind,i,r){return `<div class="row wrap between"><strong>この記録の写真</strong><div class="row wrap"><label class="file-button">写真を追加<input type="file" accept="image/*" capture="environment" multiple hidden data-record-photo="${kind}" data-index="${i}"></label><button type="button" class="secondary" data-gps-record="${kind}" data-index="${i}">この記録の写真に現在地を記録</button></div></div><div class="photo-grid">${photoHTML(r.photos||[],kind,i)}</div>`}
function renderQuant(){const d=district();$('#quantList').innerHTML=d.quant.length?d.quant.map((r,i)=>`<div class="record-wrap"><div class="record-title"><button data-delete-record="quant" data-index="${i}">削除</button></div><details class="record-card" open><summary><strong>定量採集 ${i+1}（コドラート ${esc(r['コドラート番号']||'未設定')}）</strong></summary><div class="form-grid">
${labelField('コドラート番号','number',r,'quant',i)}${labelField('規格(cm)1','number',r,'quant',i)}${labelField('規格(cm)2','number',r,'quant',i)}${labelField('規格(回)','number',r,'quant',i)}
${selectField('水域',['淡水域','汽水域'],r,'quant',i)}${selectField('河床型',master.river,r,'quant',i)}${selectField('調査箇所',r['水域']==='汽水域'?master.brackishPlaces:master.freshPlaces,r,'quant',i)}${labelField('流速(cm/s)','number',r,'quant',i)}
<div class="wide sample-pair"><div class="sample-group material-group"><strong>河床材料</strong>${[1,2,3].map(n=>`<label>河床材料${n}<select data-record-field="quant|${i}|河床材料${n}">${opts((r['水域']==='汽水域'&&r['調査箇所']==='干潟')?master.mudflatSubstrate:master.substrate,r['河床材料'+n]||'')}</select></label>`).join('')}</div><div class="sample-group gravel-group"><strong>礫の状況</strong>${[1,2,3].map(n=>`<label>礫の状況${n}<select data-record-field="quant|${i}|礫の状況${n}">${opts(master.stones,r['礫の状況'+n]||'')}</select></label>`).join('')}</div></div>${labelField('水深(cm)','number',r,'quant',i)}<label class="wide">備考<textarea data-record-field="quant|${i}|備考" rows="2">${esc(r['備考']||'')}</textarea></label>
</div>${recordPhotoBlock('quant',i,r)}</details></div>`).join(''):'<div class="empty">定量採集の記録はありません。</div>'}
function renderQual(){const d=district();$('#qualList').innerHTML=d.qual.length?d.qual.map((r,i)=>`<div class="record-wrap"><div class="record-title"><button data-delete-record="qual" data-index="${i}">削除</button></div><details class="record-card" open><summary><strong>定性採集 ${i+1}（${esc(r['調査対象環境区分']||'環境未選択')}）</strong></summary><div class="form-grid">
${selectField('水域',['淡水域','汽水域'],r,'qual',i)}${selectField('調査対象環境区分',r['水域']==='汽水域'?master.brackishEnv:master.freshEnv,r,'qual',i)}${selectField('詳細な環境',r['水域']==='汽水域'?master.brackishDetail:master.freshDetail,r,'qual',i)}${labelField('上記以外の環境','text',r,'qual',i)}${selectField('環境の有無',['〇','×'],r,'qual',i)}${selectField('採集の実施',['〇','×'],r,'qual',i)}${labelField('実施しなかった理由','text',r,'qual',i)}${labelField('採集面積(㎡)','number',r,'qual',i)}${labelField('環境全体の面積(㎡)','number',r,'qual',i)}
</div>${recordPhotoBlock('qual',i,r)}</details></div>`).join(''):'<div class="empty">定性採集の記録はありません。</div>'}
function renderRecords(){renderQuant();renderQual()}
function renderPhotos(){renderSurveyPhotos();renderRecords()}
function setTab(n){$$('.tab').forEach(b=>b.classList.toggle('active',b.dataset.tab===n));$$('.panel').forEach(p=>p.classList.toggle('active',p.id===n))}
function setSub(n){$$('.subtab').forEach(b=>b.classList.toggle('active',b.dataset.subtab===n));$$('.subpanel').forEach(p=>p.classList.toggle('active',p.id===n))}
function cell(v){return '"'+String(v??'').replace(/"/g,'""')+'"'}
function csv(name,headers,rows){const content='\ufeff'+[headers,...rows].map(r=>r.map(cell).join(',')).join('\r\n');const a=document.createElement('a');const u=URL.createObjectURL(new Blob([content],{type:'text/csv;charset=utf-8'}));a.href=u;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),1000)}
function exportBasic(){const keys=basicHeaders.filter(k=>k!=='調査地区');const rows=current.districts.map(d=>[current.name||'名称未設定の調査',dateForDistrict(d),d.name,...keys.map(k=>k in (d.basic||{})?d.basic[k]:(d.shore?.[k]??''))]);csv('調査基本情報_全地区.csv',['調査名','調査日','調査地区',...keys],rows)}
function exportEnvironment(){const headers=[...new Set([...quantHeaders,...qualHeaders])];const rows=[];for(const d of current.districts){for(const r of d.quant||[])rows.push([current.name||'名称未設定の調査',dateForDistrict(d),d.name,...headers.map(k=>r[k]??'')]);for(const r of d.qual||[])rows.push([current.name||'名称未設定の調査',dateForDistrict(d),d.name,...headers.map(k=>r[k]??'')]);}csv('調査環境詳細_全地区.csv',['調査名','調査日','調査地区',...headers],rows)}
function zipCrc32(bytes){let c=0xffffffff;for(const b of bytes){c^=b;for(let k=0;k<8;k++)c=(c>>>1)^((c&1)?0xedb88320:0)}return(c^0xffffffff)>>>0}
function zipDosDate(date){const y=Math.max(1980,date.getFullYear());return{time:(date.getHours()<<11)|(date.getMinutes()<<5)|Math.floor(date.getSeconds()/2),date:((y-1980)<<9)|((date.getMonth()+1)<<5)|date.getDate()}}
function makeZip(files){const enc=new TextEncoder(),locals=[],centrals=[];let offset=0;for(const file of files){const name=enc.encode(file.name),data=file.bytes,crc=zipCrc32(data),dt=zipDosDate(new Date()),lh=new Uint8Array(30+name.length),lv=new DataView(lh.buffer);lv.setUint32(0,0x04034b50,true);lv.setUint16(4,20,true);lv.setUint16(6,0x0800,true);lv.setUint16(8,0,true);lv.setUint16(10,dt.time,true);lv.setUint16(12,dt.date,true);lv.setUint32(14,crc,true);lv.setUint32(18,data.length,true);lv.setUint32(22,data.length,true);lv.setUint16(26,name.length,true);lv.setUint16(28,0,true);lh.set(name,30);locals.push(lh,data);const ch=new Uint8Array(46+name.length),cv=new DataView(ch.buffer);cv.setUint32(0,0x02014b50,true);cv.setUint16(4,20,true);cv.setUint16(6,20,true);cv.setUint16(8,0x0800,true);cv.setUint16(10,0,true);cv.setUint16(12,dt.time,true);cv.setUint16(14,dt.date,true);cv.setUint32(16,crc,true);cv.setUint32(20,data.length,true);cv.setUint32(24,data.length,true);cv.setUint16(28,name.length,true);cv.setUint16(30,0,true);cv.setUint16(32,0,true);cv.setUint16(34,0,true);cv.setUint16(36,0,true);cv.setUint32(38,0,true);cv.setUint32(42,offset,true);ch.set(name,46);centrals.push(ch);offset+=lh.length+data.length}const centralSize=centrals.reduce((n,x)=>n+x.length,0),end=new Uint8Array(22),v=new DataView(end.buffer);v.setUint32(0,0x06054b50,true);v.setUint16(4,0,true);v.setUint16(6,0,true);v.setUint16(8,files.length,true);v.setUint16(10,files.length,true);v.setUint32(12,centralSize,true);v.setUint32(16,offset,true);v.setUint16(20,0,true);return new Blob([...locals,...centrals,end],{type:'application/zip'})}
function dataUrlBytes(data){const b64=String(data||'').split(',')[1]||'',bin=atob(b64),out=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)out[i]=bin.charCodeAt(i);return out}
function safeFilePart(v){return String(v??'').trim().replace(/[\\/:*?"<>|]/g,'_').replace(/\s+/g,'_').replace(/[. ]+$/g,'')||'未設定'}
function dateForDistrict(d){const v=d.basic?.['調査年月日(開始)']||d.basic?.['調査年月日(終了)']||'';return String(v).replace(/-/g,'')||'日付未設定'}
async function exportPhotosZip(){const button=$('#exportPhotos');if(button)button.disabled=true;try{const surveys=await dbAll();const files=[],rows=[],nameCounts={},enc=new TextEncoder(),surveyName=current.name||'名称未設定の調査';const add=(photo,d,folder,category,recordNo,stem,extra={})=>{if(!photo?.data)return;const peers=surveys.filter(x=>(x.districts||[]).some(y=>dateForDistrict(y)===dateForDistrict(d)&&y.name===d.name)).sort((a,b)=>String(a.id).localeCompare(String(b.id)));const seq=peers.length>1?'調査'+String(peers.findIndex(x=>x.id===current.id)+1).padStart(2,'0'):'';const base=[dateForDistrict(d),safeFilePart(d.name),seq,stem||'全体'].filter(Boolean).join('_'),key=folder+'/'+base,count=(nameCounts[key]||0)+1;nameCounts[key]=count;const filename=base+'_'+String(count).padStart(3,'0')+'.jpg';files.push({name:folder+'/'+filename,bytes:dataUrlBytes(photo.data)});rows.push([surveyName,d.name,dateForDistrict(d),category,recordNo,extra.quadrat||'',extra.water||'',extra.site||'',extra.environment||'',extra.detail||'',photo.lat??extra.lat??'',photo.lon??extra.lon??'',photo.accuracy??extra.accuracy??'',photo.recordedAt||extra.recordedAt||'',photo.name||'',filename,photo.registeredAt||''])};for(const d of current.districts){(d.surveyPhotos||[]).forEach((p,i)=>add(p,d,'調査全体写真','調査全体','','',{count:i+1}));(d.quant||[]).forEach((r,i)=>(r.photos||[]).forEach((p,j)=>add(p,d,'定量採集写真','定量採集',i+1,'定量'+(i+1),{count:j+1,quadrat:r['コドラート番号']||'',water:r['水域']||'',site:r['調査箇所']||''})));(d.qual||[]).forEach((r,i)=>qualPoints(r).forEach(pt=>(pt.photos||[]).forEach((p,j)=>{const env=safeFilePart(r['調査対象環境区分']||'環境未設定'),detail=r['詳細な環境']||r['上記以外の環境']||'';add(p,d,'定性採集写真','定性採集',i+1,env+'-'+pt.number,{water:r['水域']||'',environment:r['調査対象環境区分']||'',detail,lat:pt.lat,lon:pt.lon,accuracy:pt.accuracy,recordedAt:pt.recordedAt})})))}if(!files.length){alert('書き出す写真がありません。');return}const header=['調査名','調査地区','調査日','写真区分','記録番号','コドラート番号','水域','調査箇所','調査対象環境区分','詳細な環境','緯度','経度','測位精度(m)','GPS取得日時','元ファイル名','出力ファイル名','写真登録日時'];const csvRows=[header,...rows].map(row=>row.map(cell).join(',')).join('\r\n');files.push({name:'写真一覧.csv',bytes:enc.encode('\ufeff'+csvRows)});const readme='底生生物調査アプリ 写真一括出力\r\n\r\n調査全体写真：調査地区ごとの全体写真です。\r\n定量採集写真：定量採集記録ごとの写真です。\r\n定性採集写真：定性採集記録ごとの写真です。\r\n写真一覧.csv：写真ごとの調査名・調査地区・調査日・採集記録・GPS・元ファイル名・写真ファイル名を記録しています。\r\nGPSを取得できていない写真も一覧に含まれ、位置情報欄は空欄になります。\r\n写真ファイル名は書き出し時点の調査日・地区名・記録内容をもとに生成します。\r\n写真はアプリ内に保存された画像です。元のカメラロール画像は変更しません。\r\n';files.push({name:'README.txt',bytes:enc.encode(readme)});const blob=makeZip(files),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=[safeFilePart(current.id),'写真一式'].join('_')+'.zip';a.click();setTimeout(()=>URL.revokeObjectURL(url),1500)}catch(err){console.error(err);alert('写真ZIPを書き出せませんでした：'+err.message)}finally{if(button)button.disabled=false}}
function gps(){return new Promise((resolve,reject)=>{if(!navigator.geolocation)return reject(Error('この環境では位置情報を利用できません'));navigator.geolocation.getCurrentPosition(p=>resolve({lat:p.coords.latitude,lon:p.coords.longitude,accuracy:p.coords.accuracy,recordedAt:new Date().toISOString()}),e=>reject(e),{enableHighAccuracy:true,timeout:12000,maximumAge:0})})}
async function stampPhotos(list){try{const pos=await gps();list.forEach(p=>Object.assign(p,pos));schedule();renderPhotos();alert('写真に現在地を記録しました。')}catch(e){alert('位置情報を取得できませんでした。位置情報の利用を許可しているか確認してください。')}}
function readData(file){return new Promise((res,rej)=>{const r=new FileReader();r.onload=()=>res(r.result);r.onerror=rej;r.readAsDataURL(file)})}
async function compress(file){const data=await readData(file);return new Promise(resolve=>{const im=new Image();im.onload=()=>{const s=Math.min(1,1600/Math.max(im.width,im.height));const c=document.createElement('canvas');c.width=Math.round(im.width*s);c.height=Math.round(im.height*s);c.getContext('2d').drawImage(im,0,0,c.width,c.height);resolve({name:file.name,data:c.toDataURL('image/jpeg',.82),lat:null,lon:null})};im.onerror=()=>resolve({name:file.name,data,lat:null,lon:null});im.src=data})}
async function addPhotos(files,list){let pos=null;try{pos=await gps()}catch{}for(const f of files)if(f.type.startsWith('image/')){const p=await compress(f);p.registeredAt=new Date().toISOString();if(pos)Object.assign(p,pos);list.push(p)}schedule();renderPhotos()}
function renderSaved(){const version=++savedRenderVersion;dbAll().then(items=>{if(version!==savedRenderVersion)return;const html=items.filter(x=>x.id!==DRAFT&&x.id!=='__sequence__'&&!deletedSurveyIds.has(x.id)).sort((a,b)=>(b.updatedAt||0)-(a.updatedAt||0)).map(x=>`<div class="saved-item"><div><strong>${esc(x.name||'名称未設定の調査')}</strong><small>${x.districts?.length||1}地区 · ${new Date(x.updatedAt||Date.now()).toLocaleString('ja-JP')}</small></div><div class="saved-actions"><button data-load="${x.id}">開く</button><button data-delete-survey="${x.id}">削除</button></div></div>`).join('')||'<div class="empty">保存済みの調査はありません。</div>';$('#savedList').innerHTML=html;$('#savedList2').innerHTML=html})}
document.addEventListener('click',async e=>{
 const b=e.target.closest('button');if(!b)return;
 if(b.dataset.tab){setTab(b.dataset.tab);return}if(b.dataset.subtab){setSub(b.dataset.subtab);return}
 if(b.id==='addDistrict'){const name=prompt('追加する調査地区名');if(name===null)return;const d=newDistrict(name.trim()||`調査地区${current.districts.length+1}`);current.districts.push(d);current.selectedDistrictId=d.id;hydrate();schedule();return}
 if(b.id==='renameDistrict'){const d=district(),name=prompt('調査地区名',d.name);if(name===null)return;d.name=name.trim()||d.name;d.basic['調査地区']=d.name;hydrate();schedule();return}
 if(b.id==='deleteDistrict'){if(current.districts.length===1){alert('調査地区は最低1つ必要です。');return}if(!confirm(`「${district().name}」を削除しますか？この地区の入力内容・写真も削除されます。`))return;current.districts=current.districts.filter(d=>d.id!==current.selectedDistrictId);current.selectedDistrictId=current.districts[0].id;hydrate();schedule();return}
 if(b.dataset.addShore){const d=district(),g=b.dataset.addShore;d.shoreCounts[g]=Math.max(10,+(d.shoreCounts[g]||10))+1;renderShore();schedule();return}
 if(b.dataset.time){const now=new Date(),v=`${String(now.getHours()).padStart(2,'0')}:${String(now.getMinutes()).padStart(2,'0')}`;const el=$(`[data-basic="${b.dataset.time}"]`);el.value=v;district().basic[b.dataset.time]=v;schedule();return}
 if(b.id==='gpsSurvey'){await stampPhotos(district().surveyPhotos);return}
 if(b.dataset.gpsRecord){const list=district()[b.dataset.gpsRecord][+b.dataset.index]?.photos||[];if(!list.length){alert('この記録に写真がありません。');return}await stampPhotos(list);return}
 if(b.id==='addQuant'){district().quant.push({'コドラート番号':String(district().quant.length+1),photos:[]});renderQuant();schedule();return}
 if(b.id==='addQual'){district().qual.push({photos:[]});renderQual();schedule();return}
 if(b.id==='newSurvey'){await flushSave();current=await createSurvey();hydrate();setTab('basic');$('#saveState').textContent='自動保存済';renderSaved();return}
 if(b.id==='exportBasic'){exportBasic();return}if(b.id==='exportEnvironment'){exportEnvironment();return}if(b.id==='exportPhotos'){await exportPhotosZip();return}
 if(b.id==='backup'){try{await flushSave();await saveInFlight;const all=await dbAll();const blob=new Blob([JSON.stringify({format:'benthic-survey-backup-v2',surveys:all},null,2)],{type:'application/json'});const a=document.createElement('a'),u=URL.createObjectURL(blob);a.href=u;a.download='底生生物調査バックアップ.json';a.click();setTimeout(()=>URL.revokeObjectURL(u),1000)}catch(err){alert('バックアップを作成できませんでした：'+err.message);console.error(err)}return}
 if(b.dataset.deleteRecord){const d=district(),k=b.dataset.deleteRecord,i=+b.dataset.index;if(!confirm('この記録を削除しますか？'))return;d[k].splice(i,1);renderRecords();schedule();return}
 if(b.dataset.removePhoto){const d=district(),k=b.dataset.removePhoto,i=+b.dataset.index;if(k==='survey')d.surveyPhotos.splice(i,1);else d[k][+b.dataset.record].photos.splice(i,1);renderPhotos();schedule();return}
 if(b.dataset.load){const loadId=b.dataset.load;await flushSave();const all=await dbAll(),found=all.find(x=>x.id===loadId&&!deletedSurveyIds.has(x.id));if(found){current=normalize(found);hydrate();setTab('basic');$('#saveState').textContent='保存済データ'}return}
 if(b.dataset.deleteSurvey){if(!confirm('保存済み調査を削除しますか？'))return;const deleteId=b.dataset.deleteSurvey;const deletingCurrent=current.id===deleteId;deletedSurveyIds.add(deleteId);if(saveTimerId===deleteId){clearTimeout(saveTimer);saveTimer=null;saveTimerId=null}await saveInFlight.catch(()=>{});await dbDel(deleteId);if(deletingCurrent){const remaining=(await dbAll()).filter(x=>x.id!==DRAFT&&x.id!=='__sequence__'&&!deletedSurveyIds.has(x.id)).sort((a,b)=>(b.updatedAt||0)-(a.updatedAt||0));if(remaining.length){current=normalize(remaining[0]);hydrate();$('#saveState').textContent='保存済データ'}else{current=await createSurvey();hydrate();$('#saveState').textContent='自動保存済'}}renderSaved();return}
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
 if(el.id==='restore'&&el.files[0]){try{const data=JSON.parse(await el.files[0].text());if(!['benthic-survey-backup-v1','benthic-survey-backup-v2'].includes(data.format)||!Array.isArray(data.surveys))throw Error('形式が違います');if(!data.surveys.every(x=>x&&typeof x==='object'&&typeof x.id==='string'))throw Error('バックアップ内のデータ形式が正しくありません');if(!confirm('現在の保存データをバックアップ内容で置き換えます。よろしいですか？'))return;clearTimeout(saveTimer);saveTimer=null;saveTimerId=null;await saveInFlight.catch(()=>{});const tx=db.transaction(STORE,'readwrite'),store=tx.objectStore(STORE);store.clear();data.surveys.forEach(x=>{if(x.id==='__sequence__'||x.id===DRAFT)store.put(x);else store.put(normalize(x))});await new Promise((resolve,reject)=>{tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error||Error('復元処理が中断されました'))});deletedSurveyIds.clear();alert('復元しました。画面を再読み込みします。');location.reload()}catch(err){alert('復元できませんでした：'+err.message);console.error(err)}finally{el.value=''}}
});
document.addEventListener('input',e=>{const el=e.target;if(el.dataset.basic){district().basic[el.dataset.basic]=el.value;schedule()}else if(el.dataset.shore){district().shore[el.dataset.shore]=el.value;schedule()}else if(el.dataset.recordField){const [kind,idx,key]=el.dataset.recordField.split('|');district()[kind][+idx][key]=el.value;schedule()}else if(el.id==='surveyName'){current.name=el.value;schedule()}});
(async()=>{try{db=await openDB();const all=await dbAll(),draft=all.find(x=>x.id===DRAFT);if(draft){current=normalize(draft);const fresh=await createSurvey();current.id=fresh.id;current.updatedAt=Date.now();await dbPut(current);await dbDel(DRAFT)}else{const active=all.filter(x=>x.id!==DRAFT&&x.id!=='__sequence__').sort((a,b)=>(b.updatedAt||0)-(a.updatedAt||0))[0];if(active)current=normalize(active);else{current=await createSurvey()}}hydrate();$('#saveState').textContent='自動保存済';renderSaved()}catch(e){alert('端末内保存を初期化できませんでした。IndexedDBを確認してください。');console.error(e)}})();
if('serviceWorker'in navigator&&location.protocol!=='file:')addEventListener('load',()=>navigator.serviceWorker.register('./sw.js').catch(console.warn));
// v0.7.5 定性環境ポイント
function qualPoints(r){
 if(!Array.isArray(r.envPoints)){
  r.envPoints=[];
  if(r.photos?.length){const p=r.photos[0];r.envPoints.push({id:uid(),number:1,lat:p.lat??null,lon:p.lon??null,accuracy:p.accuracy??null,recordedAt:p.recordedAt||'',photos:r.photos});r.photos=[]}
 }
 return r.envPoints;
}
function renumberQualPoints(d,key){
 let number=0;
 for(const record of d.qual||[]){
  if((record['調査対象環境区分']||'')!==key)continue;
  for(const point of qualPoints(record))point.number=++number;
 }
}
function pointBlock(i,r){
 const pts=qualPoints(r);
 return `<div class="row wrap between"><strong>環境ポイント</strong></div>
 <div class="row wrap"><button type="button" data-qp-add="${i}" data-mode="gps">＋ GPSのみ</button><button type="button" data-qp-add="${i}" data-mode="photo">＋ 写真＋GPS</button></div>
 ${pts.map((p,j)=>`<div class="record-card"><strong>${esc(r['調査対象環境区分']||'環境未設定')}-${p.number}</strong>
 <small>${p.lat!=null?esc(p.lat+', '+p.lon+' / 精度 '+(p.accuracy??'不明')+'m'):'GPS未取得'}</small>
 <div class="row wrap"><button type="button" data-qp-gps="${i}" data-j="${j}">現在地を取得</button>
 <label class="file-button">写真を追加<input hidden type="file" accept="image/*" capture="environment" multiple data-qp-file="${i}" data-j="${j}"></label>
 <button type="button" data-qp-del="${i}" data-j="${j}">ポイント削除</button></div>
 <div class="photo-grid">${(p.photos||[]).map((ph,k)=>`<div class="photo"><img src="${ph.data}" alt="写真"><button type="button" data-qp-photo-del="${i}" data-j="${j}" data-k="${k}">×</button><small>出力名：${esc(safeFilePart(r['調査対象環境区分']||'環境未設定')+'-'+p.number+'-'+(k+1)+'.jpg')}</small></div>`).join('')}</div></div>`).join('')}`;
}
const originalPhotoBlock=recordPhotoBlock;
recordPhotoBlock=function(kind,i,r){return kind==='qual'?pointBlock(i,r):originalPhotoBlock(kind,i,r)};
async function pointGPS(p){try{Object.assign(p,await gps());return true}catch{ return false }}
async function pointPhotos(files,p){for(const f of files){if(f.type.startsWith('image/')){const ph=await compress(f);ph.registeredAt=new Date().toISOString();p.photos.push(ph)}}}
document.addEventListener('click',async e=>{
 const b=e.target.closest('button');if(!b)return;
 if(b.dataset.qpAdd!==undefined){
  const r=district().qual[+b.dataset.qpAdd],pts=qualPoints(r);
  const key=r['調査対象環境区分']||'';
  const all=district().qual.filter(x=>(x['調査対象環境区分']||'')===key).flatMap(x=>qualPoints(x));
  const usedNumbers=new Set(all.map(p=>Number(p.number)).filter(n=>Number.isInteger(n)&&n>0));
  let number=1;while(usedNumbers.has(number))number++;
  const p={id:uid(),number,lat:null,lon:null,photos:[]};pts.push(p);schedule();renderQual();
  if(b.dataset.mode==='photo'){
   const input=document.createElement('input');input.type='file';input.accept='image/*';input.setAttribute('capture','environment');
   input.onchange=async()=>{await pointPhotos(input.files,p);schedule();renderQual()};input.click();
  }
  const ok=await pointGPS(p);schedule();renderQual();if(!ok)alert('GPSを取得できませんでした。ポイントは保存されています。');return;
 }
 if(b.dataset.qpGps!==undefined){const p=qualPoints(district().qual[+b.dataset.qpGps])[+b.dataset.j];const ok=await pointGPS(p);schedule();renderQual();if(!ok)alert('GPSを取得できませんでした。');return}
 if(b.dataset.qpDel!==undefined){if(confirm('環境ポイントと写真を削除しますか？')){const d=district(),record=d.qual[+b.dataset.qpDel],key=record?.['調査対象環境区分']||'';qualPoints(record).splice(+b.dataset.j,1);renumberQualPoints(d,key);schedule();renderQual()}return}
 if(b.dataset.qpPhotoDel!==undefined){qualPoints(district().qual[+b.dataset.qpPhotoDel])[+b.dataset.j].photos.splice(+b.dataset.k,1);schedule();renderQual()}
},true);
document.addEventListener('change',async e=>{const el=e.target;if(el.dataset.qpFile!==undefined){const p=qualPoints(district().qual[+el.dataset.qpFile])[+el.dataset.j];await pointPhotos(el.files,p);schedule();renderQual()}},true);
function exportPointList(){
 const rows=[];
 for(const d of current.districts)for(const r of d.qual)for(const p of qualPoints(r))rows.push([current.name||'名称未設定の調査',dateForDistrict(d),d.name,r['水域'],r['調査対象環境区分'],p.number,p.lat,p.lon,p.accuracy,p.recordedAt,p.photos.length]);
 csv('環境ポイント一覧.csv',['調査名','調査日','調査地区','水域','調査対象環境区分','ポイント番号','緯度','経度','測位精度(m)','GPS取得日時','写真枚数'],rows);
}
const oldZip=exportPhotosZip;

document.addEventListener('click',e=>{if(e.target.closest('#exportPoints'))exportPointList()});
