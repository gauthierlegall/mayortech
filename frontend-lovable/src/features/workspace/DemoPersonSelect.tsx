import {useId} from 'react';
import {type DemoPerson} from './work-profile-model.mjs';
import './demo-person-select.css';

export {demoPeople} from './work-profile-model.mjs';

const shortTitles:Record<string,string>={all:'DGS','elu-maire':'Maire','commission-1':'Finances','commission-2':'Solidarités','commission-3':'Travaux','commission-4':'Culture'};

export function DemoPersonSelect({people,value,busy,compact,onChange}:{
 people:DemoPerson[];value:string;busy:boolean;compact:boolean;onChange:(id:string)=>Promise<void>;
}){
 const id=useId();
 if(!people.length)return null;
 return <label className="demo-person-select" htmlFor={id}>
  <span id={id+'-label'}>Personne</span>
  <select id={id} aria-labelledby={id+'-label'} value={value} disabled={busy} onChange={event=>void onChange(event.target.value)}>
   {people.map(person=><option key={person.id} value={person.id}>{compact?(shortTitles[person.id]??person.title):person.id==='all'?'DGS':person.title} · {compact?person.name.split(/\s+/)[0]:person.name}</option>)}
  </select>
 </label>;
}
