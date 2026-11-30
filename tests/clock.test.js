import test from "node:test";
import assert from "node:assert/strict";
import { lobby } from "./map-harness.js";

test("TTimers publié par F8 : handles croissants, alias, délai 0 synchrone et période minimale 1", () => {
  for (const baseline of [true, false]) {
    const h = lobby({ baseline });
    h.block(`events=[]; let first=setTickTimeout(()=>events.push('maintenant')); events.push(first);
      let a=setTickInterval(()=>events.push('a')); let b=setTickInterval(()=>events.push('b'),0);
      let c=setTickTimeout(()=>events.push('c'),2);`);
    assert.deepEqual(structuredClone(h.ctx.events), ["maintenant", 1]);
    assert.deepEqual(Object.keys(h.ctx.TTimers), ["2", "3", "4"]);
    assert.equal(h.ctx.clearTickInterval, h.ctx.clearTickTimeout);
    h.ticks(1);
    h.block("clearTickTimeout(a)");
    h.ticks(1);
    h.block("clearTickInterval(b)");
    h.ticks(4);
    assert.deepEqual(structuredClone(h.ctx.events), ["maintenant", 1, "a", "b", "b", "c"]);
    assert.equal(Object.keys(h.ctx.TTimers).length, 0);
  }
});
test("un rappel peut annuler le suivant, s'annuler lui-même et en programmer un autre", () => {
  const h = lobby();
  h.block(`events=[]; let a=setTickInterval(()=>{events.push('a');clearTickInterval(a);clearTickTimeout(b);
    setTickTimeout(()=>events.push('sync'),0);setTickTimeout(()=>events.push('nouveau'),1);},2);
    let b=setTickTimeout(()=>events.push('annulé'),2); setTickTimeout(()=>events.push('après'),2);`);
  h.ticks(2);
  assert.deepEqual(structuredClone(h.ctx.events), ["a", "sync", "après"]);
  h.ticks(3);
  assert.deepEqual(structuredClone(h.ctx.events), ["a", "sync", "après", "nouveau"]);
  assert.equal(h.status().timers, 0);
});
test("un bloc en erreur n'affame pas les autres rappels ni le tick suivant", () => {
  const h = lobby();
  h.block(`steps=0; setTickTimeout(()=>{throw Error('immédiat')});
    let fail=setTickInterval(()=>{throw Error('panne')}); setTickInterval(()=>steps++);`);
  h.ticks(10);
  assert.equal(h.ctx.steps, 10);
  assert.equal(h.args("log").length, 1);
  assert.equal(h.args("broadcastMessage").length, 0);
  h.ctx.onClose();
  assert.deepEqual(Object.keys(h.ctx.TTimers), []);
  h.ticks(5);
  assert.equal(h.ctx.steps, 10);
});
