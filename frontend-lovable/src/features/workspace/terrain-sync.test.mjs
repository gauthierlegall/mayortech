import assert from 'node:assert/strict';
import test from 'node:test';
import {readFieldReports, submitTerrainQueue} from './terrain-sync.mjs';

test('a valid empty server reply stays empty and invalid replies surface an error', () => {
 assert.deepEqual(readFieldReports({items:[],total:0}),{items:[],total:0});
 assert.throws(()=>readFieldReports({}),/constats/);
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
