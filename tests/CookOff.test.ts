import assert from "node:assert/strict";
import test from "node:test";
import { COOK_RECOVERY_PENALTY_MS, DISHES, createCookProgress, makeSequence, scoreCookOrder, submitCookKey } from "../shared/src/cookOff";

test("cook-off sequences are deterministic and use only WASD",()=>{
 const a=makeSequence(42,12); assert.deepEqual(a,makeSequence(42,12)); assert.equal(a.length,12); assert.ok(a.every(k=>"WASD".includes(k)));
});
test("cook-off input progression tracks mistakes, combo and fair scoring",()=>{
 const expected=makeSequence(3,3); let p=createCookProgress(expected);
 p=submitCookKey(p,expected[0]!,0).progress;
 p=submitCookKey(p,"W"===expected[1]?"A":"W",120).progress; assert.equal(p.combo,0); assert.equal(p.mistakes,1);
 p=submitCookKey(p,expected[1]!,240).progress; p=submitCookKey(p,expected[2]!,360).progress;
 assert.equal(p.index,3); assert.equal(p.bestCombo,2);
 assert.ok(scoreCookOrder(DISHES[0]!,p,20)>0);
});

test("wrong directions never advance, break combos, and recover on the third consecutive mistake",()=>{
 let p=createCookProgress(["W","A"]);
 const one=submitCookKey(p,"S",0); p=one.progress;
 assert.equal(one.accepted,true); assert.equal(one.correct,false); assert.equal(p.index,0); assert.equal(p.consecutiveMistakes,1);
 const two=submitCookKey(p,"D",120); p=two.progress;
 assert.equal(p.index,0); assert.equal(p.consecutiveMistakes,2);
 const three=submitCookKey(p,"S",240); p=three.progress;
 assert.equal(three.recoveryStarted,true); assert.equal(p.index,0); assert.equal(p.recoveryUntilMs,240+COOK_RECOVERY_PENALTY_MS);
 const duringRecovery=submitCookKey(p,"W",300);
 assert.equal(duringRecovery.accepted,false); assert.equal(duringRecovery.recovering,true); assert.equal(duringRecovery.progress.index,0);
 const afterRecovery=submitCookKey(p,"W",p.recoveryUntilMs);
 assert.equal(afterRecovery.correct,true); assert.equal(afterRecovery.progress.index,1); assert.equal(afterRecovery.progress.consecutiveMistakes,0);
});

test("rapid W-A-S-D spam cannot race through a sequence or buffer recovery inputs",()=>{
 let p=createCookProgress(["W","A","S","D","W"]);
 let recoveryUntil=0;
 for(let timestamp=0;timestamp<5000;timestamp+=30){
  const key=(["W","A","S","D"] as const)[Math.floor(timestamp/30)%4]!;
  const result=submitCookKey(p,key,timestamp);
  p=result.progress;
  if(result.recoveryStarted) recoveryUntil=p.recoveryUntilMs;
 }
 assert.ok(recoveryUntil>0,"spam should trigger the recovery penalty");
 assert.ok(p.index< p.expected.length,"rapid direction spam must not complete the sequence");
 const untouched=p.index;
 const recoveryInput=submitCookKey(p,"D",4990);
 assert.equal(recoveryInput.accepted,false);
 assert.equal(recoveryInput.progress.index,untouched);
});

test("the last correct direction advances to the completed state automatically",()=>{
 let p=createCookProgress(["D"]);
 const finalInput=submitCookKey(p,"D",0);
 assert.equal(finalInput.correct,true);
 assert.equal(finalInput.progress.index,finalInput.progress.expected.length);
});
