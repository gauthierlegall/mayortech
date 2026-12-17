import assert from 'node:assert/strict';
import test from 'node:test';
import {fieldReportTitle, loadTerrainQueue, readFieldReports, saveTerrainQueue, submitTerrainQueue, terrainQueueStorageKey} from './terrain-sync.mjs';

test('a valid empty server reply stays empty and invalid replies surface an error', () => {
 assert.deepEqual(readFieldReports({items:[],total:0}),{items:[],total:0});
 assert.throws(()=>readFieldReports({}),/constats/);
});

test('a report title comes from the final first line unless a user names the report', () => {
 assert.equal(fieldReportTitle('Contrôle du cheminement provisoire\nLe passage reste accessible.'),
              'Contrôle du cheminement provisoire');
 assert.equal(fieldReportTitle('\r\n  Visite de constats \r\nÀ reprendre.','  Visite du 5 décembre  '),
              'Visite du 5 décembre');
 assert.equal(fieldReportTitle('X'.repeat(70)), 'X'.repeat(50));
 assert.equal(fieldReportTitle('\n  \r\n'), 'Constat terrain');
});

test('preserves a stable id, removes confirmed drafts and keeps the failed item for retry', async () => {
 const drafts=[{client_id:'draft-1'},{client_id:'draft-2'},{client_id:'draft-3'}];
 const sent=[],acknowledged=[];
 await assert.rejects(submitTerrainQueue(drafts,async item=>{
  sent.push(item.client_id);
  if(item.client_id==='draft-2')throw Error('network');
 },()=>true,item=>acknowledged.push(item.client_id)),/network/);
 assert.deepEqual(sent,['draft-1','draft-2']);
 assert.deepEqual(acknowledged,['draft-1']);
});

test('stops when the active account changes during a request', async () => {
 let authorized=true;
 const sent=[],acknowledged=[];
 await submitTerrainQueue([{client_id:'first'},{client_id:'second'}],async item=>{
  sent.push(item.client_id);
  authorized=false;
 },()=>authorized,item=>acknowledged.push(item.client_id));
 assert.deepEqual(sent,['first']);
 assert.deepEqual(acknowledged,[]);
});

test('terrain queue persists drafts cleanly per tenant and actor and ignores corrupt data', () => {
 const key = terrainQueueStorageKey('mairie-a', 'agent-1');
 assert.equal(key, 'mandat:terrain-queue:mairie-a:agent-1');
 assert.equal(terrainQueueStorageKey('', 'agent-1'), null);

 const store = new Map();
 const storage = {
  getItem: k => store.get(k) ?? null,
  setItem: (k, v) => store.set(k, v),
  removeItem: k => store.delete(k),
 };

 const drafts = [{client_id:'c1', project_id:'p1', detail:'Bordure descellée'}];
 saveTerrainQueue(storage, key, drafts);
 assert.deepEqual(loadTerrainQueue(storage, key), drafts);

 store.set(key, '{bad json');
 assert.deepEqual(loadTerrainQueue(storage, key), []);

 store.set(key, JSON.stringify([{client_id:'c1', project_id:'p1', detail:'ok'}, {invalid:true}]));
 assert.equal(loadTerrainQueue(storage, key).length, 1);

 saveTerrainQueue(storage, key, []);
 assert.equal(store.has(key), false);
});
