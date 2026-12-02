(function(root){
'use strict';
function apply(state,regionId,damage){
 if(!state||typeof regionId!=='string'||!regionId)return null;
 const amount=Number(damage);if(!Number.isFinite(amount)||amount<=0)return null;
 state.aiWorld=state.aiWorld&&typeof state.aiWorld==='object'?state.aiWorld:{};
 const map=state.aiWorld.regionDamage=state.aiWorld.regionDamage&&typeof state.aiWorld.regionDamage==='object'?state.aiWorld.regionDamage:{};
 const previous=Math.max(0,Number(map[regionId])||0);
 const current=Math.min(85,previous+Math.min(.12,Math.max(.001,amount*.02)));
 map[regionId]=Number(current.toFixed(4));
 return{previous,current,delta:current-previous,changed:Math.floor(previous/5)!==Math.floor(current/5)};
}
function decay(state,factor=.97){
 const map=state&&state.aiWorld&&state.aiWorld.regionDamage;if(!map||typeof map!=='object')return;
 const rate=Number.isFinite(factor)?Math.min(1,Math.max(0,factor)):.97;
 Object.keys(map).forEach(id=>{const value=Math.max(0,Number(map[id])||0)*rate;if(value<.1)delete map[id];else map[id]=Number(value.toFixed(4))});
}
const api={apply,decay};root.BattleDamage=api;if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
