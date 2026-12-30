const assert=require('node:assert/strict');
global.window=global;
require('./nn_core.js');

const holder={};
const net=NN.get(holder,'brain',3,5,2,[.1,-.1]);
assert.equal(NN.ok(net,3,5,2),true);
assert.deepEqual(NN.predict(net,[0,0,0]).length,2);
const before=NN.predict(net,[1,0,-1]);
const error=NN.train(net,[1,0,-1],0,1,.03);
assert.ok(Number.isFinite(error));
assert.equal(net.steps,1);
assert.notDeepEqual(NN.predict(net,[1,0,-1]),before,'valid training should update the selected output');

const weights=net.W1.slice();
assert.equal(NN.train(net,[1,2,3],99,1,.03),0,'invalid action index must be ignored');
assert.equal(NN.train(net,[1,2,3],0,NaN,.03),0,'non-finite target must be ignored');
assert.deepEqual(net.W1,weights,'invalid samples must not mutate weights');

const bad={nin:3,nh:5,nout:2,W1:[],W2:[],b1:null,b2:[]};
const repaired=NN.get({brain:bad},'brain',3,5,2);
assert.notEqual(repaired,bad,'malformed saved network must be replaced');
assert.equal(NN.ok(repaired,3,5,2),true);

const poisoned=NN.make(2,3,1);
poisoned.W1[0]=NaN;
assert.equal(NN.ok(poisoned,2,3,1),false,'non-finite saved weights must be rejected');
assert.ok(NN.predict(NN.make(2,3,1),[Infinity,NaN]).every(Number.isFinite),'bad inputs must be neutralized');

const memory=[];
const sample=[1,2,3];
NN.remember(memory,{x:sample,k:0,t:.5},2);
sample[0]=99;
assert.equal(memory[0].x[0],1,'replay must keep an immutable input snapshot');
NN.remember(memory,{x:[0,0,0],k:1,t:-.2},2);
NN.remember(memory,{x:[1,1,1],k:0,t:.3},2);
assert.equal(memory.length,2,'replay memory must respect its capacity');
assert.equal(NN.replay(repaired,memory,5,.01),5);
assert.equal(NN.choose([NaN,2,1],null,0),1,'action selection must ignore invalid Q-values');
assert.equal(NN.choose([NaN],null,0),-1,'no finite action must return -1');
console.log('OK: neural network validation, safe updates, bounded replay and finite action selection');