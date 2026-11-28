import type { Language } from '../types';

/** Typed copy for the organizer reminder manager. Guest-facing opt-out copy lives
 * in PublicInvitationPage because it is part of the invitation experience. */
export interface ReminderStrings {
  eyebrow: string;
  title: string;
  subtitle: string;
  selectEvent: string;
  noEvents: string;
  loadError: string;
  queued: string;
  sent: string;
  delivered: string;
  failed: string;
  cancelled: string;
  attempts: string;
  queueButton: string;
  queueing: string;
  queuedToast: string;
  schedulesTitle: string;
  schedulesSubtitle: string;
  guestAudience: string;
  organizerAudience: string;
  enabled: string;
  channel: string;
  timing: string;
  sendTime: string;
  subjectEn: string;
  subjectRw: string;
  bodyEn: string;
  bodyRw: string;
  save: string;
  saving: string;
  edit: string;
  close: string;
  savedToast: string;
  daysBefore: string;
  daysAfter: string;
  sameDay: string;
  jobsTitle: string;
  jobsSubtitle: string;
  allStatuses: string;
  recipient: string;
  reminder: string;
  status: string;
  retryCount: string;
  dueAt: string;
  lastError: string;
  noJobs: string;
  noSchedules: string;
  honestNote: string;
}

const en: ReminderStrings = {
  eyebrow: 'Smart Reminders',
  title: 'Reminder Center',
  subtitle: 'Schedule bilingual guest and organizer reminders from real event data. Every job and delivery attempt is recorded.',
  selectEvent: 'Select event',
  noEvents: 'Create an event first, then configure its reminders.',
  loadError: 'Reminder data could not be loaded.',
  queued: 'Queued',
  sent: 'Sent',
  delivered: 'Delivered',
  failed: 'Failed',
  cancelled: 'Cancelled',
  attempts: 'Attempts',
  queueButton: 'Queue due reminders',
  queueing: 'Queueing...',
  queuedToast: 'Reminder jobs are queued. Delivery depends on configured providers.',
  schedulesTitle: 'Schedules',
  schedulesSubtitle: 'Edit timing, channel and EN/RW message templates. Times use the event timezone.',
  guestAudience: 'Guest',
  organizerAudience: 'Organizer',
  enabled: 'Enabled',
  channel: 'Channel',
  timing: 'Timing',
  sendTime: 'Send time',
  subjectEn: 'Subject (English)',
  subjectRw: 'Subject (Kinyarwanda)',
  bodyEn: 'Message (English)',
  bodyRw: 'Message (Kinyarwanda)',
  save: 'Save',
  saving: 'Saving...',
  edit: 'Edit template',
  close: 'Close',
  savedToast: 'Reminder schedule updated.',
  daysBefore: 'days before',
  daysAfter: 'days after',
  sameDay: 'event day',
  jobsTitle: 'Delivery queue',
  jobsSubtitle: 'Idempotent jobs with retry history. No delivery is claimed without provider confirmation.',
  allStatuses: 'All statuses',
  recipient: 'Recipient',
  reminder: 'Reminder',
  status: 'Status',
  retryCount: 'Tries',
  dueAt: 'Due at',
  lastError: 'Last error',
  noJobs: 'No jobs match this filter yet.',
  noSchedules: 'No schedules yet. Open an event to create the default bilingual schedules.',
  honestNote: 'Channels without configured credentials fail visibly. In-app reminders are delivered inside this platform.',
};

const rw: ReminderStrings = {
  eyebrow: 'Imenyesha ry’Ubwenge',
  title: 'Ikigo cy’Imenyesha',
  subtitle: 'Teganya imenyesha ry’abatumirwa n’abategura ibirori bishingiye ku makuru y’ibirori nyabyo. Buri kazi n’igeragezo byandikwa.',
  selectEvent: 'Hitamo igikorwa',
  noEvents: 'Banza urehe igikorwa, hanyuma uteganye imenyesha ryacyo.',
  loadError: 'Amakuru y’imenyesha ntabashije kuboneka.',
  queued: 'Zimirimo',
  sent: 'Zoherejwe',
  delivered: 'Zagezwe',
  failed: 'Zananiwe',
  cancelled: 'Zahagaritswe',
  attempts: 'Igerageza',
  queueButton: 'Teganya imenyesha rikwiye',
  queueing: 'Birimo guteganywa...',
  queuedToast: 'Imirimo y’imenyesha yateguwe. Kuzigerana biterwa n’abatanga serivisi bashyizweho.',
  schedulesTitle: 'Gahunda',
  schedulesSubtitle: 'Hindura igihe, inzira n’ubutumwa mu Cyongereza na Kinyarwanda. Igihe gikurikira icy’ikirori.',
  guestAudience: 'Umutumirwa',
  organizerAudience: 'Utegura',
  enabled: 'Ikora',
  channel: 'Inzira',
  timing: 'Igihe',
  sendTime: 'Igihe cyo kohereza',
  subjectEn: 'Umutwe (Icyongereza)',
  subjectRw: 'Umutwe (Kinyarwanda)',
  bodyEn: 'Ubutumwa (Icyongereza)',
  bodyRw: 'Ubutumwa (Kinyarwanda)',
  save: 'Bika',
  saving: 'Birimo kubikwa...',
  edit: 'Hindura ubutumwa',
  close: 'Funga',
  savedToast: 'Gahunda y’imenyesha yavuguruwe.',
  daysBefore: 'iminsi mbere',
  daysAfter: 'iminsi nyuma',
  sameDay: 'uwu munsi',
  jobsTitle: 'Ihuriro ry’oherezi',
  jobsSubtitle: 'Imirimo idasubirwamo n’amateka yo kongera kugerageza. Nta kohereza kwemezwa nta kimenyetso kiva kuri mwandoro.',
  allStatuses: 'Zose',
  recipient: 'Uyakiriye',
  reminder: 'Imenyesha',
  status: 'Imiterere',
  retryCount: 'Ingero',
  dueAt: 'Igihe ntarengwa',
  lastError: 'Ikosa rya nyuma',
  noJobs: 'Nta mirimo ihuye n’iyi milteri.',
  noSchedules: 'Nta gahunda iriho. Fungura igikorwa kugira haremwe gahunda y’ibanze.',
  honestNote: 'Inzira zidafite uburenganzira bw’abatanga serivisi zinanirwa zigaragara. Imenyesha ry’imbere rigera muri uru rubuga.',
};

const fr: ReminderStrings = {
  eyebrow: 'Rappels intelligents',
  title: 'Centre de rappels',
  subtitle: 'Planifiez des rappels bilingues pour les invités et les organisateurs à partir de données réelles. Chaque tâche et tentative est enregistrée.',
  selectEvent: 'Choisir un événement',
  noEvents: 'Créez d’abord un événement, puis configurez ses rappels.',
  loadError: 'Les données de rappel n’ont pas pu être chargées.',
  queued: 'En file',
  sent: 'Envoyés',
  delivered: 'Livrés',
  failed: 'Échoués',
  cancelled: 'Annulés',
  attempts: 'Tentatives',
  queueButton: 'Planifier les rappels dus',
  queueing: 'Planification...',
  queuedToast: 'Les tâches sont en file. La livraison dépend des fournisseurs configurés.',
  schedulesTitle: 'Plannings',
  schedulesSubtitle: 'Modifiez le délai, le canal et les modèles EN/RW. Les heures suivent le fuseau de l’événement.',
  guestAudience: 'Invité',
  organizerAudience: 'Organisateur',
  enabled: 'Activé',
  channel: 'Canal',
  timing: 'Délai',
  sendTime: 'Heure d’envoi',
  subjectEn: 'Objet (anglais)',
  subjectRw: 'Objet (kinyarwanda)',
  bodyEn: 'Message (anglais)',
  bodyRw: 'Message (kinyarwanda)',
  save: 'Enregistrer',
  saving: 'Enregistrement...',
  edit: 'Modifier le modèle',
  close: 'Fermer',
  savedToast: 'Planning de rappel mis à jour.',
  daysBefore: 'jours avant',
  daysAfter: 'jours après',
  sameDay: 'jour même',
  jobsTitle: 'File de livraison',
  jobsSubtitle: 'Tâches idempotentes avec historique de reprises. Aucune livraison n’est déclarée sans confirmation du fournisseur.',
  allStatuses: 'Tous les statuts',
  recipient: 'Destinataire',
  reminder: 'Rappel',
  status: 'Statut',
  retryCount: 'Essais',
  dueAt: 'Échéance',
  lastError: 'Dernière erreur',
  noJobs: 'Aucune tâche ne correspond à ce filtre.',
  noSchedules: 'Aucun planning. Ouvrez un événement pour créer les plannings bilingues par défaut.',
  honestNote: 'Les canaux sans identifiants configurés échouent visiblement. Les rappels internes sont livrés dans cette plateforme.',
};

export const REMINDER_STRINGS = { en, rw, fr } satisfies Record<Language, ReminderStrings>;

export function reminderStrings(lang: Language): ReminderStrings {
  return REMINDER_STRINGS[lang] || en;
}
