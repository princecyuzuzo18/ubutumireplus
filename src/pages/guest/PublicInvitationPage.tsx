import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { jsPDF } from 'jspdf';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  Calendar,
  CalendarPlus,
  CheckCircle2,
  Clock,
  Download,
  ExternalLink,
  FileText,
  HeartHandshake,
  Mail,
  MapPin,
  Minus,
  Phone,
  Plus,
  Printer,
  QrCode,
  Sparkles,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { BrandLogo } from '../../components/BrandLogo';
import { InvitationCanvas } from '../../components/InvitationCanvas';
import { HeritageBand, HeritageCorner } from '../../components/heritage/HeritageMotifs';
import { LanguageSwitcher } from '../../components/LanguageSwitcher';
import { useLanguage } from '../../contexts/LanguageContext';
import { useToast } from '../../contexts/ToastContext';
import { apiRequest } from '../../services/api';
import { isWeddingCategorySlug, resolveInvitationTheme } from '../../utils/invitationThemes';
import { formatEventDateTime, icsEscape, toIcsUtc, zonedDateTimeToDate } from '../../utils/timezone';

const GUEST_TEXT = {
  en: {
    loading: 'Preparing your personal invitation...',
    notFoundTitle: 'Invitation Not Found',
    notFoundBody: 'This invitation link may have been updated or replaced by the event organizer.',
    returnHome: 'Return Home',
    kicker: 'Personal Invitation',
    openCoverBtn: 'Open Invitation',
    dear: 'Dear',
    greetingLine1: 'You are warmly invited to celebrate this special occasion with us.',
    greetingLine2: 'We would be delighted to have you join us.',
    hostedBy: 'Hosted by',
    date: 'Date',
    time: 'Time',
    venue: 'Venue',
    openMaps: 'Get Directions (Google Maps)',
    dressCode: 'Dress Code',
    addToCalendar: 'Add to Calendar (.ics)',
    printInvitation: 'Print Invitation',
    countdownTitle: 'Countdown to Celebration',
    days: 'Days',
    hours: 'Hours',
    mins: 'Min',
    secs: 'Sec',
    programmeTitle: 'Event Programme',
    galleryTitle: 'Celebration Gallery',
    contactTitle: 'Event Coordinator & Contact',
    gatePass: 'Personal QR Entry Pass',
    allowance: 'Authorized capacity',
    guestUnit: 'attendee(s)',
    qrPendingTitle: 'QR Pass Pending Confirmation',
    qrPendingBody: 'Confirm your attendance below to activate your personal entry QR code.',
    viewQrPass: 'View My QR Invitation',
    downloadQr: 'Download QR Code',
    downloadPassPng: 'Download Invitation Card (PNG)',
    downloadPassPdf: 'Download Invitation Pass (PDF)',
    rsvpTitle: 'RSVP & Attendance Confirmation',
    rsvpDisabled: 'Online RSVP responses are currently closed for this event.',
    deadlinePassed: 'The RSVP deadline has passed. Contact the organizer for updates.',
    respondBy: 'Please respond by',
    rsvpButton: 'RSVP / Confirm Attendance',
    updateRsvpButton: 'Update My RSVP',
    q1: 'Will you attend this event?',
    optYes: 'Yes, I will attend.',
    optNo: 'No, I cannot attend.',
    optMaybe: 'I am not sure yet.',
    q2: 'How many people will attend with you?',
    singlePersonNotice: 'You are invited for one person only.',
    accompanyingCountLabel: 'Accompanying guests',
    totalPartyLabel: 'Total party size',
    q3: 'Names of accompanying guests',
    q3Optional: '(optional)',
    q3Required: '(required)',
    accompanyingGuestPlaceholder: 'Full name of accompanying guest',
    q4: 'Additional message to the organizer (optional)',
    messagePlaceholder: 'Warm wishes, arrival note, or special requests...',
    q5: 'Contact phone number',
    phonePlaceholder: '+250 788 ...',
    dietaryLabel: 'Dietary notes (optional)',
    dietaryPlaceholder: 'Vegetarian, halal, allergies...',
    reviewBtn: 'Review Response',
    backEditBtn: 'Back to Edit',
    submitRsvpBtn: 'Confirm & Submit RSVP',
    submittingRsvp: 'Submitting response...',
    reviewTitle: 'Review Your RSVP Details',
    confirmAcceptedHeading: 'Thank you for confirming your attendance!',
    confirmAcceptedBody:
      'We are delighted that you will celebrate with us. Your invitation and QR code are ready.',
    confirmDeclinedHeading: 'Thank you for letting us know.',
    confirmDeclinedBody: 'Thank you for letting us know. We appreciate your response.',
    confirmMaybeHeading: 'Response Saved',
    confirmMaybeBody: 'Thank you. You can update your response before the RSVP deadline.',
    rsvpSaved: 'Your RSVP response has been recorded.',
    contribTitle: 'Optional Event Contribution',
    verifiedRaised: 'Verified Raised:',
    ofTarget: 'of',
    targetLabel: 'target',
    initiateContrib: 'Initiate Contribution',
    initiatingContrib: 'Initiating...',
    maxLabel: 'Max',
    cancel: 'Cancel',
    contribName: 'Your Name',
    contribPhone: 'Phone (+250...)',
    contribAmount: 'Amount (RWF)',
    contribMessage: 'Optional note or blessing',
    referencePrefix: 'Reference',
    passTitle: 'OFFICIAL DIGITAL INVITATION & ENTRY PASS',
    passGuest: 'INVITED GUEST',
    passDate: 'Date',
    passVenue: 'Venue',
    passAuthorized: 'Authorized Attendees',
    reminderPrefsTitle: 'Reminder preferences',
    reminderPrefsBody: 'Choose how you would like to receive event reminders. Turning a channel off cancels queued messages for you.',
    reminderEmail: 'Email',
    reminderSms: 'SMS',
    reminderWhatsapp: 'WhatsApp',
    reminderLanguage: 'Reminder language',
    reminderSave: 'Save preferences',
    reminderSaved: 'Reminder preferences saved.',
    reminderBusy: 'Saving...',
  },
  rw: {
    loading: 'Ubutumire bwawe bwihariye burimo gutegurwa...',
    notFoundTitle: 'Ubutumire Ntibwabonetse',
    notFoundBody: 'Iyi link y’ubutumire ishobora kuba yaravuguruwe cyangwa yahinduwe n’utegura igikorwa.',
    returnHome: 'Subira Ahabanza',
    kicker: 'Ubutumire Bwihariye',
    openCoverBtn: 'Fungura Ubutumire',
    dear: 'Mukundwa',
    greetingLine1: 'Mutumiwe n’ibyishimo byinshi kwifatanya natwe muri uyu munsi udasanzwe.',
    greetingLine2: 'Tunejejwe cyane no kubatumira ngo muzifatanye natwe.',
    hostedBy: 'Byateguwe na',
    date: 'Itariki',
    time: 'Isaha',
    venue: 'Aho Bizabera',
    openMaps: 'Reba Icyerekezo (Google Maps)',
    dressCode: 'Imyambarire',
    addToCalendar: 'Bika kuri Kalendari (.ics)',
    printInvitation: 'Sohora Ubutumire (Print)',
    countdownTitle: 'Igihe Gisigaye ngo Ibirori Bitangire',
    days: 'Iminsi',
    hours: 'Amasaha',
    mins: 'Iminota',
    secs: 'Amasegonda',
    programmeTitle: 'Gahunda y’Umunsi',
    galleryTitle: 'Amafoto y’Igikorwa',
    contactTitle: 'Ubufasha & Itumanaho',
    gatePass: 'Uruhushya rwo Kwinjira (QR)',
    allowance: 'Umubare wemewe',
    guestUnit: 'umuntu/abantu',
    qrPendingTitle: 'QR Code Itegereje Kwemezwa',
    qrPendingBody: 'Emeza ko uzitabira kugira ngo QR code yawe yo kwinjira ifungurwe.',
    viewQrPass: 'Reba Ubutumire bwa QR',
    downloadQr: 'Kuramo QR Code',
    downloadPassPng: 'Kuramo Ikarita y’Ubutumire (PNG)',
    downloadPassPdf: 'Kuramo Ikarita y’Ubutumire (PDF)',
    rsvpTitle: 'Kwemeza Ubwitabire (RSVP)',
    rsvpDisabled: 'Kwakira ibisubizo bya RSVP byahagaritswe kuri iki gikorwa.',
    deadlinePassed: 'Itariki ntarengwa yo gusubiza yarenze. Vugana n’uwateguye igikorwa.',
    respondBy: 'Nyamuneka musubize bitarenze',
    rsvpButton: 'Emeza Ubwitabire (RSVP)',
    updateRsvpButton: 'Vugurura Igisubizo',
    q1: 'Uzitabira iki gikorwa?',
    optYes: 'Yego, nzitabira.',
    optNo: 'Oya, sinzabasha kwitabira.',
    optMaybe: 'Sindabyemeza neza.',
    q2: 'Uzazana abantu bangahe?',
    singlePersonNotice: 'Ubutumire bwawe ni ubw’umuntu umwe gusa.',
    accompanyingCountLabel: 'Abazana nawe',
    totalPartyLabel: 'Umubare wose hamwe',
    q3: 'Amazina y’abazaza nawe',
    q3Optional: '(ku bushake)',
    q3Required: '(birakenewe)',
    accompanyingGuestPlaceholder: 'Amazina y’umushyitsi uzana nawe',
    q4: 'Ubutumwa ku wateguye igikorwa (ku bushake)',
    messagePlaceholder: 'Amagambo meza cyangwa ibyifuzo...',
    q5: 'Nimero ya telefone yo kukuvugishaho',
    phonePlaceholder: '+250 788 ...',
    dietaryLabel: 'Ibyifuzo ku mafunguro (ku bushake)',
    dietaryPlaceholder: 'Ibimera gusa, halal, allergie...',
    reviewBtn: 'Suzuma Igisubizo',
    backEditBtn: 'Subira Guhindura',
    submitRsvpBtn: 'Emeza & Ohereza Igisubizo',
    submittingRsvp: 'Birimo koherezwa...',
    reviewTitle: 'Suzuma Igisubizo Cyawe Mbere yo Kohereza',
    confirmAcceptedHeading: 'Murakoze kwemeza ko muzitabira!',
    confirmAcceptedBody:
      'Tunejejwe no kuba muzifatanya natwe muri uyu munsi wihariye. Ubutumire na QR code byawe biriteguye.',
    confirmDeclinedHeading: 'Murakoze kutumenyesha.',
    confirmDeclinedBody: 'Murakoze kutumenyesha. Twishimiye ko mwaduhaye igisubizo.',
    confirmMaybeHeading: 'Igisubizo Cyabitswe',
    confirmMaybeBody: 'Murakoze. Mushobora kuvugurura igisubizo cyanyu mbere y’itariki ntarengwa.',
    rsvpSaved: 'Igisubizo cyanyu cyabitswe neza.',
    contribTitle: 'Inkunga y’Igikorwa (Ku Bushake)',
    verifiedRaised: 'Inkunga Yemerejwe:',
    ofTarget: 'kuri',
    targetLabel: 'intego',
    initiateContrib: 'Tanga Inkunga',
    initiatingContrib: 'Birimo gutegurwa...',
    maxLabel: 'Byinshi',
    cancel: 'Hakura',
    contribName: 'Izina ryawe',
    contribPhone: 'Telefoni (+250...)',
    contribAmount: 'Amafaranga (RWF)',
    contribMessage: 'Ubutumwa cyangwa imigisha (bidakenewe)',
    referencePrefix: 'Nomero',
    passTitle: 'UBUTUMIRE BWA DIGITALI & IKARITA YO KWINJIRA',
    passGuest: 'UMUTUMIRWA',
    passDate: 'Itariki',
    passVenue: 'Aho bigira',
    passAuthorized: 'Abemerewe kwinjira',
    reminderPrefsTitle: 'Ibyifuzo by’imenyesha',
    reminderPrefsBody: 'Hitamo uko wakiriye imenyesha ry’ibirori. Uhagaritse inzira, imenyesha zateguwe zikaguhagarirwa.',
    reminderEmail: 'Imeyili',
    reminderSms: 'SMS',
    reminderWhatsapp: 'WhatsApp',
    reminderLanguage: 'Ururimi rw’imenyesha',
    reminderSave: 'Bika ibyifuzo',
    reminderSaved: 'Ibyifuzo by’imenyesha byabitswe.',
    reminderBusy: 'Birimo kubikwa...',
  },
  fr: {
    loading: 'Préparation de votre invitation personnalisée...',
    notFoundTitle: 'Invitation introuvable',
    notFoundBody: 'Ce lien d’invitation a peut-être été modifié ou remplacé par l’organisateur.',
    returnHome: 'Retour à l’accueil',
    kicker: 'Invitation personnalisée',
    openCoverBtn: 'Ouvrir l’invitation',
    dear: 'Cher/Chère',
    greetingLine1: 'Nous vous invitons chaleureusement à célébrer cet événement avec nous.',
    greetingLine2: 'Nous serions ravis de vous compter parmi nous.',
    hostedBy: 'Organisé par',
    date: 'Date',
    time: 'Heure',
    venue: 'Lieu',
    openMaps: 'Itinéraire (Google Maps)',
    dressCode: 'Code vestimentaire',
    addToCalendar: 'Ajouter au calendrier (.ics)',
    printInvitation: 'Imprimer l’invitation',
    countdownTitle: 'Compte à rebours avant la célébration',
    days: 'Jours',
    hours: 'Heures',
    mins: 'Min',
    secs: 'Sec',
    programmeTitle: 'Programme de l’événement',
    galleryTitle: 'Galerie de la célébration',
    contactTitle: 'Coordinateur et contact',
    gatePass: 'QR code d’entrée personnel',
    allowance: 'Capacité autorisée',
    guestUnit: 'personne(s)',
    qrPendingTitle: 'QR code en attente de confirmation',
    qrPendingBody: 'Confirmez votre présence ci-dessous pour activer votre QR code d’entrée.',
    viewQrPass: 'Voir mon invitation QR',
    downloadQr: 'Télécharger le QR code',
    downloadPassPng: 'Télécharger la carte (PNG)',
    downloadPassPdf: 'Télécharger le pass (PDF)',
    rsvpTitle: 'RSVP et confirmation de présence',
    rsvpDisabled: 'Les réponses RSVP en ligne sont actuellement fermées pour cet événement.',
    deadlinePassed: 'La date limite de réponse est dépassée. Contactez l’organisateur.',
    respondBy: 'Veuillez répondre avant le',
    rsvpButton: 'RSVP / Confirmer ma présence',
    updateRsvpButton: 'Modifier ma réponse',
    q1: 'Serez-vous présent(e) à cet événement ?',
    optYes: 'Oui, je serai présent(e).',
    optNo: 'Non, je ne pourrai pas y assister.',
    optMaybe: 'Je ne suis pas encore sûr(e).',
    q2: 'Combien de personnes vous accompagneront ?',
    singlePersonNotice: 'Votre invitation est valable pour une seule personne.',
    accompanyingCountLabel: 'Accompagnants',
    totalPartyLabel: 'Nombre total',
    q3: 'Noms des accompagnants',
    q3Optional: '(facultatif)',
    q3Required: '(obligatoire)',
    accompanyingGuestPlaceholder: 'Nom complet de l’accompagnant',
    q4: 'Message supplémentaire à l’organisateur (facultatif)',
    messagePlaceholder: 'Vœux, note d’arrivée ou demandes particulières...',
    q5: 'Numéro de téléphone',
    phonePlaceholder: '+250 788 ...',
    dietaryLabel: 'Notes alimentaires (facultatif)',
    dietaryPlaceholder: 'Végétarien, halal, allergies...',
    reviewBtn: 'Vérifier ma réponse',
    backEditBtn: 'Retour à la modification',
    submitRsvpBtn: 'Confirmer et envoyer le RSVP',
    submittingRsvp: 'Envoi de la réponse...',
    reviewTitle: 'Vérifiez votre réponse avant l’envoi',
    confirmAcceptedHeading: 'Merci d’avoir confirmé votre présence !',
    confirmAcceptedBody:
      'Nous sommes ravis que vous célébriez avec nous. Votre invitation et votre QR code sont prêts.',
    confirmDeclinedHeading: 'Merci de nous avoir informés.',
    confirmDeclinedBody: 'Merci de nous avoir informés. Nous apprécions votre réponse.',
    confirmMaybeHeading: 'Réponse enregistrée',
    confirmMaybeBody: 'Merci. Vous pouvez modifier votre réponse avant la date limite.',
    rsvpSaved: 'Votre réponse RSVP a été enregistrée.',
    contribTitle: 'Contribution facultative à l’événement',
    verifiedRaised: 'Montant vérifié collecté :',
    ofTarget: 'sur',
    targetLabel: 'objectif',
    initiateContrib: 'Faire une contribution',
    initiatingContrib: 'Initialisation...',
    maxLabel: 'Max',
    cancel: 'Annuler',
    contribName: 'Votre nom',
    contribPhone: 'Téléphone (+250...)',
    contribAmount: 'Montant (RWF)',
    contribMessage: 'Note ou bénédiction (facultatif)',
    referencePrefix: 'Référence',
    passTitle: 'INVITATION NUMÉRIQUE OFFICIELLE & LAISSEZ-PASSER',
    passGuest: 'INVITÉ',
    passDate: 'Date',
    passVenue: 'Lieu',
    passAuthorized: 'Personnes autorisées',
    reminderPrefsTitle: 'Préférences de rappel',
    reminderPrefsBody: 'Choisissez comment recevoir les rappels. Désactiver un canal annule les messages déjà en file pour vous.',
    reminderEmail: 'E-mail',
    reminderSms: 'SMS',
    reminderWhatsapp: 'WhatsApp',
    reminderLanguage: 'Langue des rappels',
    reminderSave: 'Enregistrer',
    reminderSaved: 'Préférences de rappel enregistrées.',
    reminderBusy: 'Enregistrement...',
  },
};

function useCountdown(targetDate: string, startTime: string, timeZone: string, enabled: boolean) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!enabled || !targetDate) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [enabled, targetDate]);

  return useMemo(() => {
    if (!targetDate) return null;
    const target = zonedDateTimeToDate(targetDate, (startTime || '12:00').slice(0, 5), timeZone);
    const targetMs = target?.getTime() ?? Number.NaN;
    if (Number.isNaN(targetMs)) return null;
    const diff = Math.max(0, targetMs - now);
    const days = Math.floor(diff / 86400000);
    const hours = Math.floor((diff % 86400000) / 3600000);
    const mins = Math.floor((diff % 3600000) / 60000);
    const secs = Math.floor((diff % 60000) / 1000);
    return { days, hours, mins, secs, passed: diff === 0 };
  }, [targetDate, startTime, timeZone, now]);
}

const REMINDER_CHANNELS = ['email', 'sms', 'whatsapp'] as const;
type ReminderChannel = (typeof REMINDER_CHANNELS)[number];
interface GuestReminderPreference {
  channel: string;
  enabled: number | boolean;
  language: string;
}

export function PublicInvitationPage() {
  const { token } = useParams<{ token: string }>();
  const { lang } = useLanguage();
  const { showToast } = useToast();
  const queryClient = useQueryClient();
  const prefersReducedMotion = useReducedMotion();
  const labels = GUEST_TEXT[lang];
  const rsvpSectionRef = useRef<HTMLDivElement>(null);

  const { data, isLoading, error } = useQuery({
    queryKey: ['public-invite', token],
    queryFn: () => apiRequest<any>(`/api/public/invite/${token}`),
    enabled: Boolean(token),
  });

  const [coverOpened, setCoverOpened] = useState(false);
  const [showQrModal, setShowQrModal] = useState(false);
  const [rsvpFormOpen, setRsvpFormOpen] = useState(false);
  const [reviewStep, setReviewStep] = useState(false);
  const [lastConfirmation, setLastConfirmation] = useState<'accepted' | 'declined' | 'maybe' | null>(null);

  const [response, setResponse] = useState<'accepted' | 'declined' | 'maybe'>('accepted');
  const [accompanyingCount, setAccompanyingCount] = useState(0);
  const [accompanyingNameInputs, setAccompanyingNameInputs] = useState<string[]>([]);
  const [guestPhone, setGuestPhone] = useState('');
  const [dietary, setDietary] = useState('');
  const [message, setMessage] = useState('');
  const [submittingRsvp, setSubmittingRsvp] = useState(false);

  const [contribForm, setContribForm] = useState({
    contributorName: '',
    contributorPhone: '',
    amount: '10000',
    provider: 'mtn_momo' as 'mtn_momo' | 'airtel_money' | 'card_gateway',
    message: '',
  });
  const [contribResult, setContribResult] = useState<string>('');
  const [submittingContrib, setSubmittingContrib] = useState(false);

  const reminderPreferencesQuery = useQuery({
    queryKey: ['reminder-preferences', token],
    queryFn: () => apiRequest<{ preferences: GuestReminderPreference[] }>(
      `/api/reminders/invite/${token}/reminder-preferences`,
    ),
    enabled: Boolean(token),
  });
  const [reminderPrefs, setReminderPrefs] = useState<Record<ReminderChannel, { enabled: boolean; language: 'en' | 'rw' }>>({
    email: { enabled: true, language: lang === 'rw' ? 'rw' : 'en' },
    sms: { enabled: true, language: lang === 'rw' ? 'rw' : 'en' },
    whatsapp: { enabled: true, language: lang === 'rw' ? 'rw' : 'en' },
  });
  const [savingReminderPrefs, setSavingReminderPrefs] = useState(false);

  useEffect(() => {
    const rows = reminderPreferencesQuery.data?.preferences;
    if (!rows) return;
    setReminderPrefs(Object.fromEntries(REMINDER_CHANNELS.map((channel) => {
      const row = rows.find((item) => item.channel === channel);
      return [channel, {
        enabled: row ? Boolean(row.enabled) : true,
        language: row?.language === 'rw' ? 'rw' as const : 'en' as const,
      }];
    })) as Record<ReminderChannel, { enabled: boolean; language: 'en' | 'rw' }>);
  }, [reminderPreferencesQuery.data]);

  const reminderChannelLabel = (channel: ReminderChannel) => (
    channel === 'email' ? labels.reminderEmail : channel === 'sms' ? labels.reminderSms : labels.reminderWhatsapp
  );

  const saveReminderPreferences = async () => {
    if (!token) return;
    setSavingReminderPrefs(true);
    try {
      for (const channel of REMINDER_CHANNELS) {
        await apiRequest(`/api/reminders/invite/${token}/reminder-preferences`, {
          method: 'PUT',
          body: JSON.stringify(reminderPrefs[channel]),
        });
      }
      showToast(labels.reminderSaved, 'success');
      queryClient.invalidateQueries({ queryKey: ['reminder-preferences', token] });
    } catch (error: any) {
      showToast(error.message, 'error');
    } finally {
      setSavingReminderPrefs(false);
    }
  };

  useEffect(() => {
    if (data?.rsvp) {
      setCoverOpened(true);
      setResponse(data.rsvp.response);
      const total = Number(data.rsvp.attendee_count || 1);
      const acc =
        data.rsvp.response === 'declined'
          ? 0
          : data.rsvp.accompanying_count != null
            ? Number(data.rsvp.accompanying_count)
            : Math.max(0, total - 1);
      setAccompanyingCount(acc);
      const existingNames = Array.isArray(data.rsvp.accompanyingGuests) && data.rsvp.accompanyingGuests.length > 0
        ? data.rsvp.accompanyingGuests
        : String(data.rsvp.accompanying_names || '')
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean);
      setAccompanyingNameInputs(
        Array.from({ length: acc }, (_, idx) => existingNames[idx] || ''),
      );
      setGuestPhone(data.rsvp.guest_phone || data.guest?.phone || '');
      setDietary(data.rsvp.dietary_preferences || '');
      setMessage(data.rsvp.message_to_organizer || '');
    } else if (data?.guest) {
      setGuestPhone((prev) => prev || data.guest.phone || '');
    }

    if (data?.guest && !contribForm.contributorName) {
      setContribForm((f) => ({
        ...f,
        contributorName: `${data.guest.firstName} ${data.guest.lastName}`,
      }));
    }
  }, [data]);

  // Keep accompanyingNameInputs length synchronized with accompanyingCount
  const updateAccompanyingCount = (nextCount: number, maxAcc: number) => {
    const clamped = Math.max(0, Math.min(maxAcc, nextCount));
    setAccompanyingCount(clamped);
    setAccompanyingNameInputs((prev) =>
      Array.from({ length: clamped }, (_, idx) => prev[idx] || ''),
    );
  };

  useEffect(() => {
    if (!showQrModal) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowQrModal(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showQrModal]);

  const countdown = useCountdown(
    data?.event?.eventDate || '',
    data?.event?.startTime || '',
    data?.event?.timezone || 'Africa/Kigali',
    Boolean(data?.event?.enableCountdown),
  );

  if (isLoading) {
    return (
      <div className="min-h-screen bg-[#FAF8F2] flex items-center justify-center text-sm text-[#6B7280]">
        {labels.loading}
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="min-h-screen bg-[#FAF8F2] flex flex-col items-center justify-center p-6 text-center">
        <BrandLogo />
        <h1 className="mt-6 font-serif text-3xl text-[#172554]">{labels.notFoundTitle}</h1>
        <p className="mt-2 text-sm text-[#6B7280] max-w-md">{labels.notFoundBody}</p>
        <Link to="/" className="mt-6 px-5 py-2.5 rounded-lg bg-[#172554] text-white text-xs font-semibold">
          {labels.returnHome}
        </Link>
      </div>
    );
  }

  const { invitation, guest, event, schedules, design, rsvp } = data;
  const maxAllowed = Math.max(1, Number(guest.maxAttendees || 1));
  const maxAccompanying = event.allowAccompanyingGuests ? Math.max(0, maxAllowed - 1) : 0;
  const totalPartySize = response === 'declined' ? 0 : 1 + accompanyingCount;

  const theme = resolveInvitationTheme(design);
  const isWedding = isWeddingCategorySlug(event.categorySlug || event.categoryNameEn);
  const primary = theme.isDarkCard ? theme.primaryColor : design?.primaryColor || theme.primaryColor;
  const secondary = design?.secondaryColor || theme.accentColor;
  const isDarkCard = theme.isDarkCard;
  const panelHeadingColor = isDarkCard ? '#111111' : primary;
  const panelAccentColor = isDarkCard ? '#9A7B2C' : secondary;
  const panelButtonBg = isDarkCard ? '#111111' : theme.buttonBg;
  const panelButtonText = '#FFFFFF';

  // A published design is rendered by the same canvas used in the editor, so
  // guests see the exact positions, fonts and text the organizer saved.
  const designedConfig = design?.elements?.length ? design : null;
  const designEvent = {
    title: event.title,
    organizer_name: event.organizerName,
    event_date: event.eventDate,
    start_time: event.startTime,
    end_time: event.endTime,
    venue_name: event.venueName,
    full_address: event.fullAddress,
    dress_code: event.dressCode,
    rsvp_deadline: event.rsvpDeadline,
    rsvp_link: typeof window !== 'undefined' ? window.location.href : '',
    description: event.description,
  };
  const guestDisplayName = [guest.firstName, guest.lastName].filter(Boolean).join(' ');

  const designerPhotos: string[] = Array.isArray(design?.elements)
    ? design.elements.filter((el: any) => el.type === 'image' && el.imageUrl).map((el: any) => el.imageUrl)
    : [];
  const allGalleryPhotos = Array.from(
    new Set([...(Array.isArray(event.galleryUrls) ? event.galleryUrls : []), ...designerPhotos]),
  );

  const mapsDirectionHref =
    event.googleMapsUrl ||
    `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
      `${event.venueName} ${event.fullAddress || ''}`.trim(),
    )}`;

  const canModifyRsvp =
    Boolean(event.rsvpEnabled) &&
    !event.deadlinePassed &&
    (!rsvp || Boolean(event.allowRsvpUpdates));

  const downloadIcs = () => {
    const zone = event.timezone || 'Africa/Kigali';
    const startIcs = toIcsUtc(String(event.eventDate || ''), String(event.startTime || '12:00'), zone);
    const endIcs = toIcsUtc(String(event.eventDate || ''), String(event.endTime || '18:00'), zone);
    const stamp = `${new Date().toISOString().slice(0, 19).replace(/[-:]/g, '')}Z`;
    const ics = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//UBUTUMIRE PLUS//EN',
      'CALSCALE:GREGORIAN',
      'BEGIN:VEVENT',
      `UID:${invitation.publicToken}@ubutumire.rw`,
      `DTSTAMP:${stamp}`,
      `DTSTART:${startIcs}`,
      `DTEND:${endIcs}`,
      `SUMMARY:${icsEscape(String(event.title || ''))}`,
      `LOCATION:${icsEscape(`${event.venueName || ''}${event.fullAddress ? `, ${event.fullAddress}` : ''}`)}`,
      `DESCRIPTION:${icsEscape(String(event.description || '').replace(/\n/g, ' '))}`,
      'END:VEVENT',
      'END:VCALENDAR',
    ].join('\r\n');
    const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${String(event.title || 'event').toLowerCase().replace(/\s+/g, '-')}.ics`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // Pure HTML5 Canvas Digital Invitation Pass generator (§5) — crisp PNG & PDF without oklch CSS issues
  const buildDigitalPassCanvas = async (): Promise<HTMLCanvasElement> => {
    const canvas = document.createElement('canvas');
    canvas.width = 1000;
    canvas.height = 1360;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas unavailable');

    // Cream parchment card background + navy/gold border
    ctx.fillStyle = '#FAF8F2';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.strokeStyle = '#D4AF37';
    ctx.lineWidth = 6;
    ctx.strokeRect(32, 32, canvas.width - 64, canvas.height - 64);

    ctx.strokeStyle = '#172554';
    ctx.lineWidth = 2;
    ctx.strokeRect(48, 48, canvas.width - 96, canvas.height - 96);

    ctx.textAlign = 'center';
    ctx.fillStyle = '#9A7B2C';
    ctx.font = '600 22px Georgia, serif';
    ctx.fillText(labels.passTitle, 500, 125);

    ctx.fillStyle = '#172554';
    ctx.font = 'bold 52px Georgia, serif';
    const titleWords = String(event.title || 'Celebration').split(' ');
    let line = '';
    let y = 215;
    for (const word of titleWords) {
      const test = line ? `${line} ${word}` : word;
      if (ctx.measureText(test).width > 800) {
        ctx.fillText(line, 500, y);
        line = word;
        y += 60;
      } else {
        line = test;
      }
    }
    if (line) {
      ctx.fillText(line, 500, y);
      y += 50;
    }

    ctx.strokeStyle = '#D4AF37';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(380, y + 10);
    ctx.lineTo(620, y + 10);
    ctx.stroke();

    ctx.fillStyle = '#475569';
    ctx.font = '500 24px sans-serif';
    ctx.fillText(labels.passGuest, 500, y + 70);

    ctx.fillStyle = '#172554';
    ctx.font = 'bold 44px Georgia, serif';
    ctx.fillText(`${guest.firstName} ${guest.lastName}`, 500, y + 125);

    ctx.fillStyle = '#334155';
    ctx.font = '500 26px sans-serif';
    ctx.fillText(`${labels.passDate}: ${event.eventDate}  ·  ${event.startTime}`, 500, y + 190);
    ctx.fillText(`${labels.passVenue}: ${event.venueName}`, 500, y + 235);

    ctx.fillStyle = '#047857';
    ctx.font = 'bold 26px sans-serif';
    ctx.fillText(`${labels.passAuthorized}: ${maxAllowed}`, 500, y + 290);

    if (invitation.qrCodeDataUrl) {
      const img = new Image();
      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = () => reject(new Error('QR image load failed'));
        img.src = invitation.qrCodeDataUrl;
      });
      const qrSize = 380;
      const qrX = (1000 - qrSize) / 2;
      const qrY = y + 340;
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(qrX - 24, qrY - 24, qrSize + 48, qrSize + 48);
      ctx.strokeStyle = '#E2E8F0';
      ctx.lineWidth = 2;
      ctx.strokeRect(qrX - 24, qrY - 24, qrSize + 48, qrSize + 48);
      ctx.drawImage(img, qrX, qrY, qrSize, qrSize);
    }

    ctx.fillStyle = '#64748B';
    ctx.font = '500 20px monospace';
    ctx.fillText(`Pass Reference: ${guest.referenceCode}`, 500, 1245);
    ctx.font = '400 18px sans-serif';
    ctx.fillText('Present this QR code at the venue entrance for verification.', 500, 1280);

    return canvas;
  };

  const downloadInvitationCardPng = async () => {
    try {
      const canvas = await buildDigitalPassCanvas();
      const url = canvas.toDataURL('image/png');
      const a = document.createElement('a');
      a.href = url;
      a.download = `invitation-pass-${guest.referenceCode}.png`;
      a.click();
    } catch (err: any) {
      showToast(err.message || 'Could not generate PNG pass.', 'error');
    }
  };

  const downloadInvitationCardPdf = async () => {
    try {
      const canvas = await buildDigitalPassCanvas();
      const imgData = canvas.toDataURL('image/png');
      const pdf = new jsPDF({ orientation: 'portrait', unit: 'px', format: [500, 680] });
      pdf.addImage(imgData, 'PNG', 0, 0, 500, 680);
      pdf.save(`invitation-pass-${guest.referenceCode}.pdf`);
    } catch (err: any) {
      showToast(err.message || 'Could not generate PDF pass.', 'error');
    }
  };

  const handleProceedToReview = (e: React.FormEvent) => {
    e.preventDefault();
    if (response !== 'declined' && accompanyingCount > 0 && event.requireAccompanyingNames) {
      const missing = accompanyingNameInputs.some((name) => !name.trim());
      if (missing) {
        showToast(
          lang === 'rw'
            ? 'Nyamuneka andika amazina y’abantu bose uzana.'
            : 'Please enter the names of all accompanying guests.',
          'error',
        );
        return;
      }
    }
    if (response !== 'declined' && event.requireRsvpPhone && !guestPhone.trim()) {
      showToast(
        lang === 'rw' ? 'Nyamuneka andika nimero ya telefone.' : 'Please provide a contact phone number.',
        'error',
      );
      return;
    }
    setReviewStep(true);
  };

  const handleConfirmRsvpSubmit = async () => {
    setSubmittingRsvp(true);
    try {
      const cleanNames =
        response === 'declined' ? [] : accompanyingNameInputs.map((s) => s.trim()).filter(Boolean);
      await apiRequest(`/api/public/invite/${token}/rsvp`, {
        method: 'POST',
        body: JSON.stringify({
          response,
          attendeeCount: response === 'declined' ? 1 : totalPartySize,
          accompanyingGuestNames: cleanNames,
          accompanyingNames: cleanNames.join(', '),
          dietaryPreferences: dietary,
          messageToOrganizer: message,
          guestPhone,
        }),
      });
      setLastConfirmation(response);
      setReviewStep(false);
      setRsvpFormOpen(false);
      showToast(labels.rsvpSaved, 'success');
      queryClient.invalidateQueries({ queryKey: ['public-invite', token] });
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setSubmittingRsvp(false);
    }
  };

  const handleContribution = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmittingContrib(true);
    try {
      const res = await apiRequest<{ reference: string; message: string }>(`/api/public/invite/${token}/contribute`, {
        method: 'POST',
        body: JSON.stringify({
          contributorName: contribForm.contributorName,
          contributorPhone: contribForm.contributorPhone,
          amount: Number(contribForm.amount),
          provider: contribForm.provider,
          message: contribForm.message,
        }),
      });
      setContribResult(`${labels.referencePrefix} ${res.reference}: ${res.message}`);
      showToast('Contribution request created.', 'success');
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setSubmittingContrib(false);
    }
  };

  const effectiveConfirmation = lastConfirmation || rsvp?.response || null;

  return (
    <div
      className="min-h-screen print:bg-white transition-colors"
      style={{ backgroundColor: theme.outerBg, color: theme.textColor }}
    >
      {/* Top Bar (Hidden when printing) */}
      <header
        className={`print:hidden sticky top-0 z-30 backdrop-blur border-b ${
          theme.isDarkOuter
            ? 'bg-[#111111]/85 border-white/15 text-white'
            : 'bg-[#FAF8F2]/90 border-[#E5E7EB]/80 text-[#1F2937]'
        }`}
      >
        <div className="max-w-4xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-3">
          <Link to="/" className="flex items-center gap-2.5">
            {event.organizationLogoUrl ? (
              <img
                src={event.organizationLogoUrl}
                alt={event.organizationName}
                referrerPolicy="no-referrer"
                className="h-8 w-8 rounded-lg object-cover border border-[#E5E7EB]"
              />
            ) : (
              <BrandLogo variant={theme.isDarkOuter ? 'light' : 'dark'} />
            )}
          </Link>
          <div className="flex items-center gap-2">
            {coverOpened && (
              <button
                type="button"
                onClick={() => window.print()}
                aria-label={labels.printInvitation}
                className={`inline-flex min-h-[44px] items-center gap-1.5 px-2 sm:px-3 rounded-lg border text-xs font-medium cursor-pointer transition-colors ${
                  theme.isDarkOuter
                    ? 'border-white/25 bg-white/10 text-white hover:bg-white/20'
                    : 'border-[#E5E7EB] bg-white text-[#172554] hover:bg-[#FAF8F2]'
                }`}
              >
                <Printer className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">{labels.printInvitation}</span>
              </button>
            )}
            <LanguageSwitcher compact tone={theme.isDarkOuter ? 'dark' : 'light'} />
          </div>
        </div>
      </header>

      {/* §2 Elegant Opening Cover Screen */}
      <AnimatePresence mode="wait">
        {!coverOpened ? (
          <motion.section
            key="invitation-cover"
            initial={prefersReducedMotion ? false : { opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={prefersReducedMotion ? undefined : { opacity: 0, scale: 0.98 }}
            transition={{ duration: 0.45, ease: 'easeOut' }}
            className="min-h-[calc(100vh-3.5rem)] flex items-center justify-center p-4 sm:p-8"
          >
            <div
              className="relative w-full max-w-2xl overflow-hidden rounded-3xl border-2 p-8 sm:p-14 text-center shadow-sm space-y-6"
              style={{
                backgroundColor: theme.cardBg,
                borderColor: theme.borderColor,
                color: theme.textColor,
              }}
            >
              <div aria-hidden="true" className="pointer-events-none absolute inset-0" style={{ color: secondary }}>
                <HeritageBand variant="agaseke" opacity={0.32} className="absolute inset-x-0 top-0 h-2.5 w-full" />
                <HeritageBand variant="textile" opacity={0.24} className="absolute inset-x-0 bottom-0 h-2 w-full" />
                <HeritageCorner position="top-left" className="left-4 top-4 opacity-30" />
                <HeritageCorner position="bottom-right" className="bottom-4 right-4 opacity-30" />
              </div>

              {event.organizationLogoUrl && (
                <img
                  src={event.organizationLogoUrl}
                  alt={event.organizationName}
                  referrerPolicy="no-referrer"
                  className="w-16 h-16 mx-auto rounded-2xl object-cover border"
                  style={{ borderColor: theme.borderColor }}
                />
              )}

              <p className="text-xs font-semibold uppercase tracking-[0.22em]" style={{ color: secondary }}>
                {labels.kicker} · {guest.referenceCode}
              </p>

              <div className="space-y-2.5">
                <p
                  className={isWedding ? 'font-script text-3xl sm:text-4xl leading-snug' : 'text-base opacity-90'}
                  style={isWedding ? { color: isDarkCard ? secondary : primary } : undefined}
                >
                  {labels.dear}{' '}
                  <strong className={isWedding ? 'font-normal' : ''}>
                    {guest.firstName} {guest.lastName}
                  </strong>
                  {guest.familyName ? ` (${guest.familyName})` : ''},
                </p>
                <h1
                  className="font-serif text-4xl sm:text-5xl font-semibold leading-tight"
                  style={{ color: isDarkCard ? '#FFFFFF' : primary }}
                >
                  {event.title}
                </h1>
                <p className="text-xs uppercase tracking-[0.16em]" style={{ color: theme.mutedColor }}>
                  {labels.hostedBy} {event.organizerName}
                </p>
              </div>

              <div className="w-20 h-px mx-auto" style={{ backgroundColor: secondary }} />

              <div className="text-sm space-y-1 tabular-nums" style={{ color: theme.textColor }}>
                <p className="font-semibold">
                  {event.eventDate} · {event.startTime}
                </p>
                <p style={{ color: theme.mutedColor }}>{event.venueName}</p>
              </div>

              <div className="pt-2">
                <button
                  type="button"
                  onClick={() => setCoverOpened(true)}
                  className="inline-flex items-center justify-center gap-2 min-h-[48px] px-8 py-3 rounded-xl text-sm font-semibold transition-transform hover:scale-[1.01] shadow-sm cursor-pointer"
                  style={{ backgroundColor: theme.buttonBg, color: theme.buttonText }}
                >
                  <Sparkles className="w-4 h-4" />
                  {labels.openCoverBtn}
                </button>
              </div>
            </div>
          </motion.section>
        ) : (
          <motion.main
            key="invitation-body"
            initial={prefersReducedMotion ? false : { opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, ease: 'easeOut' }}
            className="max-w-4xl mx-auto py-8 px-4 sm:px-6 space-y-8"
          >
            {/* Hero Digital Invitation Card */}
            <article
              className="relative overflow-hidden rounded-3xl border-2 p-6 sm:p-12 shadow-sm print:shadow-none"
              style={{
                backgroundColor: theme.cardBg,
                borderColor: theme.borderColor,
                color: theme.textColor,
              }}
            >
              <div aria-hidden="true" className="pointer-events-none absolute inset-0 print:hidden" style={{ color: secondary }}>
                <HeritageBand variant="agaseke" opacity={0.3} className="absolute inset-x-0 top-0 h-2.5 w-full" />
                <HeritageBand variant="textile" opacity={0.22} className="absolute inset-x-0 bottom-0 h-2 w-full" />
                <HeritageCorner position="top-left" className="left-4 top-4 opacity-25" />
                <HeritageCorner position="bottom-right" className="bottom-4 right-4 opacity-25" />
              </div>

              {designedConfig ? (
                <div className="relative mx-auto max-w-md overflow-hidden rounded-2xl border" style={{ borderColor: theme.borderColor }}>
                  <InvitationCanvas
                    config={designedConfig}
                    event={designEvent}
                    schedules={schedules}
                    guestName={guestDisplayName}
                    viewport="mobile"
                  />
                </div>
              ) : (
              <div className="relative text-center max-w-2xl mx-auto space-y-4">
                {event.organizationLogoUrl && (
                  <img
                    src={event.organizationLogoUrl}
                    alt={event.organizationName}
                    referrerPolicy="no-referrer"
                    className="w-14 h-14 mx-auto rounded-xl object-cover border"
                    style={{ borderColor: theme.borderColor }}
                  />
                )}

                <p className="text-xs font-semibold uppercase tracking-[0.2em]" style={{ color: secondary }}>
                  {labels.kicker} · {guest.referenceCode}
                </p>

                <div className="space-y-1.5 text-base">
                  <p
                    className={isWedding ? 'font-script text-3xl sm:text-4xl leading-snug' : ''}
                    style={isWedding ? { color: isDarkCard ? secondary : primary } : undefined}
                  >
                    {labels.dear}{' '}
                    <strong className={isWedding ? 'font-normal' : ''}>
                      {guest.firstName} {guest.lastName}
                    </strong>
                    {guest.familyName ? ` (${guest.familyName})` : ''},
                  </p>
                  <p className="text-sm" style={{ color: theme.mutedColor }}>{labels.greetingLine1}</p>
                  <p className="text-sm" style={{ color: theme.mutedColor }}>{labels.greetingLine2}</p>
                </div>

                <h1
                  className="font-serif text-4xl sm:text-5xl font-semibold leading-tight pt-2"
                  style={{ color: isDarkCard ? '#FFFFFF' : primary }}
                >
                  {event.title}
                </h1>

                <p className="text-xs uppercase tracking-[0.16em]" style={{ color: theme.mutedColor }}>
                  {labels.hostedBy} {event.organizerName}
                  {(event.categoryNameEn || event.subcategoryNameEn) && (
                    <span>
                      {' '}
                      · {lang === 'rw' ? event.categoryNameRw || event.categoryNameEn : event.categoryNameEn}
                      {event.subcategoryNameEn
                        ? ` · ${lang === 'rw' ? event.subcategoryNameRw || event.subcategoryNameEn : event.subcategoryNameEn}`
                        : ''}
                    </span>
                  )}
                </p>

                <div className="w-20 h-px mx-auto my-4" style={{ backgroundColor: secondary }} />

                {event.description && (
                  <p className="text-sm sm:text-base leading-relaxed whitespace-pre-line opacity-95">
                    {event.description}
                  </p>
                )}

                {event.categoryDetails && Object.keys(event.categoryDetails).length > 0 && (
                  <div
                    className={`mt-4 pt-3 border-t flex flex-wrap justify-center gap-x-6 gap-y-1.5 text-xs ${
                      isDarkCard ? 'border-white/15' : 'border-[#E5E7EB]'
                    }`}
                  >
                    {Object.entries(event.categoryDetails).map(([key, val]) =>
                      val ? (
                        <span key={key} className="font-medium">
                          {String(val)}
                        </span>
                      ) : null,
                    )}
                  </div>
                )}
              </div>
              )}

              {/* Main Artwork */}
              {event.mainImageUrl && (
                <div className="mt-8 rounded-2xl overflow-hidden max-h-96 border" style={{ borderColor: theme.borderColor }}>
                  <img
                    src={event.mainImageUrl}
                    alt={event.title}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </div>
              )}

              {/* Event Metadata Grid */}
              <div
                className={`mt-8 pt-6 border-t grid grid-cols-1 sm:grid-cols-3 gap-5 text-sm ${
                  isDarkCard ? 'border-white/15' : 'border-[#E5E7EB]'
                }`}
              >
                <div className="flex items-start gap-3">
                  <Calendar className="w-4 h-4 shrink-0 mt-0.5" style={{ color: secondary }} />
                  <div>
                    <div className="text-xs" style={{ color: theme.mutedColor }}>{labels.date}</div>
                    <div className="font-semibold tabular-nums">{event.eventDate}</div>
                    <div className="text-[11px] mt-0.5" style={{ color: theme.mutedColor }}>
                      {formatEventDateTime(event.eventDate, event.startTime, event.timezone, lang)}
                    </div>
                    {event.rsvpDeadline && (
                      <div className="text-[11px] mt-0.5 tabular-nums" style={{ color: theme.mutedColor }}>
                        {labels.respondBy}: {event.rsvpDeadline}
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <Clock className="w-4 h-4 shrink-0 mt-0.5" style={{ color: secondary }} />
                  <div>
                    <div className="text-xs" style={{ color: theme.mutedColor }}>{labels.time}</div>
                    <div className="font-semibold tabular-nums">
                      {event.startTime}
                      {event.endTime ? ` – ${event.endTime}` : ''}
                    </div>
                    <div className="text-[11px] mt-0.5" style={{ color: theme.mutedColor }}>{event.timezone}</div>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <MapPin className="w-4 h-4 shrink-0 mt-0.5" style={{ color: secondary }} />
                  <div>
                    <div className="text-xs" style={{ color: theme.mutedColor }}>{labels.venue}</div>
                    <div className="font-semibold">{event.venueName}</div>
                    {event.fullAddress && <div className="text-xs" style={{ color: theme.mutedColor }}>{event.fullAddress}</div>}
                    {event.enableDirections && (
                      <a
                        href={mapsDirectionHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="print:hidden inline-flex items-center gap-1 mt-1.5 text-xs font-medium underline"
                        style={{ color: isDarkCard ? secondary : primary }}
                      >
                        {labels.openMaps} <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                  </div>
                </div>
              </div>

              {/* Dress Code & Quick Guest Actions */}
              <div className="mt-6 flex flex-col items-center gap-3 text-xs text-center">
                {event.dressCode && (
                  <p>
                    <span style={{ color: theme.mutedColor }}>{labels.dressCode}:</span>{' '}
                    <strong>{event.dressCode}</strong>
                  </p>
                )}
                {event.additionalInstructions && (
                  <p className="max-w-xl" style={{ color: theme.mutedColor }}>
                    {event.additionalInstructions}
                  </p>
                )}

                <div className="print:hidden pt-2 flex flex-wrap items-center justify-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      setRsvpFormOpen(true);
                      rsvpSectionRef.current?.scrollIntoView({ behavior: 'smooth' });
                    }}
                    className="inline-flex items-center justify-center gap-2 min-h-[46px] px-5 py-2.5 rounded-xl text-xs font-semibold shadow-sm cursor-pointer transition-opacity hover:opacity-95"
                    style={{ backgroundColor: theme.buttonBg, color: theme.buttonText }}
                  >
                    <UserCheck className="w-3.5 h-3.5" />
                    {rsvp ? labels.updateRsvpButton : labels.rsvpButton}
                  </button>

                  {invitation.qrReady && invitation.qrCodeDataUrl && (
                    <button
                      type="button"
                      onClick={() => setShowQrModal(true)}
                      className="inline-flex items-center justify-center gap-1.5 min-h-[46px] px-4 py-2.5 rounded-xl border text-xs font-semibold hover:opacity-85 cursor-pointer"
                      style={{ borderColor: theme.borderColor, color: isDarkCard ? '#FFFFFF' : primary }}
                    >
                      <QrCode className="w-3.5 h-3.5" style={{ color: secondary }} />
                      {labels.viewQrPass}
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={downloadIcs}
                    className="inline-flex items-center justify-center gap-1.5 min-h-[46px] px-3.5 py-2.5 rounded-xl border text-xs font-medium hover:opacity-85 cursor-pointer"
                    style={{ borderColor: theme.borderColor, color: isDarkCard ? '#FFFFFF' : primary }}
                  >
                    <CalendarPlus className="w-3.5 h-3.5" style={{ color: secondary }} />
                    {labels.addToCalendar}
                  </button>
                </div>
              </div>
            </article>

            {/* Optional Live Countdown (§2 & §9) */}
            {event.enableCountdown && countdown && !countdown.passed && (
              <section
                className="print:hidden bg-white text-[#1F2937] rounded-2xl border p-6 text-center space-y-4 shadow-2xs"
                style={{ borderColor: theme.borderColor }}
              >
                <p className="text-xs font-semibold uppercase tracking-[0.18em]" style={{ color: panelAccentColor }}>
                  {labels.countdownTitle}
                </p>
                <div className="grid grid-cols-4 gap-3 max-w-md mx-auto">
                  {[
                    { value: countdown.days, label: labels.days },
                    { value: countdown.hours, label: labels.hours },
                    { value: countdown.mins, label: labels.mins },
                    { value: countdown.secs, label: labels.secs },
                  ].map((unit) => (
                    <div key={unit.label} className="rounded-xl border border-[#E5E7EB] bg-[#FAF8F2] py-3 px-2">
                      <div
                        className="font-serif text-2xl sm:text-3xl font-semibold tabular-nums"
                        style={{ color: panelHeadingColor }}
                      >
                        {String(unit.value).padStart(2, '0')}
                      </div>
                      <div className="text-[11px] text-[#6B7280] mt-0.5">{unit.label}</div>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* Optional Event Programme (§1 & §9) */}
            {event.enableProgramme && schedules.length > 0 && (
              <section
                className="bg-white text-[#1F2937] rounded-2xl border p-6 sm:p-8 shadow-2xs"
                style={{ borderColor: theme.borderColor }}
              >
                <h2 className="font-serif text-2xl font-semibold" style={{ color: panelHeadingColor }}>
                  {labels.programmeTitle}
                </h2>
                <div className="mt-4 divide-y divide-[#E5E7EB]/70">
                  {schedules.map((s: any) => (
                    <div key={s.id} className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div>
                        <div className="font-semibold text-sm" style={{ color: panelHeadingColor }}>{s.title}</div>
                        {s.description && <div className="text-xs text-[#6B7280] mt-0.5">{s.description}</div>}
                      </div>
                      <div className="text-xs font-mono text-[#6B7280] tabular-nums">
                        {s.start_time}
                        {s.end_time ? ` – ${s.end_time}` : ''} {s.location ? `· ${s.location}` : ''}
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* Optional Photo Gallery (§2 & §9) */}
            {event.enableGallery && allGalleryPhotos.length > 0 && (
              <section
                className="bg-white text-[#1F2937] rounded-2xl border p-6 sm:p-8 space-y-4 shadow-2xs"
                style={{ borderColor: theme.borderColor }}
              >
                <h2 className="font-serif text-2xl font-semibold" style={{ color: panelHeadingColor }}>
                  {labels.galleryTitle}
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {allGalleryPhotos.map((url, idx) => (
                    <div key={`${url}-${idx}`} className="rounded-xl overflow-hidden border border-[#E5E7EB] aspect-[4/3]">
                      <img
                        src={url}
                        alt={`${event.title} ${idx + 1}`}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* QR Gate Pass + Guest Self-Service RSVP Section (§3, §4, §5, §7) */}
            <div ref={rsvpSectionRef} className="grid grid-cols-1 md:grid-cols-12 gap-6">
              {/* Personalized QR Entry Pass Card */}
              <div
                className="md:col-span-5 bg-white text-[#1F2937] rounded-2xl border p-6 flex flex-col items-center text-center justify-between space-y-4 shadow-2xs"
                style={{ borderColor: theme.borderColor, borderTopWidth: '3px', borderTopColor: panelAccentColor }}
              >
                <div>
                  <div
                    className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider"
                    style={{ color: panelAccentColor }}
                  >
                    <QrCode className="w-4 h-4" />
                    {labels.gatePass}
                  </div>
                  <h2 className="mt-1 font-serif text-xl font-semibold" style={{ color: panelHeadingColor }}>
                    {guest.firstName} {guest.lastName}
                  </h2>
                  <p className="text-xs text-[#6B7280] mt-1 inline-flex items-center gap-1.5">
                    <Users className="w-3.5 h-3.5" />
                    {labels.allowance}:{' '}
                    <strong className="tabular-nums" style={{ color: panelHeadingColor }}>
                      {maxAllowed}
                    </strong>{' '}
                    {labels.guestUnit}
                  </p>
                </div>

                {invitation.qrReady && invitation.qrCodeDataUrl ? (
                  <div className="p-3 rounded-xl border border-[#E5E7EB] bg-white">
                    <img
                      src={invitation.qrCodeDataUrl}
                      alt="Personal Event Entry QR Code"
                      className="w-44 h-44 object-contain"
                    />
                  </div>
                ) : (
                  <div className="my-4 p-4 rounded-xl border border-dashed border-[#E5E7EB] bg-[#FAF8F2] text-xs text-[#6B7280] space-y-1">
                    <div className="font-semibold" style={{ color: panelHeadingColor }}>{labels.qrPendingTitle}</div>
                    <p>{labels.qrPendingBody}</p>
                  </div>
                )}

                <div className="w-full space-y-2 print:hidden">
                  <div className="text-[11px] text-[#6B7280] font-mono">Ref: {guest.referenceCode}</div>
                  {invitation.qrReady && invitation.qrCodeDataUrl && (
                    <>
                      <button
                        type="button"
                        onClick={() => setShowQrModal(true)}
                        className="inline-flex w-full min-h-[44px] items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold hover:opacity-95 cursor-pointer"
                        style={{ backgroundColor: panelButtonBg, color: panelButtonText }}
                      >
                        <QrCode className="w-3.5 h-3.5" />
                        {labels.viewQrPass}
                      </button>
                      <a
                        href={invitation.qrCodeDataUrl}
                        download={`qr-${guest.referenceCode}.png`}
                        className="inline-flex w-full items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 text-xs font-semibold text-[#172554] hover:bg-slate-50"
                      >
                        <Download className="w-3.5 h-3.5" />
                        {labels.downloadQr}
                      </a>
                      {event.enableDownloadableInvitation && (
                        <div className="grid grid-cols-2 gap-2">
                          <button
                            type="button"
                            onClick={downloadInvitationCardPng}
                            className="inline-flex items-center justify-center gap-1 px-2.5 py-2 rounded-lg border border-slate-200 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                          >
                            <Download className="w-3 h-3" /> PNG Card
                          </button>
                          <button
                            type="button"
                            onClick={downloadInvitationCardPdf}
                            className="inline-flex items-center justify-center gap-1 px-2.5 py-2 rounded-lg border border-slate-200 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                          >
                            <FileText className="w-3 h-3" /> PDF Pass
                          </button>
                        </div>
                      )}
                    </>
                  )}
                </div>
              </div>

              {/* RSVP Confirmation & Interactive Form */}
              <div
                className="md:col-span-7 bg-white text-[#1F2937] rounded-2xl border p-6 space-y-4 shadow-2xs"
                style={{ borderColor: theme.borderColor, borderTopWidth: '3px', borderTopColor: panelAccentColor }}
              >
                <div>
                  <h2 className="font-serif text-2xl font-semibold" style={{ color: panelHeadingColor }}>
                    {labels.rsvpTitle}
                  </h2>
                  {event.rsvpDeadline && (
                    <p className="text-xs text-[#6B7280] mt-1 tabular-nums">
                      {labels.respondBy} <strong className="text-[#1F2937]">{event.rsvpDeadline}</strong>.
                    </p>
                  )}
                </div>

                {/* Exact §4 Confirmation Banner */}
                {effectiveConfirmation && !rsvpFormOpen && (
                  <div
                    className={`rounded-xl border p-4 text-xs space-y-2 ${
                      effectiveConfirmation === 'accepted'
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-950'
                        : effectiveConfirmation === 'declined'
                          ? 'border-[#E5E7EB] bg-[#FAF8F2] text-[#1F2937]'
                          : 'border-amber-200 bg-amber-50 text-amber-950'
                    }`}
                  >
                    <div className="flex items-start gap-2.5">
                      <CheckCircle2
                        className={`w-4 h-4 shrink-0 mt-0.5 ${
                          effectiveConfirmation === 'accepted'
                            ? 'text-[#124B3A]'
                            : effectiveConfirmation === 'declined'
                              ? 'text-[#6B7280]'
                              : 'text-amber-700'
                        }`}
                      />
                      <div className="space-y-1">
                        <div className="font-semibold text-sm">
                          {effectiveConfirmation === 'accepted'
                            ? labels.confirmAcceptedHeading
                            : effectiveConfirmation === 'declined'
                              ? labels.confirmDeclinedHeading
                              : labels.confirmMaybeHeading}
                        </div>
                        <p className="leading-relaxed">
                          {effectiveConfirmation === 'accepted'
                            ? labels.confirmAcceptedBody
                            : effectiveConfirmation === 'declined'
                              ? labels.confirmDeclinedBody
                              : labels.confirmMaybeBody}
                        </p>
                        {rsvp?.response === 'accepted' && (
                          <div className="pt-1 text-[11px] font-medium tabular-nums">
                            {labels.totalPartyLabel}: {rsvp.attendee_count}
                            {Array.isArray(rsvp.accompanyingGuests) && rsvp.accompanyingGuests.length > 0
                              ? ` (${rsvp.accompanyingGuests.join(', ')})`
                              : ''}
                          </div>
                        )}
                      </div>
                    </div>

                    {canModifyRsvp && (
                      <div className="print:hidden pt-1">
                        <button
                          type="button"
                          onClick={() => {
                            setRsvpFormOpen(true);
                            setReviewStep(false);
                          }}
                          className="text-xs font-semibold underline cursor-pointer"
                          style={{ color: panelHeadingColor }}
                        >
                          {labels.updateRsvpButton}
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {!event.rsvpEnabled && (
                  <div className="rounded-xl border border-[#E5E7EB] bg-[#FAF8F2] p-4 text-xs text-[#6B7280]">
                    {labels.rsvpDisabled}
                  </div>
                )}

                {event.rsvpEnabled && event.deadlinePassed && (
                  <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900">
                    {labels.deadlinePassed}
                  </div>
                )}

                {canModifyRsvp && (!rsvp || rsvpFormOpen) && (
                  reviewStep ? (
                    /* §3 Review Answers Before Submitting */
                    <div className="print:hidden rounded-xl border border-[#E5E7EB] bg-[#FAF8F2] p-5 space-y-4 text-xs">
                      <h3 className="font-serif text-lg font-semibold" style={{ color: panelHeadingColor }}>
                        {labels.reviewTitle}
                      </h3>
                      <div className="space-y-2 border-t border-b border-[#E5E7EB] py-3">
                        <div className="flex justify-between gap-4">
                          <span className="text-[#6B7280]">{labels.q1}</span>
                          <strong style={{ color: panelHeadingColor }}>
                            {response === 'accepted'
                              ? labels.optYes
                              : response === 'declined'
                                ? labels.optNo
                                : labels.optMaybe}
                          </strong>
                        </div>
                        {response !== 'declined' && (
                          <>
                            <div className="flex justify-between gap-4">
                              <span className="text-[#6B7280]">{labels.totalPartyLabel}</span>
                              <strong className="tabular-nums" style={{ color: panelHeadingColor }}>
                                {totalPartySize} ({labels.maxLabel} {maxAllowed})
                              </strong>
                            </div>
                            {accompanyingCount > 0 && (
                              <div className="flex justify-between gap-4">
                                <span className="text-[#6B7280]">{labels.q3}</span>
                                <strong className="text-right" style={{ color: panelHeadingColor }}>
                                  {accompanyingNameInputs.filter((s) => s.trim()).join(', ') || '—'}
                                </strong>
                              </div>
                            )}
                            {guestPhone.trim() && (
                              <div className="flex justify-between gap-4">
                                <span className="text-[#6B7280]">{labels.q5}</span>
                                <strong style={{ color: panelHeadingColor }}>{guestPhone}</strong>
                              </div>
                            )}
                          </>
                        )}
                        {message.trim() && (
                          <div className="flex justify-between gap-4">
                            <span className="text-[#6B7280]">{labels.q4}</span>
                            <span className="text-right text-[#1F2937]">{message}</span>
                          </div>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setReviewStep(false)}
                          className="min-h-[44px] px-4 py-2 rounded-lg border border-[#E5E7EB] bg-white font-medium text-[#1F2937] cursor-pointer"
                        >
                          {labels.backEditBtn}
                        </button>
                        <button
                          type="button"
                          disabled={submittingRsvp}
                          onClick={handleConfirmRsvpSubmit}
                          className="min-h-[48px] px-5 py-2.5 rounded-lg font-semibold hover:opacity-95 disabled:opacity-60 cursor-pointer"
                          style={{ backgroundColor: panelButtonBg, color: panelButtonText }}
                        >
                          {submittingRsvp ? labels.submittingRsvp : labels.submitRsvpBtn}
                        </button>
                      </div>
                    </div>
                  ) : (
                    /* §3 RSVP Questions Q1–Q5 */
                    <form onSubmit={handleProceedToReview} className="print:hidden space-y-4 text-xs">
                      {/* Question 1 */}
                      <div>
                        <label className="block font-semibold mb-2 text-[14px]" style={{ color: panelHeadingColor }}>
                          {labels.q1}
                        </label>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                          <button
                            type="button"
                            onClick={() => setResponse('accepted')}
                            className={`min-h-[48px] py-2.5 px-3.5 rounded-xl border text-left font-semibold transition-colors cursor-pointer ${
                              response === 'accepted'
                                ? 'bg-[#124B3A] text-white border-[#124B3A]'
                                : 'border-[#E5E7EB] text-[#1F2937] hover:bg-[#FAF8F2]'
                            }`}
                          >
                            {labels.optYes}
                          </button>
                          <button
                            type="button"
                            onClick={() => setResponse('declined')}
                            className={`min-h-[48px] py-2.5 px-3.5 rounded-xl border text-left font-semibold transition-colors cursor-pointer ${
                              response === 'declined'
                                ? 'bg-red-600 text-white border-red-600'
                                : 'border-[#E5E7EB] text-[#1F2937] hover:bg-[#FAF8F2]'
                            }`}
                          >
                            {labels.optNo}
                          </button>
                          {event.allowMaybeRsvp && (
                            <button
                              type="button"
                              onClick={() => setResponse('maybe')}
                              className={`min-h-[48px] py-2.5 px-3.5 rounded-xl border text-left font-semibold transition-colors cursor-pointer ${
                                response === 'maybe'
                                  ? 'bg-amber-600 text-white border-amber-600'
                                  : 'border-[#E5E7EB] text-[#1F2937] hover:bg-[#FAF8F2]'
                              }`}
                            >
                              {labels.optMaybe}
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Question 2: Accompanying guest selector or single-person notice */}
                      {response !== 'declined' && (
                        <div className="rounded-xl border border-[#E5E7EB] bg-[#FAF8F2] p-3.5 space-y-2.5">
                          <div className="font-semibold text-[13px]" style={{ color: panelHeadingColor }}>
                            {labels.q2}
                          </div>
                          {maxAccompanying === 0 ? (
                            <p className="text-[#6B7280]">{labels.singlePersonNotice}</p>
                          ) : (
                            <div className="flex flex-wrap items-center justify-between gap-3">
                              <span className="text-[#6B7280]">
                                {labels.accompanyingCountLabel} (0–{maxAccompanying}) ·{' '}
                                <strong className="tabular-nums" style={{ color: panelHeadingColor }}>
                                  {labels.totalPartyLabel}: {totalPartySize}/{maxAllowed}
                                </strong>
                              </span>
                              <div className="inline-flex items-center gap-1 bg-white border border-[#E5E7EB] rounded-lg p-1">
                                <button
                                  type="button"
                                  onClick={() => updateAccompanyingCount(accompanyingCount - 1, maxAccompanying)}
                                  className="min-w-[44px] min-h-[44px] flex items-center justify-center text-[#1F2937] hover:bg-[#FAF8F2] rounded cursor-pointer"
                                  aria-label="Decrease accompanying guests"
                                >
                                  <Minus className="w-4 h-4" />
                                </button>
                                <span
                                  className="w-8 text-center font-mono text-sm font-bold tabular-nums"
                                  style={{ color: panelHeadingColor }}
                                >
                                  {accompanyingCount}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => updateAccompanyingCount(accompanyingCount + 1, maxAccompanying)}
                                  className="min-w-[44px] min-h-[44px] flex items-center justify-center text-[#1F2937] hover:bg-[#FAF8F2] rounded cursor-pointer"
                                  aria-label="Increase accompanying guests"
                                >
                                  <Plus className="w-4 h-4" />
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      )}

                      {/* Question 3: Accompanying guest names */}
                      {response !== 'declined' && accompanyingCount > 0 && (
                        <div className="space-y-2">
                          <label className="block font-semibold text-[13px]" style={{ color: panelHeadingColor }}>
                            {labels.q3}{' '}
                            <span className="font-normal text-[#6B7280]">
                              {event.requireAccompanyingNames ? labels.q3Required : labels.q3Optional}
                            </span>
                          </label>
                          <div className="space-y-2">
                            {accompanyingNameInputs.map((val, idx) => (
                              <input
                                key={idx}
                                required={Boolean(event.requireAccompanyingNames)}
                                value={val}
                                onChange={(e) => {
                                  const next = [...accompanyingNameInputs];
                                  next[idx] = e.target.value;
                                  setAccompanyingNameInputs(next);
                                }}
                                placeholder={`${labels.accompanyingGuestPlaceholder} #${idx + 1}`}
                                className="w-full min-h-[44px] px-3.5 py-2.5 rounded-lg border border-[#E5E7EB] focus:outline-none focus:border-[#172554]"
                              />
                            ))}
                          </div>
                        </div>
                      )}

                      {/* Question 5: Contact phone (if configured or helpful) & dietary */}
                      {response !== 'declined' && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <label className="block font-medium text-[#1F2937] mb-1">
                              {labels.q5} {event.requireRsvpPhone ? '*' : ''}
                            </label>
                            <input
                              required={Boolean(event.requireRsvpPhone)}
                              value={guestPhone}
                              onChange={(e) => setGuestPhone(e.target.value)}
                              placeholder={labels.phonePlaceholder}
                              className="w-full min-h-[44px] px-3.5 py-2.5 rounded-lg border border-[#E5E7EB] focus:outline-none focus:border-[#172554]"
                            />
                          </div>
                          <div>
                            <label className="block font-medium text-[#1F2937] mb-1">{labels.dietaryLabel}</label>
                            <input
                              value={dietary}
                              onChange={(e) => setDietary(e.target.value)}
                              placeholder={labels.dietaryPlaceholder}
                              className="w-full min-h-[44px] px-3.5 py-2.5 rounded-lg border border-[#E5E7EB] focus:outline-none focus:border-[#172554]"
                            />
                          </div>
                        </div>
                      )}

                      {/* Question 4: Additional message */}
                      <div>
                        <label className="block font-medium text-[#1F2937] mb-1">{labels.q4}</label>
                        <textarea
                          rows={2}
                          value={message}
                          onChange={(e) => setMessage(e.target.value)}
                          placeholder={labels.messagePlaceholder}
                          className="w-full px-3.5 py-2.5 rounded-lg border border-[#E5E7EB] focus:outline-none focus:border-[#172554]"
                        />
                      </div>

                      <div className="flex items-center gap-2">
                        {rsvpFormOpen && rsvp && (
                          <button
                            type="button"
                            onClick={() => setRsvpFormOpen(false)}
                            className="min-h-[48px] px-4 py-2.5 rounded-xl border border-[#E5E7EB] text-[#1F2937] font-medium cursor-pointer"
                          >
                            {labels.cancel}
                          </button>
                        )}
                        <button
                          type="submit"
                          className="flex-1 min-h-[48px] py-2.5 px-4 rounded-xl text-sm font-semibold hover:opacity-95 cursor-pointer"
                          style={{ backgroundColor: panelButtonBg, color: panelButtonText }}
                        >
                          {labels.reviewBtn}
                        </button>
                      </div>
                    </form>
                  )
                )}
              </div>
            </div>

            {/* Organizer Contact Card (§1 & §7) */}
            {(event.contactName || event.contactPhone || event.contactEmail) && (
              <section
                className="bg-white text-[#1F2937] rounded-2xl border p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-2xs"
                style={{ borderColor: theme.borderColor }}
              >
                <div>
                  <h2 className="font-serif text-lg font-semibold" style={{ color: panelHeadingColor }}>
                    {labels.contactTitle}
                  </h2>
                  <p className="text-xs text-[#6B7280] mt-0.5">
                    {event.contactName || event.organizerName}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-3 text-xs">
                  {event.contactPhone && (
                    <a
                      href={`tel:${event.contactPhone}`}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#E5E7EB] font-medium hover:bg-[#FAF8F2]"
                      style={{ color: panelHeadingColor }}
                    >
                      <Phone className="w-3.5 h-3.5" style={{ color: panelAccentColor }} />
                      {event.contactPhone}
                    </a>
                  )}
                  {event.contactEmail && (
                    <a
                      href={`mailto:${event.contactEmail}`}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#E5E7EB] font-medium hover:bg-[#FAF8F2]"
                      style={{ color: panelHeadingColor }}
                    >
                      <Mail className="w-3.5 h-3.5" style={{ color: panelAccentColor }} />
                      {event.contactEmail}
                    </a>
                  )}
                </div>
              </section>
            )}

            {/* Optional Contributions */}
            {event.contributionsEnabled && (
              <section
                className="print:hidden bg-white text-[#1F2937] rounded-2xl border p-6 shadow-2xs"
                style={{ borderColor: theme.borderColor }}
              >
                <div className="flex items-start gap-3">
                  <HeartHandshake className="w-5 h-5 shrink-0 mt-1" style={{ color: panelAccentColor }} />
                  <div className="flex-1">
                    <h2 className="font-serif text-2xl font-semibold" style={{ color: panelHeadingColor }}>
                      {labels.contribTitle}
                    </h2>
                    {event.contributionInstructions && (
                      <p className="mt-1 text-sm text-[#6B7280]">{event.contributionInstructions}</p>
                    )}
                    {event.contributionTargetRwf > 0 && (
                      <p className="mt-2 text-xs text-[#6B7280] tabular-nums">
                        {labels.verifiedRaised} <strong className="text-[#1F2937]">{Number(event.contributionRaisedRwf).toLocaleString()} RWF</strong>{' '}
                        {labels.ofTarget} {Number(event.contributionTargetRwf).toLocaleString()} RWF {labels.targetLabel}
                      </p>
                    )}
                  </div>
                </div>

                {contribResult && (
                  <div className="mt-4 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                    {contribResult}
                  </div>
                )}

                <form onSubmit={handleContribution} className="mt-4 grid grid-cols-1 sm:grid-cols-4 gap-3">
                  <input
                    required
                    placeholder={labels.contribName}
                    value={contribForm.contributorName}
                    onChange={(e) => setContribForm({ ...contribForm, contributorName: e.target.value })}
                    className="px-3 py-2 text-sm rounded-lg border border-slate-200"
                  />
                  <input
                    required
                    placeholder={labels.contribPhone}
                    value={contribForm.contributorPhone}
                    onChange={(e) => setContribForm({ ...contribForm, contributorPhone: e.target.value })}
                    className="px-3 py-2 text-sm rounded-lg border border-slate-200"
                  />
                  <input
                    type="number"
                    min={500}
                    required
                    placeholder={labels.contribAmount}
                    value={contribForm.amount}
                    onChange={(e) => setContribForm({ ...contribForm, amount: e.target.value })}
                    className="px-3 py-2 text-sm rounded-lg border border-slate-200"
                  />
                  <select
                    value={contribForm.provider}
                    onChange={(e) => setContribForm({ ...contribForm, provider: e.target.value as any })}
                    className="px-3 py-2 text-sm rounded-lg border border-slate-200 bg-white"
                  >
                    <option value="mtn_momo">MTN MoMo</option>
                    <option value="airtel_money">Airtel Money</option>
                    <option value="card_gateway">Card Gateway</option>
                  </select>
                  <input
                    placeholder={labels.contribMessage}
                    value={contribForm.message}
                    onChange={(e) => setContribForm({ ...contribForm, message: e.target.value })}
                    className="sm:col-span-3 px-3 py-2 text-sm rounded-lg border border-slate-200"
                  />
                  <button
                    type="submit"
                    disabled={submittingContrib}
                    className="px-4 py-2 min-h-[44px] rounded-lg text-xs font-semibold hover:opacity-95 disabled:opacity-60 cursor-pointer"
                    style={{ backgroundColor: panelButtonBg, color: panelButtonText }}
                  >
                    {submittingContrib ? labels.initiatingContrib : labels.initiateContrib}
                  </button>
                </form>
              </section>
            )}

            <section className="mt-6 rounded-xl border border-[#E5E7EB] bg-white/90 p-4 sm:p-5 print:hidden">
              <h2 className="font-serif text-[18px] font-semibold text-[#172554]">{labels.reminderPrefsTitle}</h2>
              <p className="mt-1 text-[12px] text-[#6B7280]">{labels.reminderPrefsBody}</p>
              <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-2">
                  {REMINDER_CHANNELS.map((channel) => (
                    <label key={channel} className="flex items-center justify-between gap-3 min-h-[44px] px-3 rounded-lg border border-[#E5E7EB] text-[13px] cursor-pointer">
                      <span className="font-medium">{reminderChannelLabel(channel)}</span>
                      <input
                        type="checkbox"
                        checked={reminderPrefs[channel].enabled}
                        onChange={(e) => setReminderPrefs((current) => ({
                          ...current,
                          [channel]: { ...current[channel], enabled: e.target.checked },
                        }))}
                        className="h-4 w-4 accent-[#172554]"
                      />
                    </label>
                  ))}
                </div>
                <div className="space-y-2">
                  <label className="block text-[12px] font-medium text-[#6B7280]">{labels.reminderLanguage}</label>
                  <select
                    value={reminderPrefs.email.language}
                    onChange={(e) => {
                      const language = e.target.value as 'en' | 'rw';
                      setReminderPrefs(Object.fromEntries(REMINDER_CHANNELS.map((channel) => [
                        channel, { ...reminderPrefs[channel], language },
                      ])) as Record<ReminderChannel, { enabled: boolean; language: 'en' | 'rw' }>);
                    }}
                    className="w-full min-h-[44px] px-3 rounded-lg border border-[#E5E7EB] bg-white text-[13px]"
                  >
                    <option value="en">English</option>
                    <option value="rw">Kinyarwanda</option>
                  </select>
                  <button
                    type="button"
                    onClick={saveReminderPreferences}
                    disabled={savingReminderPrefs}
                    className="w-full min-h-[44px] px-4 rounded-lg text-[13px] font-semibold text-white bg-[#172554] hover:bg-[#0F1B3D] disabled:opacity-60 cursor-pointer"
                  >
                    {savingReminderPrefs ? labels.reminderBusy : labels.reminderSave}
                  </button>
                </div>
              </div>
            </section>
          </motion.main>
        )}
      </AnimatePresence>

      {/* §5 View My QR Invitation Modal */}
      {showQrModal && invitation.qrCodeDataUrl && (
        <div
          className="print:hidden fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center overflow-y-auto p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowQrModal(false);
          }}
        >
          <div className="bg-[#FAF8F2] text-[#1F2937] rounded-2xl border-2 border-[#D4AF37] max-w-sm w-full my-auto max-h-[calc(100dvh-2rem)] overflow-y-auto p-4 sm:p-6 text-center space-y-4 shadow-lg">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#9A7B2C]">
                {labels.gatePass}
              </span>
              <button
                type="button"
                onClick={() => setShowQrModal(false)}
                aria-label="Close modal"
                className="min-h-[44px] min-w-[44px] rounded-lg text-[#6B7280] hover:text-[#172554] hover:bg-white/70 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-1">
              <h3 className="font-serif text-xl font-semibold text-[#172554]">{event.title}</h3>
              <p className="text-sm font-semibold text-slate-800">
                {guest.firstName} {guest.lastName}
              </p>
              <p className="text-xs text-slate-600 tabular-nums">
                {event.eventDate} · {event.startTime} · {event.venueName}
              </p>
            </div>

            <div className="bg-white p-3 rounded-xl border border-slate-200 inline-block">
              <img src={invitation.qrCodeDataUrl} alt="Digital Gate Pass QR" className="w-48 h-48 object-contain" />
            </div>

            <div className="text-xs font-semibold text-emerald-800 tabular-nums">
              {labels.allowance}: {maxAllowed} {labels.guestUnit}
            </div>
            <div className="text-[11px] font-mono text-slate-500">Ref: {guest.referenceCode}</div>

            <div className="space-y-2 pt-1">
              <a
                href={invitation.qrCodeDataUrl}
                download={`qr-${guest.referenceCode}.png`}
                className="inline-flex w-full items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#172554] text-white text-xs font-semibold hover:bg-slate-900"
              >
                <Download className="w-3.5 h-3.5" />
                {labels.downloadQr}
              </a>
              {event.enableDownloadableInvitation && (
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={downloadInvitationCardPng}
                    className="px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-[#172554]"
                  >
                    {labels.downloadPassPng}
                  </button>
                  <button
                    type="button"
                    onClick={downloadInvitationCardPdf}
                    className="px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-[#172554]"
                  >
                    {labels.downloadPassPdf}
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
