/* Compact MLP (input -> tanh hidden layer -> linear outputs) with online learning.
   Shared by strategic, tactical and population AI. Plain arrays remain save-file compatible. */
(function(){'use strict';
const C=(v,a,b)=>Math.max(a,Math.min(b,v));
const finite=(v,fallback=0)=>Number.isFinite(v)?v:fallback;
const inputAt=(x,i)=>C(finite(Number(x&&x[i])),-5,5);
const rnd=()=>Math.random()*2-1;

/* make(nin, nh, nout, outBias): outBias provides initial action preferences. */
function make(nin,nh,nout,outBias){
  const n={nin,nh,nout,W1:[],b1:[],W2:[],b2:[],steps:0};
  const s1=Math.sqrt(1/nin),s2=Math.sqrt(1/nh);
  for(let i=0;i<nh*nin;i++)n.W1.push(rnd()*s1);
  for(let i=0;i<nh;i++)n.b1.push(0);
  for(let i=0;i<nout*nh;i++)n.W2.push(rnd()*s2*.15);
  for(let i=0;i<nout;i++)n.b2.push(outBias&&Number.isFinite(outBias[i])?outBias[i]:0);
  return n;
}
function ok(n,nin,nh,nout){
  if(!n||n.nin!==nin||n.nh!==nh||n.nout!==nout)return false;
  if(!Array.isArray(n.W1)||!Array.isArray(n.W2)||!Array.isArray(n.b1)||!Array.isArray(n.b2))return false;
  if(n.W1.length!==nin*nh||n.W2.length!==nout*nh||n.b1.length!==nh||n.b2.length!==nout)return false;
  return [n.W1,n.W2,n.b1,n.b2].every(a=>Array.from(a).every(Number.isFinite));
}
/* get reuses compatible saved weights and replaces only malformed or incompatible networks. */
function get(holder,key,nin,nh,nout,outBias){
  if(!holder||typeof holder!=='object')throw new TypeError('NN.get requires a state holder');
  if(!ok(holder[key],nin,nh,nout))holder[key]=make(nin,nh,nout,outBias);
  return holder[key];
}
function fwd(n,x){
  if(!n||!Array.isArray(n.W1)||!Array.isArray(n.W2)||!Array.isArray(n.b1)||!Array.isArray(n.b2))
    throw new TypeError('Invalid neural network');
  const h=new Array(n.nh),y=new Array(n.nout);
  for(let j=0;j<n.nh;j++){let a=finite(n.b1[j]);const o=j*n.nin;for(let i=0;i<n.nin;i++)a+=finite(n.W1[o+i])*inputAt(x,i);h[j]=Math.tanh(a)}
  for(let k=0;k<n.nout;k++){let a=finite(n.b2[k]);const o=k*n.nh;for(let j=0;j<n.nh;j++)a+=finite(n.W2[o+j])*h[j];y[k]=finite(a)}
  return {h,y};
}
const predict=(n,x)=>fwd(n,x).y;

/* One bounded SGD step for a selected Q-value. Invalid samples never mutate saved weights. */
function train(n,x,k,target,lr){
  if(!ok(n,n&&n.nin,n&&n.nh,n&&n.nout)||!Array.isArray(x)||!Number.isInteger(k)||k<0||k>=n.nout||!Number.isFinite(target))return 0;
  const multiplier=finite(window.NN&&window.NN.lrMul,1);
  const rate=finite(lr,.03)*multiplier;
  if(!(rate>0))return 0;
  lr=C(rate,0,.5);
  const f=fwd(n,x),err=C(target-f.y[k],-2,2);
  if(!Number.isFinite(err))return 0;
  const o2=k*n.nh,dh=new Array(n.nh);
  for(let j=0;j<n.nh;j++){dh[j]=err*n.W2[o2+j]*(1-f.h[j]*f.h[j]);n.W2[o2+j]+=lr*err*f.h[j]}
  n.b2[k]+=lr*err;
  for(let j=0;j<n.nh;j++){const o=j*n.nin,g=lr*dh[j];for(let i=0;i<n.nin;i++)n.W1[o+i]+=g*inputAt(x,i);n.b1[j]+=g}
  n.steps=(Number.isSafeInteger(n.steps)&&n.steps>=0?n.steps:0)+1;
  return err;
}

/* Bounded replay buffer; snapshots are copied so later state changes cannot rewrite experience. */
function remember(buf,item,cap){
  if(!Array.isArray(buf)||!item||!Array.isArray(item.x)||!Number.isInteger(item.k)||!Number.isFinite(item.t))return;
  const limit=Math.max(1,Math.floor(finite(cap,120)));
  buf.push({x:item.x.map((v)=>C(finite(Number(v)),-5,5)),k:item.k,t:item.t});
  if(buf.length>limit)buf.splice(0,buf.length-limit);
}
function replay(n,buf,count,lr){
  if(!Array.isArray(buf)||!buf.length||!Number.isFinite(count)||count<=0)return 0;
  let trained=0;
  for(let i=0;i<Math.min(1000,Math.floor(count));i++){
    const m=buf[Math.floor(Math.random()*buf.length)];
    if(m){const before=n.steps;train(n,m.x,m.k,m.t,lr);if(n.steps>before)trained++;}
  }
  return trained;
}
/* Epsilon-greedy action selection with an optional legality mask. */
function choose(q,allowed,eps){
  if(!Array.isArray(q))return -1;
  const idx=[];
  for(let i=0;i<q.length;i++)if(Number.isFinite(q[i])&&(!allowed||allowed(i)))idx.push(i);
  if(!idx.length)return -1;
  if(Math.random()<C(finite(eps),0,1))return idx[Math.floor(Math.random()*idx.length)];
  let best=idx[0];for(const i of idx)if(q[i]>q[best])best=i;
  return best;
}
window.NN={make,get,ok,fwd,predict,train,remember,replay,choose,C};
})();