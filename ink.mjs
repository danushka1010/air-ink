// Lightweight, local on-line handwriting recognizer. Stroke order and
// pen-up splits may differ from a model; relative shape matters most.
const library={
 A:"0,10 4,0 8,10|1.8,6 6.2,6",B:"0,10 0,0 5,0 7,1 7,3 5,5 0,5|5,5 7.5,6 8,8 6,10 0,10",
 C:"8,1 6,0 3,0 1,2 0,5 1,8 3,10 6,10 8,9",
 D:"0,10 0,0 4,0 7,1.7 8,5 7,8.3 4,10 0,10",
 E:"8,0 0,0 0,10 8,10|0,5 6.3,5",F:"0,10 0,0 8,0|0,4.8 6.4,4.8",
 G:"8,1 6,0 3,0 1,2 0,5 1,8 3,10 6,10 8,8.7 8,5.8 5,5.8",
 H:"0,0 0,10|8,0 8,10|0,5 8,5",
 I:["4,0 4,10|1,0 7,0|1,10 7,10","4,0 4,10"],
 J:"8,0 8,7 7,9 5,10 2,10 0,8",K:"0,0 0,10|8,0 0,5 8,10",
 L:"0,0 0,10 8,10",M:"0,10 0,0 4,5.5 8,0 8,10",
 N:"0,10 0,0 8,10 8,0",O:"4,0 6.5,.7 8,3 8.4,5 8,7 6.5,9.3 4,10 1.5,9.3 0,7 -.4,5 0,3 1.5,.7 4,0",
 P:"0,10 0,0 5,0 7,1 8,3 7,5 5,6 0,6",
 Q:"4,0 6.5,.7 8,3 8.4,5 8,7 6.5,9.3 4,10 1.5,9.3 0,7 -.4,5 0,3 1.5,.7 4,0|5.1,7.6 8.7,11",
 R:"0,10 0,0 5,0 7,1 8,3 7,5 5,5.8 0,5.8|4,5.7 8.4,10",
 S:"8,1 6,0 2,0 .5,1.3 0,3 1.5,4.2 6.5,5.8 8,7 7.5,9 6,10 2,10 0,9",
 T:"0,0 8,0|4,0 4,10",
 U:"0,0 0,6.8 .8,8.6 2.5,10 5.5,10 7.2,8.6 8,6.8 8,0",
 V:"0,0 4,10 8,0",W:"0,0 2,10 5,4 8,10 10,0",
 X:"0,0 8,10|8,0 0,10",Y:"0,0 4,5.6 8,0|4,5.6 4,10",
 Z:"0,0 8,0 0,10 8,10",
 А:"@A",Б:"8,0 0,0 0,10 5,10 7.3,9 8,7 7,5.4 5,4.6 0,4.6",В:"@B",
 Г:"8,0 0,0 0,10",Д:["0,11 0,8 1.5,8 2.5,6 3.4,0 7,0 7,8 9,8 9,11|0,8 9,8","0,11 0,8 2,8 4.5,0 7,8 9,8 9,11|0,8 9,8"],
 Е:"@E",Ё:"8,2 0,2 0,10 8,10|0,6 6.3,6|2,0 2.15,.15|5.5,0 5.7,.15",
 Ж:"5,0 5,10|0,0 4.8,5 0,10|10,0 5.2,5 10,10",
 З:"0,1 2,0 5.6,0 7.2,1.4 7.1,3.5 5,5 3.1,5|5,5 7.2,6.3 8,8 6.4,9.7 2.8,10 0,9",
 И:"0,0 0,10 8,0 8,10",
 Й:"0,2 0,10 8,2 8,10|2,0 3,1 5,1 6,0",
 К:"@K",Л:["0,10 1.5,9.1 2.5,6 4,0 8,0 8,10","0,10 4,0 8,10"],
 М:"@M",Н:"@H",О:"@O",П:"0,10 0,0 8,0 8,10",Р:"@P",С:"@C",Т:"@T",
 У:["0,0 4.9,6.1|8,0 4.9,6.1 3.7,8.6 2.4,10 .8,10","0,0 4.4,5.2 8,0|8,0 4.4,5.2 1.7,10"],
 Ф:"4.5,0 4.5,10|4.5,2 7.7,2.5 9,5 7.7,7.5 4.5,8 1.3,7.5 0,5 1.3,2.5 4.5,2",
 Х:"@X",Ц:"0,0 0,8 7,8 7,0|7,8 9,8 9,11",
 Ч:"0,0 0,3 .8,4.8 2.5,5.5 8,5.5|8,0 8,10",
 Ш:"0,0 0,10 10,10 10,0|5,0 5,10",
 Щ:"0,0 0,8.5 10,8.5 10,0|5,0 5,8.5|10,8.5 11.8,8.5 11.8,11.5",
 Ъ:"0,0 3,0 3,10 7,10 9,8.8 9.5,7 8,5.2 6.5,4.5 3,4.5",
 Ы:"0,0 0,10 4.6,10 6.5,8.8 7,7 6,5.4 4.6,4.6 0,4.6|10,0 10,10",
 Ь:"0,0 0,10 5,10 7,8.8 7.7,7 7,5.4 5,4.6 0,4.6",
 Э:"0,1 2,0 5,0 7,2 8,5 7,8 5,10 2,10 0,9|3,5 8,5",
 Ю:"0,0 0,10|0,5 3.2,5|7,0 9.4,1 11,3.4 11,6.6 9.4,9 7,10 4.8,9 3.2,6.6 3.2,3.4 4.8,1 7,0",
 Я:"8,10 8,0 3,0 1,1 0,3 1,5 3,5.8 8,5.8|4,5.8 0,10"
};
export const alphabets={ru:"АБВГДЕЁЖЗИЙКЛМНОПРСТУФХЦЧШЩЪЫЬЭЮЯ",en:"ABCDEFGHIJKLMNOPQRSTUVWXYZ"};
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
const hypot=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const parse=s=>s.split("|").map(stroke=>stroke.split(" ").map(pt=>{const [x,y]=pt.split(",").map(Number);return {x,y};}));
export function glyphPaths(letter){
 const key=String(letter).toUpperCase(),base=library[key];
 const value=typeof base==="string"&&base[0]==="@"?library[base.slice(1)]:base;
 return (Array.isArray(value)?value:value?[value]:[]).map(parse);
}
function cleanShape(strokes){
 return strokes.filter(Array.isArray).map(s=>s.filter(p=>Number.isFinite(p?.x)&&Number.isFinite(p?.y))).filter(s=>s.length);
}
function box(strokes){
 let x=Infinity,y=Infinity,b=-Infinity,c=-Infinity;
 for(const s of strokes)for(const p of s){x=Math.min(x,p.x);y=Math.min(y,p.y);b=Math.max(b,p.x);c=Math.max(c,p.y);}
 return {x,y,b,c,w:b-x,h:c-y,span:Math.max(b-x,c-y)};
}
function cloud(raw){
 const bounds=box(raw),d=bounds.span;
 if(!Number.isFinite(d)||d<=0)return null;
 const {w,h,x,y}=bounds, sx=Math.max(w,.23*d),sy=Math.max(h,.23*d);
 const points=[],ends=[];
 let length=0,dots=0;
 for(const s of raw){
   const n=s.map(p=>({x:(p.x-x-w/2)/sx,y:(p.y-y-h/2)/sy}));
   let run=0;
   for(let i=1;i<n.length;i++)run+=hypot(n[i-1],n[i]);
   length+=run;
   if(run<.055){dots++;points.push(n[0],n[0],n[0]);continue;}
   ends.push(n[0],n.at(-1));
   let left=0;const step=.042;
   points.push(n[0]);
   for(let i=1;i<n.length;i++){
     const a=n[i-1],b=n[i],len=hypot(a,b);
     if(len<1e-7)continue;
     while(left+step<=len){left+=step;points.push({x:a.x+(b.x-a.x)*left/len,y:a.y+(b.y-a.y)*left/len});}
     left-=len;
   }
   points.push(n.at(-1));
 }
 if(points.length>500)return null;
 return {points,ends,dots,length,aspect:clamp(Math.log(Math.max(w,.035*d)/Math.max(h,.035*d)),-2.8,2.8),strokes:raw.length};
}
function nearest(p,points){let best=1e9;for(const b of points){const dx=b.x-p.x,dy=b.y-p.y,v=dx*dx+dy*dy;if(v<best)best=v;}return Math.sqrt(best);}
function distance(a,b){
 let avg=0,worst=0;
 for(const p of a){const n=nearest(p,b);avg+=n;worst=Math.max(worst,n);}
 return avg/a.length*.84+worst*.16;
}
function score(a,b){
 const spatial=(distance(a.points,b.points)+distance(b.points,a.points))*.50;
 const aspect=.073*Math.min(1.35,Math.abs(a.aspect-b.aspect));
 const length=.026*Math.min(1.3,Math.abs(Math.log((a.length+.10)/(b.length+.10))));
 const ends=a.ends.length&&b.ends.length?Math.min(.05,(distance(a.ends,b.points)+distance(b.ends,a.points))*.12):0;
 const dot=.013*Math.min(2,Math.abs(a.dots-b.dots));
 return spatial+aspect+length+ends+dot;
}
const extra={"П":"0,10 .1,0 6,0 6.2,10","Ь":"0,0 0,10 3.5,10 5.3,9.5 6,8 5.5,6.5 4,5.6 0,5.6","Ы":"0,0 0,10 3.5,10 4.9,9.5 5.6,8.1 5,6.9 3.6,6 0,6|6.8,0 6.8,10",
 "J": "0,0 7,0|5,0 5,7 4.5,9 3,10 1,9.8 -.2,8",
 "Л": "0,10 1.7,0 6.6,0 6.6,10",
 "Щ": "0,0 0,10 8.8,10 8.8,11.5|4,0 4,10|7.9,0 7.9,10",
 "Ц": "0,0 0,10 7,10 7,11.5|6.1,0 6.1,10",
 "Ъ": "0,0 1.45,0 1.45,10 5.2,10 6.9,9 7.2,7.3 6.6,6.1 5,5.3 1.45,5.3",
 "Д": "-.8,11 -.8,9.5 7.5,9.5 7.5,11|.3,9.5 1.5,6 2.3,0 6,0 6,9.5",
 "Q": "3.5,0 1.5,.5 .2,2.5 0,5 .3,7.5 1.7,9.5 3.5,10 5.6,9.5 6.8,7.5 7,5 6.8,2.5 5.5,.5 3.5,0|4.2,7.9 6.7,10.6"
};
function templates(letter){
 const variants=[];
 for(const raw of [...glyphPaths(letter),...(extra[letter]?[parse(extra[letter])]:[])]){
  variants.push(cloud(raw));
  for(const rot of [-.13,.13])for(const scale of [.85,1.12]){
   variants.push(cloud(raw.map(s=>s.map(({x,y})=>{x=(x-4)*scale;y-=5;return {x:x*Math.cos(rot)-y*Math.sin(rot),y:x*Math.sin(rot)+y*Math.cos(rot)};}))));
  }
 }
 return variants.filter(Boolean);
}
const models=Object.fromEntries(Object.keys(library).map(l=>[l,templates(l)]));
export function recognize(raw,language="ru",take=4){
 const strokes=cleanShape(raw),bounds=box(strokes);
 if(!Number.isFinite(bounds.span)||bounds.span<.009)return [];
 const shape=cloud(strokes);
 if(!shape||shape.length<.44)return [];
 return [...(alphabets[language]??alphabets.ru)].map(letter=>({
   letter,score:Math.min(...models[letter].map(t=>score(shape,t)))
 })).sort((a,b)=>a.score-b.score).slice(0,take);
}
const vocab={
 ru:"ПРИВЕТ МИР КОТ КОШКА ПЁС ДОМ МОРЕ РЫБА РЫБЫ ОКЕАН РИФ ВОДА РЕКА ВОЛНА ЛОДКА КИТ АКУЛА ПАРУС ПАЛЕЦ КАМЕРА РУКА ДРУГ ДРУЗЬЯ ИГРА СЛОВО БУКВА СОЛНЦЕ ЛУНА НЕБО ЗВЕЗДА ОБЛАКО ВЕТЕР ДОЖДЬ СНЕГ ЛЕС ГОРА ЗЕМЛЯ КОСМОС ПЛАНЕТА ТРАВА ЛИСТ ДЕРЕВО ЦВЕТОК УТРО ВЕЧЕР ДЕНЬ НОЧЬ ЗАКАТ РАССВЕТ ЗИМА ВЕСНА ЛЕТО ОСЕНЬ ШКОЛА КЛАСС КНИГА ТЕТРАДЬ РУЧКА ЧАЙ КОФЕ ЯБЛОКО ГРУША БАНАН ПТИЦА СОБАКА ЛИСА ВОЛК МЕДВЕДЬ ЁЖ ЁЖИК ОЛЕНЬ ЗАЯЦ МАМА ПАПА БРАТ СЕСТРА СЕМЬЯ ХЛЕБ СЫР МОЛОКО СУП ПИЦЦА ГОРОД УЛИЦА МОСКВА МЕТРО ПОЕЗД МАШИНА САМОЛЁТ КОРАБЛЬ УДАЧА СПАСИБО ПОЖАЛУЙСТА ДА НЕТ ДАВАЙ ГОТОВО НОРМАЛЬНО ХОРОШО ПРИКОЛ СЕГОДНЯ ЗАВТРА ВЧЕРА ВРЕМЯ СКОРОСТЬ СЧАСТЬЕ СМЕХ УЛЫБКА ТИШИНА МУЗЫКА ЗВУК ЦВЕТ ЧЕРНИЛА ВОЗДУХ ПРИРОДА КАРТА АТЛАС",
 en:"HELLO WORLD CAT DOG FISH SHARK OCEAN WAVE WATER RIVER LAKE REEF SAIL SUN MOON CLOUD SKY STAR SNOW RAIN WIND TREE HOUSE HOME BOOK SCHOOL HAND FINGER CAMERA WORD LETTER SPACE AIR INK DRAW WRITE GAME HELLO FRIEND GOOD GREAT THANKS PLEASE YES NO HAPPY EARTH MUSIC SMILE CAR TRAIN BOAT BIRD APPLE PEAR MILK BREAKFAST TINY BIG COLOR RED GREEN BLUE BLACK WHITE TEST QUICK BROWN FOX"
};
export function wordsFor(slots,lang){
 const raw=slots.map(s=>s.letter).join("");
 if(!raw||raw.includes(" "))return [];
 const picks=[],dictionary=vocab[lang]?.split(" ")??[],exact=dictionary.includes(raw);
 for(const word of dictionary){
  if(exact&&!word.startsWith(raw))continue;
  if(word===raw||word.length<raw.length||word.length-raw.length>4)continue;
  let score=(word.length-raw.length)*.13,ok=true;
  for(let i=0;i<raw.length;i++){
   if(word[i]===raw[i])continue;
   const alt=slots[i].choices?.indexOf(word[i])??-1;
   if(alt<0){ok=false;break;}score+=.35+alt*.07;
  }
  if(ok&&score<1.02&&!picks.some(x=>x.word===word))picks.push({word,score});
 }
 return picks.sort((a,b)=>a.score-b.score||a.word.localeCompare(b.word)).slice(0,4).map(c=>c.word);
}
