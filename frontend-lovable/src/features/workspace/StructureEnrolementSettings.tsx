import {ArrowRight,Users} from 'lucide-react';
import {Button} from '@/components/ui/button';
import {useWorkspace} from './context';

export function StructureEnrolementSettings(){
 const {session,state}=useWorkspace();
 return <section className="space-y-3">
  <h2>Adhésion à l’organisation</h2>
  {state.organization&&<p>{state.organization}</p>}
  {session?.public_demo?
   <Button asChild variant="outline"><a href="#/organigramme"><Users size={16} aria-hidden="true"/>Voir l’organigramme<ArrowRight size={16} aria-hidden="true"/></a></Button>:
   <>
    <p>Consultez les membres et traitez les demandes d’adhésion selon vos droits.</p>
    <Button asChild variant="outline"><a href="#/parametres?section=members"><Users size={16} aria-hidden="true"/>Membres et demandes<ArrowRight size={16} aria-hidden="true"/></a></Button>
   </>}
 </section>;
}

