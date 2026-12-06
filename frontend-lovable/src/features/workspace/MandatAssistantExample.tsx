import {useEffect,useState} from 'react';
import {Button} from '@/components/ui/button';
import {useWorkspace} from './context';
import {formatDate} from './model';

type Question = 'situation' | 'action';

export function MandatAssistantExample({projectId,onNavigate}:{
 projectId?:string;
 onNavigate:()=>void;
}){
 const {state}=useWorkspace();
 const [selected,setSelected]=useState(projectId??'');
 const [question,setQuestion]=useState<Question|null>(null);
 useEffect(()=>{
  setSelected(projectId??'');
  setQuestion(null);
 },[projectId]);
 const project=state.projects.find(item=>item.id===selected)??state.projects[0];
 if(!project)return <p className="assistant-example">Aucun dossier disponible pour cet exemple.</p>;
 const next=state.actions
  .filter(action=>action.projectId===project.id&&action.status!=='Terminé')
  .sort((left,right)=>(left.due||'9999').localeCompare(right.due||'9999'))[0];
 return <section className="assistant-example" aria-label="Exemple de consultation">
  <p>Consultez les informations enregistrées dans un dossier fictif.</p>
  <label>Dossier
   <select value={project.id} onChange={event=>{setSelected(event.target.value);setQuestion(null);}}>
    {state.projects.map(item=><option key={item.id} value={item.id}>{item.title}</option>)}
   </select>
  </label>
  <div className="assistant-example-questions">
   <Button variant="outline" aria-pressed={question==='situation'} onClick={()=>setQuestion('situation')}>Quelle est la situation du dossier ?</Button>
   <Button variant="outline" aria-pressed={question==='action'} onClick={()=>setQuestion('action')}>Quelle est la prochaine action ?</Button>
  </div>
  <div aria-live="polite">
   {question&&<div className="assistant-example-answer">
    {question==='situation'?<>
     <h3>Situation du dossier</h3>
     <p>{project.progress||project.description||'La situation n’est pas renseignée.'}</p>
    </>:<>
     <h3>Prochaine action</h3>
     {next?<><p>{next.title}</p><p>{[next.owner,formatDate(next.due,'',true)].filter(Boolean).join(' · ')}</p></>:<p>Aucune action en attente n’est renseignée.</p>}
    </>}
    <a href={'#/chantiers/'+encodeURIComponent(project.id)} onClick={onNavigate}>Voir le dossier source</a>
   </div>}
  </div>
  <p><a href="/connexion.html">Ouvrir mon espace privé</a> pour poser une question.</p>
 </section>;
}
