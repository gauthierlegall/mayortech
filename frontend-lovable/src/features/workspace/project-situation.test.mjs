import assert from 'node:assert/strict';
import test from 'node:test';
import { projectSituation } from './project-situation.mjs';

test('a stale or unapproved recap does not replace confirmed information', () => {
 const fact={id:'fact-1',field:'delivery_date',source_id:'source-1'};
 const older={id:'summary-1',status:'approved',stale:true};
 const draft={id:'summary-2',status:'draft'};
 const situation=projectSituation([draft,older],[fact]);
 assert.deepEqual(situation,{summary:null,facts:[fact]});
});

test('the current approved recap and its confirmed context remain available',()=>{
 const fact={field:'progress'};
 const verified={id:'summary-1',status:'approved',stale:false,coverage_stale:false};
 const draft={id:'summary-2',status:'draft'};
 assert.deepEqual(projectSituation([draft,verified],[fact]),{summary:verified,facts:[fact]});
 assert.equal(projectSituation([{...verified,coverage_stale:true}],[]).summary,null);
});
