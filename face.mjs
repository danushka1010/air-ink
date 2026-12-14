import {createVision} from './vision.mjs?v=1';
import {createMesh} from './mesh.mjs?v=3';

const $ = id => document.getElementById(id);
const ui = Object.fromEntries(['camera','photo','preview','photo-status','status','video','output','empty','strength','strength-value','mirror','compare','snapshot','clear-photo','demo','relight','expand','stage-card'].map(id => [id,$(id)]));
const ctx = ui.output.getContext('2d', {alpha:false});
const plate=document.createElement('canvas'), plateCtx=plate.getContext('2d',{alpha:false});
const say = (id,text) => { if (ui[id].textContent !== text) ui[id].textContent = text; };
const label=(id,text)=>{(ui[id].querySelector('span')||ui[id]).textContent=text;};
let engine, mesh, stream, frame=0, mode='off', run=0, revision=0, source, comparing=false;
let detected, lastSeen=0, lastDetect=0, lastVideo=-1;
const stopTracks = s => s?.getTracks().forEach(t=>t.stop());
const getVision = () => engine ??= createVision().catch(error=>{engine=undefined;throw error;});
function getMesh(){
  if(mesh) return mesh;
  mesh=createMesh();
  mesh.canvas.addEventListener('webglcontextlost',e=>{
    e.preventDefault();mesh=undefined;stop('Графический режим прервался. Включи камеру или пример заново.');
  });
  return mesh;
}
function useSource(data,vision) {
  getMesh().setSource(data.image,data.landmarks,vision.edges,vision.oval);
}
function present(on) {
  ui.empty.hidden=on;ui.output.hidden=!on;
  ui.snapshot.disabled=!on;ui.compare.disabled=!on;
}
function stop(message='Камера выключена.') {
  ++run;mode='off';cancelAnimationFrame(frame);frame=0;
  stopTracks(stream);stream=null;
  ui.video.pause();ui.video.srcObject=null;
  ctx.clearRect(0,0,ui.output.width,ui.output.height);
  plate.width=plate.height=1;
  detected=null;lastSeen=0;lastDetect=0;lastVideo=-1;
  comparing=false;ui.compare.setAttribute('aria-pressed','false');
  label('compare','Показать оригинал');
  label('camera','Включить камеру');label('demo','Пример без камеры');
  say('status',message);present(false);
}
function draw(input,landmarks, transform=null) {
  const iw=input.videoWidth||input.width, ih=input.videoHeight||input.height;
  if(!iw||!ih)return;
  const ratio=Math.min(1,960/Math.max(iw,ih));const w=Math.max(1,Math.round(iw*ratio)),h=Math.max(1,Math.round(ih*ratio));
  const c=ui.output;if(c.width!==w||c.height!==h){c.width=w;c.height=h;}
  // Single, unmirrored plate for color sampling. Mirror only final presentation.
  if(plate.width!==w||plate.height!==h){plate.width=w;plate.height=h;}
  plateCtx.resetTransform();
  if(transform){
    plateCtx.fillStyle='#0b0d16';plateCtx.fillRect(0,0,w,h);
    plateCtx.translate(w/2+transform.x*w,h/2+transform.y*h);plateCtx.rotate(transform.angle);
    plateCtx.scale(transform.scale,transform.scale);plateCtx.translate(-w/2,-h/2);
  }
  plateCtx.drawImage(input,0,0,w,h);
  ctx.resetTransform();ctx.save();
  if(ui.mirror.checked&&mode==='camera'){ctx.translate(w,0);ctx.scale(-1,1);}
  ctx.drawImage(plate,0,0);
  if(landmarks&&!comparing){
    const render=getMesh(), left=landmarks[234],right=landmarks[454],nose=landmarks[1];
    let strength=Number(ui.strength.value)/100;
    if(mode==='camera'&&left&&right&&nose){
      const ratio=Math.abs(Math.hypot(nose.x-left.x,nose.y-left.y)-Math.hypot(nose.x-right.x,nose.y-right.y)) /
        Math.max(.001,Math.hypot(left.x-right.x,left.y-right.y));
      // At a profile angle the single source image has no matching hidden side.
      strength*=1-Math.min(1,Math.max(0,(ratio-.48)/.44))*.88;
    }
    if(render.draw(landmarks,w,h,strength,plate,ui.relight?.checked!==false))ctx.drawImage(render.canvas,0,0,w,h);
  }
  ctx.restore();
}
function snap() {
  if(ui.snapshot.disabled)return;
  const c=ui.output, exportCanvas=document.createElement('canvas');
  exportCanvas.width=c.width;exportCanvas.height=c.height;
  const out=exportCanvas.getContext('2d');out.drawImage(c,0,0);
  const px=Math.max(11,Math.round(c.width*.019));out.font='600 '+px+'px system-ui';
  const title='ЭФФЕКТ СМЕНЫ ЛИЦА', pad=Math.round(px*.65);
  const tw=out.measureText(title).width;
  out.fillStyle='rgba(12,15,25,.7)';out.fillRect(pad,c.height-3*pad-px,tw+2*pad,px+2*pad);
  out.fillStyle='#fff';out.fillText(title,2*pad,c.height-2*pad);
  exportCanvas.toBlob(blob=>{
    if(!blob) return;
    const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='face-studio.png';a.click();setTimeout(()=>URL.revokeObjectURL(url),1500);
  },'image/png');
}
function cameraError(e){
  if(e.name==='NotAllowedError'||e.name==='SecurityError')return 'Нет доступа к камере. Разреши его в настройках сайта и попробуй снова.';
  if(e.name==='NotFoundError')return 'Камера не найдена. Подключи её или открой пример.';
  if(e.name==='NotReadableError')return 'Камера занята другим приложением. Закрой его и попробуй снова.';
  return 'Не удалось запустить камеру или трекинг. Попробуй обновить страницу в Chrome или Edge.';
}
async function toggleCamera() {
  if(mode==='camera'||mode==='request'){stop();return;}
  stop();
  if(document.hidden)return;
  if(!navigator.mediaDevices?.getUserMedia){say('status','Для камеры открой эту страницу напрямую по HTTPS. Пример доступен без камеры.');return;}
  const id=++run;mode='request';label('camera','Отменить');say('status','Жду разрешение на камеру…');
  try {
    const acquired=await navigator.mediaDevices.getUserMedia({video:{width:{ideal:960},height:{ideal:720},facingMode:'user'},audio:false});
    if(id!==run||document.hidden){stopTracks(acquired);return;}
    stream=acquired;ui.video.srcObject=acquired;
    acquired.getVideoTracks()[0]?.addEventListener('ended',()=>{if(id===run)stop('Доступ к камере отключён.');},{once:true});
    await ui.video.play();
    if(id!==run)return;
    mode='camera';label('camera','Выключить камеру');present(true);
    draw(ui.video,null);ui.snapshot.disabled=true;
    say('status','Настраиваю трекинг лица…');
    const vision=await getVision();if(id!==run)return;
    await vision.prepareLive();if(id!==run)return;
    if(source)useSource(source,vision);
    ui.snapshot.disabled=false;
    function loop(t) {
      if(id!==run)return;
      try {
        if(ui.video.readyState>=2){
          if(source&&t-lastDetect>=33&&ui.video.currentTime!==lastVideo){
            lastDetect=t;lastVideo=ui.video.currentTime;
            const next=vision.live(ui.video,t);
            if(next){
              const gap=t-lastSeen;
              if(detected&&gap<170){
                const jump=Math.hypot(next[1].x-detected[1].x,next[1].y-detected[1].y);
                const mix=jump>.075?.94:Math.min(.9,Math.max(.5,gap/60));
                for(let i=0;i<next.length;i++){detected[i].x+=(next[i].x-detected[i].x)*mix;detected[i].y+=(next[i].y-detected[i].y)*mix;}
              }else detected=next.map(p=>({x:p.x,y:p.y}));
              lastSeen=t;
            }else if(t-lastSeen>140)detected=null;
          }
          const visible=source&&detected&&t-lastSeen<200;
          draw(ui.video,visible?detected:null);
          say('status',!source?'Камера включена. Выбери фото для замены.':visible?(comparing?'Показан оригинал.':'Лицо отслеживается.'): 'Лицо не видно. Посмотри прямо на камеру.');
        }
        frame=requestAnimationFrame(loop);
      } catch (error) {console.error(error);stop(cameraError(error));}
    }
    frame=requestAnimationFrame(loop);
  }catch(error){if(id===run){console.error(error);stop(cameraError(error));}}
}
function loadLocal(url){
  return new Promise((resolve,reject)=>{
    const img=new Image();img.onload=()=>resolve(img);img.onerror=()=>reject(new Error('Не удалось открыть изображение.'));img.src=url;
  });
}
function scaleImage(input){
  const w=input.naturalWidth,h=input.naturalHeight;
  if(!w||!h||w*h>50_000_000)throw new Error('Фото слишком большое. Выбери изображение поменьше.');
  const ratio=Math.min(1,1000/Math.max(w,h)),x=document.createElement('canvas');
  x.width=Math.round(w*ratio);x.height=Math.round(h*ratio);x.getContext('2d').drawImage(input,0,0,x.width,x.height);
  return x;
}
function portrait(vision,input){
  const image=scaleImage(input),landmarks=vision.photo(image);
  if(!landmarks)throw new Error('Лицо не найдено. Выбери чёткое фото, где лицо видно спереди.');
  return {image,landmarks};
}
async function pick(file) {
  if(!file)return;
  const id=++revision;
  if(file.size>18*1024**2){say('photo-status','Фото больше 18 МБ. Выбери файл поменьше.');return;}
  let url;
  try {
    const b=new Uint8Array(await file.slice(0,16).arrayBuffer());if(id!==revision)return;
    if(!((b[0]===255&&b[1]===216&&b[2]===255)||
      [137,80,78,71,13,10,26,10].every((n,i)=>b[i]===n)||
      ([82,73,70,70].every((n,i)=>b[i]===n)&&[87,69,66,80].every((n,i)=>b[i+8]===n)))) {
      throw new Error('Выбери фото в формате JPG, PNG или WebP.');
    }
    ui['clear-photo'].disabled=false;say('photo-status','Ищу лицо на фото…');url=URL.createObjectURL(file);
    const input=await loadLocal(url);URL.revokeObjectURL(url);url=null;if(id!==revision)return;
    const vision=await getVision();if(id!==revision)return;
    const data=portrait(vision,input);if(id!==revision)return;
    useSource(data,vision);source=data;
    ui.preview.src=data.image.toDataURL('image/jpeg',.78);ui.preview.hidden=false;
    say('photo-status','Лицо найдено. Фото готово.');
  }catch(error){
    if(id!==revision)return;
    const friendly=/^(Фото|Выбери|Лицо|Не удалось открыть)/.test(error.message)?error.message:'Не получилось обработать фото. Попробуй снова.';
    say('photo-status',friendly+(source?' Используется предыдущее фото.':''));
    ui['clear-photo'].disabled=!source;
  }finally{if(url)URL.revokeObjectURL(url);}
}
async function toggleDemo(){
  if(mode==='demo'||mode==='demo-load'){stop();return;}
  stop();const id=++run;mode='demo-load';label('demo','Отменить пример');say('status','Загружаю пример…');
  try {
    const [vision,base,mask]=await Promise.all([getVision(),loadLocal('./demo-base.jpg'),loadLocal('./demo-mask.jpg')]);
    if(id!==run||document.hidden)return;
    const target=portrait(vision,base);
    useSource(source||portrait(vision,mask),vision);
    mode='demo';label('demo','Остановить пример');present(true);
    say('status','Пример из двух фото. Камера выключена.');
    const points=target.landmarks.map(p=>({x:p.x,y:p.y}));
    function loop(t) {
      if(id!==run)return;
      try {
        const a=0.045*Math.sin(t/1230),s=1.04+.017*Math.sin(t/1470),x=.019*Math.sin(t/1710),y=.012*Math.cos(t/1390);
        const sn=Math.sin(a), cs=Math.cos(a), ar=target.image.width/target.image.height;
        for(let i=0;i<points.length;i++){
          const p=target.landmarks[i],u=p.x-.5,v=p.y-.5;
          points[i].x=.5+s*(cs*u-sn*v/ar)+x;points[i].y=.5+s*(sn*u*ar+cs*v)+y;
        }
        draw(target.image,points,{angle:a,x,y,scale:s});
        frame=requestAnimationFrame(loop);
      }catch(error){console.error(error);stop('Не удалось показать пример. Попробуй обновить страницу.');}
    }
    frame=requestAnimationFrame(loop);
  }catch(error){if(id===run){console.error(error);stop('Не удалось загрузить пример. Обнови страницу или попробуй свою камеру.');}}
}
ui.camera.addEventListener('click',toggleCamera);
ui.demo.addEventListener('click',toggleDemo);
ui.photo.addEventListener('change',()=>{const f=ui.photo.files[0];ui.photo.value='';void pick(f);});
ui['clear-photo'].addEventListener('click',()=>{
  ++revision;source=null;detected=null;mesh?.setSource(null);
  ui.preview.removeAttribute('src');ui.preview.hidden=true;ui['clear-photo'].disabled=true;
  say('photo-status','Выбери фото с одним лицом анфас.');
  if(mode==='demo'||mode==='demo-load'){stop();void toggleDemo();}
});
ui.compare.addEventListener('click',()=>{
  comparing=!comparing;ui.compare.setAttribute('aria-pressed',String(comparing));
  label('compare',comparing?'Вернуть замену':'Показать оригинал');
});
ui.strength.addEventListener('input',()=>say('strength-value',ui.strength.value+'%'));
ui.snapshot.addEventListener('click',snap);
const stage=ui['stage-card'];
function expanded(){
  const on=document.fullscreenElement===stage||stage.classList.contains('is-expanded');
  ui.expand.setAttribute('aria-pressed',String(on));label('expand',on?'Свернуть окно':'Во весь экран');
}
ui.expand.addEventListener('click',async()=>{
  if(document.fullscreenElement===stage){await document.exitFullscreen();return;}
  if(stage.classList.contains('is-expanded')){stage.classList.remove('is-expanded');expanded();return;}
  if(stage.requestFullscreen){try{await stage.requestFullscreen();expanded();return;}catch{}}
  stage.classList.add('is-expanded');expanded();
});
document.addEventListener('fullscreenchange',expanded);
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&stage.classList.contains('is-expanded')){stage.classList.remove('is-expanded');expanded();}});

document.addEventListener('visibilitychange',()=>{if(document.hidden&&mode!=='off')stop();});
window.addEventListener('pagehide',()=>{if(mode!=='off')stop();});
present(false);
