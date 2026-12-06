import {Users} from 'lucide-react';
import {Button} from '@/components/ui/button';
import {useWorkspace} from './context';
import {MunicipalEnrollmentEditor} from './MunicipalEnrollmentEditor';

export function StructureEnrolementSettings(){
  const {session, bootstrap, refresh} = useWorkspace();
  const publicDemo = session?.public_demo === true;
  const professionalSession = session?.auth?.method === 'oidc';
  const localDemo = session?.demo === true && session?.auth_required === false;
  const canConfigure = !publicDemo && (professionalSession || localDemo) &&
    bootstrap?.role === 'admin' && bootstrap?.permissions?.organization?.write === true;
  const identity = `${session?.actor?.tenant_id ?? ''}:${session?.actor?.actor_id ?? ''}`;

  return <section className="muni-enroll" aria-label="Enrôlement municipal">
    <header className="muni-enroll__heading">
      <div>
        <h2>{canConfigure ? 'Configurer ma mairie' : 'Adhésion à l’organisation'}</h2>
        <p>{canConfigure ? 'Préparez vos services, vos circuits et vos accès avec l’assistant.' :
          'Consultez la structure de votre mairie et les accès selon vos droits.'}</p>
      </div>
      <Button asChild size="sm" variant="outline">
        <a href={publicDemo ? '#/organigramme' : '#/parametres?section=members'}>
          <Users size={16} aria-hidden="true"/>{publicDemo ? 'Voir l’organigramme' : 'Membres et demandes'}
        </a>
      </Button>
    </header>
    {canConfigure && <MunicipalEnrollmentEditor key={identity} onPublished={refresh}/>}
  </section>;
}

