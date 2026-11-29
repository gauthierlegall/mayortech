import {useId,useState} from 'react';
import {useQuery} from '@tanstack/react-query';
import {ChevronDown,Landmark} from 'lucide-react';
import {Button} from '@/components/ui/button';
import {useWorkspace} from '../workspace/context';
import {demoPeople} from '../workspace/DemoPersonSelect';
import './municipal-organigram-page.css';

interface Position {
 id:string;
 title:string;
 holder:string;
 position?:string;
 type:'executive'|'administration'|'commission'|'service'|'agent';
}
interface Topology {
 city:string;
 fictitious?:boolean;
 nodes:Position[];
 links:{source:string;target:string;type:string}[];
}

async function loadTopology(signal:AbortSignal):Promise<Topology>{
 const response=await fetch('/api/v1/municipal/organigram/topology',{signal});
 if(!response.ok)throw Error('L’organigramme ne peut pas être chargé.');
 const data=await response.json();
 if(data?.fictitious!==true||!Array.isArray(data.nodes)||!Array.isArray(data.links))throw Error('L’organigramme ne peut pas être affiché.');
 return data;
}

function OrganizationBranch({node,branches,current,ancestors=[]}:{
 node:Position;branches:Map<string,Position[]>;current?:string;ancestors?:string[];
}){
 const [expanded,setExpanded]=useState(true);
 const branchId=useId();
 const path=[...ancestors,node.id];
 const children=(branches.get(node.id)||[]).filter(child=>!path.includes(child.id));
 const title=node.title.replace(/^\d+\.\s+/, '');
 const isCommission=node.type==='commission';
 const isRoot=ancestors.length===0;
 const holder=node.holder?.replace(/\s+\(AGT-\d+\)$/, '').trim();
 const initials=holder?.split(/\s+/).slice(0,2).map(word=>Array.from(word)[0]).join('').toLocaleUpperCase('fr');
 const headline=node.position||title;
 const branchLabel=isCommission?`${children.length} ${children.length===1?'service':'services'}`:expanded?'Masquer l’équipe':'Voir l’équipe';
 return <li className={`municipal-chart-node municipal-chart-node--${node.type}`}>
  <div className="municipal-chart-position" aria-current={node.id===current?'true':undefined}>
   {isCommission&&<p className="municipal-chart-department">{title}</p>}
   <div className="municipal-chart-identity">
    {(isRoot||initials)&&<span className="municipal-chart-avatar" aria-hidden="true">{isRoot?<Landmark size={19}/>:initials}</span>}
    <div className="municipal-chart-person">
     {holder&&<strong>{holder}</strong>}
     {(!isCommission||node.position)&&<span>{headline}</span>}
    </div>
   </div>
   {children.length>0&&!isRoot&&<button type="button" className="municipal-chart-disclosure"
    aria-label={`${branchLabel} (${title})`} aria-expanded={expanded} aria-controls={branchId}
    onClick={()=>setExpanded(value=>!value)}>
    <span>{branchLabel}</span>
    <ChevronDown size={15} aria-hidden="true"/>
   </button>}
  </div>
  {children.length>0&&<ul id={branchId} role="list" hidden={!expanded} className={isRoot?'municipal-chart-poles':'municipal-chart-services'}>
   {children.map(child=><OrganizationBranch key={child.id} node={child} branches={branches} current={current} ancestors={path}/>)}
  </ul>}
 </li>;
}

function PublicOrganigram(){
 const {session,bootstrap,activeCommissionId}=useWorkspace();
 const {data,error,isPending,refetch}=useQuery({queryKey:['mandat','public-organigram'],queryFn:({signal})=>loadTopology(signal)});
 const positions=new Map(data?.nodes.map(node=>[node.id,node]));
 const parents=new Map<string,{source:string;type:string}>();
 for(const link of data?.links||[]){
  if(link.source===link.target||!positions.has(link.source)||!positions.has(link.target))continue;
  if(!parents.has(link.target)||link.type==='hierarchical')parents.set(link.target,link);
 }
 const branches=new Map<string,Position[]>();
 const roots:Position[]=[];
 for(const node of positions.values()){
  const parent=parents.get(node.id)?.source;
  if(!parent){roots.push(node);continue;}
  const peers=branches.get(parent)||[];
  peers.push(node);branches.set(parent,peers);
 }
 const current=demoPeople(session,bootstrap).find(person=>person.id===activeCommissionId)?.node_id;
 return <main className="content municipal-organigram-page">
  <div className="page-heading municipal-chart-heading"><div><h1>Organigramme</h1>{data?.city&&<p>{data.city}</p>}</div></div>
  {isPending&&<p role="status">Chargement de l’organigramme…</p>}
  {error&&<div className="form-error" role="alert">{error.message} <Button variant="link" onClick={()=>void refetch()}>Réessayer</Button></div>}
  {data&&(roots.length>0?<ul className="municipal-chart-roots" role="list" aria-label="Organisation municipale">
   {roots.map(node=><OrganizationBranch key={node.id} node={node} branches={branches} current={current}/>)}
  </ul>:<p>Aucun poste à afficher.</p>)}
 </main>;
}

export function MunicipalOrganigramPage(){
 const {session}=useWorkspace();
 if(session?.public_demo!==true)return <main className="content"><h1>Organigramme</h1><p>Cette vue est indisponible dans cet espace.</p></main>;
 return <PublicOrganigram/>;
}
