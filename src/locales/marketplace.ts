import type { Language } from '../types';

/**
 * UI copy for the premium marketplace and the invitation designer.
 * Kept in one typed dictionary so English, Kinyarwanda and French stay in sync.
 */
export interface MarketplaceStrings {
  eyebrow: string;
  title: string;
  subtitle: string;
  searchPlaceholder: string;
  allCategories: string;
  allTiers: string;
  allStyles: string;
  allCollections: string;
  allColors: string;
  free: string;
  premium: string;
  sortCurated: string;
  sortNewest: string;
  sortPopular: string;
  favoritesOnly: string;
  reset: string;
  results: string;
  favorite: string;
  unfavorite: string;
  loginToFavorite: string;
  collection: string;
  style: string;
  preview: string;
  useTemplate: string;
  desktopPreview: string;
  mobilePreview: string;
  guestPreviewName: string;
  loading: string;
  emptyTitle: string;
  emptyBody: string;
  close: string;
  personalizeNote: string;
}

const en: MarketplaceStrings = {
  eyebrow: 'Invitation Marketplace',
  title: 'Professional Invitation Templates',
  subtitle: 'Choose a culturally authentic or contemporary composition, preview it on desktop or mobile, then make every detail your own in the visual designer.',
  searchPlaceholder: 'Search templates, occasions, or styles...',
  allCategories: 'All Categories',
  allTiers: 'All Tiers',
  allStyles: 'All Styles',
  allCollections: 'All Collections',
  allColors: 'All Colours',
  free: 'Free',
  premium: 'Premium',
  sortCurated: 'Curated',
  sortNewest: 'Newest',
  sortPopular: 'Popular',
  favoritesOnly: 'Favorites',
  reset: 'Reset',
  results: 'templates',
  favorite: 'Add to favorites',
  unfavorite: 'Remove from favorites',
  loginToFavorite: 'Sign in to save favorite templates.',
  collection: 'Collection',
  style: 'Style',
  preview: 'Preview',
  useTemplate: 'Use This Template',
  desktopPreview: 'Desktop preview',
  mobilePreview: 'Mobile preview',
  guestPreviewName: 'Preview guest name',
  loading: 'Loading invitation templates...',
  emptyTitle: 'No templates matched your filters',
  emptyBody: 'Try clearing the search, colour, category, collection or style filters to see the full catalogue.',
  close: 'Close',
  personalizeNote: 'Event details and guest names are filled automatically from your real event data.',
};

const rw: MarketplaceStrings = {
  eyebrow: 'Isoko ry’Ubutumire',
  title: 'Imitako y’Ubutumire y’Umwuga',
  subtitle: 'Hitamo imiterere ishingiye ku muco cyangwa igezweho, uyibone kuri mudasobwa cyangwa telephone, hanyuma uhindure buri kantu mw’iyandikwa ry’amaso.',
  searchPlaceholder: 'Shakisha imitako, ibirori cyangwa uburyo...',
  allCategories: 'Ibyiciro byose',
  allTiers: 'Amaharo yose',
  allStyles: 'Uburyo bwose',
  allCollections: 'Amakusanyirizo yose',
  allColors: 'Amabara yose',
  free: 'Ubusa',
  premium: 'Byihariye',
  sortCurated: 'Byatoranijwe',
  sortNewest: 'Bishya',
  sortPopular: 'Bikunzwe',
  favoritesOnly: 'Nkunda',
  reset: 'Subiriza',
  results: 'imitako',
  favorite: 'Ongera mu nkunda',
  unfavorite: 'Kuraho mu nkunda',
  loginToFavorite: 'Injira kugira uzigame imitako ukunda.',
  collection: 'Ikusanyirizo',
  style: 'Uburyo',
  preview: 'Reba',
  useTemplate: 'Koresha Iyi Miterere',
  desktopPreview: 'Kureba kuri mudasobwa',
  mobilePreview: 'Kureba kuri telephone',
  guestPreviewName: 'Izina ry’umutumwa',
  loading: 'Nshatse imitako y’ubutumire...',
  emptyTitle: 'Nta miterere yabonetse',
  emptyBody: 'Gerageza ukuraho gushakisha, amabara, icyiciro cyangwa uburyo kugira ubone byose.',
  close: 'Funga',
  personalizeNote: 'Ibyerekeye ibirori n’amazina y’abatumirwa byuzuzwa mu buryo bwikora.',
};

const fr: MarketplaceStrings = {
  eyebrow: 'Marché des invitations',
  title: 'Modèles d’invitation professionnels',
  subtitle: 'Choisissez une composition authentique ou contemporaine, prévisualisez-la sur ordinateur ou mobile, puis personnalisez chaque détail dans l’éditeur visuel.',
  searchPlaceholder: 'Rechercher un modèle, une occasion ou un style...',
  allCategories: 'Toutes les catégories',
  allTiers: 'Tous les offres',
  allStyles: 'Tous les styles',
  allCollections: 'Toutes les collections',
  allColors: 'Toutes les couleurs',
  free: 'Gratuit',
  premium: 'Premium',
  sortCurated: 'Sélection',
  sortNewest: 'Nouveautés',
  sortPopular: 'Populaires',
  favoritesOnly: 'Favoris',
  reset: 'Réinitialiser',
  results: 'modèles',
  favorite: 'Ajouter aux favoris',
  unfavorite: 'Retirer des favoris',
  loginToFavorite: 'Connectez-vous pour enregistrer vos favoris.',
  collection: 'Collection',
  style: 'Style',
  preview: 'Aperçu',
  useTemplate: 'Utiliser ce modèle',
  desktopPreview: 'Aperçu ordinateur',
  mobilePreview: 'Aperçu mobile',
  guestPreviewName: 'Nom de l’invité',
  loading: 'Chargement des modèles...',
  emptyTitle: 'Aucun modèle ne correspond',
  emptyBody: 'Essayez d’effacer la recherche, la couleur, la catégorie ou le style.',
  close: 'Fermer',
  personalizeNote: 'Les détails de l’événement et les noms des invités sont remplis automatiquement.',
};

export interface DesignerStrings {
  title: string;
  selectEvent: string;
  noEvents: string;
  undo: string;
  redo: string;
  desktop: string;
  mobile: string;
  png: string;
  pdf: string;
  saveDraft: string;
  publish: string;
  saving: string;
  saved: string;
  autosaved: string;
  unsaved: string;
  templateTab: string;
  textTab: string;
  photosTab: string;
  colorsTab: string;
  decorTab: string;
  eventTab: string;
  layersTab: string;
  personalizeTab: string;
  searchTemplates: string;
  addHeading: string;
  addSubheading: string;
  addBody: string;
  uploadPhoto: string;
  photoHint: string;
  addDivider: string;
  addBadge: string;
  addShape: string;
  addSchedule: string;
  addRsvp: string;
  addMeta: string;
  addQr: string;
  duplicate: string;
  delete: string;
  lock: string;
  unlock: string;
  hide: string;
  show: string;
  bringForward: string;
  sendBackward: string;
  properties: string;
  label: string;
  noSelection: string;
  content: string;
  font: string;
  size: string;
  weight: string;
  color: string;
  background: string;
  border: string;
  radius: string;
  opacity: string;
  lineHeight: string;
  alignLeft: string;
  alignCenter: string;
  alignRight: string;
  width: string;
  height: string;
  guestName: string;
  programme: string;
  saveSnapshot: string;
  snapshotName: string;
  snapshots: string;
  restore: string;
  previewTitle: string;
  autoFill: string;
  resetTemplate: string;
  editLanguage: string;
  customLanguageHint: string;
  appliedTemplate: string;
  chooseEventFirst: string;
  photoUploaded: string;
  savedDraft: string;
  publishedInvitation: string;
  designRestored: string;
  designDuplicated: string;
  templateApplied: string;
}

const designerEn: DesignerStrings = {
  title: 'Invitation Designer',
  selectEvent: 'Event',
  noEvents: 'No events yet — create an event first',
  undo: 'Undo',
  redo: 'Redo',
  desktop: 'Desktop canvas',
  mobile: 'Mobile canvas',
  png: 'PNG',
  pdf: 'PDF',
  saveDraft: 'Save Draft',
  publish: 'Publish',
  saving: 'Saving...',
  saved: 'Saved',
  autosaved: 'Autosaved',
  unsaved: 'Unsaved changes',
  templateTab: 'Templates',
  textTab: 'Text',
  photosTab: 'Photos',
  colorsTab: 'Colours',
  decorTab: 'Decor',
  eventTab: 'Event',
  layersTab: 'Layers',
  personalizeTab: 'Personalize',
  searchTemplates: 'Search the collection...',
  addHeading: 'Display heading',
  addSubheading: 'Subheading',
  addBody: 'Body paragraph',
  uploadPhoto: 'Upload a photo',
  photoHint: 'JPG, PNG or WebP up to 5 MB. Uploaded images are saved to your media library.',
  addDivider: 'Gold divider',
  addBadge: 'Badge',
  addShape: 'Highlight panel',
  addSchedule: 'Programme block',
  addRsvp: 'RSVP callout',
  addMeta: 'Date and venue',
  addQr: 'QR placeholder',
  duplicate: 'Duplicate',
  delete: 'Delete',
  lock: 'Lock',
  unlock: 'Unlock',
  hide: 'Hide',
  show: 'Show',
  bringForward: 'Bring forward',
  sendBackward: 'Send backward',
  properties: 'Properties',
  label: 'Label',
  noSelection: 'Click any element on the invitation canvas to edit its content, style and position.',
  content: 'Content',
  font: 'Font',
  size: 'Size (px)',
  weight: 'Weight',
  color: 'Text / accent colour',
  background: 'Background',
  border: 'Border colour',
  radius: 'Corner radius',
  opacity: 'Opacity',
  lineHeight: 'Line height',
  alignLeft: 'Align left',
  alignCenter: 'Align center',
  alignRight: 'Align right',
  width: 'Width (%)',
  height: 'Height (px)',
  guestName: 'Preview guest name',
  programme: 'Programme',
  saveSnapshot: 'Save a copy',
  snapshotName: 'Design copy name',
  snapshots: 'Saved copies',
  restore: 'Restore',
  previewTitle: 'Invitation preview',
  autoFill: 'Fill from event data',
  resetTemplate: 'Reapply template',
  editLanguage: 'Design text language',
  customLanguageHint: 'Custom invitation text may be written in any language.',
  appliedTemplate: 'Template applied',
  chooseEventFirst: 'Select or create an event before designing.',
  photoUploaded: 'Photo added to the canvas.',
  savedDraft: 'Draft saved.',
  publishedInvitation: 'Invitation published.',
  designRestored: 'Design copy restored.',
  designDuplicated: 'Design copy saved.',
  templateApplied: 'Template applied. Event details are filled from your data.',
};

const designerRw: DesignerStrings = {
  title: 'Igishushanyo cy’Ubutumire',
  selectEvent: 'Ibirori',
  noEvents: 'Nta birori biriho — banza ukore ibirori',
  undo: 'Hagarika',
  redo: 'Subiriza',
  desktop: 'Ikirangantego kinini',
  mobile: 'Ikirangantego cya telephone',
  png: 'PNG',
  pdf: 'PDF',
  saveDraft: 'Bika by’agateganyo',
  publish: 'Tangaza',
  saving: 'Irabikwa...',
  saved: 'Byabitswe',
  autosaved: 'Byabitswe mu buryo bwikora',
  unsaved: 'Hari ibyahindutse bitarabikwa',
  templateTab: 'Imitako',
  textTab: 'Inyandiko',
  photosTab: 'Amafoto',
  colorsTab: 'Amabara',
  decorTab: 'Imitako mito',
  eventTab: 'Ibirori',
  layersTab: 'Ibice',
  personalizeTab: 'Kugena',
  searchTemplates: 'Shakisha muri ikusanyirizo...',
  addHeading: 'Umutwe munini',
  addSubheading: 'Umutwe muto',
  addBody: 'Inyandiko isanzwe',
  uploadPhoto: 'Ohereza ifoto',
  photoHint: 'JPG, PNG cyangwa WebP kugeza kuri 5 MB. Amafoto abikwa mububiko bwawe.',
  addDivider: 'Umurongo wa zahabu',
  addBadge: 'Ikimenyetso',
  addShape: 'Ikibaho cy’amabara',
  addSchedule: 'Gahunda y’ibirori',
  addRsvp: 'Ubutumire bwa RSVP',
  addMeta: 'Itariki n’ahantu',
  addQr: 'Ikimenyetso cya QR',
  duplicate: 'Kurakira',
  delete: 'Gusa',
  lock: 'Funga',
  unlock: 'Fungura',
  hide: 'Hisha',
  show: 'Eka',
  bringForward: 'Zana imbere',
  sendBackward: 'Ohereza inyuma',
  properties: 'Imiterere',
  label: 'Izina',
  noSelection: 'Kanda ikintu kiri ku butumire kugira uhindure ibirimo, imiterere n’ahantu kiri.',
  content: 'Ibirimo',
  font: 'Inyandiko',
  size: 'Ingano (px)',
  weight: 'Uburemere',
  color: 'Ibara ry’inyandiko',
  background: 'Ibara ry’inyuma',
  border: 'Ibara ry’umurongo',
  radius: 'Uburebure bw’inguni',
  opacity: 'Ubucye bwa kugaragara',
  lineHeight: 'Interuri y’imirongo',
  alignLeft: 'Guhuza ibumoso',
  alignCenter: 'Guhuza hagati',
  alignRight: 'Guhuza iburyo',
  width: 'Ubugari (%)',
  height: 'Uburebure (px)',
  guestName: 'Izina ry’umutumwa',
  programme: 'Gahunda',
  saveSnapshot: 'Bika ikopi',
  snapshotName: 'Izina rya kopi',
  snapshots: 'Kopi zabitswe',
  restore: 'Subiza',
  previewTitle: 'Reba ubutumire',
  autoFill: 'Uzuza makuru y’ibirori',
  resetTemplate: 'Ongera ushyire imiterere',
  editLanguage: 'Ururimi rw’inyandiko',
  customLanguageHint: 'Inyandiko y’ubutumire yihariye ishobora kwandikwa mu rurimi rwose.',
  appliedTemplate: 'Imitako yashyizweho',
  chooseEventFirst: 'Hitamo cyangwa ukore ibirori mbere yo gushushanya.',
  photoUploaded: 'Ifoto yongerewe ku butumire.',
  savedDraft: 'Byabitswe by’agateganyo.',
  publishedInvitation: 'Ubutumire bwatatse.',
  designRestored: 'Kopi y’igishushanyo yasubizwe.',
  designDuplicated: 'Kopi y’igishushanyo yabitswe.',
  templateApplied: 'Imitako yashyizweho. Makuru y’ibirori yuzuzwa mu buryo bwikora.',
};

const designerFr: DesignerStrings = {
  title: 'Éditeur d’invitation',
  selectEvent: 'Événement',
  noEvents: 'Aucun événement — créez-en un d’abord',
  undo: 'Annuler',
  redo: 'Rétablir',
  desktop: 'Toile ordinateur',
  mobile: 'Toile mobile',
  png: 'PNG',
  pdf: 'PDF',
  saveDraft: 'Enregistrer le brouillon',
  publish: 'Publier',
  saving: 'Enregistrement...',
  saved: 'Enregistré',
  autosaved: 'Enregistré auto',
  unsaved: 'Modifications non enregistrées',
  templateTab: 'Modèles',
  textTab: 'Texte',
  photosTab: 'Photos',
  colorsTab: 'Couleurs',
  decorTab: 'Décor',
  eventTab: 'Événement',
  layersTab: 'Calques',
  personalizeTab: 'Personnaliser',
  searchTemplates: 'Rechercher dans la collection...',
  addHeading: 'Grand titre',
  addSubheading: 'Sous-titre',
  addBody: 'Paragraphe',
  uploadPhoto: 'Téléverser une photo',
  photoHint: 'JPG, PNG ou WebP jusqu’à 5 Mo. Les images sont enregistrées dans votre médiathèque.',
  addDivider: 'Séparateur doré',
  addBadge: 'Badge',
  addShape: 'Panneau coloré',
  addSchedule: 'Bloc programme',
  addRsvp: 'Appel RSVP',
  addMeta: 'Date et lieu',
  addQr: 'Emplacement QR',
  duplicate: 'Dupliquer',
  delete: 'Supprimer',
  lock: 'Verrouiller',
  unlock: 'Déverrouiller',
  hide: 'Masquer',
  show: 'Afficher',
  bringForward: 'Avancer',
  sendBackward: 'Reculer',
  properties: 'Propriétés',
  label: 'Libellé',
  noSelection: 'Cliquez sur un élément de l’invitation pour modifier son contenu, son style et sa position.',
  content: 'Contenu',
  font: 'Police',
  size: 'Taille (px)',
  weight: 'Graisse',
  color: 'Couleur du texte',
  background: 'Arrière-plan',
  border: 'Couleur de bordure',
  radius: 'Rayon des coins',
  opacity: 'Opacité',
  lineHeight: 'Interligne',
  alignLeft: 'Aligner à gauche',
  alignCenter: 'Centrer',
  alignRight: 'Aligner à droite',
  width: 'Largeur (%)',
  height: 'Hauteur (px)',
  guestName: 'Nom de l’invité',
  programme: 'Programme',
  saveSnapshot: 'Enregistrer une copie',
  snapshotName: 'Nom de la copie',
  snapshots: 'Copies enregistrées',
  restore: 'Restaurer',
  previewTitle: 'Aperçu de l’invitation',
  autoFill: 'Remplir depuis l’événement',
  resetTemplate: 'Réappliquer le modèle',
  editLanguage: 'Langue du texte',
  customLanguageHint: 'Le texte personnalisé peut être rédigé dans n’importe quelle langue.',
  appliedTemplate: 'Modèle appliqué',
  chooseEventFirst: 'Sélectionnez ou créez un événement avant de concevoir.',
  photoUploaded: 'Photo ajoutée à la toile.',
  savedDraft: 'Brouillon enregistré.',
  publishedInvitation: 'Invitation publiée.',
  designRestored: 'Copie restaurée.',
  designDuplicated: 'Copie enregistrée.',
  templateApplied: 'Modèle appliqué. Les détails de l’événement sont remplis automatiquement.',
};

export const MARKETPLACE_STRINGS = { en, rw, fr } satisfies Record<Language, MarketplaceStrings>;
export const DESIGNER_STRINGS = {
  en: designerEn,
  rw: designerRw,
  fr: designerFr,
} satisfies Record<Language, DesignerStrings>;

export function marketplaceStrings(lang: Language): MarketplaceStrings {
  return MARKETPLACE_STRINGS[lang] || en;
}

export function designerStrings(lang: Language): DesignerStrings {
  return DESIGNER_STRINGS[lang] || designerEn;
}
