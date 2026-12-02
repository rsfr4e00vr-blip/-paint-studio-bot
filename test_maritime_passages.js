const assert=require('node:assert/strict');
const core=require('./military_map.js');
core.setEnv({GEO:{W:14940,H:10050}});
const paths=core.seaPassageCellPaths();
for(const name of ['Датские проливы','Суэцкий канал','Босфор и Дарданеллы','Кильский канал','Гибралтар','Ормуз','Малаккский пролив']){
 const p=paths.find(x=>x.name===name);
 assert.ok(p&&p.cells.length>=2,'missing mapped sea passage: '+name);
 assert.ok(p.cells.every(i=>Number.isInteger(i)&&i>=0&&i<500*288),'passage outside navigation grid: '+name);
}
const mask=new Uint8Array(500*288).fill(1);
const suez=paths.find(x=>x.name==='Суэцкий канал').cells;
const waterDisk=center=>{
 const cx=center%500,cy=Math.floor(center/500);
 for(let y=-5;y<=5;y++)for(let x=-5;x<=5;x++)if(x*x+y*y<=25&&cx+x>=0&&cy+y>=0&&cx+x<500&&cy+y<288)mask[(cy+y)*500+cx+x]=0;
};
waterDisk(suez[0]);waterDisk(suez[suez.length-1]);
core.setMask(mask);
core.fixSea(mask);
const start=suez[0],end=suez[suez.length-1];
const point=i=>[(i%500)*2+1,Math.floor(i/500)*2+1];
const route=core.findPath('sea',...point(start),...point(end),4);
assert.ok(route&&route.length>=2,'ship path must cross the Suez corridor');
console.log('OK: Danish, Suez, Turkish and other strategic sea passages are mapped; a ship can route through the Suez test corridor');
