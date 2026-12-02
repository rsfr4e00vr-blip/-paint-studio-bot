const assert=require('node:assert/strict');
const core=require('./military_map.js');
core.setEnv({GEO:{W:14940,H:10050}});
const paths=core.seaPassageCellPaths();
const required=['Датские проливы','Суэцкий канал','Босфор и Дарданеллы','Кильский канал','Гибралтар','Ормуз','Баб-эль-Мандеб','Малаккский пролив','Панамский канал'];
for(const name of required){
 const p=paths.find(x=>x.name===name);
 assert.ok(p&&p.cells.length>=2,'missing mapped sea passage: '+name);
 assert.ok(p.cells.every(i=>Number.isInteger(i)&&i>=0&&i<500*288),'passage outside navigation grid: '+name);
}
const point=i=>[(i%500)*2+1,Math.floor(i/500)*2+1];
for(const name of ['Датские проливы','Суэцкий канал','Босфор и Дарданеллы']){
 const passage=paths.find(x=>x.name===name),mask=new Uint8Array(500*288).fill(1);
 const waterDisk=center=>{
  const cx=center%500,cy=Math.floor(center/500);
  for(let y=-6;y<=6;y++)for(let x=-6;x<=6;x++)if(x*x+y*y<=36&&cx+x>=0&&cy+y>=0&&cx+x<500&&cy+y<288)mask[(cy+y)*500+cx+x]=0;
 };
 waterDisk(passage.cells[0]);waterDisk(passage.cells[passage.cells.length-1]);
 core.setMask(mask);core.fixSea(mask);
 const start=passage.cells[0],end=passage.cells[passage.cells.length-1];
 assert.ok(core.isWaterCell(start),'entry not water: '+name+' '+start);
 assert.ok(core.isWaterCell(end),'exit not water: '+name+' '+end);
 const route=core.findPath('sea',...point(start),...point(end),16);
 assert.ok(Array.isArray(route)&&route.length>=1,'ship path must exist through '+name+'; cells='+start+'->'+end+'; route='+JSON.stringify(route));
 const destination=point(end),last=route[route.length-1];
 assert.ok(Math.hypot(last[0]-destination[0],last[1]-destination[1])<3,'ship route must terminate at the requested sea passage exit: '+name);
}

// Enemy fleets must spawn in the main connected sea, never in isolated inland lakes.
{
 const mask=new Uint8Array(500*288).fill(1);
 // Main ocean basin, deliberately far from the isolated inland lake.
 for(let y=70;y<110;y++)for(let x=70;x<110;x++)mask[y*500+x]=0;
 for(let y=8;y<16;y++)for(let x=8;x<16;x++)mask[y*500+x]=0;
 core.setMask(mask);
 core.fixSea(mask);
 const inland=core.snap('sea',24,24,3,false);
 const ocean=core.snap('sea',24,24,100,true);
 assert.ok(inland>=0&&core.isWaterCell(inland),'test fixture must retain its isolated inland lake');
 assert.ok(ocean>=0&&core.isWaterCell(ocean),'main-ocean search must find navigable water');
 assert.notEqual(Math.floor(ocean/500),Math.floor(inland/500)) || assert.notEqual(ocean%500,inland%500);
 assert.ok(Math.hypot((ocean%500)-(inland%500),Math.floor(ocean/500)-Math.floor(inland/500))>20,
  'AI fleet placement must reject isolated inland water');
}

console.log('OK: Danish Straits, Suez Canal and Turkish Straits have continuous navigable ship corridors');
