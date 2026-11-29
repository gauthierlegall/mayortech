import {useEffect, useRef, useState} from 'react';
import {ArrowLeft, CheckCircle2, Clock} from 'lucide-react';
import {Button} from '@/components/ui/button';
import {MandatMonogram} from '@/components/MandatMonogram';
import {quickSignReceipt} from './quick-sign-receipt.mjs';

type Decision = 'signed' | 'returned';
type Dossier = {
 dossier_id: string;
 title: string;
 category?: string;
 signatory?: string;
 preview_text?: string;
 documents?: {name: string; size?: string}[];
 is_ready_for_mayor?: boolean;
 current_step?: string;
};

/** The router mounts this screen only in the local test environment. */
export function QuickSignPage({token}: {token?: string}) {
 return <QuickSignForm key={token || ''} token={token}/>;
}

function QuickSignForm({token}: {token?: string}) {
 const [dossier, setDossier] = useState<Dossier | null>(null);
 const [observation, setObservation] = useState('');
 const [failure, setFailure] = useState(token ? '' : 'Ouvrez le lien de validation de recette.');
 const [busy, setBusy] = useState(false);
 const [result, setResult] = useState<ReturnType<typeof quickSignReceipt>>(null);
 const pending = useRef(false);
 const active = useRef(false);
 const path = token ? `/api/v1/validation/quick-sign/${encodeURIComponent(token)}` : '';

 useEffect(() => {
  active.current = true;
  const controller = new AbortController();
  if (path) {
   void fetch(path, {cache: 'no-store', signal: controller.signal}).then(async response => {
    if (!response.ok) throw Error();
    const data = await response.json();
    if (typeof data?.dossier_id !== 'string' || !data.dossier_id || typeof data.title !== 'string') throw Error();
    if (!controller.signal.aborted) setDossier(data);
   }).catch(() => {
    if (!controller.signal.aborted) setFailure('Ce lien de recette est indisponible ou a expiré.');
   });
  }
  return () => { active.current = false; controller.abort(); };
 }, [path]);

 async function decide(decision: Decision) {
  if (!dossier || !path || pending.current || result) return;
  if (decision === 'returned' && !observation.trim()) {
   setFailure('Indiquez le motif obligatoire du renvoi.');
   return;
  }
  if (decision === 'signed' && dossier.is_ready_for_mayor === false) return;
  pending.current = true;
  setBusy(true);
  setFailure('');
  try {
   const response = await fetch(path, {
    method: 'POST',
    headers: {'Content-Type': 'application/json', 'X-Requested-With': 'Travaux'},
    body: JSON.stringify({decision, observation}),
   });
   const receipt = quickSignReceipt(response.ok, await response.json(), decision, dossier.dossier_id);
   if (!receipt) throw Error();
   if (active.current) setResult(receipt);
  } catch {
   if (active.current) setFailure('Le serveur n’a pas confirmé la décision. Réouvrez le lien pour vérifier le dossier.');
  } finally {
   pending.current = false;
   if (active.current) setBusy(false);
  }
 }

 const isPendingInstruction = dossier?.is_ready_for_mayor === false;

 return <main className="min-h-screen bg-[#F4F1EA] py-8 px-4 flex flex-col items-center justify-center font-sans">
  <div className="w-full max-w-[440px] space-y-4">
   <header className="flex items-center justify-between px-1">
    <div className="flex items-center gap-2">
     <MandatMonogram size={22}/>
     <span className="font-serif text-base font-normal tracking-tight text-[#171614]">Mandat.</span>
    </div>
    <span className="text-[10px] font-mono text-[#706B62] border border-[#DDD7CB] px-2 py-0.5 rounded-[2px] bg-[#FCFBF8]">
     Recette locale
    </span>
   </header>

   <section className="space-y-4 rounded-[4px] border border-[#DDD7CB] bg-[#FCFBF8] p-6 shadow-[0_1px_3px_rgba(23,22,20,0.04)] text-[#171614]">
    <div className="border-b border-[#DDD7CB] pb-3">
     <h1 className="font-serif text-lg font-normal text-[#171614]">Visa simulé</h1>
     <p className="text-[11px] text-[#706B62] mt-0.5 font-mono">Commune fictive de Keravel-sur-Rive</p>
    </div>

    {failure && (
     <div role="alert" className="p-3 bg-[#FAF0EE] border border-[#DDD7CB] rounded-[2px] text-xs text-[#A62A22]">
      {failure}
     </div>
    )}

    {!dossier && !failure && (
     <div role="status" className="py-8 text-center text-xs text-[#706B62]">
      Ouverture sécurisée du dossier…
     </div>
    )}

    {result ? (
     <div className="space-y-3 py-4 text-center" role="status">
      <div className="w-10 h-10 mx-auto rounded-full bg-[#EEF5F1] text-[#1E5A3B] flex items-center justify-center border border-[#DDD7CB]">
       <CheckCircle2 size={20} className="text-[#1E5A3B]" aria-hidden="true"/>
      </div>
      <div>
       <h2 className="font-serif text-base text-[#171614]">
        {result.decision === 'signed' ? 'Visa simulé confirmé par le serveur' : 'Renvoi simulé confirmé par le serveur'}
       </h2>
       <p className="text-xs text-[#706B62] mt-1 font-mono">
        Dossier de recette {dossier?.dossier_id}
       </p>
       {result.timestamp && (
        <p className="text-[11px] text-[#706B62] font-mono mt-1">
         {new Intl.DateTimeFormat('fr-FR', {dateStyle: 'full', timeStyle: 'medium'}).format(new Date(result.timestamp))}
        </p>
       )}
      </div>
     </div>
    ) : dossier && (
     <>
      <div className="space-y-1">
       <div className="flex items-center justify-between text-xs">
        <span className="font-mono font-medium text-[#16379E]">{dossier.dossier_id}</span>
        {dossier.category && <span className="text-[10px] text-[#706B62] font-mono">{dossier.category}</span>}
       </div>
       <h2 className="font-serif text-sm font-normal text-[#171614] leading-snug">{dossier.title}</h2>
      </div>

      {isPendingInstruction && (
       <div className="rounded-[4px] border border-[#DDD7CB] bg-[#FAF0EE] p-3 text-xs text-[#A62A22] space-y-1">
        <p className="font-semibold flex items-center gap-1.5 text-xs">
         <Clock size={13} />
         <span>En cours d'instruction technique</span>
        </p>
        <p className="text-[#4D4942] text-[11px] leading-relaxed">
         Le visa simulé devient disponible après les étapes d’instruction.
        </p>
       </div>
      )}

      {dossier.preview_text && (
       <details className="rounded-[2px] border border-[#DDD7CB] bg-[#F4F1EA]/50 p-2.5 text-xs space-y-2">
        <summary className="font-medium cursor-pointer text-[#171614] hover:text-[#16379E]">
         Lire le texte du projet d’acte
        </summary>
        <p className="whitespace-pre-wrap font-serif text-[12px] leading-relaxed text-[#171614] pt-2 border-t border-[#DDD7CB]">
         {dossier.preview_text}
        </p>
       </details>
      )}

      {!!dossier.documents?.length && (
       <div className="space-y-1.5 text-xs">
        <span className="text-[10px] font-semibold uppercase tracking-wider text-[#706B62]">
         Pièces associées ({dossier.documents.length})
        </span>
        <ul className="divide-y divide-[#DDD7CB] border border-[#DDD7CB] rounded-[2px] bg-[#FCFBF8]">
         {dossier.documents.map((doc, idx) => (
          <li key={idx} className="p-2 flex items-center justify-between text-[11px]">
           <span className="font-medium text-[#171614] truncate">{doc.name}</span>
           {doc.size && <span className="font-mono text-[#706B62] text-[10px]">{doc.size}</span>}
          </li>
         ))}
        </ul>
       </div>
      )}

      <label className="block space-y-1 text-xs">
       <span className="font-medium text-[#4D4942]">Observation ou motif de renvoi</span>
       <textarea
        value={observation}
        onChange={event => setObservation(event.target.value)}
        disabled={busy}
        maxLength={2000}
        rows={2}
        placeholder="Précisions éventuelles ou motif de renvoi..."
        className="w-full p-2.5 rounded-[2px] border border-[#DDD7CB] bg-[#FCFBF8] text-xs font-serif text-[#171614] focus:outline-none focus:border-[#16379E] resize-none"
       />
      </label>

       <div className="flex flex-wrap gap-2 pt-1" aria-busy={busy}>
        <Button
         disabled={busy || isPendingInstruction}
         onClick={() => void decide('signed')}
         className="bg-[#171614] hover:bg-[#2B2925] text-[#FCFBF8] text-xs font-medium px-4 py-2 rounded-[4px] cursor-pointer"
        >
         {busy ? 'Vérification…' : 'Simuler le visa'}
        </Button>
        <Button
         variant="outline"
         disabled={busy}
         onClick={() => void decide('returned')}
         className="border-[#DDD7CB] text-[#4D4942] hover:bg-[#FAF0EE] hover:text-[#A62A22] text-xs font-medium px-4 py-2 rounded-[4px] cursor-pointer"
        >
         Simuler un renvoi
        </Button>
       </div>
     </>
    )}

    <div className="pt-2 border-t border-[#DDD7CB]">
     <a href="#/workflows" className="inline-flex items-center gap-1.5 text-xs text-[#706B62] hover:text-[#171614] transition-colors">
      <ArrowLeft size={13}/>
      <span>Revenir aux circuits de validation</span>
     </a>
    </div>
   </section>
  </div>
 </main>;
}
