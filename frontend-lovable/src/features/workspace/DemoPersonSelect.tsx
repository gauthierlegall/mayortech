import {useId} from 'react';
import './demo-person-select.css';

interface DemoPerson {id:string;name:string;title:string;node_id:string}

export function demoPeople(session:any,bootstrap:any):DemoPerson[]{
 if(session?.public_demo!==true||!Array.isArray(bootstrap?.demo_profiles))return [];
 return bootstrap.demo_profiles.filter((person:Partial<DemoPerson>|null):person is DemoPerson=>
  typeof person?.id==='string'&&Boolean(person.id.trim())&&
  typeof person.name==='string'&&Boolean(person.name.trim())&&
  typeof person.title==='string'&&Boolean(person.title.trim())&&
  typeof person.node_id==='string'&&Boolean(person.node_id.trim())
 );
}

export function DemoPersonSelect({people,value,busy,onChange}:{
 people:DemoPerson[];value:string;busy:boolean;onChange:(id:string)=>Promise<void>;
}){
 const id=useId();
 if(!people.length)return null;
 return <label className="demo-person-select" htmlFor={id}>
  <span id={id+'-label'}>Personne</span>
  <select id={id} aria-labelledby={id+'-label'} value={value} disabled={busy} onChange={event=>void onChange(event.target.value)}>
   {people.map(person=><option key={person.id} value={person.id}>{person.id==='all'?'DGS':person.title} · {person.name}</option>)}
  </select>
 </label>;
}
