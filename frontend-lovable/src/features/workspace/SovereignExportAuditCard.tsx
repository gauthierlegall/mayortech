import {useState} from 'react';
import {Download,RefreshCw} from 'lucide-react';
import {Button} from '@/components/ui/button';
import {useWorkspace} from './context';

export function SovereignExportAuditCard(){
 const {api,bootstrap}=useWorkspace();
 const [busy,setBusy]=useState(false),[error,setError]=useState('');
 const [verification,setVerification]=useState<{valid:boolean;total_entries:number}|null>(null);
 return <section className="space-y-3">
  <h2>Journal et export</h2>
  <p>Le journal enregistre les décisions et modifications que vous êtes autorisé à consulter.</p>
  <Button asChild variant="outline"><a href="#/parametres?section=audit">Ouvrir le journal</a></Button>
  {bootstrap?.access?.sovereign_export===true&&<>
   <div className="flex flex-wrap items-center gap-3">
    <Button variant="outline" disabled={busy} onClick={async()=>{
     setBusy(true);setError('');setVerification(null);
     try{setVerification(await api.verifyAuditChain());}
     catch(cause){setError(cause instanceof Error?cause.message:'Vérification indisponible.');}
     finally{setBusy(false);}
    }}><RefreshCw size={16}/>Vérifier le journal de recette</Button>
    <Button disabled={busy} onClick={async()=>{
     setBusy(true);setError('');
     try{await api.downloadSovereignExport();}
     catch(cause){setError(cause instanceof Error?cause.message:'Export indisponible.');}
     finally{setBusy(false);}
    }}><Download size={16}/>Télécharger l’archive de recette</Button>
   </div>
   {verification&&<p role="status">{verification.valid?'Contrôle réussi':'Le contrôle a détecté une incohérence'}. {verification.total_entries} entrées examinées.</p>}
   {error&&<p role="alert">{error}</p>}
  </>}
 </section>;
}

