import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {workspaceOrganizationName,workspaceDisplayName} from './workspace-presentation.mjs';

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

test('built-in presentation fixture uses illustrative places and people', () => {
 for (const file of ['./commissionConfig.ts','./TodayDashboardView.tsx','./GlobalPlanning.tsx']) {
  const source = readFileSync(new URL(file,import.meta.url),'utf8');
  assert.doesNotMatch(source,/Plougastel|Tinduff|Dominique Cap|29470/i);
 }
});
