import {CalendarDays,ExternalLink,Mail} from 'lucide-react';
import {Button} from '@/components/ui/button';
import {OUTLOOK_CALENDAR_URL,OUTLOOK_MAIL_URL} from './outlook-links';

export function OutlookLink({calendar=false,variant='default'}:{
 calendar?:boolean;
 variant?:'default'|'outline'|'link';
}){
 const Icon=calendar?CalendarDays:Mail;
 return <Button asChild variant={variant}>
  <a href={calendar?OUTLOOK_CALENDAR_URL:OUTLOOK_MAIL_URL} target="_blank" rel="noopener noreferrer" title="S’ouvre dans un nouvel onglet">
   <Icon size={16} aria-hidden="true"/>
   {calendar?'Ouvrir le calendrier Outlook':'Ouvrir Outlook'}<span className="sr-only"> (nouvel onglet)</span>
   <ExternalLink size={14} aria-hidden="true"/>
  </a>
 </Button>;
}
