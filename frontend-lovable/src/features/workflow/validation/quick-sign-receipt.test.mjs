import assert from 'node:assert/strict';
import test from 'node:test';
import {quickSignReceipt} from './quick-sign-receipt.mjs';

test('rejects server errors and receipts unrelated to the displayed dossier', () => {
 const plausible={status:'success',action:'signed',simulation:true,dossier_id:'DOSSIER-1',timestamp:'2026-11-22T12:00:00Z'};
 assert.equal(quickSignReceipt(false,plausible,'signed','DOSSIER-1'),null);
 assert.equal(quickSignReceipt(true,plausible,'signed','DOSSIER-2'),null);
 assert.equal(quickSignReceipt(true,{status:'success'},'signed','DOSSIER-1'),null);
 assert.equal(quickSignReceipt(true,{...plausible,simulation:false},'signed','DOSSIER-1'),null);
});

test('shows a confirmed simulation or return without a fabricated proof', () => {
 const receipt=quickSignReceipt(true,{status:'success',action:'signed',simulation:true,dossier_id:'DOSSIER-1',timestamp:'2026-11-22T12:00:00Z',teletransmission:{bordereau:'simulation'}},'signed','DOSSIER-1');
 assert.deepEqual(receipt,{decision:'signed',timestamp:'2026-11-22T12:00:00Z'});
 assert.deepEqual(quickSignReceipt(true,{status:'returned',action:'returned',simulation:true,dossier_id:'DOSSIER-1'},'returned','DOSSIER-1'),{decision:'returned',timestamp:null});
});
