import {glyphPaths,recognize,wordsFor} from "./ink.mjs?v=1";

const $=id=>document.getElementById(id);
const c=$("ink"),ctx=c.getContext("2d"),stage=$("stage"),video=$("video");
const button=$("cameraBtn"),status=$("cameraStatus"),tag=$("stageTag"),stageStatus=$("stageStatus"),
  candidates=$("letters"),wordChoices=$("wordChoices"),word=$("word"),auto=$("auto"),gesture=$("gesture");
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const raf=()=>new Promise(r=>requestAnimationFrame(r));
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const POINTER="pointer",CAMERA="camera";
const reduce=matchMedia("(prefers-reduced-motion: reduce)").matches;
let strokes=[],stroke=null,source="",slots=[],preview=[],language="ru",pointerId=null;
let autoTimer=0,demoId=0,demoing=false,queued=false,copyId=0,tip=null;
let w=1,h=1,dpr=1;
let camState="off",stream=null,vision=null,flight=null,camId=0,camFrame=0,
  tracked=null,pressed=false,seenAt=0,inferAt=0,videoTime=-1,failures=0;

function stageMessage(text="",error=false){
  stageStatus.hidden=!text;
  if(stageStatus.textContent!==text)stageStatus.textContent=text;
  stageStatus.toggleAttribute("data-error",error);
}
function markStatus(text,tagText){
  if(status.textContent!==text)status.textContent=text;
  if(tagText&&tag.lastElementChild.textContent!==tagText)tag.lastElementChild.textContent=tagText;
}
function draw(){
 queued=false;
 ctx.setTransform(dpr,0,0,dpr,0,0);
 ctx.clearRect(0,0,w,h);ctx.lineJoin="round";ctx.lineCap="round";
 const ink=strokes.concat(stroke?[stroke]:[]);
 for(const pass of [0,1]){
  ctx.lineWidth=pass?2.7:5;
  ctx.strokeStyle=pass?"#edffd1":"#a3f96b63";
  ctx.fillStyle=ctx.strokeStyle;
  ctx.shadowBlur=pass?10:0;ctx.shadowColor="#aabf8a8c";
  for(const path of ink){
    if(!path.length)continue;
    const a=path[0];ctx.beginPath();
    if(path.length<2){ctx.arc(a.x*w,a.y*h,pass?1.7:3,0,2*Math.PI);ctx.fill();continue;}
    ctx.moveTo(a.x*w,a.y*h);
    for(let i=1;i<path.length-1;i++){
      const p=path[i],n=path[i+1];ctx.quadraticCurveTo(p.x*w,p.y*h,(p.x+n.x)*w/2,(p.y+n.y)*h/2);
    }
    const z=path.at(-1);ctx.lineTo(z.x*w,z.y*h);ctx.stroke();
  }
 }
 ctx.shadowBlur=0;
 if(tip){
  const x=tip.x*w,y=tip.y*h;
  ctx.beginPath();ctx.arc(x,y,stroke?6:10,0,2*Math.PI);
  ctx.fillStyle=stroke?"#e9fec0db":"#1114219d";ctx.fill();
  ctx.strokeStyle=stroke?"#d5ff98":"#ded0fb";ctx.lineWidth=1;ctx.stroke();
  if(!stroke){ctx.beginPath();ctx.arc(x,y,2,0,2*Math.PI);ctx.fillStyle="#ded0fb";ctx.fill();}
 }
}
function paint(){if(!queued){queued=true;requestAnimationFrame(draw);}}
function resized(){
 const b=stage.getBoundingClientRect();w=Math.max(1,b.width);h=Math.max(1,b.height);
 dpr=Math.min(2,window.devicePixelRatio||1);c.width=Math.round(w*dpr);c.height=Math.round(h*dpr);paint();
}
new ResizeObserver(resized).observe(stage);resized();
function clearAuto(){clearTimeout(autoTimer);autoTimer=0;}
function viewWord(){
 const text=slots.map(s=>s.letter).join("");
 word.textContent=text||"…";word.dataset.empty=String(!text);
 const canWrite=!!text&&!text.endsWith(" ");
 $("spaceBtn").disabled=!canWrite||!!stroke;
 $("copyBtn").disabled=!text;
 const prefix=slots.slice(slots.findLastIndex(s=>s.letter===" ")+1);
 const guesses=stroke||strokes.length||demoing?[]:wordsFor(prefix,language);
 wordChoices.replaceChildren();
 for(const suggestion of guesses){
   const b=document.createElement("button");b.type="button";b.textContent=suggestion;
   b.title="Заменить последнее слово на "+suggestion;
   b.onclick=()=>{cancelDemo();slots=slots.slice(0,slots.length-prefix.length).concat([...suggestion].map(letter=>({letter,choices:[letter]})));viewWord();};
   wordChoices.append(b);
 }
 wordChoices.hidden=!guesses.length;
 $("undoBtn").disabled=!slots.length&&!strokes.length&&!stroke;
 $("clearBtn").disabled=!slots.length&&!strokes.length&&!stroke;
}
function classify(){return recognize(strokes.map(s=>s.map(p=>({x:p.x*w/h,y:p.y}))),language);}
function updateLetter(){
 preview=classify();
 candidates.replaceChildren();
 const lastSlot=!stroke&&!strokes.length&&!demoing?slots.at(-1):null;
 const revise=lastSlot&&lastSlot.choices?.length>1;
 for(const item of (revise?lastSlot.choices.map(letter=>({letter})):preview)){
  const b=document.createElement("button");b.type="button";b.textContent=item.letter;
  b.setAttribute("aria-label",(revise?"Последняя буква: ":"Выбрать букву ")+item.letter);
  if(revise){
    b.setAttribute("aria-pressed",String(item.letter===lastSlot.letter));
    b.onclick=()=>{if(slots.at(-1)===lastSlot){lastSlot.letter=item.letter;updateLetter();c.focus({preventScroll:true});}};
  }else b.onclick=()=>{cancelDemo();accept(item.letter);c.focus({preventScroll:true});};
  candidates.append(b);
 }
 $("letterHint").textContent=stroke?"Продолжай штрих.":revise?"Если ошибся, можно поправить последнюю букву.":preview.length?
   (!reliableGuess()?"Не уверен. Выбери букву или дорисуй её.":"Похоже на «"+preview[0].letter+"». Можно выбрать другой вариант.") :
   strokes.length?"Не хватило формы. Дорисуй букву или попробуй снова.":"Возможные буквы появятся после штриха.";
 $("acceptBtn").disabled=!preview.length||!!stroke;
 if(!stroke&&!strokes.length&&!slots.length&&stageStatus.textContent.startsWith("Чтобы запустить пример"))stageMessage("");
 $("emptyInk").hidden=camState==="live"||!!stroke||strokes.length>0||demoing;
 viewWord();paint();
}
function reliableGuess(){return preview.length>0&&preview[0].score<=.145&&(!preview[1]||preview[1].score-preview[0].score>=.020||preview[0].score<.045);}
function scheduleAuto(){
 clearAuto();
 if(!auto.checked||!preview.length||demoing)return;
 // Preserve enough pen-up time to add a crossbar, tail or accent.
 if(!reliableGuess())return;
 autoTimer=setTimeout(()=>{if(!stroke&&strokes.length&&!demoing)accept();},source===CAMERA?1500:1700);
}
function begin(x,y,kind){
 clearAuto();
 if(stroke||strokes.length>=14)return false;
 source=kind;stroke=[{x,y}];tip={x,y};updateLetter();return true;
}
function extend(x,y){
 tip={x,y};
 const last=stroke?.at(-1);
 if(last&&stroke.length<900&&Math.hypot(last.x-x,last.y-y)>.0035)stroke.push({x,y});
 paint();
}
function finish({runAuto=true}={}){
 if(!stroke)return;
 strokes.push(stroke);stroke=null;
 updateLetter();
 if(runAuto)scheduleAuto();
}
function clearInk(){
 clearAuto();strokes=[];stroke=null;preview=[];source="";tip=null;updateLetter();
}
function accept(letter=preview[0]?.letter){
 if(stroke)finish({runAuto:false});
 if(!letter)return false;
 const options=preview.map(r=>r.letter);
 slots.push({letter,choices:options});clearInk();return true;
}
function undo(){
 cancelDemo();clearAuto();
 if(stroke)stroke=null;
 else if(strokes.length)strokes.pop();
 else if(slots.length)slots.pop();
 tip=null;updateLetter();
}
function cancelDemo(){
 if(demoing){
   demoId++;demoing=false;$("demoBtn").disabled=false;
   slots=[];pointerId=null;stageMessage("");clearInk();
 }
}
function pointer(evt){
 const r=c.getBoundingClientRect();
 return {x:clamp((evt.clientX-r.left)/r.width,0,1),y:clamp((evt.clientY-r.top)/r.height,0,1)};
}
c.addEventListener("pointerdown",evt=>{
 if(evt.button!==0||pointerId!==null)return;
 cancelDemo();if(stroke)finish({runAuto:false});
 const p=pointer(evt);
 if(!begin(p.x,p.y,POINTER))return;
 pointerId=evt.pointerId;pressed=false;c.focus({preventScroll:true});c.setPointerCapture(evt.pointerId);evt.preventDefault();
});
c.addEventListener("pointermove",evt=>{if(evt.pointerId!==pointerId)return;const p=pointer(evt);extend(p.x,p.y);});
function releasePointer(evt){
 if(evt.pointerId!==pointerId)return;
 pointerId=null;tip=null;finish();
}
c.addEventListener("pointerup",releasePointer);c.addEventListener("pointercancel",releasePointer);c.addEventListener("lostpointercapture",releasePointer);
$("acceptBtn").onclick=()=>{cancelDemo();accept();c.focus({preventScroll:true});};
$("undoBtn").onclick=undo;
$("clearBtn").onclick=()=>{cancelDemo();slots=[];clearInk();};
$("spaceBtn").onclick=()=>{cancelDemo();if(strokes.length)accept();if(slots.length&&slots.at(-1).letter!==" ")slots.push({letter:" "});viewWord();};
$("copyBtn").onclick=async()=>{
 const text=slots.map(s=>s.letter).join("").trim(),span=$("copyBtn").querySelector("span");
 if(!text)return;
 try{
  if(navigator.clipboard?.writeText)await navigator.clipboard.writeText(text);
  else throw Error("clipboard");
  span.textContent="Скопировано";
 }catch{
  const sel=getSelection(),r=document.createRange();r.selectNodeContents(word);sel.removeAllRanges();sel.addRange(r);span.textContent="Выделено";
 }
 const id=++copyId;setTimeout(()=>{if(copyId===id)span.textContent="Копировать";},1650);
};
for(const lang of ["ru","en"])$(lang).onclick=()=>{
 cancelDemo();language=lang;clearAuto();$("ru").setAttribute("aria-pressed",String(lang==="ru"));
 $("en").setAttribute("aria-pressed",String(lang==="en"));updateLetter();
};
auto.onchange=()=>{if(!auto.checked)clearAuto();else scheduleAuto();};
gesture.onchange=()=>{
 pressed=false;if(source===CAMERA&&stroke)finish();
 $("gestureHelp").textContent=gesture.value==="point"?
   "Вытяни указательный палец и согни остальные, чтобы писать. Раскрой ладонь, чтобы оторвать «перо».":
   "Сведи большой и указательный пальцы и рисуй. Разведи их, чтобы оторвать «перо».";
};
document.addEventListener("keydown",e=>{
 if(e.altKey||e.ctrlKey||e.metaKey||e.isComposing||["BUTTON","INPUT","SELECT","A","TEXTAREA"].includes(e.target.tagName))return;
 if(e.code==="Enter"&&preview.length&&!demoing){e.preventDefault();accept();}
 if(e.code==="Escape"&&(demoing||stroke||strokes.length)){e.preventDefault();cancelDemo();clearInk();}
 if(e.code==="Backspace"&&(strokes.length||slots.length)){e.preventDefault();undo();}
});

function updateCamera(state){
 camState=state;stage.dataset.camera=state;
 const label=button.querySelector("span");
 button.toggleAttribute("data-live",state==="live");
 if(state==="request"){label.textContent="Отменить";markStatus("Разрешение камеры","Подключение");}
 else if(state==="load"){label.textContent="Отменить";markStatus("Загрузка распознавания","Подключение");}
 else if(state==="live"){label.textContent="Выключить камеру";markStatus("Камера включена","Покажи руку");}
 else{label.textContent="Включить камеру";markStatus("Без камеры","Мышь или касание");}
 updateLetter();
}
function stopCamera(message="",isError=false){
 camId++;cancelAnimationFrame(camFrame);camFrame=0;
 if(stream){for(const track of stream.getTracks())track.stop();stream=null;}
 video.pause();video.srcObject=null;tracked=null;tip=null;pressed=false;seenAt=0;videoTime=-1;failures=0;
 if(stroke&&source===CAMERA)finish({runAuto:false});
 updateCamera("off");stageMessage(message,isError);
}
async function loadVision(){
 if(vision)return vision;
 if(!flight)flight=(async()=>{
   const {FilesetResolver,HandLandmarker}=await import("./vendor/vision_bundle.mjs");
   const files=await FilesetResolver.forVisionTasks(new URL("./vendor/wasm",import.meta.url).href);
   const modelAssetPath=new URL("./vendor/hand_landmarker.task",import.meta.url).href;
   const opts={runningMode:"VIDEO",numHands:1,minHandDetectionConfidence:.52,minHandPresenceConfidence:.48,minTrackingConfidence:.49};
   // CPU SIMD works without GPU selection and avoids losing the stylus on
   // machines that do not support GPU inference through the browser.
   vision=await HandLandmarker.createFromOptions(files,{...opts,baseOptions:{modelAssetPath}});
   return vision;
 })().catch(e=>{flight=null;throw e;});
 return flight;
}
async function startCamera(){
 cancelDemo();stageMessage("");
 if(!navigator.mediaDevices?.getUserMedia){
  stopCamera("Камера доступна только на защищённой странице и в совместимом браузере.",true);return;
 }
 try{
   const probe=document.createElement("canvas");
   const gl=probe.getContext("webgl2")||probe.getContext("webgl");
   if(!gl)throw Error("WebGL");
   gl.getExtension("WEBGL_lose_context")?.loseContext();
 }catch{
   stopCamera("Для камеры нужно графическое ускорение WebGL. Пока можно рисовать мышью.",true);return;
 }
 const run=++camId;
 updateCamera("request");
 try{
  const s=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:{ideal:"user"},width:{ideal:800},height:{ideal:600},frameRate:{ideal:30,max:30}}});
  if(run!==camId){s.getTracks().forEach(t=>t.stop());return;}
  stream=s;s.getVideoTracks().forEach(t=>{t.onended=()=>{if(run===camId)stopCamera("Камера отключилась. Мышью рисовать по-прежнему можно.");};});
  video.srcObject=s;
  updateCamera("load");
  await Promise.all([video.play(),loadVision()]);
  if(run!==camId)return;
  updateCamera("live");stageMessage("");if(document.activeElement===button)c.focus({preventScroll:true});inferAt=0;camFrame=requestAnimationFrame(t=>cameraTick(t,run));
 }catch(e){
  if(run!==camId)return;
  const messages={NotAllowedError:"Нет доступа к камере. Разреши его в настройках браузера или рисуй мышью.",NotFoundError:"Камера не найдена. Пока можно рисовать мышью.",NotReadableError:"Камера занята или отключена. Освободи её и попробуй снова."};
  stopCamera(messages[e.name]??"Не удалось запустить распознавание камеры. Можно рисовать мышью.",true);
 }
}
button.onclick=()=>camState==="off"?startCamera():stopCamera();
addEventListener("pagehide",()=>stopCamera());
document.addEventListener("visibilitychange",()=>{if(document.hidden&&camState!=="off")stopCamera("Камера выключена, пока страница неактивна.");});
const dist=(a,b,aspect)=>Math.hypot((a.x-b.x)*aspect,a.y-b.y);
function lostHand(now){
 if(now-seenAt<145)return;
 if(stroke&&source===CAMERA)finish();
 if(tip||tracked){tip=null;tracked=null;paint();}
 pressed=false;markStatus("Камера включена","Покажи руку");
}
function handFrame(points,now){
 if(!points||points.length<21){lostHand(now);return;}
 const previousSeen=seenAt;seenAt=now;
 const ratio=video.videoWidth/video.videoHeight;
 const palm=.55*dist(points[0],points[9],ratio)+.45*dist(points[5],points[17],ratio);
 if(!Number.isFinite(palm)||palm<.035){lostHand(now+160);return;}
 let down,px=points[8].x,py=points[8].y;
 if(gesture.value==="pinch"){
  const pinch=dist(points[4],points[8],ratio)/palm;
  down=pinch<(pressed?.51:.34);
  if(down){px=.80*px+.20*points[4].x;py=.80*py+.20*points[4].y;}
 }else{
  const joint=(t,p)=>dist(points[t],points[0],ratio)/Math.max(.01,dist(points[p],points[0],ratio));
  const bent=[[12,10],[16,14],[20,18]].filter(([t,p])=>joint(t,p)<(pressed?1.13:1.08)).length;
  down=joint(8,6)>(pressed?1.11:1.18)&&bent>=2;
 }
 const scale=Math.max(w/video.videoWidth,h/video.videoHeight),vw=scale*video.videoWidth,vh=scale*video.videoHeight;
 const x=((1-px)*vw-(vw-w)/2)/w,y=(py*vh-(vh-h)/2)/h;
 if(x<-.035||x>1.035||y<-.035||y>1.035){lostHand(now+160);return;}
 if(tracked&&pointerId===null&&!demoing&&(now-previousSeen>240||Math.hypot(x-tracked.x,y-tracked.y)>.22)){
   if(source===CAMERA&&stroke)finish();
   tracked=null;pressed=false;
 }
 if(!tracked)tracked={x,y};
 else{
  const speed=Math.hypot(tracked.x-x,tracked.y-y);
  const a=clamp(.33+speed*5.7,.33,.82);
  tracked={x:tracked.x+(x-tracked.x)*a,y:tracked.y+(y-tracked.y)*a};
 }
 const p={x:clamp(tracked.x,0,1),y:clamp(tracked.y,0,1)};
 if(pointerId!==null||demoing)return;
 tip=p;
 if(down&&!pressed){if(!stroke)begin(p.x,p.y,CAMERA);}
 if(down&&source===CAMERA&&stroke)extend(p.x,p.y);
 if(!down&&pressed&&source===CAMERA&&stroke)finish();
 pressed=down;
 markStatus("Рука в кадре",down?"Рисуешь":gesture.value==="point"?"Вытяни указательный":"Сведи пальцы");
 paint();
}
function cameraTick(t,run){
 if(run!==camId||camState!=="live")return;
 camFrame=requestAnimationFrame(now=>cameraTick(now,run));
 if(t-inferAt<40||video.readyState<2||video.currentTime===videoTime)return;
 inferAt=t;videoTime=video.currentTime;
 try{handFrame(vision.detectForVideo(video,t)?.landmarks?.[0],t);failures=0;}
 catch{if(++failures>=8)stopCamera("Не удалось обработать видео. Попробуй включить камеру ещё раз.",true);}
}

function demoPaths(guide){
 const all=guide.flat(),xs=all.map(p=>p.x),ys=all.map(p=>p.y),dx=Math.max(...xs)-Math.min(...xs),dy=Math.max(...ys)-Math.min(...ys);
 const cx=(Math.max(...xs)+Math.min(...xs))/2,cy=(Math.max(...ys)+Math.min(...ys))/2,fit=Math.min(.48/Math.max(dy,.01),.55*w/h/Math.max(dx,.01));
 return guide.map(s=>s.map(p=>({x:.5+(p.x-cx)*fit*h/w,y:.5+(p.y-cy)*fit})));
}
$("demoBtn").onclick=async()=>{
 if(stroke||demoing)return;
 if(strokes.length||slots.length){stageMessage("Чтобы запустить пример, сначала очисти поле и слово.");return;}
 const run=++demoId;
 demoing=true;$("demoBtn").disabled=true;clearAuto();slots=[];clearInk();
 stageMessage("Пример: "+(language==="ru"?"КОТ":"CAT"));
 const text=language==="ru"?"КОТ":"CAT";
 for(const letter of text){
  const sample=demoPaths(glyphPaths(letter)[0]);
  for(const line of sample){
   if(run!==demoId)return;
   begin(line[0].x,line[0].y,"demo");
   for(let i=1;i<line.length;i++){
    if(run!==demoId)return;
    const a=line[i-1],b=line[i],pieces=reduce?1:Math.ceil(Math.hypot(b.x-a.x,b.y-a.y)*22);
    for(let j=1;j<=pieces;j++){
     if(run!==demoId)return;
     extend(a.x+(b.x-a.x)*j/pieces,a.y+(b.y-a.y)*j/pieces);
     if(!reduce)await raf();
    }
   }
   if(run!==demoId)return;
   finish({runAuto:false});
   if(!reduce)await wait(45);
  }
  if(run!==demoId)return;
  if(!reduce)await wait(230);
  if(run!==demoId)return;
  if(!accept()){
   stageMessage("Демонстрация прервана. Попробуй снова.",true);break;
  }
 }
 if(run===demoId){demoing=false;$("demoBtn").disabled=false;tip=null;stageMessage("");updateLetter();}
};
updateLetter();
