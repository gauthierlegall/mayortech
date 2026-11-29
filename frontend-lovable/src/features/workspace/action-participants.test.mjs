import assert from 'node:assert/strict';
import test from 'node:test';
import {actionParticipantNames} from './action-participants.mjs';

test('participants use the scoped server payload rather than example or fallback names',()=>{
 assert.deepEqual(actionParticipantNames({items:[{id:'first',display_name:'Mila Nérac'},{id:'duplicate',display_name:'Mila Nérac'},{id:'second',display_name:'Jules Lorme'},{display_name:'Sans identifiant'}]}),['Mila Nérac','Jules Lorme']);
 assert.deepEqual(actionParticipantNames({participants:[{name:'Nom périmé'}]}),[]);
});
