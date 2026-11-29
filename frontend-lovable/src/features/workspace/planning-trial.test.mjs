import test from 'node:test';
import assert from 'node:assert/strict';
import {applyTrialDates,isPlanningTrial,loadTrialDates,clearTrialDates,saveTrialDates} from './planning-trial.mjs';

const action={id:'action',projectId:'dossier',start:'2026-11-25',due:'2026-11-27',fingerprint:'base',title:'Travaux',progress:35};
const room=()=>{const entries=new Map();return {getItem:key=>entries.get(key)??null,setItem:(key,value)=>entries.set(key,value)};};

test('only Mandat fictional workers and their general management can try edits in a tab',()=>{
 const session={authenticated:true,public_demo:true,actor:{tenant_id:'public-demo-mandat-ia'}};
 assert.equal(isPlanningTrial(session,'commission-3'),true);
 assert.equal(isPlanningTrial(session,'all'),true);
 assert.equal(isPlanningTrial(session,'elu-maire'),false);
 assert.equal(isPlanningTrial({...session,public_demo:false},'all'),false);
 assert.equal(isPlanningTrial({...session,actor:{tenant_id:'private'}},'all'),false);
});

test('a reopened view reads only the simulated dates and clear restores originals',()=>{
 const storage=room();
 saveTrialDates(storage,action,action,{startDate:'2026-11-27',dueDate:'2026-11-29',owner:'Ignored',progress:99});
 const dates=loadTrialDates(storage);
 assert.deepEqual(applyTrialDates(action,dates),{...action,start:'2026-11-27',due:'2026-11-29'});
 const rescheduled={...action,start:'2026-11-26',fingerprint:'new server version'};
 assert.equal(applyTrialDates(rescheduled,dates),rescheduled);
 assert.equal(applyTrialDates(action,loadTrialDates(room())),action);
 clearTrialDates(storage,['other']);assert.equal(loadTrialDates(storage).length,1);
 clearTrialDates(storage,['dossier']);assert.equal(loadTrialDates(storage).length,0);
});

test('stale views and reversed dates cannot replace a saved period',()=>{
 const storage=room();
 assert.throws(()=>saveTrialDates(storage,action,action,{startDate:'2026-11-27',dueDate:'2026-11-01'}));
 saveTrialDates(storage,action,action,{startDate:'',dueDate:'2026-11-27'});
 assert.throws(()=>saveTrialDates(storage,action,action,{startDate:'2026-11-27',dueDate:'2026-11-29'}),/changé/);
 const edited=applyTrialDates(action,loadTrialDates(storage));
 saveTrialDates(storage,action,edited,{startDate:action.start,dueDate:action.due});
 assert.equal(loadTrialDates(storage).length,0);
});
