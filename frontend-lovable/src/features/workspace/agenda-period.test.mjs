import assert from 'node:assert/strict';
import test from 'node:test';
import {demoAgendaDate} from './agenda-period.mjs';

const appointment=(start,project_id='a',status='confirmed')=>({start,project_id,status,source_kind:'demo_calendar'});
const options={today:'2026-12-05',projectIds:new Set(['a']),includeUnassigned:false};

test('demo agendas open on an upcoming appointment or most recent past one',()=>{
 const past=[appointment('2026-11-18'),appointment('2026-11-27T14:00:00+01:00')];
 assert.equal(demoAgendaDate(past,options),'2026-11-27');
 assert.equal(demoAgendaDate([...past,appointment('2027-01-02'),appointment('2027-01-01')],options),'2027-01-01');
});

test('demo agendas retain the current month if it contains an appointment',()=>{
 const events=[appointment('2026-11-27'),appointment('2026-12-01'),appointment('2027-01-01')];
 assert.equal(demoAgendaDate(events,options),undefined);
});

test('the starting period cannot reveal the schedule of another commission',()=>{
 const events=[appointment('2026-11-27','b'),appointment('2026-11-30',null),appointment('2026-12-06','a','cancelled'),{...appointment('2026-12-07'),source_kind:'ics'}];
 assert.equal(demoAgendaDate(events,options),undefined);
 assert.equal(demoAgendaDate(events,{...options,includeUnassigned:true}),'2026-11-30');
});
