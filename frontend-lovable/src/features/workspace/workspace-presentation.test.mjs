import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as presentation from './workspace-presentation.mjs';
import {initialPlanningMonth} from './planning-model.mjs';
import {demoAgendaDate} from './agenda-period.mjs';

const {workspaceOrganizationName,workspaceDisplayName,workspaceAggregateProfileLabel}=presentation;

const fixture = {demo:true,auth_required:false,actor:{tenant_id:'demo'}};
const protectedSession = {demo:true,auth_required:true,actor:{tenant_id:'private',actor_id:'agent'},account:{display_name:'Agent habilité'}};

test('public and local demonstration identify their fictional municipality and profile', () => {
 assert.equal(workspaceOrganizationName(fixture,'Profil de recette',{tenant_id:'demo',name:'Ancien exemple'}),'Keravel-sur-Rive');
 assert.equal(workspaceDisplayName(fixture,'Nora Delvaux',[]),'Nora Delvaux');
});

test('the private workspace keeps the authorized organization and active member', () => {
 assert.equal(workspaceOrganizationName(protectedSession,'Mairie privée',{tenant_id:'private',name:'Organisation API'}),'Mairie privée');
 assert.equal(workspaceOrganizationName(protectedSession,'',{tenant_id:'public',name:'Organisation périmée'}),'Votre collectivité');
 assert.equal(workspaceDisplayName(protectedSession,'Laurence Bernard',[]),'Agent habilité');
 assert.equal(workspaceDisplayName({auth_required:true,actor:{actor_id:'agent'}},'Laurence Bernard',[{id:'agent',name:'Agent habilité'}]),'Agent habilité');
});

test('a private member sees a profile label that describes their dossiers', () => {
 assert.equal(workspaceAggregateProfileLabel(protectedSession,'reader',false),'Dossiers attribués');
 assert.equal(workspaceAggregateProfileLabel(protectedSession,'editor',false),'Dossiers attribués');
 assert.equal(workspaceAggregateProfileLabel(protectedSession,'editor',true),'Tous mes dossiers');
});

test('the aggregate profile remains Direction Générale for the example and administrators', () => {
 assert.equal(workspaceAggregateProfileLabel({...fixture,public_demo:true},'visitor',true),'Direction Générale');
 assert.equal(workspaceAggregateProfileLabel(protectedSession,'admin',false),'Direction Générale');
});

test('the public Mandat scenario has a shared date within its planning period', () => {
 const demoSession={...fixture,public_demo:true,actor:{tenant_id:'public-demo-mandat-ia'}};
 const scenarioDay=presentation.municipalScenarioDay?.(demoSession);
 assert.equal(scenarioDay,'2026-11-23');
 assert.equal(initialPlanningMonth('#/planning',new Date(scenarioDay+'T12:00:00')), '2026-11');
 const examples=[{source_kind:'demo_calendar',project_id:'parvis',start:'2026-11-25T10:00:00+01:00'}];
 assert.equal(demoAgendaDate(examples,{today:scenarioDay,projectIds:new Set(['parvis']),includeUnassigned:false}),undefined);
 assert.ok('2026-11-27'>=scenarioDay,'The planned action remains eligible for upcoming deadlines.');
});

test('private and other workspaces keep their real calendar', () => {
 const scenarioDay=presentation.municipalScenarioDay;
 assert.equal(typeof scenarioDay,'function');
 assert.equal(scenarioDay({...protectedSession,public_demo:true,actor:{tenant_id:'public-demo-mandat-ia'}}),undefined);
 assert.equal(scenarioDay({...fixture,public_demo:true}),undefined);
 assert.equal(scenarioDay({...fixture,actor:{tenant_id:'public-demo-mandat-ia'}}),undefined);
 assert.equal(scenarioDay(null),undefined);
});

test('built-in presentation fixture uses illustrative places and people', () => {
 for (const file of ['./commissionConfig.ts','./TodayDashboardView.tsx','./GlobalPlanning.tsx']) {
  const source = readFileSync(new URL(file,import.meta.url),'utf8');
  assert.doesNotMatch(source,/Plougastel|Tinduff|Dominique Cap|29470/i);
 }
});
